import { initializeApp } from 'firebase/app';
import { getAuth } from 'firebase/auth';
import { getFirestore } from 'firebase/firestore';

// Note: We deliberately no longer wire in Firebase Storage. Extension
// bundle / icon binaries are stored in Supabase Storage (see
// `src/lib/supabase.js`) so the site works on the Firebase Spark
// (free) plan, where Storage is not enabled by default.

const firebaseConfig = {
  apiKey: process.env.REACT_APP_FIREBASE_API_KEY || "AIzaSyD8LRYTYnD7FJP1y3IJkr7Ohsr3uaz0Z6o",
  authDomain: process.env.REACT_APP_FIREBASE_AUTH_DOMAIN || "csvtree.firebaseapp.com",
  projectId: process.env.REACT_APP_FIREBASE_PROJECT_ID || "csvtree",
  storageBucket: process.env.REACT_APP_FIREBASE_STORAGE_BUCKET || "csvtree.firebasestorage.app",
  messagingSenderId: process.env.REACT_APP_FIREBASE_MESSAGING_SENDER_ID || "1043337886146",
  appId: process.env.REACT_APP_FIREBASE_APP_ID || "1:1043337886146:web:a3e5fb550c988061347e5b",
  measurementId: process.env.REACT_APP_FIREBASE_MEASUREMENT_ID || "G-MBR9HHGP0J",
};

const app = initializeApp(firebaseConfig);
export const auth = getAuth(app);
export const db = getFirestore(app);
export default app;
