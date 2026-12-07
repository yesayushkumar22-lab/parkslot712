import { initializeApp, getApps } from 'firebase/app';
import { getAuth } from 'firebase/auth';
import { getFirestore } from 'firebase/firestore';

// Existing ParkSlot Firebase project: gen-lang-client-0233152883
// Named Firestore DB: ai-studio-android-parkslot-086b1baa-a33a-4cb6-9427-f8fb2830333c
const firebaseConfig = {
  apiKey: process.env.EXPO_PUBLIC_FIREBASE_API_KEY || 'YOUR_WEB_API_KEY',
  authDomain: 'gen-lang-client-0233152883.firebaseapp.com',
  projectId: 'gen-lang-client-0233152883',
  storageBucket: 'gen-lang-client-0233152883.firebasestorage.app',
  messagingSenderId: process.env.EXPO_PUBLIC_FIREBASE_MESSAGING_SENDER_ID || 'YOUR_SENDER_ID',
  appId: process.env.EXPO_PUBLIC_FIREBASE_APP_ID || 'YOUR_WEB_APP_ID',
};

const app = getApps().length === 0 ? initializeApp(firebaseConfig) : getApps()[0];
export const auth = getAuth(app);
export const db = getFirestore(
  app,
  'ai-studio-android-parkslot-086b1baa-a33a-4cb6-9427-f8fb2830333c'
);
export const isFirebaseConfigured =
  firebaseConfig.apiKey !== 'YOUR_WEB_API_KEY' && firebaseConfig.appId !== 'YOUR_WEB_APP_ID';
