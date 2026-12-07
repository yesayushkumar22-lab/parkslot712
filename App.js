import React, { useState } from 'react';
import { StatusBar, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import BookingScreen from './src/screens/BookingScreen';
import ListingScreen from './src/screens/ListingScreen';

const DEMO_USER = {
  uid: 'demo-owner',
  name: 'Anushka',
  email: 'anushka@parkslot.app',
};

export default function App() {
  const [activeTab, setActiveTab] = useState('Booking');

  return (
    <SafeAreaProvider>
      <SafeAreaView style={styles.root}>
        <StatusBar barStyle="dark-content" backgroundColor="#fff" />
        <View style={styles.content}>
          {activeTab === 'Booking' ? (
            <BookingScreen currentUser={DEMO_USER} />
          ) : (
            <ListingScreen currentUser={DEMO_USER} />
          )}
        </View>

        <View style={styles.tabBar}>
          <TouchableOpacity
            style={styles.tabItem}
            onPress={() => setActiveTab('Booking')}
          >
            <Ionicons
              name={activeTab === 'Booking' ? 'map' : 'map-outline'}
              size={22}
              color={activeTab === 'Booking' ? '#1A73E8' : '#5F6368'}
            />
            <Text
              style={[
                styles.tabLabel,
                activeTab === 'Booking' && styles.tabLabelActive,
              ]}
            >
              Booking
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.tabItem}
            onPress={() => setActiveTab('Listing')}
          >
            <Ionicons
              name={activeTab === 'Listing' ? 'list' : 'list-outline'}
              size={22}
              color={activeTab === 'Listing' ? '#1A73E8' : '#5F6368'}
            />
            <Text
              style={[
                styles.tabLabel,
                activeTab === 'Listing' && styles.tabLabelActive,
              ]}
            >
              Listing
            </Text>
          </TouchableOpacity>
        </View>
      </SafeAreaView>
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#fff' },
  content: { flex: 1 },
  tabBar: {
    flexDirection: 'row',
    borderTopWidth: 1,
    borderTopColor: '#E8EAED',
    backgroundColor: '#fff',
    paddingVertical: 8,
  },
  tabItem: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  tabLabel: { fontSize: 12, color: '#5F6368', marginTop: 2, fontWeight: '600' },
  tabLabelActive: { color: '#1A73E8' },
});
