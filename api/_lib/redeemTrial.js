// Trial + redeem-code server logic (rides api/ai-pool.js ops — the
// Hobby plan's 12-function limit leaves no slot for a new endpoint):
//   op=trial-eligibility signed-in user: may the client show the trial
//                    nav/CTA? Read-only decision (plus marker backfill),
//                    never claims.
//   op=trial-claim   signed-in new free user claims the admin-configured
//                    trial once (plan/days/credits from settings/app.trial).
//                    Anyone who EVER held a paid/Pro/trial/redeem plan is
//                    permanently ineligible (see everPaidOrPro below).
//   op=redeem        signed-in user redeems a code for a plan grant.
//   op=admin-codes   code management + trial reset (role-checked:
//                    create/reveal/enable/delete = Super Admin only,
//                    list/audit/reset-trial = any Admin).
//
// Security model:
//   - Identity comes ONLY from the verified Firebase ID token.
//   - Claim/redeem grants are written here with the Admin SDK inside
//     Firestore transactions. The client can never grant itself a plan
//     or credits (rules also forbid self-edits of plan/credits and of
//     trialClaimedAt/trialEndsAt/planSource once published).
//   - Redeem codes are stored as redeemCodes/{sha256(code)} with the
//     plaintext only AES-256-GCM-encrypted in `codeEnc` (poolCrypto,
//     same POOL_KEY_SECRET as the key pool) so the Super Admin can
//     re-view them; a Firestore leak alone yields no usable codes.
//     Clients never read these collections (deny-all rules +
//     default-deny before publish).
//   - Trial is for new users only: users/{uid}.everPaidOrPro (+At/+Source)
//     is a durable, monotonic marker set in the SAME write as every
//     trial/redeem grant here, by admin plan grants in userService
//     (setUserPlan/renewUserPlan/migrations, incl. payment approval), and
//     by the expiry cron. For accounts predating the marker, eligibility
//     derives it from history and backfills it: current/expired non-free
//     plan, planSource/trial fields, trialClaims, approved
//     payment_requests, subscriptions, payments, redeemCodeUses.
//     creditsLifetime is NOT a signal (free signup/onboarding/admin
//     credit grants all raise it; paid top-ups do not).
//   - One trial per user is enforced by trialClaims/{uid} (server-only)
//     in addition to the user-doc trialClaimedAt flag, so clearing the
//     flag from a client cannot re-arm a trial even before the rules
//     publish lands.
//   - Redeem failures are rate-limited per uid and every code problem
//     (missing / disabled / expired / exhausted) returns the SAME
//     generic error — no oracle for guessing which check failed.
//   - Admins (incl. Super Admin) cannot claim/redeem: a grant would
//     overwrite their own plan. Test on a normal account instead.

const crypto = require('crypto');
const { getDb, verifyIdToken } = require('./firebaseAdmin');
const { resolveAdminRole } = require('./adminRoles');
const { encryptPoolKey, decryptPoolKey, PoolDisabledError } = require('./poolCrypto');

const CODES_COLLECTION = 'redeemCodes';
const USES_COLLECTION = 'redeemCodeUses';
const ATTEMPTS_COLLECTION = 'redeemAttempts';
const TRIAL_CLAIMS_COLLECTION = 'trialClaims';

const DAY_MS = 24 * 60 * 60 * 1000;
const RATE_LIMIT_MAX_FAILS = 10;
const RATE_LIMIT_WINDOW_MS = 60 * 60 * 1000;
const MAX_BATCH_CODES = 500;

// Crockford base32 (no I/L/O/U): 12 chars = 60 bits, unguessable.
// Input normalisation maps the look-alikes users actually type
// (O->0, I/L->1) so a hand-copied code still redeems.
const CODE_ALPHABET = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';
const CODE_BODY_LENGTH = 12;

const TRIAL_DEFAULTS = {
  enabled: false,
  days: 3,
  credits: 500,
  planId: 'pro',
  // New-user age window. An explicit admin 0 still means no age limit
  // (history ban below always applies); missing config fails toward
  // new users only instead of opening the trial to every old account.
  claimWindowDays: 30,
};

function sendJson(res, code, obj) {
  res.setHeader('Content-Type', 'application/json');
  res.status(code).end(JSON.stringify(obj));
}

class HttpError extends Error {
  constructor(status, code, message, extra) {
    super(message);
    this.status = status;
    this.code = code;
    this.extra = extra || null;
  }
}

function httpError(status, code, message, extra) {
  return new HttpError(status, code, message, extra);
}

// ── Code generation / normalisation ───────────────────────────────────────

function generateRedeemCode(randomBytes) {
  const bytes = (randomBytes || crypto.randomBytes)(CODE_BODY_LENGTH);
  let body = '';
  for (let i = 0; i < CODE_BODY_LENGTH; i += 1) {
    // 32 divides 256, so byte % 32 is unbiased.
    body += CODE_ALPHABET[bytes[i] % 32];
  }
  return formatRedeemCode(body);
}

function formatRedeemCode(body) {
  return `CSV-${body.slice(0, 4)}-${body.slice(4, 8)}-${body.slice(8, 12)}`;
}

// Canonical 'CSV-XXXX-XXXX-XXXX' or null when the shape is wrong.
// Accepts any case, missing/extra dashes or spaces, with or without
// the CSV prefix.
function normalizeRedeemCode(input) {
  if (typeof input !== 'string') return null;
  let s = input.toUpperCase().replace(/O/g, '0').replace(/[IL]/g, '1');
  s = s.replace(/[^0-9A-Z]/g, '');
  if (s.startsWith('CSV')) s = s.slice(3);
  if (s.length !== CODE_BODY_LENGTH) return null;
  for (const ch of s) {
    if (!CODE_ALPHABET.includes(ch)) return null;
  }
  return formatRedeemCode(s);
}

