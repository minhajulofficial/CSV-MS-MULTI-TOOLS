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

const crypto = require('crypto');
const { getDb, verifyIdToken } = require('./_lib/firebaseAdmin');

const CACHE_COLLECTION = 'adobe_tracker_cache';
const CACHE_TTL_SEC = Number(process.env.ADOBE_TRACKER_CACHE_TTL || 6 * 3600);
const PROVIDER = String(process.env.ADOBE_TRACKER_PROVIDER || 'mock').toLowerCase();
const APIFY_TOKEN = process.env.APIFY_TOKEN || '';
const APIFY_ACTOR = process.env.APIFY_ACTOR || 'igolaizola~adobe-stock-scraper';
const ADOBE_API_KEY = process.env.ADOBE_API_KEY || '';
const ADMIN_EMAIL = String(process.env.ADMIN_EMAIL || 'minhajulofficial.bd@gmail.com').toLowerCase();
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

// Site key pool: app_config/adobe_tracker { keys: [{id,label,key,active}] }
// with legacy env fallback. Never logged or returned to clients.
// Always fetched fresh — admin pool edits take effect immediately.
async function getSiteKeys() {
  const keys = [];
  try {
    const snap = await getDb().collection(SITE_KEYS_DOC.collection).doc(SITE_KEYS_DOC.id).get();
    if (snap.exists) {
      for (const k of ((snap.data() || {}).keys || [])) {
        if (k && k.key && k.active !== false) {
          keys.push({ id: String(k.id || ''), label: String(k.label || ''), key: String(k.key) });
        }
      }
    }
  } catch {
    /* fall through to env */
  }
  if (APIFY_TOKEN && !keys.some((k) => k.key === APIFY_TOKEN)) {
    keys.unshift({ id: 'env', label: 'Server env', key: APIFY_TOKEN });
  }
  return keys;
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
    const ref = getDb().collection('users').doc(uid).collection(USAGE_COLLECTION).doc(day);
    const snap = await ref.get();
    const cur = snap.exists ? Number(snap.data().searches) || 0 : 0;
    await ref.set({ searches: cur + 1, updatedAt: Date.now() }, { merge: true });
  } catch {
    /* best-effort */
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

// Try each site key in order until one succeeds (failover pool).
// A 400 means bad input — retrying other keys won't help, so it throws
// immediately without burning the rest of the pool.
async function apifyRunPool(input, pool) {
  let lastErr = null;
  for (const token of pool) {
    try {
      return await apifyRun(input, token);
    } catch (e) {
      lastErr = e;
      if (e && e.status === 400) throw e;
    }
  }
  throw lastErr || new Error('Tracker provider failed.');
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

async function apifySearch(mode, query, limit, offset, opts = {}, tokens = []) {
  const pool = (Array.isArray(tokens) ? tokens : [tokens]).map((t) => String(t || '').trim()).filter(Boolean);
  if (!pool.length) {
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
    const items = await apifyRunPool({ maxItems: 100, order: sort, ai: aiParam, query: query.trim(), ...typeFilter }, pool);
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
  const items = await apifyRunPool(input, pool);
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
  res.setHeader('Access-Control-Allow-Methods', 'GET, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
  if (req.method === 'OPTIONS') {
    res.status(204).end();
    return;
  }
  if (req.method !== 'GET') {
    sendJson(res, 405, { ok: false, message: 'Method not allowed. Use GET.' });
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
  const isAdmin = !!email && email === ADMIN_EMAIL;
  let plan = 'free';
  let userKey = '';
  try {
    const usnap = await getDb().collection('users').doc(uid).get();
    if (usnap.exists) {
      const u = usnap.data() || {};
      plan = String(u.plan || 'free').toLowerCase();
      userKey = String((u.trackerKeys && u.trackerKeys.apify) || '').trim();
    }
  } catch {
    /* treat as free without key */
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

  // Key source + daily quota.
  // - 'admin': site pool only (user keys ignored)
  // - 'user':  own key only (required)
  // - 'auto':  site pool while quota lasts, own key after exhaustion
  // Free tier always counts — even with an own key. Paid own-key
  // searches bypass counting (their key, their bill). -1 = unlimited.
  const apiSource = ['admin', 'user'].includes(cfg.apiSource) ? cfg.apiSource : 'auto';
  const ownKeyAllowed = cfg.byoEnabled !== false && (paid ? cfg.byoPro !== false : cfg.byoFree === true);
  // Admin pool (always fetched) — env key is included. No 60s cache so
  // newly added keys take effect immediately.
  let serveTokens = (await getSiteKeys()).map((k) => k.key);
  // If admin has added pool keys but Vercel env is still mock, treat the
  // pool as the intended live source — otherwise pool keys would never run.
  let effectiveProvider = PROVIDER;
  if (serveTokens.length && PROVIDER === 'mock') effectiveProvider = 'apify';
  let useUserKey = false;
  if (apiSource === 'user' && !userKey) {
    sendJson(res, 403, {
      ok: false,
      code: 'own-key-required',
      byoRequired: ownKeyAllowed,
      message: 'This tracker runs on your own API key. Add one to continue.',
      quota: { plan: isAdmin ? 'admin' : plan, limit: dailyLimit, used: 0, remaining: 0, unlimited: false },
    });
    return;
  }
  if (apiSource === 'user') useUserKey = true;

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
      if (apiSource !== 'admin' && ownKeyAllowed && userKey) {
        serveTokens = [userKey];
        useUserKey = true;
      } else {
        sendJson(res, 429, {
          ok: false,
          code: 'quota-exhausted',
          byoRequired: ownKeyAllowed && apiSource !== 'admin',
          message: ownKeyAllowed && apiSource !== 'admin'
            ? 'Daily search limit reached. Add your own API key to keep going.'
            : 'Daily search limit reached. Try again tomorrow.',
          quota,
        });
        return;
      }
    } else {
      const mustCount = !paid || !useUserKey;
      if (mustCount) {
        await incUsage(uid, day);
        quota = { ...quota, used: used + 1, remaining: Math.max(0, dailyLimit - used - 1) };
      }
      if (!serveTokens.length && userKey && apiSource === 'auto') {
        // No site key configured at all — fall back to the user's own key.
        serveTokens = [userKey];
        useUserKey = true;
      }
    }
  }

  const key = cacheKey(mode, query.toLowerCase(), effLimit, offset, sort, type, ai) + (useUserKey ? '|own' : '');
  if (!refresh) {
    const hit = await readCache(key);
    if (hit) {
      sendJson(res, 200, { ok: true, ...hit, cached: true, provider: useUserKey ? 'apify' : effectiveProvider, byo: useUserKey, quota });
      return;
    }
  }

  const run = useUserKey ? PROVIDERS.apify : (PROVIDERS[effectiveProvider] || PROVIDERS.mock);
  try {
    const { assets, total, approximate, stats, hasMore, totalExact } = await run(mode, query, effLimit, offset, { sort, type, ai }, useUserKey ? [userKey] : serveTokens);
    const payload = { assets, total, approximate: !!approximate, stats: stats || null, hasMore: !!hasMore, totalExact: !!totalExact, updatedAt: Date.now() };
    await writeCache(key, payload);
    sendJson(res, 200, { ok: true, ...payload, cached: false, provider: useUserKey ? 'apify' : effectiveProvider, byo: useUserKey, quota });
  } catch (err) {
    sendJson(res, err.status || 502, { ok: false, message: err.message || 'Tracker provider failed.', quota });
  }
};
