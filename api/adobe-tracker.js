// GET /api/adobe-tracker?mode=search|contributor&q=&creatorId=&limit=&offset=&refresh=
// Adobe Tracker backend — keyword search + contributor portfolio lookup
// with per-asset download stats, served through pluggable providers:
//
//   mock   (default) — deterministic sample data, zero config. Lets the
//                        tool UI work end-to-end before any keys exist.
//   apify  — Apify adobe-stock-scraper actor
//            (igolaizola/adobe-stock-scraper or kawsar/adobe-stock-scraper).
//            Needs APIFY_TOKEN (+ optional APIFY_ACTOR) in Vercel env.
//            Headless browsers + residential proxies bypass Adobe's
//            JS/bot protection — this is the same third-party layer the
//            established tracker sites sit on.
//   adobe  — Official Adobe Stock API search (metadata only). Adobe
//            publishes NO Contributors API (no sales data, no top
//            sellers — stated in their own FAQ), so per-asset download
//            counts are unavailable here. Needs ADOBE_API_KEY.
//            Contributor mode is not supported by this provider.
//
// Responses are cached in Firestore `adobe_tracker_cache` (6h TTL,
// `refresh=true` bypasses the read but still rewrites the cache).
// Auth: Firebase ID token required — Authorization: Bearer <token>,
// ?idToken= or body.idToken. Same shape as the proven tracker sites:
// auth-walled backend + cache, thin client on top.
//
// Key vault (tracker parity with the AI pool vault in api/ai-pool.js):
// site pool keys live AES-256-GCM encrypted in `trackerPoolKeys` (one
// doc per key, id `apify_<sha256(key)>`, shape mirroring `apiPoolKeys`)
// with persistent health (verifiedAt / status / cooldownUntil /
// counters), LRU healthy-key pick, 6h park on auth failure and disable
// after the 3rd auth failure. Legacy plaintext keys in
// app_config/adobe_tracker are migrated lazily into the vault on first
// use (encrypted, then the plaintext copies are cleared); the env token
// is imported the same way. Admin key management runs through POST
// ?action=addKey|updateKey|deleteKey|testKey|testAll (admin-only) and
// ?action=poolStatus (admin-only read). Users save their own key via
// POST ?action=saveKey (verified live, stored encrypted as
// users/{uid}.trackerKeys.apifyEnc); POST ?action=removeKey clears it.
// Rate limit: 30/min/IP (same shape as api/ai-pool.js). Daily stats in
// `trackerDailyStats/{YYYY-MM-DD}`. Quota is counted only on a cache
// miss / actual provider run — a cached hit never burns quota.
//
// Contribution (V7): a user's own key joins the vault automatically on
// save (server-side upsert after the live verify — no opt-in checkbox,
// like the AI pool's auto-contribute). Contributed keys are first-class
// pool members (same LRU/health rules) with a per-key daily served-
// search cap (default 10) and a one-time +50 credit bonus on first
// join; withdrawal via POST ?action=uncontribute, auto-withdraw on
// removeKey. Key serving is plan-based: free users use their own key
// only, Pro users try their own key first and fall back to the vault
// when it cannot serve. All contribution/policy/vault-rule settings
// live in settings.adTracker and are admin-editable with no redeploy.

const crypto = require('crypto');
const { getDb, verifyIdToken } = require('./_lib/firebaseAdmin');
const { resolveAdminRole } = require('./_lib/adminRoles');
const { decryptPoolKey, encryptPoolKey, hashPoolKey, PoolDisabledError } = require('./_lib/poolCrypto');
const {
  MAX_AUTH_FAILURES,
  TRACKER_VAULT_COLLECTION,
  TRACKER_STATS_COLLECTION,
  vaultDocId,
  maskVaultKey,
  selectHealthyVaultKey,
  isVaultKeyHealthy,
  classifyTrackerError,
  cooldownPatchForError,
  filterCappedKeys,
  excludeOwnContributedKeys,
  excludeContributedKeys,
  makeRateLimiter,
  planLegacyMigration,
  trackerStatsDocId,
} = require('./_lib/trackerVault');

// Tracker upgrade (S2): real per-asset prompt generation reuses the AI
// pool's own primitives — no new provider, no new keys. Only the pool
// (vault) keys are used: the caller's own API keys stay client-side.
// ai-pool.js requires only ./_lib/firebaseAdmin + ./_lib/poolCrypto, so
// it loads under the same test stubs as this module.
const {
  callProvider: callAiPoolProvider,
  selectHealthyPoolKey: selectHealthyAiPoolKey,
  cooldownPatchForError: aiPoolCooldownPatch,
  POOL_COLLECTION: AI_POOL_COLLECTION,
} = require('./ai-pool');

// FieldValue is required lazily (same pattern as api/ai-pool.js) so the
// module loads in tests without the real firebase-admin package.
function getFieldValue() {
  // eslint-disable-next-line global-require
  return require('firebase-admin').firestore.FieldValue;
}

// In-memory per-IP rate limit (same shape as api/ai-pool.js): 30/min.
const checkRateLimit = makeRateLimiter(30, 60 * 1000);
// Max vault keys tried per search — the DEFAULT when the admin has not
// tuned it (settings.adTracker.vaultMaxKeysPerSearch wins, V7 §16/§17).
// With health parking a dead key is retried at most once per request
// after it dies; the cap bounds the Apify cost of a single request.
const MAX_VAULT_KEYS_PER_REQUEST = 3;

const CACHE_COLLECTION = 'adobe_tracker_cache';
const CACHE_TTL_SEC = Number(process.env.ADOBE_TRACKER_CACHE_TTL || 6 * 3600);
const PROVIDER = String(process.env.ADOBE_TRACKER_PROVIDER || 'mock').toLowerCase();
const APIFY_TOKEN = process.env.APIFY_TOKEN || '';
const APIFY_ACTOR = process.env.APIFY_ACTOR || 'igolaizola~adobe-stock-scraper';
const ADOBE_API_KEY = process.env.ADOBE_API_KEY || '';
// Super Admin email is hardcoded in ./_lib/adminRoles.js; regular
// Admins are admins/{email} docs (old ADMIN_EMAIL env override retired).
const USAGE_COLLECTION = 'tracker_usage';
const SITE_KEYS_DOC = { collection: 'app_config', id: 'adobe_tracker' };

// Server-side mirror of the admin quota defaults (settings/app.adTracker
// wins when present). dailySearches -1 = unlimited.
const DEFAULT_LIMITS = {
  freeEnabled: true,
  freeDailySearches: 5,
  freeResultsPerSearch: 20,
  proDailySearches: -1,
  proResultsPerSearch: 50,
  byoEnabled: true,
  apiPanelEnabled: true,
  byoFree: false,
  byoPro: true,
  contributorFree: true,
  contributorPro: true,
  // V7 contribution (plan §9/§15/§16/§17) — all admin-editable from
  // Admin → Adobe Tracker settings; no redeploy to change them.
  contributionEnabled: true, // kill-switch: off = contribute 503s, contributed rows never picked
  contributionBonusCredits: 50, // one-time bonus per user on first join
  contributionDailyCap: 10, // pool searches served per contributed key per UTC day
  freeKeyMode: 'own', // free users: 'own' = own key only, never the vault; 'vault' = pool allowed
  proVaultFallback: true, // Pro: fall back to the vault when the own key cannot serve
  vaultParkHours: 6, // park a key this long on auth failure
  vaultDisableAfterAuthFailures: 3, // disable after this many auth failures
  vaultMaxKeysPerSearch: 3, // most vault keys tried per search
  // apiSource ('auto' | 'admin' | 'user') is RETIRED from the serving
  // decision (V7 §15: key-source selection is plan-based now). Kept here
  // only so old settings docs still parse; the search path ignores it.
  apiSource: 'auto',
};

function sendJson(res, code, obj) {
  res.setHeader('Content-Type', 'application/json');
  res.status(code).end(JSON.stringify(obj));
}

function cacheKey(mode, query, limit, offset, sort, type, ai) {
  return crypto
    .createHash('sha1')
    .update(`${mode}|${query}|${limit}|${offset}|${sort}|${type}|${ai}|${PROVIDER}`)
    .digest('hex');
}

async function readCache(key) {
  try {
    const snap = await getDb().collection(CACHE_COLLECTION).doc(key).get();
    if (!snap.exists) return null;
    const data = snap.data() || {};
    const age = Date.now() - (data.updatedAt || 0);
    if (age > CACHE_TTL_SEC * 1000) return null;
    return { ...data.payload, cached: true, updatedAt: data.updatedAt };
  } catch {
    return null; // cache is best-effort (e.g. admin SDK not configured)
  }
}

async function writeCache(key, payload) {
  try {
    await getDb().collection(CACHE_COLLECTION).doc(key).set({
      payload,
      updatedAt: Date.now(),
    });
  } catch {
    /* best-effort */
  }
}

// ── Normalization ─────────────────────────────────────────────
// One UI-facing asset shape no matter the provider. Handles both
// Apify actor schemas (igolaizola snake_case nb_downloads, kawsar
// camelCase downloadCount) — keywords may be strings or [{name}].
function asArray(v) {
  return Array.isArray(v) ? v : [];
}
function strList(v) {
  return asArray(v)
    .map((k) => (typeof k === 'string' ? k : k && k.name))
    .filter(Boolean)
    .slice(0, 40);
}
function catName(c) {
  if (!c) return '';
  if (typeof c === 'string') return c;
  return c.name || '';
}
function num(v) {
  const n = Number(v);
  return Number.isFinite(n) && n >= 0 ? Math.round(n) : null;
}

function normalizeAsset(raw) {
  const id = raw.id ?? raw.assetId ?? raw.stock_id ?? raw.stockId;
  if (id == null) return null;
  const title = raw.title ?? raw.assetTitle ?? 'Untitled';
  const creator = raw.creator_name ?? raw.creatorName ?? raw.creator ?? '';
  const creatorId = raw.creator_id ?? raw.creatorId ?? null;
  const thumbnail =
    raw.thumbnail_url ?? raw.thumbnail_500_url ?? raw.thumbUrl ?? raw.thumbnailUrl ?? '';
  const downloads = num(raw.nb_downloads ?? raw.downloadCount ?? raw.downloads);
  const views = num(raw.nb_views ?? raw.viewCount ?? raw.views);
  const category = catName(raw.category ?? raw.categoryInfo);
  const width = num(raw.width ?? raw.pixelWidth);
  const height = num(raw.height ?? raw.pixelHeight);
  const creationDate = raw.creation_date ?? raw.creationDate ?? raw.createdAt ?? '';
  const isAI = raw.is_gentech ?? raw.isGenerativeAi ?? raw.isAI ?? false;
  const keywords = strList(raw.keywords ?? raw.keywordList);
  const detailsUrl =
    raw.details_url ?? raw.detailsUrl ?? `https://stock.adobe.com/search?k=${encodeURIComponent(String(id))}`;
  return {
    id: String(id),
    title: String(title),
    creator: String(creator || ''),
    creatorId: creatorId != null ? String(creatorId) : '',
    thumbnail: String(thumbnail || ''),
    downloads,
    views,
    category: String(category || ''),
    width,
    height,
    creationDate: String(creationDate || ''),
    isAI: !!isAI,
    keywords,
    detailsUrl: String(detailsUrl),
  };
}