function redeemCodeHash(normalizedCode) {
  return crypto.createHash('sha256').update(String(normalizedCode), 'utf8').digest('hex');
}

function codeHint(normalizedCode) {
  return String(normalizedCode).slice(-4);
}

// ── Settings / user-state helpers ─────────────────────────────────────────

function clampInt(value, fallback, min, max) {
  const n = Math.floor(Number(value));
  if (!Number.isFinite(n)) return fallback;
  return Math.min(max, Math.max(min, n));
}

// Sanitised trial config from raw settings/app data. Anything missing
// or malformed falls back to the shipped defaults (trial OFF).
function trialConfigFromSettings(settings) {
  const raw = (settings && typeof settings === 'object' && settings.trial) || {};
  return {
    enabled: raw.enabled === true,
    days: clampInt(raw.days, TRIAL_DEFAULTS.days, 1, 365),
    credits: clampInt(raw.credits, TRIAL_DEFAULTS.credits, 0, 100000),
    planId: typeof raw.planId === 'string' && raw.planId.trim() ? raw.planId.trim() : TRIAL_DEFAULTS.planId,
    claimWindowDays: clampInt(raw.claimWindowDays, TRIAL_DEFAULTS.claimWindowDays, 0, 3650),
  };
}

// Firestore Timestamp | Date | ISO string | epoch ms -> ms (or null).
function toMs(value) {
  if (value == null) return null;
  if (typeof value === 'number') return Number.isFinite(value) ? value : null;
  if (value instanceof Date) {
    const t = value.getTime();
    return Number.isFinite(t) ? t : null;
  }
  if (typeof value === 'object' && typeof value.toDate === 'function') {
    const t = value.toDate().getTime();
    return Number.isFinite(t) ? t : null;
  }
  if (typeof value === 'string') {
    const t = Date.parse(value);
    return Number.isFinite(t) ? t : null;
  }
  return null;
}

// Effective plan state for grant decisions. A paid plan whose
// planExpiresAt has passed counts as free even if the daily cron /
// sign-in conversion has not run yet.
function planState(user, nowMs) {
  const plan = typeof user?.plan === 'string' && user.plan ? user.plan : 'free';
  const expiresMs = toMs(user?.planExpiresAt);
  const expired = plan !== 'free' && expiresMs != null && expiresMs <= nowMs;
  return {
    plan,
    expiresMs,
    expired,
    effectiveFree: plan === 'free' || expired,
    onTrial: user?.planSource === 'trial' && plan !== 'free' && !expired,
  };
}

const PAID_PAYMENT_STATUSES = new Set(['approved', 'paid', 'completed', 'complete', 'success', 'successful']);

// Was this history record created after a Super Admin full reset?
// Records with no usable timestamp count UNLESS a reset cleared
// history (the reset also clears the user-doc fields, and undated
// leftovers must not silently undo a deliberate Super Admin reset;
// any NEW grant re-sets everPaidOrPro with a fresh timestamp).
function afterHistoryClear(recordMs, clearedMs) {
  if (clearedMs == null) return true;
  return recordMs != null && recordMs > clearedMs;
}

// Derive "ever held a paid / Pro / trial / redeem plan" from the user
// doc + history collections. `history` is arrays of raw doc data:
// { approvedPayments, subscriptions, payments, redeemUses }.
// Returns { ever, reasons } — reasons are internal diagnostics only,
// never sent to the client (nav only needs eligible + code).
function deriveEverPaidOrPro({ user, claimRecord, history }) {
  const reasons = [];
  if (!user) return { ever: false, reasons };
  const clearedMs = toMs(user.trialHistoryClearedAt);
  const markerMs = toMs(user.everPaidOrProAt);
  if (user.everPaidOrPro === true && afterHistoryClear(markerMs, clearedMs)) reasons.push('marker');
  const plan = typeof user.plan === 'string' && user.plan ? user.plan.toLowerCase() : 'free';
  // A currently-held (even expired-but-not-yet-converted) non-free plan
  // always counts, reset or not: trial must never stack on a plan.
  if (plan !== 'free') reasons.push('current-plan');
  if (clearedMs == null) {
    if (user.planSource === 'trial' || user.planSource === 'redeem') reasons.push('plan-source');
    if (user.trialClaimedAt || user.trialEndsAt) reasons.push('trial-fields');
    // Free docs are created/converted with planExpiresAt null; a
    // leftover expiry on a free doc means a grant existed.
    if (plan === 'free' && user.planExpiresAt) reasons.push('leftover-expiry');
    if (user.category === 'student') reasons.push('student-category');
  }
  if (claimRecord && afterHistoryClear(toMs(claimRecord.claimedAt), clearedMs)) reasons.push('trial-claim');
  const h = history || {};
  for (const pay of h.approvedPayments || []) {
    if (pay && pay.status === 'approved'
      && afterHistoryClear(toMs(pay.approvedAt) ?? toMs(pay.createdAt), clearedMs)) {
      reasons.push('approved-payment'); break;
    }
  }
  for (const sub of h.subscriptions || []) {
    const subPlan = typeof sub?.planId === 'string' ? sub.planId.toLowerCase() : '';
    if (subPlan && subPlan !== 'free'
      && afterHistoryClear(toMs(sub.createdAt) ?? toMs(sub.startAt), clearedMs)) {
      reasons.push('subscription'); break;
    }
  }
  for (const pay of h.payments || []) {
    const status = typeof pay?.status === 'string' ? pay.status.toLowerCase() : '';
    if (PAID_PAYMENT_STATUSES.has(status)
      && afterHistoryClear(toMs(pay.paidAt) ?? toMs(pay.createdAt), clearedMs)) {
      reasons.push('payment'); break;
    }
  }
  for (const use of h.redeemUses || []) {
    if (use && afterHistoryClear(toMs(use.redeemedAt), clearedMs)) {
      reasons.push('redeem-use'); break;
    }
  }
  return { ever: reasons.length > 0, reasons };
}

