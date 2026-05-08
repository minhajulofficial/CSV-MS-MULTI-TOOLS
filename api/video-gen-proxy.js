// Vercel serverless proxy for AI video generation.
//
// Mirrors api/image-gen-proxy.js but routes to Replicate's text-to-video
// (and image-to-video) model endpoints. Same auth pattern: admin
// Replicate token in `app_config/replicate.token`, the same Firestore
// doc the upscaler proxy reads. Browser never sees the token.
// CORS-locked to project hostnames; rate-limited 30 req/min/IP.
//
// Accepts a normalized client payload
//   { model, prompt, aspectRatio, duration, resolution, image, seed }
// and translates it into the model-specific Replicate input shape
// server-side. Only models in the allowlist (DEFAULT_MODELS plus
// admin-managed `settings/video_gen_models.list`) are forwarded.

const { getDb } = require('./_lib/firebaseAdmin');

function isAllowedOrigin(origin) {
  if (!origin) return true;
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

// Default whitelist of Replicate text-/image-to-video models. Admin
// can extend in `settings/video_gen_models.list`.
const DEFAULT_MODELS = [
  'minimax/hailuo-02',
  'bytedance/seedance-1-lite',
  'bytedance/seedance-1-pro',
  'kwaivgi/kling-v2.1',
  'kwaivgi/kling-v1.6-pro',
  'google/veo-3-fast',
  'wan-video/wan-2.2-i2v-fast',
];

const REPLICATE_HOST = 'api.replicate.com';
const PREDICTION_ID_RE = /^[a-z0-9]{10,40}$/i;

const CONFIG_TTL_MS = 60 * 1000;
let cachedConfig = null;
let cachedConfigAt = 0;

async function loadConfig() {
  const now = Date.now();
  if (cachedConfig && now - cachedConfigAt < CONFIG_TTL_MS) {
    return cachedConfig;
  }
  const db = getDb();
  const [tokenSnap, modelsSnap, appSnap] = await Promise.all([
    db.doc('app_config/replicate').get().catch(() => null),
    db.doc('settings/video_gen_models').get().catch(() => null),
    db.doc('settings/app').get().catch(() => null),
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
  // Per-provider on/off toggles live in `settings/app.videoGenProviders`.
  // Video gen is Replicate-only today, so the Replicate flag here is
  // effectively a master switch for the whole tool. Anything not
  // explicitly `false` is treated as on for back-compat.
  const appDoc = appSnap && appSnap.exists ? appSnap.data() : null;
  const vpRaw = appDoc && appDoc.videoGenProviders ? appDoc.videoGenProviders : {};
  const providersEnabled = {
    replicate: vpRaw.replicate !== false,
  };
  cachedConfig = {
    token: tokenDoc && typeof tokenDoc.token === 'string' ? tokenDoc.token.trim() : '',
    allowedModels,
    providersEnabled,
  };
  cachedConfigAt = now;
  return cachedConfig;
}

function setCorsHeaders(res, origin) {
  if (isAllowedOrigin(origin)) {
    res.setHeader('Access-Control-Allow-Origin', origin || '*');
    res.setHeader('Vary', 'Origin');
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, DELETE, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, X-User-Replicate-Token');
    res.setHeader('Access-Control-Expose-Headers', 'X-Used-User-Token');
  }
}

// Light shape check on a candidate user-supplied Replicate token.
// See image-gen-proxy.js for the full rationale.
function isPlausibleToken(t) {
  return typeof t === 'string' && t.length >= 16 && t.length <= 200 && /^[A-Za-z0-9_.-]+$/.test(t);
}

async function forwardJson(res, url, init = {}) {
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

const ALLOWED_ASPECT = new Set([
  '1:1', '16:9', '9:16', '4:3', '3:4',
]);
const ALLOWED_DURATION = new Set([5, 6, 8, 10]);
const ALLOWED_RESOLUTION = new Set(['480p', '512p', '720p', '768p', '1080p']);

// Per-model input translators. Each model on Replicate exposes a
// slightly different schema; this is the only place we need to know
// about that. Adding a new model = adding a branch here + the
// matching catalog entry on the client.
function buildModelInput(model, payload) {
  const prompt = String(payload.prompt || '').trim();
  const aspectRatio = ALLOWED_ASPECT.has(payload.aspectRatio) ? payload.aspectRatio : '16:9';
  const durationRaw = Number(payload.duration);
  const duration = ALLOWED_DURATION.has(durationRaw) ? durationRaw : 6;
  const resolutionRaw = String(payload.resolution || '').toLowerCase();
  const resolution = ALLOWED_RESOLUTION.has(resolutionRaw) ? resolutionRaw : '720p';
  const seedRaw = Number(payload.seed);
  const seed = Number.isFinite(seedRaw) ? Math.floor(seedRaw) : undefined;
  const image = typeof payload.image === 'string' && payload.image.length
    ? payload.image
    : undefined;

  if (model === 'minimax/hailuo-02') {
    return {
      prompt,
      duration,
      resolution: resolution === '512p' ? '512p' : (resolution === '1080p' ? '1080p' : '768p'),
      prompt_optimizer: true,
      ...(image ? { first_frame_image: image } : {}),
    };
  }
  if (model === 'bytedance/seedance-1-lite' || model === 'bytedance/seedance-1-pro') {
    return {
      prompt,
      duration: Math.min(duration, 10),
      resolution: resolution === '480p' ? '480p' : (resolution === '1080p' ? '1080p' : '720p'),
      aspect_ratio: aspectRatio,
      camera_fixed: false,
      ...(seed !== undefined ? { seed } : {}),
      ...(image ? { image } : {}),
    };
  }
  if (model === 'kwaivgi/kling-v2.1' || model === 'kwaivgi/kling-v1.6-pro') {
    // Kling is image-to-video first; if no image given, send a
    // start_image-less request and let the model error so the user
    // gets a clear message.
    return {
      prompt,
      duration: duration <= 5 ? 5 : 10,
      aspect_ratio: aspectRatio,
      negative_prompt: '',
      cfg_scale: 0.5,
      ...(image ? { start_image: image } : {}),
    };
  }
  if (model === 'google/veo-3-fast' || model === 'google/veo-3') {
    return {
      prompt,
      // Veo accepts a limited set of aspect ratios.
      aspect_ratio: aspectRatio === '9:16' ? '9:16' : '16:9',
      ...(image ? { image } : {}),
    };
  }
  if (model === 'wan-video/wan-2.2-i2v-fast' || model === 'wan-video/wan-2.1-i2v-720p') {
    return {
      prompt,
      ...(image ? { image } : {}),
      // wan-i2v wants explicit numerical resolution
      num_frames: 81,
      fast_mode: 'Balanced',
      ...(seed !== undefined ? { seed } : {}),
    };
  }
  // Unknown allowlisted model → pass-through best guess.
  return {
    prompt,
    duration,
    aspect_ratio: aspectRatio,
    ...(image ? { image } : {}),
    ...(seed !== undefined ? { seed } : {}),
  };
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

  let config;
  try {
    config = await loadConfig();
  } catch (err) {
    res.status(503).json({
      error: 'service_not_configured',
      message: err && err.message ? err.message : 'Video generator is not configured.',
    });
    return;
  }

  // Provider on/off toggle. Video gen routes 100 % through Replicate
  // today, so a single OFF flag short-circuits the whole proxy with
  // a friendly admin-disabled error before we even resolve a token.
  if (config.providersEnabled && config.providersEnabled.replicate === false) {
    res.status(503).json({
      error: 'service_disabled',
      message: 'Video generation is switched OFF in the admin panel. Ask the admin to re-enable Replicate to use this tool.',
    });
    return;
  }

  // BYOK: same envelope as image-gen-proxy. User supplies their token
  // in the `X-User-Replicate-Token` header → it takes priority and
  // we echo `X-Used-User-Token: 1` so the client skips the credit
  // charge for this run.
  const userTokenHeaderRaw = req.headers['x-user-replicate-token'];
  const userTokenHeader = Array.isArray(userTokenHeaderRaw) ? userTokenHeaderRaw[0] : userTokenHeaderRaw;
  const userToken = typeof userTokenHeader === 'string' ? userTokenHeader.trim() : '';
  const useUserToken = userToken && isPlausibleToken(userToken);

  if (!useUserToken && !config.token) {
    res.status(503).json({
      error: 'service_not_configured',
      message: 'Video generator is offline. Add your own Replicate token in API Keys, or ask the admin to configure one.',
    });
    return;
  }
  const auth = `Token ${useUserToken ? userToken : config.token}`;
  if (useUserToken) {
    res.setHeader('X-Used-User-Token', '1');
  }

  if (req.method === 'POST') {
    const body = typeof req.body === 'string' ? safeJsonParse(req.body) : req.body || {};
    const model = String(body.model || 'minimax/hailuo-02');
    if (!config.allowedModels.has(model)) {
      res.status(400).json({ error: `Model "${model}" is not in the proxy allowlist.` });
      return;
    }
    const prompt = String(body.prompt || '').trim();
    if (!prompt) {
      res.status(400).json({ error: 'Missing `prompt`.' });
      return;
    }
    if (prompt.length > 1500) {
      res.status(400).json({ error: 'Prompt is too long (1500 char max).' });
      return;
    }
    if (body.image !== undefined) {
      const img = String(body.image || '');
      const okHttps = /^https:\/\//i.test(img);
      const okData = /^data:image\/[a-z+.-]+;base64,/.test(img);
      if (!okHttps && !okData) {
        res.status(400).json({ error: 'Image must be an https URL or a data:image/...;base64 URI.' });
        return;
      }
      // Cap data URIs at 8 MB to keep the proxy fast and avoid Vercel
      // payload limits. Larger images should be uploaded elsewhere.
      if (okData && img.length > 8 * 1024 * 1024 * 1.4) {
        res.status(413).json({ error: 'Image too large (8 MB max). Upload to a public URL instead.' });
        return;
      }
    }

    const input = buildModelInput(model, body);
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
