// Lazy-loaded Firebase Admin SDK helper for Vercel serverless functions.
//
// This module is imported by the proxies that need to read protected
// Firestore documents (e.g. `app_config/replicate.token` for the
// admin-provisioned cloud upscaler). The Admin SDK bypasses the
// client-side Firestore security rules, so the only thing protecting
// secret docs is the function's own logic + the `FIREBASE_ADMIN_SDK_JSON`
// env var being kept private. We never echo the SDK config back to the
// client.
//
// Setup (one-time, done in the Vercel dashboard):
//
//   1. Firebase Console → Project Settings → Service Accounts →
//      "Generate new private key". Save the JSON file locally.
//   2. Copy the FILE CONTENTS as a single JSON string.
//   3. Vercel Project Settings → Environment Variables → Add:
//        Name:  FIREBASE_ADMIN_SDK_JSON
//        Value: {paste the JSON content}
//        Environments: Production, Preview, Development
//   4. Redeploy.
//
// If the env var is missing, this module's helpers throw with a clear
// message that the proxy can surface to the caller as a 503-style
// "service not configured" response.

let cachedApp = null;
let cachedDb = null;
let cachedError = null;

function decodeServiceAccount() {
  const raw = process.env.FIREBASE_ADMIN_SDK_JSON;
  if (!raw) {
    // This module is shared by the upscaler, image-gen and video-gen
    // proxies, so the wording stays generic — every cloud-side AI tool
    // backed by Firestore is offline until this env var is set.
    throw new Error(
      'FIREBASE_ADMIN_SDK_JSON is not set in Vercel. The admin must paste their Firebase service-account JSON into Vercel → Project Settings → Environment Variables before any cloud-backed AI tool (upscaler, image gen, video gen) can run.',
    );
  }
  try {
    // Some users paste the JSON without escaping; Vercel handles that
    // fine. Others base64-encode it (recommended for safety on copy).
    // Detect both.
    const trimmed = raw.trim();
    if (trimmed.startsWith('{')) return JSON.parse(trimmed);
    // Looks like base64.
    const decoded = Buffer.from(trimmed, 'base64').toString('utf8');
    return JSON.parse(decoded);
  } catch (err) {
    throw new Error(`FIREBASE_ADMIN_SDK_JSON is not valid JSON: ${err.message}`);
  }
}

// Returns the initialised Firebase Admin app, creating it on the first
// call. Vercel reuses warm function instances, so we cache so we don't
// pay the init cost on every request.
function getAdminApp() {
  if (cachedApp) return cachedApp;
  if (cachedError) throw cachedError;

  try {
    // Lazy require so functions that don't call this don't pay the
    // cold-start cost of loading firebase-admin.
    // eslint-disable-next-line global-require
    const admin = require('firebase-admin');
    if (admin.apps && admin.apps.length) {
      cachedApp = admin.apps[0];
      return cachedApp;
    }
    const credential = decodeServiceAccount();
    cachedApp = admin.initializeApp({
      credential: admin.credential.cert(credential),
    });
    return cachedApp;
  } catch (err) {
    cachedError = err;
    throw err;
  }
}

function getDb() {
  if (cachedDb) return cachedDb;
  // eslint-disable-next-line global-require
  const admin = require('firebase-admin');
  getAdminApp();
  cachedDb = admin.firestore();
  return cachedDb;
}

// Verifies a Firebase ID token sent by the client and returns the
// decoded claims. Used by the AdminPanel "save token" flow to confirm
// the caller is signed in as the admin email before letting them write
// the privileged Firestore doc through this proxy. (We could also let
// the client write directly via Firestore SDK with security rules
// enforcing it — both paths exist here for defence-in-depth.)
async function verifyIdToken(idToken) {
  // eslint-disable-next-line global-require
  const admin = require('firebase-admin');
  getAdminApp();
  return admin.auth().verifyIdToken(idToken);
}

module.exports = {
  getAdminApp,
  getDb,
  verifyIdToken,
};
