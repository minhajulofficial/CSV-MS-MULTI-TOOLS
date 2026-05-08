// Client-side AI image generation service. Routes through the
// `/api/image-gen-proxy` Vercel function which forwards to Replicate
// using an admin-provisioned token. Mirrors the patterns in
// `replicateUpscale.js` (single source of poll loop, error mapping,
// abort propagation).
//
// `runImageGen()` is the public entry point and supports an optional
// auto-failover list — when the primary model returns 429 / 5xx /
// quota / "model not available", it transparently retries on the next
// allowlisted model (skipping any that are currently in cooldown).

const PROXY_PATH = '/api/image-gen-proxy';

export const IMAGE_GEN_PROVIDER_ID = 'replicate';

// Aspect ratios we expose to the user. Each model declares which
// subset it supports; the UI greys out unsupported ones.
export const ASPECT_RATIOS = [
  { id: '1:1',  label: '1:1',  blurb: 'Square'      },
  { id: '4:5',  label: '4:5',  blurb: 'Portrait'    },
  { id: '5:4',  label: '5:4',  blurb: 'Landscape'   },
  { id: '3:4',  label: '3:4',  blurb: 'Tall'        },
  { id: '4:3',  label: '4:3',  blurb: 'Wide'        },
  { id: '2:3',  label: '2:3',  blurb: 'Portrait'    },
  { id: '3:2',  label: '3:2',  blurb: 'Landscape'   },
  { id: '16:9', label: '16:9', blurb: 'Wide'        },
  { id: '9:16', label: '9:16', blurb: 'Vertical'    },
  { id: '21:9', label: '21:9', blurb: 'Cinematic'   },
];

export const OUTPUT_FORMATS = [
  { id: 'jpg', label: 'JPG',          blurb: 'Smallest, no transparency' },
  { id: 'png', label: 'PNG',          blurb: 'Lossless'                  },
  { id: 'png-transparent', label: 'PNG (transparent)', blurb: 'Alpha background — Recraft only' },
];

