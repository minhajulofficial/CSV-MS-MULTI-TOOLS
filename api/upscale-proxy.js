// Vercel serverless function that proxies Replicate API calls for the
// cloud upscaler. Replicate's API does not return CORS headers for
// browser callers, so we route through this function the same way
// `api/ai-proxy.js` routes the metadata-generation providers that need
// it.
//
// The proxy is intentionally minimal:
//   * Only POST (start prediction), GET (poll prediction), and DELETE
//     (cancel prediction) are accepted.
//   * Only Replicate hosts can be called — the path is constructed
//     server-side so the client cannot redirect us at an arbitrary URL.
//   * The Origin header is verified against the deployment host so
//     other websites can't piggyback on this proxy from their pages.
//   * No request bodies are logged. The admin-provisioned Replicate
//     token lives in Firestore (`app_config/replicate.token`) and is
//     read server-side via the Firebase Admin SDK — the client never
//     sees it.
//
// The Replicate token never leaves Firestore → this proxy → Replicate,
// end of journey. Vercel does not log function request bodies by
// default.

const { getDb } = require('./_lib/firebaseAdmin');

// Keep this in sync with `api/ai-proxy.js`. We accept localhost / any
// vercel.app preview / the production hostnames the deployment uses.
function isAllowedOrigin(origin) {
  if (!origin) return true; // Same-origin requests have no Origin header.
  try {
    const u = new URL(origin);
    if (u.hostname === 'localhost' || u.hostname === '127.0.0.1') return true;
    if (u.hostname.endsWith('.vercel.app')) return true;
    if (u.hostname === 'csvtree.vercel.app') return true;
    if (u.hostname.endsWith('.csvtree.app')) return true;
    if (u.hostname === 'csvtree.pro.bd') return true;
    if (u.hostname.endsWith('.csvtree.pro.bd')) return true;
  } catch {
    return false;
  }
  return false;
}

// In-memory rate limit: 30 requests per minute per source IP. Resets
// when the function instance recycles. Vercel scales horizontally so
// determined abusers can hit multiple instances, but this still slows
// down naive abuse without affecting normal usage.
const RATE_LIMIT_PER_MIN = 30;
const RATE_LIMIT_WINDOW_MS = 60 * 1000;
const ipRequests = new Map();

function checkRateLimit(ip) {
  const now = Date.now();
  const bucket = ipRequests.get(ip) || [];
  const recent = bucket.filter((t) => now - t < RATE_LIMIT_WINDOW_MS);
  if (recent.length >= RATE_LIMIT_PER_MIN) return false;
  recent.push(now);
  ipRequests.set(ip, recent);
  if (ipRequests.size > 1000) {
    for (const [k, v] of ipRequests) {
      const live = v.filter((t) => now - t < RATE_LIMIT_WINDOW_MS);
      if (live.length === 0) ipRequests.delete(k);
      else ipRequests.set(k, live);
    }
  }
  return true;
}

// Default whitelist of Replicate models we'll allow callers to invoke
// through this proxy. The admin can extend this list in Firestore
// (`settings/upscaler_models.list`); we union the Firestore list with
// the defaults so a misconfiguration never disables the free tier.
const DEFAULT_MODELS = [
  'nightmareai/real-esrgan',
  'tencentarc/gfpgan',
  'sczhou/codeformer',
];

const REPLICATE_HOST = 'api.replicate.com';
const PREDICTION_ID_RE = /^[a-z0-9]{10,40}$/i;

// In-memory cache for the admin Replicate token + the configured model
// list. Refreshed at most once per CONFIG_TTL_MS so a hot function
// instance doesn't hammer Firestore on every request.
const CONFIG_TTL_MS = 60 * 1000;
let cachedConfig = null;
let cachedConfigAt = 0;

async function loadConfig() {
  const now = Date.now();
  if (cachedConfig && now - cachedConfigAt < CONFIG_TTL_MS) {
    return cachedConfig;
  }
  const db = getDb();
  // Both reads happen in parallel; either can fail independently.
  const [tokenSnap, modelsSnap] = await Promise.all([
    db.doc('app_config/replicate').get().catch(() => null),
    db.doc('settings/upscaler_models').get().catch(() => null),
  ]);
  const tokenDoc = tokenSnap && tokenSnap.exists ? tokenSnap.data() : null;
  const modelsDoc = modelsSnap && modelsSnap.exists ? modelsSnap.data() : null;
  const allowedModels = new Set(DEFAULT_MODELS);
  if (modelsDoc && Array.isArray(modelsDoc.list)) {
    for (const entry of modelsDoc.list) {
      if (entry && entry.enabled !== false && typeof entry.id === 'string') {
        allowedModels.add(entry.id);
      }
    }
  }
  cachedConfig = {
    token: tokenDoc && typeof tokenDoc.token === 'string' ? tokenDoc.token.trim() : '',
    allowedModels,
  };
  cachedConfigAt = now;
  return cachedConfig;
}

function setCorsHeaders(res, origin) {
  if (isAllowedOrigin(origin)) {
    res.setHeader('Access-Control-Allow-Origin', origin || '*');
    res.setHeader('Vary', 'Origin');
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, DELETE, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
  }
}

