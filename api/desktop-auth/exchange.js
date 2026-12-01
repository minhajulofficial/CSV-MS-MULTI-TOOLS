// POST /api/desktop-auth/exchange
// Exchange a one-time desktop code for an identity-only session (spec:
// docs/desktop-auth-web-spec.md §3). Called by the desktop app after the
// user opens csvtree://auth?code=<code>&state=<state>.
//
//   Body: { "code": "<code>", "client": "csvtree-desktop",
//           "version": "<app version>" }
//
//   200: { "ok": true, "session": { "userId", "email", "displayName",
//          "plan", "credits", "expiresAt" } }   (expiresAt: now + 1 hour)
//   400: { "ok": false, "error": "invalid-code" | "expired-code" |
//          "used-code" | "invalid-request" }
//   429: { "ok": false, "error": "too-many-attempts" }
//          (max 10 exchange attempts / IP / minute)
//   503: { "ok": false, "error": "service-unavailable" }
//
// No auth header is required — the code IS the auth. The code is
// single-use (marked used:true in a transaction before responding) and
// the session contains NO token of any kind: no Firebase custom token,
// no refresh token, no ID token, no API keys. The desktop never calls
// Firebase or any authed API with it.
//
// `token` / `access_token` / `id_token` / `session` in the body are
// rejected outright (400 invalid-request): the exchange accepts ONLY
// `code`. The code value is NEVER logged — logs carry only the first 12
// hex chars of its sha256.

const { getAdminApp, getDb } = require('../_lib/firebaseAdmin');
const {
  DesktopAuthError,
  checkExchangeRateLimit,
  exchangeDesktopCode,
  getClientIp,
  hasTokenParam,
  shaPrefix,
} = require('../_lib/desktopAuth');

function sendJson(res, code, obj) {
  res.setHeader('Content-Type', 'application/json');
  res.status(code).end(JSON.stringify(obj));
}

// Server-side profile for the session. Reads users/{uid} (plan, credits,
// displayName, email); if the doc is missing, falls back to the Firebase
// Auth user record for email/displayName with plan 'free', credits 0.
// Client-supplied userId / plan / credits are never trusted.
async function getUserProfile(uid) {
  const db = getDb();
  let email = '';
  let displayName = '';
  let plan = 'free';
  let credits = 0;
  try {
    const snap = await db.collection('users').doc(uid).get();
    if (snap.exists) {
      const u = snap.data() || {};
      email = String(u.email || '');
      displayName = String(u.displayName || '');
      plan = String(u.plan || 'free').toLowerCase();
      credits = Number(u.credits) || 0;
    }
  } catch {
    // Fall through to the Auth record below.
  }
  if (!email || !displayName) {
    try {
      const record = await getAdminApp().auth().getUser(uid);
      if (!email) email = String(record.email || '');
      if (!displayName) displayName = String(record.displayName || '');
    } catch {
      // Keep whatever the users doc gave us.
    }
  }
  if (!displayName) displayName = email ? email.split('@')[0] : 'User';
  return { email, displayName, plan, credits };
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

  // Rate-limit before any code lookup so a flood cannot be used to probe
  // codes (spec §3: max 10 exchange attempts / IP / minute).
  const ip = getClientIp(req);
  if (!checkExchangeRateLimit(ip)) {
    sendJson(res, 429, { ok: false, error: 'too-many-attempts' });
    return;
  }

  const body = req.body && typeof req.body === 'object' ? req.body : {};

  // The exchange accepts ONLY `code` — never a token-shaped parameter
  // in the body (spec §5; the desktop rejects those in the deep link).
  if (hasTokenParam(body)) {
    sendJson(res, 400, { ok: false, error: 'invalid-request' });
    return;
  }
  const code = typeof body.code === 'string' ? body.code : '';
  if (!code) {
    sendJson(res, 400, { ok: false, error: 'invalid-code' });
    return;
  }

  try {
    const db = getDb();
    const { session } = await exchangeDesktopCode(db, {
      code,
      getUserProfile,
    });
    // Log only the hash prefix + uid — never the code value.
    // eslint-disable-next-line no-console
    console.info(
      `desktop-auth exchange ok uid=${session.userId} code=${shaPrefix(code)}`,
    );
    sendJson(res, 200, { ok: true, session });
  } catch (err) {
    if (err instanceof DesktopAuthError) {
      sendJson(res, err.status, { ok: false, error: err.errorCode });
      return;
    }
    sendJson(res, 503, { ok: false, error: 'service-unavailable' });
  }
};
