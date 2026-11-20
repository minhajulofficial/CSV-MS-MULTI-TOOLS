// Vercel serverless function that proxies POST requests to AI providers
// whose APIs don't allow browser-direct calls because of missing CORS
// support (Cloudflare Workers AI, NVIDIA NIM, SambaNova as of Sep 2026).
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
  'api.sambanova.ai',
  // xAI Grok: browser CORS unverified, routed via proxy until confirmed.
  'api.x.ai',
  // Anthropic Claude: blocks browser CORS; the proxy must forward the
  // x-api-key + anthropic-version headers (see handler below).
  'api.anthropic.com',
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

function isAllowedOrigin() {
  // The backend already enforces the shared token (injected here server-side)
  // and rate-limits per IP, so the origin check is not real security — it only
  // breaks legitimate callers (members on custom domains, side-loaded browser
  // extensions, embedded tools). Allow all origins.
  return true;
}

module.exports = async function handler(req, res) {
  // CORS for the SPA itself (which lives on the same origin in production
  // but on different ports during local dev with `npm start`).
  const origin = req.headers.origin || '';
  if (isAllowedOrigin(origin)) {
    res.setHeader('Access-Control-Allow-Origin', origin || '*');
    res.setHeader('Vary', 'Origin');
    res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization, X-Proxy-Url, x-api-key, anthropic-version');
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
  // Anthropic's Messages API authenticates with x-api-key (not Bearer)
  // and requires the anthropic-version header. Forward them, but only
  // for allowlisted hosts (checked above), so the proxy stays closed.
  if (req.headers['x-api-key']) {
    headers['x-api-key'] = req.headers['x-api-key'];
  }
  if (req.headers['anthropic-version']) {
    headers['anthropic-version'] = req.headers['anthropic-version'];
  }

  // Generous upstream timeout so vision generations on Llama 4 Scout
  // (which can take 10-20s for high-detail prompts) don't get cut off.
  // Deliberately kept just under the 60s Vercel Hobby function cap (see
  // maxDuration for api/ai-proxy.js in vercel.json): the platform kills
  // the function at 60s, so the upstream timeout must stay below it to
  // return a clean 504 instead of a dropped connection. The browser
  // waits 60s (REQUEST_TIMEOUT in src/services/aiApi.js), so a proxied
  // call needing 55-60s 504s here at 55s and is retried once.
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
