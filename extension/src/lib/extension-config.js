// Mirror of the site's `settings/extension` config doc into
// chrome.storage.local so the SW can gate credit debits without
// waiting on a Firestore round-trip every time.
//
// The doc is admin-write / public-read (see firestore.rules `match
// /settings/{docId}`) so the extension reads it via the user's own
// session — no admin auth required. If the doc doesn't exist yet we
// fall back to the safe "free, 0 credits" default so a missed-config
// scenario never starts charging users unexpectedly.

import { doc, getDoc, onSnapshot } from 'firebase/firestore';
import { db } from './firebase.js';

export const EXTENSION_CONFIG_DOC = 'settings/extension';
export const STORAGE_KEY = 'extensionConfig';

export const DEFAULT_CONFIG = Object.freeze({
  chargeCredits: false,
  creditsPerGeneration: 0,
});

function normalize(raw) {
  const data = (raw && typeof raw === 'object') ? raw : {};
  const cost = Math.max(0, Number(data.creditsPerGeneration) || 0);
  return {
    chargeCredits: !!data.chargeCredits,
    creditsPerGeneration: Math.round(cost * 100) / 100,
  };
}

function hasChromeStorage() {
  return typeof chrome !== 'undefined' && !!chrome.storage?.local;
}

/**
 * Read the cached config from chrome.storage.local. Returns the safe
 * default when nothing has been cached yet, so callers can always rely
 * on a well-shaped object.
 */
export function getCachedExtensionConfig() {
  return new Promise((resolve) => {
    if (!hasChromeStorage()) return resolve({ ...DEFAULT_CONFIG });
    chrome.storage.local.get([STORAGE_KEY], (data) => {
      resolve({ ...DEFAULT_CONFIG, ...(data?.[STORAGE_KEY] || {}) });
    });
  });
}

function writeCache(next) {
  return new Promise((resolve) => {
    if (!hasChromeStorage()) return resolve();
    chrome.storage.local.set({ [STORAGE_KEY]: next }, resolve);
  });
}

/**
 * One-shot read from Firestore. Updates the cache so the SW has a
 * fresh copy on cold start before the onSnapshot listener fires.
 */
export async function fetchExtensionConfig() {
  try {
    const snap = await getDoc(doc(db, EXTENSION_CONFIG_DOC));
    const next = snap.exists() ? normalize(snap.data()) : { ...DEFAULT_CONFIG };
    await writeCache(next);
    return next;
  } catch {
    return { ...DEFAULT_CONFIG };
  }
}

/**
 * Live subscription to the config doc. Returns the Firestore
 * unsubscribe function. Every change writes into chrome.storage.local
 * so the SW sees updates within a second of the admin saving in the
 * /admin → Extensions → "Credit policy" card.
 */
export function subscribeExtensionConfig(callback) {
  try {
    return onSnapshot(
      doc(db, EXTENSION_CONFIG_DOC),
      async (snap) => {
        const next = snap.exists() ? normalize(snap.data()) : { ...DEFAULT_CONFIG };
        await writeCache(next);
        if (typeof callback === 'function') callback(next);
      },
      async () => {
        // Firestore error — keep the last cached copy and call back
        // with the safe default so the UI shows the right state.
        if (typeof callback === 'function') callback({ ...DEFAULT_CONFIG });
      },
    );
  } catch {
    return () => {};
  }
}
