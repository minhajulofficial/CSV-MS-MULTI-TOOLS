// POST /api/desktop-auth/mint
// Mint a one-time code that links the signed-in web session to the CSV
// Tree desktop app (spec: docs/desktop-auth-web-spec.md §2).
//
//   Authorization: Bearer <Firebase ID token>   (header ONLY — never
//     ?idToken= or body.idToken; spec §5 forbids tokens in URLs)
//   Body: { "state": "<opaque per-click string, [A-Za-z0-9._-]{1,128}>" }
//
//   200: { "ok": true, "code": "<32-char base64url>", "expiresInSec": 120 }
//   401: { "ok": false, "error": "unauthenticated" }
//   400: { "ok": false, "error": "invalid-state" }
//   429: { "ok": false, "error": "too-many-mints" }   (max 5 / uid / hour)
//   503: { "ok": false, "error": "service-unavailable" }
//
// The code is stored ONLY as its sha256 hash (Firestore doc id in
// `desktopAuthCodes`) and is NEVER logged — logs carry only the first 12
// hex chars of the hash. Minting again invalidates the caller's previous
// unspent code. The site opens csvtree://auth?code=<code>&state=<state>;
// the desktop exchanges the code at /api/desktop-auth/exchange.

const { getDb, verifyIdToken } = require('../_lib/firebaseAdmin');
const {
  DesktopAuthError,
  mintDesktopCode,
  shaPrefix,
} = require('../_lib/desktopAuth');

function sendJson(res, code, obj) {
  res.setHeader('Content-Type', 'application/json');
  res.status(code).end(JSON.stringify(obj));
}

module.exports = async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
  if (req.method === 'OPTIONS') {
    res.status(204).end();
    return;
  }
  if (req.method !== 'POST') {
    sendJson(res, 405, { ok: false, error: 'method-not-allowed' });
    return;
  }

  // Auth — Firebase ID token from the Authorization header ONLY. Query
  // and body tokens are deliberately NOT accepted: spec §5 never puts a
  // token in a URL, and mint is called by the signed-in site, which
  // always has the header available.
  const header = String(req.headers.authorization || '');
  const idToken = header.toLowerCase().startsWith('bearer ')
    ? header.slice(7).trim()
    : '';
  if (!idToken) {
    sendJson(res, 401, { ok: false, error: 'unauthenticated' });
    return;
  }
  let uid = '';
  try {
    const decoded = await verifyIdToken(idToken);
    uid = decoded.uid || '';
  } catch {
    sendJson(res, 401, { ok: false, error: 'unauthenticated' });
    return;
  }
  if (!uid) {
    sendJson(res, 401, { ok: false, error: 'unauthenticated' });
    return;
  }

  const body = req.body && typeof req.body === 'object' ? req.body : {};
  const state = typeof body.state === 'string' ? body.state : '';

  try {
    const db = getDb();
    const minted = await mintDesktopCode(db, { uid, state });
    // Log only the hash prefix — never the code value.
    // eslint-disable-next-line no-console
    console.info(
      `desktop-auth mint ok uid=${uid} code=${shaPrefix(minted.code)}`,
    );
    sendJson(res, 200, {
      ok: true,
      code: minted.code,
      expiresInSec: minted.expiresInSec,
    });
  } catch (err) {
    if (err instanceof DesktopAuthError) {
      sendJson(res, err.status, { ok: false, error: err.errorCode });
      return;
    }
    // Missing FIREBASE_ADMIN_SDK_JSON (or any other backend failure):
    // the service is not configured, not the caller's fault.
    sendJson(res, 503, { ok: false, error: 'service-unavailable' });
  }
};