// ── Providers ─────────────────────────────────────────────────
function hashStr(s) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}
function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const MOCK_CREATORS = [
  ['PixelBloom', '204004289'],
  ['VectorVault', '200407313'],
  ['LensCraft', '205216144'],
  ['StockForge', '205271089'],
  ['ArtNova', '206118730'],
];
const MOCK_CATS = ['Nature', 'Business', 'People', 'Technology', 'Food', 'Travel'];
const MOCK_KW = ['sunset', 'business', 'nature', 'portrait', 'city', 'food', 'travel', 'abstract', 'fitness', 'family'];

function mockSearch(mode, query, limit, offset, opts = {}) {
  const { sort = 'downloads', type = 'all', ai = 'all' } = opts;
  const seed = hashStr(`${mode}:${query}`);
  const words = String(query || 'stock').split(/\s+/).filter(Boolean).slice(0, 3);
  const base = words.length ? words.map((w) => w[0].toUpperCase() + w.slice(1)).join(' ') : 'Stock';
  const TYPES = ['photo', 'photo', 'photo', 'vector', 'illustration', 'video'];
  const total = 240;
  // Full-set generation is cheap — powers exact contributor stats.
  const all = [];
  for (let i = 0; i < total; i++) {
    const r = mulberry32(seed + i * 7919);
    const [creator, creatorId] = MOCK_CREATORS[Math.floor(r() * MOCK_CREATORS.length)];
    const downloads = Math.floor(40 + Math.pow(r(), 2.2) * 5200);
    const mediaType = TYPES[Math.floor(r() * TYPES.length)];
    all.push({
      id: String(300000000 + (seed % 50000000) + i),
      title: `${base} ${['photo', 'landscape', 'concept', 'background', 'illustration'][Math.floor(r() * 5)]} #${i + 1}`,
      creator,
      creatorId,
      thumbnail: `https://picsum.photos/seed/adb-${seed}-${i}/400/300`,
      downloads,
      views: downloads * (6 + Math.floor(r() * 14)),
      category: MOCK_CATS[Math.floor(r() * MOCK_CATS.length)],
      mediaType,
      width: 6000,
      height: 4000,
      creationDate: `202${2 + Math.floor(r() * 4)}-0${1 + Math.floor(r() * 9)}-1${Math.floor(r() * 9)}`,
      isAI: r() < 0.15,
      keywords: [...words.map((w) => w.toLowerCase()), ...MOCK_KW.filter(() => r() < 0.3)].slice(0, 12),
      detailsUrl: 'https://stock.adobe.com/',
    });
  }
  let pool = type === 'all' ? all : all.filter((a) => a.mediaType === type);
  if (ai === 'exclude') pool = pool.filter((a) => !a.isAI);
  else if (ai === 'only') pool = pool.filter((a) => a.isAI);
  if (sort === 'newest') pool = [...pool].sort((a, b) => String(b.creationDate).localeCompare(String(a.creationDate)));
  else if (sort === 'relevance') pool = [...pool].sort((a, b) => Number(a.id) - Number(b.id));
  else pool = [...pool].sort((a, b) => (b.downloads || 0) - (a.downloads || 0));
  const assets = pool.slice(offset, offset + limit);
  const sum = pool.reduce((s, a) => s + (a.downloads || 0), 0);
  const aiTotal = pool.filter((a) => a.isAI).length;
  const stats = {
    totalAssets: pool.length,
    totalDownloads: sum,
    avgDownloads: pool.length ? Math.round(sum / pool.length) : 0,
    aiCount: aiTotal,
    nonAiCount: pool.length - aiTotal,
    exact: mode === 'contributor',
  };
  return { assets, total: pool.length, approximate: mode === 'search', stats, hasMore: offset + limit < pool.length, totalExact: true };
}

async function getTrackerCfg() {
  try {
    const snap = await getDb().collection('settings').doc('app').get();
    const s = snap.exists ? (snap.data() || {}).adTracker || {} : {};
    return { ...DEFAULT_LIMITS, ...s };
  } catch {
    return { ...DEFAULT_LIMITS };
  }
}

// Honest cap coercion (cap-field fix): a stored 0 is real — it disables
// contributed-key serving — so only a missing/null/non-numeric cap falls
// back to 10. `Number(x) || 10` used to rewrite a stored 0 to 10, hiding
// a bad write in the pool card's usesToday/cap denominator.
function coerceContributionCap(value, fallback = 10) {
  if (value === null || value === undefined || value === '') return fallback;
  const n = Number(value);
  return Number.isFinite(n) ? n : fallback;
}

// Vault internal rules as admin settings (V7 §16/§17): park hours,
// disable-after-N-auth-failures and max keys tried per search. Defaults
// are the vault-round values (6h / 3rd / 3). Sanitized here so a bad
// admin value can never disable the health system entirely.
function vaultRulesFor(cfg) {
  const c = cfg || {};
  return {
    authCooldownMs: Math.max(1, Number(c.vaultParkHours) || 6) * 60 * 60 * 1000,
    disableAfterAuthFailures: Math.max(1, Number(c.vaultDisableAfterAuthFailures) || 3),
    maxKeysPerSearch: Math.max(1, Number(c.vaultMaxKeysPerSearch) || 3),
  };
}

// ── Tracker vault (trackerPoolKeys) ───────────────────────────────────
// One doc per Apify key, id `apify_<sha256(key)>`, AES-256-GCM encrypted
// (POOL_KEY_SECRET, same as the AI pool vault). Doc shape mirrors
// apiPoolKeys: providerId / keyHash / keyEnc / label / ownerUid /
// addedAt / verifiedAt / status / cooldownUntil / uses / successes /
// failures / authFailures / lastUsedAt / lastError.
//
// Legacy plaintext keys in app_config/adobe_tracker (plus the APIFY_TOKEN
// env fallback) are migrated lazily on first use: each missing key is
// encrypted into the vault, then the legacy array is cleared and the doc
// is stamped migratedAt. The migration is idempotent (dedup by hash) —
// a halfway failure retries cleanly on the next call because the legacy
// array is cleared only after every upsert succeeds. If POOL_KEY_SECRET
// is absent the vault cannot run, so the legacy plaintext pool is
// served as before (the live site has the secret set — the AI pool
// depends on it — so this is a no-secret-environment fallback only).
async function migrateLegacyKeys(db) {
  const out = { migrated: 0, legacyRemaining: 0 };
  try {
    const snap = await db.collection(SITE_KEYS_DOC.collection).doc(SITE_KEYS_DOC.id).get();
    const data = snap.exists ? (snap.data() || {}) : {};
    const legacyKeys = Array.isArray(data.keys) ? data.keys : [];
    // Only keys that were actually serving (active !== false) migrate;
    // disabled legacy keys are dropped with the old pool.
    const migratable = legacyKeys.filter((k) => k && k.key && k.active !== false);
    out.legacyRemaining = migratable.length;
    if (!out.legacyRemaining && !APIFY_TOKEN) return out;
    if (data.migratedAt && !out.legacyRemaining) return out;
    let existingHashes = [];
    try {
      const vsnap = await db.collection(TRACKER_VAULT_COLLECTION).where('providerId', '==', 'apify').get();
      existingHashes = vsnap.docs.map((d) => (d.data() || {}).keyHash).filter(Boolean);
    } catch {
      existingHashes = [];
    }
    const plan = planLegacyMigration(migratable, existingHashes, APIFY_TOKEN);
    for (const item of plan.toUpsert) {
      const docId = vaultDocId(item.keyHash);
      const ref = db.collection(TRACKER_VAULT_COLLECTION).doc(docId);
      const existing = await ref.get();
      if (!existing.exists) {
        await ref.set({
          providerId: 'apify',
          keyHash: item.keyHash,
          keyEnc: encryptPoolKey(item.keyValue),
          label: item.label || (item.source === 'env' ? 'Server env' : ''),
          ownerUid: item.source === 'env' ? 'env' : 'admin',
          addedAt: Date.now(),
          verifiedAt: null,
          status: 'active',
          cooldownUntil: null,
          uses: 0,
          successes: 0,
          failures: 0,
          authFailures: 0,
          lastUsedAt: null,
          lastError: null,
        });
      }
      out.migrated += 1;
    }
    await db.collection(SITE_KEYS_DOC.collection).doc(SITE_KEYS_DOC.id).set(
      { keys: [], migratedAt: Date.now() },
      { merge: true }
    );
    out.legacyRemaining = 0;
  } catch {
    // Migration is best-effort: a failure leaves the legacy pool in
    // place and the next call retries. Never break serving.
  }
  return out;
}

// Load the vault rows for serving. Each row carries its Firestore ref so
// the run loop can record health/counters. Rows are sorted LRU by the
// caller (selectHealthyVaultKey). When the vault cannot run (no secret),
// the legacy plaintext pool is returned instead (rows without refs —
// health is not tracked for them).
async function loadVaultKeys(db) {
  let vaultAvailable = true;
  try {
    if (!process.env.POOL_KEY_SECRET) throw new PoolDisabledError();
  } catch {
    vaultAvailable = false;
  }
  if (!vaultAvailable) {
    const rows = [];
    try {
      const snap = await getDb().collection(SITE_KEYS_DOC.collection).doc(SITE_KEYS_DOC.id).get();
      if (snap.exists) {
        for (const k of ((snap.data() || {}).keys || [])) {
          if (k && k.key && k.active !== false) {
            rows.push({ id: String(k.id || ''), label: String(k.label || ''), key: String(k.key), status: 'active', ref: null, legacy: true });
          }
        }
      }
    } catch {
      /* fall through to env */
    }
    if (APIFY_TOKEN && !rows.some((r) => r.key === APIFY_TOKEN)) {
      rows.unshift({ id: 'env', label: 'Server env', key: APIFY_TOKEN, status: 'active', ref: null, legacy: true });
    }
    return { rows, migrated: 0, legacyRemaining: rows.length, vaultAvailable: false, vaultReadError: false };
  }

  const migration = await migrateLegacyKeys(db);
  const rows = [];
  // Live-check fix: a vault READ failure used to be swallowed silently
  // (rows came back empty), so a Firestore/decrypt outage looked exactly
  // like "no pool keys configured" — the admin card showed an empty vault
  // and searches answered "not configured". Callers now get
  // vaultReadError so they can tell "unreadable" from "empty".
  let vaultReadError = false;
  try {
    const snap = await db.collection(TRACKER_VAULT_COLLECTION).where('providerId', '==', 'apify').get();
    for (const d of snap.docs) {
      const data = d.data() || {};
      let keyValue = '';
      try {
        keyValue = decryptPoolKey(String(data.keyEnc || ''));
      } catch {
        // Corrupt/undecryptable entry: park it so it is never retried.
        try {
          await d.ref.update({ status: 'unhealthy', cooldownUntil: Date.now() + 60 * 60 * 1000, lastError: 'Stored key could not be decrypted.' });
        } catch {
          /* best-effort */
        }
        continue;
      }
      if (!keyValue) continue;
      rows.push({
        id: d.id,
        label: String(data.label || ''),
        key: keyValue,
        status: String(data.status || 'active'),
        cooldownUntil: Number(data.cooldownUntil) || 0,
        uses: Number(data.uses) || 0,
        successes: Number(data.successes) || 0,
        failures: Number(data.failures) || 0,
        authFailures: Number(data.authFailures) || 0,
        lastUsedAt: Number(data.lastUsedAt) || 0,
        lastError: data.lastError || null,
        verifiedAt: Number(data.verifiedAt) || 0,
        // V7 contribution fields (admin/env rows: contributed false).
        contributed: data.contributed === true,
        ownerUid: String(data.ownerUid || ''),
        usesToday: Number(data.usesToday) || 0,
        capDay: String(data.capDay || ''),
        ref: d.ref,
      });
    }
  } catch {
    /* vault read failure: serve nothing rather than a stale pool */
    vaultReadError = true;
  }
  return { rows, migrated: migration.migrated, legacyRemaining: migration.legacyRemaining, vaultAvailable: true, vaultReadError };
}

