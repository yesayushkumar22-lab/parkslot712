import {
  collection,
  doc,
  onSnapshot,
  query,
  runTransaction,
  where,
  writeBatch,
  updateDoc,
} from 'firebase/firestore';
import { auth, db, isFirebaseConfigured } from '../config/firebase';

// 50+ interactive dummy slots across India (hidden from user's Listing tab)
const INDIA_HUBS = [
  { city: 'Bengaluru MG Road', lat: 12.9756, lon: 77.6066 },
  { city: 'Bengaluru Indiranagar', lat: 12.9784, lon: 77.6408 },
  { city: 'Bengaluru Koramangala', lat: 12.9352, lon: 77.6245 },
  { city: 'Mumbai Bandra West', lat: 19.0596, lon: 72.8295 },
  { city: 'Mumbai Andheri', lat: 19.1136, lon: 72.8697 },
  { city: 'Delhi Connaught Place', lat: 28.6315, lon: 77.2167 },
  { city: 'Delhi Saket', lat: 28.5245, lon: 77.2066 },
  { city: 'Hyderabad Banjara Hills', lat: 17.4156, lon: 78.4347 },
  { city: 'Pune Koregaon Park', lat: 18.5362, lon: 73.8939 },
  { city: 'Chennai T Nagar', lat: 13.0418, lon: 80.2341 },
  { city: 'Kolkata Park Street', lat: 22.5513, lon: 88.3524 },
  { city: 'Ahmedabad CG Road', lat: 23.0301, lon: 72.5596 },
  { city: 'Jaipur MI Road', lat: 26.9154, lon: 75.8065 },
  { city: 'Kochi MG Road', lat: 9.975, lon: 76.2825 },
];

const DEMO_SLOTS = Array.from({ length: 56 }, (_, i) => {
  const hub = INDIA_HUBS[i % INDIA_HUBS.length];
  const jitterLat = ((i % 5) - 2) * 0.0018;
  const jitterLon = (((i * 3) % 5) - 2) * 0.0018;
  const vt = i % 2 === 0 ? '2W' : '4W';
  return {
    id: `india-seed-${i + 1}`,
    plotId: `seed-plot-${(i % INDIA_HUBS.length) + 1}`,
    plotName: `${hub.city} Lot`,
    slotNumber: (i % 4) + 1,
    landName: `${hub.city} Parking #${(i % 4) + 1}`,
    vehicleType: vt,
    pricePerHour: vt === '2W' ? 20 + (i % 3) * 5 : 40 + (i % 4) * 10,
    latitude: hub.lat + jitterLat,
    longitude: hub.lon + jitterLon,
    status: 'AVAILABLE',
    listed: true,
    pendingUnlist: false,
    openStartHour: 0,
    openEndHour: 24,
    maxDurationHours: 24,
    ownerUid: 'seed-dummy-india',
    ownerName: 'ParkSlot Partner',
  };
});

let localSlots = [...DEMO_SLOTS];
let localListeners = new Set();

function notifyLocal() {
  localListeners.forEach((cb) => cb([...localSlots]));
}

export function subscribeListedSlots(callback) {
  if (!isFirebaseConfigured || !auth.currentUser) {
    localListeners.add(callback);
    callback(localSlots.filter((s) => s.listed));
    return () => localListeners.delete(callback);
  }
  const q = query(collection(db, 'slots'), where('listed', '==', true));
  return onSnapshot(
    q,
    (snap) => callback(snap.docs.map((d) => ({ id: d.id, ...d.data() }))),
    () => callback(localSlots.filter((s) => s.listed))
  );
}

export function subscribeOwnerSlots(ownerUid, callback) {
  if (!isFirebaseConfigured || !auth.currentUser) {
    localListeners.add(callback);
    callback(localSlots.filter((s) => s.ownerUid === ownerUid));
    return () => localListeners.delete(callback);
  }
  const q = query(collection(db, 'slots'), where('ownerUid', '==', ownerUid));
  return onSnapshot(
    q,
    (snap) => callback(snap.docs.map((d) => ({ id: d.id, ...d.data() }))),
    () => callback(localSlots.filter((s) => s.ownerUid === ownerUid))
  );
}

export async function bookSlotAtomic({ slotId, userId, riderName, startMillis, endMillis }) {
  if (!isFirebaseConfigured) {
    const idx = localSlots.findIndex((s) => s.id === slotId);
    if (idx === -1 || localSlots[idx].status !== 'AVAILABLE' || !localSlots[idx].listed) {
      throw new Error('Slot is no longer available.');
    }
    localSlots[idx] = {
      ...localSlots[idx],
      status: 'BOOKED',
      bookedByUid: userId,
      bookedByName: riderName,
      bookedStartMillis: startMillis,
      bookedEndMillis: endMillis,
    };
    notifyLocal();
    return;
  }

  const slotRef = doc(db, 'slots', slotId);
  const bookingRef = doc(collection(db, 'users', userId, 'bookings'));
  await runTransaction(db, async (tx) => {
    const snap = await tx.get(slotRef);
    if (!snap.exists()) throw new Error('Slot not found.');
    const data = snap.data();
    if (data.status !== 'AVAILABLE' || !data.listed) {
      throw new Error('Slot was just booked by another rider.');
    }
    tx.update(slotRef, {
      status: 'BOOKED',
      bookedByUid: userId,
      bookedByName: riderName,
      bookedStartMillis: startMillis,
      bookedEndMillis: endMillis,
    });
    tx.set(bookingRef, {
      bookingId: bookingRef.id,
      slotId,
      userId,
      landName: data.landName,
      vehicleType: data.vehicleType,
      startMillis,
      endMillis,
      createdAt: Date.now(),
    });
  });
}

