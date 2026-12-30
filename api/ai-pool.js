// POST /api/ai-pool — server-side shared API pool (seven ops, one function).
//
// The Hobby plan allows at most 12 Serverless Functions per deployment,
// so the pool endpoints live here behind one function and are
// routed by `?op=` (see vercel.json rewrites, which keep the public
// URLs /api/pool-contribute and /api/onboarding-complete working):
//   op=<none>      execute: pick a healthy pool key, call the provider
//                  server-side, return only the generated text.
//   op=contribute  store a user's own key (encrypted) in the pool.
//   op=complete    verify API onboarding server-side, grant the
//                  completion credit bonus exactly once.
//   op=backfill    admin-only: copy every key in the users/{uid}.apiKeys
//                  mirrors into the pool (vault backfill).
//   op=tts         TTS for Cartoon Story Maker voice (Gemini + Azure
//                  Speech): pick a healthy pooled key for the provider,
//                  call TTS server-side (switching pooled keys on
//                  quota/auth failure), return only audio (base64).
//                  With providerId 'azure' + keyValue it instead relays
//                  the caller's OWN Azure key (verify-and-discard: never
//                  stored/logged) so own-key voice needs no browser CORS.
//   op=pool-count  healthy/total pooled-key counts for a provider
//                  (counts only — never key values), for honest UI.
//   op=verify      live-verify ONE key against its provider (used by
//                  the client for proxied providers whose browser
//                  calls are CORS-blocked). Verify-and-discard: the key
//                  is never stored, never logged, never echoed back.
//   op=trial-eligibility may the client show the trial nav/CTA?
//                  (server decision, no claim; see ./_lib/redeemTrial.js).
//   op=trial-claim claim the admin-configured free trial once, new
//                  users only — never anyone who ever held a paid/Pro/
//                  trial plan (server-side grant; see ./_lib/redeemTrial.js).
//   op=redeem      redeem a code for a plan grant (server-side,
//                  rate-limited, generic errors).
//   op=admin-codes redeem-code management + trial reset (role-checked:
//                  create/reveal/enable/delete = Super Admin only).
//
// The browser NEVER holds a pool key. It sends { providerId, prompt,
// imageBase64?, mimeType?, maxTokens?, textMode? } (or, for op=tts,
// { providerId, text, voice, style }) with a Firebase ID token; this function
// picks a healthy pool key for the provider from Firestore
// `apiPoolKeys`, calls the provider server-side, and returns only the
// generated text / audio.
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

const { getDb, verifyIdToken } = require('./_lib/firebaseAdmin');
const { decryptPoolKey, encryptPoolKey, hashPoolKey, PoolDisabledError } = require('./_lib/poolCrypto');
const { resolveAdminRole, isSuperAdminEmail } = require('./_lib/adminRoles');
const { trialEligibilityHandler, trialClaimHandler, redeemHandler, adminCodesHandler } = require('./_lib/redeemTrial');

const POOL_COLLECTION = 'apiPoolKeys';
const DEFAULT_REQUIRED_KEYS = 1; // when settings.apiOnboarding omits it
// Super Admin email is hardcoded in ./_lib/adminRoles.js; regular
// Admins are admins/{email} docs. (The old ADMIN_EMAIL env override
// is retired so the Super Admin can never be swapped via config.)

// Provider ids + documented key prefixes, copied from aiApi.js
// PROVIDERS. Empty prefix = no prefix check for that provider.
const KNOWN_PROVIDERS = {
  cloudflare: '',
  groq: 'gsk_',
  gemini: 'AIza',
  mistral: '',
  openrouter: 'sk-or-',
  azure: '',
  sambanova: '',
  cerebras: 'csk-',
  openai: 'sk-',
  nvidia: 'nvapi-',
  cohere: '',
  together: '',
  deepinfra: '',
  xai: 'xai-',
  anthropic: 'sk-ant-',
  huggingface: 'hf_',
  deepseek: 'sk-',
};

// Parse a stored Azure Speech composite value "REGION:KEY" (mirrors
// aiApi.js parseAzureKeyValue — keep the two in sync). The region
// selects the endpoint https://{region}.tts.speech.microsoft.com.
function parseAzureKeyValue(keyValue) {
  const v = String(keyValue || '').trim();
  const i = v.indexOf(':');
  if (i <= 0) return null;
  const region = v.slice(0, i).trim().toLowerCase();
  const key = v.slice(i + 1).trim();
  if (!/^[a-z][a-z0-9]{2,30}$/.test(region)) return null;
  if (!/^[A-Za-z0-9_-]{32,128}$/.test(key)) return null;
  return { region, key };
}

// Pure + unit-tested: is this key value plausibly shaped for the provider?
// Only the documented prefix is checked (providers with no documented
// prefix accept any non-empty string). Cloudflare keys are
// "ACCOUNT_ID:API_TOKEN" and carry no fixed prefix. Azure Speech keys
// are "REGION:KEY" and must parse as such — a bare Azure key without
// its region can never be called, so it must never enter the pool.
function keyShapeOk(providerId, keyValue) {
  if (typeof keyValue !== 'string' || !keyValue.trim()) return false;
  const prefix = KNOWN_PROVIDERS[providerId];
  if (prefix === undefined) return false; // unknown provider
  if (providerId === 'azure') return !!parseAzureKeyValue(keyValue);
  if (!prefix) return true;
  return keyValue.trim().startsWith(prefix);
}

function poolDocId(providerId, keyHash) {
  return `${providerId}_${keyHash}`;
}

// Count saved keys per provider from the Firestore mirror.
// Pure + unit-tested. `apiKeys` shape: { [providerId]: [{id, value, ...}] }.
// Only array lengths are counted — values are never touched.
function countKeysPerProvider(apiKeys) {
  const counts = {};
  if (!apiKeys || typeof apiKeys !== 'object') return counts;
  for (const [providerId, list] of Object.entries(apiKeys)) {
    if (Array.isArray(list)) counts[providerId] = list.length;
  }
  return counts;
}

// Count VERIFIED keys per provider from the Firestore mirror.
// Pure + unit-tested. Same rule as the client's verifiedKeyCounts()
// (apiOnboarding.js): a key counts when a live probe passed it
// (verified === 'verified') OR it has a successful generation on record
// (lastUsed > 0 — legacy keys that work but were never probed). Only
// entry fields are read — values are never touched. This is what the
// quest claim counts, so a dead key can never earn the bonus.
function countVerifiedKeysPerProvider(apiKeys) {
  const counts = {};
  if (!apiKeys || typeof apiKeys !== 'object') return counts;
  for (const [providerId, list] of Object.entries(apiKeys)) {
    if (!Array.isArray(list)) continue;
    let n = 0;
    for (const entry of list) {
      if (!entry || typeof entry !== 'object') continue;
      if (entry.verified === 'verified' || Number(entry.lastUsed) > 0) n += 1;
    }
    counts[providerId] = n;
  }
  return counts;
}