// Built-in model catalog. Admin can extend via the
// `settings/image_gen_models.list` Firestore doc, which the proxy
// merges into its allowlist. The UI reads the same list to populate
// the model picker.
//
// Order matters: the first entry is the default selection, and when
// auto-failover is on the chain is built from this order (with the
// user-picked primary moved to the front). Google AI direct sits at
// the top so a Gemini-only setup works out of the box; Replicate
// stays as an optional fallback further down the list.
export const IMAGE_GEN_MODELS = [
  // ─── Direct providers (BYOK-friendly) ────────────────────────────
  // Routed through `/api/image-gen-proxy` but with `openai:` /
  // `gemini:` model id prefixes so the proxy hits the upstream
  // provider directly instead of going through Replicate. Users
  // who paste their own OpenAI / AI-Studio key in /settings get
  // these for free (Gemini's free tier is ~250 imgs/day).
  {
    id: 'gemini:gemini-2.5-flash-image-preview',
    label: 'Nano Banana (Direct)',
    blurb: 'Google AI Studio direct. Free tier ~250 imgs/day with your own key. Default.',
    accessLevel: 'free',
    costMultiplier: 1,
    aspects: ['1:1', '4:3', '3:4', '16:9', '9:16'],
    formats: ['png', 'jpg'],
    transparentPng: false,
    maxOutputs: 1,
  },
  {
    id: 'openai:gpt-image-1',
    label: 'GPT Image 1',
    blurb: 'OpenAI direct. Native transparent PNG, sharpest text rendering. Premium quality.',
    accessLevel: 'premium',
    costMultiplier: 4,
    aspects: ['1:1', '16:9', '9:16', '3:2', '2:3', '4:3', '3:4'],
    formats: ['png', 'jpg', 'webp'],
    transparentPng: true,
    maxOutputs: 4,
  },
  // ─── Replicate-routed (admin-token only, optional fallback) ──────
  {
    id: 'google/nano-banana',
    label: 'Nano Banana',
    blurb: 'Gemini 2.5 Flash Image via Replicate. Fast multimodal generator.',
    accessLevel: 'free',
    costMultiplier: 3,
    aspects: ['1:1', '4:3', '3:4', '16:9', '9:16'],
    formats: ['png', 'jpg'],
    transparentPng: false,
    maxOutputs: 1,
  },
  {
    id: 'google/imagen-4-fast',
    label: 'Imagen 4 Fast',
    blurb: 'Google\'s photorealistic generator via Replicate. Fast.',
    accessLevel: 'free',
    costMultiplier: 2,
    aspects: ['1:1', '16:9', '9:16', '4:3', '3:4'],
    formats: ['jpg', 'png'],
    transparentPng: false,
    maxOutputs: 1,
  },
  {
    id: 'black-forest-labs/flux-schnell',
    label: 'Flux Schnell',
    blurb: 'Fastest Replicate model. 1–4 outputs/call. Good for bulk runs.',
    accessLevel: 'free',
    costMultiplier: 1,
    aspects: ['1:1', '16:9', '9:16', '21:9', '3:2', '2:3', '4:3', '3:4', '4:5', '5:4'],
    formats: ['jpg', 'png', 'webp'],
    transparentPng: false,
    maxOutputs: 4,
  },
  {
    id: 'black-forest-labs/flux-dev',
    label: 'Flux Dev',
    blurb: 'Sharper Replicate Flux. Slower. Best for detailed prompts.',
    accessLevel: 'free',
    costMultiplier: 2,
    aspects: ['1:1', '16:9', '9:16', '21:9', '3:2', '2:3', '4:3', '3:4', '4:5', '5:4'],
    formats: ['jpg', 'png', 'webp'],
    transparentPng: false,
    maxOutputs: 4,
  },
  {
    id: 'recraft-ai/recraft-v3',
    label: 'Recraft v3',
    blurb: 'Logos, icons, illustrations via Replicate. Native transparent PNG.',
    accessLevel: 'premium',
    costMultiplier: 3,
    aspects: ['1:1', '16:9', '9:16', '4:3', '3:4', '3:2', '2:3', '21:9', '4:5', '5:4'],
    formats: ['png', 'webp'],
    transparentPng: true,
    maxOutputs: 1,
  },
];

export function findModel(id) {
  return IMAGE_GEN_MODELS.find((m) => m.id === id) || null;
}

// Light per-tab cooldown table: when a model fails with a transient
// or quota error, we park it for `KEY_REHAB_MS` so subsequent calls
// in the same session route around it. Persisted to localStorage so
// reloading the tool tab doesn't reset the cooldown.
const COOLDOWN_KEY = 'csvtree_image_gen_cooldowns_v1';
const KEY_REHAB_MS = 5 * 60 * 1000;

function readCooldowns() {
  try {
    const raw = localStorage.getItem(COOLDOWN_KEY);
    if (!raw) return {};
    const obj = JSON.parse(raw);
    if (!obj || typeof obj !== 'object') return {};
    const now = Date.now();
    const live = {};
    for (const [k, v] of Object.entries(obj)) {
      if (typeof v === 'number' && v > now) live[k] = v;
    }
    return live;
  } catch {
    return {};
  }
}

function writeCooldowns(map) {
  try {
    localStorage.setItem(COOLDOWN_KEY, JSON.stringify(map));
  } catch { /* storage full / disabled — ignore */ }
}

export function isModelInCooldown(modelId) {
  const map = readCooldowns();
  return !!map[modelId] && map[modelId] > Date.now();
}

export function parkModel(modelId, ms = KEY_REHAB_MS) {
  const map = readCooldowns();
  map[modelId] = Date.now() + ms;
  writeCooldowns(map);
}

export function clearCooldowns() {
  writeCooldowns({});
}

// ---------------------------------------------------------------------------
// Replicate prediction lifecycle
// ---------------------------------------------------------------------------

