// Vercel serverless proxy for AI image generation.
//
// Routes requests to one of three providers depending on the model id:
//   - `openai:<model>`         → OpenAI direct      (sync; one POST returns the image bytes)
//   - `gemini:<model>`         → Gemini direct      (sync; one POST returns the image bytes)
//   - anything else (`a/b`)    → Replicate          (async; POST returns prediction id, client polls)
//
// For the two sync providers, we wrap the upstream response in a
// synthetic Replicate-style prediction `{id, status: 'succeeded',
// output: [<data-uri>]}` so the browser-side runOnce loop in
// src/services/imageGen.js doesn't have to know whether the model is
// sync or async — it just sees a terminal state on the first poll
// and exits.
//
// Auth (priority order, per request):
//   1. User BYOK token in `X-User-{Replicate,OpenAI,Gemini}-Token`
//      (signed-in users who paste their own token in /settings).
//      When this is used, the proxy echoes `X-Used-User-Token: 1`
//      and the page-level `gate.charge()` is skipped.
//   2. Admin token in Firestore (`app_config/{replicate,openai,gemini}.token`).
//      The browser never sees this value.
//
// Rate limit is 30 req/min per source IP.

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

// Default whitelist of models. Admin can extend in
// `settings/image_gen_models.list`.
//
// Google renamed `gemini-2.5-flash-image-preview` to `gemini-2.5-flash-image`
// (preview → GA) and now returns 404 on the old id. We list the new id as
// canonical and keep the old id as an alias for back-compat with any
// Firestore docs / cached client state that still reference it.
const DEFAULT_MODELS = [
  // Replicate-routed
  'black-forest-labs/flux-schnell',
  'black-forest-labs/flux-dev',
  'black-forest-labs/flux-1.1-pro',
  'recraft-ai/recraft-v3',
  'google/imagen-4-fast',
  'google/nano-banana',
  // Direct providers (colon-prefixed routing)
  'openai:gpt-image-1',
  'gemini:gemini-2.5-flash-image',
  'gemini:gemini-2.5-flash-image-preview', // legacy alias — maps to the same upstream
];

// Aliases for retired upstream model ids. The proxy normalises an incoming
// model id through this table before dispatching, so saved chains / picker
// state from before the Google rename keep working without any client-side
// migration.
const MODEL_ALIASES = {
  'gemini:gemini-2.5-flash-image-preview': 'gemini:gemini-2.5-flash-image',
};

function canonicaliseModel(model) {
  return MODEL_ALIASES[model] || model;
}

const REPLICATE_HOST = 'api.replicate.com';
const OPENAI_HOST = 'api.openai.com';
const GEMINI_HOST = 'generativelanguage.googleapis.com';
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
  const [replicateSnap, openaiSnap, geminiSnap, modelsSnap, appSnap] = await Promise.all([
    db.doc('app_config/replicate').get().catch(() => null),
    db.doc('app_config/openai').get().catch(() => null),
    db.doc('app_config/gemini').get().catch(() => null),
    db.doc('settings/image_gen_models').get().catch(() => null),
    db.doc('settings/app').get().catch(() => null),
  ]);
  function readToken(snap) {
    const data = snap && snap.exists ? snap.data() : null;
    return data && typeof data.token === 'string' ? data.token.trim() : '';
  }
  const modelsDoc = modelsSnap && modelsSnap.exists ? modelsSnap.data() : null;
  const allowedModels = new Set(DEFAULT_MODELS);
  if (modelsDoc && Array.isArray(modelsDoc.list)) {
    for (const entry of modelsDoc.list) {
      if (entry && entry.enabled !== false && typeof entry.id === 'string') {
        allowedModels.add(entry.id);
      }
    }
  }
  // Per-provider on/off toggles live in `settings/app.imageGenProviders`.
  // The admin panel writes this, the client reads it, and we enforce
  // it here so a disabled provider stays disabled even if a stale
  // client somehow sends a request through. Anything not explicitly
  // `false` is treated as on (back-compat with deployments that
  // haven't written the field yet).
  const appDoc = appSnap && appSnap.exists ? appSnap.data() : null;
  const ipRaw = appDoc && appDoc.imageGenProviders ? appDoc.imageGenProviders : {};
  const providersEnabled = {
    replicate: ipRaw.replicate !== false,
    openai:    ipRaw.openai    !== false,
    gemini:    ipRaw.gemini    !== false,
  };
  cachedConfig = {
    replicateToken: readToken(replicateSnap),
    openaiToken:    readToken(openaiSnap),
    geminiToken:    readToken(geminiSnap),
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
    res.setHeader(
      'Access-Control-Allow-Headers',
      'Content-Type, X-User-Replicate-Token, X-User-OpenAI-Token, X-User-Gemini-Token',
    );
    res.setHeader('Access-Control-Expose-Headers', 'X-Used-User-Token, X-Provider');
  }
}

// Light shape check on a candidate user-supplied token — same shape
// envelope works for all three providers (alnum + a few separators,
// at least 16 chars). The actual auth happens upstream.
function isPlausibleToken(t) {
  return typeof t === 'string' && t.length >= 16 && t.length <= 200 && /^[A-Za-z0-9_.-]+$/.test(t);
}