// Pure + unit-tested completeness check.
// `settings` = { enabled, requiredKeysPerProvider, completionBonusCredits, apiMode }
// `enabledProviders` = [providerId, ...] from settings/app.aiProviders,
// already filtered to KNOWN_PROVIDERS by completeHandler (PLAN4) — a
// stale toggle for a removed provider must never reach this list.
// `keyCounts` = { [providerId]: n } from countKeysPerProvider()
// `alreadyComplete` / `bonusGranted` = the user's stored flags.
function computeOnboardingStatus({ settings, enabledProviders, keyCounts, alreadyComplete, bonusGranted, apifyRequired, apifyHave }) {
  const onboarding = (settings && settings.apiOnboarding) || {};
  const enabled = onboarding.enabled !== false && settings.apiMode !== 3;
  // NO Included-API bypass (user decision 2026-12-27: every non-admin
  // must complete the API Hub task). Included API only governs pool
  // access AFTER completion; it never completes the quest by itself.
  // The old special case returned complete without writing the flag,
  // permanently locking Included-API users behind the tool gate.
  if (!enabled) {
    return { complete: false, reason: 'disabled', missing: {}, bonus: 0 };
  }
  const required = Math.min(Math.max(Number(onboarding.requiredKeysPerProvider) || DEFAULT_REQUIRED_KEYS, 1), 3);
  const bonus = Math.max(0, Number(onboarding.completionBonusCredits) || 0);
  const missing = {};
  for (const providerId of enabledProviders || []) {
    const have = Number((keyCounts && keyCounts[providerId]) || 0);
    if (have < required) missing[providerId] = required - have;
  }
  // Apify service step (PLAN2 §9.4): the Adobe Tracker token is a
  // separate, non-pooled service token stored AES-encrypted at
  // users/{uid}.trackerKeys.apifyEnc (legacy plaintext trackerKeys.apify
  // still honoured). When BYO is allowed for this user's
  // plan the step is required and counts exactly like a provider key
  // (presence + length only — the server does NOT call Apify to
  // validate the token, the same trust level as provider keys, which
  // are not live-validated at claim time either). The value is never
  // logged or returned — only the missing count.
  if (apifyRequired && !apifyHave) missing.apify = 1;
  const complete = Object.keys(missing).length === 0;
  return { complete, missing, bonus, alreadyComplete: !!alreadyComplete, bonusGranted: !!bonusGranted };
}
// Pure + unit-tested: what a completion claim must write, given the
// stored user doc. 'grant' = first completion (flag + bonus once).
// 'repair' = bonus already granted but completion flag missing (the
// old included-API bug / partial writes) — write the flag only, never
// grant the bonus twice. 'already' = flag + bonus both present.
function planCompletionWrite(data, bonus) {
  const d = data || {};
  const complete = d.apiOnboardingComplete === true;
  const granted = d.apiOnboardingBonusGranted === true;
  if (granted && complete) return { action: 'already', amount: 0, already: true };
  if (granted && !complete) return { action: 'repair', amount: 0, already: true, repaired: true };
  return { action: 'grant', amount: Math.max(0, Number(bonus) || 0), already: false };
}
const UPSTREAM_TIMEOUT_MS = 55_000; // just under the Vercel Hobby 60s cap
const MAX_POOL_KEYS_PER_REQUEST = 2;
// Gemini TTS (op=tts): free tier is ~3 requests/min and ~10/day per
// key, so a voice batch must switch across MANY pooled keys. One TTS
// request may try up to 6 pooled keys (429/auth answers are fast),
// bounded by a 50s deadline so the function never hits the 60s cap.
// Each pooled key also gets a server-side TTS pacing cooldown
// (ttsCooldownUntil, 21s ≈ 3/min) after a TTS attempt — separate from
// the text cooldownUntil so voice pacing never blocks text serving.
const TTS_MODELS = ['gemini-3.8-flash-lite-tts', 'gemini-3.8-flash-tts', 'gemini-3.1-flash-tts-preview'];
// Azure Speech Bangla voices served by op=tts (allowlist — the voice
// name goes into SSML, so free-form input is never accepted).
const AZURE_TTS_VOICES = [
  'bn-BD-NabanitaNeural',
  'bn-BD-PradeepNeural',
  'bn-IN-TanishaaNeural',
  'bn-IN-BashkarNeural',
];
const TTS_PROVIDER_IDS = ['gemini', 'azure'];
const TTS_MAX_KEYS_PER_REQUEST = 6;
const TTS_UPSTREAM_TIMEOUT_MS = 20_000;
const TTS_DEADLINE_MS = 50_000;
const TTS_KEY_COOLDOWN_MS = 21_000;
// Azure F0 allows 20 transactions/60s per resource, so a pooled Azure
// key only needs ~3.1s pacing (vs Gemini's 21s at ~3/min).
const AZURE_TTS_KEY_COOLDOWN_MS = 3_100;
function ttsKeyCooldownMs(providerId) {
  return providerId === 'azure' ? AZURE_TTS_KEY_COOLDOWN_MS : TTS_KEY_COOLDOWN_MS;
}
const TRANSIENT_COOLDOWN_MS = 5 * 60 * 1000; // same as client KEY_REHAB_MS
const QUOTA_COOLDOWN_MS = 60 * 60 * 1000; // same as client QUOTA_REHAB_MS
const MAX_COOLDOWN_MS = 6 * 60 * 60 * 1000;

// ── Daily stats (apiDailyStats/{YYYY-MM-DD}) ─────────────────────────────
// One doc per UTC day, written by the pool executor (executeHandler):
// total + per-provider { requests, success, fail, noKey }. "requests"
// counts provider calls made through the pool; "noKey" counts pool
// requests that found no healthy key. Pool-disabled / 403 / 429 / 401 /
// 400 responses are NOT counted (no provider call happened). Direct
// browser calls never touch this server, so they cannot be counted here
// — the Admin Panel labels the stats "pool executions only" for exactly
// this reason. One aggregated write per execute call, best-effort.
const STATS_COLLECTION = 'apiDailyStats';

// UTC date id, e.g. '2026-11-21'. Pure + unit-tested.
function dailyStatsDocId(nowMs) {
  const d = nowMs ? new Date(nowMs) : new Date();
  return d.toISOString().slice(0, 10);
}

// Best-effort: records one execute call's aggregated outcomes. Never
// throws — stats must never break serving.
async function recordDailyStats(db, FieldValue, providerId, stat, nowMs) {
  try {
    const dateId = dailyStatsDocId(nowMs);
    const inc = (n) => FieldValue.increment(n || 0);
    const s = stat || {};
    await db.collection(STATS_COLLECTION).doc(dateId).set({
      date: dateId,
      totalRequests: inc(s.requests),
      totalSuccess: inc(s.success),
      totalFail: inc(s.fail),
      totalNoKey: inc(s.noKey),
      updatedAt: nowMs || Date.now(),
      providers: {
        [providerId]: {
          requests: inc(s.requests),
          success: inc(s.success),
          fail: inc(s.fail),
          noKey: inc(s.noKey),
        },
      },
    }, { merge: true });
  } catch { /* stats are best-effort only */ }
}

// ── Mirror obfuscation (server mirror of aiApi.js obfuscate/deobfuscate) ──
// The Firestore key mirror (users/{uid}.apiKeys) stores values XORed
// with this fixed salt, then base64. The server can reverse it with
// plain Node Buffers — no browser APIs needed. Exact for ASCII keys
// (every real API key). A stored value is only trusted when the round
// trip holds: obfuscate(deobfuscate(v)) === v. Plaintext or foreign
// values fail the round trip and are skipped by the backfill.
const MIRROR_SALT = 'csvtree-2026-key-store';

function deobfuscateMirrorValue(value) {
  if (typeof value !== 'string' || !value) return '';
  try {
    const bytes = Buffer.from(value, 'base64');
    const out = Buffer.alloc(bytes.length);
    for (let i = 0; i < bytes.length; i++) {
      out[i] = bytes[i] ^ MIRROR_SALT.charCodeAt(i % MIRROR_SALT.length);
    }
    return out.toString('utf8');
  } catch {
    return '';
  }
}

function obfuscateMirrorValue(text) {
  if (typeof text !== 'string' || !text) return '';
  const bytes = Buffer.from(text, 'utf8');
  const out = Buffer.alloc(bytes.length);
  for (let i = 0; i < bytes.length; i++) {
    out[i] = bytes[i] ^ MIRROR_SALT.charCodeAt(i % MIRROR_SALT.length);
  }
  return out.toString('base64');
}

// ── Pool upsert (shared by contribute + backfill) ─────────────────────────
// Encrypt + store one key, deduped by <provider>_<sha256(key)>.
// An existing doc only refreshes static fields — status / cooldownUntil /
// counters are NEVER reset (an admin-disabled key stays disabled).
// Throws PoolDisabledError when POOL_KEY_SECRET is absent.
async function upsertPoolKey(db, { providerId, keyValue, ownerUid, verifiedAt = 0 }) {
  const keyHash = hashPoolKey(keyValue);
  const keyEnc = encryptPoolKey(keyValue);
  const docId = poolDocId(providerId, keyHash);
  const ref = db.collection(POOL_COLLECTION).doc(docId);
  const snap = await ref.get();
  const existed = !!snap.exists;
  const payload = {
    providerId,
    keyHash,
    keyEnc,
    ownerUid,
    addedAt: Date.now(),
  };
  // Client-attested verifiedAt (when the key last passed a live probe),
  // for admin visibility. Never a key value.
  if (Number(verifiedAt) > 0) payload.verifiedAt = Number(verifiedAt);
  if (!existed) {
    Object.assign(payload, {
      status: 'active',
      cooldownUntil: null,
      uses: 0,
      successes: 0,
      failures: 0,
      authFailures: 0,
      lastUsedAt: null,
      lastError: null,
    });
  }
  await ref.set(payload, { merge: true });
  return { added: !existed, docId };
}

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
async function timedFetchJson(url, options, fetchImpl, timeoutMs) {
  const doFetch = fetchImpl || fetch;
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs || UPSTREAM_TIMEOUT_MS);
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

// Binary variant for Azure Speech TTS (audio bytes, not JSON). Same
// timeout/error contract as timedFetchJson: Error with `.status`, and
// `.retryAfterMs` when Azure sends Retry-After. Error bodies are read
// as text only to explain the failure — never key material.
async function timedFetchBinary(url, options, fetchImpl, timeoutMs) {
  const doFetch = fetchImpl || fetch;
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs || UPSTREAM_TIMEOUT_MS);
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
  if (!res.ok) {
    let bodyText = '';
    try { bodyText = typeof res.text === 'function' ? await res.text() : ''; } catch { bodyText = ''; }
    let msg = String(bodyText || '').trim();
    try {
      const data = JSON.parse(msg);
      msg = data?.error?.message || data?.message || data?.error || msg;
    } catch { /* plain-text error body */ }
    const err = new Error(String(msg || `HTTP ${res.status}`).slice(0, 300));
    err.status = res.status;
    const retryAfter = res.headers && typeof res.headers.get === 'function'
      ? res.headers.get('retry-after')
      : null;
    const retrySec = Number(retryAfter);
    if (Number.isFinite(retrySec) && retrySec > 0) err.retryAfterMs = Math.round(retrySec * 1000);
    throw err;
  }
  const buf = await res.arrayBuffer();
  return Buffer.from(buf);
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

