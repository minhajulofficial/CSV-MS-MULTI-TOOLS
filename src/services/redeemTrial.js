// Client calls for the trial + redeem-code features. All grants are
// written server-side (api/_lib/redeemTrial.js via /api/ai-pool ops);
// this module only sends the verified ID token + payload and surfaces
// the server's verdict. It never writes plan/credits itself.
import { auth } from '../firebase/config';

const DAY_MS = 24 * 60 * 60 * 1000;

// Mirror of the server normaliser (api/_lib/redeemTrial.js) — keep in
// sync. Canonical 'CSV-XXXX-XXXX-XXXX' or null for a malformed code,
// so the UI can reject typos before spending a server attempt.
const CODE_ALPHABET = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';

export function normalizeRedeemCodeInput(input) {
  if (typeof input !== 'string') return null;
  let s = input.toUpperCase().replace(/O/g, '0').replace(/[IL]/g, '1');
  s = s.replace(/[^0-9A-Z]/g, '');
  if (s.startsWith('CSV')) s = s.slice(3);
  if (s.length !== 12) return null;
  for (const ch of s) {
    if (!CODE_ALPHABET.includes(ch)) return null;
  }
  return `CSV-${s.slice(0, 4)}-${s.slice(4, 8)}-${s.slice(8, 12)}`;
}

function clampInt(value, fallback, min, max) {
  const n = Math.floor(Number(value));
  if (!Number.isFinite(n)) return fallback;
  return Math.min(max, Math.max(min, n));
}

// Sanitised trial config for UI decisions (mirror of the server's
// trialConfigFromSettings; the server re-checks everything on claim).
export function trialConfigFromSettings(settings) {
  const raw = (settings && typeof settings === 'object' && settings.trial) || {};
  return {
    enabled: raw.enabled === true,
    days: clampInt(raw.days, 3, 1, 365),
    credits: clampInt(raw.credits, 500, 0, 100000),
    planId: typeof raw.planId === 'string' && raw.planId.trim() ? raw.planId.trim() : 'pro',
    claimWindowDays: clampInt(raw.claimWindowDays, 0, 0, 3650),
  };
}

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

/**
 * What the trial card should show:
 *   { mode: 'claim', days, credits, planId, planName }
 *   { mode: 'active', planId, planName, endsAtMs }
 *   { mode: 'hidden' }
 * Display-only — the server enforces eligibility on claim.
 */
export function trialUiState({ settings, userDoc, isAdminUser = false, nowMs = Date.now() } = {}) {
  const hidden = { mode: 'hidden' };
  if (!userDoc || isAdminUser) return hidden;
  const plan = typeof userDoc.plan === 'string' && userDoc.plan ? userDoc.plan : 'free';
  const expiresMs = toMs(userDoc.planExpiresAt);
  const expired = plan !== 'free' && expiresMs != null && expiresMs <= nowMs;
  const planNameFor = (planId) => settings?.prices?.[planId]?.name || planId;

  if (userDoc.planSource === 'trial' && plan !== 'free' && !expired) {
    return { mode: 'active', planId: plan, planName: planNameFor(plan), endsAtMs: expiresMs };
  }

  const trial = trialConfigFromSettings(settings);
  if (!trial.enabled) return hidden;
  if (userDoc.blocked === true) return hidden;
  if (userDoc.trialClaimedAt) return hidden;
  const effectiveFree = plan === 'free' || expired;
  if (!effectiveFree) return hidden;
  if (trial.claimWindowDays > 0) {
    const createdMs = toMs(userDoc.createdAt);
    if (createdMs == null || nowMs - createdMs > trial.claimWindowDays * DAY_MS) return hidden;
  }
  if (!settings?.prices?.[trial.planId]) return hidden;
  return {
    mode: 'claim',
    days: trial.days,
    credits: trial.credits,
    planId: trial.planId,
    planName: planNameFor(trial.planId),
  };
}

// "2d 4h" / "5h 12m" / "12m" / "under a minute" for the trial banner.
export function formatCountdown(endsAtMs, nowMs = Date.now()) {
  if (!endsAtMs) return '';
  const diff = endsAtMs - nowMs;
  if (diff <= 0) return 'ended';
  const totalMinutes = Math.floor(diff / 60000);
  const days = Math.floor(totalMinutes / (24 * 60));
  const hours = Math.floor((totalMinutes % (24 * 60)) / 60);
  const minutes = totalMinutes % 60;
  if (days > 0) return `${days}d ${hours}h`;
  if (hours > 0) return `${hours}h ${minutes}m`;
  if (minutes > 0) return `${minutes}m`;
  return 'under a minute';
}