function detectProvider(modelId) {
  if (typeof modelId !== 'string') return 'replicate';
  if (modelId.startsWith('openai:')) return 'openai';
  if (modelId.startsWith('gemini:')) return 'gemini';
  return 'replicate';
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

// gpt-image-1 only supports these three sizes. Map our standard
// aspect ratios to the closest one.
const OPENAI_SIZE_BY_ASPECT = {
  '1:1':  '1024x1024',
  '16:9': '1536x1024',
  '21:9': '1536x1024',
  '3:2':  '1536x1024',
  '4:3':  '1536x1024',
  '5:4':  '1536x1024',
  '9:16': '1024x1536',
  '2:3':  '1024x1536',
  '3:4':  '1024x1536',
  '4:5':  '1024x1536',
};

function buildReplicateInput(model, payload) {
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
  return { prompt, aspect_ratio: aspectRatio, output_format: format };
}

// Build a synthetic Replicate-style prediction envelope for sync
// providers. The client's runOnce loop sees `status: 'succeeded'`
// on the first iteration, exits, and reads `output[]` directly.
function syncPrediction(model, urls) {
  const id = `sync_${Math.random().toString(36).slice(2, 14)}`;
  return {
    id,
    model,
    version: model,
    status: 'succeeded',
    input: {},
    output: urls,
    created_at: new Date().toISOString(),
    started_at: new Date().toISOString(),
    completed_at: new Date().toISOString(),
    urls: {},
  };
}

async function callOpenAIImage(token, payload, res) {
  const prompt = String(payload.prompt || '').trim();
  const aspectRatio = ALLOWED_ASPECT.has(payload.aspectRatio) ? payload.aspectRatio : '1:1';
  const numOutputs = Math.max(1, Math.min(4, Number(payload.numOutputs) || 1));
  const transparent = !!payload.transparent;
  const formatRaw = (payload.format || 'png').toLowerCase();
  const output_format = formatRaw === 'jpg' ? 'jpeg' : formatRaw;

  const body = {
    model: 'gpt-image-1',
    prompt,
    n: numOutputs,
    size: OPENAI_SIZE_BY_ASPECT[aspectRatio] || '1024x1024',
    output_format,
    background: transparent && output_format === 'png' ? 'transparent' : 'opaque',
    quality: 'high',
  };

  let upstream;
  try {
    upstream = await fetch(`https://${OPENAI_HOST}/v1/images/generations`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify(body),
    });
  } catch (err) {
    res.status(502).json({
      error: 'upstream_unreachable',
      message: err && err.message ? err.message : 'OpenAI is unreachable.',
    });
    return;
  }

  const data = await upstream.json().catch(() => ({}));
  if (!upstream.ok) {
    res.status(upstream.status).json({
      error: data?.error?.code || 'openai_error',
      detail: data?.error?.message || `OpenAI returned HTTP ${upstream.status}.`,
    });
    return;
  }

  const items = Array.isArray(data?.data) ? data.data : [];
  const urls = items
    .map((item) => {
      if (item?.url) return String(item.url);
      if (item?.b64_json) return `data:image/${output_format};base64,${item.b64_json}`;
      return '';
    })
    .filter((u) => !!u);

  if (!urls.length) {
    res.status(502).json({ error: 'openai_empty', detail: 'OpenAI returned no images.' });
    return;
  }
  res.status(200).json(syncPrediction('openai:gpt-image-1', urls));
}