// Masked vault rows for the admin pool card — never a key value.
// V7: contributed rows carry their badge fields (contributed, owner
// email resolved server-side in poolStatus, usesToday/cap).
function maskVaultRow(row) {
  return {
    id: row.id,
    label: row.label || '',
    masked: maskVaultKey(row.key),
    status: row.status || 'active',
    verifiedAt: row.verifiedAt || 0,
    uses: row.uses || 0,
    successes: row.successes || 0,
    failures: row.failures || 0,
    authFailures: row.authFailures || 0,
    lastUsedAt: row.lastUsedAt || 0,
    lastError: row.lastError || null,
    cooldownUntil: row.cooldownUntil || 0,
    contributed: row.contributed === true,
    ownerUid: row.ownerUid || '',
    ownerEmail: row.ownerEmail || '',
    usesToday: row.usesToday || 0,
    capDay: row.capDay || '',
  };
}

// ── BYO key (users/{uid}.trackerKeys) ──────────────────────────────────
// New saves are AES-encrypted (trackerKeys.apifyEnc, server-side only).
// Legacy plaintext (trackerKeys.apify) is still honoured: on first use
// it is encrypted into apifyEnc and the plaintext field cleared, so old
// keys keep working and stop being plaintext.
async function loadUserKey(db, uid, userData) {
  const tk = (userData && userData.trackerKeys) || {};
  const enc = String(tk.apifyEnc || '').trim();
  if (enc) {
    try {
      const v = decryptPoolKey(enc);
      if (v) return { key: v, migrated: false };
    } catch {
      // Undecryptable (e.g. secret rotated): fall through to plaintext.
    }
  }
  const plain = String(tk.apify || '').trim();
  if (!plain) return { key: '', migrated: false };
  // Lazy migration of a legacy plaintext BYO key.
  try {
    if (process.env.POOL_KEY_SECRET) {
      const FieldValue = getFieldValue();
      await db.collection('users').doc(uid).update({
        'trackerKeys.apifyEnc': encryptPoolKey(plain),
        'trackerKeys.apify': FieldValue.delete(),
        'trackerKeys.addedAt': Date.now(),
      });
      return { key: plain, migrated: true };
    }
  } catch {
    /* migration failure: keep serving the plaintext key */
  }
  return { key: plain, migrated: false };
}

function todayKey() {
  return new Date().toISOString().slice(0, 10);
}

async function getUsage(uid, day) {
  try {
    const snap = await getDb().collection('users').doc(uid).collection(USAGE_COLLECTION).doc(day).get();
    return snap.exists ? Number(snap.data().searches) || 0 : 0;
  } catch {
    return 0;
  }
}

async function incUsage(uid, day) {
  try {
    const FieldValue = getFieldValue();
    const ref = getDb().collection('users').doc(uid).collection(USAGE_COLLECTION).doc(day);
    await ref.set({ searches: FieldValue.increment(1), updatedAt: Date.now() }, { merge: true });
    // S7: running total on the user doc — the admin list reads this one
    // number per user instead of scanning the whole tracker_usage
    // subcollection on every Load click.
    try {
      await getDb().collection('users').doc(uid).update({
        trackerTotalSearches: FieldValue.increment(1),
      });
    } catch {
      try {
        await getDb().collection('users').doc(uid).set({ trackerTotalSearches: 1 }, { merge: true });
      } catch {
        /* best-effort */
      }
    }
  } catch {
    /* best-effort: quota counting must never break a search */
  }
}

// Daily tracker stats (V4): one doc per UTC day in trackerDailyStats —
// requests / success / fail / noKey for every provider run (cache hits
// excluded, they cost nothing). One aggregated write per search request,
// best-effort, mirroring api/ai-pool.js recordDailyStats.
async function recordTrackerDailyStats(db, stat, nowMs) {
  try {
    const FieldValue = getFieldValue();
    const dateId = trackerStatsDocId(nowMs);
    const inc = (n) => FieldValue.increment(n || 0);
    const s = stat || {};
    await db.collection(TRACKER_STATS_COLLECTION).doc(dateId).set({
      date: dateId,
      totalRequests: inc(s.requests),
      totalSuccess: inc(s.success),
      totalFail: inc(s.fail),
      totalNoKey: inc(s.noKey),
      updatedAt: nowMs || Date.now(),
    }, { merge: true });
  } catch {
    /* stats are best-effort only */
  }
}

