// Vercel serverless proxy for AI image generation.
//
// Mirrors api/upscale-proxy.js but routes to Replicate's text-to-image
// model endpoints (Flux, Imagen, Recraft, Nano Banana, etc.) instead
// of upscalers.
//
// Auth: admin-provisioned Replicate token in `app_config/replicate.token`
// (the same doc the upscaler proxy already reads). The browser never
// sees the token. CORS is locked to the project's hostnames. Rate
// limit is 30 req/min per source IP — same envelope as upscale-proxy.
//
// The proxy accepts a normalized client payload
//   { model, prompt, aspectRatio, format, numOutputs, seed, image }
// and translates it into the model-specific Replicate input shape
// server-side. This keeps the browser bundle free of model-specific
// quirks (and prevents a malicious client from injecting unsupported
// fields directly into the upstream request).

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

// Default whitelist of Replicate text-to-image models. Admin can
// extend in `settings/image_gen_models.list`. The `id` is the
// Replicate model owner/name slug; the proxy posts to
// `/v1/models/<id>/predictions`.
const DEFAULT_MODELS = [
  'black-forest-labs/flux-schnell',
  'black-forest-labs/flux-dev',
  'black-forest-labs/flux-1.1-pro',
  'recraft-ai/recraft-v3',
  'google/imagen-4-fast',
  'google/nano-banana',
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
  const [tokenSnap, modelsSnap] = await Promise.all([
    db.doc('app_config/replicate').get().catch(() => null),
    db.doc('settings/image_gen_models').get().catch(() => null),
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
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, X-User-Replicate-Token');
    res.setHeader('Access-Control-Expose-Headers', 'X-Used-User-Token');
  }
}

// Light shape check on a candidate user-supplied Replicate token.
// We don't validate cryptographically — Replicate will reject
// malformed tokens with 401 when forwarded — but we refuse anything
// that's too short or contains characters that couldn't possibly be
// in a Bearer-style token, so we don't pass garbage upstream.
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
  '1:1', '16:9', '9:16', '21:9', '3:2', '2:3',
  '4:3', '3:4', '4:5', '5:4',
]);
const ALLOWED_FORMAT = new Set(['png', 'jpg', 'webp']);

// Recraft-v3 uses fixed size strings instead of aspect ratios. Map
// the closest size for each common ratio. Anything not listed falls
// back to 1024x1024.
const RECRAFT_SIZE_BY_ASPECT = {
  '1:1':  '1024x1024',
  '16:9': '1820x1024',
  '9:16': '1024x1820',
  '4:3':  '1365x1024',
  '3:4':  '1024x1365',
  '3:2':  '1536x1024',
  '2:3':  '1024x1536',
  '21:9': '2048x1024',
  '4:5':  '1024x1280',
  '5:4':  '1280x1024',
};

// Imagen-4 supports a smaller set of ratios; coerce the rest to the
// closest match instead of erroring out so the UI can offer a
// consistent ratio picker for all models.
const IMAGEN_ASPECT_FALLBACK = {
  '21:9': '16:9',
  '4:5':  '3:4',
  '5:4':  '4:3',
  '2:3':  '3:4',
  '3:2':  '4:3',
};

function buildModelInput(model, payload) {
  const prompt = String(payload.prompt || '').trim();
  const aspectRatio = ALLOWED_ASPECT.has(payload.aspectRatio) ? payload.aspectRatio : '1:1';
  const format = ALLOWED_FORMAT.has((payload.format || '').toLowerCase())
    ? payload.format.toLowerCase()
    : 'png';
  const numOutputs = Math.max(1, Math.min(4, Number(payload.numOutputs) || 1));
  const seedRaw = Number(payload.seed);
  const seed = Number.isFinite(seedRaw) ? Math.floor(seedRaw) : undefined;
  const image = typeof payload.image === 'string' && payload.image.length
    ? payload.image
    : undefined;
  const transparent = !!payload.transparent;

  if (model === 'black-forest-labs/flux-schnell') {
    return {
      prompt,
      aspect_ratio: aspectRatio,
      num_outputs: numOutputs,
      output_format: format === 'jpg' ? 'jpg' : format,
      output_quality: 90,
      ...(seed !== undefined ? { seed } : {}),
      disable_safety_checker: false,
    };
  }
  if (model === 'black-forest-labs/flux-dev' || model === 'black-forest-labs/flux-1.1-pro') {
    return {
      prompt,
      aspect_ratio: aspectRatio,
      num_outputs: numOutputs,
      output_format: format === 'jpg' ? 'jpg' : format,
      output_quality: 90,
      num_inference_steps: 28,
      guidance: 3.5,
      ...(image ? { image, prompt_strength: 0.85 } : {}),
      ...(seed !== undefined ? { seed } : {}),
    };
  }
  if (model === 'recraft-ai/recraft-v3') {
    return {
      prompt,
      size: RECRAFT_SIZE_BY_ASPECT[aspectRatio] || '1024x1024',
      // recraft style hint — let the model auto-pick by default;
      // future Pro UI may expose this.
      style: 'any',
      ...(transparent ? { background: 'transparent' } : {}),
    };
  }
  if (model === 'google/imagen-4-fast' || model === 'google/imagen-4') {
    const ratio = IMAGEN_ASPECT_FALLBACK[aspectRatio] || aspectRatio;
    return {
      prompt,
      aspect_ratio: ratio,
      output_format: format === 'webp' ? 'jpg' : format,
      safety_filter_level: 'block_only_high',
    };
  }
  if (model === 'google/nano-banana') {
    return {
      prompt,
      output_format: format === 'webp' ? 'png' : format,
      ...(image ? { image_input: [image] } : {}),
    };
  }
  // Unknown allowlisted model → pass-through best guess.
  return { prompt, aspect_ratio: aspectRatio, output_format: format };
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
      message: err && err.message ? err.message : 'Image generator is not configured.',
    });
    return;
  }

  // BYOK: a signed-in user can attach their own Replicate token in
  // the `X-User-Replicate-Token` header. When present (and shaped
  // like a token) it takes priority over the admin token, and the
  // proxy echoes `X-Used-User-Token: 1` so the client knows to skip
  // its credit charge for this run.
  const userTokenHeaderRaw = req.headers['x-user-replicate-token'];
  const userTokenHeader = Array.isArray(userTokenHeaderRaw) ? userTokenHeaderRaw[0] : userTokenHeaderRaw;
  const userToken = typeof userTokenHeader === 'string' ? userTokenHeader.trim() : '';
  const useUserToken = userToken && isPlausibleToken(userToken);

  if (!useUserToken && !config.token) {
    res.status(503).json({
      error: 'service_not_configured',
      message: 'Image generator is offline. Add your own Replicate token in API Keys, or ask the admin to configure one.',
    });
    return;
  }
  const auth = `Token ${useUserToken ? userToken : config.token}`;
  if (useUserToken) {
    res.setHeader('X-Used-User-Token', '1');
  }

  if (req.method === 'POST') {
    const body = typeof req.body === 'string' ? safeJsonParse(req.body) : req.body || {};
    const model = String(body.model || 'black-forest-labs/flux-schnell');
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