async function callGeminiImage(token, payload, res) {
  const prompt = String(payload.prompt || '').trim();
  const image = typeof payload.image === 'string' && payload.image.length ? payload.image : '';

  const parts = [{ text: prompt }];
  // Optional reference image — Gemini supports inline image input
  // for image-to-image, encoded as inline_data with mimeType + data.
  if (image && image.startsWith('data:image/')) {
    const m = image.match(/^data:(image\/[a-z+.-]+);base64,(.+)$/i);
    if (m) {
      parts.push({ inline_data: { mime_type: m[1], data: m[2] } });
    }
  }

  const body = {
    contents: [{ parts }],
    generationConfig: {
      responseModalities: ['IMAGE', 'TEXT'],
    },
  };

  let upstream;
  try {
    upstream = await fetch(
      `https://${GEMINI_HOST}/v1beta/models/gemini-2.5-flash-image:generateContent?key=${encodeURIComponent(token)}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      },
    );
  } catch (err) {
    res.status(502).json({
      error: 'upstream_unreachable',
      message: err && err.message ? err.message : 'Gemini is unreachable.',
    });
    return;
  }

  const data = await upstream.json().catch(() => ({}));
  if (!upstream.ok) {
    res.status(upstream.status).json({
      error: data?.error?.status || 'gemini_error',
      detail: data?.error?.message || `Gemini returned HTTP ${upstream.status}.`,
    });
    return;
  }

  // Walk every candidate's parts and pull every inline image out.
  const candidates = Array.isArray(data?.candidates) ? data.candidates : [];
  const urls = [];
  for (const cand of candidates) {
    const cParts = cand?.content?.parts;
    if (!Array.isArray(cParts)) continue;
    for (const p of cParts) {
      const inline = p?.inlineData || p?.inline_data;
      if (inline && inline.data) {
        const mime = inline.mimeType || inline.mime_type || 'image/png';
        urls.push(`data:${mime};base64,${inline.data}`);
      }
    }
  }
  if (!urls.length) {
    res.status(502).json({ error: 'gemini_empty', detail: 'Gemini returned no image data.' });
    return;
  }
  res.status(200).json(syncPrediction('gemini:gemini-2.5-flash-image', urls));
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

  function pickHeaderToken(name) {
    const raw = req.headers[name];
    const v = Array.isArray(raw) ? raw[0] : raw;
    return typeof v === 'string' ? v.trim() : '';
  }
  const userReplicate = pickHeaderToken('x-user-replicate-token');
  const userOpenAI = pickHeaderToken('x-user-openai-token');
  const userGemini = pickHeaderToken('x-user-gemini-token');

  function resolveToken(provider) {
    if (provider === 'openai') {
      if (isPlausibleToken(userOpenAI)) return { token: userOpenAI, byok: true };
      if (config.openaiToken) return { token: config.openaiToken, byok: false };
      return { token: '', byok: false };
    }
    if (provider === 'gemini') {
      if (isPlausibleToken(userGemini)) return { token: userGemini, byok: true };
      if (config.geminiToken) return { token: config.geminiToken, byok: false };
      return { token: '', byok: false };
    }
    if (isPlausibleToken(userReplicate)) return { token: userReplicate, byok: true };
    if (config.replicateToken) return { token: config.replicateToken, byok: false };
    return { token: '', byok: false };
  }

  if (req.method === 'POST') {
    const body = typeof req.body === 'string' ? safeJsonParse(req.body) : req.body || {};
    const model = canonicaliseModel(String(body.model || 'gemini:gemini-2.5-flash-image'));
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

    const provider = detectProvider(model);
    if (config.providersEnabled && config.providersEnabled[provider] === false) {
      const friendly = provider === 'openai' ? 'OpenAI Direct'
        : provider === 'gemini' ? 'Gemini Direct'
        : 'Replicate';
      res.status(503).json({
        error: 'service_disabled',
        message: `${friendly} is switched OFF in the admin panel. Pick a different model or ask the admin to re-enable it.`,
      });
      return;
    }
    const { token, byok } = resolveToken(provider);
    if (!token) {
      res.status(503).json({
        error: 'service_not_configured',
        message: `${provider === 'openai' ? 'OpenAI' : provider === 'gemini' ? 'Gemini' : 'Replicate'} is offline. Add your own token in /settings, or ask the admin to configure one.`,
      });
      return;
    }
    if (byok) res.setHeader('X-Used-User-Token', '1');
    res.setHeader('X-Provider', provider);

    if (provider === 'openai') {
      await callOpenAIImage(token, body, res);
      return;
    }
    if (provider === 'gemini') {
      await callGeminiImage(token, body, res);
      return;
    }

    // Replicate (existing async flow).
    const input = buildReplicateInput(model, body);
    const url = `https://${REPLICATE_HOST}/v1/models/${model}/predictions`;
    await forwardJson(res, url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Token ${token}`,
      },
      body: JSON.stringify({ input }),
    });
    return;
  }

  // GET / DELETE only make sense for Replicate (sync providers return
  // a `sync_*` synthetic id, and the client never polls because the
  // response is already in a terminal state). If a synthetic id ever
  // sneaks in here, return 410 — it's already been delivered.
  if (req.method === 'GET' || req.method === 'DELETE') {
    const id = String(req.query?.id || '').trim();
    if (id.startsWith('sync_')) {
      res.status(410).json({ error: 'sync_prediction_finalized', detail: 'This prediction was synchronous and is no longer queryable.' });
      return;
    }
    if (!PREDICTION_ID_RE.test(id)) {
      res.status(400).json({ error: 'Invalid prediction id.' });
      return;
    }
    // GET / DELETE always go through Replicate (only async provider).
    if (config.providersEnabled && config.providersEnabled.replicate === false) {
      res.status(503).json({
        error: 'service_disabled',
        message: 'Replicate is switched OFF in the admin panel.',
      });
      return;
    }
    const { token } = resolveToken('replicate');
    if (!token) {
      res.status(503).json({
        error: 'service_not_configured',
        message: 'Replicate is offline. Add your own token in /settings, or ask the admin to configure one.',
      });
      return;
    }
    if (req.method === 'GET') {
      const url = `https://${REPLICATE_HOST}/v1/predictions/${id}`;
      await forwardJson(res, url, {
        method: 'GET',
        headers: { Authorization: `Token ${token}` },
      });
      return;
    }
    const url = `https://${REPLICATE_HOST}/v1/predictions/${id}/cancel`;
    await forwardJson(res, url, {
      method: 'POST',
      headers: { Authorization: `Token ${token}` },
    });
    return;
  }

  res.status(405).json({ error: `Method ${req.method} not allowed.` });
};