async function apifyRun(input, token) {
  const activeToken = token || APIFY_TOKEN;
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 50000);
  let res;
  try {
    res = await fetch(
      `https://api.apify.com/v2/acts/${encodeURIComponent(APIFY_ACTOR)}/run-sync-get-dataset-items?token=${encodeURIComponent(activeToken)}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(input),
        signal: ctrl.signal,
      }
    );
  } catch (e) {
    clearTimeout(timer);
    const err = new Error(e.name === 'AbortError' ? 'Tracker provider timed out (try a smaller limit).' : `Tracker provider request failed: ${e.message}`);
    err.status = 504;
    throw err;
  }
  clearTimeout(timer);
  if (!res.ok) {
    // Surface the provider's real validation message instead of generic text.
    // Never leak key material — only the human-readable reason.
    let detail = '';
    try {
      const body = await res.text();
      try {
        const j = JSON.parse(body);
        detail = (j && j.error && (j.error.message || j.error.type)) || j.message || '';
      } catch {
        detail = body.slice(0, 200);
      }
    } catch {
      /* ignore */
    }
    if (res.status === 401 || res.status === 403) {
      const err = new Error('Tracker API rejected the key (HTTP 401/403). Check the key or add your own.');
      err.status = 502;
      throw err;
    }
    const err = new Error(
      `Tracker provider rejected the request (HTTP ${res.status})${detail ? `: ${detail}` : '. Check the key and input values.'}`
    );
    err.status = 400;
    throw err;
  }
  return res.json().catch(() => []);
}

// Vault-aware pool runner (V3 + V7): picks the least-recently-used
// healthy key, parks a failed key (auth park, 5 min on rate/transient),
// disables a key after its Nth auth failure, and records per-key
// counters on the vault doc. At most maxKeysPerSearch keys are tried
// per search to bound the Apify cost of one request. A 400 means bad
// input — retrying other keys cannot help, so it throws immediately
// without marking any key. BYO rows (ref null) are served but not
// health-tracked. ctx = { now, stat, requesterUid,
// contributionEnabled, contributionDailyCap, today, maxKeysPerSearch,
// authCooldownMs, disableAfterAuthFailures } where stat is mutated with
// noKey when no healthy key exists and servedBy is set to the id of
// the row that served the request.
// V7 contribution filters run before the LRU pick: kill-switch off
// excludes contributed rows, a contributor's own donated key never
// serves them (rule A), and a contributed key at its daily cap is
// skipped (not parked). A `preferred` row (the Pro user's own key) is
// tried first, then the LRU vault pick — that is the Pro own-key-first
// + vault-fallback policy (§15).
async function apifyRunPool(input, keyRows, ctx) {
  const now = (ctx && ctx.now) || Date.now();
  const stat = (ctx && ctx.stat) || {};
  const maxKeys = (ctx && Number(ctx.maxKeysPerSearch) > 0) ? Number(ctx.maxKeysPerSearch) : MAX_VAULT_KEYS_PER_REQUEST;
  const authCooldownMs = (ctx && Number(ctx.authCooldownMs) > 0) ? Number(ctx.authCooldownMs) : undefined;
  const disableAfter = (ctx && Number(ctx.disableAfterAuthFailures) > 0) ? Number(ctx.disableAfterAuthFailures) : MAX_AUTH_FAILURES;
  const today = (ctx && ctx.today) || trackerStatsDocId(now);
  let candidates = (Array.isArray(keyRows) ? keyRows : [])
    .filter((r) => r && String(r.key || '').trim())
    .slice();
  if (ctx) {
    if (ctx.contributionEnabled === false) candidates = excludeContributedKeys(candidates);
    if (ctx.requesterUid) candidates = excludeOwnContributedKeys(candidates, ctx.requesterUid);
    candidates = filterCappedKeys(candidates, Number(ctx.contributionDailyCap), today);
  }
  let lastErr = null;
  for (let attempt = 0; attempt < maxKeys && candidates.length > 0; attempt += 1) {
    const preferred = candidates.find((r) => r.preferred && isVaultKeyHealthy(r, now));
    const row = preferred || selectHealthyVaultKey(candidates, now);
    if (!row) break;
    candidates.splice(candidates.indexOf(row), 1);
    try {
      const items = await apifyRun(input, row.key);
      if (ctx) ctx.servedBy = row.id;
      if (row.ref) {
        try {
          const updates = {
            status: 'active',
            cooldownUntil: null,
            lastUsedAt: now,
            uses: getFieldValue().increment(1),
            successes: getFieldValue().increment(1),
            lastError: null,
          };
          // V7 §7: per-key daily cap accounting for contributed keys.
          // Lazy day rollover — a new UTC day resets usesToday to 1
          // with the new capDay (best-effort, like all counter writes).
          if (row.contributed === true) {
            if (String(row.capDay || '') === today) updates.usesToday = getFieldValue().increment(1);
            else {
              updates.usesToday = 1;
              updates.capDay = today;
            }
          }
          await row.ref.update(updates);
        } catch {
          /* best-effort: health writes never break a search */
        }
      }
      return items;
    } catch (e) {
      lastErr = e;
      const { kind } = classifyTrackerError(e, { authCooldownMs });
      if (kind === 'bad-input') throw e;
      if (row.ref) {
        try {
          const patch = cooldownPatchForError(e, now, { authCooldownMs });
          const updates = {
            status: patch.status,
            cooldownUntil: patch.cooldownUntil,
            lastError: patch.lastError,
            lastUsedAt: now,
            failures: getFieldValue().increment(1),
          };
          if (kind === 'auth') {
            const authFailures = (Number(row.authFailures) || 0) + 1;
            updates.authFailures = authFailures;
            if (authFailures >= disableAfter) {
              updates.status = 'disabled';
              updates.cooldownUntil = null;
            }
          }
          await row.ref.update(updates);
        } catch {
          /* best-effort */
        }
      }
    }
  }
  if (!lastErr) {
    stat.noKey = (stat.noKey || 0) + 1;
    const err = new Error('No working tracker API key. Add a key in the Admin Panel or your own key below.');
    err.status = 503;
    throw err;
  }
  throw lastErr;
}

// Probe one vault key and persist the outcome (admin Test / Test-all).
// Success rehabilitates the key (verifiedAt + active). An auth failure
// parks it (auth park, disable after the Nth); a rate/timeout failure
// only records lastError — a probe is a check, not a serving failure.
// vaultRules ({ authCooldownMs, disableAfterAuthFailures }) is optional
// — the module defaults apply when it is omitted (V7 §16/§17).
async function testVaultKey(ref, keyValue, data, now, vaultRules) {
  const probe = await fetchApifyJson(keyValue, '/users/me');
  if (!probe.error) {
    try {
      await ref.update({ verifiedAt: now, lastError: null, status: 'active', cooldownUntil: null });
    } catch {
      /* best-effort */
    }
    const me = (probe && probe.data) || {};
    return { ok: true, username: me.username || '', planId: (me.plan && me.plan.id) || '' };
  }
  const err = new Error('Apify rejected the key.');
  err.status = probe.error === 'timeout' ? 504 : Number(probe.error) || 502;
  const authCooldownMs = (vaultRules && Number(vaultRules.authCooldownMs) > 0) ? Number(vaultRules.authCooldownMs) : undefined;
  const disableAfter = (vaultRules && Number(vaultRules.disableAfterAuthFailures) > 0) ? Number(vaultRules.disableAfterAuthFailures) : MAX_AUTH_FAILURES;
  const { kind } = classifyTrackerError(err, { authCooldownMs });
  const updates = { lastError: 'Apify rejected this key.' };
  if (kind === 'auth') {
    const authFailures = (Number(data.authFailures) || 0) + 1;
    updates.authFailures = authFailures;
    if (authFailures >= disableAfter) {
      updates.status = 'disabled';
      updates.cooldownUntil = null;
    } else {
      const patch = cooldownPatchForError(err, now, { authCooldownMs });
      updates.status = patch.status;
      updates.cooldownUntil = patch.cooldownUntil;
    }
  }
  try {
    await ref.update(updates);
  } catch {
    /* best-effort */
  }
  return { ok: false, error: probe.error === 'timeout' ? 'timeout' : 'invalid' };
}

// ── Contribution (V7) ───────────────────────────────────────────────
// A user's own Apify key joins the shared vault automatically, exactly
// like the AI pool's auto-contribute on save (aiApi.js): the backend
// upserts it into trackerPoolKeys after the key was verified live —
// there is no opt-in checkbox anywhere (§14). The vault doc is deduped
// by apify_<sha256(key)>; an existing doc keeps its owner (the FIRST
// contributor) and its health/counters — only verifiedAt is refreshed.
// The contributor earns a one-time bonus (§5), granted once per user in
// a transaction mirroring the quest bonus (completeHandler).

// Upsert one contributed key into the vault. Returns { added, docId }.
// Throws PoolDisabledError when POOL_KEY_SECRET is absent (same as the
// AI pool's upsertPoolKey).
async function upsertContributedKey(db, { keyValue, ownerUid, verifiedAt, now }) {
  const keyHash = hashPoolKey(keyValue);
  const keyEnc = encryptPoolKey(keyValue);
  const docId = vaultDocId(keyHash);
  const ref = db.collection(TRACKER_VAULT_COLLECTION).doc(docId);
  const snap = await ref.get();
  if (snap.exists) {
    // Dedup: the key is already pooled (admin row, or another user got
    // there first). Owner, health and counters stay untouched — only the
    // verified time is refreshed (the key was just probed live).
    await ref.update({ verifiedAt: now });
    return { added: false, docId };
  }
  await ref.set({
    providerId: 'apify',
    keyHash,
    keyEnc,
    label: '',
    contributed: true,
    ownerUid,
    addedAt: now,
    verifiedAt: Number(verifiedAt) > 0 ? Number(verifiedAt) : now,
    status: 'active',
    cooldownUntil: null,
    uses: 0,
    successes: 0,
    failures: 0,
    authFailures: 0,
    lastUsedAt: null,
    lastError: null,
    usesToday: 0,
    capDay: trackerStatsDocId(now),
  });
  return { added: true, docId };
}

// Grant the one-time contribution bonus (§5), exactly once per user.
// Transaction shape mirrors completeHandler: a racing double-submit can
// only win once. amount <= 0 grants nothing (no flag written — if the
// admin raises the bonus later, the user can still earn it then).
async function grantContributionBonus(db, uid, amount) {
  const bonus = Math.max(0, Number(amount) || 0);
  if (bonus <= 0) return { granted: false, amount: 0 };
  const FieldValue = getFieldValue();
  const userRef = db.collection('users').doc(uid);
  try {
    const result = await db.runTransaction(async (tx) => {
      const snap = await tx.get(userRef);
      const data = snap.exists ? snap.data() || {} : {};
      if (data.trackerContributionBonusGranted === true) return { granted: false, amount: 0 };
      tx.set(userRef, {
        trackerContributionBonusGranted: true,
        trackerContributionBonusCredits: bonus,
        credits: FieldValue.increment(bonus),
        creditsLifetime: FieldValue.increment(bonus),
      }, { merge: true });
      return { granted: true, amount: bonus };
    });
    return result;
  } catch {
    return { granted: false, amount: 0 };
  }
}

// ── Per-asset AI prompt generation (tracker upgrade S2) ───────────────
// A real image-generation prompt for one Adobe Stock asset, built by the
// site's own AI pool. 1 credit per successful generation, refunded on
// any failure (charge first, refund after — the server owns both sides
// of the transaction, so a failed generation can never strand a charge).
//
// Why server-side charging: the page's gate.charge() deducts the tool's
// configured cost, and DEFAULT_TOOLS.adobeTracker.cost is 0 — the gate
// literally cannot charge 1 credit for this tool. The server deducts
// exactly PROMPT_CREDIT_COST here instead (admins are never charged,
// same as the client gate). No userService.js / useToolGate.js change
// was needed, and no new refund helper was added anywhere else.
//
// Template (exact text sent to the pool — title + keywords + category
// in, one image-generation prompt out):
function buildTrackerPrompt({ title, keywords, category }) {
  const kw = (Array.isArray(keywords) ? keywords : []).filter(Boolean).join(', ');
  const cat = String(category || '').trim();
  return (
    'Write one detailed image-generation prompt for a stock asset based on this Adobe Stock listing. ' +
    `Title: "${String(title || '').trim()}".` +
    (cat ? ` Category: ${cat}.` : '') +
    (kw ? ` Keywords: ${kw}.` : '') +
    ' Return ONLY the prompt text — one or two sentences, no quotes, no preamble, no bullet points, no explanation.'
  );
}

const PROMPT_CREDIT_COST = 1;
// Default AI provider chain (API-order decision 2026-11-23): Gemini,
// Groq, Mistral, OpenRouter, Cloudflare — the same order the client
// attempt plan uses. Only providers the admin has enabled
// (settings.aiProviders) are tried; the chain is vault (pool) keys
// only, never the caller's own keys.
const PROMPT_PROVIDER_CHAIN = ['gemini', 'groq', 'mistral', 'openrouter', 'cloudflare'];
// Most vault keys tried per provider — same bound as the AI pool
// (MAX_POOL_KEYS_PER_REQUEST in api/ai-pool.js).
const PROMPT_MAX_KEYS_PER_PROVIDER = 2;

// Deduct 1 credit for a prompt generation. Throws an error with code
// 'out-of-credits' when the balance is short; the caller turns that
// into a 402 and never touches the pool.
async function chargePromptCredit(db, uid) {
  const FieldValue = getFieldValue();
  const userRef = db.collection('users').doc(uid);
  const result = await db.runTransaction(async (tx) => {
    const snap = await tx.get(userRef);
    const data = snap.exists ? snap.data() || {} : {};
    if ((Number(data.credits) || 0) < PROMPT_CREDIT_COST) return { ok: false };
    tx.set(userRef, { credits: FieldValue.increment(-PROMPT_CREDIT_COST) }, { merge: true });
    return { ok: true };
  });
  if (!result || result.ok !== true) {
    const err = new Error('Not enough credits — prompt generation costs 1 credit.');
    err.code = 'out-of-credits';
    throw err;
  }
}

// Give the credit back after a failed generation. Best-effort: a
// refund that cannot be written is still reported to the caller.
async function refundPromptCredit(db, uid) {
  try {
    const FieldValue = getFieldValue();
    await db.collection('users').doc(uid).update({ credits: FieldValue.increment(PROMPT_CREDIT_COST) });
    return true;
  } catch {
    return false;
  }
}

// Walk the default provider chain over the AI pool's vault keys and
// return the first generated prompt. Health bookkeeping mirrors
// executeHandler in api/ai-pool.js exactly: a successful key is
// rehabilitated (uses/successes++), a failed key is cooled down and
// an auth failure counts toward disable-after-3. Throws when no
// provider produced a prompt ('no-pool-key' when no healthy key
// existed at all).
async function runPromptWithPool(db, { promptText, enabledProviders, now }) {
  let lastErr = null;
  let sawKey = false;
  for (const providerId of PROMPT_PROVIDER_CHAIN) {
    if (enabledProviders && enabledProviders[providerId] === false) continue;
    let poolDocs;
    try {
      const snap = await db.collection(AI_POOL_COLLECTION).where('providerId', '==', providerId).get();
      poolDocs = snap.docs.map((d) => ({ id: d.id, ...(d.data() || {}), ref: d.ref }));
    } catch {
      continue;
    }
    let candidates = poolDocs.slice();
    let triedKeys = 0;
    while (triedKeys < PROMPT_MAX_KEYS_PER_PROVIDER) {
      const keyDoc = selectHealthyAiPoolKey(candidates, now);
      if (!keyDoc) break;
      sawKey = true;
      triedKeys += 1;
      let keyValue;
      try {
        keyValue = decryptPoolKey(String(keyDoc.keyEnc || ''));
      } catch {
        // Corrupt/undecryptable entry: park it so it is never retried.
        try {
          await keyDoc.ref.update({ status: 'unhealthy', cooldownUntil: now + 60 * 60 * 1000, lastError: 'Stored key could not be decrypted.' });
        } catch { /* best-effort */ }
        candidates = candidates.filter((d) => d.id !== keyDoc.id);
        lastErr = new Error('A pool key could not be decrypted.');
        continue;
      }
      try {
        const text = await callAiPoolProvider(providerId, keyValue, promptText, null, null, { maxTokens: 512, textMode: true });
        const clean = String(text || '').trim();
        if (!clean) throw new Error('Empty response from provider.');
        try {
          const FieldValue = getFieldValue();
          await keyDoc.ref.update({
            status: 'active',
            cooldownUntil: null,
            lastUsedAt: now,
            uses: FieldValue.increment(1),
            successes: FieldValue.increment(1),
            lastError: null,
          });
        } catch { /* usage accounting is best-effort */ }
        return { text: clean, provider: providerId };
      } catch (err) {
        lastErr = err;
        try {
          const patch = aiPoolCooldownPatch(err, now);
          const isAuthFailure = patch.cooldownKind === 'auth';
          const authFailures = (Number(keyDoc.authFailures) || 0) + (isAuthFailure ? 1 : 0);
          const update = { ...patch, failures: getFieldValue().increment(1), lastUsedAt: now };
          if (isAuthFailure) {
            update.authFailures = getFieldValue().increment(1);
            if (authFailures >= 3) {
              update.status = 'disabled';
              update.cooldownUntil = null;
            }
          }
          await keyDoc.ref.update(update);
        } catch { /* best-effort */ }
        candidates = candidates.filter((d) => d.id !== keyDoc.id);
      }
    }
  }
  if (!sawKey) {
    const err = new Error('No healthy AI pool key is available for this provider right now.');
    err.code = 'no-pool-key';
    throw err;
  }
  throw lastErr || new Error('Prompt generation failed.');
}

// Contribute the caller's own key to the vault. The caller must have
// verified the key live already (probe passed) — this helper only
// upserts, flags the user doc and grants the bonus. Returns
// { added, already, bonusGranted }. Throws { code:
// 'contribution-disabled' } when the kill-switch is off; encrypt errors
// propagate (pool disabled).
async function contributeKeyForUser(db, { uid, keyValue, cfg, now }) {
  if (!cfg || cfg.contributionEnabled === false) {
    const err = new Error('Sharing keys with the site pool is disabled by the admin.');
    err.code = 'contribution-disabled';
    throw err;
  }
  const upsert = await upsertContributedKey(db, { keyValue, ownerUid: uid, verifiedAt: now, now });
  try {
    await db.collection('users').doc(uid).update({ 'trackerKeys.contributed': true });
  } catch {
    /* flag is best-effort; the vault doc is the source of truth */
  }
  // §5: no bonus on dedup — the key was already pooled (admin row, or
  // another user got there first), so this is not a first join.
  const bonus = upsert.added ? await grantContributionBonus(db, uid, cfg.contributionBonusCredits) : { granted: false, amount: 0 };
  return { added: upsert.added, already: !upsert.added, bonusGranted: bonus.granted ? bonus.amount : 0 };
}

// Withdraw a contribution (§6 rule B): delete every vault doc this user
// contributed and clear their flag. The owner's BYO copy is untouched —
// their key keeps working for their own searches. Returns the number of
// vault docs removed.
async function withdrawContribution(db, uid) {
  let removed = 0;
  try {
    const snap = await db.collection(TRACKER_VAULT_COLLECTION).where('providerId', '==', 'apify').get();
    for (const d of snap.docs || []) {
      const data = d.data() || {};
      if (data.contributed === true && String(data.ownerUid || '') === String(uid)) {
        await d.ref.delete();
        removed += 1;
      }
    }
  } catch {
    /* best-effort */
  }
  try {
    const FieldValue = getFieldValue();
    await db.collection('users').doc(uid).update({ 'trackerKeys.contributed': FieldValue.delete() });
  } catch {
    /* flag is best-effort */
  }
  return removed;
}

// Contribution status for the quota response (§8): what the contributor
// sees in their Tracker API modal. null when the caller has no key.
// `contributed` is doc-based (is the key in the vault right now?) —
// the user-doc flag can go stale if an admin deletes the pool row.
async function contributionStatusFor(db, { uid, userKey, userData, cfg, today, now }) {
  if (!userKey) return null;
  const cap = Number(cfg && cfg.contributionDailyCap);
  let doc = null;
  try {
    const docId = vaultDocId(hashPoolKey(userKey));
    const snap = await db.collection(TRACKER_VAULT_COLLECTION).doc(docId).get();
    if (snap.exists) doc = snap.data() || {};
  } catch {
    doc = null;
  }
  const isContributedDoc = !!(doc && doc.contributed === true);
  const usesToday = doc && String(doc.capDay || '') === String(today) ? Number(doc.usesToday) || 0 : 0;
  const at = now || Date.now();
  let status = 'active';
  if (!doc) status = 'not-shared';
  else if (doc.status === 'disabled') status = 'disabled';
  else if ((Number(doc.cooldownUntil) || 0) > at && (doc.status === 'unhealthy' || doc.status === 'cooling')) status = doc.status;
  else if (isContributedDoc && Number.isFinite(cap) && cap >= 0 && usesToday >= cap) status = 'capped';
  return {
    contributed: !!doc,
    status,
    usesToday,
    cap: isContributedDoc ? (Number.isFinite(cap) ? cap : 10) : null,
    bonusGranted: !!(userData && userData.trackerContributionBonusGranted === true),
    bonusAmount: Number((userData && userData.trackerContributionBonusCredits) || 0),
  };
}

// Exact grand totals via the official Adobe Stock API (needs ADOBE_API_KEY).
//   - search:      nb_results for the keywords
//   - contributor: nb_results for search_parameters[creator_id]
// AI split via search_parameters[filters][gentech]=true, so
// nonAi = total - ai. All exact — this is how catalog-level numbers
// (total / AI / non-AI) are produced without fetching every asset.
async function adobeCount(extra) {
  const params = new URLSearchParams({
    locale: 'en_US',
    'search_parameters[limit]': '1',
    'search_parameters[offset]': '0',
    ...extra,
  });
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 8000);
  try {
    const res = await fetch(`https://stock.adobe.io/Rest/Media/1/Search/Files?${params}`, {
      headers: { 'x-api-key': ADOBE_API_KEY, 'x-product': 'CSVTree-AdobeTracker/1.0' },
      signal: ctrl.signal,
    });
    clearTimeout(timer);
    if (!res.ok) return null;
    const data = await res.json().catch(() => ({}));
    const n = Number(data.nb_results);
    return Number.isFinite(n) && n >= 0 ? n : null;
  } catch {
    clearTimeout(timer);
    return null;
  }
}

