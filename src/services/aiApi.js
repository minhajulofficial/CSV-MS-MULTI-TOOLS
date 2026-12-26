// AI provider integration layer.
//
// Compared to the original single-attempt, sequential, browser-direct
// implementation this version adds:
//   * Multi-key storage per provider (rotation + status badges).
//   * Mistral and OpenRouter providers (in addition to Groq, Gemini, OpenAI).
//   * Per-call retry (one retry) on transient errors.
//   * AbortController timeout per call.
//   * Per-provider RPM throttle (matches free-tier limits).
//   * Client-side image resize/compression (1024px max, JPEG q=0.85)
//     so large user uploads never blow past free-tier token caps.
//
// Keys are still stored in the user's browser. Note that "encrypted" here
// is light obfuscation (XOR + base64) — a determined attacker who runs
// the JS bundle can still extract them. For stronger protection move the
// API calls behind a serverless function in a follow-up.

import { ADMIN_EMAIL } from './userService';
import { syncKeysToFirestore, hydrateKeysFromFirestore } from './keySync';
import { record as recordLatency, setLatencyUserUid } from './apiLatency.js';
import { raceWithHedge, HEDGE_DELAY_MS, isAbortError } from './apiHedge.js';
import { getCached, putCached, removeCached, computeMetadataCacheKey } from './apiCache.js';
import {
  DREAMSTIME_CATEGORIES,
  AI_CATEGORY_ID,
  AI_DISCLOSURE,
  endsWithAIDisclosure,
  toCategoryIds,
  toCategoryNames,
} from './dreamstimeRules';
import { platformTitleMax, platformDescriptionMode, platformStripWords, platformKeywordBounds } from './platformRules';

const STORAGE_KEY = 'csvtree_api_keys_v2';
// Per-user key store (PLAN3). Every signed-in user's keys live under
// their own localStorage key, so two accounts sharing one browser
// never see each other's keys — the old device-wide store was the
// root cause of the logged-out API Hub leak and the phantom quest
// progress (a fresh user saw the previous user's keys as DONE).
// The uid is wired in by AuthContext (same setter pattern as
// setAdminKeys / setIdTokenProvider). Signed out there is no store:
// reads return empty. Writes while signed out fall back to the
// retired device-wide bucket (data preserved, never read back while
// signed out — no UI path writes while signed out any more).
let currentUserUid = null;

export function setCurrentUserUid(uid) {
  currentUserUid = uid ? String(uid) : null;
  // Same switch scopes the latency store (apiLatency.js): two accounts
  // sharing one browser must not inherit each other's provider
  // rankings — a run that hammered providers into rate limits would
  // otherwise hand the next account penalised EMAs for an hour.
  setLatencyUserUid(currentUserUid);
}

// The localStorage key the store currently uses, or null when signed
// out. Exported for tests / debugging only.
export function getCurrentStoreKey() {
  return currentUserUid ? `${STORAGE_KEY}:uid:${currentUserUid}` : null;
}

function resolveStoreKey() {
  return getCurrentStoreKey();
}
const PROVIDER_KEY = 'csvtree_ai_provider';
const AUTO_FALLBACK_KEY = 'csvtree_auto_fallback';
const OBFUSCATION_SALT = 'csvtree-2026-key-store';

// Transient errors (network, 5xx) recover after this much time so a quick
// blip doesn't permanently exclude a key from rotation. Quota-style errors
// use a longer cooldown derived from the provider's "retry in X seconds"
// hint when present, falling back to QUOTA_REHAB_MS otherwise.
const KEY_REHAB_MS = 5 * 60 * 1000;
const QUOTA_REHAB_MS = 60 * 60 * 1000;          // 1 hour for daily/quota exhaustion
const MAX_REHAB_MS = 6 * 60 * 60 * 1000;        // never park a key longer than 6h

// Burst mode: first N files processed with max concurrency for a snappy
// initial experience. Provider selection stays normal (user's keys).
const BURST_THRESHOLD = 10;

// ---------------------------------------------------------------------------
// Provider definitions
// ---------------------------------------------------------------------------

export const PROVIDERS = [
  {
    id: 'cloudflare',
    name: 'Cloudflare Workers AI',
    model: 'Llama 4 Scout 17B (vision)',
    modelId: '@cf/meta/llama-4-scout-17b-16e-instruct',
    modelFallbacks: ['@cf/meta/llama-3.2-11b-vision-instruct'],
    description: 'Llama 4 Vision on Cloudflare\'s edge. Routes through app proxy. Paste as ACCOUNT_ID:API_TOKEN.',
    freeLimit: '10K neurons/day (~2K vision gens/day) · 60 RPM',
    docsUrl: 'https://dash.cloudflare.com/profile/api-tokens',
    free: true,
    featured: true,
    rpm: 60,
    keyPrefix: '',
    keyHint: 'ACCOUNT_ID:API_TOKEN',
    proxied: true,
  },
  {
    id: 'groq',
    name: 'Groq',
    model: 'Qwen 3.8 27B (vision)',
    modelId: 'qwen/qwen3.8-27b',
    // qwen3.6-27b was shut down by Groq on 2026-09-14; qwen3.8-27b is the
    // direct successor and Groq's only free vision model. Preview model:
    // Groq warns Preview models "may be discontinued at short notice".
    description: 'Fast Qwen 3.8 multimodal on Groq LPU hardware. Vision + JSON mode. Free, no card.',
    freeLimit: '30 RPM · 1000 req/day · 131K context',
    docsUrl: 'https://console.groq.com/keys',
    free: true,
    rpm: 30,
    keyPrefix: 'gsk_',
    keyHint: 'gsk_…',
  },
  {
    id: 'gemini',
    name: 'Google Gemini',
    model: 'Gemini 3.5 Flash Lite (auto-fallback)',
    modelId: 'gemini-3.5-flash-lite',
    // gemini-2.5-flash-lite is access-limited (404 for projects that never
    // used it) and the 2.0/1.5 families are retired. Primary verified
    // 2026-11-20 against Google's model pages: gemini-3.5-flash-lite is
    // GA (released 2026-07-21, 1M context, image input).
    description: 'Google\'s multimodal model. Strong image understanding. Auto-falls back through 3.5 Lite / 3.8 / 3.1 Lite.',
    freeLimit: '10 RPM · ~1000 req/day (Lite) · per-project quota',
    docsUrl: 'https://aistudio.google.com/app/apikey',
    free: true,
    // Free-tier RPM on Gemini is ~10/min for most flash models. Stay below
    // that to avoid hammering 429s. Paid users have higher server limits
    // but the throttle here is still well below their cap.
    rpm: 10,
    keyPrefix: 'AIza',
    keyHint: 'AIza…',
  },
  {
    id: 'mistral',
    name: 'Mistral AI',
    model: 'Pixtral 12B',
    modelId: 'pixtral-12b-2409',
    modelFallbacks: ['pixtral-large-latest'],
    description: 'Mistral\'s open vision model. Experiment tier: 1 req/sec, low priority (slow at peak) — best as a backup provider.',
    freeLimit: '1 req/sec · ~1B tokens/mo · low priority',
    docsUrl: 'https://console.mistral.ai/api-keys/',
    free: true,
    rpm: 6,
    keyPrefix: '',
    keyHint: '32–33 letters and numbers, or mstrl_… keys',
  },
  {
    id: 'openrouter',
    name: 'OpenRouter',
    model: 'Gemma 4 26B (free)',
    modelId: 'google/gemma-4-26b-a4b-it:free',
    modelFallbacks: ['meta-llama/llama-3.2-11b-vision-instruct:free'],
    description: 'Single API key, access to 200+ models. Free tier limited but flexible.',
    freeLimit: '20 RPM · 50 req/day free · 1K/day with $10 credit',
    docsUrl: 'https://openrouter.ai/keys',
    free: true,
    rpm: 20,
    keyPrefix: 'sk-or-',
    keyHint: 'sk-or-…',
  },
  {
    id: 'azure',
    name: 'Microsoft Azure Speech',
    model: 'Bangla neural TTS (bn-BD + bn-IN)',
    modelId: 'bn-BD-NabanitaNeural',
    // Voice-only provider (user decision 2026-12-26): Azure Speech joins
    // the API Hub quest / Manage Keys / vault so its keys can power
    // Cartoon Story Maker Bangla voice, but it must NEVER enter
    // metadata/vision/text generation routing (orderedProviders and
    // getSelectedProvider exclude voiceOnly providers). The stored
    // value is the composite "REGION:KEY" (mirroring Cloudflare's
    // ACCOUNT_ID:API_TOKEN) so the local store, Firestore mirror, quest
    // counting, pool encryption and admin tier keys stay generic. The
    // quest form composes it from a region dropdown + key input.
    // Verification and TTS are server-relayed (proxied): browser CORS
    // for Azure Speech REST is not relied on.
    description: 'Bangla neural voice for Cartoon Story Maker (Nabanita/Pradeep bn-BD, Tanishaa/Bashkar bn-IN). Voice only — choose your resource region and paste the key.',
    freeLimit: 'Free F0: 0.5M neural chars/month · 20 req/min · key + region',
    docsUrl: 'https://portal.azure.com/',
    free: true,
    featured: true,
    rpm: 20,
    keyPrefix: '',
    keyHint: 'REGION:KEY (choose region, paste key)',
    proxied: true,
    voiceOnly: true,
  },
  {
    id: 'sambanova',
    name: 'SambaNova Cloud',
    model: 'Llama 3.3 70B (text only)',
    modelId: 'Meta-Llama-3.3-70B-Instruct',
    // Text-only model: the image is dropped before the call (see
    // callSambaNova). Vision was retired on SambaNova. Paid: the free
    // tier now requires a payment method + credit purchase first.
    // SambaNova blocks browser CORS — generation goes through the app
    // proxy (callSambaNova passes proxy: true), so key verification
    // does too (verifyKey routes on this flag).
    description: 'Fast Llama 3.3 70B on SambaNova RDU. Text only — vision retired, used as a text backup.',
    freeLimit: 'Paid · payment method + credits required · 10 RPM · text only',
    docsUrl: 'https://cloud.sambanova.ai/apis',
    free: false,
    rpm: 10,
    keyPrefix: '',
    textOnly: true,
    proxied: true,
  },
  {
    id: 'cerebras',
    name: 'Cerebras',
    model: 'GPT OSS 120B (text only)',
    modelId: 'gpt-oss-120b',
    description: 'Fastest open inference. Text-only — used as last-resort backup when vision providers exhausted. Trial only, not a permanent free tier.',
    // Cerebras ended its permanent free tier on 2026-07-16. New accounts
    // get $5 trial credit (30 days, verified payment method required),
    // trial limits 5 RPM / 30K uncached TPM / 1M tokens/day.
    freeLimit: 'Trial $5 credit, 30 days, card required · 5 RPM · 1M tokens/day · text only',
    docsUrl: 'https://cloud.cerebras.ai',
    free: false,
    rpm: 5,
    keyPrefix: 'csk-',
    textOnly: true,
  },
  {
    id: 'openai',
    name: 'OpenAI',
    model: 'GPT-4o Mini',
    modelId: 'gpt-4o-mini',
    modelFallbacks: ['gpt-4o'],
    description: 'GPT-4o Mini vision. Highest accuracy. Requires paid OpenAI billing.',
    freeLimit: 'Paid only · ~60 RPM',
    docsUrl: 'https://platform.openai.com/api-keys',
    free: false,
    rpm: 60,
    keyPrefix: 'sk-',
    keyHint: 'sk-…',
  },
  {
    id: 'nvidia',
    name: 'NVIDIA NIM',
    model: 'Llama 4 Scout 17B (vision)',
    modelId: 'meta/llama-4-scout-17b-16e-instruct',
    // BYO key only: the free tier is prototyping-only; serving real end
    // users on it needs an NVIDIA AI Enterprise licence, so do not put
    // this provider in the admin fallback pool for production use.
    description: 'Llama 4 Scout vision on NVIDIA hosted infra. Routes through the app proxy. BYO key only (prototyping licence).',
    freeLimit: 'Free prototyping · up to 40 RPM · production needs NVIDIA AI Enterprise licence',
    docsUrl: 'https://build.nvidia.com/explore/discover',
    free: true,
    rpm: 40,
    keyPrefix: 'nvapi-',
    proxied: true,
  },
  {
    id: 'cohere',
    name: 'Cohere',
    model: 'Command-A Vision',
    modelId: 'command-a-vision-07-2025',
    description: 'Cohere\'s multilingual vision model. Trial key: 20 RPM, 1,000 calls/month.',
    freeLimit: 'Trial 20 RPM · 1,000 calls/month',
    docsUrl: 'https://dashboard.cohere.com/api-keys',
    free: true,
    rpm: 20,
    keyPrefix: '',
  },
  {
    id: 'together',
    name: 'Together AI',
    model: 'Llama 4 Scout 17B (vision)',
    modelId: 'meta-llama/Llama-4-Scout-17B-16E-Instruct',
    description: 'Llama 4 Scout vision on Together. Paid, very cheap for Scout hosting.',
    freeLimit: 'Paid · starter credits may apply · $0.18/$0.59 per 1M',
    docsUrl: 'https://api.together.xyz/settings/api-keys',
    free: false,
    rpm: 60,
    keyPrefix: '',
  },
  {
    id: 'deepinfra',
    name: 'DeepInfra',
    model: 'Llama 4 Scout 17B (vision)',
    modelId: 'meta-llama/Llama-4-Scout-17B-16E-Instruct',
    description: 'Llama 4 Scout vision on DeepInfra. Cheapest Scout host found.',
    freeLimit: 'Paid · card/pre-pay required · $0.10/$0.30 per 1M',
    docsUrl: 'https://deepinfra.com/dash/api_keys',
    free: false,
    rpm: 60,
    keyPrefix: '',
  },
  {
    id: 'xai',
    name: 'xAI Grok',
    model: 'Grok 4.1 Fast (vision)',
    modelId: 'grok-4.1-fast',
    // OpenAI-compatible endpoint. Browser CORS is unverified, so the
    // call is routed through the app proxy (api.x.ai is allowlisted in
    // api/ai-proxy.js) until a direct browser call is confirmed.
    description: 'Frontier-class vision from xAI. OpenAI-compatible, routed through the app proxy. Paid only.',
    freeLimit: 'Paid only · $0.20/$0.50 per 1M · 2M context',
    docsUrl: 'https://console.x.ai/',
    free: false,
    rpm: 60,
    keyPrefix: 'xai-',
    keyHint: 'xai-…',
    proxied: true,
  },
  {
    id: 'anthropic',
    name: 'Anthropic Claude',
    model: 'Claude Haiku 4.5',
    modelId: 'claude-haiku-4-5-20251001',
    // Pinned snapshot id (alias: claude-haiku-4-5). Native Messages API,
    // not OpenAI-compatible — see callClaude(). Routed through the app
    // proxy because Anthropic blocks browser CORS; the proxy forwards
    // the x-api-key and anthropic-version headers (api/ai-proxy.js).
    description: 'Best image understanding per dollar for metadata. Native Messages API, routed through the app proxy. Paid only.',
    freeLimit: 'Paid only · $1/$5 per 1M · 200K context',
    docsUrl: 'https://console.anthropic.com/settings/keys',
    free: false,
    rpm: 30,
    keyPrefix: 'sk-ant-',
    proxied: true,
  },
  {
    id: 'huggingface',
    name: 'Hugging Face',
    model: 'Llama 4 Scout 17B (via Inference Providers)',
    modelId: 'meta-llama/Llama-4-Scout-17B-16E-Instruct',
    // One key, many open models behind an OpenAI-compatible router.
    // Free-tier credits/limits change often — a bonus provider, never
    // the default.
    description: 'One key, 100+ open models via the Inference Providers router. Bonus provider, never the default.',
    freeLimit: 'Free tier available · limits change often',
    docsUrl: 'https://huggingface.co/settings/tokens',
    free: true,
    rpm: 10,
    keyPrefix: 'hf_',
  },
  {
    id: 'deepseek',
    name: 'DeepSeek',
    model: 'DeepSeek Chat (text only)',
    modelId: 'deepseek-chat',
    description: 'Extremely cheap text-only backup for filename-based metadata when vision providers are exhausted.',
    freeLimit: 'Paid only · very cheap · text only',
    docsUrl: 'https://platform.deepseek.com/api_keys',
    free: false,
    rpm: 60,
    keyPrefix: 'sk-',
    textOnly: true,
  },
];

export function getProvider(id) {
  // No silent fallback: returning Groq for an unknown id once made every
  // orphaned provider send Groq's (dead) model id to the wrong endpoint.
  // Callers must use a real PROVIDERS id; unknown ids now surface as a
  // loud error at the call site instead of a wrong-model 404.
  return PROVIDERS.find((p) => p.id === id);
}

// Backwards-compatible alias kept for components that import the constant.
export const PROVIDER_LIST = PROVIDERS;

// Azure Speech regions offered in the quest/Manage Keys dropdown.
// The default is Southeast Asia (Singapore) — the closest common Speech
// region for Bangladesh users; the user must still match the region
// shown on their own Azure resource, and live verification rejects a
// key/region mismatch. Pasting a full "region:key" value also works,
// including regions not listed here.
export const AZURE_DEFAULT_REGION = 'southeastasia';
export const AZURE_REGIONS = [
  { id: 'southeastasia', label: 'Southeast Asia (Singapore)' },
  { id: 'centralindia', label: 'Central India (Pune)' },
  { id: 'eastasia', label: 'East Asia (Hong Kong)' },
  { id: 'japaneast', label: 'Japan East (Tokyo)' },
  { id: 'koreacentral', label: 'Korea Central (Seoul)' },
  { id: 'australiaeast', label: 'Australia East (Sydney)' },
  { id: 'uaenorth', label: 'UAE North (Dubai)' },
  { id: 'qatarcentral', label: 'Qatar Central (Doha)' },
  { id: 'westeurope', label: 'West Europe (Netherlands)' },
  { id: 'northeurope', label: 'North Europe (Ireland)' },
  { id: 'uksouth', label: 'UK South (London)' },
  { id: 'eastus', label: 'East US (Virginia)' },
  { id: 'eastus2', label: 'East US 2 (Virginia)' },
  { id: 'centralus', label: 'Central US (Iowa)' },
  { id: 'westus', label: 'West US (California)' },
  { id: 'westus2', label: 'West US 2 (Washington)' },
  { id: 'westus3', label: 'West US 3 (Arizona)' },
  { id: 'canadacentral', label: 'Canada Central (Toronto)' },
  { id: 'brazilsouth', label: 'Brazil South (São Paulo)' },
  { id: 'southafricanorth', label: 'South Africa North (Johannesburg)' },
];

// Parse a stored Azure composite value "REGION:KEY". Returns
// { region, key } or null when the shape is not plausible. The live
// server probe remains the validity authority; this only rejects
// obvious paste mistakes before anything is saved or pooled. Azure
// resource keys are long alphanumeric strings (historically 32 hex
// chars); the length/charset window stays generous so a future key
// shape is not blocked.
export function parseAzureKeyValue(value) {
  const v = String(value || '').trim();
  const i = v.indexOf(':');
  if (i <= 0) return null;
  const region = v.slice(0, i).trim().toLowerCase();
  const key = v.slice(i + 1).trim();
  if (!/^[a-z][a-z0-9]{2,30}$/.test(region)) return null;
  if (!/^[A-Za-z0-9_-]{32,128}$/.test(key)) return null;
  return { region, key };
}

// Compose the stored Azure value from the quest form's region dropdown
// + key input. If the user pasted a full "region:key" value, it wins
// (normalised); otherwise the selected region is prefixed.
export function composeAzureKeyValue(region, keyInput) {
  const raw = String(keyInput || '').trim();
  const parsed = parseAzureKeyValue(raw);
  if (parsed) return `${parsed.region}:${parsed.key}`;
  const r = String(region || AZURE_DEFAULT_REGION).trim().toLowerCase() || AZURE_DEFAULT_REGION;
  return raw ? `${r}:${raw}` : '';
}

// ---------------------------------------------------------------------------
// Key storage (multi-key per provider)
//
// Format:
//   {
//     groq:    [{ id, value, status: 'active'|'healthy'|'unhealthy', addedAt, lastUsed }],
//     gemini:  [...],
//     mistral: [...],
//     openai:  [...],
//     openrouter: [...],
//   }
// `status === 'active'` is the key the user has selected as the primary;
// 'healthy' keys are the rotation pool. Failed keys flip to 'unhealthy'
// for ~5 min, then auto-reset.
// ---------------------------------------------------------------------------

function obfuscate(text) {
  if (!text) return '';
  const out = [];
  for (let i = 0; i < text.length; i++) {
    out.push(String.fromCharCode(text.charCodeAt(i) ^ OBFUSCATION_SALT.charCodeAt(i % OBFUSCATION_SALT.length)));
  }
  try {
    return btoa(unescape(encodeURIComponent(out.join(''))));
  } catch {
    return text;
  }
}

function deobfuscate(text) {
  if (!text) return '';
  try {
    const decoded = decodeURIComponent(escape(atob(text)));
    const out = [];
    for (let i = 0; i < decoded.length; i++) {
      out.push(String.fromCharCode(decoded.charCodeAt(i) ^ OBFUSCATION_SALT.charCodeAt(i % OBFUSCATION_SALT.length)));
    }
    return out.join('');
  } catch {
    return text;
  }
}

function readRawStore() {
  const key = resolveStoreKey();
  // Signed out: no store, no keys, no data — the retired device-wide
  // bucket is never read, so a signed-out visitor sees nothing.
  if (!key) return {};
  try {
    const raw = localStorage.getItem(key);
    if (raw) return JSON.parse(raw);
  } catch {}
  return {};
}

