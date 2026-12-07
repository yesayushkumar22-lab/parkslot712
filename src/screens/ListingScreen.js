import React, { useEffect, useMemo, useState } from 'react';
import {
  Alert,
  Modal,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import {
  createPlotWithSlots,
  subscribeOwnerSlots,
  unlistSlot,
  updateSlotVehicleType,
} from '../services/slotService';

export default function ListingScreen({ currentUser, onLogout }) {
  const [ownerSlots, setOwnerSlots] = useState([]);
  const [expandedPlotId, setExpandedPlotId] = useState(null);
  const [showCreate, setShowCreate] = useState(false);

  // Create Plot form state
  const [plotName, setPlotName] = useState('');
  const [landName, setLandName] = useState('');
  const [totalSlots, setTotalSlots] = useState('2');
  const [defaultType, setDefaultType] = useState('4W');
  const [pricePerHour, setPricePerHour] = useState('40');

  useEffect(() => {
    const unsub = subscribeOwnerSlots(currentUser.uid, setOwnerSlots);
    return () => unsub && unsub();
  }, [currentUser.uid]);

  const plots = useMemo(() => {
    const grouped = {};
    ownerSlots.forEach((s) => {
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

  const handleCreatePlot = async () => {
    const count = Math.min(20, Math.max(1, parseInt(totalSlots, 10) || 1));
    if (!plotName.trim() || !landName.trim()) {
      Alert.alert('Missing fields', 'Enter both Plot Name and Public Location Name.');
      return;
    }
    const slotTypes = Array.from({ length: count }, () => defaultType);
    await createPlotWithSlots({
      ownerUid: currentUser.uid,
      ownerName: currentUser.name,
      plotName: plotName.trim(),
      landName: landName.trim(),
      latitude: 12.9716 + (Math.random() - 0.5) * 0.01,
      longitude: 77.5946 + (Math.random() - 0.5) * 0.01,
      slotTypes,
      pricePerHour: Number(pricePerHour) || 40,
      openStartHour: 6,
      openEndHour: 22,
      maxDurationHours: 12,
    });
    setPlotName('');
    setLandName('');
    setShowCreate(false);
  };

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

  return (
    <View style={styles.container}>
      {/* Owner Account Header */}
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
                <View>
                  <Text style={styles.plotTitle}>{plot.plotName}</Text>
                  <Text style={styles.plotSub}>{plot.landName}</Text>
                </View>
                <Ionicons
                  name={isOpen ? 'chevron-up' : 'chevron-down'}
                  size={20}
                  color="#5F6368"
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
                        <View style={styles.slotInfo}>
                          <Text style={styles.slotNum}>Slot #{slot.slotNumber || 1}</Text>
                          <Text style={styles.slotBadge}>{badge}</Text>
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
                </View>
              )}
            </View>
          );
        })}
      </ScrollView>

      {/* Create Plot Modal */}
      <Modal visible={showCreate} transparent animationType="slide">
        <View style={styles.modalBackdrop}>
          <View style={styles.modalCard}>
            <Text style={styles.modalTitle}>List New Plot</Text>
            <TextInput
              style={styles.input}
              placeholder="Private Plot Name (e.g. Home Driveway)"
              value={plotName}
              onChangeText={setPlotName}
            />
            <TextInput
              style={styles.input}
              placeholder="Public Area Name (e.g. Indiranagar 100ft Rd)"
              value={landName}
              onChangeText={setLandName}
            />
            <View style={styles.row}>
              <TextInput
                style={[styles.input, { flex: 1 }]}
                placeholder="Total Slots (1-20)"
                keyboardType="numeric"
                value={totalSlots}
                onChangeText={setTotalSlots}
              />
              <TextInput
                style={[styles.input, { flex: 1 }]}
                placeholder="₹ / hour"
                keyboardType="numeric"
                value={pricePerHour}
                onChangeText={setPricePerHour}
              />
            </View>
            <View style={styles.row}>
              {['2W', '4W'].map((vt) => (
                <TouchableOpacity
                  key={vt}
                  style={[styles.vtBtn, defaultType === vt && styles.vtBtnActive]}
                  onPress={() => setDefaultType(vt)}
                >
                  <Text style={[styles.vtText, defaultType === vt && styles.vtTextActive]}>
                    {vt}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>
            <View style={styles.row}>
              <TouchableOpacity style={styles.cancelBtn} onPress={() => setShowCreate(false)}>
                <Text style={styles.cancelText}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity style={styles.saveBtn} onPress={handleCreatePlot}>
                <Text style={styles.saveText}>Create Plot</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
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
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.4)',
    justifyContent: 'center',
    padding: 16,
  },
  modalCard: { backgroundColor: '#fff', borderRadius: 16, padding: 18 },
  modalTitle: { fontSize: 18, fontWeight: '700', marginBottom: 12 },
  input: {
    borderWidth: 1,
    borderColor: '#DADCE0',
    borderRadius: 10,
    padding: 10,
    marginBottom: 10,
  },
  row: { flexDirection: 'row', gap: 10, marginBottom: 10 },
  vtBtn: {
    flex: 1,
    padding: 10,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#DADCE0',
    alignItems: 'center',
  },
  vtBtnActive: { backgroundColor: '#1A73E8', borderColor: '#1A73E8' },
  vtText: { fontWeight: '700', color: '#3C4043' },
  vtTextActive: { color: '#fff' },
  cancelBtn: {
    flex: 1,
    padding: 12,
    borderRadius: 10,
    backgroundColor: '#F1F3F4',
    alignItems: 'center',
  },
  cancelText: { fontWeight: '600', color: '#3C4043' },
  saveBtn: {
    flex: 1,
    padding: 12,
    borderRadius: 10,
    backgroundColor: '#1A73E8',
    alignItems: 'center',
  },
  saveText: { fontWeight: '700', color: '#fff' },
});