// Marker patch for a grant happening NOW. trialHistoryClearedAt is
// cleared too, so a post-reset grant can never be read as pre-reset.
function everPaidOrProPatch(source, now, { clearHistory = true } = {}) {
  const patch = {
    everPaidOrPro: true,
    everPaidOrProAt: now.toISOString(),
    everPaidOrProSource: source,
  };
  if (clearHistory) patch.trialHistoryClearedAt = null;
  return patch;
}

// Pure trial-eligibility decision (unit-tested matrix). `claimRecord`
// is the trialClaims/{uid} doc data or null; `history` feeds
// deriveEverPaidOrPro. Fail-closed: no user doc / no createdAt (when a
// claim window applies) / any paid-or-Pro history = not eligible.
function trialEligibility({ user, trial, claimRecord, history, nowMs }) {
  if (!trial.enabled) return { eligible: false, code: 'trial-disabled' };
  if (!user) return { eligible: false, code: 'not-eligible' };
  if (user.blocked === true) return { eligible: false, code: 'not-eligible' };
  const clearedMs = toMs(user.trialHistoryClearedAt);
  const claimCounts = (user.trialClaimedAt && clearedMs == null)
    || (claimRecord && afterHistoryClear(toMs(claimRecord.claimedAt), clearedMs));
  if (claimCounts) return { eligible: false, code: 'already-claimed' };
  const derived = deriveEverPaidOrPro({ user, claimRecord, history });
  if (derived.ever) return { eligible: false, code: 'ever-paid-or-pro', reasons: derived.reasons };
  const state = planState(user, nowMs);
  if (!state.effectiveFree) return { eligible: false, code: 'not-eligible' };
  if (trial.claimWindowDays > 0) {
    const createdMs = toMs(user.createdAt);
    // Fail closed: an account with no recorded creation date cannot
    // prove it is inside the window.
    if (createdMs == null || nowMs - createdMs > trial.claimWindowDays * DAY_MS) {
      return { eligible: false, code: 'not-eligible' };
    }
  }
  return { eligible: true, code: null };
}

// Pure redeem stacking decision (unit-tested matrix):
//   free / expired        -> activate (expiry from now)
//   same plan active      -> extend (expiry += days)
//   trial active          -> upgrade (replace trial, expiry from now)
//   different paid active -> block (never silently downgrade)
//   same plan, no expiry  -> block (extending would impose an expiry
//                            on a lifetime-style grant)
function redeemStackingDecision({ user, code, nowMs }) {
  const state = planState(user, nowMs);
  if (state.effectiveFree) return { action: 'activate' };
  if (state.onTrial) return { action: 'upgrade' };
  if (state.plan === code.planId) {
    if (state.expiresMs == null) return { action: 'block', reason: 'no-expiry' };
    return { action: 'extend', baseExpiresMs: state.expiresMs };
  }
  return { action: 'block', reason: 'different-plan', currentPlan: state.plan };
}

// ── Auth ──────────────────────────────────────────────────────────────────

function depsOf(deps) {
  return {
    db: (deps && deps.db) || getDb(),
    FieldValue:
      (deps && deps.FieldValue) ||
      // eslint-disable-next-line global-require
      require('firebase-admin').firestore.FieldValue,
    verify: (deps && deps.verifyIdToken) || verifyIdToken,
    roleOf: (deps && deps.resolveAdminRole) || resolveAdminRole,
    nowMs: deps && typeof deps.nowMs === 'number' ? deps.nowMs : Date.now(),
    randomBytes: deps && deps.randomBytes,
  };
}

// Verified-token identity or throws HttpError(401). Same token
// extraction shape as the other ai-pool handlers.
async function authenticate(req, verify) {
  const header = String((req.headers && req.headers.authorization) || '');
  const bearer = header.toLowerCase().startsWith('bearer ') ? header.slice(7).trim() : '';
  const body = req.body && typeof req.body === 'object' ? req.body : {};
  const idToken = bearer || String(body.idToken || '') || String((req.query || {}).idToken || '');
  if (!idToken) throw httpError(401, 'unauthenticated', 'Sign in required.');
  let decoded;
  try {
    decoded = await verify(idToken);
  } catch {
    throw httpError(401, 'unauthenticated', 'Invalid or expired session. Sign in again.');
  }
  const uid = (decoded && decoded.uid) || '';
  if (!uid) throw httpError(401, 'unauthenticated', 'Sign in required.');
  return { uid, email: String((decoded && decoded.email) || '').toLowerCase(), body };
}

function sendHttpError(res, err, fallbackMessage) {
  if (err instanceof HttpError) {
    sendJson(res, err.status, { ok: false, error: err.message, code: err.code, ...(err.extra || {}) });
    return;
  }
  sendJson(res, 503, { ok: false, error: fallbackMessage, code: 'unavailable' });
}

