import {
  doc,
  getDoc,
  setDoc,
  updateDoc,
  collection,
  addDoc,
  getDocs,
  query,
  orderBy,
  limit,
  deleteDoc,
  serverTimestamp,
  increment,
  onSnapshot,
} from 'firebase/firestore';
import { db } from '../firebase/config';

export const ADMIN_EMAIL = 'minhajulofficial.bd@gmail.com';
export const DEFAULT_NEW_USER_CREDITS = 50;
export const DEFAULT_GENERATION_COST = 1;

export function isAdmin(user) {
  return !!user && user.email === ADMIN_EMAIL;
}

export async function ensureUserDoc(user) {
  if (!user) return null;
  const ref = doc(db, 'users', user.uid);
  const snap = await getDoc(ref);
  if (!snap.exists()) {
    const settings = await getAppSettings();
    const initialCredits = settings.defaultCredits ?? DEFAULT_NEW_USER_CREDITS;
    const data = {
      uid: user.uid,
      email: user.email || '',
      displayName: user.displayName || (user.email ? user.email.split('@')[0] : 'User'),
      photoURL: user.photoURL || '',
      plan: 'free',
      credits: initialCredits,
      creditsLifetime: initialCredits,
      creditsUsed: 0,
      generations: 0,
      blocked: false,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    await setDoc(ref, data);
    return data;
  }
  const data = snap.data();
  const patch = {};
  if (data.credits === undefined) patch.credits = DEFAULT_NEW_USER_CREDITS;
  if (data.creditsLifetime === undefined) patch.creditsLifetime = patch.credits ?? DEFAULT_NEW_USER_CREDITS;
  if (data.creditsUsed === undefined) patch.creditsUsed = 0;
  if (data.generations === undefined) patch.generations = 0;
  if (data.plan === undefined) patch.plan = 'free';
  if (data.blocked === undefined) patch.blocked = false;
  if (Object.keys(patch).length) {
    patch.updatedAt = serverTimestamp();
    await updateDoc(ref, patch);
    return { ...data, ...patch };
  }
  return data;
}

export async function getUserDoc(uid) {
  if (!uid) return null;
  const snap = await getDoc(doc(db, 'users', uid));
  return snap.exists() ? snap.data() : null;
}

/**
 * Subscribe to a user document and receive live updates when fields change
 * (e.g. credits granted by an admin or consumed by a generation).
 * Returns the Firestore unsubscribe function.
 */
export function subscribeToUserDoc(uid, callback) {
  if (!uid) {
    callback(null);
    return () => {};
  }
  return onSnapshot(
    doc(db, 'users', uid),
    (snap) => callback(snap.exists() ? snap.data() : null),
    () => callback(null)
  );
}

export async function updateUserProfile(uid, patch) {
  await updateDoc(doc(db, 'users', uid), { ...patch, updatedAt: serverTimestamp() });
}

export async function consumeCredits(uid, amount = DEFAULT_GENERATION_COST) {
  const ref = doc(db, 'users', uid);
  await updateDoc(ref, {
    credits: increment(-amount),
    creditsUsed: increment(amount),
    generations: increment(1),
    updatedAt: serverTimestamp(),
  });
}

export async function grantCredits(uid, amount) {
  const ref = doc(db, 'users', uid);
  await updateDoc(ref, {
    credits: increment(amount),
    creditsLifetime: increment(Math.max(0, amount)),
    updatedAt: serverTimestamp(),
  });
}

export async function setUserCredits(uid, credits) {
  await updateDoc(doc(db, 'users', uid), {
    credits: Number(credits) || 0,
    updatedAt: serverTimestamp(),
  });
}

export async function setUserPlan(uid, plan) {
  await updateDoc(doc(db, 'users', uid), { plan, updatedAt: serverTimestamp() });
}

export async function setUserBlocked(uid, blocked) {
  await updateDoc(doc(db, 'users', uid), { blocked: !!blocked, updatedAt: serverTimestamp() });
}

export async function deleteUserDoc(uid) {
  await deleteDoc(doc(db, 'users', uid));
}

export async function listAllUsers() {
  const snap = await getDocs(collection(db, 'users'));
  const out = [];
  snap.forEach((d) => out.push({ id: d.id, ...d.data() }));
  return out;
}

export async function recordHistory(uid, entry) {
  if (!uid) return;
  await addDoc(collection(db, 'users', uid, 'history'), {
    ...entry,
    createdAt: serverTimestamp(),
  });
}

export async function listHistory(uid, max = 100) {
  if (!uid) return [];
  const q = query(collection(db, 'users', uid, 'history'), orderBy('createdAt', 'desc'), limit(max));
  const snap = await getDocs(q);
  const out = [];
  snap.forEach((d) => out.push({ id: d.id, ...d.data() }));
  return out;
}

export async function deleteHistoryEntry(uid, id) {
  await deleteDoc(doc(db, 'users', uid, 'history', id));
}

const SETTINGS_DOC = doc(db, 'settings', 'app');
const DEFAULT_SETTINGS = {
  defaultCredits: DEFAULT_NEW_USER_CREDITS,
  generationCost: DEFAULT_GENERATION_COST,
  signupEnabled: true,
  maintenanceMode: false,
  announcement: '',
  prices: {
    starter: { name: 'Starter', price: 9, credits: 500, perMonth: true },
    pro: { name: 'Pro', price: 29, credits: 2500, perMonth: true },
    business: { name: 'Business', price: 99, credits: 12000, perMonth: true },
  },
};

export async function getAppSettings() {
  try {
    const snap = await getDoc(SETTINGS_DOC);
    if (!snap.exists()) return DEFAULT_SETTINGS;
    return { ...DEFAULT_SETTINGS, ...snap.data() };
  } catch {
    return DEFAULT_SETTINGS;
  }
}

export async function updateAppSettings(patch) {
  await setDoc(SETTINGS_DOC, { ...patch, updatedAt: serverTimestamp() }, { merge: true });
}
