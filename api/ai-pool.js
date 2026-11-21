// POST /api/ai-pool — server-side shared API pool.
//
// The browser NEVER holds a pool key. It sends { providerId, prompt,
// imageBase64?, mimeType?, maxTokens?, textMode? } with a Firebase ID
// token; this function picks a healthy pool key for the provider from
// Firestore `apiPoolKeys`, calls the provider server-side, and returns
// only the generated text.
//
// Pool keys are AES-256-GCM encrypted at rest (see ./_lib/poolCrypto.js).
// If POOL_KEY_SECRET is absent the pool is disabled and the caller gets
// code 'no-pool-key' / 'pool-disabled' so the client falls back to admin
// keys — never a plaintext key, never a key value in any response/log.
//
// Auth + Firestore access copy the proven pattern from
// api/adobe-tracker.js exactly: same ./_lib/firebaseAdmin import,
// same Bearer / ?idToken= / body.idToken extraction, same getDb().
//
// Provider request shapes mirror src/services/aiApi.js call* functions
// (same endpoints, models, payloads) — they were copied, not invented.
// Server-side calls go direct (no CORS proxy needed on the server).

const crypto = require('crypto');
const { getDb, verifyIdToken } = require('./_lib/firebaseAdmin');
const { decryptPoolKey, PoolDisabledError } = require('./_lib/poolCrypto');

const POOL_COLLECTION = 'apiPoolKeys';
const UPSTREAM_TIMEOUT_MS = 55_000; // just under the Vercel Hobby 60s cap
const MAX_POOL_KEYS_PER_REQUEST = 2;
const TRANSIENT_COOLDOWN_MS = 5 * 60 * 1000; // same as client KEY_REHAB_MS
const QUOTA_COOLDOWN_MS = 60 * 60 * 1000; // same as client QUOTA_REHAB_MS
const MAX_COOLDOWN_MS = 6 * 60 * 60 * 1000;

// In-memory per-IP rate limit (same shape as api/ai-proxy.js): 30/min.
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

// ── Provider registry (ids + modelIds copied from aiApi.js PROVIDERS) ──
// `kind` selects the request shape; `textOnly` drops the image like the
// client does for SambaNova / Cerebras / DeepSeek.
const PROVIDERS = {
  groq: { kind: 'openai', url: 'https://api.groq.com/openai/v1/chat/completions', model: 'qwen/qwen3.8-27b', maxTokensCap: 800 },
  mistral: { kind: 'openai', url: 'https://api.mistral.ai/v1/chat/completions', model: 'pixtral-12b-2409' },
  openai: { kind: 'openai', url: 'https://api.openai.com/v1/chat/completions', model: 'gpt-4o-mini' },
  openrouter: { kind: 'openai', url: 'https://openrouter.ai/api/v1/chat/completions', model: 'google/gemma-4-26b-a4b-it:free', referer: true },
  nvidia: { kind: 'openai', url: 'https://integrate.api.nvidia.com/v1/chat/completions', model: 'meta/llama-4-scout-17b-16e-instruct' },
  together: { kind: 'openai', url: 'https://api.together.xyz/v1/chat/completions', model: 'meta-llama/Llama-4-Scout-17B-16E-Instruct' },
  deepinfra: { kind: 'openai', url: 'https://deepinfra.com/v1/openai/chat/completions', model: 'meta-llama/Llama-4-Scout-17B-16E-Instruct' },
  sambanova: { kind: 'openai', url: 'https://api.sambanova.ai/v1/chat/completions', model: 'Meta-Llama-3.3-70B-Instruct', textOnly: true },
  cerebras: { kind: 'openai', url: 'https://api.cerebras.ai/v1/chat/completions', model: 'gpt-oss-120b', textOnly: true },
  deepseek: { kind: 'openai', url: 'https://api.deepseek.ai/v1/chat/completions', model: 'deepseek-chat', textOnly: true },
  xai: { kind: 'openai', url: 'https://api.x.ai/v1/chat/completions', model: 'grok-4.1-fast' },
  huggingface: { kind: 'openai', url: 'https://router.huggingface.co/v1/chat/completions', model: 'meta-llama/Llama-4-Scout-17B-16E-Instruct' },
  gemini: { kind: 'gemini', models: ['gemini-3.5-flash-lite', 'gemini-3.8-flash', 'gemini-3.1-flash-lite', 'gemini-2.5-flash'] },
  cloudflare: { kind: 'cloudflare', model: '@cf/meta/llama-4-scout-17b-16e-instruct' },
  cohere: { kind: 'cohere', model: 'command-a-vision-07-2025' },
  anthropic: { kind: 'anthropic', model: 'claude-haiku-4-5-20251001' },
};