// ── Trial history loading ─────────────────────────────────────────────────
// History queries are equality-only (no composite index needed).
// payment_requests status is admin-written on approval, redeemCodeUses
// is server-written: both reliable. subscriptions/payments can be
// client-created for oneself (rules), so a forged row can only block
// its owner's own trial — fail-closed, never a way to gain one.
// `getQuery` is tx.get inside a transaction (race-safe claim: the read
// set covers these queries + the user/claim docs, so a concurrent
// grant/approval/redeem forces a retry that re-decides) or a plain
// query.get() for the nav eligibility check.
async function loadTrialHistory(db, uid, getQuery) {
  const run = getQuery || ((q) => q.get());
  const [approvedPayments, subscriptions, payments, redeemUses] = await Promise.all([
    run(db.collection('payment_requests').where('uid', '==', uid).where('status', '==', 'approved').limit(20)),
    run(db.collection('subscriptions').where('userId', '==', uid).limit(100)),
    run(db.collection('payments').where('userId', '==', uid).limit(100)),
    run(db.collection(USES_COLLECTION).where('uid', '==', uid).limit(20)),
  ]);
  const rows = (snap) => (snap.docs || []).map((docSnap) => docSnap.data() || {});
  return {
    approvedPayments: rows(approvedPayments),
    subscriptions: rows(subscriptions),
    payments: rows(payments),
    redeemUses: rows(redeemUses),
  };
}

const TRIAL_INELIGIBLE_MESSAGES = {
  'trial-disabled': 'Free trial is not available right now.',
  'already-claimed': 'You have already used your free trial.',
  'ever-paid-or-pro': 'Free trial is only for new users who have never used a paid or Pro plan.',
  'not-eligible': 'This account is not eligible for a free trial.',
  'admin-not-eligible': 'Admins cannot claim a trial.',
};

// ── op=trial-eligibility ──────────────────────────────────────────────────
// Nav/CTA visibility only: never claims, never grants. The one write
// it may make is backfilling everPaidOrPro when history proves it, so
// later checks are a single-field read. Any failure is a 503 and the
// client must hide the trial entry (fail closed).
// Unified contract (merged round): { ok, eligible, code, trial } plus
// client aliases { reason, claimed, everPro, trialEnabled } derived
// from code/trial.enabled, so both spellings always agree.
function trialEligibilityPayload(eligible, code, publicTrial) {
  return {
    ok: true,
    eligible,
    code,
    reason: code || 'eligible',
    claimed: code === 'already-claimed',
    everPro: code === 'ever-paid-or-pro',
    trialEnabled: publicTrial.enabled === true,
    trial: publicTrial,
  };
}

async function trialEligibilityHandler(req, res, deps) {
  try {
    const d = depsOf(deps);
    const { uid, email } = await authenticate(req, d.verify);
    const settingsSnap = await d.db.collection('settings').doc('app').get();
    const settings = settingsSnap.exists ? settingsSnap.data() || {} : {};
    const trial = trialConfigFromSettings(settings);
    const publicTrial = {
      enabled: trial.enabled,
      days: trial.days,
      credits: trial.credits,
      planId: trial.planId,
      claimWindowDays: trial.claimWindowDays,
    };
    if ((await d.roleOf(d.db, email)) !== null) {
      sendJson(res, 200, trialEligibilityPayload(false, 'admin-not-eligible', publicTrial));
      return;
    }
    const userRef = d.db.collection('users').doc(uid);
    const [userSnap, claimSnap, history] = await Promise.all([
      userRef.get(),
      d.db.collection(TRIAL_CLAIMS_COLLECTION).doc(uid).get(),
      loadTrialHistory(d.db, uid),
    ]);
    const user = userSnap.exists ? userSnap.data() || {} : null;
    const claimRecord = claimSnap.exists ? claimSnap.data() || {} : null;
    const verdict = trialEligibility({ user, trial, claimRecord, history, nowMs: d.nowMs });
    // Backfill the durable marker from derived history (monotonic:
    // only ever sets true; a Super Admin full reset is the only clear,
    // and post-reset records re-derive on their own timestamps).
    if (user && user.everPaidOrPro !== true
      && deriveEverPaidOrPro({ user, claimRecord, history }).ever) {
      try {
        // Transactional guard: if a Super Admin full reset landed
        // after our reads, do not undo it with a stale backfill.
        await d.db.runTransaction(async (tx) => {
          const freshSnap = await tx.get(userRef);
          const fresh = freshSnap.exists ? freshSnap.data() || {} : null;
          if (!fresh || fresh.everPaidOrPro === true) return;
          if ((fresh.trialHistoryClearedAt || null) !== (user.trialHistoryClearedAt || null)) return;
          tx.set(userRef,
            everPaidOrProPatch('history-backfill', new Date(d.nowMs), { clearHistory: false }),
            { merge: true });
        });
      } catch { /* verdict already decided; next check retries */ }
    }
    sendJson(res, 200, trialEligibilityPayload(verdict.eligible, verdict.code, publicTrial));
  } catch (err) {
    sendHttpError(res, err, 'Could not check trial eligibility. Try again shortly.');
  }
}

// ── op=trial-claim ────────────────────────────────────────────────────────

