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
//   * No request bodies are logged. The user's Replicate token lives
//     in the Authorization header which is forwarded as-is and never
//     written anywhere.
//
// The user's Replicate token never leaves their browser → this proxy →
// Replicate, end of journey. Vercel does not log function request
// bodies by default.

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

// Whitelist of Replicate models we'll allow callers to invoke through
// this proxy. Refusing arbitrary model strings keeps the function from
// being abused as a generic Replicate proxy and pins us to models that
// match the upscale-tool input schema (image / scale / face_enhance).
const ALLOWED_MODELS = new Set([
  // Real-ESRGAN x4plus + GFPGAN face restore. The same model the Colab
  // the user wants parity with uses (`RealESRGAN_x4plus.pth` in their
  // notebook). New models require an entry both here and in
  // `src/services/replicateUpscale.js` REPLICATE_MODELS.
  'nightmareai/real-esrgan',
]);

const REPLICATE_HOST = 'api.replicate.com';
const PREDICTION_ID_RE = /^[a-z0-9]{10,40}$/i;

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

  const auth = req.headers.authorization || '';
  // Replicate accepts both `Token <key>` and `Bearer <key>`. Anything
  // else is almost certainly a misconfiguration on the client side.
  if (!auth || !/^(Token|Bearer)\s+\S+/i.test(auth)) {
    res.status(401).json({
      error: 'Missing Authorization header. Pass your Replicate API token as `Authorization: Token r8_...`.',
    });
    return;
  }

  const ip =
    (req.headers['x-forwarded-for'] || '').split(',')[0].trim() ||
    (req.socket && req.socket.remoteAddress) ||
    'unknown';
  if (!checkRateLimit(ip)) {
    res.status(429).json({ error: 'Rate limit exceeded. Try again in a minute.' });
    return;
  }

  // ---- POST: start a prediction --------------------------------------
  if (req.method === 'POST') {
    const body = typeof req.body === 'string' ? safeJsonParse(req.body) : req.body || {};
    const model = String(body.model || 'nightmareai/real-esrgan');
    if (!ALLOWED_MODELS.has(model)) {
      res.status(400).json({ error: `Model "${model}" is not in the proxy allowlist.` });
      return;
    }
    const image = body.image;
    if (!image || typeof image !== 'string') {
      res.status(400).json({ error: 'Missing `image` (data URI or https URL).' });
      return;
    }
    // Sanity-check the image input. Either an `https://…` URL or a
    // `data:image/…;base64,…` URI is acceptable; anything else is
    // probably an accidental file path that would just hang Replicate.
    if (!/^https:\/\//i.test(image) && !/^data:image\/[a-z+.-]+;base64,/.test(image)) {
      res.status(400).json({ error: 'Image must be an https URL or a data:image/...;base64 URI.' });
      return;
    }

    const scale = Number(body.scale);
    const safeScale = Number.isFinite(scale) ? Math.max(2, Math.min(10, Math.round(scale))) : 4;
    const faceEnhance = !!body.face_enhance;

    // Build per-model input. Real-ESRGAN takes `image`/`scale`/
    // `face_enhance`. Once we add models with different schemas, branch
    // on `model` here.
    const input = {
      image,
      scale: safeScale,
      face_enhance: faceEnhance,
    };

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

  // ---- GET: poll a prediction's status ------------------------------
  if (req.method === 'GET') {
    const id = req.query && req.query.id;
    if (!id || typeof id !== 'string' || !PREDICTION_ID_RE.test(id)) {
      res.status(400).json({ error: 'Missing or invalid `id` query param.' });
      return;
    }
    const url = `https://${REPLICATE_HOST}/v1/predictions/${id}`;
    await forwardJson(res, url, {
      method: 'GET',
      headers: { Authorization: auth },
    });
    return;
  }

  // ---- DELETE: cancel a running prediction --------------------------
  if (req.method === 'DELETE') {
    const id = req.query && req.query.id;
    if (!id || typeof id !== 'string' || !PREDICTION_ID_RE.test(id)) {
      res.status(400).json({ error: 'Missing or invalid `id` query param.' });
      return;
    }
    const url = `https://${REPLICATE_HOST}/v1/predictions/${id}/cancel`;
    await forwardJson(res, url, {
      method: 'POST',
      headers: { Authorization: auth },
    });
    return;
  }

  res.status(405).json({ error: 'Method not allowed. Use POST, GET, or DELETE.' });
};

function safeJsonParse(s) {
  try { return JSON.parse(s); } catch { return {}; }
}
