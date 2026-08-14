// Vercel serverless function that relays upscaler requests to the PixelBoost
// backend while injecting the shared abuse-protection token server-side.
//
// Why this exists:
//   * The PixelBoost backend can require a shared token
//     (PIXELBOOST_SHARED_TOKEN on Render). If we baked that token into the
//     React bundle it would be visible to anyone who reads the JS — useless
//     as protection. Putting it here keeps it out of the browser entirely.
//   * Same-origin calls (/api/upscale-proxy) also dodge CORS and let the
//     Cloudflare/edge layer cache the heavy responses.
//
// Behaviour:
//   * Only the exact PixelBoost paths are relayed — a caller cannot turn
//     this function into a general-purpose open proxy.
//   * Origin is checked against the deployment/indexed extension hosts (same
//     allowlist as ai-proxy.js).
//   * Hobby-tier Vercel functions cap request bodies (~4.5 MB), so images
//     larger than 4 MB are rejected here with a clear message. (The site
//     recommends the on-device engine for those.)
//
// Required env (Vercel dashboard):
//   PIXELBOOST_TOKEN — must match PIXELBOOST_SHARED_TOKEN on the backend.
//   PIXELBOOST_BACKEND_URL — optional; defaults to the production service.

const UPSTREAM =
  process.env.PIXELBOOST_BACKEND_URL || 'https://pixelboost-backend-q659.onrender.com';
const TOKEN = process.env.PIXELBOOST_TOKEN || '';
const MAX_BODY_BYTES = 4 * 1024 * 1024;

const ALLOWED_PATH_RE = /^\/(upscale|upscale-bulk|jobs\/upscale-ai|jobs\/[0-9a-f]+(\/result)?)\/?$/;

const ALLOWED_EXTENSION_IDS = new Set([
  'niohglhmciippohfdmfhipfbeelhmjdj',
  'lgdidhecincgdkbbaenhjlifmnofpeli',
]);

function isAllowedOrigin(origin) {
  if (!origin) return true;
  // Sandboxed iframes, some privacy tools and non-browser clients send the
  // literal string "null" instead of omitting the header. Treat it like an
  // absent origin — the shared-token injection is the real protection here,
  // the origin check is only defense-in-depth against page hotlinking.
  if (origin === 'null') return true;
  if (origin.startsWith('chrome-extension://')) {
    const id = origin.slice('chrome-extension://'.length).replace(/\/$/, '');
    return ALLOWED_EXTENSION_IDS.has(id);
  }
  try {
    const u = new URL(origin);
    if (u.hostname === 'localhost' || u.hostname === '127.0.0.1') return true;
    if (u.hostname.endsWith('.vercel.app')) return true;
    if (u.hostname === 'csvtree.vercel.app' || u.hostname.endsWith('.csvtree.app')) return true;
    if (u.hostname === 'csvtree.pro.bd' || u.hostname.endsWith('.csvtree.pro.bd')) return true;
  } catch {
    return false;
  }
  return false;
}

function setCors(res, origin) {
  if (origin) {
    res.setHeader('Access-Control-Allow-Origin', origin);
    res.setHeader('Vary', 'Origin');
  } else {
    res.setHeader('Access-Control-Allow-Origin', '*');
  }
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
}

module.exports = async function handler(req, res) {
  const origin = req.headers.origin || '';
  if (isAllowedOrigin(origin)) setCors(res, origin);

  if (req.method === 'OPTIONS') {
    res.status(204).end();
    return;
  }
  if (req.method !== 'GET' && req.method !== 'POST') {
    res.status(405).json({ error: 'Method not allowed.' });
    return;
  }
  if (!isAllowedOrigin(origin)) {
    res.status(403).json({ error: 'Origin not allowed.' });
    return;
  }

  // The frontend sets X-Proxy-Path to the exact backend route it wants.
  const rawPath = (req.headers['x-proxy-path'] || '').split('?')[0];
  const query = (req.url || '').includes('?') ? (req.url || '').split('?')[1] : '';
  const path = rawPath || '/';
  if (!ALLOWED_PATH_RE.test(path)) {
    res.status(404).json({ error: 'Unknown PixelBoost route.' });
    return;
  }

  let body = null;
  if (req.method === 'POST') {
    const declared = Number(req.headers['content-length'] || 0);
    if (declared > MAX_BODY_BYTES) {
      res.status(413).json({
        error: `File too large for the free proxy (${Math.round(declared / 1024 / 1024)} MB > 4 MB). Pick a smaller image or use the on-device engine — it never uploads anything.`,
      });
      return;
    }
    const chunks = [];
    for await (const chunk of req) chunks.push(chunk);
    body = Buffer.concat(chunks);
    if (body.length > MAX_BODY_BYTES) {
      res.status(413).json({
        error: 'File too large for the free proxy (max 4 MB). Use the on-device engine for bigger images.',
      });
      return;
    }
  }

  const upstreamUrl = `${UPSTREAM}${path}${query ? `?${query}` : ''}`;
  const headers = {};
  if (req.method === 'POST' && req.headers['content-type']) {
    headers['Content-Type'] = req.headers['content-type'];
  }
  if (TOKEN) headers['X-PixelBoost-Token'] = TOKEN;

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 60_000);
  try {
    const upstream = await fetch(upstreamUrl, {
      method: req.method,
      headers,
      body: body || undefined,
      signal: controller.signal,
    });
    const data = Buffer.from(await upstream.arrayBuffer());
    res.status(upstream.status);
    const contentType = upstream.headers.get('content-type');
    if (contentType) res.setHeader('Content-Type', contentType);
    for (const h of ['content-disposition', 'content-length', 'x-pixelboost-mode', 'x-pixelboost-cache', 'x-pixelboost-succeeded', 'x-pixelboost-failed', 'x-pixelboost-job-id']) {
      const v = upstream.headers.get(h);
      if (v) res.setHeader(h, v);
    }
    res.send(data);
  } catch (err) {
    const aborted = err.name === 'AbortError';
    res.status(aborted ? 504 : 502).json({
      error: aborted ? 'Upscaler backend timed out.' : `Proxy error: ${err.message}`,
    });
  } finally {
    clearTimeout(timeout);
  }
};