async function trialClaimHandler(req, res, deps) {
  try {
    const d = depsOf(deps);
    const { uid, email } = await authenticate(req, d.verify);
    if ((await d.roleOf(d.db, email)) !== null) {
      throw httpError(403, 'admin-not-eligible', 'Admins cannot claim a trial — it would overwrite your own plan. Test with a normal account.');
    }
    const now = new Date(d.nowMs);
    const result = await d.db.runTransaction(async (tx) => {
      const settingsRef = d.db.collection('settings').doc('app');
      const userRef = d.db.collection('users').doc(uid);
      const claimRef = d.db.collection(TRIAL_CLAIMS_COLLECTION).doc(uid);
      const [settingsSnap, userSnap, claimSnap, history] = await Promise.all([
        tx.get(settingsRef),
        tx.get(userRef),
        tx.get(claimRef),
        loadTrialHistory(d.db, uid, (q) => tx.get(q)),
      ]);
      const settings = settingsSnap.exists ? settingsSnap.data() || {} : {};
      const trial = trialConfigFromSettings(settings);
      const user = userSnap.exists ? userSnap.data() || {} : null;
      const claimRecord = claimSnap.exists ? claimSnap.data() || {} : null;
      const verdict = trialEligibility({
        user,
        trial,
        claimRecord,
        history,
        nowMs: d.nowMs,
      });
      if (!verdict.eligible) {
        // Backfill the marker inside this transaction and COMMIT it
        // (return, don't throw — a throw would roll the backfill back),
        // then surface the rejection outside.
        if (user && user.everPaidOrPro !== true
          && deriveEverPaidOrPro({ user, claimRecord, history }).ever) {
          tx.set(userRef, everPaidOrProPatch('history-backfill', now, { clearHistory: false }), { merge: true });
        }
        return { rejected: verdict.code };
      }
      const planDef = settings.prices && settings.prices[trial.planId];
      if (!planDef) {
        throw httpError(503, 'trial-misconfigured', 'Trial is not configured correctly. Please contact support.');
      }
      const expiresMs = d.nowMs + trial.days * DAY_MS;
      const currentCredits = Number(user.credits) || 0;
      // Top-up, never drain — same grant semantics as setUserPlan.
      const credits = Math.max(currentCredits, trial.credits);
      tx.set(userRef, {
        plan: trial.planId,
        planSource: 'trial',
        planStartedAt: now,
        planExpiresAt: new Date(expiresMs).toISOString(),
        planRenewalReminderSent: false,
        credits,
        lastCreditResetAt: now,
        trialClaimedAt: now.toISOString(),
        trialEndsAt: new Date(expiresMs).toISOString(),
        ...everPaidOrProPatch('trial', now),
        updatedAt: now,
      }, { merge: true });
      tx.set(claimRef, {
        uid,
        email,
        planId: trial.planId,
        days: trial.days,
        credits: trial.credits,
        claimedAt: now.toISOString(),
        trialEndsAt: new Date(expiresMs).toISOString(),
      });
      return {
        plan: trial.planId,
        planName: planDef.name || trial.planId,
        days: trial.days,
        credits,
        trialEndsAt: new Date(expiresMs).toISOString(),
      };
    });
    if (result.rejected) {
      throw httpError(403, result.rejected,
        TRIAL_INELIGIBLE_MESSAGES[result.rejected] || TRIAL_INELIGIBLE_MESSAGES['not-eligible']);
    }
    sendJson(res, 200, { ok: true, ...result });
  } catch (err) {
    sendHttpError(res, err, 'Could not start your trial. Try again shortly.');
  }
}

// ── op=redeem ─────────────────────────────────────────────────────────────

const GENERIC_CODE_ERROR = 'This code is not valid. Check it and try again.';

async function readAttempts(db, uid) {
  try {
    const snap = await db.collection(ATTEMPTS_COLLECTION).doc(uid).get();
    return snap.exists ? snap.data() || {} : null;
  } catch {
    return null; // rate limiting must never break redeem itself
  }
}

async function recordFailedAttempt(db, uid, email, nowMs) {
  try {
    const ref = db.collection(ATTEMPTS_COLLECTION).doc(uid);
    const prev = await readAttempts(db, uid);
    const windowStartAt = Number(prev?.windowStartAt) || 0;
    const inWindow = nowMs - windowStartAt < RATE_LIMIT_WINDOW_MS;
    await ref.set({
      uid,
      email,
      failCount: inWindow ? (Number(prev?.failCount) || 0) + 1 : 1,
      windowStartAt: inWindow ? windowStartAt : nowMs,
      lastFailAt: nowMs,
    }, { merge: true });
  } catch { /* best effort */ }
}

async function clearAttempts(db, uid) {
  try {
    await db.collection(ATTEMPTS_COLLECTION).doc(uid).delete();
  } catch { /* best effort */ }
}

