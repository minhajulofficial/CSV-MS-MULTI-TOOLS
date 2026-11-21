// POST /api/onboarding-complete — verify API onboarding server-side
// and grant the completion credit bonus exactly once.
//
// The client only calls this endpoint; it never grants credits itself
// (a client-side flag flip must not be able to mint credits).
//
// Reads (server-side, via Admin SDK):
//   settings/app `apiOnboarding`  { enabled, requiredKeysPerProvider,
//                                   completionBonusCredits }
//   settings/app `aiProviders`    { [providerId]: bool } — enabled providers
//   settings/app `apiMode`        (3 = admin-only: onboarding is void)
//   users/{uid}.apiKeys           the Firestore mirror of the user's keys
//                                 (COUNTS ONLY — values are XOR-obfuscated
//                                 and are never decrypted, logged, or read)
//   users/{uid}.apiOnboardingComplete / .apiOnboardingBonusGranted
//
// Responses:
//   onboarding disabled (or apiMode 3): { ok:true, complete:false, reason:'disabled' }
//   incomplete:  { ok:true, complete:false, missing:{ providerId: stillNeeded } }
//   just completed + bonus granted: { ok:true, complete:true, bonusGranted:<n> }
//   already granted: { ok:true, complete:true, bonusGranted:0, already:true }
//
// The completion flag + bonus are written in ONE Firestore transaction
// so a double-submit (or two tabs racing) can only grant once.
//
// Auth + Firestore access copy the pattern from api/adobe-tracker.js:
// same ./_lib/firebaseAdmin import, same Bearer / body.idToken
// extraction, same getDb().

const { getDb, verifyIdToken } = require('./_lib/firebaseAdmin');

const DEFAULT_REQUIRED_KEYS = 1; // when settings.apiOnboarding omits it
const ADMIN_EMAIL = String(process.env.ADMIN_EMAIL || 'minhajulofficial.bd@gmail.com').toLowerCase();

function sendJson(res, code, obj) {
  res.setHeader('Content-Type', 'application/json');
  res.status(code).end(JSON.stringify(obj));
}

// Count saved keys per provider from the Firestore mirror.
// Pure + unit-tested. `apiKeys` shape: { [providerId]: [{id, value, ...}] }.
// Only array lengths are counted — values are never touched.
function countKeysPerProvider(apiKeys) {
  const counts = {};
  if (!apiKeys || typeof apiKeys !== 'object') return counts;
  for (const [providerId, list] of Object.entries(apiKeys)) {
    if (Array.isArray(list)) counts[providerId] = list.length;
  }
  return counts;
}

// Pure + unit-tested completeness check.
// `settings` = { enabled, requiredKeysPerProvider, completionBonusCredits, apiMode }
// `enabledProviders` = [providerId, ...] from settings/app.aiProviders
// `keyCounts` = { [providerId]: n } from countKeysPerProvider()
// `alreadyComplete` / `bonusGranted` = the user's stored flags.
function computeOnboardingStatus({ settings, enabledProviders, keyCounts, alreadyComplete, bonusGranted }) {
  const onboarding = (settings && settings.apiOnboarding) || {};
  const enabled = onboarding.enabled !== false && settings.apiMode !== 3;
  if (!enabled) {
    return { complete: false, reason: 'disabled', missing: {}, bonus: 0 };
  }
  const required = Math.min(Math.max(Number(onboarding.requiredKeysPerProvider) || DEFAULT_REQUIRED_KEYS, 1), 3);
  const bonus = Math.max(0, Number(onboarding.completionBonusCredits) || 0);
  const missing = {};
  for (const providerId of enabledProviders || []) {
    const have = Number((keyCounts && keyCounts[providerId]) || 0);
    if (have < required) missing[providerId] = required - have;
  }
  const complete = Object.keys(missing).length === 0;
  return { complete, missing, bonus, alreadyComplete: !!alreadyComplete, bonusGranted: !!bonusGranted };
}