// Reads for mutating operations (add/remove/activate/mark): signed out
// they see the retired device-wide bucket, so a write never clobbers
// keys another signed-out session stored there. Display and usage
// reads use readRawStore() and never see that bucket.
function readRawStoreForWrite() {
  const key = resolveStoreKey() || STORAGE_KEY;
  try {
    const raw = localStorage.getItem(key);
    if (raw) return JSON.parse(raw);
  } catch {}
  return {};
}

function writeRawStore(store) {
  const key = resolveStoreKey();
  try {
    // Signed out: keep the data in the retired device-wide bucket
    // instead of dropping it (defensive only — no UI path writes
    // while signed out; it is never read back while signed out).
    localStorage.setItem(key || STORAGE_KEY, JSON.stringify(store));
  } catch {}
  // Mirror to Firestore so the Chrome extension (and any other
  // signed-in device) can reuse the same keys. Fire-and-forget;
  // syncKeysToFirestore is debounced and silent on errors.
  try { syncKeysToFirestore(store); } catch {}
}

// Write the local store without mirroring back to Firestore (used by
// hydration: the merged content already includes the mirror).
function writeLocalOnly(store) {
  const key = resolveStoreKey();
  if (!key) return;
  try {
    localStorage.setItem(key, JSON.stringify(store));
  } catch {}
}

/**
 * Pull the signed-in user's saved keys from Firestore and merge
 * them into the local store. Call this once on sign-in. No-op when
 * there is no signed-in user. Returns the merged store.
 */
export async function hydrateApiKeysFromCloud() {
  const local = readRawStore();
  const merged = await hydrateKeysFromFirestore(local);
  try {
    if (JSON.stringify(merged) !== JSON.stringify(local)) {
      writeLocalOnly(merged);
    }
  } catch {}
  return merged;
}

function makeKeyEntry(value, makeActive = false) {
  return {
    id: `k_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
    value: obfuscate(value.trim()),
    status: makeActive ? 'active' : 'healthy',
    addedAt: Date.now(),
    lastUsed: 0,
    // Live-verification state: 'unverified' until a probe proves the
    // key works. Never trust a key that was never checked — the badge
    // and the quest read these fields, not failure history.
    verified: 'unverified',
    lastVerifiedAt: 0,
    lastVerifyNote: null,
  };
}

export function listKeys(provider) {
  const store = readRawStore();
  return (store[provider] || []).map((k) => ({
    ...k,
    value: deobfuscate(k.value),
  }));
}

export function listKeysMasked(provider) {
  return listKeys(provider).map((k) => ({
    ...k,
    masked: maskKey(k.value),
  }));
}

export function maskKey(key) {
  if (!key) return '';
  // Azure composite "REGION:KEY": the region is not secret and helps the
  // user tell keys apart; only the key part is masked.
  const azure = parseAzureKeyValue(key);
  if (azure) return `${azure.region}:...${azure.key.slice(-4)}`;
  if (key.length < 12) return `${key.slice(0, 2)}...`;
  return `${key.slice(0, 4)}...${key.slice(-4)}`;
}

// Per-provider key format checks (idea: per-provider storage —
// adapted, not copied; CSV Tree's own provider ids and rules).
// Only providers with a well-known key shape are checked. The rest
// accept any non-empty value, so a future provider format never
// blocks a valid key. A mistyped key is rejected HERE, before it is
// saved locally or contributed to the shared pool — a bad key in the
// pool would burn other members' attempts too.
// (Some tools reject unknown providers outright; CSV Tree deliberately
// does not — most of its 17 providers have no public key format.)
const KEY_FORMAT_RULES = {
  // Gemini keys start with AIza (or AQ. for the alternate issuance).
  gemini: (v) => v.startsWith('AIza') || v.startsWith('AQ.'),
  groq: (v) => v.startsWith('gsk_') && v.length >= 20,
  // Mistral keys come in two shapes: the old bare 32–33 alphanumeric
  // key, and the new `mstrl_<32 alnum>_<6 alnum>` key (45 chars).
  // Mistral now issues the mstrl_ shape (live-proved 2026-11-24: a
  // new-format key returned HTTP 200 from GET /v1/models); the bare
  // shape still works for existing keys, so both must pass. The live
  // probe remains the validity authority — this is only a shape
  // pre-check, before any key is saved or pooled.
  mistral: (v) => /^[A-Za-z0-9]{32,33}$/.test(v) || /^mstrl_[A-Za-z0-9]{32}_[A-Za-z0-9]{6}$/.test(v),
  openrouter: (v) => v.startsWith('sk-or-') && v.length >= 20,
  openai: (v) => v.startsWith('sk-') && v.length >= 20,
  xai: (v) => v.startsWith('xai-') && v.length >= 20,
  // Cloudflare keys are "account-id:api-token" — callCloudflare splits
  // on ':' and throws without both parts, so require the shape up front.
  cloudflare: (v) => {
    const i = v.indexOf(':');
    return i > 0 && i < v.length - 1;
  },
  // Azure Speech keys are "REGION:KEY" — the region selects the
  // endpoint (https://{region}.tts.speech.microsoft.com), so both
  // parts must be present and plausibly shaped up front.
  azure: (v) => !!parseAzureKeyValue(v),
};

// Short format hint for the provider ("AIza…", "gsk_…"), shown in the
// add-key input placeholder via the step's keyHint. '' when the
// provider has no known shape.
export function keyFormatHint(providerId) {
  const p = PROVIDERS.find((x) => x.id === providerId);
  return (p && p.keyHint) || '';
}

// True when `value` plausibly belongs to `providerId` (or the provider
// has no known shape, in which case anything non-empty passes).
export function isValidKeyFormat(providerId, value) {
  const rule = KEY_FORMAT_RULES[providerId];
  if (!rule) return true;
  return rule(String(value || '').trim());
}

// ── Live key verification (verify-before-add) ───────────────────────────
// Format checks (above) only prove a key is SHAPED right; a well-shaped
// dead / revoked / wrong-account key still passes. verifyKey() probes
// the provider's own metadata/auth endpoint — never a generation — and
// returns exactly one verdict:
//   valid            the key works (HTTP 200)
//   invalid          401/403 or an auth-class error body — wrong/revoked key
//   rate_limited     429 — the key is REAL (auth passed) but throttled now
//   quota_exhausted  daily quota / billing — the key is real but spent
//   unknown          network error, timeout, 5xx, CORS — says nothing
//                    about the key, so it must never read as "wrong key"
// Direct providers are probed from the browser (they already receive
// browser POSTs with Authorization); the 5 proxied providers
// (provider.proxied) go through the server op=verify on api/ai-pool.js,
// the same route generation already uses. A probe costs 0 generations
// and must feel instant: 10 s timeout, one retry on `unknown` only,
// never a retry on `invalid`.
const VERIFY_TIMEOUT_MS = 10_000;

// Direct-probe URLs (GET). The key travels as a Bearer header, except
// Gemini where it goes in the query string (same as generation).
// OpenRouter: NEVER /api/v1/models — it is public and returns 200 for
// any key or no key at all. /api/v1/auth/key is the real auth check
// (and returns usage + limit as a bonus). Regression-pinned in tests.
// Exported for the provider-drift tests: every non-proxied provider
// must have an entry here, and OpenRouter's must be /auth/key.
export const VERIFY_PROBE_URLS = {
  gemini: (key) => `https://generativelanguage.googleapis.com/v1beta/models?key=${encodeURIComponent(key)}`,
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
};

// Classify a probe response into a verdict. `status` is the HTTP status
// (0 = no response: network/timeout/CORS), `bodyText` the response body
// (may be ''). Pure + unit-tested. The server (api/ai-pool.js) mirrors
// this logic in classifyVerifyProbe — keep the two in sync.
export function classifyVerifyResult(status, bodyText) {
  const body = String(bodyText || '').toLowerCase();
  if (!status) return { verdict: 'unknown', note: 'network_error' };
  // A 2xx is a pass regardless of body content — the body is only ever
  // read to explain a failure, never to second-guess a success.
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

// Probe fetch with its own 10 s budget (timedFetch is 60 s — a
// generation needs that, a metadata probe does not).
async function probeFetch(url, options) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), VERIFY_TIMEOUT_MS);
  try {
    return await fetch(url, { ...options, signal: ctrl.signal });
  } finally {
    clearTimeout(timer);
  }
}

async function probeDirect(providerId, keyValue) {
  const spec = VERIFY_PROBE_URLS[providerId];
  if (!spec) return { verdict: 'unknown', note: 'no_probe' };
  const url = typeof spec === 'function' ? spec(keyValue) : spec;
  const headers = providerId === 'gemini' ? {} : { Authorization: `Bearer ${keyValue}` };
  let res;
  try {
    res = await probeFetch(url, { method: 'GET', headers });
  } catch (e) {
    // Network error / timeout / CORS failure — says nothing about the key.
    return { verdict: 'unknown', note: e && e.name === 'AbortError' ? 'timeout' : 'network_error' };
  }
  let bodyText = '';
  try {
    if (typeof res.text === 'function') bodyText = await res.text();
  } catch {
    bodyText = '';
  }
  return classifyVerifyResult(res.status, String(bodyText || '').slice(0, 2000));
}

// Server-side probe for proxied providers (op=verify on api/ai-pool.js).
// The server returns { ok, verdict, note, masked, providerId } and
// never stores or logs the key (verify-and-discard).
async function probeViaServer(providerId, keyValue) {
  const idToken = await getPoolIdToken();
  if (!idToken) return { verdict: 'unknown', note: 'not_signed_in' };
  let res;
  try {
    res = await probeFetch('/api/ai-pool?op=verify', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${idToken}`,
      },
      body: JSON.stringify({ providerId, keyValue, idToken }),
    });
  } catch {
    return { verdict: 'unknown', note: 'network_error' };
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data || typeof data.verdict !== 'string') {
    return { verdict: 'unknown', note: 'server_error' };
  }
  return { verdict: data.verdict, note: data.note || '' };
}

// Re-pasting the same wrong value must not burn another probe: a fresh
// `invalid` verdict is cached in memory for 60 s (never persisted,
// never logged — the cache key is a hash, so no key material is kept).
// The TTL keeps the /api-load re-check honest: a key marked invalid
// yesterday is re-probed, not served from the cache.
const LAST_FAILED_VERIFY_TTL_MS = 60 * 1000;
const lastFailedVerify = new Map(); // hash -> { verdict, note, at }

function verifyCacheKey(providerId, keyValue) {
  let h = 5381;
  const s = `${providerId}:${keyValue}`;
  for (let i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) >>> 0;
  return `${providerId}:${h.toString(36)}`;
}

// Live-verify one key against its provider. Returns
// { verdict, note } — never throws for a probe outcome (only for an
// unknown provider or an empty value). The key value is never logged;
// failures carry status + provider only.
export async function verifyKey(providerId, keyValue) {
  const provider = getProvider(providerId);
  if (!provider) throw new Error(`Unknown provider: ${providerId}`);
  const value = String(keyValue || '').trim();
  if (!value) throw new Error('API key is empty.');
  const cacheKey = verifyCacheKey(providerId, value);
  const cached = lastFailedVerify.get(cacheKey);
  if (cached && Date.now() - cached.at <= LAST_FAILED_VERIFY_TTL_MS) {
    return { verdict: cached.verdict, note: cached.note, cached: true };
  }
  let result;
  if (provider.proxied) {
    result = await probeViaServer(providerId, value);
  } else {
    // One retry on `unknown` only — a transient blip must not decide.
    result = await probeDirect(providerId, value);
    if (result.verdict === 'unknown') result = await probeDirect(providerId, value);
  }
  if (result.verdict === 'invalid') {
    lastFailedVerify.set(cacheKey, { verdict: 'invalid', note: result.note, at: Date.now() });
    if (lastFailedVerify.size > 20) {
      lastFailedVerify.delete(lastFailedVerify.keys().next().value);
    }
  }
  return { verdict: result.verdict, note: result.note || '' };
}

// Test-only reset for the verify cache + the once-per-load re-check guard.
export function resetKeyVerificationState() {
  lastFailedVerify.clear();
  staleRecheckDone = false;
}

export async function addKey(provider, value, opts = {}) {
  const trimmed = (value || '').trim();
  if (!trimmed) throw new Error('API key is empty.');
  if (!isValidKeyFormat(provider, trimmed)) {
    const hint = keyFormatHint(provider);
    const name = (PROVIDERS.find((x) => x.id === provider) || {}).name || provider;
    throw new Error(`Invalid ${name} key.${hint ? ` Expected format: ${hint}.` : ''}`);
  }
  const store = readRawStoreForWrite();
  const list = store[provider] || [];
  const exists = list.some((k) => deobfuscate(k.value) === trimmed);
  if (exists) throw new Error('This key is already saved.');
  // Live verification FIRST: a wrong key is blocked — nothing is saved,
  // nothing is pooled, and the caller keeps the draft so the user can
  // fix a typo. `opts.allowUnverified` saves an `unknown` verdict
  // (provider unreachable) as 'unverified' instead of throwing; the key
  // is never pooled and never counts toward the quest until it verifies.
  const verdict = await verifyKey(provider, trimmed);
  if (verdict.verdict === 'invalid') {
    const found = PROVIDERS.find((x) => x.id === provider) || {};
    const err = new Error(
      `This key looks wrong — ${found.name || provider} said: invalid API key. ` +
      'Check the key on the provider\'s dashboard and try again.',
    );
    err.code = 'key-invalid';
    err.verdict = verdict;
    err.docsUrl = found.docsUrl || '';
    throw err;
  }
  if (verdict.verdict === 'unknown' && !opts.allowUnverified) {
    const name = (PROVIDERS.find((x) => x.id === provider) || {}).name || provider;
    const err = new Error(`Couldn't reach ${name}. Check your connection and try again.`);
    err.code = 'key-unverifiable';
    err.verdict = verdict;
    throw err;
  }
  const entry = makeKeyEntry(trimmed, list.length === 0);
  if (verdict.verdict === 'unknown') {
    entry.verified = 'unverified';
    entry.lastVerifiedAt = 0;
    entry.lastVerifyNote = verdict.note || 'network_error';
  } else {
    entry.verified = 'verified';
    entry.lastVerifiedAt = Date.now();
    entry.lastVerifyNote = verdict.note || null;
    // A 429 / quota verdict proves the key is REAL — it is stored as
    // verified, with a `limited` flag the badge reads as amber.
    if (verdict.verdict === 'rate_limited') entry.limited = 'rate';
    if (verdict.verdict === 'quota_exhausted') entry.limited = 'quota';
  }
  list.push(entry);
  store[provider] = list;
  writeRawStore(store);
  // Best-effort: contribute the key to the shared pool (the server
  // encrypts and stores it; the pool copy is never downloaded). This
  // is what fills the pool — without it the pool would stay empty.
  // Verified keys only: an unverified key must never pollute the pool.
  // Fire-and-forget: a failed contribution must never break saving.
  if (entry.verified === 'verified') {
    contributeKeyToPool(provider, trimmed, entry.lastVerifiedAt || 0).catch(() => {});
  }
  return { entry, verdict };
}

// Contribute one user key to the shared pool (POST /api/pool-contribute,
// rewritten to /api/ai-pool?op=contribute). Signed-in only; silent when
// signed out. The key value travels once, over the authenticated call,
// and is encrypted server-side — it is never stored or logged here.
// `verifiedAt` is client-attested (when the key last passed a live
// probe) and is stored on the pool doc for admin visibility.
async function contributeKeyToPool(providerId, keyValue, verifiedAt = 0) {
  const idToken = await getPoolIdToken();
  if (!idToken) return;
  try {
    await timedFetch('/api/pool-contribute', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${idToken}`,
      },
      body: JSON.stringify({ providerId, keyValue, idToken, verifiedAt: verifiedAt || 0 }),
    });
  } catch {
    /* best-effort only */
  }
}

// Client-side vault backfill: contribute every locally stored key to the
// shared pool (covers keys added before the contribute wiring, or while
// signed out and therefore never mirrored). Runs at most once per page
// load; server dedup makes repeats no-ops. Signed-in only, sequential
// and best-effort — a failure never surfaces to the user.
let localPoolBackfillDone = false;
export async function contributeAllLocalKeys() {
  if (localPoolBackfillDone) return { contributed: 0 };
  localPoolBackfillDone = true;
  const idToken = await getPoolIdToken();
  if (!idToken) return { contributed: 0 };
  const store = readRawStore();
  let contributed = 0;
  for (const [provider, list] of Object.entries(store || {})) {
    for (const entry of Array.isArray(list) ? list : []) {
      const value = deobfuscate(entry?.value || '');
      if (!value) continue;
      // Pool gate: only keys with live proof may join the pool — verified
      // by a probe, or proven by a successful generation (lastUsed > 0).
      // Never-tried legacy keys and unverified keys stay out, so a dead
      // key can no longer pollute the pool on page load.
      const proven = entry?.verified === 'verified' || Number(entry?.lastUsed || 0) > 0;
      if (!proven) continue;
      try {
        await timedFetch('/api/pool-contribute', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${idToken}`,
          },
          body: JSON.stringify({ providerId: provider, keyValue: value, idToken, verifiedAt: entry?.lastVerifiedAt || 0 }),
        });
        contributed += 1;
      } catch {
        /* best-effort per key */
      }
    }
  }
  return { contributed };
}

// Test-only reset for the once-per-load guard.
export function resetLocalPoolBackfill() {
  localPoolBackfillDone = false;
}

export function removeKey(provider, keyId) {
  const store = readRawStoreForWrite();
  const list = (store[provider] || []).filter((k) => k.id !== keyId);
  // If we removed the active key, promote the first remaining one.
  if (list.length && !list.some((k) => k.status === 'active')) {
    list[0].status = 'active';
  }
  store[provider] = list;
  writeRawStore(store);
}

export function setActiveKey(provider, keyId) {
  const store = readRawStoreForWrite();
  const list = store[provider] || [];
  list.forEach((k) => {
    if (k.id === keyId) k.status = 'active';
    else if (k.status === 'active') k.status = 'healthy';
  });
  store[provider] = list;
  writeRawStore(store);
}

function getActiveKeyValue(provider) {
  const list = listKeys(provider);
  if (!list.length) return null;
  const active = list.find((k) => k.status === 'active') || list[0];
  return active.value;
}

// ── Key health display (one definition, used by the shared badge) ──────
// Healthy = the key passed a live check within the last 24 h (or
// succeeded in a real generation since), AND it is not cooling down.
// Everything else is a qualified state — never a bare "Healthy".
// A key is "fresh" for 24 h after its last live check; older than that
// it is due a re-check (the /api-load re-check, or the Verify button).
export const KEY_VERIFY_FRESH_MS = 24 * 60 * 60 * 1000;
const VERIFY_ALL_SKIP_MS = 60 * 60 * 1000; // Verify-all skips keys checked within the last hour

// True auth errors only (wrong / revoked key) — NOT quota / billing,
// which prove the key is real but spent. isKeyAuthError() lumps quota
// in with auth for cooldown purposes; verification must not.
function isKeyWrongKeyError(err) {
  const msg = String(err?.message || '').toLowerCase();
  return /invalid|incorrect|unauthorized|forbidden|401|403|api_key_invalid/.test(msg);
}

// One shared status for a stored key entry. Pure + unit-tested.
//   verified  Verified · Healthy (green)
//   limited   Verified · Rate-limited / Verified · Quota used (amber)
//   unverified Not verified (grey) — never probed, or "added anyway"
//   cooling   Cooling down · ~Xm left (amber) — remaining time from
//             entry.cooldownMs, NOT a hardcoded 5 minutes
//   invalid   Wrong key (red) — a probe or a generation proved it wrong
//   recheck   Check again (grey-amber) — cooldown expired but the stale
//             unhealthy flag never cleared (the old badge showed
//             "Unhealthy" forever; this ends that)
export function getKeyDisplayStatus(entry) {
  const e = entry || {};
  const now = Date.now();
  const isUnhealthy = e.health === 'unhealthy' || e.status === 'unhealthy';
  const cooldownMs = Number(e.cooldownMs) || KEY_REHAB_MS;
  const cooldownLeftMs = isUnhealthy && e.lastFailedAt
    ? Math.max(0, Number(e.lastFailedAt) + cooldownMs - now)
    : 0;
  const base = {
    cooldownLeftMs,
    lastVerifiedAt: e.lastVerifiedAt || 0,
    lastVerifyNote: e.lastVerifyNote || '',
  };
  if (cooldownLeftMs > 0) {
    return { ...base, status: 'cooling', label: 'Cooling down', tone: 'amber' };
  }
  if (e.verified === 'invalid') {
    return { ...base, status: 'invalid', label: 'Wrong key', tone: 'red' };
  }
  if (isUnhealthy) {
    return { ...base, status: 'recheck', label: 'Check again', tone: 'amber' };
  }
  if (e.limited === 'rate') {
    return { ...base, status: 'limited', label: 'Verified · Rate-limited', tone: 'amber' };
  }
  if (e.limited === 'quota') {
    return { ...base, status: 'limited', label: 'Verified · Quota used', tone: 'amber' };
  }
  // Verified by a probe, or proven by a successful generation
  // (lastUsed > 0 covers legacy keys that work but were never probed).
  if (e.verified === 'verified' || Number(e.lastUsed) > 0) {
    return { ...base, status: 'verified', label: 'Verified · Healthy', tone: 'green' };
  }
  return { ...base, status: 'unverified', label: 'Not verified', tone: 'grey' };
}

// Verified status for one provider (UI rollup): 'verified' (≥1
// verified-healthy key), 'limited' (only limited / cooling keys),
// 'wrong' (every key invalid), 'unverified' (keys but none verified),
// 'empty' (no keys). Admin keys count as verified (admin-managed).
export function getProviderVerifiedStatus(providerId) {
  if (getEffectiveAdminKey(providerId)) return 'verified';
  const all = listKeys(providerId);
  if (!all.length) return 'empty';
  const states = all.map((k) => getKeyDisplayStatus(k).status);
  if (states.includes('verified')) return 'verified';
  if (states.includes('limited') || states.includes('cooling')) return 'limited';
  if (states.every((s) => s === 'invalid')) return 'wrong';
  return 'unverified';
}

