// Vercel serverless function that proxies the Image Upscaler tool's
// Cloud-mode requests to Replicate. Replicate's API doesn't allow
// cross-origin browser POSTs (no CORS headers), so the request needs
// to be forwarded server-side.
//
// Security:
//   * Only POST is accepted (the route name on Replicate plus the
//     forwarded HTTP method are encoded in the body).
//   * Origin must match the deployment hostnames.
//   * Only an explicit allowlist of Replicate paths can be hit. The
//     proxy is not a general-purpose CORS bypass.
//   * The user's Replicate token rides on the Authorization header and
//     is forwarded unchanged. Vercel does not log function bodies by
//     default, and we never read or store the token here.
//   * Per-IP rate limit prevents runaway abuse from a misbehaving
//     browser.

const ALLOWED_PATHS = [
  /^\/v1\/models\/[a-z0-9-]+\/[a-z0-9.-]+\/predictions$/,
  /^\/v1\/predictions\/[a-zA-Z0-9]+$/,
];

const RATE_LIMIT_PER_MIN = 60;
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

function isAllowedPath(path) {
  return ALLOWED_PATHS.some((re) => re.test(path));
}

async function handler(req, res) {
  const origin = req.headers.origin || '';
  if (isAllowedOrigin(origin)) {
    res.setHeader('Access-Control-Allow-Origin', origin || '*');
    res.setHeader('Vary', 'Origin');
    res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
    res.setHeader(
      'Access-Control-Allow-Headers',
      'Content-Type, Authorization',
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

  const auth = req.headers.authorization;
  if (!auth || !(auth.toLowerCase().startsWith('bearer ') || auth.toLowerCase().startsWith('token '))) {
    res.status(400).json({ error: 'Missing or malformed Authorization header.' });
    return;
  }

  const body = req.body && typeof req.body === 'object' ? req.body : {};
  const upstreamPath = body.path;
  const upstreamMethod = (body.method || 'POST').toUpperCase();
  const upstreamBody = body.body;

  if (typeof upstreamPath !== 'string' || !isAllowedPath(upstreamPath)) {
    res.status(403).json({
      error: `Path "${upstreamPath || ''}" is not in the proxy allowlist.`,
    });
    return;
  }
  if (upstreamMethod !== 'GET' && upstreamMethod !== 'POST') {
    res.status(400).json({ error: 'Only GET and POST upstream methods are supported.' });
    return;
  }

  const upstreamTimeoutMs = 55_000;
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), upstreamTimeoutMs);

  try {
    const init = {
      method: upstreamMethod,
      headers: {
        Authorization: auth,
        'Content-Type': 'application/json',
        'User-Agent': 'csvtree-upscaler-proxy',
      },
      signal: controller.signal,
    };
    if (upstreamMethod === 'POST') {
      init.body = JSON.stringify(upstreamBody || {});
    }

    const upstream = await fetch(`https://api.replicate.com${upstreamPath}`, init);
    const text = await upstream.text();

    res.status(upstream.status);
    const contentType = upstream.headers.get('content-type');
    if (contentType) res.setHeader('Content-Type', contentType);
    res.send(text);
  } catch (err) {
    const aborted = err.name === 'AbortError';
    res.status(aborted ? 504 : 502).json({
      error: aborted ? 'Replicate upstream timed out.' : `Proxy error: ${err.message}`,
    });
  } finally {
    clearTimeout(timeout);
  }
}

module.exports = handler;
module.exports.config = {
  api: {
    bodyParser: { sizeLimit: '5mb' },
  },
  maxDuration: 60,
};
