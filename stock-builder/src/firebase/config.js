import { initializeApp } from 'firebase/app';
import { getAuth } from 'firebase/auth';
import { getFirestore } from 'firebase/firestore';

const firebaseConfig = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY || "AIzaSyD8LRYTYnD7FJP1y3IJkr7Ohsr3uaz0Z6o",
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN || "csvtree.firebaseapp.com",
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID || "csvtree",
  storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET || "csvtree.firebasestorage.app",
  messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID || "1043337886146",
  appId: import.meta.env.VITE_FIREBASE_APP_ID || "1:1043337886146:web:a3e5fb550c988061347e5b",
};

const app = initializeApp(firebaseConfig);
export const auth = getAuth(app);
export const db = getFirestore(app);
export default app;