// Write a probe verdict onto a stored key entry (add flow, per-key
// Verify, Verify-all, /api-load re-check). An `unknown` verdict carries
// no evidence, so it leaves the entry untouched. Returns true when a
// fresh verdict was written.
export function updateKeyVerification(providerId, keyId, verdict) {
  const v = verdict && verdict.verdict;
  if (v === 'unknown' || !v) return false;
  const store = readRawStoreForWrite();
  const list = store[providerId] || [];
  const entry = list.find((k) => k.id === keyId);
  if (!entry) return false;
  entry.verified = v === 'invalid' ? 'invalid' : 'verified';
  entry.lastVerifiedAt = Date.now();
  entry.lastVerifyNote = verdict.note || null;
  if (v === 'rate_limited') entry.limited = 'rate';
  else if (v === 'quota_exhausted') entry.limited = 'quota';
  else delete entry.limited;
  store[providerId] = list;
  writeRawStore(store);
  return true;
}

// Re-verify one stored key now (per-key Verify button). Returns the
// fresh verdict; the stored entry is updated when the probe produced
// evidence (`unknown` leaves it untouched).
export async function reverifyKey(providerId, keyId) {
  const entry = listKeys(providerId).find((k) => k.id === keyId);
  if (!entry) throw new Error('Key not found.');
  const verdict = await verifyKey(providerId, entry.value);
  updateKeyVerification(providerId, keyId, verdict);
  return verdict;
}

// Verify every stored key, sequentially (never parallel — provider RPM),
// skipping keys checked within the last hour. `onProgress(done, total)`
// is called after each key for the progress count. Returns
// { checked, changed }.
export async function verifyAllKeys(onProgress) {
  const store = readRawStore();
  const jobs = [];
  for (const [provider, list] of Object.entries(store || {})) {
    for (const entry of Array.isArray(list) ? list : []) {
      if (!entry || !entry.id) continue;
      if (entry.lastVerifiedAt && Date.now() - entry.lastVerifiedAt < VERIFY_ALL_SKIP_MS) continue;
      jobs.push({ provider, entry });
    }
  }
  let changed = 0;
  let done = 0;
  for (const job of jobs) {
    const value = deobfuscate(job.entry.value || '');
    if (value) {
      try {
        const verdict = await verifyKey(job.provider, value);
        if (updateKeyVerification(job.provider, job.entry.id, verdict)) changed += 1;
      } catch {
        /* one bad key must never stop the rest */
      }
    }
    done += 1;
    if (typeof onProgress === 'function') {
      try { onProgress(done, jobs.length); } catch {}
    }
  }
  return { checked: jobs.length, changed };
}

// Bounded /api-load re-check: re-probe keys whose last live check is
// older than 24 h, or that were never verified — only when the user
// opens /api, max one pass per page load, sequential, silent unless a
// verdict changed. Returns { checked, changed }.
let staleRecheckDone = false;
export async function recheckStaleKeys() {
  if (staleRecheckDone) return { checked: 0, changed: 0 };
  staleRecheckDone = true;
  const store = readRawStore();
  let checked = 0;
  let changed = 0;
  for (const [provider, list] of Object.entries(store || {})) {
    for (const entry of Array.isArray(list) ? list : []) {
      if (!entry || !entry.id) continue;
      const age = Date.now() - (Number(entry.lastVerifiedAt) || 0);
      const stale = entry.verified !== 'verified' || age > KEY_VERIFY_FRESH_MS;
      if (!stale) continue;
      const value = deobfuscate(entry.value || '');
      if (!value) continue;
      checked += 1;
      try {
        const verdict = await verifyKey(provider, value);
        if (updateKeyVerification(provider, entry.id, verdict)) changed += 1;
      } catch {
        /* one bad key must never stop the rest */
      }
    }
  }
  return { checked, changed };
}

// Live status from real usage data: 'ready' (healthy key or admin key),
// 'cooldown' (all keys parked after failures), 'empty' (no key saved).
export function getProviderStatus(providerId) {
  if (getEffectiveAdminKey(providerId)) return 'ready';
  const all = listKeys(providerId);
  if (!all.length) return 'empty';
  if (all.some((k) => isKeyEligible(k))) return 'ready';
  return 'cooldown';
}

export function isLegacyProvider(providerId) {
  const p = PROVIDERS.find((x) => x.id === providerId);
  return !!(p && p.legacy);
}

function markKeyUnhealthy(provider, keyValue, cooldownMs = KEY_REHAB_MS, err = null) {
  const store = readRawStoreForWrite();
  const list = store[provider] || [];
  const cooldown = Math.min(MAX_REHAB_MS, Math.max(KEY_REHAB_MS, cooldownMs));
  list.forEach((k) => {
    if (deobfuscate(k.value) === keyValue) {
      k.health = 'unhealthy';
      k.lastFailedAt = Date.now();
      k.cooldownMs = cooldown;
      // An auth-class failure is evidence the key is WRONG — record it
      // so the badge shows "Wrong key" instead of a bare cooldown.
      // Quota / rate-limit failures are NOT wrong keys: the key is real
      // but spent / throttled, so they only leave a note behind.
      if (err && isKeyWrongKeyError(err)) {
        k.verified = 'invalid';
        k.lastVerifyNote = 'invalid_api_key';
        k.lastVerifiedAt = Date.now();
      } else if (err && isRateLimitError(err)) {
        k.lastVerifyNote = 'rate_limited';
      } else if (err && isDailyQuotaError(err)) {
        k.lastVerifyNote = 'quota_exceeded';
      }
    }
  });
  store[provider] = list;
  writeRawStore(store);
}

// When a provider hits daily quota, ALL its keys are useless — mark them
// all unhealthy so the fallback chain skips the entire provider.
function markAllProviderKeysUnhealthy(provider, cooldownMs = QUOTA_REHAB_MS) {
  const store = readRawStoreForWrite();
  const list = store[provider] || [];
  const cooldown = Math.min(MAX_REHAB_MS, Math.max(KEY_REHAB_MS, cooldownMs));
  list.forEach((k) => {
    k.health = 'unhealthy';
    k.lastFailedAt = Date.now();
    k.cooldownMs = cooldown;
  });
  store[provider] = list;
  writeRawStore(store);
}

function markKeyUsed(provider, keyValue) {
  const store = readRawStoreForWrite();
  const list = store[provider] || [];
  list.forEach((k) => {
    if (deobfuscate(k.value) === keyValue) {
      k.lastUsed = Date.now();
      // Successful call rehabilitates the key.
      if (k.health === 'unhealthy') k.health = 'healthy';
      delete k.lastFailedAt;
      delete k.cooldownMs;
      // A successful generation is itself a live check: the key works.
      k.verified = 'verified';
      k.lastVerifiedAt = Date.now();
      k.lastVerifyNote = null;
      delete k.limited;
    }
  });
  store[provider] = list;
  writeRawStore(store);
}

// True when the key currently can be used. Unhealthy keys past their
// individual cooldown window are considered eligible again (best-effort).
// Quota-failed keys carry their own longer cooldown — see markKeyUnhealthy.
function isKeyEligible(k) {
  // Backwards-compat: older entries used `status === 'unhealthy'`; treat
  // it the same as the new `health === 'unhealthy'` flag.
  const isUnhealthy = k.health === 'unhealthy' || k.status === 'unhealthy';
  if (!isUnhealthy) return true;
  if (!k.lastFailedAt) return true;
  const cooldown = k.cooldownMs || KEY_REHAB_MS;
  return Date.now() - k.lastFailedAt > cooldown;
}

export function getSelectedProvider() {
  const stored = localStorage.getItem(PROVIDER_KEY);
  // A stored id from before a provider was removed (e.g. 'github') must
  // not leak through — fall back to Cloudflare instead of crashing in
  // getProvider(...).name / .modelId lookups.
  // Voice-only providers (Azure Speech) can never lead a text/vision
  // generation, so a stored voice-only id falls back like a removed id.
  return PROVIDERS.some((p) => p.id === stored && !p.voiceOnly) ? stored : 'cloudflare';
}

export function setSelectedProvider(provider) {
  const p = PROVIDERS.find((x) => x.id === provider);
  if (!p || p.voiceOnly) return;
  localStorage.setItem(PROVIDER_KEY, provider);
}

export function getAutoFallback() {
  // Permanent auto-fallback: the admin flag is the only switch. The
  // user localStorage toggle is read ONLY when the admin flag was
  // never set (e.g. before SettingsContext pushes settings) so old
  // browsers keep the previous default-ON behaviour.
  if (adminFallbackEnabled !== null) return adminFallbackEnabled;
  try {
    const v = localStorage.getItem(AUTO_FALLBACK_KEY);
    if (v === null) return true;
    return v === '1' || v === 'true';
  } catch {
    return true;
  }
}

// Admin-only fallback switch, pushed from SettingsContext (Builder D:
// `settings.api?.fallbackEnabled`, default true). `null` = never set.
let adminFallbackEnabled = null;

export function setAdminFallbackEnabled(enabled) {
  // `null`/`undefined` clears the flag (localStorage fallback applies
  // again); any other value coerces to boolean, defaulting to true.
  adminFallbackEnabled = enabled == null ? null : enabled !== false;
}

export function getAdminFallbackEnabled() {
  return adminFallbackEnabled;
}

export function setAutoFallback(enabled) {
  // No-op compat: the user toggle no longer controls routing (see
  // getAutoFallback / setAdminFallbackEnabled). Kept so old callers
  // (ApiKeysModal) don't break; the stored value is only honoured
  // while the admin flag was never set.
  try { localStorage.setItem(AUTO_FALLBACK_KEY, enabled ? '1' : '0'); } catch {}
}

// ---------------------------------------------------------------------------
// Admin-injected keys (per-user, provisioned by admin from the AdminPanel).
// These live on the user's Firestore doc and are pushed into this module
// from AuthContext whenever the user doc updates. They take priority over
// the user's own BYOK keys so premium users always burn admin quota first.
// ---------------------------------------------------------------------------
let adminKeys = {};

export function setAdminKeys(map) {
  // Accepts { groq: 'gsk_...', gemini: 'AIza...' } shape. Empty values
  // remove the entry. Called from AuthContext whenever userDoc changes.
  const clean = {};
  Object.entries(map || {}).forEach(([provider, value]) => {
    const v = String(value || '').trim();
    if (v) clean[provider] = v;
  });
  adminKeys = clean;
}

export function getAdminKeys() {
  return { ...adminKeys };
}

// Tier-scoped admin keys. Shape: { [planId]: { [providerId]: value } }.
// Pushed in from SettingsContext whenever app settings change. The user's
// current plan is pushed in from AuthContext. Per-user adminKeys take
// priority over tier keys; tier keys take priority over user-stored keys.
let tierAdminKeysMap = {};
let currentUserPlan = 'free';

export function setTierAdminKeys(map) {
  if (!map || typeof map !== 'object') {
    tierAdminKeysMap = {};
    return;
  }
  const out = {};
  Object.entries(map).forEach(([tier, providerMap]) => {
    if (!providerMap || typeof providerMap !== 'object') return;
    const cleaned = {};
    Object.entries(providerMap).forEach(([provider, value]) => {
      const v = String(value || '').trim();
      if (v) cleaned[provider] = v;
    });
    if (Object.keys(cleaned).length) out[String(tier).toLowerCase()] = cleaned;
  });
  tierAdminKeysMap = out;
}

export function setCurrentUserPlan(plan) {
  currentUserPlan = String(plan || 'free').toLowerCase();
}

export function getCurrentUserPlan() {
  return currentUserPlan;
}

function getEffectiveAdminKey(providerId) {
  if (adminKeys[providerId]) return adminKeys[providerId];
  const tierKeys = tierAdminKeysMap[currentUserPlan];
  if (tierKeys && tierKeys[providerId]) return tierKeys[providerId];
  return null;
}

export function hasAdminKey(provider) {
  return Boolean(getEffectiveAdminKey(provider));
}

// ---------------------------------------------------------------------------
// Site-wide API key policy (admin-controlled, pushed from SettingsContext).
//
//   mode 1 → user's own keys only. Admin keys are never consulted.
//   mode 2 → user keys first, admin keys as fallback (default).
//   mode 3 → admin keys only. User keys are ignored and the API Keys UI
//            is hidden — "API included".
//
// Anything unrecognised falls back to mode 2 so a corrupt or missing
// value can never break generation.
// ---------------------------------------------------------------------------
export const API_MODES = { USER_ONLY: 1, USER_THEN_ADMIN: 2, ADMIN_ONLY: 3 };

let apiMode = API_MODES.USER_THEN_ADMIN;

function normaliseApiMode(value) {
  const n = Number(value);
  if (n === API_MODES.USER_ONLY || n === API_MODES.ADMIN_ONLY) return n;
  return API_MODES.USER_THEN_ADMIN;
}

export function setApiMode(value) {
  apiMode = normaliseApiMode(value);
}

export function getApiMode() {
  return apiMode;
}

// True when the API Keys management UI should be hidden for users
// (mode 3 — the admin supplies everything).
export function isAdminApiIncluded() {
  return apiMode === API_MODES.ADMIN_ONLY;
}

// True when users are allowed to add/use their own keys (modes 1 & 2).
export function canUsersAddOwnKeys() {
  return apiMode !== API_MODES.ADMIN_ONLY;
}

// ---------------------------------------------------------------------------
// Per-plan Included API (per-plan version of mode 3): plans whose users
// use AI without adding their own keys. Pushed from SettingsContext
// (pushProviderConfig) as a flat { free: bool, [planId]: bool } map.
// `currentUserPlan` (set by AuthContext) decides whether the CURRENT
// user is included. Used by noKeyMessage so an included user with an
// empty plan hears "AI is not available right now" instead of being
// told to "add a key".
// ---------------------------------------------------------------------------
let includedApiPlans = null; // null = never pushed (treat as none included)

export function setIncludedApiPlans(map) {
  if (!map || typeof map !== 'object' || Array.isArray(map)) { includedApiPlans = null; return; }
  const out = {};
  for (const [k, v] of Object.entries(map)) out[String(k).toLowerCase()] = v === true;
  includedApiPlans = out;
}

export function isIncludedApiUser(plan = currentUserPlan) {
  if (!includedApiPlans) return false;
  return includedApiPlans[String(plan || 'free').toLowerCase()] === true;
}

// ---------------------------------------------------------------------------
// Shared API pool (client side).
//
// Pool keys are NEVER sent to the browser. A pool attempt is
// represented in the attempt plan as { source: 'pool', keyValue: null }
// and executed via POST /api/ai-pool, which picks a healthy pooled
// key server-side (Builder B). The call is authenticated with the
// signed-in user's Firebase ID token — the same pattern the Adobe
// Tracker uses (`currentUser.getIdToken()` in ToolAdobeTracker.jsx).
// The token provider is wired from AuthContext (Builder D); until it
// is registered, pool attempts are not built at all, and if no token
// is available at call time the pool attempt fails fast so the
// generation falls through to admin keys instead of failing.
// ---------------------------------------------------------------------------

// () => Promise<string|null> — wired by AuthContext to
// `auth.currentUser?.getIdToken()`. Null = signed out / not wired.
let idTokenProvider = null;
let poolEnabled = true;

export function setIdTokenProvider(fn) {
  idTokenProvider = typeof fn === 'function' ? fn : null;
}

export function setPoolEnabled(enabled) {
  poolEnabled = enabled !== false;
}

export function isPoolAvailable() {
  return poolEnabled && !!idTokenProvider;
}

async function getPoolIdToken() {
  if (!idTokenProvider) return null;
  try {
    const token = await idTokenProvider();
    return typeof token === 'string' && token ? token : null;
  } catch {
    return null;
  }
}

/**
 * Call one provider through the server-side shared pool.
 * The pool key is picked server-side; the browser never sees it.
 * @returns {Promise<string>} the provider's raw response text
 */
export async function callPoolProvider(providerId, prompt, imageBase64, mimeType, opts, signal) {
  const idToken = await getPoolIdToken();
  if (!idToken) {
    throw new Error('Shared pool unavailable: sign in to use pooled keys.');
  }
  const body = { providerId, prompt, imageBase64, mimeType };
  if (opts && Number(opts.maxTokens)) body.maxTokens = Number(opts.maxTokens);
  if (opts && opts.textMode) body.textMode = true;
  const response = await timedFetch('/api/ai-pool', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${idToken}`,
    },
    body: JSON.stringify(body),
  }, signal);
  const data = await response.json().catch(() => ({}));
  if (!response.ok || data.ok === false) {
    throw new Error(data.message || `Pool request failed (${response.status}).`);
  }
  const text = data.text ?? data.response ?? '';
  if (!text) throw new Error('Pool returned an empty response.');
  return text;
}

// Vault (shared pool) TTS — Cartoon Story Maker voice (Gemini + Azure).
// Same auth + server-side key selection as callPoolProvider above, but
// op=tts returns audio (base64) instead of text. The pooled key is
// picked, cooled down and rotated entirely server-side; it never
// reaches the browser. Errors carry `.status` + `.code` so the voice
// engine can park/switch exactly like a direct key failure.
export async function callPoolTts(text, voice, style, signal, providerId = 'gemini') {
  const idToken = await getPoolIdToken();
  if (!idToken) {
    const e = new Error('Shared pool unavailable: sign in to use pooled keys.');
    e.code = 'pool-unavailable';
    throw e;
  }
  const response = await timedFetch('/api/ai-pool?op=tts', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${idToken}`,
    },
    body: JSON.stringify({ providerId, text, voice, style: style || '' }),
  }, signal);
  const data = await response.json().catch(() => ({}));
  if (!response.ok || data.ok === false || !data.audioBase64) {
    const e = new Error(data.error || data.message || `Pool voice request failed (${response.status}).`);
    e.status = response.status;
    e.code = data.code || 'pool-failed';
    if (Number(data.retryAfterMs) > 0) e.retryAfterMs = Number(data.retryAfterMs);
    if (Number.isFinite(Number(data.poolHealthy))) e.poolHealthy = Number(data.poolHealthy);
    throw e;
  }
  return {
    audioBase64: data.audioBase64,
    mimeType: data.mimeType || '',
    poolHealthy: Number(data.poolHealthy) || 0,
    poolTried: Number(data.poolTried) || 0,
  };
}

// Own/admin Azure Speech TTS — Cartoon Story Maker voice. The user's
// own composite "REGION:KEY" value travels once per line over the
// authenticated op=tts relay; the server calls Azure and returns only
// audio, storing/logging nothing. This mirrors the contribute/verify
// trust pattern and avoids relying on unverified browser CORS for
// Azure Speech REST. Pooled Azure keys never take this path — they
// stay server-side via callPoolTts above.
export async function callDirectAzureTts(keyValue, text, voice, style, signal) {
  const idToken = await getPoolIdToken();
  if (!idToken) {
    const e = new Error('Azure voice relay unavailable: sign in to use your Azure key.');
    e.code = 'pool-unavailable';
    throw e;
  }
  const response = await timedFetch('/api/ai-pool?op=tts', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${idToken}`,
    },
    body: JSON.stringify({ providerId: 'azure', keyValue, text, voice, style: style || '' }),
  }, signal);
  const data = await response.json().catch(() => ({}));
  if (!response.ok || data.ok === false || !data.audioBase64) {
    const e = new Error(data.error || data.message || `Azure voice request failed (${response.status}).`);
    e.status = response.status;
    e.code = data.code || 'direct-failed';
    if (Number(data.retryAfterMs) > 0) e.retryAfterMs = Number(data.retryAfterMs);
    throw e;
  }
  return {
    audioBase64: data.audioBase64,
    mimeType: data.mimeType || '',
    poolHealthy: 0,
    poolTried: 1,
  };
}

// How many pooled (vault) keys for a provider are healthy right now.
// Counts only — key values never leave the server. Used by the voice
// banner so it can show own/admin + vault honestly instead of only
// the keys visible in the browser. Returns null when the pool is
// unavailable (signed out / disabled / unreachable): callers must
// show "unknown", never a made-up number.
export async function getPoolKeyCount(providerId = 'gemini') {
  if (!isPoolAvailable()) return null;
  const idToken = await getPoolIdToken();
  if (!idToken) return null;
  try {
    const response = await timedFetch('/api/ai-pool?op=pool-count', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${idToken}`,
      },
      body: JSON.stringify({ providerId }),
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok || data.ok === false) return null;
    return {
      healthy: Number(data.healthy) || 0,
      ttsReady: Number(data.ttsReady) || 0,
      total: Number(data.total) || 0,
    };
  } catch {
    return null;
  }
}

// ---------------------------------------------------------------------------
// Admin key cooldown.
//
// In mode 2/3 every user shares the same admin keys. Without a cooldown a
// single exhausted admin key would fail for every user in turn. When an
// admin key fails we park it for a window (default 10 min, longer for
// quota errors) and skip it in buildAttemptPlan until the window passes.
//
// Kept in localStorage so it survives a page reload, and in memory so the
// hot path never touches storage. Only the *admin* key strings are keyed
// here — user BYOK keys keep their existing per-key cooldown logic.
// ---------------------------------------------------------------------------
const ADMIN_COOLDOWN_KEY = 'csvtree_admin_key_cooldown_v1';
const ADMIN_KEY_REHAB_MS = 10 * 60 * 1000;      // transient failure
const ADMIN_QUOTA_REHAB_MS = 45 * 60 * 1000;    // quota / daily exhaustion
const ADMIN_MAX_REHAB_MS = 3 * 60 * 60 * 1000;  // never park longer than 3h

// Map of `${providerId}|${masked}` → expiry epoch ms.
let adminCooldowns = null;

