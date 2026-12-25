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
  subscribeToTierApiKeys,
  consumeCredits,
  subscribeToOwnAdminRole,
  clearKnownAdminEmails,
  isSuperAdmin,
} from '../services/userService';
import { setAdminKeys, setCurrentUserPlan, setTierAdminKeys, hydrateApiKeysFromCloud, setIdTokenProvider, setCurrentUserUid } from '../services/aiApi';
import { resetKeySyncCache } from '../services/keySync';
import { DEFAULT_EXTENSION_CONFIG, subscribeToExtensionConfig } from '../services/extensionConfigService';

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
  const [extConfig, setExtConfig] = useState(DEFAULT_EXTENSION_CONFIG);
  // Admin role: 'superadmin' | 'admin' | null. Super Admin resolves
  // instantly from the hardcoded email; regular Admins resolve from
  // their admins/{email} doc (live, so removal takes effect without
  // reload). adminRoleLoading is true only while that first check is
  // in flight for a signed-in non-superadmin — UI must not flash
  // admin controls or bounce an Admin off /admin during it.
  const [adminRole, setAdminRole] = useState(null);
  const [adminRoleLoading, setAdminRoleLoading] = useState(false);

  // Wire the Firebase ID-token provider for server-side pool calls
  // (POST /api/ai-pool). The token is fetched fresh on every pool call;
  // when signed out `auth.currentUser` is null, so pool attempts fail
  // fast and routing falls through to admin keys (aiApi.js).
  useEffect(() => {
    setIdTokenProvider(() => auth.currentUser?.getIdToken());
  }, []);

  const refreshUserDoc = useCallback(async (user) => {
    const target = user || currentUser;
    if (!target) {
      setUserDoc(null);
      setAdminKeys({});
      setCurrentUserPlan('free');
      setTierAdminKeys({});
      return null;
    }
    const data = await ensureUserDoc(target);
    setUserDoc(data);
    setAdminKeys(data?.adminApiKeys || {});
    setCurrentUserPlan(data?.plan || 'free');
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
    let unsubscribeTier = null;
    let unsubscribeAdminRole = null;
    let currentTier = null;
    // Firestore removes an errored onSnapshot listener, so a transient
    // error (live: "INTERNAL ASSERTION FAILED" right after sign-in)
    // used to kill live updates for the rest of the session — the
    // header balance then froze mid-batch. Both subscriptions below
    // resubscribe with backoff instead.
    const DOC_RETRY_DELAYS = [2000, 5000, 10000, 30000, 60000];
    let docRetryTimer = null;
    let docRetryAttempt = 0;
    let tierRetryTimer = null;

    // Switches the tier-keys subscription whenever the user's plan
    // changes so we always inject the right tier-scoped admin keys
    // (or none when signed out).
    const syncTierSubscription = (plan, force = false) => {
      const next = plan || null;
      if (next === currentTier && !force) return;
      if (unsubscribeTier) {
        try { unsubscribeTier(); } catch {}
        unsubscribeTier = null;
      }
      currentTier = next;
      if (!next) {
        setTierAdminKeys({});
        return;
      }
      unsubscribeTier = subscribeToTierApiKeys(next, (keys) => {
        setTierAdminKeys({ [next]: keys || {} });
      }, () => {
        // Listener died on a transient error — re-subscribe after a
        // short delay so tier admin keys come back without a reload.
        if (tierRetryTimer) clearTimeout(tierRetryTimer);
        tierRetryTimer = setTimeout(() => syncTierSubscription(currentTier, true), 5000);
      });
    };

    const subscribeUserDoc = (uid) => {
      if (unsubscribeDoc) {
        try { unsubscribeDoc(); } catch {}
        unsubscribeDoc = null;
      }
      unsubscribeDoc = subscribeToUserDoc(uid, (data) => {
        if (data) {
          docRetryAttempt = 0; // healthy again
          setUserDoc(data);
          setAdminKeys(data.adminApiKeys || {});
          setCurrentUserPlan(data.plan || 'free');
          syncTierSubscription(data.plan || 'free');
        }
      }, () => {
        // Listener died on a transient error — resubscribe with
        // backoff so the credit balance keeps updating.
        if (docRetryAttempt >= DOC_RETRY_DELAYS.length) return;
        const delay = DOC_RETRY_DELAYS[docRetryAttempt];
        docRetryAttempt += 1;
        if (docRetryTimer) clearTimeout(docRetryTimer);
        docRetryTimer = setTimeout(() => subscribeUserDoc(uid), delay);
      });
    };

    const unsubscribe = onAuthStateChanged(auth, async (user) => {
      setCurrentUser(user);
      if (unsubscribeDoc) {
        unsubscribeDoc();
        unsubscribeDoc = null;
      }
      if (unsubscribeAdminRole) { unsubscribeAdminRole(); unsubscribeAdminRole = null; }
      clearKnownAdminEmails();
      if (user) {
        if (isSuperAdmin(user)) {
          setAdminRole('superadmin');
          setAdminRoleLoading(false);
        } else {
          setAdminRole(null);
          setAdminRoleLoading(true);
        }
        unsubscribeAdminRole = subscribeToOwnAdminRole(user, (role) => {
          setAdminRole(role);
          setAdminRoleLoading(false);
        });
        // Wire the per-user key store (PLAN3) BEFORE hydration reads
        // it: from here on the local store is this user's namespaced
        // bucket, never the retired device-wide one.
        setCurrentUserUid(user.uid);
        try {
          const data = await ensureUserDoc(user);
          setUserDoc(data);
          setAdminKeys(data?.adminApiKeys || {});
          setCurrentUserPlan(data?.plan || 'free');
          syncTierSubscription(data?.plan || 'free');
          // Pull any provider keys saved on another device (e.g. the
          // Chrome extension) into this tab's localStorage. Failures
          // are silent — local keys remain authoritative.
          hydrateApiKeysFromCloud()
            .catch(() => {})
            .finally(() => {
              // Tell the API Hub quest (and any other key UI) to
              // re-read the store now that hydration has landed.
              try { window.dispatchEvent(new CustomEvent('csvtree:keys-hydrated')); } catch {}
            });
        } catch (err) {
          const data = await getUserDoc(user.uid).catch(() => null);
          setUserDoc(data);
          setAdminKeys(data?.adminApiKeys || {});
          setCurrentUserPlan(data?.plan || 'free');
          syncTierSubscription(data?.plan || 'free');
        }
        // Live-subscribe so credit balance reflects admin grants and
        // self-decrements without requiring a manual refresh.
        // Resubscribes with backoff if the listener dies on a
        // transient error (see subscribeUserDoc above).
        subscribeUserDoc(user.uid);
      } else {
        if (docRetryTimer) { clearTimeout(docRetryTimer); docRetryTimer = null; }
        if (tierRetryTimer) { clearTimeout(tierRetryTimer); tierRetryTimer = null; }
        docRetryAttempt = 0;
        setUserDoc(null);
        setAdminKeys({});
        setCurrentUserPlan('free');
        syncTierSubscription(null);
        // No signed-in user: the per-user key store is empty from here
        // on (PLAN3) — the retired device-wide bucket is never read.
        setCurrentUserUid(null);
        setAdminRole(null);
        setAdminRoleLoading(false);
        // Drop the debounce snapshot so the next sign-in's first
        // mirror to Firestore isn't suppressed as a duplicate.
        resetKeySyncCache();
      }
      setLoading(false);
    });

    // Mirror the admin-controlled extension credit policy
    // (chargeCredits, creditsPerGeneration) to the extension. The
    // site-bridge forwards it alongside the user doc so the extension
    // deducts the exact per-generation cost the admin configured
    // instead of a hardcoded 1.
    const unsubscribeExtConfig = subscribeToExtensionConfig((config) => {
      setExtConfig(config || { ...DEFAULT_EXTENSION_CONFIG });
    });

    return () => {
      if (docRetryTimer) clearTimeout(docRetryTimer);
      if (tierRetryTimer) clearTimeout(tierRetryTimer);
      if (unsubscribeDoc) unsubscribeDoc();
      if (unsubscribeTier) {
        try { unsubscribeTier(); } catch {}
      }
      if (unsubscribeAdminRole) unsubscribeAdminRole();
      try { unsubscribeExtConfig(); } catch {}
      unsubscribe();
    };
  }, []);

  const value = {
    currentUser,
    userDoc,
    loading,
    adminRole,
    adminRoleLoading,
    isAdminUser: adminRole !== null,
    isSuperAdminUser: adminRole === 'superadmin',
    authError,
    signup,
    login,
    loginWithGoogle,
    logout,
    resetPassword,
    updateDisplayName,
    refreshUserDoc,
  };

  // Broadcast the live userDoc to the Chrome extension's site bridge.
  // The bridge runs in this same MAIN world (injected by
  // `site-bridge-main.js`) and forwards the payload to the extension
  // background SW via the isolated-world half. Side panel shows it
  // as an avatar + name + credits chip.
  useEffect(() => {
    if (typeof window === 'undefined') return;
    try {
      window.dispatchEvent(new CustomEvent('csvtree:user-sync', {
        detail: {
          userDoc: userDoc
            ? {
              uid: userDoc.uid || currentUser?.uid || '',
              email: userDoc.email || currentUser?.email || '',
              displayName: userDoc.displayName || currentUser?.displayName || '',
              photoURL: userDoc.photoURL || currentUser?.photoURL || '',
              plan: userDoc.plan || 'free',
              credits: Number(userDoc.credits) || 0,
              creditsLifetime: Number(userDoc.creditsLifetime) || 0,
              creditsUsed: Number(userDoc.creditsUsed) || 0,
              generations: Number(userDoc.generations) || 0,
              blocked: !!userDoc.blocked,
              planStartedAt: userDoc.planStartedAt || null,
              planExpiresAt: userDoc.planExpiresAt || null,
              planRenewalReminderSent: !!userDoc.planRenewalReminderSent,
            }
            : null,
          extConfig: {
            chargeCredits: !!extConfig.chargeCredits,
            creditsPerGeneration: Number(extConfig.creditsPerGeneration) || 0,
          },
        },
      }));
    } catch {}
  }, [userDoc, currentUser, extConfig]);

  // Honor extension-driven credit debits. Every successful prompt
  // generation in the Chrome extension fires this event via the site
  // bridge; we call the same consumeCredits() the site itself uses so
  // the user pays the exact same cost regardless of where they hit
  // the tool from. Dedup by jobId so a fan-out across multiple open
  // csvtree tabs only deducts once per generation.
  useEffect(() => {
    if (typeof window === 'undefined') return undefined;
    const seenJobs = new Set();
    const handler = async (e) => {
      const detail = (e && e.detail) || {};
      const uid = currentUser?.uid;
      if (!uid) return; // nothing to debit if signed out
      const jobId = detail.jobId || `${Date.now()}-${Math.random()}`;
      if (seenJobs.has(jobId)) return;
      seenJobs.add(jobId);
      // Keep the set bounded so it doesn't grow unbounded across
      // long-lived tabs (the user only triggers a handful of
      // generations per minute).
      if (seenJobs.size > 200) {
        const it = seenJobs.values();
        for (let i = 0; i < 100; i++) seenJobs.delete(it.next().value);
      }
      // The extension only fires this when the admin policy charges a
      // positive per-generation cost, so debit the exact amount (may be
      // fractional, e.g. 0.5). `consumeCredits` uses a Firestore
      // increment so fractional values are handled natively.
      const amount = Math.max(0, Number(detail.amount) || 0);
      if (amount <= 0) return;
      try {
        await consumeCredits(uid, amount);
      } catch {
        // Firestore failures are surfaced on the next read; the
        // extension will see the unchanged balance and the user can
        // retry. We don't toast on the site side because the
        // extension is the originator of this action.
      }
    };
    window.addEventListener('csvtree:extension-credit-debit', handler);
    return () => window.removeEventListener('csvtree:extension-credit-debit', handler);
  }, [currentUser]);

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}