const TERMINAL_STATES = new Set(['succeeded', 'failed', 'canceled']);

// Build optional BYOK headers. Accepts either a legacy string
// (treated as a Replicate token for backwards compat) or an object
// `{replicate, openai, gemini}` and emits one header per non-empty
// token. The proxy decides which one to use per-request based on
// the model id, but it's harmless to send all three on every call.
function authHeaders(tokens) {
  if (!tokens) return {};
  if (typeof tokens === 'string') {
    const t = tokens.trim();
    return t ? { 'X-User-Replicate-Token': t } : {};
  }
  const out = {};
  const r = String(tokens.replicate || '').trim();
  const o = String(tokens.openai || '').trim();
  const g = String(tokens.gemini || '').trim();
  if (r) out['X-User-Replicate-Token'] = r;
  if (o) out['X-User-OpenAI-Token'] = o;
  if (g) out['X-User-Gemini-Token'] = g;
  return out;
}

async function startPrediction({ model, prompt, aspectRatio, format, numOutputs, seed, image, transparent, userToken, signal }) {
  const res = await fetch(PROXY_PATH, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...authHeaders(userToken) },
    body: JSON.stringify({ model, prompt, aspectRatio, format, numOutputs, seed, image, transparent }),
    signal,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const detail = data?.detail || data?.error || data?.message || `HTTP ${res.status}`;
    const err = new Error(typeof detail === 'string' ? detail : JSON.stringify(detail));
    err.status = res.status;
    err.code = data?.error;
    throw err;
  }
  if (!data.id) throw new Error('Replicate did not return a prediction id.');
  // Echo the proxy's `X-Used-User-Token` flag so the caller can
  // skip the credit charge when the user's own token was used.
  data.__usedUserToken = res.headers.get('X-Used-User-Token') === '1';
  return data;
}

