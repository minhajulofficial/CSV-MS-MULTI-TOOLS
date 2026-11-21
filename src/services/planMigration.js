// One-time plan migration (pricing rebuild, PLAN12 §3.5).
//
// Pure module: no Firebase, React or DOM imports, so it is unit-testable
// in Node without the aiApi loader. The admin-run migration card
// (PlanMigrationCard.jsx) calls `buildMigrationPreview` to show counts
// first, then applies one bucket at a time with the write helpers in
// userService.js.
//
// Buckets:
// - expired-to-free: any paid plan whose planExpiresAt has passed → Free + 0 credits.
//   Takes precedence over every other bucket.
// - plus-to-student: live PLUS (lifetime) users → the new Student package.
// - pro-keep: current PRO users — the new Pro reuses the `pro` plan id, so the
//   definition change IS the migration; no user-doc write is needed. Listed in
//   the preview as "no action" so the admin sees the count.
// - other-paid-to-pro: any other paid plan id, not expired → new Pro, keeping
//   the current expiry (defensive; the live census says this bucket is empty).
// - free-over-150: free users holding more than the legitimate free max
//   (50 signup + 100 quest bonus = 150) → credits 0.
// - skip: everything else.
//
// Idempotency: after a run, plus users are `student`, expired users are
// `free` with 0 credits, free users are at 0, and `pro` users are `pro-keep`
// (no writes) — re-running the preview shows all zeros.

// Legitimate free-plan maximum: 50 signup credits + 100 API-quest bonus.
export const FREE_CREDIT_CAP = 150;

export const MIGRATION_BUCKETS = {
  'expired-to-free': { label: 'Expired → Free (credits 0)', writes: true },
  'plus-to-student': { label: 'PLUS → Student package', writes: true },
  'pro-keep': { label: 'PRO → new Pro (no change needed)', writes: false },
  'other-paid-to-pro': { label: 'Other paid → Pro (keep expiry)', writes: true },
  'free-over-150': { label: 'Free over 150 credits → 0', writes: true },
  skip: { label: 'No change', writes: false },
};

function toDateOrNull(value) {
  if (!value) return null;
  if (value instanceof Date) return value;
  if (typeof value.toDate === 'function') {
    try { return value.toDate(); } catch { return null; }
  }
  if (typeof value === 'number') return new Date(value);
  if (typeof value === 'string') {
    const d = new Date(value);
    return Number.isNaN(d.getTime()) ? null : d;
  }
  return null;
}

/**
 * Classify one user doc for the migration.
 * @param {object} user - user doc ({ plan, planExpiresAt, credits })
 * @param {Date} [now=new Date()]
 * @returns {{ bucket: string, reason: string }}
 */
export function classifyMigrationUser(user, now = new Date()) {
  const plan = String(user?.plan || 'free').toLowerCase();
  const credits = Number(user?.credits) || 0;
  const expiresAt = toDateOrNull(user?.planExpiresAt);
  // Expired plans convert first, whatever the plan id is.
  if (plan !== 'free' && expiresAt && now >= expiresAt) {
    return { bucket: 'expired-to-free', reason: `Plan ${plan} expired ${expiresAt.toISOString().slice(0, 10)}` };
  }
  if (plan === 'plus') {
    return { bucket: 'plus-to-student', reason: 'Lifetime PLUS moves to the Student package' };
  }
  if (plan === 'pro') {
    return { bucket: 'pro-keep', reason: 'New Pro reuses the pro plan id — definition change only' };
  }
  if (plan !== 'free') {
    return { bucket: 'other-paid-to-pro', reason: `Unknown paid plan ${plan} maps to new Pro, expiry kept` };
  }
  if (credits > FREE_CREDIT_CAP) {
    return { bucket: 'free-over-150', reason: `Free user holds ${credits} credits (max ${FREE_CREDIT_CAP})` };
  }
  return { bucket: 'skip', reason: 'Nothing to migrate' };
}

/**
 * Build the preview for a list of user docs.
 * @param {Array<object>} users
 * @param {Date} [now=new Date()]
 * @returns {{ buckets: Record<string, {count: number, users: Array<object>}>, total: number, actionable: number }}
 */
export function buildMigrationPreview(users, now = new Date()) {
  const buckets = {};
  for (const id of Object.keys(MIGRATION_BUCKETS)) {
    buckets[id] = { count: 0, users: [] };
  }
  const list = Array.isArray(users) ? users : [];
  for (const user of list) {
    const { bucket, reason } = classifyMigrationUser(user, now);
    buckets[bucket].count += 1;
    buckets[bucket].users.push({
      uid: user?.uid || '',
      email: user?.email || '',
      plan: String(user?.plan || 'free'),
      credits: Number(user?.credits) || 0,
      planExpiresAt: user?.planExpiresAt || null,
      reason,
    });
  }
  const actionable = Object.entries(buckets)
    .filter(([id]) => MIGRATION_BUCKETS[id].writes)
    .reduce((sum, [, b]) => sum + b.count, 0);
  return { buckets, total: list.length, actionable };
}
