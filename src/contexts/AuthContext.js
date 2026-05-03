import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import {
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  signOut,
  onAuthStateChanged,
  updateProfile,
  GoogleAuthProvider,
  signInWithPopup,
  signInWithRedirect,
  getRedirectResult,
  sendPasswordResetEmail,
} from 'firebase/auth';
import { auth } from '../firebase/config';
import {
  ensureUserDoc,
  getUserDoc,
  updateUserProfile,
  subscribeToUserDoc,
} from '../services/userService';
import { setAdminKeys } from '../services/aiApi';

const AuthContext = createContext();

export function useAuth() {
  return useContext(AuthContext);
}

function isMobile() {
  if (typeof navigator === 'undefined') return false;
  return /Android|iPhone|iPad|iPod|Opera Mini|Mobile/i.test(navigator.userAgent);
}

export function AuthProvider({ children }) {
  const [currentUser, setCurrentUser] = useState(null);
  const [userDoc, setUserDoc] = useState(null);
  const [loading, setLoading] = useState(true);
  const [authError, setAuthError] = useState(null);

  const refreshUserDoc = useCallback(async (user) => {
    const target = user || currentUser;
    if (!target) {
      setUserDoc(null);
      setAdminKeys({});
      return null;
    }
    const data = await ensureUserDoc(target);
    setUserDoc(data);
    setAdminKeys(data?.adminApiKeys || {});
    return data;
  }, [currentUser]);

  async function signup(email, password, displayName) {
    const result = await createUserWithEmailAndPassword(auth, email, password);
    if (displayName) await updateProfile(result.user, { displayName });
    await ensureUserDoc({ ...result.user, displayName: displayName || result.user.displayName });
    return result;
  }

  function login(email, password) {
    return signInWithEmailAndPassword(auth, email, password);
  }

  async function loginWithGoogle({ forceRedirect = false } = {}) {
    const provider = new GoogleAuthProvider();
    provider.setCustomParameters({ prompt: 'select_account' });
    if (forceRedirect || isMobile()) {
      await signInWithRedirect(auth, provider);
      return null;
    }
    try {
      const result = await signInWithPopup(auth, provider);
      await ensureUserDoc(result.user);
      return result;
    } catch (err) {
      if (
        err.code === 'auth/popup-blocked' ||
        err.code === 'auth/popup-closed-by-user' ||
        err.code === 'auth/cancelled-popup-request' ||
        err.code === 'auth/operation-not-supported-in-this-environment'
      ) {
        await signInWithRedirect(auth, provider);
        return null;
      }
      throw err;
    }
  }

  function logout() {
    return signOut(auth);
  }

  function resetPassword(email) {
    return sendPasswordResetEmail(auth, email);
  }

  async function updateDisplayName(displayName) {
    if (!auth.currentUser) return;
    await updateProfile(auth.currentUser, { displayName });
    await updateUserProfile(auth.currentUser.uid, { displayName });
    await refreshUserDoc(auth.currentUser);
  }

  useEffect(() => {
    getRedirectResult(auth)
      .then((res) => {
        if (res?.user) {
          ensureUserDoc(res.user).catch(() => {});
        }
      })
      .catch((err) => {
        if (err && err.code && err.code !== 'auth/no-redirect-result') {
          setAuthError(err);
        }
      });

    let unsubscribeDoc = null;

    const unsubscribe = onAuthStateChanged(auth, async (user) => {
      setCurrentUser(user);
      if (unsubscribeDoc) {
        unsubscribeDoc();
        unsubscribeDoc = null;
      }
      if (user) {
        try {
          const data = await ensureUserDoc(user);
          setUserDoc(data);
          setAdminKeys(data?.adminApiKeys || {});
        } catch (err) {
          const data = await getUserDoc(user.uid).catch(() => null);
          setUserDoc(data);
          setAdminKeys(data?.adminApiKeys || {});
        }
        // Live-subscribe so credit balance reflects admin grants and
        // self-decrements without requiring a manual refresh.
        unsubscribeDoc = subscribeToUserDoc(user.uid, (data) => {
          if (data) {
            setUserDoc(data);
            setAdminKeys(data.adminApiKeys || {});
          }
        });
      } else {
        setUserDoc(null);
        setAdminKeys({});
      }
      setLoading(false);
    });
    return () => {
      if (unsubscribeDoc) unsubscribeDoc();
      unsubscribe();
    };
  }, []);

  const value = {
    currentUser,
    userDoc,
    loading,
    authError,
    signup,
    login,
    loginWithGoogle,
    logout,
    resetPassword,
    updateDisplayName,
    refreshUserDoc,
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
