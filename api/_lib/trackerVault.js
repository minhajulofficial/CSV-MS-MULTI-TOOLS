// Pure helpers for the Adobe Tracker vault (api/adobe-tracker.js).
//
// Mirrors the AI pool vault (api/ai-pool.js) semantics exactly — same
// status values, same 6h auth park, same disable-after-3-auth-failures,
// same LRU healthy pick, same 30/min/IP rate-limit shape — so the
// tracker pool behaves like the AI provider vaults. No Firebase, no
// network, no key material here: safe to unit-test in Node.
//
// The vault collection is `trackerPoolKeys` (one doc per Apify key,
// id `apify_<sha256(key)>`); values are AES-256-GCM encrypted with
// POOL_KEY_SECRET via ./poolCrypto.js (same as apiPoolKeys).

const TRANSIENT_COOLDOWN_MS = 5 * 60 * 1000; // same as AI pool KEY_REHAB_MS
const QUOTA_COOLDOWN_MS = 60 * 60 * 1000; // same as AI pool QUOTA_REHAB_MS
const MAX_COOLDOWN_MS = 6 * 60 * 60 * 1000; // auth park, same as AI pool
const MAX_AUTH_FAILURES = 3; // disable after the 3rd auth failure, same as AI pool
const RATE_LIMIT_PER_MIN = 30; // same shape as ai-pool.js / api/ai-proxy.js
const RATE_LIMIT_WINDOW_MS = 60 * 1000;
const TRACKER_VAULT_COLLECTION = 'trackerPoolKeys';
const TRACKER_STATS_COLLECTION = 'trackerDailyStats';

// Doc id for a vault key — same `<provider>_<hash>` shape as the AI pool.
function vaultDocId(keyHash) {
  return `apify_${keyHash}`;
}

// Mask a key value for admin display. Never returns the value itself.
function maskVaultKey(k) {
  const s = String(k || '');
  if (s.length <= 12) return `${s.slice(0, 4)}••••`;
  return `${s.slice(0, 8)}••••${s.slice(-4)}`;
}

// ── Health / selection (mirrors ai-pool.js isPoolKeyHealthy /
// selectHealthyPoolKey, including the rehabilitation rule: a key whose
// cooldown has expired is eligible again even if its status still says
// 'cooling'/'unhealthy'. 'disabled' keys never revive on their own. ──
function isVaultKeyHealthy(doc, now) {
  if (!doc) return false;
  if (doc.status === 'disabled') return false;
  const until = Number(doc.cooldownUntil) || 0;
  if (until > now) return false;
  if (doc.status === 'active') return true;
  if (doc.status === 'cooling' || doc.status === 'unhealthy') return true;
  return doc.status == null; // legacy docs without a status field
}

function selectHealthyVaultKey(docs, now) {
  const at = now || Date.now();
  const healthy = (Array.isArray(docs) ? docs : []).filter((d) => isVaultKeyHealthy(d, at));
  healthy.sort((a, b) => (Number(a.lastUsedAt) || 0) - (Number(b.lastUsedAt) || 0));
  return healthy[0] || null;
}

// ── Error classification (mirrors ai-pool.js classifyPoolError) ─────
// Returns { cooldownMs, kind }. 'auth' = 6h park, 'rate'/'transient' =
// 5 min cooling, 'bad-input' = 0 (a 400 means bad input — retrying
// other keys cannot help, so the caller throws without marking).
function classifyTrackerError(err, opts) {
  const msg = String((err && err.message) || '').toLowerCase();
  const status = (err && err.upstreamStatus) || (err && err.status);
  // apifyRun maps an upstream 401/403 to a 502 with this message, so
  // match the message as well as the status.
  if (status === 401 || status === 403 || /invalid|incorrect|unauthorized|forbidden|rejected the key/.test(msg)) {
    // Auth park: default 6h, or opts.authCooldownMs when the admin tuned
    // the vault park (V7 §16/§17).
    const authMs = (opts && Number(opts.authCooldownMs) > 0) ? Number(opts.authCooldownMs) : MAX_COOLDOWN_MS;
    return { cooldownMs: authMs, kind: 'auth' };
  }
  if (status === 429 || /rate.?limit|too.?many.?requests/.test(msg)) {
    return { cooldownMs: TRANSIENT_COOLDOWN_MS, kind: 'rate' };
  }
  if (status === 400) {
    return { cooldownMs: 0, kind: 'bad-input' };
  }
  return { cooldownMs: TRANSIENT_COOLDOWN_MS, kind: 'transient' };
}

function cooldownPatchForError(err, now, opts) {
  const { cooldownMs, kind } = classifyTrackerError(err, opts);
  const maxMs = (opts && Number(opts.authCooldownMs) > 0) ? Number(opts.authCooldownMs) : MAX_COOLDOWN_MS;
  const until = kind === 'bad-input' ? null : Math.min(now + cooldownMs, now + maxMs);
  return {
    status: kind === 'auth' ? 'unhealthy' : kind === 'bad-input' ? null : 'cooling',
    cooldownUntil: until,
    lastError: String((err && err.message) || 'Tracker provider error').slice(0, 200),
    cooldownKind: kind,
  };
}