const PROVIDER_IDS = Object.keys(PROVIDERS);

function sendJson(res, code, obj) {
  res.setHeader('Content-Type', 'application/json');
  res.status(code).end(JSON.stringify(obj));
}

function hasImage(imageBase64) {
  return typeof imageBase64 === 'string' && imageBase64.length > 32 && imageBase64 !== 'null';
}

function normaliseContent(content) {
  if (typeof content === 'string') return content;
  if (Array.isArray(content)) {
    return content
      .map((p) => {
        if (typeof p === 'string') return p;
        if (p && typeof p === 'object') {
          if (typeof p.text === 'string') return p.text;
          if (typeof p.content === 'string') return p.content;
        }
        return '';
      })
      .join('');
  }
  if (content && typeof content === 'object') {
    if (typeof content.text === 'string') return content.text;
    if (typeof content.content === 'string') return content.content;
  }
  return '';
}

// Fetch with a hard upstream timeout. Throws Error with `.status` when
// the provider answered with an HTTP error (message = provider's own
// human-readable reason, never key material).
async function timedFetchJson(url, options, fetchImpl) {
  const doFetch = fetchImpl || fetch;
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), UPSTREAM_TIMEOUT_MS);
  let res;
  try {
    res = await doFetch(url, { ...options, signal: ctrl.signal });
  } catch (e) {
    clearTimeout(timer);
    const err = new Error(e.name === 'AbortError' ? 'Provider timed out.' : `Provider request failed: ${e.message}`);
    err.status = 504;
    throw err;
  }
  clearTimeout(timer);
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const msg =
      data?.error?.message || data?.message || data?.error ||
      (Array.isArray(data?.errors) ? data.errors.map((e) => e.message || String(e)).join('; ') : '') ||
      `HTTP ${res.status}`;
    const err = new Error(String(msg).slice(0, 300));
    err.status = res.status;
    throw err;
  }
  return data;
}

// ── Per-provider callers (shapes copied from aiApi.js) ───────────────

async function callOpenAICompatible(def, apiKey, prompt, imageBase64, mimeType, opts, fetchImpl) {
  const useImage = hasImage(imageBase64) && !def.textOnly;
  const content = useImage
    ? [
        { type: 'text', text: prompt },
        { type: 'image_url', image_url: { url: `data:${mimeType || 'image/jpeg'};base64,${imageBase64}` } },
      ]
    : [{ type: 'text', text: prompt }];
  let maxTokens = (opts && Number(opts.maxTokens)) || 1024;
  if (def.maxTokensCap) maxTokens = Math.min(maxTokens, def.maxTokensCap);
  const headers = { 'Content-Type': 'application/json', Authorization: `Bearer ${apiKey}` };
  if (def.referer) {
    headers['HTTP-Referer'] = 'https://csvtree.pro.bd';
    headers['X-Title'] = 'CSV Tree';
  }
  const data = await timedFetchJson(
    def.url,
    {
      method: 'POST',
      headers,
      body: JSON.stringify({
        model: def.model,
        messages: [{ role: 'user', content }],
        temperature: 0.3,
        max_tokens: maxTokens,
      }),
    },
    fetchImpl
  );
  const text = normaliseContent(data.choices?.[0]?.message?.content);
  if (!text) throw new Error('Empty response from provider.');
  return text;
}