function loadAdminCooldowns() {
  if (adminCooldowns) return adminCooldowns;
  adminCooldowns = {};
  try {
    const raw = localStorage.getItem(ADMIN_COOLDOWN_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      const now = Date.now();
      Object.entries(parsed || {}).forEach(([k, v]) => {
        if (typeof v === 'number' && v > now) adminCooldowns[k] = v;
      });
    }
  } catch {}
  return adminCooldowns;
}

function persistAdminCooldowns() {
  try {
    // Prune expired entries before writing so the blob stays small.
    const now = Date.now();
    const live = {};
    Object.entries(loadAdminCooldowns()).forEach(([k, v]) => {
      if (v > now) live[k] = v;
    });
    adminCooldowns = live;
    localStorage.setItem(ADMIN_COOLDOWN_KEY, JSON.stringify(live));
  } catch {}
}

function adminKeyId(providerId, keyValue) {
  // Store by mask, not the raw secret — the cooldown blob is readable.
  return `${providerId}|${maskKey(keyValue)}`;
}

function isAdminKeyCoolingDown(providerId, keyValue) {
  const map = loadAdminCooldowns();
  const id = adminKeyId(providerId, keyValue);
  const until = map[id];
  if (!until) return false;
  if (Date.now() >= until) {
    delete map[id];
    persistAdminCooldowns();
    return false;
  }
  return true;
}

function markAdminKeyCooldown(providerId, keyValue, err) {
  const map = loadAdminCooldowns();
  let cooldown = ADMIN_KEY_REHAB_MS;
  if (isDailyQuotaError(err)) cooldown = ADMIN_QUOTA_REHAB_MS;
  const hinted = parseRetryHintMs(err);
  if (hinted && hinted > 0) cooldown = Math.max(cooldown, hinted + 5_000);
  cooldown = Math.min(ADMIN_MAX_REHAB_MS, cooldown);
  map[adminKeyId(providerId, keyValue)] = Date.now() + cooldown;
  persistAdminCooldowns();
}

function clearAdminKeyCooldown(providerId, keyValue) {
  const map = loadAdminCooldowns();
  const id = adminKeyId(providerId, keyValue);
  if (map[id]) {
    delete map[id];
    persistAdminCooldowns();
  }
}

// Parse the string form of a retry hint without needing an Error object.
function parseRetryHintMs(err) {
  const msg = String(err?.message || err || '');
  const m1 = msg.match(/retry in\s+(?:(\d+)\s*m)?\s*([\d.]+)\s*s/i);
  if (m1) {
    const minutes = parseInt(m1[1] || '0', 10);
    const seconds = parseFloat(m1[2] || '0');
    return Math.round((minutes * 60 + seconds) * 1000);
  }
  const m2 = msg.match(/try again in\s+(\d+)\s*minutes?/i);
  if (m2) return parseInt(m2[1], 10) * 60 * 1000;
  return null;
}

// ---------------------------------------------------------------------------
// Enabled providers list (admin-controlled site-wide).
// Pushed in from SettingsContext. Empty/undefined means "all enabled".
// ---------------------------------------------------------------------------
let enabledProviders = null;

export function setEnabledProviders(map) {
  if (!map) {
    enabledProviders = null;
    return;
  }
  const out = {};
  Object.entries(map).forEach(([k, v]) => {
    out[k] = v !== false;
  });
  enabledProviders = out;
}

export function isProviderEnabled(providerId) {
  if (!enabledProviders) return true;
  return enabledProviders[providerId] !== false;
}

export function listEnabledProviders() {
  return PROVIDERS.filter((p) => isProviderEnabled(p.id));
}

// ---------------------------------------------------------------------------
// Per-provider access tier (admin-controlled site-wide).
//
// Each enabled provider can be marked 'free' (every signed-in user can use
// it) or 'pro' (only paid users — anyone whose plan is not 'free' — can
// use it). Defaults to 'free'. Free-plan users still see/use a 'pro'
// provider when an admin has provisioned a per-user override key for them.
// ---------------------------------------------------------------------------
let providerAccessMap = null;

export function setProviderAccess(map) {
  if (!map) {
    providerAccessMap = null;
    return;
  }
  const out = {};
  Object.entries(map).forEach(([k, v]) => {
    out[k] = v === 'pro' ? 'pro' : 'free';
  });
  providerAccessMap = out;
}

export function getProviderTier(providerId) {
  if (!providerAccessMap) return 'free';
  return providerAccessMap[providerId] === 'pro' ? 'pro' : 'free';
}

// True when a user on `plan` (defaults to the currently-signed-in user's
// plan) is allowed to use `providerId`. Free users can use 'free'-tier
// providers; 'pro'-tier providers require a paid plan. Per-user admin
// keys bypass the check so an admin can hand a single user access without
// upgrading their whole plan.
export function canUseProviderOnPlan(providerId, plan = currentUserPlan) {
  if (!isProviderEnabled(providerId)) return false;
  const tier = getProviderTier(providerId);
  if (tier === 'free') return true;
  const normalized = String(plan || 'free').toLowerCase();
  if (normalized !== 'free') return true;
  // Free user — only allowed if a per-user admin override key is set
  // for this provider. Tier-keys do not bypass tier gating (a free
  // user with no per-user key shouldn't be able to consume the 'pro'
  // tier admin pool).
  return Boolean(adminKeys[providerId]);
}

// Build the ordered list of (provider, source) slots for a single
// generation — one slot per (provider, source) pair, in sequence (B):
//
//   1. USER phase: one slot per provider that has >=1 eligible user
//      key, in PROVIDER_PRIORITY_ORDER.
//   2. VAULT phase: one slot per provider (pool access only — the
//      server tries its pooled keys for that provider), same order.
//   3. ADMIN phase: one slot per provider with an effective admin key,
//      same order — the final safety net.
//
// A slot's job walks that provider's eligible keys in order (active
// key first, then least-recently-used) until one succeeds or all fail,
// so a quest-complete user (2 keys x 5 providers) no longer needs a
// per-key cap to reach the vault. The whole plan is capped at
// MAX_ATTEMPTS slots; the hedged race (apiHedge.js, 4s stagger) means
// the cap is a worst-case bound, not typical cost — most generations
// run 1-2 concurrent calls.
//
// Modes (unchanged semantics, new order):
//   MODE 1 (user only): user phase + vault phase, no admin slots.
//   MODE 2 (user -> admin fallback): all three phases (default).
//   MODE 3 (admin only): admin phase only; user keys and pool ignored.
//
// Auto-fallback OFF (admin-only switch, settings.api.fallbackEnabled)
// restricts the plan to the FIRST provider in priority order (Gemini)
// across all three phases — there is no "selected provider" any more,
// so the old "selected provider only" meaning is gone. Fallback stays
// fully admin-controlled, exactly as before (no user-facing toggle).
//
// Provider order is the fixed PROVIDER_PRIORITY_ORDER — latency
// ranking (apiLatency) no longer orders anything, though record()
// keeps collecting stats for admin analytics. The selected provider
// no longer leads; getSelectedProvider() stays exported for compat
// (cache keys, pre-checks) but its value is vestigial for routing.
//
// Unhealthy user keys still in cooldown are dropped from the slot
// entirely (no last-resort tail): retrying a known-bad key only burns
// timeout budget. Admin keys in cooldown are dropped outright.
export const MAX_ATTEMPTS = 15;

// Fixed provider priority order (quality-first, user-decided
// 2026-11-23): Gemini first, then Groq, Mistral, OpenRouter,
// Cloudflare. Briefly changed to a limit-first order on 2026-11-23
// 23:03 and reverted the same day at 23:05 ("age gemini deo") —
// quality first, fallback covers the tight limits.
export const PROVIDER_PRIORITY_ORDER = ['gemini', 'groq', 'mistral', 'openrouter', 'cloudflare'];

// Priority order first, then any other enabled + plan-allowed
// provider in PROVIDERS declaration order — so a provider the admin
// re-enables later (e.g. OpenAI) slots in after the five instead of
// never being tried. Voice-only providers (Azure Speech) are excluded:
// they have no text/vision generation call and must never enter a
// metadata attempt plan.
export function orderedProviders() {
  const seen = new Set();
  const out = [];
  for (const id of PROVIDER_PRIORITY_ORDER) {
    if (!seen.has(id) && PROVIDERS.some((p) => p.id === id && !p.voiceOnly) && isProviderEnabled(id) && canUseProviderOnPlan(id)) {
      out.push(id);
      seen.add(id);
    }
  }
  for (const p of PROVIDERS) {
    if (!seen.has(p.id) && !p.voiceOnly && isProviderEnabled(p.id) && canUseProviderOnPlan(p.id)) {
      out.push(p.id);
      seen.add(p.id);
    }
  }
  return out;
}

// True when the stored key is still eligible RIGHT NOW (re-reads the
// store). Used inside a slot's key walk: an earlier key in the same
// slot may have parked the whole provider (quota failure), in which
// case the remaining keys must be skipped, not retried.
function isKeyCurrentlyEligible(providerId, keyValue) {
  const found = listKeys(providerId).find((k) => k.value === keyValue);
  return !!found && isKeyEligible(found);
}

// True when the provider can lead a generation right now: it has at
// least one eligible own key, a non-cooling admin key, or pool access.
function providerHasHealthyAttempt(providerId) {
  if (!isProviderEnabled(providerId)) return false;
  if (!canUseProviderOnPlan(providerId)) return false;
  if (listKeys(providerId).some((k) => isKeyEligible(k))) return true;
  if (apiMode !== API_MODES.USER_ONLY) {
    const adminKey = getEffectiveAdminKey(providerId);
    if (adminKey && !isAdminKeyCoolingDown(providerId, adminKey)) return true;
  }
  if (apiMode !== API_MODES.ADMIN_ONLY && isPoolAvailable()) return true;
  return false;
}

export function buildAttemptPlan() {
  const includeFallback = getAutoFallback();
  const mode = apiMode;
  // Fallback OFF: Gemini only — the first provider in priority order,
  // all three phases for that provider. (If Gemini is disabled live,
  // the health gate below yields an empty plan instead.)
  const providers = includeFallback ? orderedProviders() : [PROVIDER_PRIORITY_ORDER[0]];

  const userSlots = [];
  const poolSlots = [];
  const adminSlots = [];

  function pushUserSlot(providerId) {
    if (mode === API_MODES.ADMIN_ONLY) return;
    const all = listKeys(providerId);
    if (!all.length) return;
    const active = all.find((k) => k.status === 'active');
    const others = all.filter((k) => k !== active).sort((a, b) => (a.lastUsed || 0) - (b.lastUsed || 0));
    const ordered = active ? [active, ...others] : others;
    const keys = [];
    for (const k of ordered) {
      if (!isKeyEligible(k)) continue;
      keys.push({ keyValue: k.value, keyMasked: maskKey(k.value), adminProvided: false });
    }
    if (!keys.length) return;
    // Top-level keyValue/keyMasked mirror the first key so existing
    // readers (callbacks, tests) keep working; the job walks `keys`.
    const first = keys[0];
    userSlots.push({ providerId, source: 'user', keys, keyValue: first.keyValue, keyMasked: first.keyMasked, adminProvided: false });
  }

  function pushPoolSlot(providerId) {
    if (mode === API_MODES.ADMIN_ONLY) return;
    if (!isPoolAvailable()) return;
    poolSlots.push({ providerId, source: 'pool', keys: [{ keyValue: null, keyMasked: 'pool', adminProvided: false }], keyValue: null, keyMasked: 'pool', adminProvided: false });
  }

  function pushAdminSlot(providerId) {
    if (mode === API_MODES.USER_ONLY) return;
    const effectiveAdminKey = getEffectiveAdminKey(providerId);
    if (!effectiveAdminKey) return;
    if (isAdminKeyCoolingDown(providerId, effectiveAdminKey)) return;
    adminSlots.push({ providerId, source: 'admin', keys: [{ keyValue: effectiveAdminKey, keyMasked: maskKey(effectiveAdminKey), adminProvided: true }], keyValue: effectiveAdminKey, keyMasked: maskKey(effectiveAdminKey), adminProvided: true });
  }

  for (const providerId of providers) {
    if (!providerHasHealthyAttempt(providerId)) continue;
    pushUserSlot(providerId);
    pushPoolSlot(providerId);
    pushAdminSlot(providerId);
  }

  // Sequence (B): every user slot first, then every vault slot, then
  // admin slots as the final safety net. Capped at MAX_ATTEMPTS.
  return [...userSlots, ...poolSlots, ...adminSlots].slice(0, MAX_ATTEMPTS);
}

// Voice entries for Cartoon Story Maker (Gemini + Azure Speech).
// Azure is voiceOnly, so it never appears in buildAttemptPlan above;
// this mirrors the same phase/mode/toggle/plan/cooldown rules for the
// voice providers only: own keys first (providers in the given order),
// then one vault entry per provider, then admin keys. The vault entry
// carries no key — the server picks pooled keys. Plan gating for the
// vault itself (Pro/included only) is applied by the caller/server.
export function buildVoiceEntries(providerIds = ['gemini', 'azure']) {
  const mode = apiMode;
  const providers = (Array.isArray(providerIds) ? providerIds : [])
    .filter((id) => PROVIDERS.some((p) => p.id === id));
  // Admin auto-fallback OFF means first-provider-only, exactly as in
  // buildAttemptPlan.
  const ordered = getAutoFallback() ? providers : providers.slice(0, 1);
  const userEntries = [];
  const poolEntries = [];
  const adminEntries = [];
  const seen = new Set();
  for (const providerId of ordered) {
    if (!isProviderEnabled(providerId)) continue;
    if (!canUseProviderOnPlan(providerId)) continue;
    if (mode !== API_MODES.ADMIN_ONLY) {
      const all = listKeys(providerId);
      const active = all.find((k) => k.status === 'active');
      const others = all.filter((k) => k !== active).sort((a, b) => (a.lastUsed || 0) - (b.lastUsed || 0));
      for (const k of active ? [active, ...others] : others) {
        if (!k.value || !isKeyEligible(k)) continue;
        const id = `${providerId}:${k.value}`;
        if (seen.has(id)) continue;
        seen.add(id);
        userEntries.push({ providerId, key: k.value, source: 'user' });
      }
      if (isPoolAvailable()) {
        poolEntries.push({ providerId, key: null, id: `pool:${providerId}`, source: 'pool' });
      }
    }
    if (mode !== API_MODES.USER_ONLY) {
      const adminKey = getEffectiveAdminKey(providerId);
      if (adminKey && !isAdminKeyCoolingDown(providerId, adminKey)) {
        const id = `${providerId}:${adminKey}`;
        if (!seen.has(id)) {
          seen.add(id);
          adminEntries.push({ providerId, key: adminKey, source: 'admin' });
        }
      }
    }
  }
  return [...userEntries, ...poolEntries, ...adminEntries];
}

// ---------------------------------------------------------------------------
// Backwards-compatible getApiKeys / saveApiKeys (used by legacy code)
// ---------------------------------------------------------------------------

export function getApiKeys() {
  const out = {};
  PROVIDERS.forEach((p) => {
    const v = getActiveKeyValue(p.id);
    if (v) out[p.id] = v;
  });
  return out;
}

export async function saveApiKeys(keys) {
  // Treat as "set the active key for this provider, replacing any prior key".
  // Async now: every key goes through the verify flow, and failures are
  // collected and thrown at the end — never swallowed silently the way
  // the old try/catch did (a failed verify must be visible, not lost).
  const failures = [];
  for (const [provider, value] of Object.entries(keys || {})) {
    if (!value) continue;
    const existing = listKeys(provider);
    if (existing.some((k) => k.value === value)) continue;
    try {
      await addKey(provider, value);
    } catch (err) {
      failures.push({ provider, message: err?.message || 'Could not add key.' });
    }
  }
  if (failures.length) {
    const err = new Error(failures.map((f) => `${f.provider}: ${f.message}`).join('; '));
    err.failures = failures;
    throw err;
  }
  return { saved: true };
}

// ---------------------------------------------------------------------------
// Image compression (canvas-based)
// ---------------------------------------------------------------------------

const COMPRESSED_MIME = 'image/jpeg';
const MAX_DIMENSION = 1024;
const JPEG_QUALITY = 0.85;

export async function compressImage(file, maxDim = MAX_DIMENSION, quality = JPEG_QUALITY) {
  // Vector formats (SVG / AI / EPS) can't go straight into the vision model —
  // hand them to the rasterizer first.
  const { isVectorFile, rasterizeVector } = await import('./vectorRasterizer');
  const name = String(file?.name || '').toLowerCase();
  const isEps = name.endsWith('.eps') || name.endsWith('.ai');
  if (isVectorFile(file)) {
    try {
      let out;
      if (isEps) {
        const { epsToJpgPreview } = await import('./epsConverter');
        out = await epsToJpgPreview(file, 200);
      } else {
        out = await rasterizeVector(file);
      }
      if (out.placeholder) {
        return {
          blob: out.blob,
          originalSize: file.size,
          compressedSize: out.blob.size,
          mimeType: out.mimeType || 'image/jpeg',
          isPlaceholder: true,
          filenameFallback: out.filenameFallback || file.name,
        };
      }
      return {
        blob: out.blob,
        originalSize: file.size,
        compressedSize: out.blob.size,
        mimeType: out.mimeType || 'image/jpeg',
      };
    } catch (err) {
      // Re-throw a clear message instead of sending unusable bytes upstream.
      throw new Error(`Could not read ${file.name}: ${err.message}`);
    }
  }
  // Video files can't go straight into the vision model either — extract
  // the first usable frame (HTML5 <video> seek) and send that. A video
  // with no decodable frame is rejected here instead of failing every
  // provider attempt downstream.
  if (file.type && file.type.startsWith('video/')) {
    try {
      const { extractVideoFrame } = await import('./mediaPreview');
      const out = await extractVideoFrame(file);
      return {
        blob: out.blob,
        originalSize: file.size,
        compressedSize: out.blob.size,
        mimeType: out.mimeType || 'image/jpeg',
        isVideoFrame: true,
        width: out.width,
        height: out.height,
      };
    } catch (err) {
      throw new Error(`Could not read video ${file.name}: ${err.message}`);
    }
  }
  // PSD: rasterize through the PSD decoder (embedded thumbnail first, else
  // raw/RLE planar decode). A failed decode returns a placeholder, which
  // the workbench marks so the prompt is never hallucinated from it.
  if (name.endsWith('.psd') || file.type === 'image/vnd.adobe.photoshop') {
    try {
      const { rasterizePsd } = await import('./psdPreview');
      const out = await rasterizePsd(file);
      if (out.placeholder) {
        return {
          blob: out.blob,
          originalSize: file.size,
          compressedSize: out.blob.size,
          mimeType: out.mimeType || 'image/jpeg',
          isPlaceholder: true,
          filenameFallback: out.filenameFallback || file.name,
        };
      }
      return {
        blob: out.blob,
        originalSize: file.size,
        compressedSize: out.blob.size,
        mimeType: out.mimeType || 'image/jpeg',
        width: out.width,
        height: out.height,
      };
    } catch (err) {
      throw new Error(`Could not read ${file.name}: ${err.message}`);
    }
  }
  if (!file || !file.type || !file.type.startsWith('image/')) {
    return { blob: file, originalSize: file?.size || 0, compressedSize: file?.size || 0, mimeType: file?.type || 'image/jpeg' };
  }
  // SVG / GIF preserve as-is (canvas would lose structure / animation).
  if (/svg|gif/.test(file.type)) {
    return { blob: file, originalSize: file.size, compressedSize: file.size, mimeType: file.type };
  }

  const img = await loadImage(file);
  const { width, height } = scaleDown(img.naturalWidth, img.naturalHeight, maxDim);
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  ctx.drawImage(img, 0, 0, width, height);

  // Alpha detection: PNG / WebP can carry transparency. Sampled scan
  // (every 4th pixel) drives the "transparent background" wording in the
  // prompt and the ALPHA badge in the workbench. JPEG has no alpha.
  let hasAlpha = false;
  if (file.type === 'image/png' || file.type === 'image/webp') {
    try {
      const data = ctx.getImageData(0, 0, width, height).data;
      for (let i = 3; i < data.length; i += 16) {
        if (data[i] < 250) { hasAlpha = true; break; }
      }
    } catch { /* tainted canvas: leave hasAlpha false */ }
  }

  const blob = await new Promise((resolve) => canvas.toBlob(resolve, COMPRESSED_MIME, quality));
  if (!blob) {
    return { blob: file, originalSize: file.size, compressedSize: file.size, mimeType: file.type, hasAlpha };
  }
  return {
    blob,
    originalSize: file.size,
    compressedSize: blob.size,
    mimeType: COMPRESSED_MIME,
    hasAlpha,
  };
}

function loadImage(file) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      resolve(img);
    };
    img.onerror = (e) => {
      URL.revokeObjectURL(url);
      reject(e);
    };
    img.src = url;
  });
}

function scaleDown(w, h, maxDim) {
  if (w <= maxDim && h <= maxDim) return { width: w, height: h };
  const ratio = Math.min(maxDim / w, maxDim / h);
  return { width: Math.round(w * ratio), height: Math.round(h * ratio) };
}

function blobToBase64(blob) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result.split(',')[1]);
    reader.onerror = reject;
    reader.readAsDataURL(blob);
  });
}

// ---------------------------------------------------------------------------
// Per-provider RPM throttle
//
// Each provider has its own queue. Calls wait until they fit in a sliding
// 60-second window. Avoids the 429s that otherwise shatter free-tier runs.
// ---------------------------------------------------------------------------

const rpmTimestamps = {};