async function fetchAdobeCounts({ words, creatorId }) {
  if (!ADOBE_API_KEY) return null;
  if (!words && !creatorId) return null;
  try {
    const base = creatorId
      ? { 'search_parameters[creator_id]': String(creatorId) }
      : { 'search_parameters[words]': String(words || '') };
    const [total, ai] = await Promise.all([
      adobeCount(base),
      adobeCount({ ...base, 'search_parameters[filters][gentech]': 'true' }),
    ]);
    if (total == null) return null;
    const aiCount = ai == null ? 0 : ai;
    return { total, ai: aiCount, nonAi: Math.max(0, total - aiCount) };
  } catch {
    return null;
  }
}

async function apifySearch(mode, query, limit, offset, opts = {}, keyRows = [], ctx = {}) {
  const rows = (Array.isArray(keyRows) ? keyRows : [keyRows])
    .filter((r) => r && String(r.key || '').trim());
  if (!rows.length) {
    const err = new Error('Tracker service is not configured yet. Add your own API key to continue.');
    err.status = 503;
    throw err;
  }
  const sort = ['downloads', 'newest', 'relevance'].includes(opts.sort) ? opts.sort : 'downloads';
  const aiParam = opts.ai === 'exclude' ? 'exclude' : opts.ai === 'only' ? 'only' : '';
  // igolaizola schema uses `asset`; kawsar uses `assetType` — pass both,
  // actors ignore unknown keys. Set APIFY_ACTOR to match your actor.
  const typeFilter = opts.type && opts.type !== 'all' ? { asset: opts.type, assetType: opts.type } : {};

  // Creator NAME (not a numeric ID): the actor only accepts a numeric
  // creatorId, so run a keyword search and keep exact creator-name
  // matches — the same name-lookup pattern established trackers use.
  if (mode === 'contributor' && !/^\d+$/.test(query.trim())) {
    const items = await apifyRunPool({ maxItems: 100, order: sort, ai: aiParam, query: query.trim(), ...typeFilter }, rows, ctx);
    const q = query.trim().toLowerCase();
    const all = asArray(items)
      .map(normalizeAsset)
      .filter((a) => a && a.creator && (a.creator.toLowerCase() === q || a.creator.toLowerCase().includes(q)));
    const assets = all.slice(offset, offset + limit);
    const sum = all.reduce((s, a) => s + (a.downloads || 0), 0);
    const aiTotal = all.filter((a) => a.isAI).length;
    const stats = {
      totalAssets: all.length,
      totalDownloads: sum,
      avgDownloads: all.length ? Math.round(sum / all.length) : 0,
      aiCount: aiTotal,
      nonAiCount: all.length - aiTotal,
      exact: false,
    };
    return { assets, total: offset + assets.length, approximate: true, stats, hasMore: all.length > offset + limit, totalExact: false };
  }

  // Pagination with a +1 probe item: if the actor returns more than the
  // requested window, a further page definitely exists (drives Load more).
  // NOTE: creatorId must be a JSON number — the actor rejects numeric strings.
  const maxItems = Math.min(offset + limit + 1, 101);
  const input = {
    maxItems,
    order: sort,
    ai: aiParam,
    ...(mode === 'contributor' ? { creatorId: Number(query.trim()) } : { query: query.trim() }),
    ...typeFilter,
  };
  const items = await apifyRunPool(input, rows, ctx);
  const all = asArray(items).map(normalizeAsset).filter(Boolean);
  const hasMore = all.length > offset + limit;
  const assets = all.slice(offset, offset + limit);
  const sum = all.reduce((s, a) => s + (a.downloads || 0), 0);
  const aiTotal = all.filter((a) => a.isAI).length;
  const stats = {
    totalAssets: all.length,
    totalDownloads: sum,
    avgDownloads: all.length ? Math.round(sum / all.length) : 0,
    aiCount: aiTotal,
    nonAiCount: all.length - aiTotal,
    exact: false, // page-windowed; full-portfolio totals need maxItems cover
  };
  // Exact grand totals (keyword nb_results, or creator portfolio size +
  // AI split) via the official API when a key exists — independent of
  // how many assets were actually fetched for display.
  let total = offset + assets.length;
  let totalExact = false;
  if (mode === 'search') {
    const c = await fetchAdobeCounts({ words: query.trim() });
    if (c) {
      total = c.total;
      totalExact = true;
      stats.aiCount = c.ai;
      stats.nonAiCount = c.nonAi;
      stats.totalAssets = c.total;
    }
  } else if (/^\d+$/.test(query.trim())) {
    const c = await fetchAdobeCounts({ creatorId: query.trim() });
    if (c) {
      total = c.total;
      totalExact = true;
      stats.aiCount = c.ai;
      stats.nonAiCount = c.nonAi;
      stats.totalAssets = c.total;
      stats.exact = true;
    }
  }
  return { assets, total, approximate: mode === 'search', stats, hasMore, totalExact };
}

async function adobeOfficialSearch(mode, query, limit, offset, opts = {}) {
  if (!ADOBE_API_KEY) {
    const err = new Error('Tracker service is not configured yet.');
    err.status = 503;
    throw err;
  }
  if (mode === 'contributor') {
    const err = new Error('Contributor lookup needs the apify provider — the official Adobe API exposes no per-creator download stats.');
    err.status = 400;
    throw err;
  }
  const order = opts.sort === 'newest' ? 'creation' : opts.sort === 'relevance' ? 'relevance' : 'nb_downloads';
  const params = new URLSearchParams({
    locale: 'en_US',
    'search_parameters[words]': query,
    'search_parameters[limit]': String(limit),
    'search_parameters[offset]': String(offset),
    'search_parameters[order]': order,
  });
  const typeMap = { photo: 'photo', illustration: 'illustration', vector: 'vector', video: 'video' };
  if (typeMap[opts.type]) params.set(`search_parameters[filters][content_type:${typeMap[opts.type]}]`, '1');
  for (const col of ['id', 'title', 'creator_name', 'creator_id', 'thumbnail_500_url', 'width', 'height', 'category', 'keywords', 'creation_date', 'details_url']) {
    params.append('result_columns[]', col);
  }
  const res = await fetch(`https://stock.adobe.io/Rest/Media/1/Search/Files?${params}`, {
    headers: { 'x-api-key': ADOBE_API_KEY, 'x-product': 'CSVTree-AdobeTracker/1.0' },
  });
  if (!res.ok) {
    const err = new Error(`Adobe Stock API failed (HTTP ${res.status}). Check ADOBE_API_KEY / quota.`);
    err.status = 502;
    throw err;
  }
  const data = await res.json().catch(() => ({}));
  const assets = asArray(data.files).map(normalizeAsset).filter(Boolean);
  const nb = Number(data.nb_results) || assets.length;
  const counts = await fetchAdobeCounts({ words: query });
  const stats = counts
    ? { totalAssets: counts.total, totalDownloads: 0, avgDownloads: 0, aiCount: counts.ai, nonAiCount: counts.nonAi, exact: false }
    : null;
  return { assets, total: nb, approximate: false, stats, hasMore: offset + limit < nb, totalExact: true };
}

