// Native Firebase Auth + Firestore inside the extension.
//
// In v0.4.0 and earlier the extension piggybacked on csvtree.pro.bd:
// the site bridge content script read the live Firebase user doc and
// forwarded it via chrome.storage.local.userDoc. That works fine
// when the user already has the site open in a tab, but it's a hard
// dependency — a fresh Chrome profile that has never visited
// csvtree.pro.bd cannot use the extension at all.
//
// v0.5.0 adds **native** sign-in: the side panel asks Chrome for a
// Google OAuth access token (via chrome.identity.getAuthToken, gated
// by the `oauth2` block in manifest.json) and trades it for a
// Firebase session with `signInWithCredential`. The SW then talks to
// Firestore directly — no bridge required.
//
// The site bridge is kept as a fallback so users who skip the
// in-extension sign-in (e.g. they're already signed in on the site
// tab) keep working unchanged.

import {
  GoogleAuthProvider,
  signInWithCredential,
  signOut,
  onAuthStateChanged,
} from 'firebase/auth';
import {
  doc,
  onSnapshot,
  updateDoc,
  setDoc,
  getDoc,
  increment,
  serverTimestamp,
} from 'firebase/firestore';
import { auth, db } from './firebase.js';

// Granted by the Chrome Extension OAuth client in GCP. We don't need
// the OpenID Connect `id_token` since Firebase accepts a plain Google
// `access_token` via GoogleAuthProvider.credential(null, accessToken).
//
// `email` + `profile` give us the user's email + displayName +
// photoURL on first sign-in. `openid` is implicit on every Google
// OAuth client.
export const OAUTH_SCOPES = [
  'openid',
  'email',
  'profile',
];

function hasIdentityApi() {
  return (
    typeof chrome !== 'undefined' &&
    chrome.identity &&
    typeof chrome.identity.getAuthToken === 'function'
  );
}

/**
 * Drive Chrome's `getAuthToken` flow with a Promise. `interactive=true`
 * shows the Google account picker the first time; subsequent calls
 * silently return the cached token.
 *
 * Returns `{ token }` on success, throws Error on failure (user
 * cancelled, OAuth client mis-configured, etc.).
 */
export function getChromeAuthToken({ interactive = true } = {}) {
  return new Promise((resolve, reject) => {
    if (!hasIdentityApi()) {
      reject(new Error('chrome.identity is unavailable. Make sure the extension has the "identity" permission.'));
      return;
    }
    chrome.identity.getAuthToken({ interactive, scopes: OAUTH_SCOPES }, (token) => {
      const err = chrome.runtime.lastError;
      if (err) {
        // Common error messages we surface to the user:
        //   - "OAuth2 not granted or revoked" → user cancelled
        //   - "bad client id" → manifest oauth2.client_id is wrong /
        //     placeholder / not bound to this extension ID
        const msg = err.message || 'getAuthToken failed.';
        reject(new Error(friendlyAuthError(msg)));
        return;
      }
      if (!token) {
        reject(new Error('Google did not return an access token.'));
        return;
      }
      resolve({ token });
    });
  });
}

function friendlyAuthError(raw) {
  const s = String(raw || '');
  if (/bad client id/i.test(s)) {
    return 'OAuth client ID is missing or not bound to this extension. Ask the developer to provision a Chrome-Extension OAuth client in Google Cloud and update manifest.json.';
  }
  if (/not granted/i.test(s) || /revoked/i.test(s) || /canceled/i.test(s)) {
    return 'Sign-in was cancelled.';
  }
  return s;
}

/**
 * Sign in with Google inside the extension. Acquires an access token
 * via chrome.identity and trades it for a Firebase session.
 *
 * Resolves with the Firebase `User` on success. Throws on
 * cancellation or any failure along the way.
 */
export async function signInWithChromeGoogle({ interactive = true } = {}) {
  const { token } = await getChromeAuthToken({ interactive });
  const credential = GoogleAuthProvider.credential(null, token);
  const result = await signInWithCredential(auth, credential);
  await ensureExtensionUserDoc(result.user);
  return result.user;
}

/**
 * Sign out of Firebase + revoke the cached Chrome OAuth token so the
 * next sign-in shows the account picker again.
 */
