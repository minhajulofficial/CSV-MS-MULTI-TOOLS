// Vercel serverless function that proxies POST requests to AI providers
// whose APIs don't allow browser-direct calls because of missing CORS
// support (Cloudflare Workers AI, NVIDIA NIM as of May 2026).
//
// The proxy is intentionally minimal:
//   * Only POST is accepted.
//   * Only an explicit allowlist of upstream hosts can be targeted —
//     so a script kiddie can't turn this Vercel function into a
//     general-purpose CORS bypass for arbitrary URLs.
//   * The Origin header is verified against the deployment host so
//     other websites can't piggyback on this proxy from their pages.
//   * No request bodies are logged. The user's API token lives in the
//     Authorization header which is forwarded as-is and never written
//     anywhere.
//
// The user's API key never leaves their browser → this proxy → the
// upstream provider, end of journey. Vercel does not log function
// request bodies by default.

const ALLOWED_HOSTS = new Set([
  'api.cloudflare.com',
  'integrate.api.nvidia.com',
]);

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
  // Periodically prune the map so it doesn't grow unbounded across
  // long-lived instances.
  if (ipRequests.size > 1000) {
    for (const [k, v] of ipRequests) {
      const live = v.filter((t) => now - t < RATE_LIMIT_WINDOW_MS);
      if (live.length === 0) ipRequests.delete(k);
      else ipRequests.set(k, live);
    }
  }
  return true;
}

// The published Chrome Web Store extension is pinned to this ID via the
// `key` field in extension/public/manifest.json. Any chrome-extension://
// origin other than this one is rejected so the proxy can't be reused by
// a third-party extension to bypass CORS on the user's Cloudflare /
// NVIDIA quotas.
const ALLOWED_EXTENSION_IDS = new Set([
  'niohglhmciippohfdmfhipfbeelhmjdj',
  'lgdidhecincgdkbbaenhjlifmnofpeli',
]);

function isAllowedOrigin(origin) {
  if (!origin) return true; // Same-origin requests have no Origin header.
  // chrome-extension://<id> origins for our published extension. Browsers
  // include the protocol and hostname only (no path), so checking the
  // exact origin string against an allowlist is sufficient.
  if (origin.startsWith('chrome-extension://')) {
    const id = origin.slice('chrome-extension://'.length).replace(/\/$/, '');
    return ALLOWED_EXTENSION_IDS.has(id);
  }
  try {
    const u = new URL(origin);
    if (u.hostname === 'localhost' || u.hostname === '127.0.0.1') return true;
    if (u.hostname.endsWith('.vercel.app')) return true;
    // Custom production hostnames — adjust to match the live deployment.
    if (u.hostname === 'csvtree.vercel.app' || u.hostname.endsWith('.csvtree.app')) return true;
    if (u.hostname === 'csvtree.pro.bd' || u.hostname.endsWith('.csvtree.pro.bd')) return true;
  } catch {
    return false;
  }
  return false;
}

module.exports = async function handler(req, res) {
  // CORS for the SPA itself (which lives on the same origin in production
  // but on different ports during local dev with `npm start`).
  const origin = req.headers.origin || '';
  if (isAllowedOrigin(origin)) {
    res.setHeader('Access-Control-Allow-Origin', origin || '*');
    res.setHeader('Vary', 'Origin');
    res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization, X-Proxy-Url');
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

  const targetUrl = req.headers['x-proxy-url'];
  if (!targetUrl) {
    res.status(400).json({ error: 'Missing X-Proxy-Url header.' });
    return;
  }

  let parsed;
  try {
    parsed = new URL(targetUrl);
  } catch {
    res.status(400).json({ error: 'Invalid X-Proxy-Url.' });
    return;
  }
  if (parsed.protocol !== 'https:') {
    res.status(400).json({ error: 'Only https targets are allowed.' });
    return;
  }
  if (!ALLOWED_HOSTS.has(parsed.hostname)) {
    res.status(403).json({ error: `Host ${parsed.hostname} not in proxy allowlist.` });
    return;
  }

  // Forward the body and Authorization header straight through. Vercel
  // gives us req.body parsed for JSON, but for the upstream we want the
  // raw stringified payload so we can preserve any nuances.
  const body = typeof req.body === 'string' ? req.body : JSON.stringify(req.body || {});
  const headers = {
    'Content-Type': 'application/json',
  };
  if (req.headers.authorization) {
    headers.Authorization = req.headers.authorization;
  }

  // Generous upstream timeout so vision generations on Llama 4 Scout
  // (which can take 10-20s for high-detail prompts) don't get cut off.
  const upstreamTimeoutMs = 55_000;
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), upstreamTimeoutMs);

  try {
    const upstream = await fetch(targetUrl, {
      method: 'POST',
      headers,
      body,
      signal: controller.signal,
    });
    const text = await upstream.text();
    res.status(upstream.status);
    const contentType = upstream.headers.get('content-type');
    if (contentType) res.setHeader('Content-Type', contentType);
    res.send(text);
  } catch (err) {
    const aborted = err.name === 'AbortError';
    res.status(aborted ? 504 : 502).json({
      error: aborted ? 'Upstream timed out.' : `Proxy error: ${err.message}`,
    });
  } finally {
    clearTimeout(timeout);
  }
}
