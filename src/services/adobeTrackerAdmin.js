// Admin-side helpers for the Adobe Tracker key systems.
//
// Site key pool lives in app_config/adobe_tracker { keys: [...] } —
// admin-only read/write per firestore rules (never in the public
// settings doc). User-submitted keys live on each user's own doc
// (users/{uid}.trackerKeys.apify) and are listed here for oversight.

import {
  doc,
  getDoc,
  setDoc,
  collection,
  query,
  where,
  limit,
  getDocs,
  serverTimestamp,
} from 'firebase/firestore';
import { db } from '../firebase/config';

const POOL_REF = () => doc(db, 'app_config', 'adobe_tracker');

export function maskKey(k) {
  const s = String(k || '');
  if (s.length <= 12) return `${s.slice(0, 4)}••••`;
  return `${s.slice(0, 8)}••••${s.slice(-4)}`;
}

export function newPoolKey() {
  return { id: `k${Date.now().toString(36)}`, label: '', key: '', active: true };
}

export async function getSiteKeyPool() {
  const snap = await getDoc(POOL_REF());
  const keys = snap.exists() ? ((snap.data() || {}).keys || []) : [];
  return Array.isArray(keys) ? keys : [];
}

export async function saveSiteKeyPool(keys) {
  const clean = (Array.isArray(keys) ? keys : [])
    .map((k) => ({
      id: String(k.id || `k${Date.now().toString(36)}${Math.floor(Math.random() * 999)}`),
      label: String(k.label || ''),
      key: String(k.key || '').trim(),
      active: k.active !== false,
    }))
    .filter((k) => k.key);
  await setDoc(POOL_REF(), { keys: clean, updatedAt: serverTimestamp() }, { merge: true });
  return clean;
}

// Direct key check from the admin browser (no secret leaves the machine
// beyond the Apify call itself). Returns { valid, username, planId }.
export async function testTrackerKey(key) {
  const token = String(key || '').trim();
  if (!token) throw new Error('Empty key.');
  const res = await fetch(`https://api.apify.com/v2/users/me?token=${encodeURIComponent(token)}`);
  if (res.status === 401 || res.status === 403) return { valid: false };
  if (!res.ok) throw new Error(`Check failed (HTTP ${res.status}).`);
  const data = await res.json().catch(() => ({}));
  const u = data.data || {};
  return { valid: true, username: u.username || '', planId: (u.plan && u.plan.id) || '' };
}

// Users who saved their own tracker key.
export async function listUserKeys(max = 50) {
  const q = query(collection(db, 'users'), where('trackerKeys.apify', '!=', ''), limit(max));
  const snap = await getDocs(q);
  return snap.docs.map((d) => {
    const data = d.data() || {};
    return {
      uid: d.id,
      email: data.email || '',
      key: String((data.trackerKeys && data.trackerKeys.apify) || ''),
      addedAt: (data.trackerKeys && data.trackerKeys.addedAt) || null,
    };
  });
}

// All-time tracker searches for a user (subcollection size).
export async function countUserSearches(uid) {
  const snap = await getDocs(collection(db, 'users', uid, 'tracker_usage'));
  let total = 0;
  snap.forEach((d) => {
    total += Number(d.data().searches) || 0;
  });
  return total;
}
