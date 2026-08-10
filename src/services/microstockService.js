// Microstock Analyzer data service.
//
// Hybrid model (same pattern as the extensions catalog): a built-in
// seed list (`src/data/microstockSeedData.js`) is visible day 1; admins
// can override any platform by saving a Firestore doc with the same id
// under collection `microstock_platforms` (Firestore wins). Public read
// is open — the data is reference info, not personalized. Writes are
// admin-only (see firestore.rules).

import {
  collection,
  doc,
  getDoc,
  getDocs,
  setDoc,
  deleteDoc,
  serverTimestamp,
} from 'firebase/firestore';
import { db } from '../firebase/config';
import { MICROSTOCK_PLATFORMS } from '../data/microstockSeedData';

const COLLECTION = 'microstock_platforms';

const seedById = new Map(MICROSTOCK_PLATFORMS.map((s) => [s.id, s]));

// Deep-merge an admin override over its seed so a partial Firestore doc
// never wipes facts/trends wholesale.
function mergeWithSeed(seed, fs) {
  return {
    ...seed,
    ...fs,
    facts: { ...seed.facts, ...(fs.facts || {}) },
    trends: {
      ...seed.trends,
      ...(fs.trends || {}),
      topics: fs.trends?.topics ?? seed.trends?.topics,
      keywords: fs.trends?.keywords ?? seed.trends?.keywords,
      insights: fs.trends?.insights ?? seed.trends?.insights,
    },
  };
}

/**
 * Fetch every platform (seed + Firestore overrides). Falls back to the
 * seed list when Firestore is unreachable or rules reject the read.
 */
export async function listMicrostockPlatforms() {
  const fsList = [];
  try {
    const snap = await getDocs(collection(db, COLLECTION));
    snap.forEach((d) => fsList.push({ id: d.id, ...d.data() }));
  } catch {
    // fall through to seeds only
  }
  const out = [];
  const seen = new Set();
  for (const fs of fsList) {
    const seed = seedById.get(fs.id);
    out.push(seed ? mergeWithSeed(seed, fs) : fs);
    seen.add(fs.id);
  }
  for (const seed of MICROSTOCK_PLATFORMS) {
    if (!seen.has(seed.id)) out.push(seed);
  }
  return out;
}

/** Fetch one platform (Firestore override wins, else the seed). */
export async function getMicrostockPlatform(id) {
  if (!id) return null;
  const seed = seedById.get(id);
  try {
    const snap = await getDoc(doc(db, COLLECTION, id));
    if (snap.exists()) {
      const fsDoc = { id: snap.id, ...snap.data() };
      return seed ? mergeWithSeed(seed, fsDoc) : fsDoc;
    }
  } catch {
    // fall through
  }
  return seed || null;
}

/**
 * Admin save. `data` is the full platform object (facts + trends).
 * Stored as-is so removed keys disappear (no stale seed merging on the
 * saved doc); reads re-merge over the seed for safety.
 */
export async function saveMicrostockPlatform(id, data) {
  if (!id) throw new Error('Platform id is required.');
  const { id: _id, ...rest } = data || {};
  await setDoc(doc(db, COLLECTION, id), {
    ...rest,
    updatedAt: serverTimestamp(),
  });
}

/** Admin — remove a Firestore override so the seed shows again. */
export async function deleteMicrostockPlatform(id) {
  if (!id) return;
  await deleteDoc(doc(db, COLLECTION, id));
}

/**
 * Global data meta (freshness pulse) stored as a doc in the same
 * collection (`microstock_platforms/_meta`). `autoChecked` is bumped by
 * the nightly probe pipeline and by the admin "Mark refreshed" action so
 * the analyzer can show how fresh the data set is.
 */
export async function getMicrostockMeta() {
  try {
    const snap = await getDoc(doc(db, COLLECTION, '_meta'));
    if (!snap.exists()) return null;
    const d = snap.data();
    return {
      ...d,
      autoChecked: d.autoChecked?.toDate?.() || null,
      createdAt: d.createdAt?.toDate?.() || null,
    };
  } catch {
    return null;
  }
}

/** Admin only (rules enforce) — stamp the collection as manually checked. */
export async function touchMicrostockMeta() {
  await setDoc(doc(db, COLLECTION, '_meta'), {
    autoChecked: serverTimestamp(),
  });
}

export { MICROSTOCK_PLATFORMS as SEED_PLATFORMS };