async function postOp(op, payload = {}) {
  const user = auth.currentUser;
  if (!user) {
    const err = new Error('Sign in first.');
    err.code = 'unauthenticated';
    throw err;
  }
  const idToken = await user.getIdToken();
  const res = await fetch('/api/ai-pool', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${idToken}` },
    body: JSON.stringify({ op, idToken, ...payload }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || data.ok === false) {
    const err = new Error(data.error || `Request failed (${res.status}).`);
    err.code = data.code || 'unavailable';
    err.status = res.status;
    throw err;
  }
  return data;
}

// --- Trial nav eligibility (trial-nav round) -----------------------
// The nav "Free Trial" entry is shown ONLY to eligible new users.
// Eligibility is decided by the server (op=trial-eligibility ->
// { ok, eligible, code, reason, claimed, everPro, trialEnabled,
//   trial: { enabled, days, credits, planId, claimWindowDays } });
// normalizeTrialEligibility accepts that shape (and the legacy
// alias-only shape) and vetoes on any contradiction. The client
// gates below are display-only pre-checks so admins / paid / already-
// claimed users never even spend the call, and every unknown state
// (auth or admin-role still loading, user doc not loaded, request in
// flight, request failed, malformed reply) fails CLOSED: no entry.

export function normalizeTrialEligibility(data) {
  if (!data || typeof data !== 'object') {
    return {
      eligible: false, reason: 'malformed', code: 'malformed',
      claimed: false, everPro: false, trialEnabled: false, trial: null,
    };
  }
  // Server shape: { eligible, code, trial: { enabled, ... } } plus
  // aliases { reason, claimed, everPro, trialEnabled }. Derive each
  // fact from BOTH spellings so a contradiction in either vetoes.
  const code = typeof data.code === 'string' && data.code ? data.code : null;
  const trial = data.trial && typeof data.trial === 'object' ? data.trial : null;
  const claimed = data.claimed === true || code === 'already-claimed';
  const everPro = data.everPro === true || code === 'ever-paid-or-pro';
  const trialDisabled = data.trialEnabled === false
    || (trial !== null && trial.enabled === false)
    || code === 'trial-disabled';
  const eligible = data.ok !== false
    && data.eligible === true
    && code === null
    && !claimed
    && !everPro
    && !trialDisabled;
  const reason = typeof data.reason === 'string' && data.reason
    ? data.reason
    : (code || (eligible ? 'eligible' : 'ineligible'));
  return {
    eligible,
    reason,
    code: code || (eligible ? null : reason),
    claimed,
    everPro,
    trialEnabled: !trialDisabled
      && (data.trialEnabled === true || (trial !== null && trial.enabled === true)),
    trial: trial === null ? null : {
      enabled: trial.enabled === true,
      days: typeof trial.days === 'number' ? trial.days : null,
      credits: typeof trial.credits === 'number' ? trial.credits : null,
      planId: typeof trial.planId === 'string' ? trial.planId : null,
      claimWindowDays: typeof trial.claimWindowDays === 'number' ? trial.claimWindowDays : null,
    },
  };
}

// Local pre-checks shared by "should we ask the server" and "should
// the entry render". `userDoc` must be loaded: without it plan /
// claimed state is unknown, so the entry stays hidden.
function trialLocalGate({ signedIn, isAdminUser, adminRoleLoading, authLoading, userDoc, nowMs }) {
  if (!signedIn || authLoading || adminRoleLoading || isAdminUser) return false;
  if (!userDoc || userDoc.blocked === true) return false;
  if (userDoc.trialClaimedAt || userDoc.planSource === 'trial') return false;
  // Durable server marker: ever held paid/Pro/trial/redeem plan.
  if (userDoc.everPaidOrPro === true) return false;
  const plan = typeof userDoc.plan === 'string' && userDoc.plan ? userDoc.plan : 'free';
  const expiresMs = toMs(userDoc.planExpiresAt);
  const expired = plan !== 'free' && expiresMs != null && expiresMs <= nowMs;
  return plan === 'free' || expired;
}

export function shouldFetchTrialEligibility({
  signedIn = false, isAdminUser = false, adminRoleLoading = false,
  authLoading = false, userDoc = null, nowMs = Date.now(),
} = {}) {
  return trialLocalGate({ signedIn, isAdminUser, adminRoleLoading, authLoading, userDoc, nowMs });
}

/**
 * Render decision for the nav trial entry. `eligibility` is
 * { status: 'idle'|'loading'|'ready'|'error', data } where data is a
 * normalizeTrialEligibility() result. Only a ready + eligible server
 * verdict, on top of the local pre-checks, shows the entry.
 */
export function shouldShowTrialNavEntry({
  signedIn = false, isAdminUser = false, adminRoleLoading = false,
  authLoading = false, userDoc = null, eligibility = null, nowMs = Date.now(),
} = {}) {
  if (!trialLocalGate({ signedIn, isAdminUser, adminRoleLoading, authLoading, userDoc, nowMs })) return false;
  return eligibility?.status === 'ready' && eligibility?.data?.eligible === true;
}

// Redeem entry (sidebar): every signed-in non-admin, whatever their
// plan. Hidden while auth / admin role is still resolving so an
// Admin never sees it flash; admins redeem nothing (server-enforced).
export function shouldShowRedeemEntry({
  signedIn = false, isAdminUser = false, adminRoleLoading = false, authLoading = false,
} = {}) {
  return !!signedIn && !authLoading && !adminRoleLoading && !isAdminUser;
}

// Eligibility cache: the Topbar remounts per page, so without this
// every navigation would re-ask the server. One in-flight request is
// shared; a verdict is reused for 5 minutes, a failure for 60 seconds
// (fail-closed, no retry spam). Keyed by uid so an account switch can
// never inherit the previous user's verdict.
const ELIGIBILITY_TTL_MS = 5 * 60 * 1000;
const ELIGIBILITY_ERROR_TTL_MS = 60 * 1000;
let eligibilityCache = null; // { uid, at, data?, error?, promise? }

export function invalidateTrialEligibilityCache() {
  eligibilityCache = null;
}

export async function fetchTrialEligibility({ force = false } = {}) {
  const uid = auth.currentUser?.uid || null;
  if (!uid) {
    const err = new Error('Sign in first.');
    err.code = 'unauthenticated';
    throw err;
  }
  const now = Date.now();
  const hit = eligibilityCache;
  if (!force && hit && hit.uid === uid) {
    if (hit.promise) return hit.promise;
    if (hit.data && now - hit.at < ELIGIBILITY_TTL_MS) return hit.data;
    if (hit.error && now - hit.at < ELIGIBILITY_ERROR_TTL_MS) throw hit.error;
  }
  const promise = postOp('trial-eligibility').then(
    (raw) => {
      const data = normalizeTrialEligibility(raw);
      if (eligibilityCache?.promise === promise) {
        eligibilityCache = { uid, at: Date.now(), data };
      }
      return data;
    },
    (err) => {
      if (eligibilityCache?.promise === promise) {
        eligibilityCache = { uid, at: Date.now(), error: err };
      }
      throw err;
    },
  );
  eligibilityCache = { uid, at: now, promise };
  return promise;
}

// Fired after a successful claim so every mounted entry (nav pill,
// profile menu) hides immediately, without waiting for the user-doc
// subscription to flip the plan.
export const TRIAL_CLAIMED_EVENT = 'csvtree:trial-claimed';
// Fired when a claim attempt fails: eligibility may have changed
// under us (claimed elsewhere, trial switched off), so mounted
// entries re-ask the server and hide if no longer eligible.
export const TRIAL_ELIGIBILITY_STALE_EVENT = 'csvtree:trial-eligibility-stale';

function dispatchTrialEvent(name) {
  if (typeof window !== 'undefined' && typeof window.dispatchEvent === 'function') {
    window.dispatchEvent(new Event(name));
  }
}

export async function claimTrial() {
  let result;
  try {
    result = await postOp('trial-claim');
  } catch (err) {
    invalidateTrialEligibilityCache();
    dispatchTrialEvent(TRIAL_ELIGIBILITY_STALE_EVENT);
    throw err;
  }
  invalidateTrialEligibilityCache();
  dispatchTrialEvent(TRIAL_CLAIMED_EVENT);
  return result;
}

export async function redeemCode(code) {
  const result = await postOp('redeem', { code });
  // A redeem can move the user onto a paid plan (everPro), which
  // ends trial eligibility — drop any cached verdict.
  invalidateTrialEligibilityCache();
  return result;
}

// Admin code management. Server enforces roles: create / reveal /
// set-enabled / delete are Super-Admin-only; list / audit /
// reset-trial allow any Admin.
export function adminCodes(action, payload = {}) {
  return postOp('admin-codes', { action, ...payload });
}
