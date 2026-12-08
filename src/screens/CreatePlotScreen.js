import React, { useEffect, useState } from 'react';
import {
  Alert,
  Modal,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import MapView, { Marker } from 'react-native-maps';
import * as Location from 'expo-location';
import { Ionicons } from '@expo/vector-icons';
import { reverseGeocode, searchPlaces } from '../services/locationService';

export default function CreatePlotScreen({ visible, currentUser, onClose, onCreate }) {
  const [pin, setPin] = useState({ latitude: 12.9716, longitude: 77.5946 });
  const [searchText, setSearchText] = useState('');
  const [suggestions, setSuggestions] = useState([]);
  const [plotName, setPlotName] = useState('');
  const [landName, setLandName] = useState('');
  const [ownerName, setOwnerName] = useState(currentUser.name || '');
  const [pricePerHour, setPricePerHour] = useState('40');
  const [slotTypes, setSlotTypes] = useState(['4W', '4W']);
  const [is24h, setIs24h] = useState(false);
  const [openStartHour, setOpenStartHour] = useState('6');
  const [openEndHour, setOpenEndHour] = useState('22');
  const [maxDurationHours, setMaxDurationHours] = useState('12');

  useEffect(() => {
    const timer = setTimeout(async () => {
      if (searchText.trim().length >= 2) {
        setSuggestions(await searchPlaces(searchText));
      } else {
        setSuggestions([]);
      }
    }, 350);
    return () => clearTimeout(timer);
  }, [searchText]);

  const handlePinSelect = async (coord) => {
    setPin(coord);
    const area = await reverseGeocode(coord.latitude, coord.longitude);
    if (area) setLandName(area);
  };

  const handleGpsSnap = async () => {
    const { status } = await Location.requestForegroundPermissionsAsync();
    if (status !== 'granted') return;
    const loc = await Location.getCurrentPositionAsync({});
    handlePinSelect({ latitude: loc.coords.latitude, longitude: loc.coords.longitude });
  };

  const updateSlotCount = (text) => {
    const count = Math.min(20, Math.max(1, parseInt(text, 10) || 1));
    setSlotTypes((prev) =>
      Array.from({ length: count }, (_, i) => prev[i] || '4W')
    );
  };

  const handleSave = async () => {
    if (!plotName.trim() || !landName.trim()) {
      Alert.alert('Missing fields', 'Enter both Private Plot Name and Public Area Name.');
      return;
    }
    await onCreate({
      ownerUid: currentUser.uid,
      ownerName: ownerName.trim() || currentUser.name,
      plotName: plotName.trim(),
      landName: landName.trim(),
      latitude: pin.latitude,
      longitude: pin.longitude,
      slotTypes,
      pricePerHour: Number(pricePerHour) || 40,
      openStartHour: is24h ? 0 : Math.min(23, Math.max(0, parseInt(openStartHour, 10) || 6)),
      openEndHour: is24h ? 24 : Math.min(24, Math.max(1, parseInt(openEndHour, 10) || 22)),
      maxDurationHours: Math.min(24, Math.max(1, parseInt(maxDurationHours, 10) || 12)),
    });
    setPlotName('');
    setLandName('');
    onClose();
  };

  return (
    <Modal visible={visible} animationType="slide">
      <View style={styles.container}>
        <View style={styles.topBar}>
          <TouchableOpacity onPress={onClose}>
            <Ionicons name="close" size={24} color="#202124" />
          </TouchableOpacity>
          <Text style={styles.topTitle}>List New Plot</Text>
          <TouchableOpacity onPress={handleSave}>
            <Text style={styles.saveLink}>Save</Text>
          </TouchableOpacity>
        </View>

        <View style={styles.mapWrap}>
          <MapView
            style={styles.map}
            region={{
              latitude: pin.latitude,
              longitude: pin.longitude,
              latitudeDelta: 0.015,
              longitudeDelta: 0.015,
            }}
            onPress={(e) => handlePinSelect(e.nativeEvent.coordinate)}
          >
            <Marker coordinate={pin} />
          </MapView>
          <View style={styles.searchOverlay}>
            <View style={styles.searchBox}>
              <TextInput
                style={styles.searchInput}
                placeholder="Search plot location..."
                value={searchText}
                onChangeText={setSearchText}
              />
              <TouchableOpacity onPress={handleGpsSnap}>
                <Ionicons name="locate" size={20} color="#1A73E8" />
              </TouchableOpacity>
            </View>
            {suggestions.length > 0 && (
              <View style={styles.dropdown}>
                {suggestions.map((item) => (
                  <TouchableOpacity
                    key={item.id}
                    style={styles.dropdownItem}
                    onPress={() => {
                      handlePinSelect({ latitude: item.latitude, longitude: item.longitude });
                      setSearchText(item.name.split(',')[0]);
                      setSuggestions([]);
                    }}
                  >
                    <Text numberOfLines={1}>{item.name}</Text>
                  </TouchableOpacity>
                ))}
              </View>
            )}
          </View>
        </View>

        <ScrollView style={styles.form} contentContainerStyle={{ paddingBottom: 30 }}>
          <TextInput
            style={styles.input}
            placeholder="Private Plot Name (only you see this)"
            value={plotName}
            onChangeText={setPlotName}
          />
          <TextInput
            style={styles.input}
            placeholder="Public Area Name (riders see this)"
            value={landName}
            onChangeText={setLandName}
          />
          <View style={styles.row}>
            <TextInput
              style={[styles.input, { flex: 1 }]}
              placeholder="Total Slots (1-20)"
              keyboardType="numeric"
              value={String(slotTypes.length)}
              onChangeText={updateSlotCount}
            />
            <TextInput
              style={[styles.input, { flex: 1 }]}
              placeholder="₹ / hour"
              keyboardType="numeric"
              value={pricePerHour}
              onChangeText={setPricePerHour}
            />
          </View>

          <Text style={styles.sectionLabel}>Per-Slot Vehicle Type</Text>
          <View style={styles.slotsGrid}>
            {slotTypes.map((vt, idx) => (
              <TouchableOpacity
                key={idx}
                style={[styles.slotChip, vt === '2W' ? styles.chip2W : styles.chip4W]}
                onPress={() =>
                  setSlotTypes((prev) =>
                    prev.map((item, i) => (i === idx ? (item === '2W' ? '4W' : '2W') : item))
                  )
                }
              >
                <Text style={styles.slotChipText}>
                  #{idx + 1}: {vt}
                </Text>
              </TouchableOpacity>
            ))}
          </View>

          <View style={styles.switchRow}>
            <Text style={styles.sectionLabel}>Open 24 Hours</Text>
            <Switch value={is24h} onValueChange={setIs24h} />
          </View>
          {!is24h && (
            <View style={styles.row}>
              <TextInput
                style={[styles.input, { flex: 1 }]}
                placeholder="Open Hour (0-23)"
                keyboardType="numeric"
                value={openStartHour}
                onChangeText={setOpenStartHour}
              />
              <TextInput
                style={[styles.input, { flex: 1 }]}
                placeholder="Close Hour (1-24)"
                keyboardType="numeric"
                value={openEndHour}
                onChangeText={setOpenEndHour}
              />
            </View>
          )}
          <TextInput
            style={styles.input}
            placeholder="Max Booking Duration (hours)"
            keyboardType="numeric"
            value={maxDurationHours}
            onChangeText={setMaxDurationHours}
          />
        </ScrollView>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#fff' },
  topBar: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: 14,
    borderBottomWidth: 1,
    borderBottomColor: '#E8EAED',
  },
  topTitle: { fontSize: 17, fontWeight: '700', color: '#202124' },
  saveLink: { fontSize: 16, fontWeight: '700', color: '#1A73E8' },
  mapWrap: { height: 220, position: 'relative' },
  map: { flex: 1 },
  searchOverlay: { position: 'absolute', top: 10, left: 10, right: 10 },
  searchBox: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#fff',
    borderRadius: 20,
    paddingHorizontal: 12,
    paddingVertical: 6,
    elevation: 4,
  },
  searchInput: { flex: 1, fontSize: 14 },
  dropdown: { backgroundColor: '#fff', borderRadius: 10, marginTop: 4, elevation: 4 },
  dropdownItem: { padding: 10, borderBottomWidth: 1, borderBottomColor: '#eee' },
  form: { flex: 1, padding: 14 },
  input: {
    borderWidth: 1,
    borderColor: '#DADCE0',
    borderRadius: 10,
    padding: 10,
    marginBottom: 10,
  },
  row: { flexDirection: 'row', gap: 10 },
  sectionLabel: { fontSize: 14, fontWeight: '700', color: '#202124', marginBottom: 8 },
  slotsGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 12 },
  slotChip: { paddingHorizontal: 12, paddingVertical: 6, borderRadius: 12 },
  chip2W: { backgroundColor: '#E6F4EA' },
  chip4W: { backgroundColor: '#FEF7E0' },
  slotChipText: { fontWeight: '700', fontSize: 12, color: '#202124' },
  switchRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 10,
  },
});