export async function createPlotWithSlots({
  ownerUid,
  ownerName,
  plotName,
  landName,
  latitude,
  longitude,
  slotTypes,
  pricePerHour,
  openStartHour,
  openEndHour,
  maxDurationHours,
}) {
  const plotId = `plot-${Date.now()}`;
  const twoWheelerCount = slotTypes.filter((t) => t === '2W').length;
  const fourWheelerCount = slotTypes.filter((t) => t === '4W').length;

  if (!isFirebaseConfigured) {
    const newSlots = slotTypes.map((vt, idx) => ({
      id: `${plotId}-s${idx + 1}`,
      plotId,
      plotName,
      slotNumber: idx + 1,
      landName,
      vehicleType: vt,
      pricePerHour: Number(pricePerHour) || 30,
      latitude,
      longitude,
      status: 'AVAILABLE',
      listed: true,
      pendingUnlist: false,
      openStartHour,
      openEndHour,
      maxDurationHours,
      ownerUid,
      ownerName,
      twoWheelerCount,
      fourWheelerCount,
    }));
    localSlots = [...newSlots, ...localSlots];
    notifyLocal();
    return plotId;
  }

  const batch = writeBatch(db);
  const plotRef = doc(db, 'plots', plotId);
  batch.set(plotRef, {
    plotId,
    ownerUid,
    ownerName,
    plotName,
    landName,
    latitude,
    longitude,
    totalSlots: slotTypes.length,
    twoWheelerCount,
    fourWheelerCount,
    openStartHour,
    openEndHour,
    maxDurationHours,
    createdAt: Date.now(),
  });

  slotTypes.forEach((vt, idx) => {
    const slotRef = doc(db, 'slots', `${plotId}-s${idx + 1}`);
    batch.set(slotRef, {
      plotId,
      plotName,
      slotNumber: idx + 1,
      landName,
      vehicleType: vt,
      pricePerHour: Number(pricePerHour) || 30,
      latitude,
      longitude,
      status: 'AVAILABLE',
      listed: true,
      pendingUnlist: false,
      openStartHour,
      openEndHour,
      maxDurationHours,
      ownerUid,
      ownerName,
    });
  });

  await batch.commit();
  return plotId;
}

export async function updateSlotVehicleType(slotId, vehicleType) {
  if (!isFirebaseConfigured) {
    localSlots = localSlots.map((s) => (s.id === slotId ? { ...s, vehicleType } : s));
    notifyLocal();
    return;
  }
  await updateDoc(doc(db, 'slots', slotId), { vehicleType });
}

export async function unlistSlot(slot) {
  const isBooked = slot.status === 'BOOKED';
  const patch = isBooked
    ? { listed: false, pendingUnlist: true }
    : { listed: false, pendingUnlist: false };

  if (!isFirebaseConfigured) {
    localSlots = localSlots.map((s) => (s.id === slot.id ? { ...s, ...patch } : s));
    notifyLocal();
    return;
  }
  await updateDoc(doc(db, 'slots', slot.id), patch);
}

export async function unlistPlot(plot) {
  for (const slot of plot.slots || []) {
    if (slot.listed) {
      await unlistSlot(slot);
    }
  }
}

export async function addSlotToPlot(plot, vehicleType) {
  const existing = plot.slots || [];
  const nextNumber =
    existing.reduce((max, s) => Math.max(max, s.slotNumber || 0), 0) + 1;
  const sample = existing[0] || {};
  const newSlot = {
    plotId: plot.plotId,
    plotName: plot.plotName,
    slotNumber: nextNumber,
    landName: plot.landName,
    vehicleType,
    pricePerHour: sample.pricePerHour || 40,
    latitude: sample.latitude || 12.9716,
    longitude: sample.longitude || 77.5946,
    status: 'AVAILABLE',
    listed: true,
    pendingUnlist: false,
    openStartHour: sample.openStartHour ?? 6,
    openEndHour: sample.openEndHour ?? 22,
    maxDurationHours: sample.maxDurationHours ?? 12,
    ownerUid: sample.ownerUid,
    ownerName: sample.ownerName,
  };

  if (!isFirebaseConfigured || !auth.currentUser) {
    localSlots = [{ id: `${plot.plotId}-s${nextNumber}-${Date.now()}`, ...newSlot }, ...localSlots];
    notifyLocal();
    return;
  }

  const slotRef = doc(db, 'slots', `${plot.plotId}-s${nextNumber}-${Date.now()}`);
  await updateDoc(slotRef, newSlot).catch(async () => {
    const batch = writeBatch(db);
    batch.set(slotRef, newSlot);
    await batch.commit();
  });
}

export async function finalizeExpiredPendingUnlists(slots) {
  const now = Date.now();
  const expired = (slots || []).filter(
    (s) => s.pendingUnlist && s.bookedEndMillis && now >= s.bookedEndMillis
  );
  if (expired.length === 0) return;

  const clearPatch = {
    status: 'AVAILABLE',
    listed: false,
    pendingUnlist: false,
    bookedByUid: null,
    bookedByName: null,
    bookedStartMillis: null,
    bookedEndMillis: null,
  };

  if (!isFirebaseConfigured || !auth.currentUser) {
    const ids = new Set(expired.map((s) => s.id));
    localSlots = localSlots.map((s) => (ids.has(s.id) ? { ...s, ...clearPatch } : s));
    notifyLocal();
    return;
  }

  const batch = writeBatch(db);
  expired.forEach((s) => batch.update(doc(db, 'slots', s.id), clearPatch));
  await batch.commit();
}
