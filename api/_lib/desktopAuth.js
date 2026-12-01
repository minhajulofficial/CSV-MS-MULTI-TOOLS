// Desktop auth — one-time codes linking the Electron app to a web session.
// Spec: docs/desktop-auth-web-spec.md (Phase 2b) in the pc-app workspace.
//
// Flow: the signed-in web app mints a 32-char one-time code
// (POST /api/desktop-auth/mint), opens csvtree://auth?code=<code>, and the
// desktop exchanges the code (POST /api/desktop-auth/exchange) for a
// SESSION THAT IS ONLY A LINK RECORD — { userId, email, displayName, plan,
// credits, expiresAt } — never a Firebase custom token, refresh token, ID
// token, API key, or any other long-lived bearer credential. The desktop
// never calls Firebase or any authed API with it; the renderer uses its
// own web Firebase session for all data.
//
// Security invariants (pinned by tests in the pc-app-auth-endpoint round):
//   * Codes are 32 chars of CSPRNG (crypto.randomBytes(24) -> base64url),
//     stored ONLY as their sha256 hash (the Firestore doc id IS the hash).
//   * Codes are single-use with a 120 s TTL; the exchange marks used:true
//     inside a Firestore transaction BEFORE responding, so a code stays
//     spent even if the response is lost.
//   * The code VALUE is never logged anywhere — logs carry only the first
//     12 hex chars of its sha256 (same fingerprint shape as the desktop's
//     sha256Short). Never pass the raw code to console.*.
//   * The exchange accepts ONLY `code` — `token` / `access_token` /
//     `id_token` / `session` in the body are rejected outright (the
//     desktop rejects those parameters in the deep link too).
//   * Mint accepts the Firebase ID token ONLY via the Authorization
//     header — never via ?idToken= or body.idToken (spec §5: never put a
//     token in a URL).
//   * Nothing here trusts client-supplied userId / plan / credits: the
//     session is built server-side from Firestore + the Admin SDK.
//
// Rate limits are in-memory per function instance (same shape as
// api/ai-proxy.js and api/_lib/trackerVault.js makeRateLimiter): Vercel
// scales horizontally, so a determined abuser can hit several instances —
// this slows naive abuse without affecting normal use. Mint is 5/uid/hour,
// exchange is 10/IP/minute.
//
// This module requires only node:crypto — no firebase-admin import — so it
// loads in tests without the real Admin SDK. Firestore access is injected
// as `db` (the Admin SDK Firestore instance in production).

const crypto = require('crypto');

const COLLECTION = 'desktopAuthCodes';
// Code TTL: 120 s (spec §2). Session TTL: 1 hour (spec §3).
const CODE_TTL_MS = 120 * 1000;
const CODE_TTL_SEC = 120;
const SESSION_TTL_MS = 60 * 60 * 1000;
// Rate limits (spec §2/§3).
const MINTS_PER_HOUR_PER_UID = 5;
const MINT_WINDOW_MS = 60 * 60 * 1000;
const EXCHANGES_PER_MIN_PER_IP = 10;
const EXCHANGE_WINDOW_MS = 60 * 1000;
// Same shape as the desktop's CODE_RE (desktop src/main/auth.js):
// first char alphanumeric, then 19-127 of [A-Za-z0-9._-].
const CODE_RE = /^[A-Za-z0-9][A-Za-z0-9._-]{19,127}$/;
// Same shape as the desktop's STATE_RE: opaque per-click binding.
const STATE_RE = /^[A-Za-z0-9._-]{1,128}$/;
// Parameter names that must never carry a credential in an exchange body.
const TOKEN_PARAM_NAMES = ['token', 'access_token', 'id_token', 'session'];

// Error carrying the exact `error` string the HTTP contract returns.
class DesktopAuthError extends Error {
  constructor(errorCode, status, message) {
    super(message || errorCode);
    this.name = 'DesktopAuthError';
    this.errorCode = errorCode;
    this.status = status;
  }
}

// 32-char base64url code from 24 CSPRNG bytes. base64url's alphabet
// includes '-' and '_', but CODE_RE requires an alphanumeric first char,
// so regenerate on the ~3% of draws that start with '-' or '_'.
function generateCode() {
  for (;;) {
    const code = crypto.randomBytes(24).toString('base64url');
    if (code.length === 32 && CODE_RE.test(code)) return code;
  }
}

function hashCode(code) {
  return crypto.createHash('sha256').update(String(code)).digest('hex');
}

