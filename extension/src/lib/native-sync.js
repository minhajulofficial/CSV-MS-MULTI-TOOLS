// Bridge between Firebase Auth state (running natively in the
// extension) and chrome.storage.local, which is the unified source
// of truth the rest of the side panel reads from.
//
// Boot order (all driven by `attachNativeSync` below):
//
//   1. Subscribe to onAuthStateChanged.
//   2. When a user signs in, set chrome.storage.local.authMode =
//      'native' so the SW + site-bridge handlers know who's
//      authoritative.
//   3. Start an onSnapshot subscription on `users/{uid}`. Each tick
//      writes the latest userDoc to chrome.storage.local.userDoc
//      AND mirrors decoded apiKeys to chrome.storage.local.keys /
//      keysMeta — exactly the same shape the site bridge would
//      produce, so HeaderBar/SettingsDrawer/SW don't have to care
//      where the data came from.
//   4. When the user signs out, tear all of that down and clear
//      authMode so the bridge can take over again (if a csvtree.pro.bd
//      tab is open).

import { parseApiKeysObject } from './site-keys.js';
import { subscribeToAuthState, subscribeToUserDoc } from './native-auth.js';

const KEYS_STORAGE_KEY = 'keys';
const META_STORAGE_KEY = 'keysMeta';
const USER_STORAGE_KEY = 'userDoc';
const AUTH_MODE_KEY = 'authMode';
const NATIVE_UID_KEY = 'nativeUid';

function setLocal(patch) {
  return new Promise((resolve) => {
    if (typeof chrome === 'undefined' || !chrome.storage?.local) return resolve();
    chrome.storage.local.set(patch, () => {
      void chrome.runtime.lastError;
      resolve();
    });
  });
}

function removeLocal(keys) {
  return new Promise((resolve) => {
    if (typeof chrome === 'undefined' || !chrome.storage?.local) return resolve();
    chrome.storage.local.remove(keys, () => {
      void chrome.runtime.lastError;
      resolve();
    });
  });
}

function getLocal(keys) {
  return new Promise((resolve) => {
    if (typeof chrome === 'undefined' || !chrome.storage?.local) return resolve({});
    chrome.storage.local.get(keys, (data) => resolve(data || {}));
  });
}

/**
 * Persist a fresh native userDoc snapshot to chrome.storage.local so
 * the existing UserPill / HeaderBar / SettingsDrawer code keeps
 * working unchanged.
 */
async function mirrorUserDoc(snap) {
  if (!snap || !snap.uid) {
    return;
  }
  await setLocal({
    [USER_STORAGE_KEY]: {
      uid: snap.uid,
      email: snap.email || '',
      displayName: snap.displayName || '',
      photoURL: snap.photoURL || '',
      plan: snap.plan || 'free',
      credits: Number(snap.credits) || 0,
      creditsLifetime: Number(snap.creditsLifetime) || 0,
      creditsUsed: Number(snap.creditsUsed) || 0,
      generations: Number(snap.generations) || 0,
      blocked: !!snap.blocked,
      syncedAt: Date.now(),
    },
  });
}

/**
 * Mirror the obfuscated apiKeys object from Firestore into
 * chrome.storage.local.keys + keysMeta. We deobfuscate on the way
 * in so the SW can call providers directly without re-running the
 * XOR salt. Meta is tagged `source: 'native'` so SettingsDrawer can
 * show "Synced from your CSV Tree account" instead of "Synced from
 * csvtree.pro.bd".
 */
async function mirrorApiKeys(uid, apiKeysObject) {
  const decoded = parseApiKeysObject(apiKeysObject || {});
  const providerIds = Object.keys(decoded);
  const { keysMeta: existingMeta = {} } = await getLocal([META_STORAGE_KEY]);

  const nextKeys = {};
  const nextMeta = {};
  providerIds.forEach((pid) => {
    nextKeys[pid] = decoded[pid];
    nextMeta[pid] = {
      source: 'native',
      uid,
      syncedAt: Date.now(),
    };
  });

  // Preserve any manually-pasted keys (source: 'manual') for
  // providers Firestore doesn't know about yet — those are a fully
  // separate concern from the native sync.
  Object.entries(existingMeta).forEach(([pid, meta]) => {
    if (meta?.source === 'manual' && !nextMeta[pid]) {
      nextMeta[pid] = meta;
    }
  });

  await setLocal({
    [KEYS_STORAGE_KEY]: nextKeys,
    [META_STORAGE_KEY]: nextMeta,
  });
}

/**
 * Wire up Firebase Auth + Firestore subscriptions to chrome.storage.
 * Returns a teardown function that cancels every running listener.
 *
 * Safe to call multiple times in the same JS realm — repeated calls
 * tear down the previous subscriptions before starting fresh.
 *
 * `onUserChange` lets the side panel optionally react to auth state
 * transitions (e.g. flip the UI to the signed-out hero immediately
 * without waiting for the chrome.storage round trip).
 */
export function attachNativeSync({ onUserChange } = {}) {
  let docUnsubscribe = null;
  let currentUid = null;

  const stopDocSub = () => {
    if (docUnsubscribe) {
      try { docUnsubscribe(); } catch {}
      docUnsubscribe = null;
    }
  };

  const authUnsubscribe = subscribeToAuthState(async (user) => {
    if (!user) {
      // Signed out (or never signed in). Tear down the user-doc
      // subscription, clear authMode so the bridge can fall back to
      // owning userDoc updates, and wipe any native-sourced keys.
      stopDocSub();
      currentUid = null;
      await removeLocal([AUTH_MODE_KEY, NATIVE_UID_KEY]);
      // Don't blow away chrome.storage.local.userDoc here — the
      // bridge may immediately fill it back in if the user is still
      // signed in on csvtree.pro.bd. We DO clear native-sourced keys
      // though, otherwise the next signed-out session would still
      // show the previous user's keys.
      const { keysMeta = {} } = await getLocal([META_STORAGE_KEY]);
      const { keys = {} } = await getLocal([KEYS_STORAGE_KEY]);
      const nextKeys = { ...keys };
      const nextMeta = { ...keysMeta };
      let changed = false;
      Object.entries(keysMeta).forEach(([pid, meta]) => {
        if (meta?.source === 'native') {
          delete nextKeys[pid];
          delete nextMeta[pid];
          changed = true;
        }
      });
      if (changed) {
        await setLocal({ [KEYS_STORAGE_KEY]: nextKeys, [META_STORAGE_KEY]: nextMeta });
      }
      if (onUserChange) onUserChange(null);
      return;
    }

    if (currentUid === user.uid && docUnsubscribe) {
      // Same user, already subscribed — nothing to do.
      return;
    }

    stopDocSub();
    currentUid = user.uid;
    await setLocal({
      [AUTH_MODE_KEY]: 'native',
      [NATIVE_UID_KEY]: user.uid,
    });

    docUnsubscribe = subscribeToUserDoc(user.uid, async (doc) => {
      if (!doc) {
        // Doc disappeared (deleted by admin) — surface as signed out.
        await removeLocal([USER_STORAGE_KEY]);
        if (onUserChange) onUserChange(null);
        return;
      }
      await mirrorUserDoc(doc);
      // `apiKeys` lives on the same doc per src/services/keySync.js,
      // so we read it from the same snapshot.
      await mirrorApiKeys(user.uid, doc.apiKeys || {});
      if (onUserChange) onUserChange(doc);
    });
  });

  return () => {
    stopDocSub();
    try { authUnsubscribe(); } catch {}
  };
}
