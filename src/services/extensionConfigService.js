// Remote config for the Chrome extension. Lives at
// `settings/extension` in Firestore (single doc) so the existing
// public-read / admin-write rules under `match /settings/{docId}`
// apply without any rule changes.
//
// Shape:
//   {
//     chargeCredits: boolean,         // false = generations are free
//     creditsPerGeneration: number,   // 0+ — fractional values are
//                                     // rounded to 2dp client-side
//     updatedAt: serverTimestamp,
//     updatedBy: { uid, email },      // audit trail
//   }
//
// Defaults: chargeCredits=false, creditsPerGeneration=0. This means
// the extension is free out of the box; the admin can turn charging on
// from /admin → Extensions → "Credit policy" card.

import {
  doc, getDoc, onSnapshot, serverTimestamp, setDoc,
} from 'firebase/firestore';
import { db } from '../firebase/config';

export const EXTENSION_CONFIG_DOC = 'settings/extension';

export const DEFAULT_EXTENSION_CONFIG = Object.freeze({
  chargeCredits: false,
  creditsPerGeneration: 0,
  updatedAt: null,
  updatedBy: null,
});

function normalizeConfig(raw) {
  const data = (raw && typeof raw === 'object') ? raw : {};
  // Clamp to non-negative, round to 2dp so the admin can pick 0.5 etc.
  const cost = Math.max(0, Number(data.creditsPerGeneration) || 0);
  return {
    chargeCredits: !!data.chargeCredits,
    creditsPerGeneration: Math.round(cost * 100) / 100,
    updatedAt: data.updatedAt || null,
    updatedBy: data.updatedBy || null,
  };
}

/**
 * One-shot read. Returns the default config if the doc doesn't exist.
 */
export async function getExtensionConfig() {
  try {
    const snap = await getDoc(doc(db, EXTENSION_CONFIG_DOC));
    if (!snap.exists()) return { ...DEFAULT_EXTENSION_CONFIG };
    return normalizeConfig(snap.data());
  } catch {
    return { ...DEFAULT_EXTENSION_CONFIG };
  }
}

/**
 * Subscribe to extension config changes. Used by the admin UI to
 * re-render on remote edits and by the Chrome extension service
 * worker to mirror the config into chrome.storage.local in real time.
 */
export function subscribeToExtensionConfig(callback) {
  return onSnapshot(
    doc(db, EXTENSION_CONFIG_DOC),
    (snap) => {
      if (!snap.exists()) return callback({ ...DEFAULT_EXTENSION_CONFIG });
      callback(normalizeConfig(snap.data()));
    },
    () => callback({ ...DEFAULT_EXTENSION_CONFIG }),
  );
}

/**
 * Admin-only write (enforced by firestore.rules `match /settings/{docId}`).
 * `editor` is the currently signed-in admin so the doc carries who
 * last changed the policy.
 */
export async function updateExtensionConfig({ chargeCredits, creditsPerGeneration }, editor) {
  const payload = {
    chargeCredits: !!chargeCredits,
    creditsPerGeneration: Math.max(0, Number(creditsPerGeneration) || 0),
    updatedAt: serverTimestamp(),
    updatedBy: editor
      ? { uid: editor.uid || null, email: editor.email || null }
      : null,
  };
  await setDoc(doc(db, EXTENSION_CONFIG_DOC), payload, { merge: true });
  return payload;
}