// ── Rate limit (same shape as ai-pool.js checkRateLimit) ────────────
// In-memory per-IP buckets. `nowMs` is injectable so tests can move
// time; production callers pass Date.now().
// Per-key daily served-search cap (§7): each CONTRIBUTED key serves at
// most `cap` pool searches per UTC day. Admin/env rows (contributed !==
// true) are never capped. A row whose capDay is not today counts as 0
// uses (lazy day rollover — the doc is rewritten on the next success).
// cap < 0 or non-finite means "no cap"; cap === 0 skips every
// contributed key (used < 0 is never true).
function filterCappedKeys(rows, cap, today) {
  const list = Array.isArray(rows) ? rows : [];
  if (!Number.isFinite(cap) || cap < 0) return list;
  return list.filter((r) => {
    if (!r || r.contributed !== true) return true;
    const used = String(r.capDay || '') === String(today) ? Number(r.usesToday) || 0 : 0;
    return used < cap;
  });
}

// Own-key exclusion (§6 rule A): a contributor's own searches are never
// served by their own donated key — the pick skips vault docs where
// ownerUid === requesterUid && contributed === true. The contributor's
// own searches are served by their BYO key (or another pool key).
function excludeOwnContributedKeys(rows, requesterUid) {
  const list = Array.isArray(rows) ? rows : [];
  if (!requesterUid) return list;
  return list.filter((r) => !(r && r.contributed === true && String(r.ownerUid || '') === String(requesterUid)));
}

// Kill-switch (§9): when contributionEnabled is off, contributed rows
// are excluded from the pick entirely — admin/env keys serve alone.
function excludeContributedKeys(rows) {
  const list = Array.isArray(rows) ? rows : [];
  return list.filter((r) => !r || r.contributed !== true);
}

function makeRateLimiter(perMin, windowMs) {
  const buckets = new Map();
  const limit = perMin || RATE_LIMIT_PER_MIN;
  const window = windowMs || RATE_LIMIT_WINDOW_MS;
  function check(ip, nowMs) {
    const now = nowMs || Date.now();
    const bucket = buckets.get(ip) || [];
    const recent = bucket.filter((t) => now - t < window);
    if (recent.length >= limit) return false;
    recent.push(now);
    buckets.set(ip, recent);
    if (buckets.size > 1000) {
      for (const [k, v] of buckets) {
        const live = v.filter((t) => now - t < window);
        if (live.length === 0) buckets.delete(k);
        else buckets.set(k, live);
      }
    }
    return true;
  }
  check._buckets = buckets;
  return check;
}

// ── Legacy migration planning (pure) ──────────────────────────────────
// Legacy keys live plaintext in app_config/adobe_tracker { keys: [...] }
// plus the APIFY_TOKEN env fallback. Returns the vault docs to upsert
// (deduped by hash against what the vault already holds) and whether
// the legacy doc may be cleared. The caller clears the legacy array
// ONLY after every upsert succeeds, so a halfway failure retries
// cleanly on the next call.
function planLegacyMigration(legacyKeys, existingHashes, envToken) {
  const have = new Set((existingHashes || []).map((h) => String(h)));
  const toUpsert = [];
  const seen = new Set();
  const consider = (keyValue, label, source) => {
    const v = String(keyValue || '').trim();
    if (!v || seen.has(v)) return;
    seen.add(v);
    const hash = require('crypto').createHash('sha256').update(v, 'utf8').digest('hex');
    if (have.has(hash)) return;
    toUpsert.push({ keyValue: v, keyHash: hash, label: String(label || ''), source });
  };
  for (const k of Array.isArray(legacyKeys) ? legacyKeys : []) {
    if (k && k.key) consider(k.key, k.label, 'legacy');
  }
  if (envToken) consider(envToken, 'Server env', 'env');
  return { toUpsert, clearLegacy: true };
}

// UTC date id, e.g. '2026-11-24'. Same shape as ai-pool.js dailyStatsDocId.
function trackerStatsDocId(nowMs) {
  const d = nowMs ? new Date(nowMs) : new Date();
  return d.toISOString().slice(0, 10);
}

module.exports = {
  TRANSIENT_COOLDOWN_MS,
  QUOTA_COOLDOWN_MS,
  MAX_COOLDOWN_MS,
  MAX_AUTH_FAILURES,
  RATE_LIMIT_PER_MIN,
  RATE_LIMIT_WINDOW_MS,
  TRACKER_VAULT_COLLECTION,
  TRACKER_STATS_COLLECTION,
  vaultDocId,
  maskVaultKey,
  isVaultKeyHealthy,
  selectHealthyVaultKey,
  classifyTrackerError,
  cooldownPatchForError,
  filterCappedKeys,
  excludeOwnContributedKeys,
  excludeContributedKeys,
  makeRateLimiter,
  planLegacyMigration,
  trackerStatsDocId,
};
