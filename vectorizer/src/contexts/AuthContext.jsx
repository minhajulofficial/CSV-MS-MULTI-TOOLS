import React, { createContext, useContext, useState, useEffect } from 'react';
import {
  onAuthStateChanged,
  signOut as fbSignOut,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  GoogleAuthProvider,
  signInWithPopup,
  updateProfile,
} from 'firebase/auth';
import { doc, getDoc, setDoc, onSnapshot, serverTimestamp } from 'firebase/firestore';
import { auth, db } from '../firebase/config';

const AuthContext = createContext({ currentUser: null, userDoc: null, loading: true });

export function useAuth() {
  return useContext(AuthContext);
}

export function AuthProvider({ children }) {
  const [currentUser, setCurrentUser] = useState(null);
  const [userDoc, setUserDoc] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const unsubAuth = onAuthStateChanged(auth, (user) => {
      setCurrentUser(user);
      if (!user) {
        setUserDoc(null);
        setLoading(false);
      }
    });
    return unsubAuth;
  }, []);

  useEffect(() => {
    if (!currentUser) return;
    const unsubDoc = onSnapshot(
      doc(db, 'users', currentUser.uid),
      (snap) => {
        setUserDoc(snap.exists() ? snap.data() : null);
        setLoading(false);
      },
      () => setLoading(false)
    );
    return unsubDoc;
  }, [currentUser]);

  function signOut() {
    return fbSignOut(auth);
  }

  function login(email, password) {
    return signInWithEmailAndPassword(auth, email, password);
  }

  async function signup(email, password, displayName) {
    const result = await createUserWithEmailAndPassword(auth, email, password);
    if (displayName) {
      try { await updateProfile(result.user, { displayName }); } catch {}
    }
    // Same user-doc shape as the main site so credits/plans stay compatible.
    const ref = doc(db, 'users', result.user.uid);
    const snap = await getDoc(ref);
    if (!snap.exists()) {
      const settings = await getAppSettings().catch(() => null);
      const initialCredits = Number(settings?.defaultCredits) || 50;
      await setDoc(ref, {
        uid: result.user.uid,
        email: result.user.email || '',
        displayName: displayName || (result.user.email ? result.user.email.split('@')[0] : 'User'),
        photoURL: result.user.photoURL || '',
        plan: 'free',
        credits: initialCredits,
        creditsLifetime: initialCredits,
        creditsUsed: 0,
        generations: 0,
        blocked: false,
        planStartedAt: serverTimestamp(),
        planExpiresAt: null,
        planRenewalReminderSent: false,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    return result;
  }

  async function loginWithGoogle() {
    const provider = new GoogleAuthProvider();
    provider.setCustomParameters({ prompt: 'select_account' });
    const result = await signInWithPopup(auth, provider);
    const ref = doc(db, 'users', result.user.uid);
    const snap = await getDoc(ref);
    if (!snap.exists()) {
      const settings = await getAppSettings().catch(() => null);
      const initialCredits = Number(settings?.defaultCredits) || 50;
      await setDoc(ref, {
        uid: result.user.uid,
        email: result.user.email || '',
        displayName: result.user.displayName || 'User',
        photoURL: result.user.photoURL || '',
        plan: 'free',
        credits: initialCredits,
        creditsLifetime: initialCredits,
        creditsUsed: 0,
        generations: 0,
        blocked: false,
        planStartedAt: serverTimestamp(),
        planExpiresAt: null,
        planRenewalReminderSent: false,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    return result;
  }

  return (
    <AuthContext.Provider value={{ currentUser, userDoc, loading, signOut, logout: signOut, login, signup, loginWithGoogle }}>
      {children}
    </AuthContext.Provider>
  );
}