async function forwardJson(res, url, init = {}) {
  // Replicate returns JSON on every endpoint we use. If a network /
  // upstream timeout happens, surface it as a 502 with a small JSON body
  // so the client can show a readable error.
  try {
    const upstream = await fetch(url, init);
    const contentType = upstream.headers.get('content-type') || '';
    res.status(upstream.status);
    if (contentType.startsWith('application/json')) {
      const data = await upstream.json();
      res.json(data);
    } else {
      const text = await upstream.text();
      res.setHeader('Content-Type', contentType || 'text/plain');
      res.send(text);
    }
  } catch (err) {
    res.status(502).json({
      error: 'upstream_unreachable',
      message: err && err.message ? err.message : String(err),
    });
  }
}

function safeJsonParse(s) {
  try { return JSON.parse(s); } catch { return {}; }
}

module.exports = async function handler(req, res) {
  const origin = req.headers.origin || '';
  setCorsHeaders(res, origin);

  if (req.method === 'OPTIONS') {
    res.status(204).end();
    return;
  }

  if (!isAllowedOrigin(origin)) {
    res.status(403).json({ error: 'Origin not allowed.' });
    return;
  }

  const ip = (req.headers['x-forwarded-for'] || '').toString().split(',')[0].trim() || req.socket?.remoteAddress || 'unknown';
  if (!checkRateLimit(ip)) {
    res.status(429).json({ error: 'Too many requests, slow down.' });
    return;
  }

  // Resolve the admin-provisioned token. We deliberately ignore any
  // Authorization header the client may send — historically clients
  // brought their own token, but the upscaler is now an admin-funded
  // service.
  let config;
  try {
    config = await loadConfig();
  } catch (err) {
    res.status(503).json({
      error: 'service_not_configured',
      message: err && err.message ? err.message : 'Cloud upscaler is not configured.',
    });
    return;
  }
  if (!config.token) {
    res.status(503).json({
      error: 'service_not_configured',
      message: 'Cloud upscaler is offline. The admin has not configured a Replicate token yet.',
    });
    return;
  }
  const auth = `Token ${config.token}`;

  if (req.method === 'POST') {
    const body = typeof req.body === 'string' ? safeJsonParse(req.body) : req.body || {};
    const model = String(body.model || 'nightmareai/real-esrgan');
    if (!config.allowedModels.has(model)) {
      res.status(400).json({ error: `Model "${model}" is not in the proxy allowlist.` });
      return;
    }
    const image = body.image;
    if (!image || typeof image !== 'string') {
      res.status(400).json({ error: 'Missing `image` (data URI or https URL).' });
      return;
    }
    if (!/^https:\/\//i.test(image) && !/^data:image\/[a-z+.-]+;base64,/.test(image)) {
      res.status(400).json({ error: 'Image must be an https URL or a data:image/...;base64 URI.' });
      return;
    }
    const scale = Number(body.scale);
    const safeScale = Number.isFinite(scale) ? Math.max(2, Math.min(10, Math.round(scale))) : 4;
    const faceEnhance = !!body.face_enhance;

    // Build the input shape per model. Each model has its own schema —
    // sending unsupported fields makes Replicate 422. The shared
    // fields are the image and a way to express scale.
    let input;
    if (model === 'nightmareai/real-esrgan') {
      input = { image, scale: safeScale, face_enhance: faceEnhance };
    } else if (model === 'tencentarc/gfpgan') {
      // GFPGAN is a face-restore model; "version" picks the variant.
      // It only does 1x or 2x; we pin it to 2x for the upscaler use.
      input = { img: image, version: 'v1.4', scale: 2 };
    } else if (model === 'sczhou/codeformer') {
      input = {
        image,
        upscale: safeScale,
        face_upsample: true,
        codeformer_fidelity: 0.7,
      };
    } else {
      // For any other allowlisted model the admin added later, pass the
      // common shape and hope it matches.
      input = { image, scale: safeScale };
    }

    const url = `https://${REPLICATE_HOST}/v1/models/${model}/predictions`;
    await forwardJson(res, url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: auth,
      },
      body: JSON.stringify({ input }),
    });
    return;
  }

  if (req.method === 'GET') {
    const id = String(req.query?.id || '').trim();
    if (!PREDICTION_ID_RE.test(id)) {
      res.status(400).json({ error: 'Invalid prediction id.' });
      return;
    }
    const url = `https://${REPLICATE_HOST}/v1/predictions/${id}`;
    await forwardJson(res, url, {
      method: 'GET',
      headers: { Authorization: auth },
    });
    return;
  }

  if (req.method === 'DELETE') {
    const id = String(req.query?.id || '').trim();
    if (!PREDICTION_ID_RE.test(id)) {
      res.status(400).json({ error: 'Invalid prediction id.' });
      return;
    }
    const url = `https://${REPLICATE_HOST}/v1/predictions/${id}/cancel`;
    await forwardJson(res, url, {
      method: 'POST',
      headers: { Authorization: auth },
    });
    return;
  }

  res.status(405).json({ error: `Method ${req.method} not allowed.` });
};