async function redeemHandler(req, res, deps) {
  let d;
  let identity = null;
  try {
    d = depsOf(deps);
    identity = await authenticate(req, d.verify);
    const { uid, email, body } = identity;
    if ((await d.roleOf(d.db, email)) !== null) {
      throw httpError(403, 'admin-not-eligible', 'Admins cannot redeem codes — it would overwrite your own plan. Test with a normal account.');
    }

    // Rate limit before touching the code store.
    const attempts = await readAttempts(d.db, uid);
    const windowStartAt = Number(attempts?.windowStartAt) || 0;
    if (
      (Number(attempts?.failCount) || 0) >= RATE_LIMIT_MAX_FAILS &&
      d.nowMs - windowStartAt < RATE_LIMIT_WINDOW_MS
    ) {
      const retryAfterSec = Math.ceil((windowStartAt + RATE_LIMIT_WINDOW_MS - d.nowMs) / 1000);
      throw httpError(429, 'rate-limited', 'Too many invalid codes. Please wait and try again later.', { retryAfterSec });
    }

    const normalized = normalizeRedeemCode(typeof body.code === 'string' ? body.code : '');
    if (!normalized) {
      await recordFailedAttempt(d.db, uid, email, d.nowMs);
      throw httpError(400, 'invalid-code', GENERIC_CODE_ERROR);
    }
    const hash = redeemCodeHash(normalized);
    const now = new Date(d.nowMs);

    let result;
    try {
      result = await d.db.runTransaction(async (tx) => {
        const codeRef = d.db.collection(CODES_COLLECTION).doc(hash);
        const userRef = d.db.collection('users').doc(uid);
        const useRef = d.db.collection(USES_COLLECTION).doc(`${hash}_${uid}`);
        const [codeSnap, userSnap, useSnap] = await Promise.all([
          tx.get(codeRef),
          tx.get(userRef),
          tx.get(useRef),
        ]);
        const code = codeSnap.exists ? codeSnap.data() || {} : null;
        const codeExpiresMs = code ? toMs(code.expiresAt) : null;
        if (
          !code ||
          code.enabled === false ||
          (codeExpiresMs != null && codeExpiresMs <= d.nowMs) ||
          (Number(code.usedCount) || 0) >= (Number(code.maxUses) || 0)
        ) {
          throw httpError(400, 'invalid-code', GENERIC_CODE_ERROR);
        }
        if (useSnap.exists) {
          throw httpError(409, 'already-redeemed', 'You have already redeemed this code.');
        }
        const user = userSnap.exists ? userSnap.data() || {} : null;
        if (!user) throw httpError(409, 'not-eligible', 'Your account is not ready yet. Sign in again and retry.');
        if (user.blocked === true) throw httpError(403, 'not-eligible', 'This account cannot redeem codes.');

        const decision = redeemStackingDecision({ user, code, nowMs: d.nowMs });
        if (decision.action === 'block') {
          throw httpError(
            409,
            'plan-conflict',
            decision.reason === 'no-expiry'
              ? 'You already have this plan with no expiry date, so this code cannot extend it. Contact support.'
              : `You already have an active ${decision.currentPlan} plan. This code is for a different plan — redeem it after your current plan ends, or contact support.`,
          );
        }

        const days = clampInt(code.days, 0, 0, 3650);
        const creditsAdded = clampInt(code.credits, 0, 0, 1000000);
        const baseMs = decision.action === 'extend' ? decision.baseExpiresMs : d.nowMs;
        const expiresMs = baseMs + days * DAY_MS;
        const currentCredits = Number(user.credits) || 0;
        const patch = {
          plan: code.planId,
          planSource: 'redeem',
          planExpiresAt: new Date(expiresMs).toISOString(),
          planRenewalReminderSent: false,
          credits: currentCredits + creditsAdded,
          creditsLifetime: (Number(user.creditsLifetime) || 0) + creditsAdded,
          lastCreditResetAt: now,
          updatedAt: now,
        };
        if (decision.action !== 'extend') patch.planStartedAt = now;
        if (code.planId && String(code.planId).toLowerCase() !== 'free') {
          Object.assign(patch, everPaidOrProPatch('redeem', now));
        }
        tx.set(userRef, patch, { merge: true });
        tx.update(codeRef, { usedCount: d.FieldValue.increment(1), lastUsedAt: now.toISOString() });
        tx.set(useRef, {
          codeHash: hash,
          codeHint: code.hint || codeHint(normalized),
          uid,
          email,
          planId: code.planId,
          days,
          credits: creditsAdded,
          action: decision.action,
          redeemedAt: now.toISOString(),
        });
        return {
          plan: code.planId,
          days,
          creditsAdded,
          credits: patch.credits,
          planExpiresAt: patch.planExpiresAt,
          action: decision.action,
        };
      });
    } catch (err) {
      // Only invalid-code failures feed the rate limiter; a real code
      // hitting already-redeemed / plan-conflict is not brute force.
      if (err instanceof HttpError && err.code === 'invalid-code') {
        await recordFailedAttempt(d.db, uid, email, d.nowMs);
      }
      throw err;
    }
    await clearAttempts(d.db, uid);
    sendJson(res, 200, { ok: true, ...result });
  } catch (err) {
    sendHttpError(res, err, 'Could not redeem that code. Try again shortly.');
  }
}

// ── op=admin-codes ────────────────────────────────────────────────────────

function publicCodeRow(id, data, nowMs) {
  const expiresMs = toMs(data.expiresAt);
  const usedCount = Number(data.usedCount) || 0;
  const maxUses = Number(data.maxUses) || 0;
  const status = data.enabled === false
    ? 'disabled'
    : expiresMs != null && expiresMs <= nowMs
      ? 'expired'
      : usedCount >= maxUses
        ? 'exhausted'
        : 'active';
  // Deliberately no codeEnc / plaintext: list is viewable by any
  // Admin, plaintext is Super-Admin reveal only.
  return {
    id,
    hint: data.hint || '',
    planId: data.planId || '',
    days: Number(data.days) || 0,
    credits: Number(data.credits) || 0,
    maxUses,
    usedCount,
    expiresAt: data.expiresAt || null,
    enabled: data.enabled !== false,
    status,
    batchId: data.batchId || null,
    note: data.note || '',
    createdBy: data.createdBy || '',
    createdAt: data.createdAt || null,
    lastUsedAt: data.lastUsedAt || null,
  };
}