// Log-safe fingerprint of a code: first 12 hex chars of its sha256.
// This is the ONLY form of a code that may ever appear in a log.
function shaPrefix(code) {
  return hashCode(code).slice(0, 12);
}

function isValidCodeShape(code) {
  return typeof code === 'string' && CODE_RE.test(code) && code.length === 32;
}

function isValidState(state) {
  return typeof state === 'string' && STATE_RE.test(state);
}

function hasTokenParam(body) {
  if (!body || typeof body !== 'object') return false;
  return TOKEN_PARAM_NAMES.some((name) =>
    Object.prototype.hasOwnProperty.call(body, name),
  );
}

// In-memory sliding-window limiter (same shape as
// api/_lib/trackerVault.js makeRateLimiter). Returns a check function;
// check._buckets is exposed so tests can reset state.
function createRateLimiter(limit, windowMs) {
  const buckets = new Map();
  function check(key, nowMs) {
    const now = nowMs || Date.now();
    const bucket = buckets.get(key) || [];
    const recent = bucket.filter((t) => now - t < windowMs);
    if (recent.length >= limit) return false;
    recent.push(now);
    buckets.set(key, recent);
    if (buckets.size > 1000) {
      for (const [k, v] of buckets) {
        const live = v.filter((t) => now - t < windowMs);
        if (live.length === 0) buckets.delete(k);
        else buckets.set(k, live);
      }
    }
    return true;
  }
  check._buckets = buckets;
  return check;
}

const mintRateLimiter = createRateLimiter(
  MINTS_PER_HOUR_PER_UID,
  MINT_WINDOW_MS,
);
const exchangeRateLimiter = createRateLimiter(
  EXCHANGES_PER_MIN_PER_IP,
  EXCHANGE_WINDOW_MS,
);

// Test hook: clears both limiter buckets. Production never calls this.
function resetRateLimits() {
  mintRateLimiter._buckets.clear();
  exchangeRateLimiter._buckets.clear();
}

function checkExchangeRateLimit(ip, nowMs) {
  return exchangeRateLimiter(String(ip || 'unknown'), nowMs);
}

// Client IP, same extraction as api/ai-proxy.js (Vercel sits behind a
// proxy, so x-forwarded-for carries the real client first).
function getClientIp(req) {
  return (
    String((req.headers['x-forwarded-for'] || '').split(',')[0] || '').trim() ||
    (req.socket && req.socket.remoteAddress) ||
    'unknown'
  );
}

function codeDocRef(db, code) {
  return db.collection(COLLECTION).doc(hashCode(code));
}

// Mint a one-time code for a signed-in uid. The caller has already
// verified the Firebase ID token. Returns { code, expiresInSec } — the
// code is returned ONLY here, to the signed-in web session, never logged.
// Throws DesktopAuthError: invalid-state (400), too-many-mints (429).
async function mintDesktopCode(db, { uid, state, nowMs }) {
  const now = nowMs || Date.now();
  if (!uid || typeof uid !== 'string') {
    throw new DesktopAuthError('unauthenticated', 401, 'Sign in required.');
  }
  if (!isValidState(state)) {
    throw new DesktopAuthError(
      'invalid-state',
      400,
      'state is required and must match /^[A-Za-z0-9._-]{1,128}$/.',
    );
  }
  // Rate-limit BEFORE invalidating anything: a rejected mint must not
  // burn the caller's previous (still valid) code.
  if (!mintRateLimiter(uid, now)) {
    throw new DesktopAuthError(
      'too-many-mints',
      429,
      'Too many desktop codes. Try again later.',
    );
  }

  const code = generateCode();
  const codeHash = hashCode(code);
  const expiresAtMs = now + CODE_TTL_MS;

  // One code per mint: minting again invalidates the previous unspent
  // code(s) for this uid (spec §2). Single-field query — auto-indexed,
  // no composite index needed. Deleting ALL prior docs for the uid is
  // safe: a doc already marked used:true inside an exchange transaction
  // can never be spent again, so removing it here only retires history.
  // (This is also what cleans up spent docs: see the deletion note on
  // exchangeDesktopCode.)
  const oldSnap = await db
    .collection(COLLECTION)
    .where('uid', '==', uid)
    .get();
  await Promise.all(oldSnap.docs.map((docSnap) => docSnap.ref.delete()));

  await db
    .collection(COLLECTION)
    .doc(codeHash)
    .set({
      uid,
      createdAt: new Date(now).toISOString(),
      createdAtMs: now,
      expiresAt: new Date(expiresAtMs).toISOString(),
      expiresAtMs,
      used: false,
      state,
    });

  return { code, expiresInSec: CODE_TTL_SEC };
}

