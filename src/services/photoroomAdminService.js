// Photoroom extension backend admin service.
//
// Manages the Firestore docs behind the "CSV Tree - Photoroom" extension
// (see api/activate.js, api/validate.js, api/credits/deduct.js,
// api/extension/*.js). The extension's service worker calls these Vercel
// functions, which in turn read this data via the Firebase Admin SDK.
//
// Collections (all admin-only writes, see firestore.rules):
//   photoroom_licenses/{key}        → per-key license + credit state
//   photoroom_config/settings       → buy URLs, expiry warnings, promo
//   photoroom_config/update         → update gating (enabled / latest)
//   photoroom_products/{id}         → product catalog shown in ext

import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  setDoc,
  serverTimestamp,
} from 'firebase/firestore';
import { db } from '../firebase/config';

const LICENSES = 'photoroom_licenses';
const CONFIG = 'photoroom_config';
const PRODUCTS = 'photoroom_products';

// -- Licenses -------------------------------------------------------------

/** List every issued license key (admin only — rules enforce). */
export async function listPhotoroomLicenses() {
  const out = [];
  try {
    const snap = await getDocs(collection(db, LICENSES));
    snap.forEach((d) => out.push({ id: d.id, ...d.data() }));
  } catch {
    // rules/permissions — rethrow so the admin sees the message
    throw new Error('Permission denied reading licenses — redeploy firestore.rules first.');
  }
  return out.sort((a, b) => String(b.createdAt || '').localeCompare(String(a.createdAt || '')));
}

export async function savePhotoroomLicense(id, data) {
  if (!id) throw new Error('License key is required.');
  const { id: _id, updatedAt: _u, ...rest } = data || {};
  await setDoc(doc(db, LICENSES, id), {
    ...rest,
    key: id,
    updatedAt: serverTimestamp(),
  }, { merge: true });
  return id;
}

export async function deletePhotoroomLicense(id) {
  if (!id) return;
  await deleteDoc(doc(db, LICENSES, id));
}

// -- Config ---------------------------------------------------------------

/** Read both config docs, with sensible defaults. */
export async function getPhotoroomConfig() {
  const defaults = {
    settings: {
      buy_license_url: 'https://csvtree.pro.bd/pricing',
      buy_credit_url: 'https://csvtree.pro.bd/pricing',
      expiry_warning_days: 7,
      hide_ai_tools_promo: false,
      default_credits: 500,
    },
    update: {
      updateAvailable: false,
      enabled: true,
      version: '',
      minVersion: '',
    },
  };
  for (const id of ['settings', 'update']) {
    try {
      const snap = await getDoc(doc(db, CONFIG, id));
      if (snap.exists()) {
        defaults[id] = { ...defaults[id], ...snap.data() };
      }
    } catch {
      // fall back to defaults
    }
  }
  return defaults;
}

export async function savePhotoroomConfig(docId, data) {
  if (!docId || !['settings', 'update'].includes(docId)) throw new Error('Invalid config doc.');
  const { updatedAt: _u, ...rest } = data || {};
  await setDoc(doc(db, CONFIG, docId), {
    ...rest,
    updatedAt: serverTimestamp(),
  }, { merge: true });
}

// -- Products -------------------------------------------------------------

export async function listPhotoroomProducts() {
  const out = [];
  try {
    const snap = await getDocs(collection(db, PRODUCTS));
    snap.forEach((d) => out.push({ id: d.id, ...d.data() }));
  } catch {
    throw new Error('Permission denied reading products — redeploy firestore.rules first.');
  }
  return out.sort((a, b) => Number(a.order || 0) - Number(b.order || 0));
}

export async function savePhotoroomProduct(id, data) {
  if (!id) throw new Error('Product id is required.');
  const { id: _id, updatedAt: _u, ...rest } = data || {};
  await setDoc(doc(db, PRODUCTS, id), {
    ...rest,
    id,
    updatedAt: serverTimestamp(),
  }, { merge: true });
  return id;
}

export async function deletePhotoroomProduct(id) {
  if (!id) return;
  await deleteDoc(doc(db, PRODUCTS, id));
}

// -- Key helpers ----------------------------------------------------------

/** Generate a readable license key, e.g. PRD-A1B2-C3D4-E5F6. */
export function makeLicenseKey() {
  const group = () => {
    const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    let s = '';
    for (let i = 0; i < 4; i += 1) s += chars[Math.floor(Math.random() * chars.length)];
    return s;
  };
  return `PRD-${group()}-${group()}-${group()}`;
}

export {
  LICENSES as PHOTOROOM_LICENSES_COLLECTION,
  CONFIG as PHOTOROOM_CONFIG_COLLECTION,
  PRODUCTS as PHOTOROOM_PRODUCTS_COLLECTION,
};