function validateCreateInput(body, settings) {
  const planId = typeof body.planId === 'string' ? body.planId.trim() : '';
  if (!planId || !(settings.prices && settings.prices[planId])) {
    throw httpError(400, 'invalid-plan', 'Choose a valid plan for the code.');
  }
  const days = Math.floor(Number(body.days));
  if (!Number.isFinite(days) || days < 1 || days > 3650) {
    throw httpError(400, 'invalid-days', 'Days must be between 1 and 3650.');
  }
  const credits = Math.floor(Number(body.credits));
  if (!Number.isFinite(credits) || credits < 0 || credits > 1000000) {
    throw httpError(400, 'invalid-credits', 'Credits must be between 0 and 1,000,000.');
  }
  const maxUses = Math.floor(Number(body.maxUses ?? 1));
  if (!Number.isFinite(maxUses) || maxUses < 1 || maxUses > 100000) {
    throw httpError(400, 'invalid-max-uses', 'Max uses must be between 1 and 100,000.');
  }
  const count = Math.floor(Number(body.count ?? 1));
  if (!Number.isFinite(count) || count < 1 || count > MAX_BATCH_CODES) {
    throw httpError(400, 'invalid-count', `Count must be between 1 and ${MAX_BATCH_CODES}.`);
  }
  let expiresAt = null;
  if (body.expiresAt) {
    const ms = toMs(body.expiresAt);
    if (ms == null) throw httpError(400, 'invalid-expiry', 'Code expiry date is not valid.');
    expiresAt = new Date(ms).toISOString();
  }
  const note = typeof body.note === 'string' ? body.note.slice(0, 200) : '';
  return { planId, days, credits, maxUses, count, expiresAt, note };
}

async function adminCreateCodes(d, email, body) {
  const settingsSnap = await d.db.collection('settings').doc('app').get();
  const settings = settingsSnap.exists ? settingsSnap.data() || {} : {};
  const input = validateCreateInput(body, settings);
  const nowIso = new Date(d.nowMs).toISOString();
  const batchId = input.count > 1 ? `batch-${d.nowMs.toString(36)}-${crypto.randomBytes(3).toString('hex')}` : null;

  // Generate unique codes (hash collision check against the store;
  // 60-bit space makes this a formality, but correctness is cheap).
  const codes = [];
  const seen = new Set();
  let guard = 0;
  while (codes.length < input.count && guard < input.count * 5 + 10) {
    guard += 1;
    const code = generateRedeemCode(d.randomBytes);
    const hash = redeemCodeHash(code);
    if (seen.has(hash)) continue;
    seen.add(hash);
    // eslint-disable-next-line no-await-in-loop
    const existing = await d.db.collection(CODES_COLLECTION).doc(hash).get();
    if (existing.exists) continue;
    codes.push({ code, hash });
  }
  if (codes.length < input.count) {
    throw httpError(503, 'unavailable', 'Could not generate unique codes. Try again.');
  }

  // Encrypt first: if POOL_KEY_SECRET is missing we fail before any
  // write, never storing a plaintext code.
  let docs;
  try {
    docs = codes.map(({ code, hash }) => ({
      hash,
      data: {
        codeEnc: encryptPoolKey(code),
        hint: codeHint(code),
        planId: input.planId,
        days: input.days,
        credits: input.credits,
        maxUses: input.maxUses,
        usedCount: 0,
        expiresAt: input.expiresAt,
        enabled: true,
        batchId,
        note: input.note,
        createdBy: email,
        createdAt: nowIso,
        lastUsedAt: null,
      },
    }));
  } catch (err) {
    if (err instanceof PoolDisabledError || (err && err.code === 'POOL_DISABLED')) {
      throw httpError(503, 'code-storage-disabled', 'Code storage is not configured (POOL_KEY_SECRET is not set). Codes cannot be created until it is set in Vercel.');
    }
    throw err;
  }

  for (let i = 0; i < docs.length; i += 400) {
    const batch = d.db.batch();
    for (const { hash, data } of docs.slice(i, i + 400)) {
      batch.set(d.db.collection(CODES_COLLECTION).doc(hash), data);
    }
    // eslint-disable-next-line no-await-in-loop
    await batch.commit();
  }
  return {
    codes: codes.map((c) => c.code),
    batchId,
    planId: input.planId,
    days: input.days,
    credits: input.credits,
    maxUses: input.maxUses,
    expiresAt: input.expiresAt,
  };
}

