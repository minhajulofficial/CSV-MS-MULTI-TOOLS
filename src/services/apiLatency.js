// Per-provider latency / health stats (client-side, lightweight).
//
// Used by buildAttemptPlan in aiApi.js to order candidate providers
// fastest-first instead of the static PROVIDERS declaration order.
// No key material, no PII, no prompt/image data is stored here — only
// timings and success/failure counters per provider id.
//
// Stats are per CAPABILITY ('vision' | 'text'): a provider that answers
// short text fast but vision slowly (or vice versa) must not be ranked
// for vision by its text timings. Entries are stored under
// `${providerId}:${capability}`; entries stored by older versions under
// the bare provider id are kept as a fallback when no fresh scoped stats
// exist, so ranking does not degrade to "unknown" on day one (they age
// out after the stale window).
//
// Persistence: localStorage (`csvtree_api_latency_v1`) so a ranking
// survives reloads; an in-memory mirror serves the hot path. Stats
// older than STALE_AFTER_MS are treated as unknown (a provider that
// was slow during an outage should not stay deprioritised forever).
//
// Scoped per signed-in user (`...:uid:<uid>`): two accounts sharing
// one browser profile must not inherit each other's rankings — a
// 35-prompt run that hammered providers into rate limits would
// otherwise hand the next account penalised EMAs for an hour (live
// symptom 2026-11-21: the admin manual run ranked slower than the
// free run that preceded it in the same browser). The legacy unscoped
// key is the fallback when signed out, so ranking does not degrade
// to "unknown" for signed-out callers.

const STORAGE_KEY_BASE = 'csvtree_api_latency_v1';

// The uid whose store is currently active, or null when signed out /
// never set. Wired from aiApi.setCurrentUserUid (single call site —
// AuthContext already calls it on sign-in/out).
let currentUid = null;

function storageKey() {
  return currentUid ? `${STORAGE_KEY_BASE}:uid:${currentUid}` : STORAGE_KEY_BASE;
}

/**
 * Scope latency stats to one user. Switching users drops the
 * in-memory mirror so the next read loads that user's store; the
 * other user's stats stay untouched in their own key.
 */
export function setLatencyUserUid(uid) {
  const next = uid ? String(uid) : null;
  if (next === currentUid) return;
  currentUid = next;
  memory = null;
}

/** The uid currently scoping the store, or null. Test/debug aid. */
export function getLatencyUserUid() {
  return currentUid;
}

// Weight of the newest sample in the exponential moving average.
const EMA_ALPHA = 0.3;

// Stats not updated within this window are treated as unknown.
export const LATENCY_STALE_AFTER_MS = 60 * 60 * 1000; // 1h

let memory = null; // { [providerId]: { emaMs, samples, successes, failures, lastMs, lastErrorAt, updatedAt } }

function load() {
  if (memory) return memory;
  memory = {};
  try {
    const raw = typeof localStorage !== 'undefined' ? localStorage.getItem(storageKey()) : null;
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === 'object') {
        Object.entries(parsed).forEach(([id, s]) => {
          if (!s || typeof s !== 'object') return;
          const emaMs = Number(s.emaMs);
          if (!Number.isFinite(emaMs) || emaMs < 0) return;
          memory[id] = {
            emaMs,
            samples: Math.max(0, Number(s.samples) || 0),
            successes: Math.max(0, Number(s.successes) || 0),
            failures: Math.max(0, Number(s.failures) || 0),
            lastMs: Number.isFinite(Number(s.lastMs)) ? Number(s.lastMs) : null,
            lastErrorAt: Number.isFinite(Number(s.lastErrorAt)) ? Number(s.lastErrorAt) : null,
            updatedAt: Number.isFinite(Number(s.updatedAt)) ? Number(s.updatedAt) : 0,
          };
        });
      }
    }
  } catch {}
  return memory;
}