async function handler(req, res, deps) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
  if (req.method === 'OPTIONS') {
    res.status(204).end();
    return;
  }
  if (req.method !== 'POST') {
    sendJson(res, 405, { ok: false, error: 'Method not allowed. Use POST.', code: 'bad-method' });
    return;
  }

  // Auth — Firebase ID token (same shape as api/adobe-tracker.js).
  const header = String(req.headers.authorization || '');
  const bearer = header.toLowerCase().startsWith('bearer ') ? header.slice(7).trim() : '';
  const body = req.body && typeof req.body === 'object' ? req.body : {};
  const idToken = bearer || String(body.idToken || '') || String((req.query || {}).idToken || '');
  if (!idToken) {
    sendJson(res, 401, { ok: false, error: 'Sign in required.', code: 'unauthenticated' });
    return;
  }
  let uid = '';
  let email = '';
  try {
    const decoded = await verifyIdToken(idToken);
    uid = decoded.uid || '';
    email = String(decoded.email || '').toLowerCase();
  } catch {
    sendJson(res, 401, { ok: false, error: 'Invalid or expired session. Sign in again.', code: 'unauthenticated' });
    return;
  }
  if (!uid) {
    sendJson(res, 401, { ok: false, error: 'Sign in required.', code: 'unauthenticated' });
    return;
  }

  const db = (deps && deps.db) || getDb();
  const FieldValue =
    (deps && deps.FieldValue) ||
    // eslint-disable-next-line global-require
    require('firebase-admin').firestore.FieldValue;

  let settings = {};
  let user = null;
  try {
    const [settingsSnap, userSnap] = await Promise.all([
      db.collection('settings').doc('app').get(),
      db.collection('users').doc(uid).get(),
    ]);
    settings = settingsSnap.exists ? settingsSnap.data() || {} : {};
    user = userSnap.exists ? userSnap.data() || {} : {};
  } catch {
    sendJson(res, 503, { ok: false, error: 'Settings unavailable. Try again shortly.', code: 'unavailable' });
    return;
  }

  const isAdmin = !!email && email === ADMIN_EMAIL;
  // Admins bypass the onboarding lock entirely (PLAN §3.4 / §6.6).
  // They have no keys to add and no bonus to claim.
  if (isAdmin) {
    sendJson(res, 200, { ok: true, complete: true, bonusGranted: 0, already: true, admin: true });
    return;
  }

  const aiProviders = settings.aiProviders || {};
  const enabledProviders = Object.keys(aiProviders).filter((id) => aiProviders[id] === true);
  const keyCounts = countKeysPerProvider(user.apiKeys);
  const status = computeOnboardingStatus({
    settings,
    enabledProviders,
    keyCounts,
    alreadyComplete: user.apiOnboardingComplete === true,
    bonusGranted: user.apiOnboardingBonusGranted === true,
  });

  if (!status.complete && status.reason === 'disabled') {
    sendJson(res, 200, { ok: true, complete: false, reason: 'disabled' });
    return;
  }
  if (!status.complete) {
    sendJson(res, 200, { ok: true, complete: false, missing: status.missing });
    return;
  }

  // Complete. Grant the bonus exactly once, in a transaction with the
  // completion flag — a racing double-submit can only win once.
  if (status.bonusGranted) {
    sendJson(res, 200, { ok: true, complete: true, bonusGranted: 0, already: true });
    return;
  }
  const bonus = status.bonus;
  const userRef = db.collection('users').doc(uid);
  try {
    const result = await db.runTransaction(async (tx) => {
      const snap = await tx.get(userRef);
      const data = snap.exists ? snap.data() || {} : {};
      if (data.apiOnboardingBonusGranted === true) return { amount: 0, already: true }; // lost the race
      tx.set(
        userRef,
        {
          apiOnboardingComplete: true,
          apiOnboardingCompletedAt: FieldValue.serverTimestamp(),
          apiOnboardingBonusGranted: true,
          apiOnboardingBonusCredits: bonus,
          credits: FieldValue.increment(bonus),
          creditsLifetime: FieldValue.increment(Math.max(0, bonus)),
        },
        { merge: true }
      );
      return { amount: bonus, already: false };
    });
    sendJson(res, 200, { ok: true, complete: true, bonusGranted: result.amount, already: result.already });
    return;
  } catch (e) {
    sendJson(res, 503, { ok: false, error: 'Could not record completion. Try again shortly.', code: 'unavailable' });
    return;
  }
}

module.exports = handler;
module.exports.countKeysPerProvider = countKeysPerProvider;
module.exports.computeOnboardingStatus = computeOnboardingStatus;
module.exports.DEFAULT_REQUIRED_KEYS = DEFAULT_REQUIRED_KEYS;