async function rpmGate(providerId, signal) {
  if (signal?.aborted) throw abortError();
  const provider = getProvider(providerId);
  const limit = provider.rpm || 30;
  const window = 60_000;
  const now = Date.now();
  rpmTimestamps[providerId] = (rpmTimestamps[providerId] || []).filter((t) => now - t < window);
  if (rpmTimestamps[providerId].length >= limit) {
    const oldest = rpmTimestamps[providerId][0];
    const waitMs = window - (now - oldest) + 50;
    await abortableSleep(waitMs, signal);
    return rpmGate(providerId, signal);
  }
  rpmTimestamps[providerId].push(Date.now());
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function abortError() {
  if (typeof DOMException === 'function') {
    return new DOMException('The operation was aborted.', 'AbortError');
  }
  const err = new Error('The operation was aborted.');
  err.name = 'AbortError';
  return err;
}

// Sleep that rejects promptly when the hedge loser is aborted, so a
// cancelled attempt does not sit in the RPM queue for up to 60s.
function abortableSleep(ms, signal) {
  if (!signal) return sleep(ms);
  if (signal.aborted) return Promise.reject(abortError());
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      signal.removeEventListener('abort', onAbort);
      resolve();
    }, ms);
    const onAbort = () => {
      clearTimeout(timer);
      reject(abortError());
    };
    signal.addEventListener('abort', onAbort, { once: true });
  });
}

function nowMs() {
  return typeof performance !== 'undefined' && performance.now
    ? performance.now()
    : Date.now();
}

// ---------------------------------------------------------------------------
// Retry wrapper with exponential backoff
// ---------------------------------------------------------------------------

// Retries per (provider,key) attempt for transient spikes (e.g. Gemini
// "high demand"). Any further fallback is handled by the cross-provider
// rotation, so we keep the inner retry to a single attempt to fail fast
// and rotate. REQUEST_TIMEOUT is 60s because vision models routinely
// need 20-60s for a full response; the old 22s timeout aborted calls
// that would have succeeded and burned two retries on each abort.
const RETRY_DELAYS = [500];
const REQUEST_TIMEOUT = 60_000;
// Long-generation override (Magic Layer Pro writes a whole SVG in one
// call, which can take 1-4 minutes). Set only inside withLongGeneration.
let requestTimeoutOverride = 0;

async function withRetry(providerId, fn, externalSignal) {
  let lastErr;
  for (let attempt = 0; attempt <= RETRY_DELAYS.length; attempt++) {
    try {
      await rpmGate(providerId, externalSignal);
      return await fn(externalSignal);
    } catch (err) {
      lastErr = err;
      // Hedge loser aborted: never retry a cancelled attempt.
      if (externalSignal?.aborted) throw err;
      if (!isRetryable(err) || attempt === RETRY_DELAYS.length) throw err;
      await sleep(RETRY_DELAYS[attempt]);
    }
  }
  throw lastErr;
}

function isRetryable(err) {
  const msg = String(err?.message || '').toLowerCase();
  if (err?.name === 'AbortError') return true;
  if (/timeout|aborted|network|fetch|econn|temporarily|overloaded|5\d\d/.test(msg)) return true;
  // Don't retry rate-limits inline — rotate to the next key/provider so we
  // don't burn ~2 min waiting on a key that's already over quota.
  return false;
}

// Auth / quota errors are key-specific — mark the key unhealthy so the
// rotation skips it for the relevant cooldown. Anything else is just bad
// luck on this attempt and the key is left untouched.
function isKeyAuthError(err) {
  const msg = String(err?.message || '').toLowerCase();
  if (/invalid|incorrect|unauthorized|forbidden|401|403/.test(msg)) return true;
  if (/insufficient_quota|exceeded.*quota|billing|payment|account.*disabled/.test(msg)) return true;
  return false;
}

function isRateLimitError(err) {
  const msg = String(err?.message || '').toLowerCase();
  return /rate.?limit|too.?many.?requests|429/.test(msg);
}

// Daily / hard quota signals. These warrant a long cooldown so we don't
// keep retrying a key that won't recover for hours.
function isDailyQuotaError(err) {
  const msg = String(err?.message || '').toLowerCase();
  if (/free_tier_requests|tokens.?per.?day|tpd|requests.?per.?day|rpd/.test(msg)) return true;
  if (/exceeded.*quota|quota.*exceeded|insufficient_quota/.test(msg)) return true;
  return false;
}

// Pick an appropriate cooldown for a failed key: respect the provider's
// retry hint when present, otherwise fall back to a sensible default.
function cooldownForError(err) {
  const hinted = parseRetryHintMs(err);
  if (hinted && hinted > 0) {
    return Math.min(MAX_REHAB_MS, Math.max(KEY_REHAB_MS, hinted + 5_000));
  }
  if (isDailyQuotaError(err)) return QUOTA_REHAB_MS;
  return KEY_REHAB_MS;
}

async function timedFetch(url, options, externalSignal) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), requestTimeoutOverride || REQUEST_TIMEOUT);
  let onExternalAbort = null;
  if (externalSignal) {
    if (externalSignal.aborted) {
      clearTimeout(timer);
      throw abortError();
    }
    onExternalAbort = () => ctrl.abort();
    externalSignal.addEventListener('abort', onExternalAbort, { once: true });
  }
  try {
    return await fetch(url, { ...options, signal: ctrl.signal });
  } finally {
    clearTimeout(timer);
    if (onExternalAbort) externalSignal.removeEventListener('abort', onExternalAbort);
  }
}

// Hedge delay for the attempt race (ms). Tunable for tests / admin
// tuning; default is HEDGE_DELAY_MS (4s) from apiHedge.js.
export { HEDGE_DELAY_MS };
let hedgeDelayMs = HEDGE_DELAY_MS;

export function setHedgeDelayMs(ms) {
  const n = Number(ms);
  if (Number.isFinite(n) && n >= 0) hedgeDelayMs = n;
}

export function getHedgeDelayMs() {
  return hedgeDelayMs;
}

/**
 * Run the attempt plan with hedged racing (see apiHedge.js).
 * `jobs` is one `(signal) => Promise<value>` per plan entry; the
 * first success wins and losers are aborted. Returns the winner as
 * `{ value, index }`; throws the race error when every job fails.
 */
async function runAttemptsHedged(plan, jobs) {
  return raceWithHedge(jobs, { hedgeMs: hedgeOverrideMs || hedgeDelayMs });
}

let hedgeOverrideMs = 0;

/**
 * Run `fn` with a longer browser request timeout and a long hedge delay,
 * for calls that generate a very long answer (Magic Layer Pro's SVG).
 * Without it the 60s timeout aborts a call that is still writing, and
 * the 4s hedge starts extra providers in parallel, burning their quota.
 * A failing attempt still moves on to the next provider at once.
 */
export async function withLongGeneration(fn, { timeoutMs = 240_000, hedgeMs = 200_000 } = {}) {
  const prevT = requestTimeoutOverride;
  const prevH = hedgeOverrideMs;
  requestTimeoutOverride = timeoutMs;
  hedgeOverrideMs = hedgeMs;
  try {
    return await fn();
  } finally {
    requestTimeoutOverride = prevT;
    hedgeOverrideMs = prevH;
  }
}

// ---------------------------------------------------------------------------
// Prompt builder
// ---------------------------------------------------------------------------

// Resolve the user-configured prompt-length bounds, accepting either the
// new min/max pair or the legacy single `promptLength` value (used by old
// callers / saved bulk-options) so the controller still works during
// migration. Returns sane defaults when nothing is configured.
// Title character bounds. Mirrors resolvePromptBounds — accepts the new
// titleLengthMin/Max pair, falls back to the legacy single titleLength,
// then to sensible defaults. Always keeps at least a 5-char gap so the
// model isn't asked for an impossible exact length.
function resolveTitleBounds(options) {
  const fromMin = Number(options.titleLengthMin);
  const fromMax = Number(options.titleLengthMax);
  const legacy = Number(options.titleLength);
  let min = Number.isFinite(fromMin) ? fromMin : null;
  let max = Number.isFinite(fromMax) ? fromMax : null;
  if (min == null && max == null && Number.isFinite(legacy)) {
    const half = Math.max(10, Math.round(legacy * 0.3));
    min = Math.max(20, legacy - half);
    max = Math.max(min + 5, legacy + Math.round(half / 2));
  }
  if (min == null) min = 40;
  if (max == null) max = Math.max(min + 5, 100);
  if (min > max) [min, max] = [max, min];
  if (max - min < 5) max = min + 5;
  // Platform cap wins over the user's own max (Freepik 100 chars, Adobe /
  // Shutterstock 200, Dreamstime 130 via DREAMSTIME_LIMITS). When the cap
  // sits below the user's min, the min is pulled down too — the platform
  // limit is a hard upload constraint, not a preference.
  max = platformTitleMax(options.platform, max);
  if (min > max) min = Math.max(5, max - 5);
  if (max - min < 5) max = min + 5;
  return { min, max };
}

// Keyword count bounds. Accepts the new keywordsCountMin/Max pair and
// the legacy single keywordsCount (which used to be max-only with min
// hard-coded at `count - 3`). Defaults match the old behaviour so an
// unconfigured caller still gets a reasonable target.
function resolveKeywordBounds(options) {
  const fromMin = Number(options.keywordsCountMin);
  const fromMax = Number(options.keywordsCountMax);
  const legacyMin = Number(options.kwMin);
  const legacyMax = Number(options.kwMax);
  const legacySingle = Number(options.keywordsCount);
  let min = Number.isFinite(fromMin)
    ? fromMin
    : Number.isFinite(legacyMin) ? legacyMin : null;
  let max = Number.isFinite(fromMax)
    ? fromMax
    : Number.isFinite(legacyMax) ? legacyMax : null;
  if (min == null && max == null && Number.isFinite(legacySingle)) {
    max = legacySingle;
    min = Math.max(5, legacySingle - 3);
  }
  if (min == null) min = 20;
  if (max == null) max = Math.max(min + 1, 30);
  if (min > max) [min, max] = [max, min];
  if (max - min < 1) max = min + 1;
  // Never ask for (or keep) more keywords than the platform accepts.
  return platformKeywordBounds(options.platform, min, max);
}

function resolvePromptBounds(options) {
  const fromMin = Number(options.promptLengthMin);
  const fromMax = Number(options.promptLengthMax);
  const legacy  = Number(options.promptLength);
  let min = Number.isFinite(fromMin) ? fromMin : null;
  let max = Number.isFinite(fromMax) ? fromMax : null;
  if (min == null && max == null && Number.isFinite(legacy)) {
    // Treat the legacy single value as a max ceiling with a 60% floor.
    max = legacy;
    min = Math.max(50, Math.round(legacy * 0.6));
  }
  if (min == null) min = 300;
  if (max == null) max = Math.max(min + 50, 700);
  if (min > max) [min, max] = [max, min];
  // Always keep at least a small gap so the LLM isn't asked for an
  // impossible point-length.
  if (max - min < 50) max = min + 50;
  return { min, max };
}

// Re-prompt used when the first response undershoots the user's minimum
// length. Feeds the current text back to the model and tells it exactly
// how many characters short it is so it can extend with concrete detail
// instead of fluff.
function buildExtendPrompt(currentText, min, max) {
  const have = (currentText || '').length;
  const deficit = Math.max(0, min - have);
  const target = Math.round((min + max) / 2);
  return `Below is a text-to-image prompt that is too short. Extend it so it is at least ${min} characters and at most ${max} characters long. Aim for around ${target} characters total. Add concrete sensory details — texture, palette, lens, light direction, mood, foreground/background — rather than padding with filler or repeating phrases. Keep the original subject and style intact.\n\nCurrent prompt (${have} chars, ${deficit} short of the minimum):\n${currentText}\n\nOUTPUT RULES:\n- Return ONLY the extended prompt as plain text, no markdown, no JSON, no quotes.\n- Do NOT prepend "Extended:" or any other label.\n- Do NOT use code fences.`;
}

// Re-prompt used in metadata mode when the LLM's title undershoots the
// configured minimum character count. Vision LLMs habitually return
// 40-70 char titles regardless of the schema's STRICT instruction, so
// we feed the current title back and ask for a longer version with
// extra descriptive detail. The retry only fires when titleBoundsOk
// is false AND length < min; over-length titles are already handled
// by the deterministic word-boundary truncation in enforceUserSettings.
function buildTitleExtendPrompt(currentTitle, tMin, tMax, negativeTitleWords) {
  const have = (currentTitle || '').length;
  const deficit = Math.max(0, tMin - have);
  const target = Math.round((tMin + tMax) / 2);
  let p = `The microstock title below is too short. Rewrite it so the new title is at least ${tMin} characters and at most ${tMax} characters long. Aim for around ${target} characters. Keep the same subject as the current title and stay accurate to the image — add concrete descriptors (material, colour, mood, setting, style, composition) instead of padding with filler or repeating words.\n\nCurrent title (${have} chars, ${deficit} short of the minimum):\n${currentTitle}\n\nOUTPUT RULES:\n- Return ONLY the new title as plain text, no quotes, no markdown, no JSON.\n- Do NOT prepend "Title:" or any other label.\n- Do NOT use code fences.\n- Keep it SEO-friendly, no filler words like "amazing", "stunning", "beautiful" unless visually justified.`;
  if (negativeTitleWords) p += `\n- Do NOT include any of these words: ${negativeTitleWords}`;
  return p;
}

// Strip whatever wrapping a vision LLM puts around a single-line title
// reply (quotes, "Title:" prefix, code fences, surrounding JSON). Falls
// back to the trimmed raw text — never throws.
function extractTitleText(raw) {
  if (!raw) return '';
  let text = String(raw).trim();
  const fence = text.match(/^```(?:json|text)?\s*\n?([\s\S]*?)\n?```$/i);
  if (fence) text = fence[1].trim();
  if (text.startsWith('{')) {
    try {
      const obj = JSON.parse(text);
      if (typeof obj.title === 'string' && obj.title.trim()) return obj.title.trim();
    } catch {
      const m = text.match(/"title"\s*:\s*"((?:[^"\\]|\\.)*)"/);
      if (m) return m[1].trim();
    }
  }
  // First non-empty line, with common prefixes / quotes stripped.
  const firstLine = text.split(/\r?\n/).map((s) => s.trim()).find(Boolean) || '';
  return firstLine
    .replace(/^["'`*]+|["'`*]+$/g, '')
    .replace(/^(?:title|new title|rewritten title)\s*[:-]\s*/i, '')
    .trim();
}

// Re-prompt used in metadata mode when the keyword array undershoots the
// configured minimum. We feed back the existing keywords and ask for
// only the deficit, with strict instructions not to repeat any. The
// result is merged with the first-pass list, deduped case-insensitively.
function buildKeywordsExtendPrompt(existingKeywords, kMin, kMax, negativeKeywords) {
  const have = existingKeywords.length;
  const need = Math.max(0, kMin - have);
  const ask = Math.min(kMax - have, Math.max(need, Math.round((kMin + kMax) / 2) - have));
  const list = existingKeywords.map((k) => `- ${k}`).join('\n');
  let p = `The image already has these ${have} keywords:\n${list}\n\nReturn ${ask} ADDITIONAL keywords for the same image. Total should land between ${kMin} and ${kMax}.\n\nRULES:\n- Do NOT repeat any keyword already listed above (case-insensitive).\n- Keep keywords short (1-3 words each), descriptive, and relevant to the subject, style, mood, composition or lighting.\n- Return ONLY a JSON array of strings, no markdown, no prose, no code fences.\nExample format: ["keyword one", "keyword two", "keyword three"]`;
  if (negativeKeywords) p += `\n- Do NOT include any of these: ${negativeKeywords}`;
  return p;
}

export function buildPrompt(options) {
  const {
    mode, platform, titleMin, titleMax, descMin, descMax,
    singleWordKw, silhouette, transparent, customPrompt, prohibitedWords,
    whiteBackground, cameraParameters, negativePromptWords,
    prefix, suffix, negativeTitleWords, negativeKeywords,
  } = options;

  // Admin master prompt (Firestore master_prompts, active only): prepended
  // verbatim so it overrides the defaults below where they conflict. When
  // none is active the hardcoded prompt is the whole instruction (fallback).
  const masterPrompt = String(options.masterPrompt || '').trim();
  const masterBlock = masterPrompt
    ? `ADMIN MASTER PROMPT — follow these instructions first; they override the defaults below where they conflict:\n${masterPrompt}\n\n`
    : '';

  if (mode === 'img2prompt') {
    const { min, max } = resolvePromptBounds(options);
    // Vision LLMs love to wrap output in JSON / markdown fences even when
    // told not to. The instructions below are reinforced by client-side
    // parsing in extractImg2PromptText() so a non-compliant response is
    // still salvaged. The length instruction is repeated in a couple of
    // forms because models routinely ignore single-line length hints.
    const target = Math.round((min + max) / 2);
    let p = `Analyze this image and write a single creative text-to-image prompt that could recreate it. Be specific about subjects, composition, lighting, style and mood.\n\nLENGTH REQUIREMENT (STRICT):\n- The prompt MUST be at least ${min} characters long.\n- The prompt MUST be at most ${max} characters long.\n- Aim for around ${target} characters. Count characters carefully.\n- If the natural description is short, add concrete sensory details (texture, palette, lens, light direction, mood) until you reach at least ${min} characters \u2014 do NOT pad with filler or repeat sentences.\n\nIMPORTANT OUTPUT RULES:\n- Return ONLY the prompt as plain text.\n- Do NOT wrap it in JSON, an object, or quotes.\n- Do NOT include keys like "prompt", "negative_prompt", "style", "aspect_ratio".\n- Do NOT use markdown code fences.\n- Do NOT prepend a label, preface or explanation.`;
    if (whiteBackground) p += '\nNote: scene is on a clean white background.';
    if (cameraParameters) p += '\nInclude camera parameters (lens, aperture, shutter speed) if appropriate.';
    if (negativePromptWords) p += `\nAvoid these words: ${negativePromptWords}.`;
    if (prohibitedWords) p += `\nSTRICTLY DO NOT use any of these prohibited words anywhere in the prompt: ${prohibitedWords}.`;
    if (silhouette) p += '\nIf the image is a silhouette, describe its clean outline and note the silhouette.';
    if (transparent) p += '\nIf the image has a transparent or white background, note it.';
    if (options.hasAlpha) p += '\nNote: the image has a transparent background — mention it.';
    if (customPrompt) p += `\nAdditional instructions: ${customPrompt}`;
    return masterBlock + p;
  }

  const isFreepik = platform === 'freepik';
  const isDream = platform === 'dreamstime';
  // Adobe Stock and Freepik use the title only — the description field is
  // left empty for them (platformRules.js).
  const descEmpty = platformDescriptionMode(platform) === 'empty';
  // Dreamstime measures the description in CHARACTERS (≤ 756), not words.
  const descUnit = isDream ? 'chars' : 'words';
  const dMin = isDream ? Number(options.descriptionCharMin) || 50 : descMin;
  const dMax = isDream ? Number(options.descriptionCharMax) || 756 : descMax;
  // Strict char bound for title + strict count bound for keywords. We
  // still pass the legacy `titleMin/Max` word range because vision LLMs
  // think more naturally in words than in raw char counts — the char
  // bound is the contract, the word range is a hint.
  const { min: tcMin, max: tcMax } = resolveTitleBounds(options);
  const { min: kcMin, max: kcMax } = resolveKeywordBounds(options);
  const titleCharTarget = Math.round((tcMin + tcMax) / 2);
  const keywordTarget = Math.round((kcMin + kcMax) / 2);
  const schema = [
    `  "title": "descriptive title between ${tcMin} and ${tcMax} characters",`,
    descEmpty
      ? '  "description": ""'
      : `  "description": "detailed description between ${dMin} and ${dMax} ${descUnit}",`,
    `  "keywords": ["keyword1", "keyword2", ...]`,
  ];
  if (isFreepik) {
    schema.push('  ,"prompt": "single text-to-image prompt that could recreate this image, max 250 chars"');
    schema.push('  ,"baseModel": "leonardo"');
  }
  if (isDream) {
    schema.push('  ,"categories": ["<up to 3 Dreamstime category names>"]');
  }

  let prompt = `You are a microstock metadata expert. Analyze this image and generate metadata optimized for ${platform === 'general' ? 'all microstock platforms' : platform}.
 
Generate the following in valid JSON format:
{
${schema.join('\n')}
}

Requirements:
- Title (STRICT): MUST be between ${tcMin} and ${tcMax} characters long. Aim for around ${titleCharTarget} characters. Count characters carefully. ~${titleMin}-${titleMax} words. Descriptive and SEO-friendly.
- Keywords (STRICT): MUST return between ${kcMin} and ${kcMax} keywords. Aim for around ${keywordTarget} keywords. Each keyword should be 1-3 words${singleWordKw ? ', prefer single-word keywords where possible' : ''}. No duplicates.
${descEmpty
    ? '- Description: return an empty string ("") — this platform uses the title only, no description.'
    : `- Description: ${dMin} to ${dMax} ${descUnit}, natural and detailed`}${
    isFreepik
      ? `\n- Prompt: a single creative text-to-image prompt (under 250 characters) that captures the subject, style, lighting and composition\n- Base model: always set to "leonardo"`
      : ''
  }`;

  if (silhouette) prompt += '\n- If the image contains silhouettes, include silhouette-related keywords';
  if (transparent) prompt += '\n- If the image has a transparent/white background, mention it in the metadata';
  if (options.hasAlpha) prompt += '\n- The image has a transparent background — say so in the title/description (e.g. "isolated on a transparent background") and include a "transparent background" keyword';
  const stripWords = platformStripWords(platform);
  if (stripWords.length) prompt += `\n- Do NOT use any of these words in the keywords or the title: ${stripWords.join(', ')}`;
  if (prefix) prompt += `\n- Always start the title with: "${prefix}"`;
  if (suffix) prompt += `\n- Always end the title with: "${suffix}"`;
  if (negativeTitleWords) prompt += `\n- Do NOT use any of these words in the title: ${negativeTitleWords}`;
  if (negativeKeywords) prompt += `\n- Do NOT include any of these as keywords: ${negativeKeywords}`;
  if (prohibitedWords) prompt += `\n- STRICTLY NEVER use any of these prohibited words anywhere (title, description, keywords): ${prohibitedWords}`;
  if (customPrompt) prompt += `\n\nAdditional instructions: ${customPrompt}`;
  if (isDream) {
    const catNames = DREAMSTIME_CATEGORIES.map((c) => c.name).join(', ');
    prompt += `\n- Dreamstime categories: pick up to 3 of [${catNames}] that best fit the image and return them as the "categories" array (names, not numbers).`;
    if (options.isAIGenerated) {
      prompt += `\n- This image IS AI-generated: finish the description with exactly "${AI_DISCLOSURE}" as its last sentence, and include the "Illustrations & Clipart / AI generated" category.`;
    }
    prompt += `\n- Avoid ALL CAPS, avoid a title identical to the description, and keep every keyword relevant to what is actually visible.`;
  }

  prompt += '\n\nReturn ONLY valid JSON, no markdown formatting or code blocks.';
  return masterBlock + prompt;
}

// ---------------------------------------------------------------------------
// Provider call functions
// ---------------------------------------------------------------------------

// Path to the in-app Vercel serverless function that proxies CORS-blocked
// providers. Same-origin in production; pointing at the live deployment
// for local dev avoids running the function locally just to test.
const PROXY_PATH = '/api/ai-proxy';

function withProxy(endpoint, headers, opts) {
  if (!opts?.proxy) return { url: endpoint, headers };
  return {
    url: PROXY_PATH,
    headers: { ...headers, 'X-Proxy-Url': endpoint },
  };
}

// Some OpenAI-compatible providers (notably Cloudflare Workers AI and a
// few others) return the assistant message `content` as an array of
// parts (`[{type:'text', text:'...'}, ...]`) instead of a plain string.
// Normalise to a string so downstream parsers (`parseMetadataResponse`,
// `extractImg2PromptText`) don't crash on `.replace is not a function`.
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

async function callOpenAICompatible(endpoint, headers, modelId, prompt, imageBase64, mimeType, opts) {
  const hasImage = typeof imageBase64 === 'string' && imageBase64.length > 32 && imageBase64 !== 'null';
  const content = hasImage
    ? [
        { type: 'text', text: prompt },
        { type: 'image_url', image_url: { url: `data:${mimeType || 'image/jpeg'};base64,${imageBase64}` } },
      ]
    : [{ type: 'text', text: prompt }];
  const { url, headers: finalHeaders } = withProxy(endpoint, headers, opts);
  const response = await timedFetch(url, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...finalHeaders,
    },
    body: JSON.stringify({
      model: modelId,
      messages: [{ role: 'user', content }],
      temperature: 0.3,
      max_tokens: (opts && Number(opts.maxTokens)) || 1024,
    }),
  }, opts?.signal);

  if (!response.ok) {
    const err = await response.json().catch(() => ({}));
    const msg = err.error?.message || err.message || `HTTP ${response.status}`;
    throw new Error(msg);
  }
  const data = await response.json();
  const text = normaliseContent(data.choices?.[0]?.message?.content);
  if (!text) throw new Error('Empty response from provider.');
  return text;
}