function persist() {
  try {
    if (typeof localStorage === 'undefined') return;
    localStorage.setItem(storageKey(), JSON.stringify(memory || {}));
  } catch {}
}

function isFresh(stats) {
  if (!stats) return false;
  if (!Number.isFinite(stats.emaMs)) return false;
  return Date.now() - (stats.updatedAt || 0) < LATENCY_STALE_AFTER_MS;
}

// Scoped stats first; fall back to a legacy unscoped entry (written by
// older versions, which mixed capabilities) when no fresh scoped stats
// exist. Returns null when neither is fresh.
function lookupStats(stats, providerId, capability) {
  const scoped = stats[`${providerId}:${capability}`];
  if (isFresh(scoped)) return scoped;
  const legacy = stats[providerId];
  if (isFresh(legacy)) return legacy;
  return null;
}

/**
 * Record one attempt outcome for a provider.
 * @param {string} providerId
 * @param {number} ms - wall-clock duration of the attempt
 * @param {boolean} ok - whether the attempt succeeded
 * @param {string} [capability='vision'] - 'vision' (image in) or 'text'
 */
export function record(providerId, ms, ok = true, capability = 'vision') {
  if (!providerId || !Number.isFinite(ms) || ms < 0) return;
  const cap = capability === 'text' ? 'text' : 'vision';
  const key = `${providerId}:${cap}`;
  const stats = load();
  const prev = stats[key];
  const emaMs = prev && Number.isFinite(prev.emaMs)
    ? prev.emaMs + EMA_ALPHA * (ms - prev.emaMs)
    : ms;
  stats[key] = {
    emaMs,
    samples: (prev?.samples || 0) + 1,
    successes: (prev?.successes || 0) + (ok ? 1 : 0),
    failures: (prev?.failures || 0) + (ok ? 0 : 1),
    lastMs: ms,
    lastErrorAt: ok ? (prev?.lastErrorAt ?? null) : Date.now(),
    updatedAt: Date.now(),
  };
  persist();
}

/** Read-only snapshot of one provider's stats, or null when unknown/stale. */
export function getStats(providerId, capability = 'vision') {
  const stats = lookupStats(load(), providerId, capability);
  if (!stats) return null;
  return { ...stats };
}

/** All fresh stats (copy). */
export function getAllStats() {
  const out = {};
  Object.entries(load()).forEach(([id, s]) => {
    if (isFresh(s)) out[id] = { ...s };
  });
  return out;
}

/**
 * Rank provider ids fastest-first by EMA latency for one capability.
 *
 * - Providers with fresh success history come first, sorted by EMA.
 * - Unknown providers (no fresh stats) sort AFTER every known-healthy
 *   provider — an unknown provider never jumps ahead of a provider
 *   that is known to answer quickly.
 * - Providers that have only ever failed sort last.
 * - Ties / unknowns keep their input order (stable).
 */
export function rankProviders(ids, capability = 'vision') {
  const stats = load();
  const scored = (ids || []).map((id, idx) => {
    const s = lookupStats(stats, id, capability);
    const fresh = isFresh(s);
    let tier;
    if (fresh && s.successes > 0) tier = 0; // known healthy
    else if (fresh) tier = 2; // known, but never succeeded
    else tier = 1; // unknown / stale
    return {
      id,
      idx,
      tier,
      emaMs: fresh && Number.isFinite(s?.emaMs) ? s.emaMs : Infinity,
    };
  });
  scored.sort((a, b) => {
    if (a.tier !== b.tier) return a.tier - b.tier;
    if (a.emaMs !== b.emaMs) return a.emaMs - b.emaMs;
    return a.idx - b.idx;
  });
  return scored.map((s) => s.id);
}

/** Clear all latency stats (memory + storage). Used by tests / reset. */
export function resetLatencyStats() {
  memory = {};
  try {
    if (typeof localStorage !== 'undefined') localStorage.removeItem(storageKey());
  } catch {}
}
