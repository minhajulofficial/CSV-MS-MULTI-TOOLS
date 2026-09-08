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

export async function listMicrostockPlatforms() {
  const fsList = [];
  try {
    const snap = await getDocs(collection(db, COLLECTION));
    snap.forEach((d) => fsList.push({ id: d.id, ...d.data() }));
  } catch {}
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

export async function getMicrostockPlatform(id) {
  if (!id) return null;
  const seed = seedById.get(id);
  try {
    const snap = await getDoc(doc(db, COLLECTION, id));
    if (snap.exists()) {
      const fsDoc = { id: snap.id, ...snap.data() };
      return seed ? mergeWithSeed(seed, fsDoc) : fsDoc;
    }
  } catch {}
  return seed || null;
}

export async function saveMicrostockPlatform(id, data) {
  if (!id) throw new Error('Platform id is required.');
  const { id: _id, ...rest } = data || {};
  await setDoc(doc(db, COLLECTION, id), {
    ...rest,
    updatedAt: serverTimestamp(),
  });
}

export async function deleteMicrostockPlatform(id) {
  if (!id) return;
  await deleteDoc(doc(db, COLLECTION, id));
}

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

export async function touchMicrostockMeta() {
  await setDoc(doc(db, COLLECTION, '_meta'), {
    autoChecked: serverTimestamp(),
  });
}

export { MICROSTOCK_PLATFORMS as SEED_PLATFORMS };