async function callGroq(apiKey, prompt, imageBase64, mimeType, opts) {
  // Groq free/on-demand tiers enforce OTPM 1000 — keep under 1000 but
  // high enough for JSON metadata (~600 tokens). Halve-retry handles spikes.
  const capped = { ...(opts || {}), maxTokens: Math.min(Number((opts && opts.maxTokens) || 1024), 800) };
  return callOpenAICompatible(
    'https://api.groq.com/openai/v1/chat/completions',
    { Authorization: `Bearer ${apiKey}` },
    (opts && opts.modelOverride) || getProvider('groq').modelId,
    prompt,
    imageBase64,
    mimeType,
    capped,
  );
}

async function callMistral(apiKey, prompt, imageBase64, mimeType, opts) {
  return callOpenAICompatible(
    'https://api.mistral.ai/v1/chat/completions',
    { Authorization: `Bearer ${apiKey}` },
    (opts && opts.modelOverride) || getProvider('mistral').modelId,
    prompt,
    imageBase64,
    mimeType,
    opts,
  );
}

async function callOpenAI(apiKey, prompt, imageBase64, mimeType, opts) {
  try {
    return await callOpenAICompatible(
      'https://api.openai.com/v1/chat/completions',
      { Authorization: `Bearer ${apiKey}` },
      (opts && opts.modelOverride) || getProvider('openai').modelId,
      prompt,
      imageBase64,
      mimeType,
      opts,
    );
  } catch (err) {
    const msg = String(err.message || '');
    if (/insufficient_quota|exceeded.*quota/i.test(msg)) {
      throw new Error('OpenAI: account has no billing/credit. Add a payment method at platform.openai.com → billing.');
    }
    if (/invalid.*api.*key|incorrect.*api.*key/i.test(msg)) {
      throw new Error('OpenAI: invalid API key.');
    }
    throw err;
  }
}

async function callOpenRouter(apiKey, prompt, imageBase64, mimeType, opts) {
  return callOpenAICompatible(
    'https://openrouter.ai/api/v1/chat/completions',
    {
      Authorization: `Bearer ${apiKey}`,
      'HTTP-Referer': typeof window !== 'undefined' ? window.location.origin : 'https://csvtree.app',
      'X-Title': 'CSV Tree',
    },
    (opts && opts.modelOverride) || getProvider('openrouter').modelId,
    prompt,
    imageBase64,
    mimeType,
    opts,
  );
}

async function callCloudflare(apiKey, prompt, imageBase64, mimeType, opts) {
  // The user provides the key as "ACCOUNT_ID:API_TOKEN" because the URL
  // requires the account id. Either order of identifier vs token would
  // require parsing — colon-separated is the simplest format that doesn't
  // collide with normal Cloudflare token character sets.
  const sep = apiKey.indexOf(':');
  if (sep <= 0) {
    throw new Error('Cloudflare key must be formatted as "ACCOUNT_ID:API_TOKEN".');
  }
  const accountId = apiKey.slice(0, sep).trim();
  const token = apiKey.slice(sep + 1).trim();
  if (!accountId || !token) {
    throw new Error('Cloudflare key must include both account id and token.');
  }

  // Cloudflare's OpenAI-compatible endpoint (`/ai/v1/chat/completions`)
  // silently drops `image_url` content parts for the Llama 4 Scout vision
  // model — confirmed by a Cloudflare community report. The model then
  // returns `choices[0].message.content === null` and we surface that as
  // "Empty response from provider." Use the native `/ai/run/{model}`
  // endpoint instead; it accepts the OpenAI-style multimodal content
  // array and returns the assistant text under `result.response`.
  //   https://community.cloudflare.com/t/openai-compatible-endpoint-ignores-image-url-content/876962
  const modelId = (opts && opts.modelOverride) || getProvider('cloudflare').modelId;
  const endpoint = `https://api.cloudflare.com/client/v4/accounts/${encodeURIComponent(accountId)}/ai/run/${modelId}`;
  const { url, headers: finalHeaders } = withProxy(
    endpoint,
    { Authorization: `Bearer ${token}` },
    { proxy: true },
  );
  const hasImage = typeof imageBase64 === 'string' && imageBase64.length > 32 && imageBase64 !== 'null';
  const content = hasImage
    ? [
        { type: 'text', text: prompt },
        { type: 'image_url', image_url: { url: `data:${mimeType || 'image/jpeg'};base64,${imageBase64}` } },
      ]
    : [{ type: 'text', text: prompt }];
  const response = await timedFetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...finalHeaders },
    body: JSON.stringify({
      messages: [{ role: 'user', content }],
      max_tokens: 1024,
      temperature: 0.3,
    }),
  }, opts?.signal);

  if (!response.ok) {
    const errBody = await response.json().catch(() => ({}));
    const cfErr = Array.isArray(errBody.errors) && errBody.errors.length
      ? errBody.errors.map((e) => e.message || String(e)).join('; ')
      : null;
    const msg = cfErr || errBody.error?.message || errBody.message || `HTTP ${response.status}`;
    throw new Error(msg);
  }

  const data = await response.json();
  // The native endpoint can return 200 OK with `success: false` when the
  // upstream model rejected the request — surface those errors instead
  // of treating an empty body as a generic empty response.
  if (data && data.success === false) {
    const cfErr = Array.isArray(data.errors) && data.errors.length
      ? data.errors.map((e) => e.message || String(e)).join('; ')
      : 'Cloudflare returned success: false.';
    throw new Error(cfErr);
  }
  // Native shape: `{ result: { response: "..." } }`. When the prompt asks
  // for JSON output, Llama 4 Scout on `/ai/run` returns `result.response`
  // as a parsed object (e.g. `{ title, description, keywords }`) rather
  // than a string — so checking only for `typeof === 'string'` falls
  // through to "Empty response from Cloudflare Workers AI." even on a
  // perfectly valid generation. Stringify objects so downstream
  // `parseMetadataResponse` / `extractImg2PromptText` can re-parse them.
  // Some chat models on `/ai/run` also expose
  // `result.choices[0].message.content` (OpenAI hybrid), and a handful
  // return the OpenAI shape at the top level — try each in order.
  const r = data.result || data;
  let text = '';
  if (typeof r.response === 'string') {
    text = r.response;
  } else if (r.response && typeof r.response === 'object') {
    try { text = JSON.stringify(r.response); } catch { text = ''; }
  }
  if (!text) text = normaliseContent(r.choices?.[0]?.message?.content);
  if (!text) text = normaliseContent(data.choices?.[0]?.message?.content);
  if (!text) {
    throw new Error('Empty response from Cloudflare Workers AI.');
  }
  return text;
}

async function callNvidia(apiKey, prompt, imageBase64, mimeType, opts) {
  return callOpenAICompatible(
    'https://integrate.api.nvidia.com/v1/chat/completions',
    { Authorization: `Bearer ${apiKey}` },
    (opts && opts.modelOverride) || getProvider('nvidia').modelId,
    prompt,
    imageBase64,
    mimeType,
    { ...(opts || {}), proxy: true },
  );
}

async function callTogether(apiKey, prompt, imageBase64, mimeType, opts) {
  return callOpenAICompatible(
    'https://api.together.xyz/v1/chat/completions',
    { Authorization: `Bearer ${apiKey}` },
    (opts && opts.modelOverride) || getProvider('together').modelId,
    prompt,
    imageBase64,
    mimeType,
    opts,
  );
}

async function callSambaNova(apiKey, prompt, imageBase64, mimeType, opts) {
  // SambaNova blocks browser CORS — must go through the app proxy.
  // Meta-Llama-3.3-70B-Instruct is text-only: drop the image like
  // callCerebras does, otherwise vision attempts 400 or silently
  // ignore the image.
  void imageBase64; void mimeType;
  return callOpenAICompatible(
    'https://api.sambanova.ai/v1/chat/completions',
    { Authorization: `Bearer ${apiKey}` },
    (opts && opts.modelOverride) || getProvider('sambanova').modelId,
    prompt,
    null,
    null,
    { ...(opts || {}), proxy: true },
  );
}

async function callDeepInfra(apiKey, prompt, imageBase64, mimeType, opts) {
  return callOpenAICompatible(
    'https://api.deepinfra.com/v1/openai/chat/completions',
    { Authorization: `Bearer ${apiKey}` },
    (opts && opts.modelOverride) || getProvider('deepinfra').modelId,
    prompt,
    imageBase64,
    mimeType,
    opts,
  );
}

async function callCerebras(apiKey, prompt, imageBase64, mimeType, opts) {
  // Cerebras hosts text-only models on the free tier — drop the image
  // payload but keep the prompt. The deterministic post-processing in
  // enforceUserSettings() still applies whatever the LLM returns.
  void imageBase64; void mimeType;
  const response = await timedFetch('https://api.cerebras.ai/v1/chat/completions', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify({
      model: (opts && opts.modelOverride) || getProvider('cerebras').modelId,
      messages: [
        { role: 'user', content: prompt },
      ],
      temperature: 0.3,
      max_tokens: 1024,
    }),
  }, opts?.signal);
  if (!response.ok) {
    const err = await response.json().catch(() => ({}));
    throw new Error(err.error?.message || err.message || `Cerebras error: ${response.status}`);
  }
  const data = await response.json();
  const text = normaliseContent(data.choices?.[0]?.message?.content);
  if (!text) throw new Error('Cerebras returned empty response.');
  return text;
}

async function callCohere(apiKey, prompt, imageBase64, mimeType, opts) {
  // Cohere v2 chat API has its own schema, but it accepts the same
  // multipart user content shape used by OpenAI: { type: "text" } and
  // { type: "image_url", image_url: { url: data-uri } }.
  const response = await timedFetch('https://api.cohere.com/v2/chat', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify({
      model: (opts && opts.modelOverride) || getProvider('cohere').modelId,
      messages: [
        {
          role: 'user',
          content: [
            { type: 'text', text: prompt },
            { type: 'image_url', image_url: { url: `data:${mimeType};base64,${imageBase64}` } },
          ],
        },
      ],
      temperature: 0.3,
    }),
  }, opts?.signal);
  if (!response.ok) {
    const err = await response.json().catch(() => ({}));
    throw new Error(err.message || err.error || `Cohere error: ${response.status}`);
  }
  const data = await response.json();
  // v2 chat returns { message: { content: [{ type: 'text', text }] } }.
  const text = normaliseContent(data.message?.content);
  if (text) return text;
  if (typeof data.text === 'string') return data.text;
  throw new Error('Cohere returned empty response.');
}

async function callGemini(apiKey, prompt, imageBase64, mimeType, opts) {
  // Order is tuned for free-tier daily quotas: -lite variants have far
  // higher RPD allowances than the full models. We try them first so a
  // single key survives a long batch run, and only fall through to the
  // pricier full models when -lite returns 404 / unsupported. Quota
  // errors short-circuit the loop — a quota failure on -lite means the
  // whole key is exhausted for the day and trying -flash with the same
  // key just burns time before we rotate to the next key/provider.
  // 2.0 and 1.5 families are retired; 2.5-flash-lite is access-limited
  // (404 for new projects). Primary ids verified 2026-11-20 against
  // Google's model pages; gemini-2.5-flash is kept last because Google
  // routes it to gemini-3.5-flash-lite from 2026-12-01.
  const defaultModels = [
    'gemini-3.5-flash-lite',
    'gemini-3.8-flash',
    'gemini-3.1-flash-lite',
    'gemini-2.5-flash',
  ];
  // A caller that needs quality over quota (Magic Layer Pro draws a whole
  // design) can ask for its own model order via opts.geminiModels.
  const preferred = opts && Array.isArray(opts.geminiModels) ? opts.geminiModels.filter((m) => typeof m === 'string' && m) : [];
  const models = preferred.length ? [...preferred, ...defaultModels.filter((m) => !preferred.includes(m))] : defaultModels;
  let lastErr = null;
  const textMode = !!(opts && opts.textMode);
  const outTokens = (opts && Number(opts.maxTokens)) || 2048;
  const jsonMime = textMode ? {} : { responseMimeType: 'application/json' };

  for (const model of models) {
    const response = await timedFetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${apiKey}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [
            {
              parts: [
                { text: prompt },
                { inline_data: { mime_type: mimeType, data: imageBase64 } },
              ],
            },
          ],
          generationConfig: {
            temperature: 0.3,
            // Bumped 1024 → 2048 so long keyword lists never get cut off.
            maxOutputTokens: outTokens,
            // Forces JSON-only output — dramatically reduces parse errors.
            ...jsonMime,
          },
        }),
      }, opts?.signal);

    if (!response.ok) {
      const err = await response.json().catch(() => ({}));
      const msg = err.error?.message || `Gemini API error: ${response.status}`;
      // 429 quota errors are key-level: short-circuit so the outer rotation
      // moves to the next (provider, key) pair. Iterating models with the
      // same exhausted key just stalls on rpmGate.
      if (response.status === 429 || /quota|rate.?limit/i.test(msg)) {
        throw new Error(msg);
      }
      // 404 / deprecated → try the next model. 400 with "unsupported" hints
      // also belong here — Gemini sometimes returns 400 when a model
      // isn't available on the requester's tier.
      if (
        response.status === 404 ||
        /not found|deprecated|unsupported|not available|does not exist/i.test(msg) ||
        (response.status === 400 && /response.*mime.?type|json/i.test(msg))
      ) {
        lastErr = new Error(msg);
        // For the JSON-mime-type rejection, retry once without it before
        // falling through to the next model.
        if (response.status === 400 && /response.*mime.?type|json/i.test(msg)) {
          const retry = await timedFetch(
            `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${apiKey}`,
            {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                contents: [
                  {
                    parts: [
                      { text: prompt },
                      { inline_data: { mime_type: mimeType, data: imageBase64 } },
                    ],
                  },
                ],
                generationConfig: { temperature: 0.3, maxOutputTokens: outTokens, ...jsonMime },
              }),
            }, opts?.signal);
          if (retry.ok) {
            const data = await retry.json();
            const text = data.candidates?.[0]?.content?.parts?.[0]?.text;
            if (text) return text;
          }
        }
        continue;
      }
      throw new Error(msg);
    }

    const data = await response.json();
    if (data.promptFeedback?.blockReason) {
      throw new Error(`Gemini blocked the request: ${data.promptFeedback.blockReason}`);
    }
    const candidate = data.candidates?.[0];
    if (!candidate) throw new Error('Gemini returned no candidates.');
    if (candidate.finishReason && candidate.finishReason !== 'STOP' && !candidate.content?.parts?.length) {
      throw new Error(`Gemini stopped early: ${candidate.finishReason}`);
    }
    const text = candidate.content?.parts?.[0]?.text;
    if (!text) throw new Error('Gemini response was empty.');
    return text;
  }

  throw lastErr || new Error('Gemini: all known models returned errors.');
}

async function callXAI(apiKey, prompt, imageBase64, mimeType, opts) {
  // OpenAI-compatible endpoint. Routed through the app proxy until a
  // direct browser call is confirmed (xAI browser CORS unverified).
  return callOpenAICompatible(
    'https://api.x.ai/v1/chat/completions',
    { Authorization: `Bearer ${apiKey}` },
    (opts && opts.modelOverride) || getProvider('xai').modelId,
    prompt,
    imageBase64,
    mimeType,
    { ...(opts || {}), proxy: true },
  );
}

async function callHuggingFace(apiKey, prompt, imageBase64, mimeType, opts) {
  // OpenAI-compatible Inference Providers router — one key, many open
  // vision models. Served model must exist on the router; the default
  // here is Llama 4 Scout.
  return callOpenAICompatible(
    'https://router.huggingface.co/v1/chat/completions',
    { Authorization: `Bearer ${apiKey}` },
    (opts && opts.modelOverride) || getProvider('huggingface').modelId,
    prompt,
    imageBase64,
    mimeType,
    opts,
  );
}

async function callDeepSeek(apiKey, prompt, imageBase64, mimeType, opts) {
  // Text-only model: drop the image like callCerebras does.
  void imageBase64; void mimeType;
  return callOpenAICompatible(
    'https://api.deepseek.ai/v1/chat/completions',
    { Authorization: `Bearer ${apiKey}` },
    (opts && opts.modelOverride) || getProvider('deepseek').modelId,
    prompt,
    null,
    null,
    opts,
  );
}

async function callClaude(apiKey, prompt, imageBase64, mimeType, opts) {
  // Anthropic native Messages API (not OpenAI-compatible). Model id is
  // the pinned snapshot claude-haiku-4-5-20251001 (alias claude-haiku-4-5).
  // Routed through the app proxy because Anthropic blocks browser CORS;
  // api/ai-proxy.js forwards the x-api-key and anthropic-version headers.
  const hasImage = typeof imageBase64 === 'string' && imageBase64.length > 32 && imageBase64 !== 'null';
  const content = hasImage
    ? [
        { type: 'text', text: prompt },
        { type: 'image', source: { type: 'base64', media_type: mimeType || 'image/jpeg', data: imageBase64 } },
      ]
    : [{ type: 'text', text: prompt }];
  const { url, headers: finalHeaders } = withProxy(
    'https://api.anthropic.com/v1/messages',
    {
      'x-api-key': apiKey,
      'anthropic-version': '2023-06-01',
      'anthropic-dangerous-direct-browser-access': 'true',
    },
    { ...(opts || {}), proxy: true },
  );
  const response = await timedFetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...finalHeaders },
    body: JSON.stringify({
      model: (opts && opts.modelOverride) || getProvider('anthropic').modelId,
      max_tokens: (opts && Number(opts.maxTokens)) || 1024,
      messages: [{ role: 'user', content }],
    }),
  }, opts?.signal);
  if (!response.ok) {
    const err = await response.json().catch(() => ({}));
    throw new Error(err.error?.message || err.message || `Anthropic error: ${response.status}`);
  }
  const data = await response.json();
  // Messages API shape: { content: [{ type: 'text', text }] }.
  const text = normaliseContent(data.content);
  if (!text) throw new Error('Anthropic returned empty response.');
  return text;
}


// Model aliases: when a provider retires a model, its old name maps to the
// successor so stored / hardcoded model ids keep working. modelFallbacks on
// a PROVIDERS entry are tried (in order) when the primary model answers
// with a model-not-found error — before the key/provider rotation kicks
// in. Gemini is exempt: callGemini already runs its own 4-model chain.
export const MODEL_ALIASES = {
  'qwen/qwen3.6-27b': 'qwen/qwen3.8-27b',
  'llama-3.2-11b-vision-preview': 'qwen/qwen3.8-27b',
  'gemini-2.5-flash-lite': 'gemini-3.5-flash-lite',
  'meta-llama/llama-4-scout-17b-16e-instruct:free': 'qwen/qwen3-vl-32b-instruct:free',
};

export function resolveModelAlias(modelId) {
  return MODEL_ALIASES[modelId] || modelId;
}

