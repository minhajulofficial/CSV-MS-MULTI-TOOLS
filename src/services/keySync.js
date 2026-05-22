// Sync AI provider keys between localStorage (the on-device store
// used by aiApi.js) and the signed-in user's Firestore doc.
//
// Why: the upcoming Chrome extension reuses the same keys the user
// already saved on the website. We can't read the site's
// localStorage from the extension, but we *can* read the user's own
// Firestore document from any client signed in with the same
// Firebase account.
//
// Strategy
// --------
// - localStorage remains the source of truth for the running web
//   app — it is synchronous and lets the existing aiApi.js code stay
//   sync.
// - Whenever the store is written we mirror it to
//   `users/{uid}.apiKeys` on Firestore (fire-and-forget, debounced).
// - On sign-in we pull the Firestore copy and merge into local. New
//   entries on either side are kept; on id collisions the newer
//   `lastUsed` wins.
//
// Keys keep the same XOR-obfuscated shape that localStorage uses,
// so we never double-encode. Firestore rules already restrict
// `users/{uid}` reads to the owner + admin, so the obfuscation only
// guards against casual screen-readers.

import { doc, getDoc, updateDoc, serverTimestamp } from 'firebase/firestore';
import { auth, db } from '../firebase/config';

let pendingTimer = null;
let lastSnapshot = '';

/**
 * Mirror the given localStorage store snapshot to Firestore. Safe to
 * call from sync code — the write is debounced (~600ms) and never
 * throws. No-op when there is no signed-in user.
 */
export function syncKeysToFirestore(store) {
  const uid = auth.currentUser?.uid;
  if (!uid) return;
  const serialized = JSON.stringify(store || {});
  if (serialized === lastSnapshot) return;
  lastSnapshot = serialized;
  if (pendingTimer) clearTimeout(pendingTimer);
  pendingTimer = setTimeout(async () => {
    pendingTimer = null;
    try {
      await updateDoc(doc(db, 'users', uid), {
        apiKeys: store || {},
        apiKeysUpdatedAt: serverTimestamp(),
      });
    } catch {
      // Network blip / not signed in / rules: stay silent, local
      // store is still authoritative.
    }
  }, 600);
}

/**
 * Fetch the user's saved keys from Firestore and merge them into the
 * given local store. Returns the merged store. The newer of the two
 * `lastUsed` timestamps wins on id collisions; otherwise both lists
 * are unioned.
 */
export async function hydrateKeysFromFirestore(localStore = {}) {
  const uid = auth.currentUser?.uid;
  if (!uid) return localStore;
  let remote = {};
  try {
    const snap = await getDoc(doc(db, 'users', uid));
    remote = snap.exists() ? (snap.data().apiKeys || {}) : {};
  } catch {
    return localStore;
  }
  if (!remote || typeof remote !== 'object') return localStore;

  const merged = { ...localStore };
  Object.entries(remote).forEach(([provider, remoteList]) => {
    if (!Array.isArray(remoteList)) return;
    const localList = Array.isArray(merged[provider]) ? merged[provider] : [];
    const byId = new Map(localList.map((k) => [k.id, k]));
    remoteList.forEach((rk) => {
      if (!rk || !rk.id) return;
      const existing = byId.get(rk.id);
      if (!existing) {
        byId.set(rk.id, rk);
        return;
      }
      if ((rk.lastUsed || 0) > (existing.lastUsed || 0)) {
        byId.set(rk.id, { ...existing, ...rk });
      }
    });
    merged[provider] = Array.from(byId.values());
  });
  return merged;
}

/**
 * Reset the in-memory debounce snapshot. Used by tests / sign-out so
 * the next write isn't suppressed as a duplicate after a fresh sign-in.
 */
export function resetKeySyncCache() {
  lastSnapshot = '';
  if (pendingTimer) {
    clearTimeout(pendingTimer);
    pendingTimer = null;
  }
}
