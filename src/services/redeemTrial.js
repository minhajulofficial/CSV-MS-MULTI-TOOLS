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

export function claimTrial() {
  return postOp('trial-claim');
}

export function redeemCode(code) {
  return postOp('redeem', { code });
}

// Admin code management. Server enforces roles: create / reveal /
// set-enabled / delete are Super-Admin-only; list / audit /
// reset-trial allow any Admin.
export function adminCodes(action, payload = {}) {
  return postOp('admin-codes', { action, ...payload });
}
