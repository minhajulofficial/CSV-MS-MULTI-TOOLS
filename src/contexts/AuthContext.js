import React, { createContext, useContext, useState, useEffect } from 'react';
import {
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  signOut,
  onAuthStateChanged,
  updateProfile,
  GoogleAuthProvider,
  signInWithPopup,
  sendPasswordResetEmail,
} from 'firebase/auth';
import { doc, setDoc, getDoc, updateDoc, serverTimestamp } from 'firebase/firestore';
import { auth, db } from '../firebase/config';

const AuthContext = createContext();

const ADMIN_EMAILS = ['minhajulofficial.bd@gmail.com'];
const INITIAL_CREDITS = 50;

export function useAuth() {
  return useContext(AuthContext);
}

export function AuthProvider({ children }) {
  const [currentUser, setCurrentUser] = useState(null);
  const [loading, setLoading] = useState(true);
  const [credits, setCredits] = useState(0);
  const [isAdmin, setIsAdmin] = useState(false);
  const [userProfile, setUserProfile] = useState(null);

  async function loadUserProfile(user) {
    if (!user) {
      setCredits(0);
      setIsAdmin(false);
      setUserProfile(null);
      return;
    }
    try {
      const userDoc = await getDoc(doc(db, 'users', user.uid));
      if (userDoc.exists()) {
        const data = userDoc.data();
        setCredits(data.credits ?? INITIAL_CREDITS);
        setIsAdmin(ADMIN_EMAILS.includes(user.email?.toLowerCase()));
        setUserProfile(data);
      } else {
        setCredits(INITIAL_CREDITS);
        setIsAdmin(ADMIN_EMAILS.includes(user.email?.toLowerCase()));
        setUserProfile(null);
      }
    } catch (err) {
      console.error('Failed to load profile:', err);
      setCredits(INITIAL_CREDITS);
      setIsAdmin(ADMIN_EMAILS.includes(user.email?.toLowerCase()));
    }
  }

  async function signup(email, password, displayName) {
    const result = await createUserWithEmailAndPassword(auth, email, password);
    await updateProfile(result.user, { displayName });
    await setDoc(doc(db, 'users', result.user.uid), {
      uid: result.user.uid,
      email,
      displayName,
      createdAt: serverTimestamp(),
      plan: 'free',
      credits: INITIAL_CREDITS,
      role: ADMIN_EMAILS.includes(email.toLowerCase()) ? 'admin' : 'user',
    });
    setCredits(INITIAL_CREDITS);
    setIsAdmin(ADMIN_EMAILS.includes(email.toLowerCase()));
    return result;
  }

  function login(email, password) {
    return signInWithEmailAndPassword(auth, email, password);
  }

  async function loginWithGoogle() {
    const provider = new GoogleAuthProvider();
    const result = await signInWithPopup(auth, provider);
    const userDoc = await getDoc(doc(db, 'users', result.user.uid));
    if (!userDoc.exists()) {
      await setDoc(doc(db, 'users', result.user.uid), {
        uid: result.user.uid,
        email: result.user.email,
        displayName: result.user.displayName,
        photoURL: result.user.photoURL,
        createdAt: serverTimestamp(),
        plan: 'free',
        credits: INITIAL_CREDITS,
        role: ADMIN_EMAILS.includes(result.user.email?.toLowerCase()) ? 'admin' : 'user',
      });
      setCredits(INITIAL_CREDITS);
    }
    return result;
  }

  function resetPassword(email) {
    return sendPasswordResetEmail(auth, email);
  }

  async function spendCredits(amount = 1) {
    if (!currentUser) return false;
    if (isAdmin) return true; // admin has unlimited
    if (credits < amount) return false;
    const newCredits = credits - amount;
    setCredits(newCredits);
    try {
      await updateDoc(doc(db, 'users', currentUser.uid), { credits: newCredits });
    } catch (err) {
      console.error('Failed to update credits:', err);
    }
    return true;
  }

  async function addCredits(userId, amount) {
    if (!isAdmin) return false;
    try {
      const userDoc = await getDoc(doc(db, 'users', userId));
      if (userDoc.exists()) {
        const current = userDoc.data().credits || 0;
        await updateDoc(doc(db, 'users', userId), { credits: current + amount });
        if (userId === currentUser?.uid) {
          setCredits(current + amount);
        }
        return true;
      }
    } catch (err) {
      console.error('Failed to add credits:', err);
    }
    return false;
  }

  function logout() {
    return signOut(auth);
  }

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (user) => {
      setCurrentUser(user);
      loadUserProfile(user);
      setLoading(false);
    });
    return unsubscribe;
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const value = {
    currentUser,
    userProfile,
    credits,
    isAdmin,
    signup,
    login,
    loginWithGoogle,
    resetPassword,
    spendCredits,
    addCredits,
    logout,
    loading,
  };

  return (
    <AuthContext.Provider value={value}>
      {children}
    </AuthContext.Provider>
  );
}
