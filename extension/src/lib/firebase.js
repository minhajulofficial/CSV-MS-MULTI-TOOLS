// Firebase initialisation for the extension.
//
// Used from both the side panel (React) and the background service
// worker. We initialise the SDK once per JS context with explicit
// `indexedDBLocalPersistence` so the signed-in user is visible in
// both contexts via the shared chrome-extension://<id>/ origin — the
// MV3 service worker can call getAuth() and pick up the credential
// the side panel established.
//
// The Firebase web config below is the *same* config the site
// (csvtree.pro.bd) ships in its bundle, and is intentionally public
// per Firebase's security model — the real ACL is enforced by
// Firestore rules and Firebase Auth's verified email/uid, not by
// hiding these strings. Keeping them in source lets the extension
// build without a separate .env at install time.

import { initializeApp, getApps, getApp } from 'firebase/app';
import { initializeAuth, getAuth, indexedDBLocalPersistence } from 'firebase/auth';
import { getFirestore } from 'firebase/firestore';

export const FIREBASE_CONFIG = {
  apiKey: 'AIzaSyD8LRYTYnD7FJP1y3IJkr7Ohsr3uaz0Z6o',
  authDomain: 'csvtree.firebaseapp.com',
  projectId: 'csvtree',
  storageBucket: 'csvtree.firebasestorage.app',
  messagingSenderId: '1043337886146',
  appId: '1:1043337886146:web:a3e5fb550c988061347e5b',
  measurementId: 'G-MBR9HHGP0J',
};

// `getApps()` is the Firebase-recommended idempotency check. Both the
// side panel React app and the MV3 SW will call into this module on
// every cold start so we must not re-initialise.
const app = getApps().length ? getApp() : initializeApp(FIREBASE_CONFIG);

// `initializeAuth` (vs `getAuth`) lets us pin persistence to
// IndexedDB. Default persistence picks browser/localStorage which is
// either unavailable (SW) or not shared cross-context (side panel
// localStorage is per-context). IndexedDB is shared across every
// extension surface that runs under chrome-extension://<id>/ so the
// side panel and SW both see the same signed-in user.
let _auth;
try {
  _auth = initializeAuth(app, { persistence: indexedDBLocalPersistence });
} catch {
  // Already initialised on this Firebase app — happens when the
  // module is imported multiple times in the same JS realm (e.g.
  // during HMR).
  _auth = getAuth(app);
}

export const auth = _auth;
export const db = getFirestore(app);
export { app };