const PROVIDERS = { mock: mockSearch, apify: apifySearch, adobe: adobeOfficialSearch };

// ── Key status (powers the in-tool API panel) ─────────────────────
// users/me → identity + plan; users/me/limits → caps vs current $
// usage; users/me/usage/monthly → this cycle's spend. Only safe,
// numeric/string fields are returned — never secrets.
async function fetchApifyJson(token, path) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 15000);
  try {
    const res = await fetch(`https://api.apify.com/v2${path}?token=${encodeURIComponent(token)}`, { signal: ctrl.signal });
    clearTimeout(timer);
    if (!res.ok) return { error: res.status };
    return await res.json().catch(() => ({}));
  } catch {
    clearTimeout(timer);
    return { error: 'timeout' };
  }
}

async function getTrackerStatus(token) {
  const [me, limits, usage] = await Promise.all([
    fetchApifyJson(token, '/users/me'),
    fetchApifyJson(token, '/users/me/limits'),
    fetchApifyJson(token, '/users/me/usage/monthly'),
  ]);
  if (me.error) return { connected: false };
  const u = me.data || {};
  const plan = u.plan || {};
  const lim = (limits && limits.data) || {};
  const cur = lim.current || {};
  const uso = (usage && usage.data) || {};
  const usedUsd = Number(cur.monthlyUsageUsd);
  const maxUsd = Number(lim.limits && lim.limits.maxMonthlyUsageUsd);
  return {
    connected: true,
    username: u.username || '',
    planId: plan.id || '',
    planTier: plan.tier || '',
    usage: {
      usedUsd: Number.isFinite(usedUsd) ? usedUsd : null,
      maxUsd: Number.isFinite(maxUsd) ? maxUsd : null,
      computeUnits: Number(cur.monthlyActorComputeUnits) || 0,
    },
    spend: {
      cycleStart: (uso.usageCycle && uso.usageCycle.startAt) || '',
      cycleEnd: (uso.usageCycle && uso.usageCycle.endAt) || '',
      totalUsd: Number(uso.totalUsageCreditsUsdAfterVolumeDiscount) || 0,
    },
  };
}