async function callGemini(apiKey, prompt, imageBase64, mimeType, opts, fetchImpl) {
  // Same model order as aiApi.js callGemini: -lite first (higher free
  // daily quota), 404/unsupported falls through to the next model,
  // 429/quota short-circuits (same key would fail on every model).
  const textMode = !!(opts && opts.textMode);
  const outTokens = (opts && Number(opts.maxTokens)) || 2048;
  const jsonMime = textMode ? {} : { responseMimeType: 'application/json' };
  const useImage = hasImage(imageBase64);
  let lastErr = null;
  for (const model of PROVIDERS.gemini.models) {
    const parts = [{ text: prompt }];
    if (useImage) parts.push({ inline_data: { mime_type: mimeType || 'image/jpeg', data: imageBase64 } });
    let data;
    try {
      data = await timedFetchJson(
        `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(apiKey)}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            contents: [{ parts }],
            generationConfig: { temperature: 0.3, maxOutputTokens: outTokens, ...jsonMime },
          }),
        },
        fetchImpl
      );
    } catch (e) {
      const msg = String(e.message || '');
      if (e.status === 429 || /quota|rate.?limit/i.test(msg)) throw e;
      if (e.status === 404 || /not found|deprecated|unsupported|not available|does not exist/i.test(msg)) {
        lastErr = e;
        continue;
      }
      throw e;
    }
    if (data.promptFeedback?.blockReason) {
      throw new Error(`Gemini blocked the request: ${data.promptFeedback.blockReason}`);
    }
    const candidate = data.candidates?.[0];
    if (!candidate) throw new Error('Gemini returned no candidates.');
    const text = candidate.content?.parts?.[0]?.text;
    if (!text) throw new Error('Gemini response was empty.');
    return text;
  }
  throw lastErr || new Error('Gemini: all known models returned errors.');
}

async function callCloudflare(apiKey, prompt, imageBase64, mimeType, opts, fetchImpl) {
  // Key format "ACCOUNT_ID:API_TOKEN" (same as aiApi.js callCloudflare).
  // Native /ai/run endpoint — the OpenAI-compatible one silently drops
  // image_url parts for this model.
  const sep = apiKey.indexOf(':');
  if (sep <= 0) throw new Error('Cloudflare key must be formatted as "ACCOUNT_ID:API_TOKEN".');
  const accountId = apiKey.slice(0, sep).trim();
  const token = apiKey.slice(sep + 1).trim();
  if (!accountId || !token) throw new Error('Cloudflare key must include both account id and token.');
  const useImage = hasImage(imageBase64);
  const content = useImage
    ? [
        { type: 'text', text: prompt },
        { type: 'image_url', image_url: { url: `data:${mimeType || 'image/jpeg'};base64,${imageBase64}` } },
      ]
    : [{ type: 'text', text: prompt }];
  const data = await timedFetchJson(
    `https://api.cloudflare.com/client/v4/accounts/${encodeURIComponent(accountId)}/ai/run/${PROVIDERS.cloudflare.model}`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({ messages: [{ role: 'user', content }], max_tokens: 1024, temperature: 0.3 }),
    },
    fetchImpl
  );
  if (data && data.success === false) {
    const cfErr = Array.isArray(data.errors) && data.errors.length
      ? data.errors.map((e) => e.message || String(e)).join('; ')
      : 'Cloudflare returned success: false.';
    throw new Error(cfErr);
  }
  const r = data.result || data;
  let text = '';
  if (typeof r.response === 'string') text = r.response;
  else if (r.response && typeof r.response === 'object') {
    try { text = JSON.stringify(r.response); } catch { text = ''; }
  }
  if (!text) text = normaliseContent(r.choices?.[0]?.message?.content);
  if (!text) text = normaliseContent(data.choices?.[0]?.message?.content);
  if (!text) throw new Error('Empty response from Cloudflare Workers AI.');
  return text;
}

async function callCohere(apiKey, prompt, imageBase64, mimeType, opts, fetchImpl) {
  // Cohere v2 chat. (Client always sends the image part; server-side we
  // omit it when there is no image, which is the same wire shape for
  // text-only calls.)
  const useImage = hasImage(imageBase64);
  const content = useImage
    ? [
        { type: 'text', text: prompt },
        { type: 'image_url', image_url: { url: `data:${mimeType || 'image/jpeg'};base64,${imageBase64}` } },
      ]
    : [{ type: 'text', text: prompt }];
  const data = await timedFetchJson(
    'https://api.cohere.com/v2/chat',
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${apiKey}` },
      body: JSON.stringify({ model: PROVIDERS.cohere.model, messages: [{ role: 'user', content }], temperature: 0.3 }),
    },
    fetchImpl
  );
  const text = normaliseContent(data.message?.content) || (typeof data.text === 'string' ? data.text : '');
  if (!text) throw new Error('Cohere returned empty response.');
  return text;
}

async function callClaude(apiKey, prompt, imageBase64, mimeType, opts, fetchImpl) {
  // Anthropic native Messages API (same as aiApi.js callClaude).
  const useImage = hasImage(imageBase64);
  const content = useImage
    ? [
        { type: 'text', text: prompt },
        { type: 'image', source: { type: 'base64', media_type: mimeType || 'image/jpeg', data: imageBase64 } },
      ]
    : [{ type: 'text', text: prompt }];
  const data = await timedFetchJson(
    'https://api.anthropic.com/v1/messages',
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-api-key': apiKey,
        'anthropic-version': '2023-06-01',
      },
      body: JSON.stringify({
        model: PROVIDERS.anthropic.model,
        max_tokens: (opts && Number(opts.maxTokens)) || 1024,
        messages: [{ role: 'user', content }],
      }),
    },
    fetchImpl
  );
  const text = normaliseContent(data.content);
  if (!text) throw new Error('Anthropic returned empty response.');
  return text;
}

// Single dispatch — same provider switch as aiApi.js callProvider.
async function callProvider(providerId, apiKey, prompt, imageBase64, mimeType, opts, fetchImpl) {
  const def = PROVIDERS[providerId];
  if (!def) {
    const err = new Error(`Unknown provider: ${providerId}`);
    err.code = 'unknown-provider';
    throw err;
  }
  switch (def.kind) {
    case 'gemini': return callGemini(apiKey, prompt, imageBase64, mimeType, opts, fetchImpl);
    case 'cloudflare': return callCloudflare(apiKey, prompt, imageBase64, mimeType, opts, fetchImpl);
    case 'cohere': return callCohere(apiKey, prompt, imageBase64, mimeType, opts, fetchImpl);
    case 'anthropic': return callClaude(apiKey, prompt, imageBase64, mimeType, opts, fetchImpl);
    default: return callOpenAICompatible(def, apiKey, prompt, imageBase64, mimeType, opts, fetchImpl);
  }
}

// ── Error classification (mirrors aiApi.js cooldownForError) ──────────
// Returns { cooldownMs, kind } — 'quota' = 1h, everything else 5 min.
// `status` is the HTTP status when the provider answered with one.
function classifyPoolError(err) {
  const msg = String((err && err.message) || '').toLowerCase();
  const status = err && err.status;
  if (
    /free_tier_requests|tokens.?per.?day|tpd|requests.?per.?day|rpd/.test(msg) ||
    /exceeded.*quota|quota.*exceeded|insufficient_quota/.test(msg) ||
    /billing|payment|account.*disabled/.test(msg)
  ) {
    return { cooldownMs: QUOTA_COOLDOWN_MS, kind: 'quota' };
  }
  if (status === 401 || status === 403 || /invalid|incorrect|unauthorized|forbidden/.test(msg)) {
    return { cooldownMs: TRANSIENT_COOLDOWN_MS, kind: 'auth' };
  }
  if (status === 429 || /rate.?limit|too.?many.?requests/.test(msg)) {
    return { cooldownMs: TRANSIENT_COOLDOWN_MS, kind: 'rate' };
  }
  return { cooldownMs: TRANSIENT_COOLDOWN_MS, kind: 'transient' };
}

// ── Pool key selection (pure — unit-tested) ────────────────────────────
// `docs` are plain { id, status, cooldownUntil, lastUsedAt, ... } rows.
// Healthy = no cooldown in the future AND not parked. A key whose
// cooldown has expired is eligible again even if its status still says
// 'cooling'/'unhealthy' — this mirrors the client-side isKeyEligible
// rehabilitation rule (aiApi.js), otherwise a cooled-down key could
// never return to service because no admin revive UI exists yet.
// 'disabled' (admin-parked) keys never revive on their own.
// Least-recently-used first (never-used keys first).
function isPoolKeyHealthy(doc, now) {
  if (!doc) return false;
  if (doc.status === 'disabled') return false;
  const until = Number(doc.cooldownUntil) || 0;
  if (until > now) return false;
  if (doc.status === 'active') return true;
  // Cooling/unhealthy with an expired cooldown: rehabilitated.
  if (doc.status === 'cooling' || doc.status === 'unhealthy') return true;
  return doc.status == null; // legacy docs without a status field
}

function selectHealthyPoolKey(docs, now) {
  const at = now || Date.now();
  const healthy = (Array.isArray(docs) ? docs : []).filter((d) => isPoolKeyHealthy(d, at));
  healthy.sort((a, b) => (Number(a.lastUsedAt) || 0) - (Number(b.lastUsedAt) || 0));
  return healthy[0] || null;
}

function cooldownPatchForError(err, now) {
  const { cooldownMs, kind } = classifyPoolError(err);
  const until = Math.min(now + cooldownMs, now + MAX_COOLDOWN_MS);
  return {
    status: kind === 'quota' ? 'unhealthy' : 'cooling',
    cooldownUntil: until,
    lastError: String((err && err.message) || 'Provider error').slice(0, 200),
    cooldownKind: kind,
  };
}

// ── Handler ───────────────────────────────────────────────────────────

async function handler(req, res, deps) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
  if (req.method === 'OPTIONS') {
    res.status(204).end();
    return;
  }
  if (req.method !== 'POST') {
    sendJson(res, 405, { ok: false, error: 'Method not allowed. Use POST.', code: 'bad-method' });
    return;
  }

  const ip =
    (req.headers['x-forwarded-for'] || '').split(',')[0].trim() ||
    req.socket?.remoteAddress ||
    'unknown';
  if (!checkRateLimit(ip)) {
    sendJson(res, 429, { ok: false, error: 'Rate limit exceeded. Try again in a minute.', code: 'rate-limited' });
    return;
  }

  // Auth — Firebase ID token (same shape as api/adobe-tracker.js).
  const header = String(req.headers.authorization || '');
  const bearer = header.toLowerCase().startsWith('bearer ') ? header.slice(7).trim() : '';
  const body = req.body && typeof req.body === 'object' ? req.body : {};
  const idToken = bearer || String(body.idToken || '') || String((req.query || {}).idToken || '');
  if (!idToken) {
    sendJson(res, 401, { ok: false, error: 'Sign in required.', code: 'unauthenticated' });
    return;
  }
  let uid = '';
  try {
    const decoded = await verifyIdToken(idToken);
    uid = decoded.uid || '';
  } catch {
    sendJson(res, 401, { ok: false, error: 'Invalid or expired session. Sign in again.', code: 'unauthenticated' });
    return;
  }
  if (!uid) {
    sendJson(res, 401, { ok: false, error: 'Sign in required.', code: 'unauthenticated' });
    return;
  }

  const providerId = String(body.providerId || '').trim();
  const prompt = typeof body.prompt === 'string' ? body.prompt : '';
  const imageBase64 = typeof body.imageBase64 === 'string' ? body.imageBase64 : null;
  const mimeType = typeof body.mimeType === 'string' ? body.mimeType : 'image/jpeg';
  const maxTokens = Math.min(Math.max(Number(body.maxTokens) || 1024, 128), 4096);
  const textMode = body.textMode === true;
  if (!PROVIDERS[providerId]) {
    sendJson(res, 400, { ok: false, error: `Unknown provider: ${providerId || '(missing)'}`, code: 'unknown-provider' });
    return;
  }
  if (!prompt.trim() || prompt.length > 20000) {
    sendJson(res, 400, { ok: false, error: 'prompt is required (max 20000 chars).', code: 'bad-request' });
    return;
  }

  const db = (deps && deps.db) || getDb();
  const fetchImpl = (deps && deps.fetchImpl) || undefined;
  const FieldValue =
    (deps && deps.FieldValue) ||
    // eslint-disable-next-line global-require
    require('firebase-admin').firestore.FieldValue;

  // Pool disabled without the encryption secret — fail safe, client
  // falls back to admin keys. (decryptPoolKey throws PoolDisabledError.)
  try {
    if (!process.env.POOL_KEY_SECRET) throw new PoolDisabledError();
  } catch (e) {
    if (e && e.code === 'POOL_DISABLED') {
      sendJson(res, 503, { ok: false, error: 'Shared pool is not configured.', code: 'pool-disabled' });
      return;
    }
    throw e;
  }

  // Best-effort guard: never serve a provider the admin disabled.
  // A settings read failure fails open (the client already checked).
  try {
    const settingsSnap = await db.collection('settings').doc('app').get();
    if (settingsSnap.exists) {
      const aiProviders = (settingsSnap.data() || {}).aiProviders;
      if (aiProviders && aiProviders[providerId] === false) {
        sendJson(res, 403, { ok: false, error: 'This provider is disabled by the admin.', code: 'provider-disabled' });
        return;
      }
    }
  } catch {
    /* fail open */
  }

  let poolDocs;
  try {
    const snap = await db.collection(POOL_COLLECTION).where('providerId', '==', providerId).get();
    poolDocs = snap.docs.map((d) => ({ id: d.id, ...(d.data() || {}), ref: d.ref }));
  } catch (e) {
    sendJson(res, 503, { ok: false, error: 'Pool store unavailable. Try again shortly.', code: 'pool-unavailable' });
    return;
  }

  const now = Date.now();
  let lastErr = null;
  let tried = 0;
  // Work on a copy: each failed key is cooled down and removed from
  // the candidate list, then the next healthiest key is tried.
  let candidates = poolDocs.slice();
  while (tried < MAX_POOL_KEYS_PER_REQUEST) {
    const keyDoc = selectHealthyPoolKey(candidates, now);
    if (!keyDoc) break;
    tried += 1;
    let keyValue;
    try {
      keyValue = decryptPoolKey(String(keyDoc.keyEnc || ''));
    } catch {
      // Corrupt/undecryptable entry: park it so it is never retried.
      try {
        await keyDoc.ref.update({
          status: 'unhealthy',
          cooldownUntil: now + QUOTA_COOLDOWN_MS,
          lastError: 'Stored key could not be decrypted.',
        });
      } catch { /* best-effort */ }
      candidates = candidates.filter((d) => d.id !== keyDoc.id);
      lastErr = new Error('A pool key could not be decrypted.');
      continue;
    }
    try {
      const text = await callProvider(
        providerId,
        keyValue,
        prompt,
        imageBase64,
        mimeType,
        { maxTokens, textMode },
        fetchImpl
      );
      // Success: rehabilitate the key, record usage. Key value is
      // never included in any response or log.
      try {
        await keyDoc.ref.update({
          status: 'active',
          cooldownUntil: null,
          lastUsedAt: now,
          uses: FieldValue.increment(1),
          successes: FieldValue.increment(1),
          lastError: null,
        });
      } catch { /* usage accounting is best-effort */ }
      sendJson(res, 200, { ok: true, text, provider: providerId, fallback: true });
      return;
    } catch (err) {
      lastErr = err;
      // Mark this key cooling down (same rules as the client) and try
      // the next pool key. `failures` counts attempts, not users.
      try {
        await keyDoc.ref.update({
          ...cooldownPatchForError(err, now),
          failures: FieldValue.increment(1),
          lastUsedAt: now,
        });
      } catch { /* best-effort */ }
      candidates = candidates.filter((d) => d.id !== keyDoc.id);
    }
  }

  if (tried === 0) {
    sendJson(res, 503, {
      ok: false,
      error: 'No healthy pool key is available for this provider right now.',
      code: 'no-pool-key',
    });
    return;
  }
  sendJson(res, 502, {
    ok: false,
    error: (lastErr && lastErr.message) || 'Pool provider failed.',
    code: 'pool-failed',
  });
}

module.exports = handler;
module.exports.callProvider = callProvider;
module.exports.classifyPoolError = classifyPoolError;
module.exports.selectHealthyPoolKey = selectHealthyPoolKey;
module.exports.isPoolKeyHealthy = isPoolKeyHealthy;
module.exports.cooldownPatchForError = cooldownPatchForError;
module.exports.PROVIDER_IDS = PROVIDER_IDS;
module.exports.POOL_COLLECTION = POOL_COLLECTION;