function isModelNotFoundError(err) {
  const m = String(err?.message || '');
  if (/quota|rate.?limit/i.test(m)) return false;
  return /404|model.*not.?found|does not exist|decommissioned|retired|model.*not available|invalid.?model|unsupported.?model|no such model/i.test(m);
}

export async function callProviderWithModelFallback(providerId, apiKey, prompt, imageBase64, mimeType, opts, signal) {
  const provider = getProvider(providerId);
  if (!provider) throw new Error(`Unknown provider: ${providerId}`);
  const primary = resolveModelAlias(provider.modelId);
  const chain = [primary, ...((provider.modelFallbacks || []).map(resolveModelAlias))]
    .filter((m, i, a) => m && a.indexOf(m) === i);
  // Gemini runs its own model chain inside callGemini; a single call is enough.
  if (providerId === 'gemini' || chain.length <= 1) {
    return callProvider(providerId, apiKey, prompt, imageBase64, mimeType, { ...(opts || {}), modelOverride: primary }, signal);
  }
  let lastErr = null;
  for (const model of chain) {
    try {
      return await callProvider(providerId, apiKey, prompt, imageBase64, mimeType, { ...(opts || {}), modelOverride: model }, signal);
    } catch (err) {
      if (isModelNotFoundError(err) && model !== chain[chain.length - 1]) {
        lastErr = err;
        continue;
      }
      throw err;
    }
  }
  throw lastErr || new Error(`${providerId}: all models failed`);
}

async function callProvider(providerId, apiKey, prompt, imageBase64, mimeType, opts, signal) {
  // The hedge signal rides inside opts so every provider fn receives
  // it without a signature change at each call site.
  const callOpts = signal ? { ...(opts || {}), signal } : opts;
  switch (providerId) {
    case 'groq':       return callGroq(apiKey, prompt, imageBase64, mimeType, callOpts);
    case 'gemini':     return callGemini(apiKey, prompt, imageBase64, mimeType, callOpts);
    case 'mistral':    return callMistral(apiKey, prompt, imageBase64, mimeType, callOpts);
    case 'openai':     return callOpenAI(apiKey, prompt, imageBase64, mimeType, callOpts);
    case 'openrouter': return callOpenRouter(apiKey, prompt, imageBase64, mimeType, callOpts);
    case 'cloudflare': return callCloudflare(apiKey, prompt, imageBase64, mimeType, callOpts);
    case 'nvidia':     return callNvidia(apiKey, prompt, imageBase64, mimeType, callOpts);
    case 'cohere':     return callCohere(apiKey, prompt, imageBase64, mimeType, callOpts);
    case 'together':   return callTogether(apiKey, prompt, imageBase64, mimeType, callOpts);
    case 'sambanova':  return callSambaNova(apiKey, prompt, imageBase64, mimeType, callOpts);
    case 'deepinfra':  return callDeepInfra(apiKey, prompt, imageBase64, mimeType, callOpts);
    case 'cerebras':   return callCerebras(apiKey, prompt, imageBase64, mimeType, callOpts);
    case 'xai':        return callXAI(apiKey, prompt, imageBase64, mimeType, callOpts);
    case 'anthropic':  return callClaude(apiKey, prompt, imageBase64, mimeType, callOpts);
    case 'huggingface': return callHuggingFace(apiKey, prompt, imageBase64, mimeType, callOpts);
    case 'deepseek':   return callDeepSeek(apiKey, prompt, imageBase64, mimeType, callOpts);
    default: throw new Error(`Unknown provider: ${providerId}`);
  }
}

// ---------------------------------------------------------------------------
// Public API
// ---------------------------------------------------------------------------

// Extract the first balanced JSON object from model output, ignoring
// trailing prose ("Here is the JSON: {...} Hope this helps!") and nested
// braces inside strings. Replaces the old greedy /\{[\s\S]*\}/ fallback,
// which swallowed trailing prose into the JSON and failed the parse.
export function extractBalancedJsonObject(text) {
  const s = String(text || '');
  const start = s.indexOf('{');
  if (start === -1) return null;
  let depth = 0;
  let inString = false;
  let escaped = false;
  for (let i = start; i < s.length; i++) {
    const ch = s[i];
    if (inString) {
      if (escaped) escaped = false;
      else if (ch === '\\') escaped = true;
      else if (ch === '"') inString = false;
      continue;
    }
    if (ch === '"') inString = true;
    else if (ch === '{') depth++;
    else if (ch === '}') {
      depth--;
      if (depth === 0) return s.slice(start, i + 1);
    }
  }
  return null;
}

function parseMetadataResponse(text) {
  // Defensive: some providers return non-string content (array of parts,
  // object). normaliseContent should already have stringified, but guard
  // again here so we surface a clear error instead of "e.replace is not
  // a function" if a future provider regresses.
  const safe = typeof text === 'string' ? text : normaliseContent(text);
  if (!safe) throw new Error('Provider returned empty response.');
  const cleaned = safe.replace(/```json\s*/g, '').replace(/```\s*/g, '').trim();
  try {
    return JSON.parse(cleaned);
  } catch {
    const balanced = extractBalancedJsonObject(cleaned);
    if (balanced) return JSON.parse(balanced);
    throw new Error('Failed to parse AI response as JSON.');
  }
}

/**
 * Generate metadata for a single file with cross-provider auto-fallback.
 *
 * Tries the selected provider's active key first, then other healthy keys
 * for the same provider, then (when auto-fallback is on) every other
 * provider that has at least one key. A failure on one (provider, key)
 * pair never aborts the call — we always rotate to the next attempt.
 *
 * @param {File} file - original (uncompressed) file from the user
 * @param {object} options - prompt + UI options
 * @param {object} [callbacks]
 *   - onCompressed({ originalSize, compressedSize, mimeType, blob })
 *   - onAttempt({ providerId, providerName, keyMasked, attempt, total })
 *   - onFallback({ from, to, reason })
 */
export async function generateMetadata(file, options, callbacks = {}) {
  const compressed = await compressImage(file);
  // Effective options for this file: hasAlpha comes from the compression
  // step (PNG/WebP alpha scan) so the prompt + sanitizer see real
  // transparency instead of the user's checkbox guess.
  const effectiveOptions = { ...options, hasAlpha: !!compressed.hasAlpha };
  if (callbacks.onCompressed) {
    try { callbacks.onCompressed(compressed); } catch {}
  }
  let imageBase64 = await blobToBase64(compressed.blob);
  let mimeType = compressed.mimeType;
  let prompt = buildPrompt(effectiveOptions);
  if (compressed.isPlaceholder) {
    const baseName = (compressed.filenameFallback || file.name || '').replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ').trim();
    imageBase64 = null;
    mimeType = 'image/jpeg';
    prompt = `${prompt}\n\nNote: The file "${file.name}" is a vector EPS/AI with no embedded raster preview, so no image is available. Generate metadata based on the filename "${baseName}" — infer a plausible clean vector subject, style and keywords suitable for microstock. Keep it concise and stock-ready.`;
  }

  const selected = getSelectedProvider();
  const selectedProvider = getProvider(selected);
  // Result cache (metadata mode only): same original file bytes +
  // same output-affecting options + same selected provider/model.
  // A hit returns immediately — no LLM call, no credit charge.
  let cacheKey = null;
  if (options.mode !== 'img2prompt') {
    cacheKey = await computeMetadataCacheKey({
      file,
      options,
      providerId: selected,
      modelId: selectedProvider ? selectedProvider.modelId : '',
    });
    if (cacheKey) {
      const cached = getCached(cacheKey);
      if (cached) {
        if (isCompleteMetadataResult(cached)) {
          return { ...cached, _meta: { ...(cached._meta || {}), cached: true } };
        }
        // Poisoned entry (stored before the empty-result gate existed):
        // drop it so this image is regenerated instead of returning the
        // empty result instantly for the rest of the 24h TTL.
        removeCached(cacheKey);
      }
    }
  }

  const plan = buildAttemptPlan();
  if (!plan.length) {
    throw new Error(noKeyMessage(selected));
  }

  const errors = [];
  // Hedged race over the attempt plan (see apiHedge.js): attempt 1
  // starts at once; if it stalls past the hedge delay, attempt 2
  // starts in parallel; a fast failure starts the next attempt
  // immediately. First success wins; losers are aborted.
  const jobs = plan.map((attempt, i) => async (signal) => {
    const { providerId, source, keys } = attempt;
    const providerName = getProvider(providerId).name;
    // A slot walks its keys in order (active first, then LRU) until one
    // succeeds or all fail. The slot — not the key — is the unit the
    // hedged race schedules.
    const slotKeys = Array.isArray(keys) && keys.length ? keys : [];
    let lastErr = null;
    let lastTriedMasked = slotKeys.length ? slotKeys[0].keyMasked : source;
    for (let ki = 0; ki < slotKeys.length; ki++) {
      const { keyValue, keyMasked, adminProvided } = slotKeys[ki];
      if (signal?.aborted) throw abortError();
      // A key parked unhealthy by an earlier key in this slot (e.g. a
      // quota failure parked the whole provider) is skipped, not retried.
      if (source === 'user' && !isKeyCurrentlyEligible(providerId, keyValue)) continue;
      lastTriedMasked = keyMasked;
      if (callbacks.onAttempt) {
        try { callbacks.onAttempt({ providerId, providerName, keyMasked, attempt: i + 1, total: plan.length, adminProvided: !!adminProvided }); } catch {}
      }
      const startedAt = nowMs();
      try {
        let responseText;
        if (source === 'pool') {
          // Pool attempts carry no key value — the server picks a
          // healthy pooled key for this provider.
          responseText = await callPoolProvider(providerId, prompt, imageBase64, mimeType, undefined, signal);
        } else {
          responseText = await withRetry(providerId, (sig) =>
            callProviderWithModelFallback(providerId, keyValue, prompt, imageBase64, mimeType, undefined, sig), signal);
        }
        // Per-attempt completeness check (metadata mode only): a response
        // with no title or no keywords array has no post-race rescue path
        // (both extension retries require the field to exist), so fail the
        // ATTEMPT here — the hedged race moves on to the next provider/key
        // instead of the whole generation failing. An unparseable response
        // fails the attempt the same way (previously it escaped after the
        // race with no fallback at all). An EMPTY array is deliberately
        // allowed through: the post-race keyword-extension retry can still
        // rescue it, and the final gate below is the last word.
        // Throwing before the success record also keeps the failure out of
        // the provider's success EMA (the catch below records it as a
        // failure instead).
        if (options.mode !== 'img2prompt') {
          const parsed = enforceUserSettings(parseMetadataResponse(responseText), effectiveOptions);
          if (typeof parsed?.title !== 'string' || !parsed.title.trim()) {
            throw new Error('Provider returned a result with no title.');
          }
          if (!Array.isArray(parsed?.keywords)) {
            throw new Error('Provider returned a result with no keywords.');
          }
        }
        recordLatency(providerId, nowMs() - startedAt, true, 'vision');
        if (adminProvided) clearAdminKeyCooldown(providerId, keyValue);
        else if (source !== 'pool') markKeyUsed(providerId, keyValue);
        return { responseText, providerId, keyValue, adminProvided, source };
      } catch (err) {
        // Hedge loser aborted: not a failure — no health marking, no
        // latency record, no error entry.
        if (isAbortError(err) || signal?.aborted) throw err;
        recordLatency(providerId, nowMs() - startedAt, false, 'vision');
        const isAuth = isKeyAuthError(err);
        const isRate = isRateLimitError(err);
        const isQuota = isDailyQuotaError(err);
        if (adminProvided) {
          // Shared admin key — park it so the next user (or the next file)
          // doesn't hit the same dead key. Any error type qualifies: the
          // admin key is out of our control, so we cool it down regardless
          // and let other providers take over.
          markAdminKeyCooldown(providerId, keyValue, err);
        } else if (isQuota) {
          // Daily quota exhausted — ALL keys for this provider are useless,
          // mark them all unhealthy so fallback skips the entire provider.
          markAllProviderKeysUnhealthy(providerId);
        } else if (isAuth || isRate) {
          markKeyUnhealthy(providerId, keyValue, cooldownForError(err), err);
        }
        errors.push({ providerId, providerName, keyMasked, message: err.message || String(err) });
        lastErr = err;
        // Fall through to the next key in this slot.
      }
    }
    // Every key in the slot failed (or the slot had no eligible key
    // left). Fallback callback fires only when another slot exists.
    if (i + 1 < plan.length && callbacks.onFallback) {
      const next = plan[i + 1];
      try {
        callbacks.onFallback({
          from: { providerId, providerName, keyMasked: lastTriedMasked },
          to: { providerId: next.providerId, providerName: getProvider(next.providerId).name, keyMasked: next.keyMasked },
          reason: lastErr ? (lastErr.message || String(lastErr)) : 'All keys for this provider failed.',
        });
      } catch {}
    }
    throw lastErr || new Error(`All keys failed for ${providerName}.`);
  });
  let winner;
  try {
    winner = await runAttemptsHedged(plan, jobs);
  } catch (err) {
    // Every (provider, key) attempt failed.
    const summary = errors.map((e) => `${e.providerName} (${e.keyMasked}): ${e.message}`).join(' · ');
    const friendly = buildFriendlyFailureMessage(errors, summary);
    const friendlyErr = new Error(friendly.message);
    friendlyErr.info = friendly;
    throw friendlyErr;
  }
  const { responseText, providerId, keyValue } = winner.value;
  const lastSuccessfulProvider = providerId;

  const meta = {
    originalSize: compressed.originalSize,
    compressedSize: compressed.compressedSize,
    provider: lastSuccessfulProvider,
    fallback: lastSuccessfulProvider !== selected,
  };
  if (options.mode === 'img2prompt') {
    let result = enforceUserSettings(
      { prompt: extractImg2PromptText(responseText), _meta: meta },
      effectiveOptions,
    );
    // The LLM frequently undershoots the requested minimum length on
    // the first pass. Re-prompt the same key once asking it to expand
    // the response, then keep whichever attempt is closer to the
    // requested range. We only retry on undershoot (not overshoot —
    // that's already truncated to max in enforceUserSettings).
    if (result.prompt && result.promptBoundsOk === false
        && result.prompt.length < result.promptBoundsMin) {
      try {
        const extendPrompt = buildExtendPrompt(result.prompt, result.promptBoundsMin, result.promptBoundsMax);
        const retryText = await withRetry(providerId, () =>
          callProviderWithModelFallback(providerId, keyValue, extendPrompt, imageBase64, mimeType)
        );
        const retried = enforceUserSettings(
          { prompt: extractImg2PromptText(retryText), _meta: { ...meta, extended: true } },
          effectiveOptions,
        );
        if (retried.prompt && retried.prompt.length > result.prompt.length) {
          result = retried;
        }
      } catch {
        // Best-effort retry — keep the original short result rather
        // than failing the whole generation.
      }
    }
    return result;
  }
  const parsed = parseMetadataResponse(responseText);
  let result = enforceUserSettings({ ...parsed, _meta: meta }, effectiveOptions);
  // Title-length undershoot retry: vision LLMs habitually return
  // 40-70 char titles and ignore the schema's STRICT instruction.
  // When the post-enforcement title is below the configured min,
  // feed it back asking for a longer rewrite, then run the response
  // through enforceUserSettings again so banned-words / prefix /
  // suffix / max-truncation all stay consistent. Best-effort — if
  // the retry fails we keep the original short title + amber badge.
  if (typeof result?.title === 'string'
      && result.titleBoundsOk === false
      && result.titleLength < result.titleBoundsMin) {
    try {
      const extendPrompt = buildTitleExtendPrompt(
        result.title,
        result.titleBoundsMin,
        result.titleBoundsMax,
        options.negativeTitleWords,
      );
      const retryText = await withRetry(providerId, () =>
        callProviderWithModelFallback(providerId, keyValue, extendPrompt, imageBase64, mimeType)
      );
      const extended = extractTitleText(retryText);
      if (extended && extended.length > result.title.length) {
        // The extension prompt asks the LLM to honour the same
        // negative-word list, but we still run it through
        // enforceUserSettings so the banned-word filter + max
        // truncation + prefix/suffix re-application + fresh
        // bounds-ok flag all stay deterministic. Keep the
        // original keywords + description untouched.
        result = enforceUserSettings(
          { ...result, title: extended, _meta: { ...meta, titleExtended: true } },
          effectiveOptions,
        );
      }
    } catch {
      // Keep the original short title if the retry path fails.
    }
  }
  // Keyword-count undershoot retry: mirror the prompt-extension path
  // for img2prompt. When the model returns fewer than the configured
  // min, ask it for ONLY the deficit (with the existing list visible
  // so it doesn't repeat) and merge dedup'd. Best-effort — if the
  // retry fails or returns junk, we keep the original short list.
  if (Array.isArray(result?.keywords)
      && result.keywordsBoundsOk === false
      && result.keywords.length < result.keywordsBoundsMin) {
    try {
      const extendPrompt = buildKeywordsExtendPrompt(
        result.keywords,
        result.keywordsBoundsMin,
        result.keywordsBoundsMax,
        options.negativeKeywords,
      );
      const retryText = await withRetry(providerId, () =>
        callProviderWithModelFallback(providerId, keyValue, extendPrompt, imageBase64, mimeType)
      );
      const extra = parseKeywordExtension(retryText);
      if (extra.length) {
        const merged = [...result.keywords, ...extra];
        // Run merged list back through enforceUserSettings so it gets
        // banned-word filter + dedup + max-slice + fresh badge flags.
        result = enforceUserSettings(
          { ...result, keywords: merged, _meta: { ...meta, extended: true } },
          effectiveOptions,
        );
      }
    } catch {
      // Keep the original short result if the retry path fails.
    }
  }
  // Final completeness gate: the extension retries above have had their
  // best-effort chance. A result that is STILL missing its title or has
  // an empty keywords list is not a usable generation — fail it so the
  // workbench's retry passes retry the file and, if they all fail, it
  // shows as FAILED (never as success, never charged). Short-but-nonempty
  // lists pass: the amber undershoot badge covers those.
  if (!isCompleteMetadataResult(result)) {
    throw new Error('The AI returned an incomplete result (missing title or keywords). Please try again.');
  }
  if (cacheKey) putCached(cacheKey, result);
  return result;
}

// ---------------------------------------------------------------------------
// Deterministic enforcement of user settings on the AI's response.
//
// The prompt asks the AI to honour prefix/suffix/negative-words but
// vision LLMs frequently ignore those instructions, so we apply them
// post-parse as a guarantee. Without this, toggling the sidebar options
// felt like a no-op for users.
// ---------------------------------------------------------------------------

// Vision LLMs often ignore "plain text only" and emit JSON like
//   { "prompt": "...", "negative_prompt": "...", "aspect_ratio": "16:9" }
// or wrap the prompt in ```json fences. Salvage the prompt text so users
// don't see raw JSON in the output card.
function extractImg2PromptText(raw) {
  if (!raw) return '';
  let text = String(raw).trim();
  // Strip markdown code fences (``` or ```json) wrapping the whole body.
  const fence = text.match(/^```(?:json|text)?\s*\n?([\s\S]*?)\n?```$/i);
  if (fence) text = fence[1].trim();
  // If it looks like a JSON object, try to parse and pick the most
  // prompt-like field. Fall back to the cleaned raw text on failure.
  if (text.startsWith('{')) {
    try {
      const obj = JSON.parse(text);
      const candidate =
        (typeof obj.prompt === 'string' && obj.prompt) ||
        (typeof obj.text === 'string' && obj.text) ||
        (typeof obj.description === 'string' && obj.description) ||
        (typeof obj.image_prompt === 'string' && obj.image_prompt) ||
        '';
      if (candidate) return candidate.trim();
    } catch {
      // Try a lenient extraction: find the first "prompt": "..." pair.
      const m = text.match(/"prompt"\s*:\s*"((?:[^"\\]|\\.)*)"/);
      if (m) {
        try {
          return JSON.parse(`"${m[1]}"`);
        } catch {
          return m[1];
        }
      }
    }
  }
  return text;
}

function stripBannedWords(text, csv) {
  if (!csv || !text) return text;
  const words = String(csv).split(',').map((w) => w.trim()).filter(Boolean);
  if (!words.length) return text;
  let out = String(text);
  for (const w of words) {
    const escaped = w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    out = out.replace(new RegExp(`\\b${escaped}\\b`, 'gi'), '');
  }
  // Collapse double-spaces / orphaned punctuation introduced by removals.
  return out.replace(/\s{2,}/g, ' ').replace(/\s+([,.;:!?])/g, '$1').trim();
}

function filterBannedKeywords(keywords, csv) {
  if (!Array.isArray(keywords) || !csv) return keywords;
  const banned = new Set(
    String(csv).split(',').map((w) => w.trim().toLowerCase()).filter(Boolean),
  );
  if (!banned.size) return keywords;
  return keywords.filter((k) => !banned.has(String(k).trim().toLowerCase()));
}

// Content-free keyword tokens: single words that add no search value on
// their own ("isolated", "background", "white", "png", ...). Multi-word
// phrases containing them ("transparent background") are kept — only an
// exact single-token match is junk.
const JUNK_KEYWORDS = new Set([
  'isolated', 'background', 'white', 'transparent', 'alpha',
  'png', 'jpg', 'jpeg', 'image', 'photo', 'picture', 'stock',
]);

function isJunkKeyword(keyword) {
  const k = String(keyword || '').trim().toLowerCase();
  return k.length < 2 || JUNK_KEYWORDS.has(k);
}

// Conservative sentence case: capitalise the first letter, leave the rest
// untouched (proper nouns / acronyms are not mangled).
function toSentenceCase(text) {
  const s = String(text || '');
  if (!s) return s;
  return s.charAt(0).toUpperCase() + s.slice(1);
}

