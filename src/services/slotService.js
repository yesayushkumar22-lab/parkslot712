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
import { db, isFirebaseConfigured } from '../config/firebase';

// Sample Bengaluru slots for immediate demo/testing when Firebase Web keys aren't set yet
const DEMO_SLOTS = [
  {
    id: 'demo-1',
    plotId: 'plot-demo-1',
    plotName: 'MG Road Basement',
    slotNumber: 1,
    landName: 'MG Road Metro Station',
    vehicleType: '2W',
    pricePerHour: 20,
    latitude: 12.9756,
    longitude: 77.6066,
    status: 'AVAILABLE',
    listed: true,
    pendingUnlist: false,
    openStartHour: 6,
    openEndHour: 23,
    maxDurationHours: 12,
    ownerUid: 'demo-owner',
    ownerName: 'Anushka',
  },
  {
    id: 'demo-2',
    plotId: 'plot-demo-1',
    plotName: 'MG Road Basement',
    slotNumber: 2,
    landName: 'MG Road Metro Station',
    vehicleType: '4W',
    pricePerHour: 50,
    latitude: 12.9758,
    longitude: 77.607,
    status: 'AVAILABLE',
    listed: true,
    pendingUnlist: false,
    openStartHour: 6,
    openEndHour: 23,
    maxDurationHours: 12,
    ownerUid: 'demo-owner',
    ownerName: 'Anushka',
  },
  {
    id: 'demo-3',
    plotId: 'plot-demo-2',
    plotName: 'Cubbon Park East',
    slotNumber: 1,
    landName: 'Cubbon Park Gate 2',
    vehicleType: '4W',
    pricePerHour: 40,
    latitude: 12.9763,
    longitude: 77.5929,
    status: 'AVAILABLE',
    listed: true,
    pendingUnlist: false,
    openStartHour: 0,
    openEndHour: 24,
    maxDurationHours: 24,
    ownerUid: 'demo-owner',
    ownerName: 'Anushka',
  },
];

let localSlots = [...DEMO_SLOTS];
let localListeners = new Set();

function notifyLocal() {
  localListeners.forEach((cb) => cb([...localSlots]));
}

export function subscribeListedSlots(callback) {
  if (!isFirebaseConfigured) {
    localListeners.add(callback);
    callback(localSlots.filter((s) => s.listed));
    return () => localListeners.delete(callback);
  }
  const q = query(collection(db, 'slots'), where('listed', '==', true));
  return onSnapshot(q, (snap) => {
    callback(snap.docs.map((d) => ({ id: d.id, ...d.data() })));
  });
}

export function subscribeOwnerSlots(ownerUid, callback) {
  if (!isFirebaseConfigured) {
    localListeners.add(callback);
    callback(localSlots.filter((s) => s.ownerUid === ownerUid));
    return () => localListeners.delete(callback);
  }
  const q = query(collection(db, 'slots'), where('ownerUid', '==', ownerUid));
  return onSnapshot(q, (snap) => {
    callback(snap.docs.map((d) => ({ id: d.id, ...d.data() })));
  });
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