// Gemini TTS with ONE pooled key. Request shapes mirror the client
// engine (src/tools/studio/cartoon_tts.js): new format first, old
// format on 400; 404 falls through to the next TTS model; 429/401/403
// throw immediately so the caller switches to the next pooled key
// (the same key would fail on every model). Returns audio only —
// the key value is never included in the result or any error.
async function callGeminiTts(apiKey, { text, voice, style }, fetchImpl, deadlineMs) {
  let lastErr = null;
  for (const model of TTS_MODELS) {
    for (const fmt of ['new', 'old']) {
      if (deadlineMs && Date.now() > deadlineMs) {
        const err = new Error('Pool voice deadline reached.');
        err.status = 504;
        throw err;
      }
      const part = fmt === 'new'
        ? { text, ...(style ? { speech_metadata: { style } } : {}) }
        : { text: style ? `Say ${style}: ${text}` : text };
      const voiceConfig = fmt === 'new' ? { voice } : { prebuiltVoiceConfig: { voiceName: voice } };
      let data;
      try {
        // eslint-disable-next-line no-await-in-loop
        data = await timedFetchJson(
          `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`,
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', 'x-goog-api-key': apiKey },
            body: JSON.stringify({
              contents: [{ role: 'user', parts: [part] }],
              generationConfig: { responseModalities: ['AUDIO'], speechConfig: { voiceConfig } },
            }),
          },
          fetchImpl,
          TTS_UPSTREAM_TIMEOUT_MS
        );
      } catch (e) {
        lastErr = e;
        if (e.status === 429 || e.status === 401 || e.status === 403 || e.status === 504) throw e;
        if (e.status === 404) break; // model unavailable → next model
        if (e.status === 400) continue; // try the other request format
        throw e;
      }
      if (data.promptFeedback?.blockReason) {
        throw new Error(`Gemini blocked the request: ${data.promptFeedback.blockReason}`);
      }
      const parts = data.candidates?.[0]?.content?.parts || [];
      const inline = parts.find((x) => x.inlineData || x.inline_data);
      const d = inline && (inline.inlineData || inline.inline_data);
      if (d && d.data) {
        return { audioBase64: d.data, mimeType: d.mimeType || d.mime_type || '', model };
      }
      lastErr = new Error('Gemini TTS returned no audio.');
      // No audio in this format: try the other format, then next model.
    }
  }
  throw lastErr || new Error('Gemini TTS: all known models returned errors.');
}