// Exchange a one-time code for an identity-only session. `getUserProfile`
// is an async (uid) => ({ email, displayName, plan, credits }) supplied
// by the handler — it reads server-side state only, never client input.
// Returns { session, codeHash }. Throws DesktopAuthError: invalid-code /
// expired-code / used-code (400). A failed attempt reveals nothing about
// whether the code ever existed beyond the spec's own error names.
//
// NOTE on deletion (spec §3 vs §7.3): §3 says "Delete the code document
// after a successful exchange (or let a TTL sweep remove it within 24 h)"
// — but §7.3 requires exchanging the SAME code again to return
// `used-code`, which is only observable while the used doc still exists.
// This round takes the spec's own TTL-sweep option: a spent doc is KEPT
// with used:true (so re-exchange provably returns used-code) and is
// removed by (a) the owner's next mint, which deletes all their prior
// docs, (b) a re-exchange after expiry, whose expired branch deletes it,
// or (c) a future TTL sweep (not built in this endpoint-only round —
// flagged as a follow-up). The doc holds no code value (its id is the
// hash), so keeping it leaks nothing spendable.
async function exchangeDesktopCode(db, { code, nowMs, getUserProfile }) {
  const now = nowMs || Date.now();
  if (!isValidCodeShape(code)) {
    throw new DesktopAuthError('invalid-code', 400, 'Invalid code.');
  }
  const ref = codeDocRef(db, code);

  // Mark used:true FIRST, inside the transaction, then respond — a code
  // is single-use even if the response is lost (spec §3). The checks run
  // in the spec's own order: missing -> expired -> used.
  const result = await db.runTransaction(async (t) => {
    const snap = await t.get(ref);
    if (!snap.exists) return { reason: 'invalid' };
    const data = snap.data() || {};
    // A missing or non-numeric expiry is treated as expired, never as
    // never-expiring: a malformed code doc must fail closed.
    const expiresAtMs = Number(data.expiresAtMs);
    if (!Number.isFinite(expiresAtMs) || expiresAtMs <= now) {
      t.delete(ref);
      return { reason: 'expired' };
    }
    if (data.used) return { reason: 'used' };
    t.update(ref, { used: true, usedAtMs: now, usedAt: new Date(now).toISOString() });
    return { reason: 'ok', data };
  });

  if (result.reason === 'invalid') {
    throw new DesktopAuthError('invalid-code', 400, 'Invalid code.');
  }
  if (result.reason === 'expired') {
    throw new DesktopAuthError('expired-code', 400, 'Code has expired.');
  }
  if (result.reason === 'used') {
    throw new DesktopAuthError('used-code', 400, 'Code has already been used.');
  }

  const uid = String(result.data.uid || '');
  if (!uid) {
    // A stored code without a uid can never mint a session; treat it as
    // invalid rather than leaking an empty session.
    throw new DesktopAuthError('invalid-code', 400, 'Invalid code.');
  }
  const profile = (await getUserProfile(uid)) || {};
  const session = {
    userId: uid,
    email: String(profile.email || ''),
    displayName: String(profile.displayName || ''),
    plan: String(profile.plan || 'free'),
    credits: Number(profile.credits) || 0,
    expiresAt: new Date(now + SESSION_TTL_MS).toISOString(),
  };
  // Identity + expiry ONLY — no token of any kind ever goes in here.
  // The spent code doc is deliberately KEPT with used:true (see the
  // note above): deleting it here would make a re-exchange return
  // invalid-code instead of the spec's used-code.
  return { session, codeHash: hashCode(code) };
}

module.exports = {
  COLLECTION,
  CODE_TTL_MS,
  CODE_TTL_SEC,
  SESSION_TTL_MS,
  MINTS_PER_HOUR_PER_UID,
  EXCHANGES_PER_MIN_PER_IP,
  CODE_RE,
  STATE_RE,
  TOKEN_PARAM_NAMES,
  DesktopAuthError,
  generateCode,
  hashCode,
  shaPrefix,
  isValidCodeShape,
  isValidState,
  hasTokenParam,
  createRateLimiter,
  resetRateLimits,
  checkExchangeRateLimit,
  getClientIp,
  mintDesktopCode,
  exchangeDesktopCode,
};
