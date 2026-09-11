import { doc, getDoc, onSnapshot } from 'firebase/firestore';
import { db } from '../firebase/config';

export const ADMIN_EMAIL = 'minhajulofficial.bd@gmail.com';
export const MAIN_SITE = 'https://csvtree.pro.bd';

export function isAdmin(user) {
  return !!user && user.email === ADMIN_EMAIL;
}

const SETTINGS_DOC = doc(db, 'settings', 'app');

const DEFAULT_SETTINGS = {
  header: {},
  developer: {},
  tutorial: {},
  brand: {},
};

function isObj(v) {
  return v && typeof v === 'object' && !Array.isArray(v);
}

function mergeSettings(base, over) {
  const out = { ...base };
  if (!isObj(over)) return out;
  for (const k of Object.keys(over)) {
    out[k] = isObj(over[k]) && isObj(base[k]) ? { ...base[k], ...over[k] } : over[k];
  }
  return out;
}

export async function getAppSettings() {
  try {
    const snap = await getDoc(SETTINGS_DOC);
    if (!snap.exists()) return DEFAULT_SETTINGS;
    return mergeSettings(DEFAULT_SETTINGS, snap.data());
  } catch {
    return DEFAULT_SETTINGS;
  }
}

export function subscribeToAppSettings(callback) {
  return onSnapshot(
    SETTINGS_DOC,
    (snap) => callback(snap.exists() ? mergeSettings(DEFAULT_SETTINGS, snap.data()) : DEFAULT_SETTINGS),
    () => callback(DEFAULT_SETTINGS)
  );
}
