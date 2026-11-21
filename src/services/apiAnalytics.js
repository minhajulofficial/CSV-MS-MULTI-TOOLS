// Admin API analytics — pure helpers for the Admin Panel pool/analytics
// card. No Firebase imports: everything here works on plain data, so it
// is unit-testable in Node without stubs. No key material ever flows
// through these helpers — only counts, statuses and tier/enabled flags.

// UTC date id, e.g. '2026-11-21'. Matches the server's dailyStatsDocId.
export function utcDateId(date) {
  const d = date instanceof Date ? date : new Date(date || Date.now());
  return d.toISOString().slice(0, 10);
}

// One row per provider (in PROVIDERS order) merging: admin settings
// (enabled + tier), pool key counts, and today's pool-execution stats.
// Providers with zero pool keys still get a row — the admin sees the
// whole system, not just the providers that happen to have keys.
export function buildProviderRows({ providers, aiProviders, providerAccess, poolByProvider, todayByProvider }) {
  const list = Array.isArray(providers) ? providers : [];
  return list.map((p) => {
    const pool = (poolByProvider && poolByProvider[p.id]) || {};
    const today = (todayByProvider && todayByProvider[p.id]) || {};
    return {
      id: p.id,
      name: p.name || p.id,
      enabled: !aiProviders || aiProviders[p.id] !== false,
      tier: providerAccess && providerAccess[p.id] === 'pro' ? 'pro' : 'free',
      poolTotal: Number(pool.total) || 0,
      poolHealthy: Number(pool.healthy) || 0,
      poolUses: Number(pool.uses) || 0,
      todayRequests: Number(today.requests) || 0,
      todaySuccess: Number(today.success) || 0,
      todayFail: Number(today.fail) || 0,
      todayNoKey: Number(today.noKey) || 0,
    };
  });
}

// Sum totals across a list of daily-stat docs (each: { totalRequests,
// totalSuccess, totalFail, totalNoKey }). Pure + unit-tested.
export function summarizeDailyStats(days) {
  const out = { requests: 0, success: 0, fail: 0, noKey: 0 };
  for (const d of Array.isArray(days) ? days : []) {
    out.requests += Number(d?.totalRequests) || 0;
    out.success += Number(d?.totalSuccess) || 0;
    out.fail += Number(d?.totalFail) || 0;
    out.noKey += Number(d?.totalNoKey) || 0;
  }
  out.successRate = out.requests > 0 ? Math.round((out.success / out.requests) * 100) : null;
  return out;
}

// The latest daily-stat doc by `date` (the "today" row). Null when the
// list is empty. Pure + unit-tested.
export function getLatestDailyStats(days) {
  const list = (Array.isArray(days) ? days : []).filter((d) => d && typeof d.date === 'string');
  if (!list.length) return null;
  list.sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
  return list[list.length - 1];
}
