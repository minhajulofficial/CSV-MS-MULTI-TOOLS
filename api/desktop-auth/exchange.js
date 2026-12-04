// POST /api/desktop-auth/exchange
// Exchange a one-time desktop code for an identity-only session (spec:
// docs/desktop-auth-web-spec.md §3). Called by the desktop app after the
// user opens csvtree://auth?code=<code>&state=<state>.
//
//   Body: { "code": "<code>", "client": "csvtree-desktop",
//           "version": "<app version>" }
//
//   200: { "ok": true, "session": { "userId", "email", "displayName",
//          "plan", "credits", "expiresAt" },   // (expiresAt: now + 1 hour)
//          "customToken": "<Firebase custom token>" | null }
//        The session stays identity-only (see below). `customToken` is
//        the §0.5 fix (v0.4.0): a Firebase custom token minted with the
//        Admin SDK for the same uid, returned ALONGSIDE the session so
//        the desktop app can sign the embedded web app in with
//        signInWithCustomToken and give it a real Firebase session.
//        It is minted per successful exchange, never stored server-side,
//        and the desktop must use it immediately and never persist it.
//        It is null only when minting itself failed — the exchange still
//        succeeds and the desktop falls back to its identity-only
//        session (the one-time code is already spent, so failing the
//        exchange here would burn the user's code for nothing).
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
// Firebase or any authed API with the session itself. The custom token
// returned alongside the session (see the 200 shape above) is NOT part
// of the session and must never be stored — it is a one-time,
// short-lived (1 h) credential for the immediate signInWithCustomToken
// call only.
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
    // §0.5 fix: mint a Firebase custom token for the same uid AFTER the
    // code is spent (so no token is ever minted for a failed exchange).
    // createCustomToken signs locally with the service-account key, so
    // it needs no extra IAM role beyond the Admin SDK credential the
    // mint endpoint already requires. The token is returned, never
    // stored; the desktop signs in with it immediately and discards it.
    let customToken = null;
    try {
      customToken = await getAdminApp()
        .auth()
        .createCustomToken(session.userId);
    } catch (err) {
      // Minting failed — do NOT fail the exchange: the one-time code is
      // already spent, and the desktop falls back to its identity-only
      // session. Log server-side only (uid, never the code or token).
      // eslint-disable-next-line no-console
      console.error(
        `desktop-auth exchange: custom token mint failed uid=${session.userId}: ${
          err && err.message ? err.message : err
        }`,
      );
      customToken = null;
    }
    // Log only the hash prefix + uid — never the code value.
    // eslint-disable-next-line no-console
    console.info(
      `desktop-auth exchange ok uid=${session.userId} code=${shaPrefix(code)} customToken=${customToken ? 'minted' : 'unavailable'}`,
    );
    sendJson(res, 200, { ok: true, session, customToken });
  } catch (err) {
    if (err instanceof DesktopAuthError) {
      sendJson(res, err.status, { ok: false, error: err.errorCode });
      return;
    }
    sendJson(res, 503, { ok: false, error: 'service-unavailable' });
  }
};
