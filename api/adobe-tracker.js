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
  return { assets, total: pool.length, approximate: mode === 'search', stats };
}

async function apifyRun(input) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 50000);
  let res;
  try {
    res = await fetch(
      `https://api.apify.com/v2/acts/${encodeURIComponent(APIFY_ACTOR)}/run-sync-get-dataset-items?token=${encodeURIComponent(APIFY_TOKEN)}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(input),
        signal: ctrl.signal,
      }
    );
  } catch (e) {
    clearTimeout(timer);
    const err = new Error(e.name === 'AbortError' ? 'Apify actor timed out (try a smaller limit).' : `Apify request failed: ${e.message}`);
    err.status = 504;
    throw err;
  }
  clearTimeout(timer);
  if (!res.ok) {
    // Surface Apify's real validation message (bad creatorId type,
    // unknown actor…) instead of a generic error.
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
      const err = new Error('Apify rejected the token (HTTP 401/403). Check APIFY_TOKEN in Vercel env.');
      err.status = 502;
      throw err;
    }
    const err = new Error(
      `Apify actor rejected the request (HTTP ${res.status})${detail ? `: ${detail}` : '. Check APIFY_ACTOR and the input values.'}`
    );
    err.status = 400;
    throw err;
  }
  return res.json().catch(() => []);
}

async function apifySearch(mode, query, limit, offset, opts = {}) {
  if (!APIFY_TOKEN) {
    const err = new Error('APIFY_TOKEN is not set in Vercel env. Set it (Apify Console → Settings → Integrations) to enable live scraping, or switch ADOBE_TRACKER_PROVIDER back to mock.');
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
    const items = await apifyRun({ maxItems: 100, order: sort, ai: aiParam, query: query.trim(), ...typeFilter });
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
    return { assets, total: all.length, approximate: true, stats };
  }

  // Pagination: actors take maxItems as a total cap, so over-fetch then slice.
  // NOTE: creatorId must be a JSON number — the actor rejects numeric strings.
  const maxItems = Math.min(offset + limit, 100);
  const input = {
    maxItems,
    order: sort,
    ai: aiParam,
    ...(mode === 'contributor' ? { creatorId: Number(query.trim()) } : { query: query.trim() }),
    ...typeFilter,
  };
  const items = await apifyRun(input);
  const all = asArray(items).map(normalizeAsset).filter(Boolean);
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
  return { assets, total: all.length, approximate: mode === 'search', stats };
}

async function adobeOfficialSearch(mode, query, limit, offset, opts = {}) {
  if (!ADOBE_API_KEY) {
    const err = new Error('ADOBE_API_KEY is not set in Vercel env (Adobe Developer Console → Stock API).');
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
  return { assets, total: Number(data.nb_results) || assets.length, approximate: false, stats: null };
}

const PROVIDERS = { mock: mockSearch, apify: apifySearch, adobe: adobeOfficialSearch };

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
  try {
    await verifyIdToken(idToken);
  } catch {
    sendJson(res, 401, { ok: false, message: 'Invalid or expired session. Sign in again.' });
    return;
  }

  const q = req.query || {};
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

  const key = cacheKey(mode, query.toLowerCase(), limit, offset, sort, type, ai);
  if (!refresh) {
    const hit = await readCache(key);
    if (hit) {
      sendJson(res, 200, { ok: true, ...hit, provider: PROVIDER });
      return;
    }
  }

  const run = PROVIDERS[PROVIDER] || PROVIDERS.mock;
  try {
    const { assets, total, approximate, stats } = await run(mode, query, limit, offset, { sort, type, ai });
    const payload = { assets, total, approximate: !!approximate, stats: stats || null, updatedAt: Date.now() };
    await writeCache(key, payload);
    sendJson(res, 200, { ok: true, ...payload, cached: false, provider: PROVIDER });
  } catch (err) {
    sendJson(res, err.status || 502, { ok: false, message: err.message || 'Tracker provider failed.' });
  }
};