// ── Handler ───────────────────────────────────────────────────
module.exports = async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
  if (req.method === 'OPTIONS') {
    res.status(204).end();
    return;
  }
  if (req.method !== 'GET' && req.method !== 'POST') {
    sendJson(res, 405, { ok: false, message: 'Method not allowed. Use GET or POST.' });
    return;
  }

  // Rate limit (V5): 30/min/IP, same shape as api/ai-pool.js. Checked
  // before auth so an unauthenticated flood cannot burn quota reads.
  const ip = String((req.headers['x-forwarded-for'] || '').split(',')[0] || (req.socket && req.socket.remoteAddress) || 'unknown').trim();
  if (!checkRateLimit(ip)) {
    sendJson(res, 429, { ok: false, code: 'rate-limited', message: 'Too many requests. Slow down and try again.' });
    return;
  }

  // Auth — Firebase ID token (same shape as the proven tracker sites).
  const header = String(req.headers.authorization || '');
  const bearer = header.toLowerCase().startsWith('bearer ') ? header.slice(7).trim() : '';
  const idToken = bearer || String((req.query || {}).idToken || '') || String((req.body || {}).idToken || '');
  if (!idToken) {
    sendJson(res, 401, { ok: false, message: 'Sign in required.' });
    return;
  }
  let uid = '';
  let email = '';
  try {
    const decoded = await verifyIdToken(idToken);
    uid = decoded.uid || '';
    email = String(decoded.email || '').toLowerCase();
  } catch {
    sendJson(res, 401, { ok: false, message: 'Invalid or expired session. Sign in again.' });
    return;
  }
  if (!uid) {
    sendJson(res, 401, { ok: false, message: 'Sign in required.' });
    return;
  }

  const q = req.query || {};

  // Plan limits + own key — all server-side, never trusted from client.
  // Loaded before validation so ?action=status works without search params.
  const cfg = await getTrackerCfg();
  const isAdmin = (await resolveAdminRole(getDb(), email)) !== null;
  let plan = 'free';
  let userKey = '';
  let userData = {};
  try {
    const usnap = await getDb().collection('users').doc(uid).get();
    if (usnap.exists) {
      const u = usnap.data() || {};
      userData = u;
      plan = String(u.plan || 'free').toLowerCase();
      // BYO keys are stored AES-encrypted (trackerKeys.apifyEnc); legacy
      // plaintext (trackerKeys.apify) is decrypted and migrated lazily.
      const loaded = await loadUserKey(getDb(), uid, u);
      userKey = loaded.key;
    }
  } catch {
    /* treat as free without key */
  }

  // ── Key management (POST) ──────────────────────────────────────────
  // Admin vault actions + the user's own key save/remove. All key
  // values are verified live against Apify before they are stored, and
  // stored encrypted — never plaintext, never echoed back.
  if (req.method === 'POST') {
    const body = (req.body && typeof req.body === 'object') ? req.body : {};
    const action = String(body.action || (req.query || {}).action || '');
    const db = getDb();
    const now = Date.now();
    const requireAdmin = () => {
      if (!isAdmin) {
        sendJson(res, 403, { ok: false, message: 'Admin only.' });
        return false;
      }
      return true;
    };
    // Live probe: users/me must return identity, otherwise the key is
    // rejected and nothing is stored (same verdict as the AI key
    // verification — invalid keys never enter the pool).
    const probeKey = async (keyValue) => {
      const probe = await fetchApifyJson(keyValue, '/users/me');
      if (probe.error) return { valid: false };
      return { valid: true, username: ((probe.data || {}).username) || '', planId: (((probe.data || {}).plan) || {}).id || '' };
    };
    switch (action) {
      case 'saveKey': {
        const keyValue = String(body.key || '').trim();
        if (!keyValue) {
          sendJson(res, 400, { ok: false, message: 'Key is required.' });
          return;
        }
        const probe = await probeKey(keyValue);
        if (!probe.valid) {
          sendJson(res, 400, { ok: false, code: 'invalid-key', message: 'Apify rejected this key. Check it and try again.' });
          return;
        }
        let keyEnc;
        try {
          keyEnc = encryptPoolKey(keyValue);
        } catch {
          sendJson(res, 503, { ok: false, code: 'pool-disabled', message: 'Key vault is not configured on the server. Try again later.' });
          return;
        }
        try {
          const FieldValue = getFieldValue();
          await db.collection('users').doc(uid).update({
            'trackerKeys.apifyEnc': keyEnc,
            'trackerKeys.apify': FieldValue.delete(),
            'trackerKeys.addedAt': now,
          });
        } catch {
          sendJson(res, 500, { ok: false, message: 'Could not save the key. Try again.' });
          return;
        }
        // V7 §14: the key joins the site pool automatically, exactly
        // like the AI pool's auto-contribute on save — the backend
        // upserts it into the vault (no opt-in checkbox anywhere).
        // Best-effort: a failed contribution (kill-switch off, pool
        // unavailable) must never break the save itself.
        let contributed = false;
        let already = false;
        let bonusGranted = 0;
        try {
          const c = await contributeKeyForUser(db, { uid, keyValue, cfg, now });
          contributed = true;
          already = !!c.already;
          bonusGranted = c.bonusGranted || 0;
        } catch {
          contributed = false;
        }
        sendJson(res, 200, { ok: true, username: probe.username, planId: probe.planId, contributed, already, bonusGranted });
        return;
      }
      case 'removeKey': {
        try {
          const FieldValue = getFieldValue();
          await db.collection('users').doc(uid).update({
            'trackerKeys.apifyEnc': FieldValue.delete(),
            'trackerKeys.apify': FieldValue.delete(),
            'trackerKeys.contributed': FieldValue.delete(),
          });
        } catch {
          /* already gone */
        }
        // V7 §6 rule B: deleting your own BYO key auto-withdraws it —
        // otherwise an orphaned pool copy would keep serving a key the
        // user deleted.
        await withdrawContribution(db, uid);
        sendJson(res, 200, { ok: true });
        return;
      }
      case 'prompt': {
        // S2 (tracker upgrade): real per-asset AI prompt generation.
        // 1 credit per successful generation, refunded on any failure.
        // The server charges (gate.charge cannot — this tool's cost is
        // 0) and refunds, so a failed generation never costs a credit.
        const title = String(body.title || '').trim().slice(0, 500);
        const keywords = Array.isArray(body.keywords)
          ? body.keywords.map((k) => String(k || '').trim()).filter(Boolean).slice(0, 30)
          : [];
        const category = String(body.category || '').trim().slice(0, 120);
        if (!title) {
          sendJson(res, 400, { ok: false, message: 'title is required.' });
          return;
        }
        if (!process.env.POOL_KEY_SECRET) {
          sendJson(res, 503, { ok: false, code: 'pool-disabled', message: 'Shared pool is not configured on the server. Try again later.' });
          return;
        }
        let charged = false;
        if (!isAdmin) {
          try {
            await chargePromptCredit(db, uid);
            charged = true;
          } catch (e) {
            if (e && e.code === 'out-of-credits') {
              sendJson(res, 402, { ok: false, code: 'out-of-credits', message: e.message });
              return;
            }
            sendJson(res, 503, { ok: false, message: 'Could not charge the credit. Try again shortly.' });
            return;
          }
        }
        // Best-effort guard: never serve a provider the admin disabled
        // (same fail-open shape as api/ai-pool.js executeHandler).
        let enabledProviders = null;
        try {
          const sSnap = await db.collection('settings').doc('app').get();
          if (sSnap.exists) enabledProviders = (sSnap.data() || {}).aiProviders || null;
        } catch { /* fail open — try the whole chain */ }
        let out;
        try {
          out = await runPromptWithPool(db, { promptText: buildTrackerPrompt({ title, keywords, category }), enabledProviders, now });
        } catch (e) {
          let refunded = false;
          if (charged) refunded = await refundPromptCredit(db, uid);
          if (e && e.code === 'no-pool-key') {
            sendJson(res, 503, { ok: false, code: 'no-pool-key', message: e.message, refunded });
            return;
          }
          sendJson(res, 502, { ok: false, message: (e && e.message) || 'Prompt generation failed.', refunded });
          return;
        }
        sendJson(res, 200, { ok: true, prompt: out.text, provider: out.provider, charged });
        return;
      }
      case 'addKey': {
        if (!requireAdmin()) return;
        const keyValue = String(body.key || '').trim();
        const label = String(body.label || '').trim();
        if (!keyValue) {
          sendJson(res, 400, { ok: false, message: 'Key is required.' });
          return;
        }
        const probe = await probeKey(keyValue);
        if (!probe.valid) {
          sendJson(res, 400, { ok: false, code: 'invalid-key', message: 'Apify rejected this key. Check it and try again.' });
          return;
        }
        let keyEnc;
        let keyHash;
        try {
          keyEnc = encryptPoolKey(keyValue);
          keyHash = hashPoolKey(keyValue);
        } catch {
          sendJson(res, 503, { ok: false, code: 'pool-disabled', message: 'Key vault is not configured on the server. Try again later.' });
          return;
        }
        const docId = vaultDocId(keyHash);
        const ref = db.collection(TRACKER_VAULT_COLLECTION).doc(docId);
        const existing = await ref.get();
        if (existing.exists) {
          sendJson(res, 409, { ok: false, code: 'duplicate-key', message: 'This key is already in the pool.' });
          return;
        }
        await ref.set({
          providerId: 'apify',
          keyHash,
          keyEnc,
          label,
          ownerUid: 'admin',
          addedAt: now,
          verifiedAt: now,
          status: 'active',
          cooldownUntil: null,
          uses: 0,
          successes: 0,
          failures: 0,
          authFailures: 0,
          lastUsedAt: null,
          lastError: null,
        });
        sendJson(res, 200, { ok: true, id: docId, username: probe.username });
        return;
      }
      case 'updateKey': {
        if (!requireAdmin()) return;
        const id = String(body.id || '').trim();
        if (!id) {
          sendJson(res, 400, { ok: false, message: 'id is required.' });
          return;
        }
        const patch = {};
        if (typeof body.label === 'string') patch.label = body.label.slice(0, 80);
        if (body.status === 'disabled') patch.status = 'disabled';
        if (body.status === 'active') {
          patch.status = 'active';
          patch.cooldownUntil = null;
        }
        if (!Object.keys(patch).length) {
          sendJson(res, 400, { ok: false, message: 'Nothing to update.' });
          return;
        }
        const ref = db.collection(TRACKER_VAULT_COLLECTION).doc(id);
        const snap = await ref.get();
        if (!snap.exists) {
          sendJson(res, 404, { ok: false, message: 'Key not found.' });
          return;
        }
        await ref.update(patch);
        sendJson(res, 200, { ok: true });
        return;
      }
      case 'deleteKey': {
        if (!requireAdmin()) return;
        const id = String(body.id || '').trim();
        if (!id) {
          sendJson(res, 400, { ok: false, message: 'id is required.' });
          return;
        }
        await db.collection(TRACKER_VAULT_COLLECTION).doc(id).delete();
        sendJson(res, 200, { ok: true });
        return;
      }
      case 'testKey': {
        if (!requireAdmin()) return;
        const id = String(body.id || '').trim();
        if (!id) {
          sendJson(res, 400, { ok: false, message: 'id is required.' });
          return;
        }
        const ref = db.collection(TRACKER_VAULT_COLLECTION).doc(id);
        const snap = await ref.get();
        if (!snap.exists) {
          sendJson(res, 404, { ok: false, message: 'Key not found.' });
          return;
        }
        const data = snap.data() || {};
        let keyValue = '';
        try {
          keyValue = decryptPoolKey(String(data.keyEnc || ''));
        } catch {
          sendJson(res, 400, { ok: false, code: 'invalid-key', message: 'Stored key could not be decrypted.' });
          return;
        }
        const result = await testVaultKey(ref, keyValue, data, now, vaultRulesFor(cfg));
        sendJson(res, 200, { ok: true, ...result });
        return;
      }
      case 'testAll': {
        if (!requireAdmin()) return;
        const loaded = await loadVaultKeys(db);
        const results = [];
        for (const row of loaded.rows.filter((r) => r.status !== 'disabled' && r.ref)) {
          const r = await testVaultKey(row.ref, row.key, { authFailures: row.authFailures }, now, vaultRulesFor(cfg));
          results.push({ id: row.id, label: row.label, ...r });
        }
        sendJson(res, 200, { ok: true, results });
        return;
      }
      // V7 contribution actions.
      case 'contribute': {
        // Contribute the caller's own key to the vault. The key value
        // never travels in the request — the server loads the caller's
        // BYO key (this is also what the client backfill calls on page
        // load for keys saved before the auto-contribute wiring).
        if (cfg.contributionEnabled === false) {
          sendJson(res, 503, { ok: false, code: 'contribution-disabled', message: 'Sharing keys with the site pool is disabled by the admin.' });
          return;
        }
        if (!userKey) {
          sendJson(res, 400, { ok: false, code: 'no-key', message: 'Save your own API key first.' });
          return;
        }
        const probe = await probeKey(userKey);
        if (!probe.valid) {
          sendJson(res, 400, { ok: false, code: 'invalid-key', message: 'Apify rejected this key. Check it and try again.' });
          return;
        }
        try {
          const c = await contributeKeyForUser(db, { uid, keyValue: userKey, cfg, now });
          sendJson(res, 200, { ok: true, added: c.added, already: c.already, bonusGranted: c.bonusGranted });
        } catch (e) {
          if (e && e.code === 'contribution-disabled') {
            sendJson(res, 503, { ok: false, code: 'contribution-disabled', message: e.message });
            return;
          }
          if (e && e.code === 'POOL_DISABLED') {
            sendJson(res, 503, { ok: false, code: 'pool-disabled', message: 'Key vault is not configured on the server. Try again later.' });
            return;
          }
          sendJson(res, 503, { ok: false, message: 'Could not share the key. Try again shortly.' });
        }
        return;
      }
      case 'uncontribute': {
        // Stop sharing: delete the vault doc this user contributed and
        // clear their flag. The BYO copy is untouched. Admins may pass
        // { uid } to withdraw on a user's behalf; everyone else can
        // only withdraw their own.
        const targetUid = isAdmin && typeof body.uid === 'string' && body.uid.trim() ? body.uid.trim() : uid;
        const removed = await withdrawContribution(db, targetUid);
        sendJson(res, 200, { ok: true, removed });
        return;
      }
      case 'backfill': {
        // Admin-only server backfill (§17): copy EVERY saved BYO key in
        // the database into the vault (mirror of the AI pool's
        // op=backfill). Idempotent and never destructive: dedup by
        // apify_<sha256(key)>, an existing doc only refreshes verifiedAt
        // — status / counters are NEVER reset. Each key is re-probed
        // live before it is upserted (a dead key must never enter the
        // pool); probe/decrypt failures count as invalid. Backfilled
        // keys grant the +50 bonus once per user (first join only).
        if (!requireAdmin()) return;
        if (cfg.contributionEnabled === false) {
          sendJson(res, 503, { ok: false, code: 'contribution-disabled', message: 'Sharing keys with the site pool is disabled by the admin.' });
          return;
        }
        let usersSnap;
        try {
          usersSnap = await db.collection('users').get();
        } catch {
          sendJson(res, 503, { ok: false, message: 'User store unavailable. Try again shortly.' });
          return;
        }
        const counts = { usersScanned: 0, usersWithKeys: 0, keysFound: 0, added: 0, already: 0, invalid: 0, bonusGranted: 0 };
        for (const userDoc of (usersSnap.docs || [])) {
          counts.usersScanned += 1;
          const data = (typeof userDoc.data === 'function' ? userDoc.data() : {}) || {};
          const tk = (data.trackerKeys || {});
          const enc = String(tk.apifyEnc || '').trim();
          const plain = String(tk.apify || '').trim();
          if (!enc && !plain) continue;
          counts.usersWithKeys += 1;
          counts.keysFound += 1;
          let keyValue = '';
          if (enc) {
            try {
              keyValue = decryptPoolKey(enc);
            } catch {
              keyValue = '';
            }
          }
          if (!keyValue) keyValue = plain;
          if (!keyValue) {
            // Stored value exists but cannot be decrypted (e.g. secret
            // rotated) — unusable, counted invalid, never pooled.
            counts.invalid += 1;
            continue;
          }
          const probe = await probeKey(keyValue);
          if (!probe.valid) {
            counts.invalid += 1;
            continue;
          }
          try {
            const c = await contributeKeyForUser(db, { uid: userDoc.id, keyValue, cfg, now });
            if (c.added) counts.added += 1;
            else counts.already += 1;
            counts.bonusGranted += Number(c.bonusGranted) || 0;
          } catch (e) {
            if (e && e.code === 'POOL_DISABLED') {
              sendJson(res, 503, { ok: false, code: 'pool-disabled', message: 'Key vault is not configured on the server. Try again later.' });
              return;
            }
            counts.invalid += 1;
          }
        }
        sendJson(res, 200, { ok: true, ...counts });
        return;
      }
      default:
        sendJson(res, 400, { ok: false, message: 'Unknown action.' });
        return;
    }
  }

  // In-tool API status (whose key + usage + spend). Auth only.
  if (String(q.action || '') === 'status') {
    if (!userKey) {
      sendJson(res, 200, { ok: true, status: { connected: false } });
    } else {
      sendJson(res, 200, { ok: true, status: await getTrackerStatus(userKey) });
    }
    return;
  }

  // Lightweight quota read (S4): the quota chip renders before the
  // first search without spending quota or touching any provider.
  // V7: the response also carries the caller's contribution status
  // (§8) for the Tracker API modal — null when they have no key.
  if (String(q.action || '') === 'quota') {
    const day = todayKey();
    const isPaid = isAdmin || plan !== 'free';
    const numOr = (v, fb) => (Number.isFinite(Number(v)) ? Number(v) : fb);
    const dailyLimit = isAdmin ? -1 : isPaid ? numOr(cfg.proDailySearches, -1) : numOr(cfg.freeDailySearches, 5);
    const used = dailyLimit === -1 ? 0 : await getUsage(uid, day);
    const contribution = await contributionStatusFor(getDb(), { uid, userKey, userData, cfg, today: day, now: Date.now() });
    sendJson(res, 200, {
      ok: true,
      quota: {
        plan: isAdmin ? 'admin' : plan,
        limit: Number.isFinite(dailyLimit) ? dailyLimit : 5,
        used,
        remaining: dailyLimit === -1 ? null : Math.max(0, dailyLimit - used),
        unlimited: dailyLimit === -1,
      },
      hasKey: !!userKey,
      contribution,
    });
    return;
  }

  // Admin pool overview (V4): masked vault keys with health/counters +
  // today's daily stats. Key values never leave the server.
  if (String(q.action || '') === 'poolStatus') {
    if (!isAdmin) {
      sendJson(res, 403, { ok: false, message: 'Admin only.' });
      return;
    }
    const loaded = await loadVaultKeys(getDb());
    let today = { totalRequests: 0, totalSuccess: 0, totalFail: 0, totalNoKey: 0 };
    try {
      const snap = await getDb().collection(TRACKER_STATS_COLLECTION).doc(trackerStatsDocId()).get();
      if (snap.exists) {
        const d = snap.data() || {};
        today = {
          totalRequests: Number(d.totalRequests) || 0,
          totalSuccess: Number(d.totalSuccess) || 0,
          totalFail: Number(d.totalFail) || 0,
          totalNoKey: Number(d.totalNoKey) || 0,
        };
      }
    } catch {
      /* stats are best-effort */
    }
    // V7 §8: contributed rows show the owner's email, resolved
    // server-side from ownerUid (other users never see it).
    // Live-check fix: the lookup used to be one SEQUENTIAL Firestore
    // read per owner (~61 reads for the live vault) — on a cold or slow
    // function that pushes poolStatus past the 60s serverless cap, so
    // the request never answers and the admin card sits on
    // "Loading pool…" forever. Resolve in parallel with a small
    // concurrency bound; every read stays best-effort so one slow doc
    // cannot stall the card.
    const ownerEmails = {};
    const ownerUids = [...new Set(loaded.rows.filter((r) => r.contributed && r.ownerUid && r.ownerUid !== 'admin' && r.ownerUid !== 'env').map((r) => r.ownerUid))];
    const OWNER_EMAIL_CONCURRENCY = 8;
    for (let i = 0; i < ownerUids.length; i += OWNER_EMAIL_CONCURRENCY) {
      const batch = ownerUids.slice(i, i + OWNER_EMAIL_CONCURRENCY);
      const results = await Promise.all(batch.map(async (ownerUid) => {
        try {
          const snap = await getDb().collection('users').doc(ownerUid).get();
          return [ownerUid, snap.exists ? String((snap.data() || {}).email || '') : ''];
        } catch {
          return [ownerUid, ''];
        }
      }));
      for (const [ownerUid, email] of results) {
        if (email) ownerEmails[ownerUid] = email;
      }
    }
    const keys = loaded.rows.map((r) => maskVaultRow({ ...r, ownerEmail: ownerEmails[r.ownerUid] || '' }));
    sendJson(res, 200, {
      ok: true,
      keys,
      today,
      legacyRemaining: loaded.legacyRemaining,
      vaultAvailable: loaded.vaultAvailable,
      vaultReadError: loaded.vaultReadError === true,
      contributionCap: coerceContributionCap(cfg.contributionDailyCap),
    });
    return;
  }

  const mode = String(q.mode || 'search').toLowerCase();
  if (mode !== 'search' && mode !== 'contributor') {
    sendJson(res, 400, { ok: false, message: 'mode must be search or contributor.' });
    return;
  }
  const query = String(mode === 'contributor' ? q.creatorId || '' : q.q || '').trim();
  if (!query) {
    sendJson(res, 400, { ok: false, message: mode === 'contributor' ? 'creatorId is required.' : 'q is required.' });
    return;
  }
  const limit = Math.min(Math.max(Number(q.limit) || 20, 1), 50);
  const offset = Math.max(Number(q.offset) || 0, 0);
  const refresh = String(q.refresh || '') === 'true';
  const sort = ['downloads', 'newest', 'relevance'].includes(String(q.sort || '')) ? String(q.sort) : 'downloads';
  const type = ['all', 'photo', 'vector', 'illustration', 'video'].includes(String(q.type || '')) ? String(q.type) : 'all';
  const ai = ['all', 'exclude', 'only'].includes(String(q.ai || '')) ? String(q.ai) : 'all';

  const paid = isAdmin || plan !== 'free';

  // Contributor search access per plan.
  if (mode === 'contributor' && !isAdmin) {
    const allowed = paid ? cfg.contributorPro !== false : cfg.contributorFree !== false;
    if (!allowed) {
      sendJson(res, 403, { ok: false, code: 'contributor-disabled', message: 'Contributor search is not available on your plan.' });
      return;
    }
  }
  const numOr = (v, fb) => (Number.isFinite(Number(v)) ? Number(v) : fb);
  const dailyLimit = isAdmin ? -1 : paid ? numOr(cfg.proDailySearches, -1) : numOr(cfg.freeDailySearches, 5);
  const resultsCap = isAdmin ? 50 : paid ? numOr(cfg.proResultsPerSearch, 50) : numOr(cfg.freeResultsPerSearch, 20);
  const effLimit = Math.min(limit, Math.max(1, resultsCap));

  // Key source — plan-based policy (V7 §15). apiSource is retired from
  // the serving decision; the selection is per plan now:
  // - Free: own key only (freeKeyMode 'own'), never the vault. No own
  //   key (or BYO disabled for the plan) = blocked + add-key prompt.
  //   The admin can flip freeKeyMode to 'vault' to let free users use
  //   the pool instead.
  // - Pro (incl. admin): own key FIRST (preferred row), vault fallback
  //   when the own key cannot serve (no key, or auth/rate/transient
  //   failure in the run — the pool runner handles the failover).
  //   proVaultFallback off + no own key = blocked + add-key prompt.
  //   An admin with no own key still searches via the pool (S5 bypass).
  // Free tier always counts — even with an own key. Paid own-key
  // searches bypass counting (their key, their bill). -1 = unlimited.
  const freeKeyMode = cfg.freeKeyMode === 'vault' ? 'vault' : 'own';
  const proVaultFallback = cfg.proVaultFallback !== false;
  const ownKeyAllowed = cfg.byoEnabled !== false && (paid ? cfg.byoPro !== false : cfg.byoFree === true);
  // Site vault (always fetched) — newly added keys take effect
  // immediately. Legacy plaintext keys are migrated into the vault here.
  const vault = await loadVaultKeys(getDb());
  let serveRows = vault.rows;
  // If admin has added pool keys but Vercel env is still mock, treat the
  // pool as the intended live source — otherwise pool keys would never run.
  let effectiveProvider = PROVIDER;
  if (serveRows.length && PROVIDER === 'mock') effectiveProvider = 'apify';
  const byoRow = userKey ? { id: 'byo', label: 'Own key', key: userKey, status: 'active', ref: null } : null;
  let useUserKey = false;
  const ownKeyRequired = () => {
    sendJson(res, 403, {
      ok: false,
      code: 'own-key-required',
      byoRequired: ownKeyAllowed,
      message: 'This tracker runs on your own API key. Add one to continue.',
      quota: { plan: isAdmin ? 'admin' : plan, limit: dailyLimit, used: 0, remaining: 0, unlimited: false },
    });
  };
  if (!paid) {
    // Free plan: own key only (unless the admin opened the vault).
    if (freeKeyMode === 'own') {
      if (!userKey || !ownKeyAllowed) {
        ownKeyRequired();
        return;
      }
      serveRows = [byoRow];
      useUserKey = true;
    }
  } else if (userKey && ownKeyAllowed) {
    // Pro: own key first (preferred row), vault fallback on exhaustion.
    serveRows = [{ ...byoRow, preferred: true }, ...vault.rows];
    useUserKey = true;
  } else if (!proVaultFallback && !isAdmin) {
    // Pro without an own key and the vault fallback turned off.
    ownKeyRequired();
    return;
  }
  // Otherwise (Pro/admin without an own key, or free vault mode):
  // serveRows stays the vault — the pool serves directly.

  const day = todayKey();
  let quota = {
    plan: isAdmin ? 'admin' : plan,
    limit: Number.isFinite(dailyLimit) ? dailyLimit : 5,
    used: 0,
    remaining: null,
    unlimited: dailyLimit === -1,
  };
  if (dailyLimit !== -1) {
    const used = await getUsage(uid, day);
    quota = { ...quota, used, remaining: Math.max(0, dailyLimit - used) };
    if (used >= dailyLimit) {
      if (ownKeyAllowed && userKey) {
        serveRows = [byoRow];
        useUserKey = true;
      } else {
        sendJson(res, 429, {
          ok: false,
          code: 'quota-exhausted',
          byoRequired: ownKeyAllowed,
          message: ownKeyAllowed
            ? 'Daily search limit reached. Add your own API key to keep going.'
            : 'Daily search limit reached. Try again tomorrow.',
          quota,
        });
        return;
      }
    } else if (!serveRows.length && userKey && ownKeyAllowed) {
      // No site key configured at all — fall back to the user's own key
      // (gated on ownKeyAllowed: free users may not burn their own key
      // unless byoFree is on; S5).
      serveRows = [byoRow];
      useUserKey = true;
    }
  } else if (!serveRows.length && userKey && ownKeyAllowed) {
    serveRows = [byoRow];
    useUserKey = true;
  }

  // S2: the cache read happens BEFORE any quota counting — a cached hit
  // never burns quota. Counting happens only on a real provider run.
  const key = cacheKey(mode, query.toLowerCase(), effLimit, offset, sort, type, ai) + (useUserKey ? '|own' : '');
  if (!refresh) {
    const hit = await readCache(key);
    if (hit) {
      sendJson(res, 200, { ok: true, ...hit, cached: true, provider: useUserKey ? 'apify' : effectiveProvider, byo: useUserKey, quota });
      return;
    }
  }

  // serveRows already holds the ordered candidates: [byoRow] for free
  // own-only, [preferred byoRow, ...vault] for Pro with a key (own key
  // first, vault fallback), vault rows otherwise.
  const runRows = serveRows;
  if (effectiveProvider === 'apify' && !runRows.length) {
    // Live-check fix: a vault READ failure (Firestore / decrypt outage)
    // is not "not configured" — say so, so the admin does not chase a
    // missing key when the pool is actually there but unreadable.
    if (vault.vaultReadError) {
      sendJson(res, 503, {
        ok: false,
        code: 'pool-unavailable',
        message: 'The site pool could not be read right now. Try again shortly.',
        quota,
      });
      return;
    }
    sendJson(res, 503, {
      ok: false,
      message: userKey && !ownKeyAllowed
        ? 'The site pool is empty and own keys are not enabled on your plan. Try again later.'
        : 'Tracker service is not configured yet. Add your own API key to continue.',
      quota,
    });
    return;
  }

  // Quota is counted on the cache miss only (S2). Free tier always
  // counts; paid own-key searches bypass counting (their key, their bill).
  if (dailyLimit !== -1) {
    const mustCount = !paid || !useUserKey;
    if (mustCount) {
      const used = quota.used;
      await incUsage(uid, day);
      quota = { ...quota, used: used + 1, remaining: Math.max(0, dailyLimit - used - 1) };
    }
  }

  const runStat = { requests: 0, success: 0, fail: 0, noKey: 0 };
  // V7: the pool runner needs the requester (own-key exclusion), the
  // kill-switch + daily cap, and the admin-tuned vault rules.
  const rules = vaultRulesFor(cfg);
  const runCtx = {
    now: Date.now(),
    stat: runStat,
    requesterUid: uid,
    contributionEnabled: cfg.contributionEnabled !== false,
    contributionDailyCap: Number(cfg.contributionDailyCap),
    today: day,
    maxKeysPerSearch: rules.maxKeysPerSearch,
    authCooldownMs: rules.authCooldownMs,
    disableAfterAuthFailures: rules.disableAfterAuthFailures,
  };
  const run = useUserKey ? PROVIDERS.apify : (PROVIDERS[effectiveProvider] || PROVIDERS.mock);
  try {
    const { assets, total, approximate, stats, hasMore, totalExact } = await run(mode, query, effLimit, offset, { sort, type, ai }, runRows, runCtx);
    const payload = { assets, total, approximate: !!approximate, stats: stats || null, hasMore: !!hasMore, totalExact: !!totalExact, updatedAt: Date.now() };
    await writeCache(key, payload);
    runStat.requests = 1;
    runStat.success = 1;
    await recordTrackerDailyStats(getDb(), runStat, Date.now());
    // byo reports what actually served the request: the pool runner
    // records servedBy (the 'byo' row id) when the own key served; a
    // Pro failover to the vault reports byo false.
    const servedByOwn = runCtx.servedBy ? runCtx.servedBy === 'byo' : useUserKey;
    sendJson(res, 200, { ok: true, ...payload, cached: false, provider: useUserKey ? 'apify' : effectiveProvider, byo: servedByOwn, quota });
  } catch (err) {
    runStat.requests = 1;
    if (!runStat.noKey) runStat.fail = 1;
    await recordTrackerDailyStats(getDb(), runStat, Date.now());
    sendJson(res, err.status || 502, { ok: false, message: err.message || 'Tracker provider failed.', quota });
  }
};