async function getPrediction({ id, userToken, signal }) {
  const res = await fetch(`${PROXY_PATH}?id=${encodeURIComponent(id)}`, {
    method: 'GET',
    headers: { ...authHeaders(userToken) },
    signal,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const detail = data?.detail || data?.error || data?.message || `HTTP ${res.status}`;
    const err = new Error(typeof detail === 'string' ? detail : JSON.stringify(detail));
    err.status = res.status;
    throw err;
  }
  return data;
}

async function cancelPrediction({ id }) {
  try {
    await fetch(`${PROXY_PATH}?id=${encodeURIComponent(id)}`, { method: 'DELETE' });
  } catch { /* swallow */ }
}

function isFailoverEligible(err) {
  if (!err) return false;
  if (err.name === 'AbortError') return false;
  const status = Number(err.status);
  if (status === 429) return true;
  if (status >= 500 && status < 600) return true;
  if (err.code === 'service_not_configured') return true;
  const msg = String(err.message || '').toLowerCase();
  if (msg.includes('quota')) return true;
  if (msg.includes('not available')) return true;
  if (msg.includes('insufficient')) return true;
  if (msg.includes('temporarily unavailable')) return true;
  return false;
}

// Whether to park a model after a failover-eligible failure. Permanent
// errors (missing token, malformed request) shouldn't poison the
// cooldown table — they aren't going to fix themselves in 5 min and
// would otherwise lock the user out of every model in the chain.
function shouldParkOnFailover(err) {
  if (!err) return false;
  if (err.code === 'service_not_configured') return false;
  const status = Number(err.status);
  if (status >= 400 && status < 500 && status !== 429) return false;
  return true;
}

// Map a model id to one of the three known provider buckets. The proxy
// uses the same prefix scheme — `openai:*` and `gemini:*` route to the
// direct providers, anything else goes through Replicate.
function providerForModel(modelId) {
  if (typeof modelId !== 'string') return 'replicate';
  if (modelId.startsWith('openai:')) return 'openai';
  if (modelId.startsWith('gemini:')) return 'gemini';
  return 'replicate';
}

function friendlyProviderName(p) {
  if (p === 'openai') return 'OpenAI';
  if (p === 'gemini') return 'Gemini';
  return 'Replicate';
}

// Single-attempt run against one model. `runImageGen` wraps this with
// failover logic.
async function runOnce({
  model, prompt, aspectRatio, format, numOutputs, seed, image, transparent,
  userToken, onProgress, signal,
}) {
  onProgress(4, 'Submitting…');
  const prediction = await startPrediction({
    model, prompt, aspectRatio, format, numOutputs, seed, image, transparent, userToken, signal,
  });
  const usedUserToken = !!prediction.__usedUserToken;

  const POLL_INTERVAL_MS = 1500;
  const TIMEOUT_MS = 4 * 60 * 1000;
  const startedAt = Date.now();
  let current = prediction;

  function tickProgress() {
    const elapsed = Date.now() - startedAt;
    const pct = Math.min(95, 8 + Math.round((elapsed / 25000) * 87));
    onProgress(pct, 'Generating…');
  }

  try {
    while (!TERMINAL_STATES.has(current?.status)) {
      if (signal?.aborted) {
        cancelPrediction({ id: current.id });
        throw new DOMException('Aborted', 'AbortError');
      }
      if (Date.now() - startedAt > TIMEOUT_MS) {
        cancelPrediction({ id: current.id });
        throw new Error('Image generation timed out after 4 minutes.');
      }
      tickProgress();
      // eslint-disable-next-line no-await-in-loop
      await new Promise((r) => setTimeout(r, POLL_INTERVAL_MS));
      // eslint-disable-next-line no-await-in-loop
      current = await getPrediction({ id: prediction.id, userToken, signal });
    }
    if (current.status !== 'succeeded') {
      const detail = current.error || current.logs || `Prediction ${current.status}.`;
      const err = new Error(typeof detail === 'string' ? detail : JSON.stringify(detail));
      err.status = current.status === 'failed' ? 500 : 400;
      throw err;
    }

    let output = current.output;
    if (typeof output === 'string') output = [output];
    if (!Array.isArray(output)) output = [];
    const urls = output.filter((u) => typeof u === 'string' && u.length);
    if (!urls.length) throw new Error('Replicate returned no output URL.');
    onProgress(100, 'Done.');
    return { urls, model, predictionId: prediction.id, usedUserToken };
  } catch (err) {
    if (err?.name !== 'AbortError' && current?.id) {
      cancelPrediction({ id: current.id });
    }
    throw err;
  }
}

/**
 * Run image generation with optional auto-failover.
 *
 * @param {object} args
 * @param {string} args.prompt
 * @param {string} args.aspectRatio
 * @param {string} args.format - 'jpg' | 'png' | 'webp'
 * @param {boolean} [args.transparent] - whether to request transparent background
 * @param {number} [args.numOutputs]
 * @param {number} [args.seed]
 * @param {string} [args.image] - optional input image (https URL or data URI) for img2img
 * @param {string[]} args.modelChain - ordered list of model ids to try
 * @param {boolean} [args.autoFailover=true]
 * @param {(pct:number, msg?:string, ctx?:object)=>void} [args.onProgress]
 * @param {AbortSignal} [args.signal]
 * @returns {Promise<{urls:string[], model:string, predictionId:string, attempts:Array}>}
 */
export async function runImageGen({
  prompt,
  aspectRatio = '1:1',
  format = 'jpg',
  transparent = false,
  numOutputs = 1,
  seed,
  image,
  userToken,
  modelChain,
  autoFailover = true,
  // Set of provider IDs the admin has switched OFF in the panel
  // (e.g. `new Set(['replicate'])`). Models that route through a
  // disabled provider are stripped from the chain before any network
  // call — saves a 503 round-trip and keeps the failed-attempts list
  // accurate. The proxy enforces the same toggle as defense in depth.
  disabledProviders,
  onProgress = () => {},
  signal,
}) {
  if (!prompt || !prompt.trim()) {
    throw new Error('Prompt is required.');
  }
  const baseChain = (modelChain && modelChain.length ? modelChain : ['gemini:gemini-2.5-flash-image-preview']);
  const disabled = disabledProviders instanceof Set
    ? disabledProviders
    : new Set(Array.isArray(disabledProviders) ? disabledProviders : []);
  // Strip every model that routes through a switched-off provider
  // before we even consider cooldowns — otherwise an admin who only
  // disables Replicate would still see the chain attempt 5+ Replicate
  // models before failing over to Gemini Direct.
  const allowedByProvider = baseChain.filter((m) => !disabled.has(providerForModel(m)));
  if (!allowedByProvider.length) {
    throw new Error('All providers are switched OFF in the admin panel. Ask the admin to re-enable Replicate, OpenAI or Gemini.');
  }
  let chain = allowedByProvider.filter((m) => !isModelInCooldown(m));
  // Self-heal: if every model in the requested chain is in cooldown,
  // it's almost always because of a previous run that hit a config
  // error and poisoned the table. Clear it and try again so the user
  // isn't permanently locked out.
  if (!chain.length && allowedByProvider.length) {
    clearCooldowns();
    chain = [...allowedByProvider];
  }
  if (!chain.length) {
    throw new Error('All configured image-gen models are cooling down. Try again in a few minutes.');
  }

  const attempts = [];
  let lastErr = null;
  // Once a provider returns `service_not_configured`, every other
  // model that routes through it will fail the same way. Track which
  // providers we've ruled out and skip remaining same-provider models
  // so the user fails over to a working provider instead of waiting
  // through 5+ identical 503s.
  const offlineProviders = new Set();
  let allConfigErrors = true;

  for (let i = 0; i < chain.length; i += 1) {
    const model = chain[i];
    const provider = providerForModel(model);
    if (offlineProviders.has(provider)) {
      attempts.push({
        model,
        ok: false,
        skipped: true,
        error: `${friendlyProviderName(provider)} is offline — skipped.`,
      });
      continue;
    }
    try {
      const result = await runOnce({
        model,
        prompt,
        aspectRatio,
        format,
        numOutputs,
        seed,
        image,
        transparent,
        userToken,
        onProgress: (pct, msg) => onProgress(pct, msg, { model, attempt: i + 1 }),
        signal,
      });
      attempts.push({ model, ok: true });
      return { ...result, attempts };
    } catch (err) {
      attempts.push({ model, ok: false, error: err?.message || String(err) });
      lastErr = err;
      if (!autoFailover) throw err;
      if (err?.name === 'AbortError') throw err;
      if (!isFailoverEligible(err)) throw err;
      if (err?.code === 'service_not_configured') {
        offlineProviders.add(provider);
      } else {
        allConfigErrors = false;
      }
      if (shouldParkOnFailover(err)) parkModel(model);
      onProgress(0, `Backup model engaged (was: ${model})`, { model, failover: true });
      // continue to next model
    }
  }
  if (allConfigErrors && lastErr?.code === 'service_not_configured') {
    const offline = [...offlineProviders].map(friendlyProviderName).join(', ') || 'AI image';
    const friendly = new Error(
      `${offline} ${offlineProviders.size > 1 ? 'are' : 'is'} offline. Add your own provider token in Settings → API Keys, or ask the admin to configure one.`,
    );
    friendly.code = 'service_not_configured';
    friendly.status = lastErr.status;
    friendly.attempts = attempts;
    throw friendly;
  }
  throw lastErr || new Error('Image generation failed across all models.');
}

// Helper to download a remote provider URL into a Blob (so we can
// regenerate ObjectURLs after the provider's CDN expires the source
// link, and so the bulk-download ZIP can include the bytes).
export async function downloadAsBlob(url, signal) {
  const res = await fetch(url, { signal });
  if (!res.ok) throw new Error(`Could not download generated image (HTTP ${res.status}).`);
  return res.blob();
}