function escapeSsmlText(text) {
  return String(text || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

// Map the cartoon engine's free-text style/emotion hint to safe SSML
// prosody only. mstts:express-as styles are voice-specific and not
// verified for the bn-BD voices, so they are deliberately not used —
// an unsupported style can fail the whole synthesis.
function azureProsodyAttrs(style) {
  const st = String(style || '').toLowerCase();
  const attrs = [];
  if (/slow|ধীর|আস্তে/.test(st)) attrs.push('rate="-12%"');
  else if (/fast|quick|দ্রুত|তাড়াতাড়ি/.test(st)) attrs.push('rate="+12%"');
  if (/deep|heavy|old|elderly|ভারী|বয়স্ক|বুড়ো/.test(st)) attrs.push('pitch="-6%"');
  else if (/child|young|শিশু|বাচ্চা|ছোট/.test(st)) attrs.push('pitch="+10%"');
  return attrs.length ? ` ${attrs.join(' ')}` : '';
}

function buildAzureSsml(text, voice, style) {
  const lang = voice.startsWith('bn-IN-') ? 'bn-IN' : 'bn-BD';
  const gender = /Nabanita|Tanishaa/.test(voice) ? 'Female' : 'Male';
  const prosody = azureProsodyAttrs(style);
  const inner = prosody
    ? `<prosody${prosody}>${escapeSsmlText(text)}</prosody>`
    : escapeSsmlText(text);
  return `<speak version="1.0" xmlns="http://www.w3.org/2001/10/synthesis" xml:lang="${lang}"><voice xml:lang="${lang}" xml:gender="${gender}" name="${voice}">${inner}</voice></speak>`;
}

// Azure Speech TTS with ONE composite "REGION:KEY" value (pooled or
// the caller's own — the caller decides; this function never logs or
// returns the key). WAV output matches the cartoon engine's
// ArrayBuffer expectation. 429/401/403 throw with `.status` so the
// caller switches keys exactly like the Gemini path.
async function callAzureTts(keyValue, { text, voice, style }, fetchImpl, deadlineMs) {
  const parsed = parseAzureKeyValue(keyValue);
  if (!parsed) {
    const err = new Error('Azure key must be formatted as "REGION:KEY".');
    err.status = 401;
    throw err;
  }
  if (!AZURE_TTS_VOICES.includes(voice)) {
    const err = new Error(`Unsupported Azure voice: ${voice}`);
    err.status = 400;
    throw err;
  }
  if (deadlineMs && Date.now() > deadlineMs) {
    const err = new Error('Pool voice deadline reached.');
    err.status = 504;
    throw err;
  }
  const audio = await timedFetchBinary(
    `https://${parsed.region}.tts.speech.microsoft.com/cognitiveservices/v1`,
    {
      method: 'POST',
      headers: {
        'Ocp-Apim-Subscription-Key': parsed.key,
        'Content-Type': 'application/ssml+xml',
        'X-Microsoft-OutputFormat': 'riff-24khz-16bit-mono-pcm',
        'User-Agent': 'CSVTree',
      },
      body: buildAzureSsml(text, voice, style),
    },
    fetchImpl,
    TTS_UPSTREAM_TIMEOUT_MS
  );
  if (!audio || !audio.length) throw new Error('Azure TTS returned no audio.');
  return { audioBase64: audio.toString('base64'), mimeType: 'audio/wav', model: voice };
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
    // Auth failures mean the key is dead: park it 6 h as `unhealthy`
    // (not 5 min `cooling`) so it stops reviving 12 times an hour and
    // burning attempts. After 3 auth failures the execute path disables
    // it outright (see executeHandler).
    return { cooldownMs: MAX_COOLDOWN_MS, kind: 'auth' };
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

// TTS readiness = pool-healthy AND the per-key TTS pacing cooldown
// (ttsCooldownUntil, set after every TTS attempt) has expired. Text
// serving ignores ttsCooldownUntil, so voice pacing never blocks it.
function isTtsReady(doc, now) {
  if (!isPoolKeyHealthy(doc, now)) return false;
  return !(Number(doc.ttsCooldownUntil) > now);
}

function selectTtsPoolKey(docs, now) {
  const at = now || Date.now();
  const ready = (Array.isArray(docs) ? docs : []).filter((d) => isTtsReady(d, at));
  ready.sort((a, b) => (Number(a.lastUsedAt) || 0) - (Number(b.lastUsedAt) || 0));
  return ready[0] || null;
}

function poolCounts(docs, now) {
  const at = now || Date.now();
  const list = Array.isArray(docs) ? docs : [];
  return {
    total: list.length,
    healthy: list.filter((d) => isPoolKeyHealthy(d, at)).length,
    ttsReady: list.filter((d) => isTtsReady(d, at)).length,
  };
}

// Earliest time any non-disabled pooled key could serve TTS again
// (for honest retryAfterMs when the vault is exhausted right now).
function nextTtsReadyInMs(docs, now) {
  const at = now || Date.now();
  let best = null;
  for (const d of Array.isArray(docs) ? docs : []) {
    if (!d || d.status === 'disabled') continue;
    const readyAt = Math.max(Number(d.cooldownUntil) || 0, Number(d.ttsCooldownUntil) || 0);
    if (readyAt > at && (best === null || readyAt < best)) best = readyAt;
  }
  return best === null ? 0 : best - at;
}

function cooldownPatchForError(err, now) {
  const { cooldownMs, kind } = classifyPoolError(err);
  const until = Math.min(now + cooldownMs, now + MAX_COOLDOWN_MS);
  return {
    status: kind === 'quota' || kind === 'auth' ? 'unhealthy' : 'cooling',
    cooldownUntil: until,
    lastError: String((err && err.message) || 'Provider error').slice(0, 200),
    cooldownKind: kind,
  };
}

// ── Handler ───────────────────────────────────────────────────────────

async function executeHandler(req, res, deps) {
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

  // Best-effort guard: never serve a provider the admin disabled, and
  // never serve from a pool the admin turned off. A settings read
  // failure fails open (the client already checked).
  try {
    const settingsSnap = await db.collection('settings').doc('app').get();
    if (settingsSnap.exists) {
      const settings = settingsSnap.data() || {};
      const aiProviders = settings.aiProviders;
      if (aiProviders && aiProviders[providerId] === false) {
        sendJson(res, 403, { ok: false, error: 'This provider is disabled by the admin.', code: 'provider-disabled' });
        return;
      }
      if (settings.api && settings.api.poolEnabled === false) {
        sendJson(res, 503, { ok: false, error: 'Shared pool is disabled by the admin.', code: 'pool-disabled' });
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
  // Aggregated outcomes for this execute call (one stats write at the
  // terminal points below — see recordDailyStats).
  const stat = { requests: 0, success: 0, fail: 0, noKey: 0 };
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
      stat.requests += 1;
      stat.fail += 1;
      // Corrupt/undecryptable entry: park it so it is never retried.
      try {
        await keyDoc.ref.update({
          status: 'unhealthy',
          cooldownUntil: now + QUOTA_COOLDOWN_MS,
          lastError: 'Stored key could not be decrypted.',
        });
      } catch { /* best-effort */ }
      keyDoc.status = 'unhealthy';
      keyDoc.cooldownUntil = Date.now() + QUOTA_COOLDOWN_MS;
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
      stat.requests += 1;
      stat.success += 1;
      await recordDailyStats(db, FieldValue, providerId, stat);
      sendJson(res, 200, { ok: true, text, provider: providerId, fallback: true });
      return;
    } catch (err) {
      stat.requests += 1;
      stat.fail += 1;
      lastErr = err;
      // Mark this key down (same rules as the client) and try the next
      // pool key. `failures` counts attempts, not users. Auth failures
      // are counted separately: after 3 of them the key is dead, so it
      // is disabled outright and never revives on its own (a corrected
      // re-add is a different hash and a new doc). There is no admin
      // revive UI yet; that is a follow-up.
      try {
        const patch = cooldownPatchForError(err, now);
        const isAuthFailure = patch.cooldownKind === 'auth';
        const authFailures = (Number(keyDoc.authFailures) || 0) + (isAuthFailure ? 1 : 0);
        const update = {
          ...patch,
          failures: FieldValue.increment(1),
          lastUsedAt: now,
        };
        if (isAuthFailure) {
          update.authFailures = FieldValue.increment(1);
          if (authFailures >= 3) {
            update.status = 'disabled';
            update.cooldownUntil = null;
          }
        }
        await keyDoc.ref.update(update);
      } catch { /* best-effort */ }
      candidates = candidates.filter((d) => d.id !== keyDoc.id);
    }
  }

  if (tried === 0) {
    stat.noKey += 1;
    await recordDailyStats(db, FieldValue, providerId, stat);
    sendJson(res, 503, {
      ok: false,
      error: 'No healthy pool key is available for this provider right now.',
      code: 'no-pool-key',
    });
    return;
  }
  await recordDailyStats(db, FieldValue, providerId, stat);
  sendJson(res, 502, {
    ok: false,
    error: (lastErr && lastErr.message) || 'Pool provider failed.',
    code: 'pool-failed',
  });
}

// ── Vault TTS (op=tts) + pool counts (op=pool-count) ─────────────────
// Same auth, settings guards, key selection, cooldown and stats rules
// as the text execute path above, with ONE extra gate (user decision
// 2026-12-26): vault voice is Pro/included-plan only. Gemini TTS free
// quota is scarce (~10 lines/day/key), so free-plan users may not burn
// pooled keys on voice — they use their own keys (client rotation
// skips the vault for them; this server check is authoritative).
// Admins bypass (never charged, must be able to test). The pooled key
// is picked, paced (ttsCooldownUntil), cooled down and switched
// entirely server-side; the browser receives only audio / counts.

async function authenticatePoolRequest(req, res) {
  const header = String(req.headers.authorization || '');
  const bearer = header.toLowerCase().startsWith('bearer ') ? header.slice(7).trim() : '';
  const body = req.body && typeof req.body === 'object' ? req.body : {};
  const idToken = bearer || String(body.idToken || '') || String((req.query || {}).idToken || '');
  if (!idToken) {
    sendJson(res, 401, { ok: false, error: 'Sign in required.', code: 'unauthenticated' });
    return null;
  }
  let uid = '';
  let email = '';
  try {
    const decoded = await verifyIdToken(idToken);
    uid = decoded.uid || '';
    email = String(decoded.email || '').toLowerCase();
  } catch {
    sendJson(res, 401, { ok: false, error: 'Invalid or expired session. Sign in again.', code: 'unauthenticated' });
    return null;
  }
  if (!uid) {
    sendJson(res, 401, { ok: false, error: 'Sign in required.', code: 'unauthenticated' });
    return null;
  }
  return { uid, email };
}

// Vault-voice entitlement (Pro/included only). "Pro" follows the
// site's own convention (client providerAccess 'pro' tier): any paid
// plan (plan !== 'free'). Included-API plans qualify even on 'free'
// (settings/app freePlan/prices[].includedApi — same read as the
// onboarding handler). Admins always qualify. Throws on a Firestore
// read failure so the caller can answer a retryable 503 instead of
// guessing entitlement either way.
async function vaultVoiceEntitlement(db, uid, email) {
  const [settingsSnap, userSnap] = await Promise.all([
    db.collection('settings').doc('app').get(),
    db.collection('users').doc(uid).get(),
  ]);
  const settings = settingsSnap.exists ? settingsSnap.data() || {} : {};
  const user = userSnap.exists ? userSnap.data() || {} : {};
  const isAdmin = (await resolveAdminRole(db, email)) !== null;
  const rawPlan = user.plan || 'free';
  const plan = String(rawPlan).toLowerCase();
  const includedApi = plan === 'free'
    ? settings?.freePlan?.includedApi === true
    : settings?.prices?.[plan]?.includedApi === true
      || settings?.prices?.[rawPlan]?.includedApi === true;
  return {
    allowed: isAdmin || plan !== 'free' || includedApi,
    plan,
    isAdmin,
    includedApi,
  };
}

// Returns true when vault voice may proceed; sends the typed refusal
// itself otherwise (403 pool-plan-required for free plan, retryable
// 503 when entitlement cannot be read).
async function vaultVoiceGate(db, res, uid, email) {
  let entitlement;
  try {
    entitlement = await vaultVoiceEntitlement(db, uid, email);
  } catch {
    sendJson(res, 503, { ok: false, error: 'Plan check unavailable. Try again shortly.', code: 'unavailable' });
    return false;
  }
  if (!entitlement.allowed) {
    sendJson(res, 403, {
      ok: false,
      error: 'Vault voice is available on Pro / included plans. Free plan: use your own Gemini or Azure key.',
      code: 'pool-plan-required',
    });
    return false;
  }
  return true;
}

// Returns true when serving may proceed; sends the refusal itself
// otherwise. A settings read failure fails open (the client already
// checked), exactly like executeHandler.
async function poolSettingsAllow(db, res, providerId, opts = {}) {
  try {
    const settingsSnap = await db.collection('settings').doc('app').get();
    if (settingsSnap.exists) {
      const settings = settingsSnap.data() || {};
      const aiProviders = settings.aiProviders;
      if (aiProviders && aiProviders[providerId] === false) {
        sendJson(res, 403, { ok: false, error: 'This provider is disabled by the admin.', code: 'provider-disabled' });
        return false;
      }
      if (settings.api && settings.api.poolEnabled === false) {
        sendJson(res, 503, { ok: false, error: 'Shared pool is disabled by the admin.', code: 'pool-disabled' });
        return false;
      }
    }
  } catch {
    /* fail open */
  }
  return true;
}

function poolDeps(req, deps) {
  const db = (deps && deps.db) || getDb();
  const fetchImpl = (deps && deps.fetchImpl) || undefined;
  const FieldValue =
    (deps && deps.FieldValue) ||
    // eslint-disable-next-line global-require
    require('firebase-admin').firestore.FieldValue;
  return { db, fetchImpl, FieldValue };
}

async function loadPoolDocs(db, providerId) {
  const snap = await db.collection(POOL_COLLECTION).where('providerId', '==', providerId).get();
  return snap.docs.map((d) => ({ id: d.id, ...(d.data() || {}), ref: d.ref }));
}

async function ttsHandler(req, res, deps) {
  const ip =
    (req.headers['x-forwarded-for'] || '').split(',')[0].trim() ||
    req.socket?.remoteAddress ||
    'unknown';
  if (!checkRateLimit(ip)) {
    sendJson(res, 429, { ok: false, error: 'Rate limit exceeded. Try again in a minute.', code: 'rate-limited', retryAfterMs: 60000 });
    return;
  }
  const auth = await authenticatePoolRequest(req, res);
  if (!auth) return;

  const body = req.body && typeof req.body === 'object' ? req.body : {};
  // Default 'gemini' keeps pre-Azure clients working unchanged.
  const providerId = String(body.providerId || 'gemini').trim().toLowerCase();
  const text = typeof body.text === 'string' ? body.text : '';
  const voice = typeof body.voice === 'string' ? body.voice.trim() : '';
  const style = typeof body.style === 'string' ? body.style.slice(0, 200) : '';
  // Own/admin Azure relay: the caller sends its OWN composite key for
  // this one line. It is used and discarded — never stored, never
  // logged, never echoed. Pooled keys never take this path.
  const directKey = typeof body.keyValue === 'string' ? body.keyValue.trim() : '';
  if (!TTS_PROVIDER_IDS.includes(providerId)) {
    sendJson(res, 400, { ok: false, error: `Unknown voice provider: ${providerId || '(missing)'}`, code: 'unknown-provider' });
    return;
  }
  if (!text.trim() || text.length > 2000) {
    sendJson(res, 400, { ok: false, error: 'text is required (max 2000 chars).', code: 'bad-request' });
    return;
  }
  const voiceOk = providerId === 'azure'
    ? AZURE_TTS_VOICES.includes(voice)
    : /^[A-Za-z]{2,30}$/.test(voice);
  if (!voiceOk) {
    sendJson(res, 400, { ok: false, error: 'voice is required.', code: 'bad-request' });
    return;
  }
  if (directKey && providerId !== 'azure') {
    sendJson(res, 400, { ok: false, error: 'Direct key relay is only available for Azure Speech.', code: 'bad-request' });
    return;
  }
  if (directKey && !keyShapeOk('azure', directKey)) {
    sendJson(res, 400, { ok: false, error: 'Azure key must be formatted as "REGION:KEY".', code: 'bad-key-format' });
    return;
  }

  const { db, fetchImpl, FieldValue } = poolDeps(req, deps);

  if (directKey) {
    // Free-plan users may spend their OWN Azure quota; the Pro/included
    // gate below is only for pooled (vault) quota. A disabled provider
    // still blocks, but the pool master switch does not.
    if (!(await poolSettingsAllow(db, res, 'azure', { direct: true }))) return;
    try {
      const audio = await callAzureTts(directKey, { text, voice, style }, fetchImpl, Date.now() + TTS_DEADLINE_MS);
      sendJson(res, 200, {
        ok: true,
        audioBase64: audio.audioBase64,
        mimeType: audio.mimeType,
        provider: 'azure',
        source: 'direct',
        model: audio.model,
        poolHealthy: 0,
        poolTried: 1,
      });
    } catch (err) {
      const status = err && err.status;
      sendJson(res, status === 429 || status === 401 || status === 403 ? status : 502, {
        ok: false,
        error: (err && err.message) || 'Azure voice failed.',
        code: status === 429 ? 'direct-quota' : (status === 401 || status === 403) ? 'direct-auth' : 'direct-failed',
        poolHealthy: 0,
        poolTried: 1,
        retryAfterMs: Number(err && err.retryAfterMs) || 0,
      });
    }
    return;
  }

  try {
    if (!process.env.POOL_KEY_SECRET) throw new PoolDisabledError();
  } catch (e) {
    if (e && e.code === 'POOL_DISABLED') {
      sendJson(res, 503, { ok: false, error: 'Shared pool is not configured.', code: 'pool-disabled' });
      return;
    }
    throw e;
  }

  // Pro/included-plan gate (authoritative; the client also skips the
  // vault entry for free users, but a stale/tampered client must not
  // be able to spend pooled TTS quota).
  if (!(await vaultVoiceGate(db, res, auth.uid, auth.email))) return;

  if (!(await poolSettingsAllow(db, res, providerId))) return;

  let poolDocs;
  try {
    poolDocs = await loadPoolDocs(db, providerId);
  } catch (e) {
    sendJson(res, 503, { ok: false, error: 'Pool store unavailable. Try again shortly.', code: 'pool-unavailable' });
    return;
  }

  const now = Date.now();
  const deadline = now + TTS_DEADLINE_MS;
  const keyCooldownMs = ttsKeyCooldownMs(providerId);
  const stat = { requests: 0, success: 0, fail: 0, noKey: 0 };
  let lastErr = null;
  let tried = 0;
  let candidates = poolDocs.slice();
  while (tried < TTS_MAX_KEYS_PER_REQUEST && Date.now() < deadline) {
    const keyDoc = selectTtsPoolKey(candidates, Date.now());
    if (!keyDoc) break;
    tried += 1;
    let keyValue;
    try {
      keyValue = decryptPoolKey(String(keyDoc.keyEnc || ''));
    } catch {
      stat.requests += 1;
      stat.fail += 1;
      try {
        await keyDoc.ref.update({
          status: 'unhealthy',
          cooldownUntil: Date.now() + QUOTA_COOLDOWN_MS,
          lastError: 'Stored key could not be decrypted.',
        });
      } catch { /* best-effort */ }
      candidates = candidates.filter((d) => d.id !== keyDoc.id);
      lastErr = new Error('A pool key could not be decrypted.');
      continue;
    }
    try {
      const audio = providerId === 'azure'
        ? await callAzureTts(keyValue, { text, voice, style }, fetchImpl, deadline)
        : await callGeminiTts(keyValue, { text, voice, style }, fetchImpl, deadline);
      try {
        await keyDoc.ref.update({
          status: 'active',
          cooldownUntil: null,
          ttsCooldownUntil: Date.now() + keyCooldownMs,
          lastUsedAt: Date.now(),
          uses: FieldValue.increment(1),
          successes: FieldValue.increment(1),
          lastError: null,
        });
      } catch { /* usage accounting is best-effort */ }
      keyDoc.status = 'active';
      keyDoc.cooldownUntil = null;
      keyDoc.ttsCooldownUntil = Date.now() + keyCooldownMs;
      stat.requests += 1;
      stat.success += 1;
      await recordDailyStats(db, FieldValue, providerId, stat);
      const remaining = candidates.filter((d) => d.id !== keyDoc.id && isTtsReady(d, Date.now())).length;
      sendJson(res, 200, {
        ok: true,
        audioBase64: audio.audioBase64,
        mimeType: audio.mimeType,
        provider: providerId,
        source: 'pool',
        model: audio.model,
        poolHealthy: remaining,
        poolTried: tried,
      });
      return;
    } catch (err) {
      stat.requests += 1;
      stat.fail += 1;
      lastErr = err;
      try {
        const patch = cooldownPatchForError(err, Date.now());
        // Azure F0 rate limits reset within a minute (20/min): park a
        // rate-limited Azure key briefly instead of the generic 5 min,
        // honouring Retry-After when Azure sends one. Quota/auth keep
        // the generic long parks.
        if (providerId === 'azure' && patch.cooldownKind === 'rate') {
          const hint = Number(err && err.retryAfterMs) || 0;
          patch.cooldownUntil = Date.now() + Math.min(Math.max(hint + 2000, 65000), TRANSIENT_COOLDOWN_MS);
          patch.status = 'cooling';
        }
        const isAuthFailure = patch.cooldownKind === 'auth';
        const authFailures = (Number(keyDoc.authFailures) || 0) + (isAuthFailure ? 1 : 0);
        const update = {
          ...patch,
          ttsCooldownUntil: Date.now() + keyCooldownMs,
          failures: FieldValue.increment(1),
          lastUsedAt: Date.now(),
        };
        if (isAuthFailure) {
          update.authFailures = FieldValue.increment(1);
          if (authFailures >= 3) {
            update.status = 'disabled';
            update.cooldownUntil = null;
          }
        }
        await keyDoc.ref.update(update);
        // Keep the local snapshot honest for retryAfter computation
        // (the Firestore snapshot above does not reflect our writes).
        keyDoc.status = update.status;
        keyDoc.cooldownUntil = update.cooldownUntil;
        keyDoc.ttsCooldownUntil = update.ttsCooldownUntil;
      } catch { /* best-effort */ }
      candidates = candidates.filter((d) => d.id !== keyDoc.id);
    }
  }

  const remainingReady = candidates.filter((d) => isTtsReady(d, Date.now())).length;
  let retryAfterMs = remainingReady > 0 ? 0 : nextTtsReadyInMs(poolDocs, Date.now());
  if (!remainingReady && lastErr && Number(lastErr.retryAfterMs) > retryAfterMs) {
    retryAfterMs = Number(lastErr.retryAfterMs);
  }
  if (tried === 0) {
    stat.noKey += 1;
    await recordDailyStats(db, FieldValue, providerId, stat);
    sendJson(res, 503, {
      ok: false,
      error: 'No healthy pool key is available for voice right now.',
      code: 'no-pool-key',
      poolHealthy: 0,
      retryAfterMs,
    });
    return;
  }
  await recordDailyStats(db, FieldValue, providerId, stat);
  const status = lastErr && lastErr.status;
  sendJson(res, status === 429 ? 429 : 502, {
    ok: false,
    error: (lastErr && lastErr.message) || 'Pool voice failed.',
    code: status === 429 ? 'pool-quota' : (status === 401 || status === 403) ? 'pool-auth' : 'pool-failed',
    poolHealthy: remainingReady,
    poolTried: tried,
    retryAfterMs,
  });
}

async function poolCountHandler(req, res, deps) {
  const ip =
    (req.headers['x-forwarded-for'] || '').split(',')[0].trim() ||
    req.socket?.remoteAddress ||
    'unknown';
  if (!checkRateLimit(ip)) {
    sendJson(res, 429, { ok: false, error: 'Rate limit exceeded. Try again in a minute.', code: 'rate-limited' });
    return;
  }
  const auth = await authenticatePoolRequest(req, res);
  if (!auth) return;

  const body = req.body && typeof req.body === 'object' ? req.body : {};
  const providerId = String(body.providerId || 'gemini').trim();
  // Azure is voice-only (not in the text PROVIDERS registry) but its
  // vault count is exactly what the voice banner needs.
  if (!PROVIDERS[providerId] && providerId !== 'azure') {
    sendJson(res, 400, { ok: false, error: `Unknown provider: ${providerId || '(missing)'}`, code: 'unknown-provider' });
    return;
  }

  const { db } = poolDeps(req, deps);
  try {
    if (!process.env.POOL_KEY_SECRET) throw new PoolDisabledError();
  } catch (e) {
    if (e && e.code === 'POOL_DISABLED') {
      sendJson(res, 503, { ok: false, error: 'Shared pool is not configured.', code: 'pool-disabled' });
      return;
    }
    throw e;
  }
  // Same Pro/included gate as op=tts: the voice banner no longer
  // shows vault counts to free users, so the counts endpoint must
  // not reveal vault size to them either.
  if (!(await vaultVoiceGate(db, res, auth.uid, auth.email))) return;

  if (!(await poolSettingsAllow(db, res, providerId))) return;

  let poolDocs;
  try {
    poolDocs = await loadPoolDocs(db, providerId);
  } catch (e) {
    sendJson(res, 503, { ok: false, error: 'Pool store unavailable. Try again shortly.', code: 'pool-unavailable' });
    return;
  }
  const counts = poolCounts(poolDocs, Date.now());
  sendJson(res, 200, { ok: true, provider: providerId, ...counts });
}

// ── Contribute (op=contribute) ────────────────────────────────────────────
// POST /api/pool-contribute (rewritten to /api/ai-pool?op=contribute).
// Stores a user's own key in the shared pool: encrypted with
// POOL_KEY_SECRET, deduped by sha256(keyValue) per provider (doc id
// `<providerId>_<keyHash>`), so re-adding the same key is a no-op
// upsert. The user's own copy stays in their key store; the pool copy
// is server-only — the client NEVER downloads pool keys. The key value
// is never echoed back, never logged.
async function contributeHandler(req, res, deps) {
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
  const keyValue = typeof body.keyValue === 'string' ? body.keyValue.trim() : '';
  if (!Object.prototype.hasOwnProperty.call(KNOWN_PROVIDERS, providerId)) {
    sendJson(res, 400, { ok: false, error: `Unknown provider: ${providerId || '(missing)'}`, code: 'unknown-provider' });
    return;
  }
  if (!keyValue) {
    sendJson(res, 400, { ok: false, error: 'keyValue must be a non-empty string.', code: 'bad-request' });
    return;
  }
  if (!keyShapeOk(providerId, keyValue)) {
    sendJson(res, 400, {
      ok: false,
      error: providerId === 'azure'
        ? 'Azure key must be formatted as "REGION:KEY".'
        : `Key does not look like a ${providerId} key (expected prefix "${KNOWN_PROVIDERS[providerId]}").`,
      code: 'bad-key-format',
    });
    return;
  }

  const db = (deps && deps.db) || getDb();
  // Pool off? Refuse contributions (same 503 as execute). A settings
  // read failure fails open.
  try {
    const settingsSnap = await db.collection('settings').doc('app').get();
    if (settingsSnap.exists && (settingsSnap.data() || {}).api?.poolEnabled === false) {
      sendJson(res, 503, { ok: false, error: 'Shared pool is disabled by the admin.', code: 'pool-disabled' });
      return;
    }
  } catch { /* fail open */ }

  // The plaintext keyValue goes out of scope inside upsertPoolKey —
  // only keyHash/keyEnc are stored or returned. Never log keyValue.
  let result;
  try {
    // Client-attested verifiedAt (when the key last passed a live
    // probe), stored on the pool doc for admin visibility. The server
    // does not re-verify on contribute — the execute path parks
    // auth-failed keys (6 h, then disabled after 3 auth failures).
    const verifiedAt = Number(body.verifiedAt) || 0;
    result = await upsertPoolKey(db, { providerId, keyValue, ownerUid: uid, verifiedAt });
  } catch (e) {
    if (e && e.code === 'POOL_DISABLED') {
      sendJson(res, 503, { ok: false, error: 'Shared pool is not configured.', code: 'pool-disabled' });
      return;
    }
    sendJson(res, 503, { ok: false, error: 'Pool store unavailable. Try again shortly.', code: 'pool-unavailable' });
    return;
  }

  sendJson(res, 200, { ok: true, added: result.added, providerId });
}

// ── Key verify (op=verify) ──────────────────────────────────────────────
// POST /api/ai-pool?op=verify — live-verify ONE key against its provider.
// The client calls this for proxied providers (Cloudflare, NVIDIA, xAI,
// Anthropic, SambaNova, Azure Speech) whose browser calls are CORS-blocked; it is also
// the fallback if a direct probe ever proves CORS-blocked live, so the
// table covers all 17 providers. The key is verified and discarded: it
// is never stored, never logged, never echoed back — the response
// carries only the verdict, a short note, and a masked prefix.
// Auth + rate limit reuse the execute path's guards.
//
// Probes are metadata/auth endpoints only, never a generation.
// OpenRouter: NEVER /api/v1/models — it is public and returns 200 for
// any key or no key at all. /api/v1/auth/key is the real auth check.
const VERIFY_TIMEOUT_MS = 10_000;

const VERIFY_PROBE_URLS = {
  gemini: null, // key in query string — see serverProbeRequest
  groq: 'https://api.groq.com/openai/v1/models',
  mistral: 'https://api.mistral.ai/v1/models',
  openrouter: 'https://openrouter.ai/api/v1/auth/key',
  openai: 'https://api.openai.com/v1/models',
  together: 'https://api.together.xyz/v1/models',
  deepinfra: 'https://api.deepinfra.com/v1/openai/models',
  cerebras: 'https://api.cerebras.ai/v1/models',
  deepseek: 'https://api.deepseek.com/v1/models',
  huggingface: 'https://router.huggingface.co/v1/models',
  cohere: 'https://api.cohere.com/v1/models',
  cloudflare: null, // special: tokens/verify with the token part
  nvidia: 'https://integrate.api.nvidia.com/v1/models',
  xai: 'https://api.x.ai/v1/models',
  anthropic: null, // special: x-api-key + anthropic-version
  sambanova: 'https://api.sambanova.ai/v1/models',
  azure: null, // special: REGION:KEY -> regional voices/list (see serverProbeRequest)
};

function serverProbeRequest(providerId, keyValue) {
  if (providerId === 'cloudflare') {
    // Key format "ACCOUNT_ID:API_TOKEN" — verify with the token part.
    const sep = keyValue.indexOf(':');
    if (sep <= 0) return null;
    const token = keyValue.slice(sep + 1).trim();
    if (!token) return null;
    return {
      url: 'https://api.cloudflare.com/client/v4/user/tokens/verify',
      headers: { Authorization: `Bearer ${token}` },
    };
  }
  if (providerId === 'anthropic') {
    return {
      url: 'https://api.anthropic.com/v1/models',
      headers: { 'x-api-key': keyValue, 'anthropic-version': '2023-06-01' },
    };
  }
  if (providerId === 'azure') {
    // Key format "REGION:KEY" — probe the regional TTS voices list.
    // It proves key + region against the exact endpoint voice calls
    // use, without spending synthesis characters. A wrong region or
    // wrong key answers 401/403 (invalid); 429 proves the key is real.
    const parsed = parseAzureKeyValue(keyValue);
    if (!parsed) return null;
    return {
      url: `https://${parsed.region}.tts.speech.microsoft.com/cognitiveservices/voices/list`,
      headers: { 'Ocp-Apim-Subscription-Key': parsed.key },
    };
  }
  if (providerId === 'gemini') {
    return {
      url: `https://generativelanguage.googleapis.com/v1beta/models?key=${encodeURIComponent(keyValue)}`,
      headers: {},
    };
  }
  const url = VERIFY_PROBE_URLS[providerId];
  if (!url || typeof url !== 'string') return null;
  return { url, headers: { Authorization: `Bearer ${keyValue}` } };
}

// Mirrors aiApi.js classifyVerifyResult — keep the two in sync.
function classifyVerifyProbe(status, bodyText) {
  const body = String(bodyText || '').toLowerCase();
  if (!status) return { verdict: 'unknown', note: 'network_error' };
  if (status >= 200 && status < 300) return { verdict: 'valid', note: '' };
  if (status === 429 || /rate.?limit|too.?many.?requests/.test(body)) {
    return { verdict: 'rate_limited', note: 'rate_limited' };
  }
  if (/insufficient_quota|quota.*exceeded|exceeded.*quota|billing|payment required|account.*disabled/.test(body)) {
    return { verdict: 'quota_exhausted', note: 'quota_exceeded' };
  }
  if (
    status === 401 || status === 403 ||
    /invalid|incorrect|unauthorized|forbidden|not valid|authentication failed|api_key_invalid/.test(body)
  ) {
    return { verdict: 'invalid', note: 'invalid_api_key' };
  }
  if (status >= 500) return { verdict: 'unknown', note: 'server_error' };
  return { verdict: 'unknown', note: 'unexpected_response' };
}

async function probeProviderServerSide(providerId, keyValue, fetchImpl) {
  const req = serverProbeRequest(providerId, keyValue);
  if (!req) return { verdict: 'invalid', note: 'invalid_api_key' };
  const doFetch = fetchImpl || fetch;
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), VERIFY_TIMEOUT_MS);
  let res;
  try {
    res = await doFetch(req.url, { method: 'GET', headers: req.headers, signal: ctrl.signal });
  } catch {
    clearTimeout(timer);
    return { verdict: 'unknown', note: 'network_error' };
  }
  clearTimeout(timer);
  let bodyText = '';
  try {
    if (typeof res.text === 'function') bodyText = await res.text();
    else if (typeof res.json === 'function') bodyText = JSON.stringify(await res.json());
  } catch {
    bodyText = '';
  }
  return classifyVerifyProbe(res.status, String(bodyText || '').slice(0, 2000));
}

// Masked prefix only — never the full key, never in logs.
function maskKeyForVerify(keyValue) {
  const v = String(keyValue || '');
  const azure = parseAzureKeyValue(v);
  if (azure) return `${azure.region}:...${azure.key.slice(-4)}`;
  if (v.length < 12) return `${v.slice(0, 2)}...`;
  return `${v.slice(0, 4)}...${v.slice(-4)}`;
}

async function verifyHandler(req, res, deps) {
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
  const keyValue = typeof body.keyValue === 'string' ? body.keyValue.trim() : '';
  if (!Object.prototype.hasOwnProperty.call(KNOWN_PROVIDERS, providerId)) {
    sendJson(res, 400, { ok: false, error: `Unknown provider: ${providerId || '(missing)'}`, code: 'unknown-provider' });
    return;
  }
  if (!keyValue) {
    sendJson(res, 400, { ok: false, error: 'keyValue must be a non-empty string.', code: 'bad-request' });
    return;
  }
  // Shape check first (same as contribute): a malformed key is wrong
  // without burning a probe. Returned as a 200 verdict, not a 400 —
  // the client maps non-2xx to `unknown`, and a bad shape IS an
  // `invalid` verdict, not a network failure.
  if (!keyShapeOk(providerId, keyValue)) {
    sendJson(res, 200, { ok: true, providerId, verdict: 'invalid', note: 'invalid_api_key', masked: maskKeyForVerify(keyValue) });
    return;
  }
  const fetchImpl = (deps && deps.fetchImpl) || undefined;
  const result = await probeProviderServerSide(providerId, keyValue, fetchImpl);
  sendJson(res, 200, {
    ok: true,
    providerId,
    verdict: result.verdict,
    note: result.note || '',
    masked: maskKeyForVerify(keyValue),
  });
}

// ── Onboarding complete (op=complete) ──────────────────────────────────────
// POST /api/onboarding-complete (rewritten to /api/ai-pool?op=complete).
// Verifies API onboarding server-side and grants the completion credit
// bonus exactly once. The client only calls this endpoint; it never
// grants credits itself. Reads settings/app + users/{uid}.apiKeys
// (COUNTS ONLY — values are never decrypted, logged, or read) and
// users/{uid}.trackerKeys.apifyEnc (presence + length only, for the Apify
// service step when BYO is allowed for the user's plan — PLAN2 §9.4;
// legacy plaintext trackerKeys.apify still honoured).
// The completion flag + bonus are written in ONE Firestore transaction
// so a double-submit (or two tabs racing) can only grant once.
async function completeHandler(req, res, deps) {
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
  let email = '';
  try {
    const decoded = await verifyIdToken(idToken);
    uid = decoded.uid || '';
    email = String(decoded.email || '').toLowerCase();
  } catch {
    sendJson(res, 401, { ok: false, error: 'Invalid or expired session. Sign in again.', code: 'unauthenticated' });
    return;
  }
  if (!uid) {
    sendJson(res, 401, { ok: false, error: 'Sign in required.', code: 'unauthenticated' });
    return;
  }

  const db = (deps && deps.db) || getDb();
  const FieldValue =
    (deps && deps.FieldValue) ||
    // eslint-disable-next-line global-require
    require('firebase-admin').firestore.FieldValue;

  let settings = {};
  let user = null;
  try {
    const [settingsSnap, userSnap] = await Promise.all([
      db.collection('settings').doc('app').get(),
      db.collection('users').doc(uid).get(),
    ]);
    settings = settingsSnap.exists ? settingsSnap.data() || {} : {};
    user = userSnap.exists ? userSnap.data() || {} : {};
  } catch {
    sendJson(res, 503, { ok: false, error: 'Settings unavailable. Try again shortly.', code: 'unavailable' });
    return;
  }

  const isAdmin = (await resolveAdminRole(db, email)) !== null;
  // Admins bypass the onboarding lock entirely. They have no keys to
  // add and no bonus to claim.
  if (isAdmin) {
    sendJson(res, 200, { ok: true, complete: true, bonusGranted: 0, already: true, admin: true });
    return;
  }

  const aiProviders = settings.aiProviders || {};
  // Only ids the code still knows can be requirements. KNOWN_PROVIDERS
  // is copied from aiApi.js PROVIDERS (the client registry) — a stale
  // toggle for a removed provider (e.g. 'github', retired 2026-07-30)
  // must never demand a key no user can add (PLAN4).
  const enabledProviders = Object.keys(aiProviders).filter(
    (id) => aiProviders[id] === true && Object.prototype.hasOwnProperty.call(KNOWN_PROVIDERS, id),
  );
  // VERIFIED counts only: a dead key can never earn the bonus. Legacy
  // keys with a successful generation on record (lastUsed > 0) count.
  const keyCounts = countVerifiedKeysPerProvider(user.apiKeys);
  // Apify step requirement (PLAN2 §9.4): same BYO rule as the tracker
  // — admin-enabled AND allowed for this user's plan (paid unless
  // byoPro is off; free only when byoFree is on). Token is AES-encrypted
  // at users/{uid}.trackerKeys.apifyEnc (legacy plaintext
  // trackerKeys.apify still honoured); presence + length only, never the
  // value. When the step is not required for the plan it is skipped.
  const adCfg = (settings && settings.adTracker) || {};
  const userPlan = user.plan || 'free';
  const apifyRequired =
    adCfg.byoEnabled !== false &&
    (userPlan !== 'free' ? adCfg.byoPro !== false : adCfg.byoFree === true);
  const apifyToken = String((user.trackerKeys && (user.trackerKeys.apifyEnc || user.trackerKeys.apify)) || '').trim();
  const apifyHave = apifyToken.length >= 10;
  // No Included-API bypass: completion is plan-independent — every
  // non-admin completes the same quest and gets the same flag + bonus.
  const status = computeOnboardingStatus({
    settings,
    enabledProviders,
    keyCounts,
    alreadyComplete: user.apiOnboardingComplete === true,
    bonusGranted: user.apiOnboardingBonusGranted === true,
    apifyRequired,
    apifyHave,
  });
  if (!status.complete && status.reason === 'disabled') {
    sendJson(res, 200, { ok: true, complete: false, reason: 'disabled' });
    return;
  }
  if (!status.complete) {
    sendJson(res, 200, { ok: true, complete: false, missing: status.missing });
    return;
  }

  // Complete. Grant the bonus exactly once, in a transaction with the
  // completion flag — a racing double-submit can only win once. A
  // bonus-granted account missing the flag is repaired in the same
  // transaction (flag only, no second bonus).
  const bonus = status.bonus;
  const userRef = db.collection('users').doc(uid);
  try {
    const result = await db.runTransaction(async (tx) => {
      const snap = await tx.get(userRef);
      const data = snap.exists ? snap.data() || {} : {};
      const plan = planCompletionWrite(data, bonus);
      if (plan.action === 'already') return plan;
      if (plan.action === 'repair') {
        tx.set(userRef, {
          apiOnboardingComplete: true,
          apiOnboardingCompletedAt: FieldValue.serverTimestamp(),
        }, { merge: true });
        return plan;
      }
      tx.set(
        userRef,
        {
          apiOnboardingComplete: true,
          apiOnboardingCompletedAt: FieldValue.serverTimestamp(),
          apiOnboardingBonusGranted: true,
          apiOnboardingBonusCredits: plan.amount,
          credits: FieldValue.increment(plan.amount),
          creditsLifetime: FieldValue.increment(Math.max(0, plan.amount)),
        },
        { merge: true }
      );
      return plan;
    });
    sendJson(res, 200, { ok: true, complete: true, bonusGranted: result.amount, already: result.already, repaired: result.repaired === true });
    return;
  } catch (e) {
    sendJson(res, 503, { ok: false, error: 'Could not record completion. Try again shortly.', code: 'unavailable' });
    return;
  }
}

// ── Vault backfill (op=backfill, admin-only) ─────────────────────────────
// POST /api/ai-pool { op: 'backfill' } — copy EVERY key in the database
// (users/{uid}.apiKeys mirrors) into the shared pool (apiPoolKeys).
// Idempotent and never destructive: dedup by <provider>_<sha256(key)>,
// an existing doc only refreshes static fields — status / cooldownUntil /
// counters are NEVER reset (an admin-disabled key stays disabled).
// Mirror values are XOR+base64 obfuscated (same salt as aiApi.js); a
// value is only trusted when the round trip holds
// (obfuscate(deobfuscate(v)) === v) and the shape check passes —
// plaintext or foreign values are skipped and counted as invalid.
// Response is counts only; no key material, ever.
async function backfillHandler(req, res, deps) {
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
  let email = '';
  try {
    const decoded = await verifyIdToken(idToken);
    uid = decoded.uid || '';
    email = String(decoded.email || '').toLowerCase();
  } catch {
    sendJson(res, 401, { ok: false, error: 'Invalid or expired session. Sign in again.', code: 'unauthenticated' });
    return;
  }
  if (!uid) {
    sendJson(res, 401, { ok: false, error: 'Sign in required.', code: 'unauthenticated' });
    return;
  }
  // Backfill copies EVERY user's stored keys into the shared pool —
  // Super-Admin-only, regular Admins cannot run it.
  if (!isSuperAdminEmail(email)) {
    sendJson(res, 403, { ok: false, error: 'Super Admin only.', code: 'forbidden' });
    return;
  }

  const db = (deps && deps.db) || getDb();
  // Pool off? Refuse the backfill (same 503 as execute/contribute).
  // A settings read failure fails open.
  try {
    const settingsSnap = await db.collection('settings').doc('app').get();
    if (settingsSnap.exists && (settingsSnap.data() || {}).api?.poolEnabled === false) {
      sendJson(res, 503, { ok: false, error: 'Shared pool is disabled by the admin.', code: 'pool-disabled' });
      return;
    }
  } catch { /* fail open */ }

  let usersSnap;
  try {
    usersSnap = await db.collection('users').get();
  } catch {
    sendJson(res, 503, { ok: false, error: 'User store unavailable. Try again shortly.', code: 'store-unavailable' });
    return;
  }

  const counts = {
    usersScanned: 0,
    usersWithKeys: 0,
    keysFound: 0,
    added: 0,
    already: 0,
    invalid: 0,
    byProvider: {},
  };
  const bump = (providerId, field) => {
    const e = counts.byProvider[providerId] || (counts.byProvider[providerId] = { added: 0, already: 0, invalid: 0 });
    e[field] += 1;
  };

  for (const userDoc of (usersSnap.docs || [])) {
    counts.usersScanned += 1;
    const data = (typeof userDoc.data === 'function' ? userDoc.data() : {}) || {};
    const apiKeys = data.apiKeys;
    if (!apiKeys || typeof apiKeys !== 'object') continue;
    let userHadKeys = false;
    for (const [providerId, list] of Object.entries(apiKeys)) {
      if (!Array.isArray(list)) continue;
      if (!Object.prototype.hasOwnProperty.call(KNOWN_PROVIDERS, providerId)) {
        counts.invalid += list.length;
        bump(providerId, 'invalid');
        continue;
      }
      for (const entry of list) {
        const stored = entry && typeof entry.value === 'string' ? entry.value : '';
        if (!stored) continue;
        counts.keysFound += 1;
        userHadKeys = true;
        const plain = deobfuscateMirrorValue(stored);
        if (!plain || obfuscateMirrorValue(plain) !== stored || !keyShapeOk(providerId, plain)) {
          counts.invalid += 1;
          bump(providerId, 'invalid');
          continue;
        }
        try {
          const r = await upsertPoolKey(db, { providerId, keyValue: plain, ownerUid: userDoc.id });
          if (r.added) {
            counts.added += 1;
            bump(providerId, 'added');
          } else {
            counts.already += 1;
            bump(providerId, 'already');
          }
        } catch (e) {
          if (e && e.code === 'POOL_DISABLED') {
            sendJson(res, 503, { ok: false, error: 'Shared pool is not configured.', code: 'pool-disabled' });
            return;
          }
          counts.invalid += 1;
          bump(providerId, 'invalid');
        }
      }
    }
    if (userHadKeys) counts.usersWithKeys += 1;
  }

  sendJson(res, 200, { ok: true, ...counts });
}

// ── Router ────────────────────────────────────────────────────────────────
// One function, op-routed (Hobby plan: max 12 Serverless Functions).
// vercel.json rewrites keep the public URLs working:
//   /api/pool-contribute     -> /api/ai-pool?op=contribute
//   /api/onboarding-complete -> /api/ai-pool?op=complete
// Backfill needs no public URL: the Admin Panel posts to /api/ai-pool
// with { op: 'backfill' } in the body.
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
  const body = req.body && typeof req.body === 'object' ? req.body : {};
  const op = String((req.query && req.query.op) || body.op || '').trim();
  if (op === 'contribute') return contributeHandler(req, res, deps);
  if (op === 'complete') return completeHandler(req, res, deps);
  if (op === 'backfill') return backfillHandler(req, res, deps);
  if (op === 'verify') return verifyHandler(req, res, deps);
  if (op === 'tts') return ttsHandler(req, res, deps);
  if (op === 'pool-count') return poolCountHandler(req, res, deps);
  if (op === 'trial-eligibility') return trialEligibilityHandler(req, res, deps);
  if (op === 'trial-claim') return trialClaimHandler(req, res, deps);
  if (op === 'redeem') return redeemHandler(req, res, deps);
  if (op === 'admin-codes') return adminCodesHandler(req, res, deps);
  return executeHandler(req, res, deps);
}

module.exports = handler;
module.exports.executeHandler = executeHandler;
module.exports.contributeHandler = contributeHandler;
module.exports.completeHandler = completeHandler;
module.exports.backfillHandler = backfillHandler;
module.exports.verifyHandler = verifyHandler;
module.exports.ttsHandler = ttsHandler;
module.exports.poolCountHandler = poolCountHandler;
module.exports.trialEligibilityHandler = trialEligibilityHandler;
module.exports.trialClaimHandler = trialClaimHandler;
module.exports.redeemHandler = redeemHandler;
module.exports.adminCodesHandler = adminCodesHandler;
module.exports.vaultVoiceEntitlement = vaultVoiceEntitlement;
module.exports.callGeminiTts = callGeminiTts;
module.exports.callAzureTts = callAzureTts;
module.exports.buildAzureSsml = buildAzureSsml;
module.exports.parseAzureKeyValue = parseAzureKeyValue;
module.exports.AZURE_TTS_VOICES = AZURE_TTS_VOICES;
module.exports.TTS_PROVIDER_IDS = TTS_PROVIDER_IDS;
module.exports.isTtsReady = isTtsReady;
module.exports.selectTtsPoolKey = selectTtsPoolKey;
module.exports.poolCounts = poolCounts;
module.exports.nextTtsReadyInMs = nextTtsReadyInMs;
module.exports.TTS_MODELS = TTS_MODELS;
module.exports.callProvider = callProvider;
module.exports.classifyPoolError = classifyPoolError;
module.exports.selectHealthyPoolKey = selectHealthyPoolKey;
module.exports.isPoolKeyHealthy = isPoolKeyHealthy;
module.exports.cooldownPatchForError = cooldownPatchForError;
module.exports.classifyVerifyProbe = classifyVerifyProbe;
module.exports.probeProviderServerSide = probeProviderServerSide;
module.exports.keyShapeOk = keyShapeOk;
module.exports.poolDocId = poolDocId;
module.exports.countKeysPerProvider = countKeysPerProvider;
module.exports.countVerifiedKeysPerProvider = countVerifiedKeysPerProvider;
module.exports.computeOnboardingStatus = computeOnboardingStatus;
module.exports.planCompletionWrite = planCompletionWrite;
module.exports.deobfuscateMirrorValue = deobfuscateMirrorValue;
module.exports.obfuscateMirrorValue = obfuscateMirrorValue;
module.exports.upsertPoolKey = upsertPoolKey;
module.exports.dailyStatsDocId = dailyStatsDocId;
module.exports.recordDailyStats = recordDailyStats;
module.exports.KNOWN_PROVIDERS = KNOWN_PROVIDERS;
module.exports.DEFAULT_REQUIRED_KEYS = DEFAULT_REQUIRED_KEYS;
module.exports.PROVIDER_IDS = PROVIDER_IDS;
module.exports.POOL_COLLECTION = POOL_COLLECTION;
module.exports.STATS_COLLECTION = STATS_COLLECTION;
