import React, { useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  FlatList,
  Linking,
  Modal,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import MapView, { Marker, Polyline } from 'react-native-maps';
import * as Location from 'expo-location';
import { Ionicons } from '@expo/vector-icons';
import { bookSlotAtomic, subscribeListedSlots } from '../services/slotService';
import {
  fallbackRouteInfo,
  fetchDrivingRoute,
  formatRouteBadge,
  searchPlaces,
} from '../services/locationService';

const DEFAULT_ORIGIN = {
  latitude: 12.9716,
  longitude: 77.5946,
  label: 'GO',
};

function formatTimeShort(millis) {
  const d = new Date(millis);
  return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

export default function BookingScreen({ currentUser }) {
  const [slots, setSlots] = useState([]);
  const [vehicleFilter, setVehicleFilter] = useState('ALL');
  const [startOffsetHours, setStartOffsetHours] = useState(0); // 0 = Now, 1 = +1h, etc.
  const [durationHours, setDurationHours] = useState(2);
  const [customDuration, setCustomDuration] = useState('2');
  const [searchText, setSearchText] = useState('');
  const [suggestions, setSuggestions] = useState([]);
  const [origin, setOrigin] = useState(DEFAULT_ORIGIN);
  const [routesBySlot, setRoutesBySlot] = useState({});
  const [selectedSlot, setSelectedSlot] = useState(null);
  const [confirmedBooking, setConfirmedBooking] = useState(null);
  const [bookingBusy, setBookingBusy] = useState(false);

  useEffect(() => {
    const unsub = subscribeListedSlots(setSlots);
    return () => unsub && unsub();
  }, []);

  useEffect(() => {
    const timer = setTimeout(async () => {
      if (searchText.trim().length >= 2) {
        const res = await searchPlaces(searchText);
        setSuggestions(res);
      } else {
        setSuggestions([]);
      }
    }, 350);
    return () => clearTimeout(timer);
  }, [searchText]);

  const startMillis = useMemo(
    () => Date.now() + startOffsetHours * 3600 * 1000,
    [startOffsetHours]
  );
  const endMillis = useMemo(
    () => startMillis + durationHours * 3600 * 1000,
    [startMillis, durationHours]
  );

  const matchingSlots = useMemo(() => {
    const startHour = new Date(startMillis).getHours();
    return slots
      .filter((s) => s.listed && s.status === 'AVAILABLE')
      .filter((s) => vehicleFilter === 'ALL' || s.vehicleType === vehicleFilter)
      .filter((s) => !s.maxDurationHours || durationHours <= s.maxDurationHours)
      .filter((s) => {
        const openStart = s.openStartHour ?? 0;
        const openEnd = s.openEndHour ?? 24;
        if (openStart === 0 && openEnd === 24) return true;
        return startHour >= openStart && startHour < openEnd;
      })
      .map((s) => {
        const route =
          routesBySlot[s.id] ||
          fallbackRouteInfo(origin.latitude, origin.longitude, s.latitude, s.longitude);
        return { ...s, route };
      })
      .filter((s) => s.route.distanceMeters <= 1000) // Within 1 km radius
      .sort((a, b) => a.route.distanceMeters - b.route.distanceMeters);
  }, [slots, vehicleFilter, durationHours, startMillis, origin, routesBySlot]);

  useEffect(() => {
    let cancelled = false;
    async function loadRoutes() {
      const top = matchingSlots.slice(0, 6);
      const entries = await Promise.all(
        top.map(async (s) => {
          const r = await fetchDrivingRoute(
            origin.latitude,
            origin.longitude,
            s.latitude,
            s.longitude
          );
          return [s.id, r];
        })
      );
      if (!cancelled) {
        setRoutesBySlot(Object.fromEntries(entries));
      }
    }
    if (matchingSlots.length > 0) loadRoutes();
    return () => {
      cancelled = true;
    };
  }, [origin.latitude, origin.longitude, slots.length, vehicleFilter]);

  const handleUseGps = async () => {
    const { status } = await Location.requestForegroundPermissionsAsync();
    if (status !== 'granted') {
      Alert.alert('Permission needed', 'Enable location permission to use live GPS.');
      return;
    }
    const loc = await Location.getCurrentPositionAsync({});
    setOrigin({
      latitude: loc.coords.latitude,
      longitude: loc.coords.longitude,
      label: 'YOU',
    });
  };

  const handleConfirmBooking = async () => {
    if (!selectedSlot) return;
    setBookingBusy(true);
    try {
      await bookSlotAtomic({
        slotId: selectedSlot.id,
        userId: currentUser.uid,
        riderName: currentUser.name,
        startMillis,
        endMillis,
      });
      setConfirmedBooking({ ...selectedSlot, startMillis, endMillis });
      setSelectedSlot(null);
    } catch (e) {
      Alert.alert('Booking failed', e.message || 'Could not reserve slot.');
    } finally {
      setBookingBusy(false);
    }
  };

  const openNavigation = (lat, lon) => {
    const url =
      Platform.OS === 'android'
        ? `google.navigation:q=${lat},${lon}`
        : `https://www.google.com/maps/dir/?api=1&destination=${lat},${lon}`;
    Linking.openURL(url).catch(() =>
      Linking.openURL(`https://www.google.com/maps/dir/?api=1&destination=${lat},${lon}`)
    );
  };

  return (
    <View style={styles.container}>
      <MapView
        style={styles.map}
        region={{
          latitude: origin.latitude,
          longitude: origin.longitude,
          latitudeDelta: 0.025,
          longitudeDelta: 0.025,
        }}
      >
        <Marker coordinate={{ latitude: origin.latitude, longitude: origin.longitude }}>
          <View style={styles.originBadge}>
            <Text style={styles.originBadgeText}>{origin.label}</Text>
          </View>
        </Marker>

        {matchingSlots.map((slot) => (
          <Marker
            key={slot.id}
            coordinate={{ latitude: slot.latitude, longitude: slot.longitude }}
            title={`${slot.landName} (${slot.vehicleType})`}
            description={`₹${slot.pricePerHour}/hr`}
            pinColor={slot.vehicleType === '2W' ? '#1E8E3E' : '#E37400'}
            onPress={() => setSelectedSlot(slot)}
          />
        ))}

        {/* Secondary lighter routes */}
        {matchingSlots.slice(1, 5).map((slot) => (
          <Polyline
            key={`route-${slot.id}`}
            coordinates={slot.route.coordinates}
            strokeColor="rgba(26, 115, 232, 0.35)"
            strokeWidth={3}
          />
        ))}
        {/* Primary bold route */}
        {matchingSlots[0]?.route?.coordinates && (
          <Polyline
            coordinates={matchingSlots[0].route.coordinates}
            strokeColor="#1A73E8"
            strokeWidth={5}
          />
        )}
      </MapView>

      {/* Floating Search & Filters */}
      <View style={styles.overlayTop}>
        <View style={styles.searchBox}>
          <Ionicons name="search" size={18} color="#5F6368" />
          <TextInput
            style={styles.searchInput}
            placeholder="Search area or landmark..."
            value={searchText}
            onChangeText={setSearchText}
          />
          <TouchableOpacity onPress={handleUseGps} style={styles.gpsBtn}>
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
                  setOrigin({
                    latitude: item.latitude,
                    longitude: item.longitude,
                    label: 'GO',
                  });
                  setSearchText(item.name.split(',')[0]);
                  setSuggestions([]);
                }}
              >
                <Text numberOfLines={1} style={styles.dropdownText}>
                  {item.name}
                </Text>
              </TouchableOpacity>
            ))}
          </View>
        )}

        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.chipsScroll}>
          {['ALL', '2W', '4W'].map((vt) => (
            <TouchableOpacity
              key={vt}
              style={[styles.chip, vehicleFilter === vt && styles.chipActive]}
              onPress={() => setVehicleFilter(vt)}
            >
              <Text style={[styles.chipText, vehicleFilter === vt && styles.chipTextActive]}>
                {vt === 'ALL' ? 'All' : vt}
              </Text>
            </TouchableOpacity>
          ))}
          {[0, 1, 2, 4].map((off) => (
            <TouchableOpacity
              key={`start-${off}`}
              style={[styles.chip, startOffsetHours === off && styles.chipActive]}
              onPress={() => setStartOffsetHours(off)}
            >
              <Text
                style={[styles.chipText, startOffsetHours === off && styles.chipTextActive]}
              >
                {off === 0 ? 'Now' : `+${off}h`}
              </Text>
            </TouchableOpacity>
          ))}
          {[1, 2, 4, 8, 12, 24].map((hrs) => (
            <TouchableOpacity
              key={`dur-${hrs}`}
              style={[styles.chip, durationHours === hrs && styles.chipActive]}
              onPress={() => {
                setDurationHours(hrs);
                setCustomDuration(String(hrs));
              }}
            >
              <Text style={[styles.chipText, durationHours === hrs && styles.chipTextActive]}>
                {hrs}h
              </Text>
            </TouchableOpacity>
          ))}
        </ScrollView>
      </View>

      {/* Bottom Sheet */}
      <View style={styles.sheet}>
        <View style={styles.sheetHeader}>
          <Text style={styles.sheetTitle}>
            Nearby ({matchingSlots.length} within 1 km)
          </Text>
          <Text style={styles.timeRange}>
            {formatTimeShort(startMillis)} → {formatTimeShort(endMillis)}
          </Text>
        </View>
        <FlatList
          data={matchingSlots}
          keyExtractor={(item) => item.id}
          renderItem={({ item }) => (
            <TouchableOpacity style={styles.card} onPress={() => setSelectedSlot(item)}>
              <View style={styles.cardLeft}>
                <Text style={styles.cardTitle}>{item.landName}</Text>
                <Text style={styles.cardMeta}>
                  {item.vehicleType} · ₹{item.pricePerHour}/hr ·{' '}
                  {formatRouteBadge(item.route.distanceMeters, item.route.durationSeconds)}
                </Text>
              </View>
              <View style={styles.bookPill}>
                <Text style={styles.bookPillText}>Book</Text>
              </View>
            </TouchableOpacity>
          )}
          ListEmptyComponent={
            <Text style={styles.emptyText}>No available slots within 1 km.</Text>
          }
        />
      </View>

      {/* Booking Confirmation Modal */}
      <Modal visible={!!selectedSlot} transparent animationType="slide">
        <View style={styles.modalBackdrop}>
          <View style={styles.modalCard}>
            <Text style={styles.modalTitle}>{selectedSlot?.landName}</Text>
            <Text style={styles.modalSub}>
              {selectedSlot?.vehicleType} · {formatTimeShort(startMillis)} →{' '}
              {formatTimeShort(endMillis)} ({durationHours}h)
            </Text>
            <View style={styles.durRow}>
              <Text style={styles.durLabel}>Custom hours (1–24):</Text>
              <TextInput
                style={styles.durInput}
                keyboardType="numeric"
                value={customDuration}
                onChangeText={(t) => {
                  const cleaned = t.replace(/[^0-9]/g, '');
                  setCustomDuration(cleaned);
                  const n = parseInt(cleaned, 10);
                  if (!isNaN(n) && n >= 1) {
                    setDurationHours(Math.min(24, n));
                  }
                }}
              />
            </View>
            <Text style={styles.modalPrice}>
              Total: ₹{(selectedSlot?.pricePerHour || 0) * durationHours}
            </Text>
            <View style={styles.modalActions}>
              <TouchableOpacity
                style={styles.cancelBtn}
                onPress={() => setSelectedSlot(null)}
                disabled={bookingBusy}
              >
                <Text style={styles.cancelText}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.confirmBtn}
                onPress={handleConfirmBooking}
                disabled={bookingBusy}
              >
                {bookingBusy ? (
                  <ActivityIndicator color="#fff" />
                ) : (
                  <Text style={styles.confirmText}>Confirm Booking</Text>
                )}
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* Booking Confirmed + Navigate Modal */}
      <Modal visible={!!confirmedBooking} transparent animationType="fade">
        <View style={styles.modalBackdrop}>
          <View style={styles.modalCard}>
            <Text style={styles.modalTitle}>Booking Confirmed!</Text>
            <Text style={styles.modalSub}>
              {confirmedBooking?.landName} ({confirmedBooking?.vehicleType})
            </Text>
            <Text style={styles.modalSub}>
              {formatTimeShort(confirmedBooking?.startMillis)} →{' '}
              {formatTimeShort(confirmedBooking?.endMillis)}
            </Text>
            <View style={[styles.modalActions, { marginTop: 16 }]}>
              <TouchableOpacity
                style={styles.cancelBtn}
                onPress={() => setConfirmedBooking(null)}
              >
                <Text style={styles.cancelText}>Done</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.confirmBtn}
                onPress={() => {
                  openNavigation(confirmedBooking.latitude, confirmedBooking.longitude);
                  setConfirmedBooking(null);
                }}
              >
                <Text style={styles.confirmText}>Navigate</Text>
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
  map: { flex: 1 },
  originBadge: {
    backgroundColor: '#1A73E8',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 12,
    borderWidth: 2,
    borderColor: '#fff',
  },
  originBadgeText: { color: '#fff', fontWeight: '800', fontSize: 11 },
  slotPin: {
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 12,
    borderWidth: 2,
    borderColor: '#fff',
  },
  slotPinText: { color: '#fff', fontWeight: '800', fontSize: 11 },
  overlayTop: { position: 'absolute', top: 12, left: 12, right: 12 },
  searchBox: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#fff',
    borderRadius: 24,
    paddingHorizontal: 14,
    paddingVertical: 8,
    elevation: 4,
  },
  searchInput: { flex: 1, marginLeft: 8, fontSize: 15 },
  gpsBtn: { padding: 4 },
  dropdown: {
    backgroundColor: '#fff',
    borderRadius: 12,
    marginTop: 4,
    elevation: 4,
    overflow: 'hidden',
  },
  dropdownItem: { padding: 12, borderBottomWidth: 1, borderBottomColor: '#eee' },
  dropdownText: { fontSize: 14, color: '#202124' },
  chipsScroll: { marginTop: 8 },
  chip: {
    backgroundColor: '#fff',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 16,
    elevation: 2,
    marginRight: 6,
  },
  chipActive: { backgroundColor: '#1A73E8' },
  chipText: { fontSize: 13, color: '#3C4043', fontWeight: '600' },
  chipTextActive: { color: '#fff' },
  sheet: {
    height: '36%',
    backgroundColor: '#fff',
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    padding: 16,
    elevation: 8,
  },
  sheetHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 10,
  },
  sheetTitle: { fontSize: 16, fontWeight: '700', color: '#202124' },
  timeRange: { fontSize: 12, color: '#1A73E8', fontWeight: '600' },
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: 12,
    backgroundColor: '#F8F9FA',
    borderRadius: 12,
    marginBottom: 8,
  },
  cardLeft: { flex: 1, paddingRight: 10 },
  cardTitle: { fontSize: 15, fontWeight: '600', color: '#202124' },
  cardMeta: { fontSize: 13, color: '#5F6368', marginTop: 2 },
  bookPill: {
    backgroundColor: '#1A73E8',
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 18,
  },
  bookPillText: { color: '#fff', fontWeight: '700', fontSize: 13 },
  emptyText: { textAlign: 'center', color: '#5F6368', marginTop: 20 },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.4)',
    justifyContent: 'flex-end',
  },
  modalCard: {
    backgroundColor: '#fff',
    padding: 20,
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
  },
  modalTitle: { fontSize: 18, fontWeight: '700', color: '#202124' },
  modalSub: { fontSize: 14, color: '#5F6368', marginTop: 6 },
  durRow: { flexDirection: 'row', alignItems: 'center', marginTop: 10, gap: 10 },
  durLabel: { fontSize: 13, color: '#3C4043' },
  durInput: {
    borderWidth: 1,
    borderColor: '#DADCE0',
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 4,
    width: 60,
    textAlign: 'center',
  },
  modalPrice: { fontSize: 20, fontWeight: '700', color: '#1E8E3E', marginVertical: 12 },
  modalActions: { flexDirection: 'row', gap: 12 },
  cancelBtn: {
    flex: 1,
    padding: 14,
    borderRadius: 12,
    backgroundColor: '#F1F3F4',
    alignItems: 'center',
  },
  cancelText: { fontWeight: '600', color: '#3C4043' },
  confirmBtn: {
    flex: 2,
    padding: 14,
    borderRadius: 12,
    backgroundColor: '#1A73E8',
    alignItems: 'center',
  },
  confirmText: { fontWeight: '700', color: '#fff' },
});
