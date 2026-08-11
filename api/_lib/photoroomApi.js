// Shared helpers for the "CSV Tree - Photoroom" extension backend.
//
// These Vercel serverless functions implement the API contract that the
// (obfuscated) extension service worker expects. The worker was
// re-pointed to this site by changing its SERVER_URL constant to
// https://csvtree.pro.bd, so every request lands on /api/* below.
//
// Response contract (decoded from the extension bytecode):
//   * HTTP 2xx for every handled case — including a rejected license —
//     because the worker reads `ok` / `valid` / `message` from the JSON
//     body, not from the HTTP status.
//   * JSON body directly carries the fields the worker reads:
//       activate/validate   → { ok, valid, message, plan?, expires_on?,
//                               credits_remaining?, credits_total?,
//                               used_credits?, credit_per_image? }
//       credits/deduct      → { ok, valid, message, outOfCredits?,
//                               requiredCredits?, credits_remaining?, ... }
//       extension/settings  → { buy_license_url, buy_credit_url,
//                               expiry_warning_days, hide_ai_tools_promo }
//       products            → { products: [...] }
//       extension/update    → { ok, updateAvailable, enabled }
//   * Each payload is also mirrored inside an inner `data` object as a
//     hedge against either envelope interpretation.
//
// License + credit state lives in Firestore:
//   photoroom_licenses/{key} → { status, plan, deviceId, expiresOn,
//                                creditsTotal, creditsRemaining,
//                                usedCredits, creditPerImage, ... }
//   photoroom_config/settings / update, photoroom_products — see rules.

const { getDb } = require('./firebaseAdmin');

const LICENSES_COLLECTION = 'photoroom_licenses';
const CONFIG_COLLECTION = 'photoroom_config';

// True when the Firebase Admin SDK service account is configured on
// Vercel (FIREBASE_ADMIN_SDK_JSON). When it is missing, every Firestore
// read throws — the handlers use this guard to degrade gracefully with a
// clean JSON response instead of a raw 500.
function backendConfigured() {
  return !!process.env.FIREBASE_ADMIN_SDK_JSON;
}

// Builds the response body for a handled license flow. `payload` is the
// flat field set the worker reads; it is echoed both top-level and under
// `data` for envelope-compatibility.
function body(payload, extra = {}) {
  return { ...payload, data: { ...payload, ...extra }, ...extra };
}

function success(message, payload = {}) {
  return body({ ok: true, valid: true, message, ...payload });
}

function failure(message, payload = {}) {
  return body({ ok: false, valid: false, message, ...payload });
}

function sendJson(res, status, obj) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
  res.status(status).json(obj);
}

// Normalise a license key the same way the worker does
// (String().trim().toUpperCase()).
function normalizeKey(key) {
  return String(key || '').trim().toUpperCase();
}

// True when the license exists, is active and not expired.
function isActiveLicense(license, now = Date.now()) {
  if (!license || license.status !== 'active') return false;
  if (license.expiresOn) {
    const exp = new Date(license.expiresOn).getTime();
    if (!Number.isFinite(exp) || exp <= now) return false;
  }
  return true;
}

async function getLicenseDoc(db, key) {
  const snap = await db.collection(LICENSES_COLLECTION).doc(key).get();
  return snap.exists ? snap.data() : null;
}

// Flat payload of license + credit fields that the extension surfaces.
// Mirrors the worker's coalesced names (camelCase + snake_case).
function licensePayload(license, extra = {}) {
  const creditsRemaining = Number(license.creditsRemaining);
  return {
    plan: license.plan || '',
    license_key: license.key || '',
    key: license.key || '',
    expires_on: license.expiresOn || '',
    expiresOn: license.expiresOn || '',
    days_left: license.daysLeft != null ? license.daysLeft : license.days_left || null,
    credits_remaining: creditsRemaining,
    creditsRemaining,
    remainingCredits: creditsRemaining,
    credit_balance: creditsRemaining,
    credits: creditsRemaining,
    credits_total: Number(license.creditsTotal) || 0,
    creditsTotal: Number(license.creditsTotal) || 0,
    totalCredits: Number(license.creditsTotal) || 0,
    used_credits: Number(license.usedCredits) || 0,
    usedCredits: Number(license.usedCredits) || 0,
    credit_per_image: Number(license.creditPerImage) || 0,
    creditPerImage: Number(license.creditPerImage) || 0,
    ...extra,
  };
}

// Config helpers ---------------------------------------------------------

async function getConfigDoc(db, docId, fallback) {
  const snap = await db.collection(CONFIG_COLLECTION).doc(docId).get();
  return snap.exists ? snap.data() : fallback;
}

module.exports = {
  LICENSES_COLLECTION,
  CONFIG_COLLECTION,
  backendConfigured,
  body,
  success,
  failure,
  sendJson,
  normalizeKey,
  isActiveLicense,
  getDb,
  getLicenseDoc,
  licensePayload,
  getConfigDoc,
};