function applyAffix(text, prefix, suffix) {
  let out = String(text || '').trim();
  if (prefix) {
    const p = prefix.toLowerCase();
    if (!out.toLowerCase().startsWith(p)) {
      const sep = /\s$/.test(prefix) ? '' : ' ';
      out = `${prefix}${sep}${out}`;
    }
  }
  if (suffix) {
    const s = suffix.toLowerCase();
    if (!out.toLowerCase().endsWith(s)) {
      const sep = /^\s/.test(suffix) ? '' : ' ';
      out = `${out}${sep}${suffix}`;
    }
  }
  return out.replace(/\s{2,}/g, ' ').trim();
}

/**
 * A metadata result is usable only when it has a non-empty title AND a
 * non-empty keywords list. Short-but-nonempty lists are usable (the amber
 * undershoot badge covers them); only truly empty/missing fields fail.
 * Used by the post-retry gate and the cache-hit validation in
 * generateMetadata. Exported for tests.
 */
export function isCompleteMetadataResult(result) {
  return !!result
    && typeof result.title === 'string'
    && result.title.trim().length > 0
    && Array.isArray(result.keywords)
    && result.keywords.length > 0;
}

export function enforceUserSettings(result, options) {
  if (!result) return result;
  const { mode, prefix, suffix, negativeTitleWords, negativeKeywords, negativePromptWords } = options;
  if (mode === 'img2prompt') {
    const { min, max } = resolvePromptBounds(options);
    let p = stripBannedWords(result.prompt, negativePromptWords);
    p = applyAffix(p, prefix, suffix);
    if (p.length > max) {
      // Truncate to max but back up to the previous word boundary so we
      // don't leave a half-word at the end.
      p = p.slice(0, max).replace(/\s+\S*$/, '').trim();
    }
    result.prompt = p;
    result.promptLength = p.length;
    result.promptBoundsOk = p.length >= min && p.length <= max;
    result.promptBoundsMin = min;
    result.promptBoundsMax = max;
    return result;
  }
  // ---------------- metadata mode ----------------
  // Title: filter banned words + per-platform strip words, apply
  // prefix/suffix, then truncate to titleLengthMax at a word boundary and
  // sentence-case the result. Record length + bounds-ok flag so the
  // result card can show a green/amber badge.
  if (typeof result.title === 'string') {
    let cleaned = stripBannedWords(result.title, negativeTitleWords);
    cleaned = stripBannedWords(cleaned, platformStripWords(options.platform).join(','));
    let titleStr = applyAffix(cleaned, prefix, suffix);
    const { min: tcMin, max: tcMax } = resolveTitleBounds(options);
    if (titleStr.length > tcMax) {
      titleStr = titleStr.slice(0, tcMax).replace(/\s+\S*$/, '').trim();
    }
    titleStr = toSentenceCase(titleStr);
    result.title = titleStr;
    result.titleLength = titleStr.length;
    result.titleBoundsMin = tcMin;
    result.titleBoundsMax = tcMax;
    result.titleBoundsOk = titleStr.length >= tcMin && titleStr.length <= tcMax;
  }
  // Keywords: strip banned, dedupe case-insensitively (vision LLMs love
  // to repeat themselves), then slice to max. Record count + bounds-ok
  // so the badge surfaces under the keywords field.
  // Models sometimes return keywords as one comma-separated string
  // instead of an array — normalise it so the array logic below (and the
  // undershoot retry, which requires an array) can see it. A missing or
  // null field stays non-array and is caught by the completeness checks
  // in generateMetadata.
  if (typeof result.keywords === 'string') {
    result.keywords = result.keywords.split(/[,\n]+/).map((k) => k.trim()).filter(Boolean);
  }
  if (Array.isArray(result.keywords)) {
    let kws = result.keywords.map((k) => String(k).trim()).filter(Boolean);
    // The user's additional keywords go first so they survive the max
    // slice; they still pass through the junk / banned filters below.
    if (options.additionalKeywords) {
      const extra = String(options.additionalKeywords).split(',').map((k) => k.trim()).filter(Boolean);
      kws = [...extra, ...kws];
    }
    // Single-word mode: split multi-word keywords into tokens.
    if (options.singleWordKw) {
      kws = kws.flatMap((k) => k.split(/\s+/).map((t) => t.trim()).filter(Boolean));
    }
    // Per-platform strip words (Vecteezy: vector/photo/video/illustration)
    // are removed from inside keywords; a keyword that becomes empty or
    // junk after stripping is dropped.
    const stripCsv = platformStripWords(options.platform).join(',');
    kws = kws
      .map((k) => stripBannedWords(k, stripCsv))
      .filter(Boolean)
      .filter((k) => !isJunkKeyword(k));
    kws = filterBannedKeywords(kws, negativeKeywords);
    const seen = new Set();
    kws = kws
      .filter((k) => {
        const key = k.toLowerCase();
        if (seen.has(key)) return false;
        seen.add(key);
        return true;
      });
    const { min: kcMin, max: kcMax } = resolveKeywordBounds(options);
    if (kws.length > kcMax) kws = kws.slice(0, kcMax);
    result.keywords = kws;
    result.keywordsCount = kws.length;
    result.keywordsBoundsMin = kcMin;
    result.keywordsBoundsMax = kcMax;
    result.keywordsBoundsOk = kws.length >= kcMin && kws.length <= kcMax;
  }
  // Description: apply the user's prefix/suffix, then (for AI-generated
  // Dreamstime uploads) force the disclosure to be the closing sentence.
  // Dreamstime measures the description in characters (≤ 756), so we reserve
  // room for the disclosure *before* truncating the body — otherwise the
  // mandatory sentence would be the first thing cut off.
  if (typeof result.description === 'string') {
    // Adobe Stock / Freepik use the title only — the description stays
    // empty for those platforms (platformRules.js).
    if (platformDescriptionMode(options.platform) === 'empty') {
      result.description = '';
      result.descriptionLength = 0;
      result.descriptionBoundsOk = true;
    } else {
    const charMode = options.descriptionUnit === 'chars';
    const dMax = charMode ? (Number(options.descriptionCharMax) || 756) : Infinity;
    const dMin = charMode ? (Number(options.descriptionCharMin) || 50) : 0;
    const needsDisclosure = options.platform === 'dreamstime' && !!options.isAIGenerated;

    let d = applyAffix(result.description, options.descPrefix, options.descSuffix);
    const tail = needsDisclosure && !endsWithAIDisclosure(d) ? ` ${AI_DISCLOSURE}` : '';
    if (Number.isFinite(dMax) && d.length + tail.length > dMax) {
      d = d.slice(0, Math.max(0, dMax - tail.length)).replace(/\s+\S*$/, '').trim();
    }
    d = `${d}${tail}`.trim();
    // Deterministic alpha substitution: when the file actually has
    // transparency, the description says so — the model is told the same
    // in buildPrompt, but this guarantees it even if the model omits it.
    if (options.hasAlpha && d && !/transparent/i.test(d)) {
      const alphaNote = ' Isolated on a transparent background.';
      if (!Number.isFinite(dMax) || d.length + alphaNote.length <= dMax) d += alphaNote;
    }

    result.description = d;
    result.descriptionLength = d.length;
    if (charMode) {
      result.descriptionBoundsMin = dMin;
      result.descriptionBoundsMax = dMax;
      result.descriptionBoundsOk = d.length <= dMax && d.length >= dMin;
    }
    }
  }
  // Categories are auto-detected by the model. Normalise whatever came back
  // to canonical ids, force the "AI generated" category when the user flagged
  // the batch, then store names capped at the platform maximum.
  if (options.platform === 'dreamstime') {
    let catIds = toCategoryIds(result.categories);
    if (options.isAIGenerated && !catIds.includes(AI_CATEGORY_ID)) {
      catIds = [AI_CATEGORY_ID, ...catIds];
    }
    result.categories = toCategoryNames(catIds).slice(0, 3);
  }
  return result;
}

// Parse a "more keywords" retry response. The model is asked for a JSON
// array of strings — most providers comply, some wrap it in code fences.
// Fall back to a tolerant line-based split if JSON parse fails so we
// never throw on an extension retry (the original result still stands).
function parseKeywordExtension(raw) {
  if (!raw) return [];
  let text = String(raw).trim();
  const fence = text.match(/^```(?:json|text)?\s*\n?([\s\S]*?)\n?```$/i);
  if (fence) text = fence[1].trim();
  try {
    const arr = JSON.parse(text);
    if (Array.isArray(arr)) return arr.map((x) => String(x).trim()).filter(Boolean);
  } catch {
    // Try to extract a JSON array embedded somewhere in the response.
    const m = text.match(/\[[\s\S]*\]/);
    if (m) {
      try {
        const arr = JSON.parse(m[0]);
        if (Array.isArray(arr)) return arr.map((x) => String(x).trim()).filter(Boolean);
      } catch {}
    }
  }
  // Last resort: split on commas / newlines, strip bullets and quotes.
  return text
    .split(/[\n,]+/)
    .map((s) => s.replace(/^[\s\-*•"']+|["'\s]+$/g, '').trim())
    .filter(Boolean);
}

export function buildFriendlyFailureMessage(errors, summary) {
  // Structured friendly error: the workbench renders the card (title +
  // description + hint + next action) instead of a raw provider string.
  // `message` is the one-line text kept for toasts / Error.message.
  if (!errors || !errors.length) {
    return {
      title: 'All providers failed',
      description: 'No provider answered this generation.',
      hint: '',
      badge: 'failed',
      actionText: null,
      actionHref: null,
      message: 'All providers/keys failed.',
    };
  }
  // Mode 3 — the user can't fix anything, so don't leak provider names or
  // raw upstream strings. Offer a calm "try later" message instead.
  if (apiMode === API_MODES.ADMIN_ONLY) {
    return {
      title: 'AI is temporarily busy',
      description: 'Please try again in a moment — if it keeps happening, contact support and we\'ll sort it out.',
      hint: '',
      badge: 'busy',
      actionText: null,
      actionHref: null,
      message: 'AI is temporarily busy. Please try again in a moment — if it keeps happening, contact support and we\'ll sort it out.',
    };
  }
  const allDailyQuota = errors.every((e) => /free_tier_requests|tokens.?per.?day|requests.?per.?day|rpd|tpd|exceeded.*quota|quota.*exceeded/i.test(e.message || ''));
  if (allDailyQuota) {
    const tail = apiMode === API_MODES.USER_THEN_ADMIN
      ? 'Add another key in API Keys, switch provider, or try again later — our backup AI was also exhausted.'
      : 'Add another key in API Keys or switch provider.';
    return {
      title: 'Daily AI quota exhausted',
      description: 'Every configured key hit its free daily limit.',
      hint: 'Free Gemini / Groq tiers reset every ~24 hours.',
      badge: 'quota',
      actionText: 'Add a key',
      actionHref: '/api',
      message: `Daily AI quota exhausted on every configured key. Free Gemini / Groq tiers reset every ~24 hours. ${tail}`,
    };
  }
  const first = String(errors[0]?.message || '');
  if (/invalid.*api.*key|incorrect.*api.*key|authentication|unauthorized|401|403/i.test(first)) {
    return {
      title: 'Invalid API key',
      description: summary || 'A configured key was rejected by its provider.',
      hint: 'Check the key in the API Hub — a mistyped or revoked key blocks the whole provider.',
      badge: 'key',
      actionText: 'Open API Hub',
      actionHref: '/api',
      message: `Invalid API key. ${summary}`,
    };
  }
  if (/rate.?limit|429|too many requests/i.test(first)) {
    return {
      title: 'Rate limited',
      description: 'The provider is throttling requests right now.',
      hint: 'Wait a minute and try again, or add another key for this provider.',
      badge: 'rate',
      actionText: 'Open API Hub',
      actionHref: '/api',
      message: `Rate limited. ${summary}`,
    };
  }
  return {
    title: 'All providers failed',
    description: summary || 'Every provider attempt failed.',
    hint: '',
    badge: 'failed',
    actionText: null,
    actionHref: null,
    message: `All providers/keys failed. ${summary}`,
  };
}

// Mode-aware message for the "nothing to try" case (empty attempt plan).
export function noKeyMessage(selectedProvider) {
  const name = getProvider(selectedProvider).name;
  // Included-API users were promised no key is needed — never tell
  // them to "add a key" when the plan is empty; same text as mode 3.
  if (isIncludedApiUser() || apiMode === API_MODES.ADMIN_ONLY) {
    return 'AI is not available right now. Please try again shortly or contact support.';
  }
  if (apiMode === API_MODES.USER_ONLY) {
    return `No API key configured for ${name}. Click "API Keys" to add your own key.`;
  }
  return `No API key configured for ${name}, and no backup AI is available. Click "API Keys" to add one.`;
}

/**
 * Bulk-generate with concurrency. Calls onProgress({done, total, success, failed})
 * each time a slot finishes. Returns { results, aborted }.
 */
export async function generateBulk(files, options, callbacks = {}) {
  const normalConcurrency = Math.max(1, Math.min(callbacks.concurrency || 1, 8));
  const results = new Array(files.length).fill(null);
  let nextIndex = 0;
  let done = 0;
  let success = 0;
  let failed = 0;
  let aborted = false;

  const isAborted = () => aborted || (callbacks.shouldAbort && callbacks.shouldAbort());

  // Burst mode: first BURST_THRESHOLD files get max concurrency for speed.
  // Provider selection stays normal (user's keys + fallback chain).
  const useBurst = options.burst !== false && files.length > 1;
  let processed = 0;

  function isBurstMode() {
    return useBurst && processed < BURST_THRESHOLD;
  }

  async function worker() {
    while (true) {
      if (isAborted()) return;
      const i = nextIndex++;
      if (i >= files.length) return;
      const burstMode = isBurstMode();
      try {
        const result = await generateMetadata(files[i], options, {
          onCompressed: (info) => callbacks.onCompressed?.(i, info),
        });
        results[i] = { filename: files[i].name, ...result, error: null };
        success++;
      } catch (err) {
        results[i] = { filename: files[i].name, error: err.message || String(err), errorInfo: err.info || null };
        failed++;
      } finally {
        done++;
        processed++;
        callbacks.onProgress?.({ done, total: files.length, success, failed, index: i, result: results[i], burstMode });
      }
    }
  }

  const workers = Array.from({ length: normalConcurrency }, () => worker());
  await Promise.all(workers);
  aborted = isAborted();
  return { results, aborted };
}

// ---------------------------------------------------------------------------
// CSV / download helpers (kept for backwards compat)
// ---------------------------------------------------------------------------

export function generateCSV(results) {
  const headers = ['Filename', 'Title', 'Description', 'Keywords'];
  const rows = (results || []).map((r) => [
    r.filename,
    `"${(r.title || '').replace(/"/g, '""')}"`,
    `"${(r.description || '').replace(/"/g, '""')}"`,
    `"${(r.keywords || []).join(', ').replace(/"/g, '""')}"`,
  ]);
  return [headers.join(','), ...rows.map((row) => row.join(','))].join('\n');
}

export function downloadCSV(csvContent, filename = 'metadata.csv') {
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const link = document.createElement('a');
  link.href = URL.createObjectURL(blob);
  link.download = filename;
  link.click();
  URL.revokeObjectURL(link.href);
}

export function formatBytes(n) {
  if (!Number.isFinite(n)) return '0 B';
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)}KB`;
  return `${(n / 1024 / 1024).toFixed(2)}MB`;
}

export { ADMIN_EMAIL };

// ---------------------------------------------------------------------------
// Generic vision/text call used by the Market Intelligence module.
//
// Sends `instructionText` (+ optional base64 image) through the SAME
// provider/key/fallback machinery as metadata generation, so the user's
// configured providers and admin-provided keys are respected. The caller
// is responsible for parsing structured JSON out of `text`.
//
// @param {string} instructionText - the prompt
// @param {string|null} [imageBase64] - data URI WITHOUT the `data:...;base64,` prefix
// @param {string} [mimeType='image/png']
// @param {object} [callbacks] - onFallback({ from, to, reason })
export async function runVisionAi(instructionText, imageBase64 = null, mimeType = 'image/png', callbacks = {}) {
  const selected = getSelectedProvider();
  // Text-mode calls (short text in/out) and vision calls (image in)
  // run the same fixed priority order now — latency ranking no longer
  // orders anything (see buildAttemptPlan). Text-mode stats are still
  // recorded separately for analytics.
  const textMode = !!(callbacks && callbacks.textMode);
  // A caller can limit which providers may answer (Magic Layer Pro: only
  // models that can draw a whole SVG). An empty result is a clear error,
  // never a silent fall back to a model that cannot do the job.
  const allow = callbacks && Array.isArray(callbacks.providers) && callbacks.providers.length ? callbacks.providers : null;
  const plan = allow ? buildAttemptPlan().filter((slot) => allow.includes(slot.providerId)) : buildAttemptPlan();
  if (allow && !plan.length) {
    throw new Error(callbacks.providersMessage || `No usable key for: ${allow.join(', ')}.`);
  }
  if (!plan.length) {
    throw new Error(noKeyMessage(selected));
  }
  const maxTokens = Number(callbacks && callbacks.maxTokens) || undefined;
  const geminiModels = callbacks && Array.isArray(callbacks.geminiModels) ? callbacks.geminiModels : null;
  const callOpts = (maxTokens || textMode || geminiModels) ? { ...(maxTokens ? { maxTokens } : {}), ...(textMode ? { textMode: true } : {}), ...(geminiModels ? { geminiModels } : {}) } : undefined;
  const errors = [];
  const tokenRetryDone = new Set();
  // Hedged race over the attempt plan (see apiHedge.js): same rules
  // as generateMetadata — first success wins, losers aborted, fast
  // failures start the next attempt immediately. NOTE: prompt
  // outputs are never cached (fresh variety expected).
  const jobs = plan.map((attempt, i) => async (signal) => {
    const { providerId, source, keys } = attempt;
    const providerName = getProvider(providerId).name;
    // A slot walks its keys in order (active first, then LRU) until one
    // succeeds or all fail. The slot — not the key — is the unit the
    // hedged race schedules.
    const slotKeys = Array.isArray(keys) && keys.length ? keys : [];
    let lastErr = null;
    for (let ki = 0; ki < slotKeys.length; ki++) {
      const { keyValue, adminProvided } = slotKeys[ki];
      if (signal?.aborted) throw abortError();
      // A key parked unhealthy by an earlier key in this slot (e.g. a
      // quota failure parked the whole provider) is skipped, not retried.
      if (source === 'user' && !isKeyCurrentlyEligible(providerId, keyValue)) continue;
      const keyStartedAt = nowMs();
      // eslint-disable-next-line no-loop-func
      const attemptFn = async (opts) => {
        let text;
        if (source === 'pool') {
          text = await callPoolProvider(providerId, instructionText, imageBase64, mimeType, opts, signal);
        } else {
          text = await withRetry(providerId, (sig) =>
            callProviderWithModelFallback(providerId, keyValue, instructionText, imageBase64, mimeType, opts, sig), signal);
        }
        if (adminProvided) clearAdminKeyCooldown(providerId, keyValue);
        else if (source !== 'pool') markKeyUsed(providerId, keyValue);
        return { text, provider: providerId, fallback: providerId !== selected };
      };
      try {
        const out = await attemptFn(callOpts);
        recordLatency(providerId, nowMs() - keyStartedAt, true, textMode ? 'text' : 'vision');
        return out;
      } catch (err) {
        if (isAbortError(err) || signal?.aborted) throw err;
        // Provider says our max_tokens is too large for its tier (e.g. Groq
        // free OTPM 1000) — retry SAME key once with a halved budget before
        // rotating. Never park the key for this: the key is fine, only the
        // requested size was wrong.
        const tokenKey = `${providerId}|${keyValue || 'pool'}`;
        let curErr = err;
        if (!tokenRetryDone.has(tokenKey) && /reduce max_tokens|output tokens|expected output|maximum .*tokens|too large|completion_tokens/i.test(String(curErr?.message || ''))) {
          tokenRetryDone.add(tokenKey);
          const cur = Number((callOpts && callOpts.maxTokens) || 1024);
          const next = Math.max(256, Math.floor(cur / 2));
          try {
            const out = await attemptFn({ ...(callOpts || {}), maxTokens: next });
            recordLatency(providerId, nowMs() - keyStartedAt, true, textMode ? 'text' : 'vision');
            return out;
          } catch (err2) {
            curErr = err2;
          }
        }
        recordLatency(providerId, nowMs() - keyStartedAt, false, textMode ? 'text' : 'vision');
        const isAuth = isKeyAuthError(curErr);
        const isRate = isRateLimitError(curErr);
        const isQuota = isDailyQuotaError(curErr);
        if (adminProvided) {
          markAdminKeyCooldown(providerId, keyValue, curErr);
        } else if (source === 'user' && isQuota) {
          markAllProviderKeysUnhealthy(providerId);
        } else if (source === 'user' && (isAuth || isRate)) {
          markKeyUnhealthy(providerId, keyValue, cooldownForError(curErr), curErr);
        }
        // Pool failures are tracked server-side; nothing to park locally.
        errors.push({ providerId, message: curErr.message || String(curErr) });
        lastErr = curErr;
        // Fall through to the next key in this slot.
      }
    }
    // Every key in the slot failed (or the slot had no eligible key
    // left). Fallback callback fires only when another slot exists.
    if (i + 1 < plan.length && callbacks.onFallback) {
      try {
        callbacks.onFallback({ from: providerId, to: plan[i + 1].providerId, reason: lastErr ? (lastErr.message || String(lastErr)) : 'All keys for this provider failed.' });
      } catch {}
    }
    throw lastErr || new Error(`All keys failed for ${providerName}.`);
  });
  let winner;
  try {
    winner = await runAttemptsHedged(plan, jobs);
  } catch (err) {
    throw new Error(`All AI providers failed: ${errors.map((e) => e.message).join(' | ')}`);
  }
  return winner.value;
}