export async function signOutNative() {
  // Capture the current token *before* we sign out so we can revoke
  // it even after Firebase clears its in-memory user.
  let cachedToken = null;
  if (hasIdentityApi()) {
    cachedToken = await new Promise((resolve) => {
      chrome.identity.getAuthToken({ interactive: false }, (token) => {
        void chrome.runtime.lastError;
        resolve(token || null);
      });
    });
  }

  try {
    await signOut(auth);
  } catch {
    // If we weren't actually signed in to Firebase (token expired
    // server-side, etc.) this throws but we still want to clear Chrome's
    // cached OAuth token below.
  }

  if (cachedToken && hasIdentityApi()) {
    await new Promise((resolve) => {
      chrome.identity.removeCachedAuthToken({ token: cachedToken }, () => {
        void chrome.runtime.lastError;
        resolve();
      });
    });
    // Best-effort: also revoke the token server-side so a re-sign-in
    // is forced to go through the consent screen again. Fire-and-forget
    // — failures here are non-fatal.
    try {
      await fetch(`https://oauth2.googleapis.com/revoke?token=${encodeURIComponent(cachedToken)}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      });
    } catch {}
  }
}

/**
 * `onAuthStateChanged` re-export that hides the Firebase auth import
 * from callers — this lets the side panel + SW share a single
 * dependency on this module.
 */
export function subscribeToAuthState(callback) {
  return onAuthStateChanged(auth, callback);
}

/**
 * Live subscription to `users/{uid}` in Firestore. The callback
 * receives the user doc on every change (credit grant from admin,
 * monthly reset, debit triggered by either the site or this
 * extension). Returns the Firestore unsubscribe function.
 */
export function subscribeToUserDoc(uid, callback) {
  if (!uid) {
    callback(null);
    return () => {};
  }
  return onSnapshot(
    doc(db, 'users', uid),
    (snap) => callback(snap.exists() ? { uid: snap.id, ...snap.data() } : null),
    () => callback(null),
  );
}

/**
 * One-shot read of the user doc. Used by the SW on cold start before
 * the first onSnapshot tick lands.
 */
export async function fetchUserDoc(uid) {
  if (!uid) return null;
  try {
    const snap = await getDoc(doc(db, 'users', uid));
    return snap.exists() ? { uid: snap.id, ...snap.data() } : null;
  } catch {
    return null;
  }
}

/**
 * Charge `amount` credits against the signed-in user's Firestore doc.
 * Matches the site's userService.consumeCredits exactly so the two
 * surfaces stay in lockstep — same fields, same atomic increments.
 *
 * The Firestore rules already permit a self-decrement on
 * `credits` (see firestore.rules), so this call goes through
 * client-side without admin escalation.
 */
export async function consumeCredits(uid, amount = 1) {
  if (!uid) throw new Error('consumeCredits: missing uid');
  await updateDoc(doc(db, 'users', uid), {
    credits: increment(-amount),
    creditsUsed: increment(amount),
    generations: increment(1),
    updatedAt: serverTimestamp(),
  });
}

/**
 * Create the `users/{uid}` doc on first sign-in from the extension.
 *
 * Mirrors the site's `ensureUserDoc` initial-create flow (in
 * src/services/userService.js) so a fresh user who comes in via the
 * extension gets the same default credits as one who comes in via the
 * site. Skips the write if a doc already exists.
 *
 * Note: we deliberately don't replicate the monthly-reset logic here.
 * That's run by the site's AuthContext whenever the user opens the
 * site, which is good enough — the extension just needs the doc to
 * exist so onSnapshot has something to subscribe to.
 */
export async function ensureExtensionUserDoc(user) {
  if (!user || !user.uid) return null;
  const ref = doc(db, 'users', user.uid);
  const snap = await getDoc(ref);
  if (snap.exists()) {
    // Refresh display name / photo if Google updated them.
    const data = snap.data();
    const patch = {};
    if (user.displayName && user.displayName !== data.displayName) patch.displayName = user.displayName;
    if (user.email && user.email !== data.email) patch.email = user.email;
    if (user.photoURL && user.photoURL !== data.photoURL) patch.photoURL = user.photoURL;
    if (Object.keys(patch).length) {
      patch.updatedAt = serverTimestamp();
      try {
        await updateDoc(ref, patch);
      } catch {
        // Rules might block the patch if e.g. plan/blocked was touched
        // by an admin between read and write. Non-fatal.
      }
    }
    return { uid: user.uid, ...data, ...patch };
  }

  // First sign-in. Default to 50 credits, same as the site.
  const initial = {
    uid: user.uid,
    email: user.email || '',
    displayName: user.displayName || (user.email ? user.email.split('@')[0] : 'User'),
    photoURL: user.photoURL || '',
    plan: 'free',
    credits: 50,
    creditsLifetime: 50,
    creditsUsed: 0,
    generations: 0,
    blocked: false,
    lastCreditResetAt: serverTimestamp(),
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
  await setDoc(ref, initial);
  return initial;
}