async function adminCodesHandler(req, res, deps) {
  try {
    const d = depsOf(deps);
    const { email, body } = await authenticate(req, d.verify);
    const role = await d.roleOf(d.db, email);
    if (role === null) throw httpError(403, 'forbidden', 'Admin only.');
    const action = String(body.action || '').trim();
    const superOnly = ['create', 'reveal', 'set-enabled', 'delete', 'reset-trial-eligibility'];
    if (superOnly.includes(action) && role !== 'superadmin') {
      throw httpError(403, 'forbidden', 'Only the Super Admin can create or manage redeem codes.');
    }

    if (action === 'create') {
      const result = await adminCreateCodes(d, email, body);
      sendJson(res, 200, { ok: true, ...result });
      return;
    }

    if (action === 'list') {
      const snap = await d.db.collection(CODES_COLLECTION)
        .orderBy('createdAt', 'desc')
        .limit(500)
        .get();
      const codes = (snap.docs || []).map((docSnap) => publicCodeRow(docSnap.id, docSnap.data() || {}, d.nowMs));
      sendJson(res, 200, { ok: true, codes, role });
      return;
    }

    if (action === 'reveal') {
      const id = String(body.id || '');
      const snap = await d.db.collection(CODES_COLLECTION).doc(id).get();
      if (!snap.exists) throw httpError(404, 'not-found', 'Code not found.');
      let code;
      try {
        code = decryptPoolKey((snap.data() || {}).codeEnc);
      } catch (err) {
        if (err instanceof PoolDisabledError || (err && err.code === 'POOL_DISABLED')) {
          throw httpError(503, 'code-storage-disabled', 'Code storage is not configured (POOL_KEY_SECRET is not set).');
        }
        throw httpError(503, 'unavailable', 'Could not decrypt that code.');
      }
      sendJson(res, 200, { ok: true, code });
      return;
    }

    if (action === 'set-enabled') {
      const id = String(body.id || '');
      const ref = d.db.collection(CODES_COLLECTION).doc(id);
      const snap = await ref.get();
      if (!snap.exists) throw httpError(404, 'not-found', 'Code not found.');
      await ref.update({ enabled: body.enabled === true });
      sendJson(res, 200, { ok: true, id, enabled: body.enabled === true });
      return;
    }

    if (action === 'delete') {
      const id = String(body.id || '');
      await d.db.collection(CODES_COLLECTION).doc(id).delete();
      sendJson(res, 200, { ok: true, id });
      return;
    }

    if (action === 'audit') {
      const id = typeof body.id === 'string' && body.id ? body.id : null;
      let snap;
      if (id) {
        snap = await d.db.collection(USES_COLLECTION).where('codeHash', '==', id).get();
      } else {
        snap = await d.db.collection(USES_COLLECTION).orderBy('redeemedAt', 'desc').limit(200).get();
      }
      const uses = (snap.docs || [])
        .map((docSnap) => {
          const data = docSnap.data() || {};
          return {
            id: docSnap.id,
            codeHash: data.codeHash || '',
            codeHint: data.codeHint || '',
            uid: data.uid || '',
            email: data.email || '',
            planId: data.planId || '',
            days: Number(data.days) || 0,
            credits: Number(data.credits) || 0,
            action: data.action || '',
            redeemedAt: data.redeemedAt || null,
          };
        })
        .sort((a, b) => String(b.redeemedAt || '').localeCompare(String(a.redeemedAt || '')))
        .slice(0, 500);
      sendJson(res, 200, { ok: true, uses });
      return;
    }

    if (action === 'reset-trial' || action === 'reset-trial-eligibility') {
      const targetUid = String(body.uid || '');
      if (!targetUid) throw httpError(400, 'invalid-uid', 'Missing user id.');
      const now = new Date(d.nowMs);
      const userRef = d.db.collection('users').doc(targetUid);
      const userSnap = await userRef.get();
      const user = userSnap.exists ? userSnap.data() || {} : {};
      // reset-trial (any Admin): clears ONLY the claim record. The
      // everPaidOrPro marker and all payment/subscription/redeem
      // history are preserved, so a user who ever held a paid/Pro/
      // trial plan stays ineligible — the response says so plainly
      // instead of pretending the reset re-armed the trial.
      // reset-trial-eligibility (Super Admin only, above): full reset.
      // Clears the marker and stamps trialHistoryClearedAt so history
      // records from before the reset no longer derive eligibility
      // loss; any grant after the reset re-sets the marker. A user
      // currently ON a non-free plan still cannot claim until free.
      const full = action === 'reset-trial-eligibility';
      await d.db.collection(TRIAL_CLAIMS_COLLECTION).doc(targetUid).delete();
      const patch = {
        trialClaimedAt: null,
        trialEndsAt: null,
        updatedAt: now,
      };
      if (full) {
        patch.everPaidOrPro = false;
        patch.everPaidOrProAt = null;
        patch.everPaidOrProSource = null;
        patch.trialHistoryClearedAt = now.toISOString();
        if (!user.plan || String(user.plan).toLowerCase() === 'free') {
          patch.planSource = null;
          patch.planExpiresAt = null;
        }
      }
      await userRef.set(patch, { merge: true });
      sendJson(res, 200, {
        ok: true,
        uid: targetUid,
        reset: full ? 'full' : 'claim-only',
        everPaidOrPro: full ? false : user.everPaidOrPro === true,
        message: full
          ? 'Trial eligibility fully reset. The user can claim a trial again once on the Free plan.'
          : 'Trial claim cleared. Paid/Pro history is preserved, so this user may still be ineligible for a trial.',
      });
      return;
    }

    throw httpError(400, 'unknown-action', 'Unknown admin-codes action.');
  } catch (err) {
    sendHttpError(res, err, 'Redeem/trial admin request failed. Try again shortly.');
  }
}

module.exports = {
  trialEligibilityHandler,
  trialClaimHandler,
  redeemHandler,
  adminCodesHandler,
  // Pure helpers (unit-tested).
  generateRedeemCode,
  normalizeRedeemCode,
  redeemCodeHash,
  codeHint,
  trialConfigFromSettings,
  trialEligibility,
  trialEligibilityPayload,
  deriveEverPaidOrPro,
  everPaidOrProPatch,
  loadTrialHistory,
  redeemStackingDecision,
  planState,
  toMs,
  publicCodeRow,
  validateCreateInput,
  TRIAL_DEFAULTS,
  CODE_ALPHABET,
  RATE_LIMIT_MAX_FAILS,
  RATE_LIMIT_WINDOW_MS,
  MAX_BATCH_CODES,
  CODES_COLLECTION,
  USES_COLLECTION,
  ATTEMPTS_COLLECTION,
  TRIAL_CLAIMS_COLLECTION,
};
