// Pure helpers for the Admin Panel redesign (round 8).
// No Firebase / React imports — safe to unit-test under Node.
// The panel's plan counting used to hardcode plan ids (starter / pro /
// business); plan ids now come from settings, so every helper below
// derives counts from the data instead of a fixed list.

/** True when the user holds any paid plan (anything but 'free'). */
export function isPaidPlan(plan) {
  return !!plan && String(plan).toLowerCase() !== 'free';
}

/** Number of users on any paid plan. */
export function countPaidUsers(users) {
  return (users || []).filter((u) => isPaidPlan(u?.plan)).length;
}

/**
 * Per-plan user counts for a list of plan ids (e.g. ['free', 'starter',
 * 'pro']). Returns [{ id, count }] in the same order. Plans with no
 * users still appear (count 0) so pills/stats never jump around.
 */
export function planBreakdown(users, planIds) {
  const list = users || [];
  return (planIds || []).map((id) => ({
    id,
    count: list.filter((u) => (u?.plan || 'free') === id).length,
  }));
}

/**
 * Filter the Users-tab list for a tab id. 'users' (or anything unknown)
 * returns the whole list; 'users-free' / 'users-<planId>' filter by plan.
 * The old 'users-plus' tab (non-free non-pro) is gone — plan pills are
 * dynamic now, one per paid plan id.
 */
export function filterUsersByPlan(users, tab) {
  const list = users || [];
  if (!tab || tab === 'users') return list;
  if (tab === 'users-free') return list.filter((u) => (u?.plan || 'free') === 'free');
  if (tab.startsWith('users-')) {
    const planId = tab.slice('users-'.length);
    if (planId) return list.filter((u) => u?.plan === planId);
  }
  return list;
}

/**
 * Whether a tool is visible to users: enabled AND not access-disabled.
 * One definition shared by the Tools tab filter and the sidebar-order
 * logic (previously inlined in three places, with one copy wrong).
 */
export function isToolVisible(cfg) {
  if (!cfg) return false;
  return cfg.enabled !== false && cfg.accessLevel !== 'disabled';
}

/**
 * Mask an admin key for display: first 6 chars … last 4.
 * Short values are shown whole (nothing to hide in 10 chars or fewer).
 * Never returns the full value for a real key.
 */
export function maskAdminKey(value) {
  const v = String(value || '');
  if (!v) return '';
  if (v.length <= 10) return v;
  return `${v.slice(0, 6)}…${v.slice(-4)}`;
}
