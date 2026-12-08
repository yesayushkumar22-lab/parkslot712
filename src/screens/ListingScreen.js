import React, { useEffect, useMemo, useState } from 'react';
import {
  Alert,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import {
  addSlotToPlot,
  createPlotWithSlots,
  finalizeExpiredPendingUnlists,
  subscribeOwnerSlots,
  unlistPlot,
  unlistSlot,
  updateSlotVehicleType,
} from '../services/slotService';
import CreatePlotScreen from './CreatePlotScreen';

function formatShort(ms) {
  if (!ms) return '';
  return new Date(ms).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

export default function ListingScreen({ currentUser, onLogout }) {
  const [ownerSlots, setOwnerSlots] = useState([]);
  const [expandedPlotId, setExpandedPlotId] = useState(null);
  const [showCreate, setShowCreate] = useState(false);

  useEffect(() => {
    setOwnerSlots([]);
    const unsub = subscribeOwnerSlots(currentUser.uid, setOwnerSlots);
    return () => unsub && unsub();
  }, [currentUser.uid]);

  // 20-second periodic ticker to finalize expired pending unlists
  useEffect(() => {
    finalizeExpiredPendingUnlists(ownerSlots);
    const id = setInterval(() => finalizeExpiredPendingUnlists(ownerSlots), 20000);
    return () => clearInterval(id);
  }, [ownerSlots]);

  const plots = useMemo(() => {
    const grouped = {};
    ownerSlots
      .filter((s) => s.listed || s.pendingUnlist)
      .forEach((s) => {
        const pid = s.plotId || 'legacy';
        if (!grouped[pid]) {
          grouped[pid] = {
            plotId: pid,
            plotName: s.plotName || s.landName || 'My Plot',
            landName: s.landName || '',
            slots: [],
          };
        }
        grouped[pid].slots.push(s);
      });
    return Object.values(grouped).map((p) => ({
      ...p,
      slots: p.slots.sort((a, b) => (a.slotNumber || 0) - (b.slotNumber || 0)),
    }));
  }, [ownerSlots]);

  const confirmUnlistSlot = (slot) => {
    const isBooked = slot.status === 'BOOKED';
    Alert.alert(
      'Unlist Slot?',
      isBooked
        ? 'This slot is currently booked. It will be hidden from Booking immediately and unlisted after the reservation ends.'
        : 'Remove this slot from Booking?',
      [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Unlist', style: 'destructive', onPress: () => unlistSlot(slot) },
      ]
    );
  };

  const confirmUnlistPlot = (plot) => {
    Alert.alert(
      'Unlist Entire Plot?',
      'Available slots will unlist immediately; booked slots will hide now and unlist after their reservation ends.',
      [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Unlist Plot', style: 'destructive', onPress: () => unlistPlot(plot) },
      ]
    );
  };

  return (
    <View style={styles.container}>
      <View style={styles.headerCard}>
        <View style={{ flex: 1 }}>
          <Text style={styles.ownerName}>{currentUser.name}</Text>
          <Text style={styles.ownerEmail}>{currentUser.email}</Text>
        </View>
        <View style={{ flexDirection: 'row', gap: 8 }}>
          <TouchableOpacity style={styles.logoutBtn} onPress={onLogout}>
            <Text style={styles.logoutText}>Switch / Log Out</Text>
          </TouchableOpacity>
          <TouchableOpacity style={styles.addBtn} onPress={() => setShowCreate(true)}>
            <Ionicons name="add" size={18} color="#fff" />
            <Text style={styles.addBtnText}>List Plot</Text>
          </TouchableOpacity>
        </View>
      </View>

      <ScrollView contentContainerStyle={styles.list}>
        {plots.map((plot) => {
          const isOpen = expandedPlotId === plot.plotId;
          return (
            <View key={plot.plotId} style={styles.plotCard}>
              <TouchableOpacity
                style={styles.plotHeader}
                onPress={() => setExpandedPlotId(isOpen ? null : plot.plotId)}
              >
                <View style={{ flex: 1 }}>
                  <Text style={styles.plotTitle}>{plot.plotName}</Text>
                  <Text style={styles.plotSub}>{plot.landName}</Text>
                </View>
                <TouchableOpacity
                  style={styles.unlistBtn}
                  onPress={() => confirmUnlistPlot(plot)}
                >
                  <Text style={styles.unlistText}>Unlist</Text>
                </TouchableOpacity>
                <Ionicons
                  name={isOpen ? 'chevron-up' : 'chevron-down'}
                  size={20}
                  color="#5F6368"
                  style={{ marginLeft: 8 }}
                />
              </TouchableOpacity>

              {isOpen && (
                <View style={styles.slotsWrap}>
                  {plot.slots.map((slot) => {
                    const isBooked = slot.status === 'BOOKED';
                    const badge = slot.pendingUnlist
                      ? 'Pending Unlist'
                      : isBooked
                      ? 'Booked'
                      : slot.listed
                      ? 'Available'
                      : 'Unlisted';
                    return (
                      <View key={slot.id} style={styles.slotRow}>
                        <View style={{ flex: 1 }}>
                          <View style={styles.slotInfo}>
                            <Text style={styles.slotNum}>Slot #{slot.slotNumber || 1}</Text>
                            <Text style={styles.slotBadge}>{badge}</Text>
                          </View>
                          {isBooked && (
                            <Text style={styles.bookedMeta}>
                              {slot.bookedByName || 'Rider'} · {formatShort(slot.bookedStartMillis)} →{' '}
                              {formatShort(slot.bookedEndMillis)}
                            </Text>
                          )}
                        </View>
                        <View style={styles.slotActions}>
                          <TouchableOpacity
                            disabled={isBooked}
                            style={[styles.typePill, isBooked && styles.disabled]}
                            onPress={() =>
                              updateSlotVehicleType(
                                slot.id,
                                slot.vehicleType === '2W' ? '4W' : '2W'
                              )
                            }
                          >
                            <Text style={styles.typeText}>{slot.vehicleType}</Text>
                          </TouchableOpacity>
                          {slot.listed && (
                            <TouchableOpacity
                              style={styles.unlistBtn}
                              onPress={() => confirmUnlistSlot(slot)}
                            >
                              <Text style={styles.unlistText}>Unlist</Text>
                            </TouchableOpacity>
                          )}
                        </View>
                      </View>
                    );
                  })}

                  <View style={styles.addSlotRow}>
                    <TouchableOpacity
                      style={styles.addSlotBtn}
                      onPress={() => addSlotToPlot(plot, '2W')}
                    >
                      <Text style={styles.addSlotText}>+ Add 2W Slot</Text>
                    </TouchableOpacity>
                    <TouchableOpacity
                      style={styles.addSlotBtn}
                      onPress={() => addSlotToPlot(plot, '4W')}
                    >
                      <Text style={styles.addSlotText}>+ Add 4W Slot</Text>
                    </TouchableOpacity>
                  </View>
                </View>
              )}
            </View>
          );
        })}
      </ScrollView>

      <CreatePlotScreen
        visible={showCreate}
        currentUser={currentUser}
        onClose={() => setShowCreate(false)}
        onCreate={createPlotWithSlots}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#F8F9FA' },
  headerCard: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: '#fff',
    padding: 16,
    borderBottomWidth: 1,
    borderBottomColor: '#E8EAED',
  },
  ownerName: { fontSize: 16, fontWeight: '700', color: '#202124' },
  ownerEmail: { fontSize: 12, color: '#5F6368' },
  addBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#1A73E8',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 18,
    gap: 4,
  },
  addBtnText: { color: '#fff', fontWeight: '700', fontSize: 13 },
  logoutBtn: {
    backgroundColor: '#F1F3F4',
    paddingHorizontal: 10,
    paddingVertical: 8,
    borderRadius: 18,
    justifyContent: 'center',
  },
  logoutText: { color: '#3C4043', fontWeight: '600', fontSize: 12 },
  list: { padding: 14 },
  plotCard: {
    backgroundColor: '#fff',
    borderRadius: 14,
    padding: 14,
    marginBottom: 10,
    elevation: 2,
  },
  plotHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  plotTitle: { fontSize: 16, fontWeight: '700', color: '#202124' },
  plotSub: { fontSize: 13, color: '#5F6368', marginTop: 2 },
  slotsWrap: { marginTop: 12, borderTopWidth: 1, borderTopColor: '#eee', paddingTop: 10 },
  slotRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 8,
  },
  slotInfo: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  slotNum: { fontSize: 14, fontWeight: '600', color: '#202124' },
  slotBadge: { fontSize: 12, color: '#1E8E3E', fontWeight: '600' },
  bookedMeta: { fontSize: 12, color: '#5F6368', marginTop: 2 },
  slotActions: { flexDirection: 'row', gap: 8 },
  typePill: {
    backgroundColor: '#E8F0FE',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 10,
  },
  disabled: { opacity: 0.5 },
  typeText: { color: '#1A73E8', fontWeight: '700', fontSize: 12 },
  unlistBtn: {
    backgroundColor: '#FCE8E6',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 10,
  },
  unlistText: { color: '#C5221F', fontWeight: '700', fontSize: 12 },
  addSlotRow: { flexDirection: 'row', gap: 8, marginTop: 10 },
  addSlotBtn: {
    flex: 1,
    backgroundColor: '#E8F0FE',
    paddingVertical: 8,
    borderRadius: 10,
    alignItems: 'center',
  },
  addSlotText: { color: '#1A73E8', fontWeight: '700', fontSize: 12 },
});
