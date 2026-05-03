// Vercel serverless function that proxies binary image-in / image-out
// requests to the HuggingFace Inference API. The HF Inference endpoint
// (api-inference.huggingface.co) does not return CORS headers for
// browser-direct calls, so the upscaler tool's Cloud mode forwards the
// raw image through this endpoint instead.
//
// Security:
//   * Only POST is accepted.
//   * Origin must match the Vercel deployment or local dev host.
//   * Only a small allowlist of HuggingFace model IDs can be targeted.
//   * The user's HF token rides on the Authorization header and is
//     forwarded unchanged. Vercel does not log function bodies by
//     default, and we never read or store the token here.
//   * Per-IP rate limit prevents abuse from a runaway browser.
//
// Limits:
//   * Vercel hobby caps request bodies at ~4.5 MB. The client warns
//     users before sending anything larger.
//   * We bound the upstream call at 55 s so the function stays under
//     Vercel's 60 s maxDuration ceiling.

const ALLOWED_MODELS = new Set([
  'caidas/swin2SR-classical-sr-x2-64',
  'caidas/swin2SR-classical-sr-x4-64',
]);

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

function isAllowedOrigin(origin) {
  if (!origin) return true;
  try {
    const u = new URL(origin);
    if (u.hostname === 'localhost' || u.hostname === '127.0.0.1') return true;
    if (u.hostname.endsWith('.vercel.app')) return true;
    if (u.hostname === 'csvtree.vercel.app' || u.hostname.endsWith('.csvtree.app')) return true;
  } catch {
    return false;
  }
  return false;
}

function readRawBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    req.on('data', (chunk) => chunks.push(chunk));
    req.on('end', () => resolve(Buffer.concat(chunks)));
    req.on('error', reject);
  });
}

async function handler(req, res) {
  const origin = req.headers.origin || '';
  if (isAllowedOrigin(origin)) {
    res.setHeader('Access-Control-Allow-Origin', origin || '*');
    res.setHeader('Vary', 'Origin');
    res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
    res.setHeader(
      'Access-Control-Allow-Headers',
      'Content-Type, Authorization, X-HF-Model, Accept',
    );
  }

  if (req.method === 'OPTIONS') {
    res.status(204).end();
    return;
  }

  if (req.method !== 'POST') {
    res.status(405).json({ error: 'Method not allowed. Use POST.' });
    return;
  }

  if (!isAllowedOrigin(origin)) {
    res.status(403).json({ error: 'Origin not allowed.' });
    return;
  }

  const ip =
    (req.headers['x-forwarded-for'] || '').split(',')[0].trim() ||
    req.socket?.remoteAddress ||
    'unknown';
  if (!checkRateLimit(ip)) {
    res.status(429).json({ error: 'Rate limit exceeded. Try again in a minute.' });
    return;
  }

  const model = req.headers['x-hf-model'];
  if (!model || typeof model !== 'string') {
    res.status(400).json({ error: 'Missing X-HF-Model header.' });
    return;
  }
  if (!ALLOWED_MODELS.has(model)) {
    res.status(403).json({ error: `Model ${model} is not in the proxy allowlist.` });
    return;
  }

  const auth = req.headers.authorization;
  if (!auth || !auth.toLowerCase().startsWith('bearer ')) {
    res.status(400).json({ error: 'Missing or malformed Authorization header.' });
    return;
  }

  let body;
  try {
    body = await readRawBody(req);
  } catch (err) {
    res.status(400).json({ error: `Failed to read request body: ${err.message}` });
    return;
  }
  if (!body.length) {
    res.status(400).json({ error: 'Empty request body.' });
    return;
  }

  const upstreamTimeoutMs = 55_000;
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), upstreamTimeoutMs);

  try {
    const upstream = await fetch(`https://api-inference.huggingface.co/models/${model}`, {
      method: 'POST',
      headers: {
        Authorization: auth,
        'Content-Type': req.headers['content-type'] || 'application/octet-stream',
        Accept: req.headers.accept || 'image/png',
      },
      body,
      signal: controller.signal,
    });

    res.status(upstream.status);
    const contentType = upstream.headers.get('content-type');
    if (contentType) res.setHeader('Content-Type', contentType);
    const estimated = upstream.headers.get('x-compute-time');
    if (estimated) res.setHeader('X-Compute-Time', estimated);

    const buf = Buffer.from(await upstream.arrayBuffer());
    res.send(buf);
  } catch (err) {
    const aborted = err.name === 'AbortError';
    res.status(aborted ? 504 : 502).json({
      error: aborted ? 'HuggingFace upstream timed out.' : `Proxy error: ${err.message}`,
    });
  } finally {
    clearTimeout(timeout);
  }
}

module.exports = handler;
module.exports.config = {
  api: {
    bodyParser: false,
  },
  maxDuration: 60,
};
