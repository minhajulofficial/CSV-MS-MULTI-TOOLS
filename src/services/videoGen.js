// Client-side AI video generation service. Routes through the
// `/api/video-gen-proxy` Vercel function which forwards to Replicate
// using the same admin-provisioned token the image-gen / upscaler
// proxies use. Mirrors the patterns in `imageGen.js` (single source
// of poll loop, error mapping, abort propagation, per-model
// cooldown table for failover).
//
// Polling is slower than image gen — video models can take minutes —
// so the timeout is bumped to 8 minutes and the poll interval to 4 s.
//
// Models can be text-to-video (t2v), image-to-video (i2v), or both.
// `supportsImage` and `supportsText` flags on each catalog entry let
// the UI grey out the wrong mode.

const PROXY_PATH = '/api/video-gen-proxy';

export const VIDEO_GEN_PROVIDER_ID = 'replicate';

// Aspect ratios available across video models. Each model declares its
// supported subset; the UI greys out unsupported ratios.
export const VIDEO_ASPECT_RATIOS = [
  { id: '16:9', label: '16:9', blurb: 'Wide / horizontal' },
  { id: '9:16', label: '9:16', blurb: 'Vertical / Reels' },
  { id: '1:1',  label: '1:1',  blurb: 'Square'            },
  { id: '4:3',  label: '4:3',  blurb: 'Classic 4:3'       },
  { id: '3:4',  label: '3:4',  blurb: 'Portrait'          },
];

export const VIDEO_DURATIONS = [
  { id: 5,  label: '5s'  },
  { id: 6,  label: '6s'  },
  { id: 8,  label: '8s'  },
  { id: 10, label: '10s' },
];

export const VIDEO_RESOLUTIONS = [
  { id: '480p',  label: '480p',  blurb: 'Lowest, fastest' },
  { id: '720p',  label: '720p',  blurb: 'HD'              },
  { id: '768p',  label: '768p',  blurb: 'Hailuo native'   },
  { id: '1080p', label: '1080p', blurb: 'Full HD'         },
];

// Built-in model catalog. Keep in sync with the proxy's
// `DEFAULT_MODELS` and `buildModelInput()` branches.
export const VIDEO_GEN_MODELS = [
  {
    id: 'minimax/hailuo-02',
    label: 'Hailuo 02',
    blurb: 'Default. Text + image → video. ~6–10s, up to 1080p.',
    accessLevel: 'free',
    costMultiplier: 1,
    aspects: ['16:9', '9:16', '1:1'],
    durations: [6, 10],
    resolutions: ['512p', '768p', '1080p'],
    supportsText: true,
    supportsImage: true,
    inputSchema: 'hailuo',
  },
  {
    id: 'bytedance/seedance-1-lite',
    label: 'Seedance Lite',
    blurb: 'Fast. Text + image → video. Cheap default for bulk runs.',
    accessLevel: 'free',
    costMultiplier: 1,
    aspects: ['16:9', '9:16', '1:1', '4:3', '3:4'],
    durations: [5, 10],
    resolutions: ['480p', '720p', '1080p'],
    supportsText: true,
    supportsImage: true,
    inputSchema: 'seedance',
  },
  {
    id: 'bytedance/seedance-1-pro',
    label: 'Seedance Pro',
    blurb: 'Higher quality Seedance. Text + image → video.',
    accessLevel: 'premium',
    costMultiplier: 2,
    aspects: ['16:9', '9:16', '1:1', '4:3', '3:4'],
    durations: [5, 10],
    resolutions: ['480p', '720p', '1080p'],
    supportsText: true,
    supportsImage: true,
    inputSchema: 'seedance',
  },
  {
    id: 'kwaivgi/kling-v2.1',
    label: 'Kling v2.1',
    blurb: 'Premium. Image → video, smooth motion, 5–10 s.',
    accessLevel: 'premium',
    costMultiplier: 3,
    aspects: ['16:9', '9:16', '1:1'],
    durations: [5, 10],
    resolutions: ['720p', '1080p'],
    supportsText: false,
    supportsImage: true,
    inputSchema: 'kling',
  },
  {
    id: 'google/veo-3-fast',
    label: 'Veo 3 Fast',
    blurb: 'Google\'s flagship. Text + image → video, with audio.',
    accessLevel: 'premium',
    costMultiplier: 5,
    aspects: ['16:9', '9:16'],
    durations: [8],
    resolutions: ['720p'],
    supportsText: true,
    supportsImage: true,
    inputSchema: 'veo',
  },
  {
    id: 'wan-video/wan-2.2-i2v-fast',
    label: 'Wan 2.2 i2v',
    blurb: 'Open-source image-to-video. Fast and free.',
    accessLevel: 'free',
    costMultiplier: 2,
    aspects: ['16:9', '9:16', '1:1'],
    durations: [5],
    resolutions: ['720p'],
    supportsText: false,
    supportsImage: true,
    inputSchema: 'wan',
  },
];

export function findVideoModel(id) {
  return VIDEO_GEN_MODELS.find((m) => m.id === id) || null;
}

// ---------------------------------------------------------------------------
// Per-tab cooldown table — same envelope as `imageGen.js` so the
// per-feature failure of one model doesn't degrade the other.
// ---------------------------------------------------------------------------

const COOLDOWN_KEY = 'csvtree_video_gen_cooldowns_v1';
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

export function isVideoModelInCooldown(modelId) {
  const map = readCooldowns();
  return !!map[modelId] && map[modelId] > Date.now();
}

export function parkVideoModel(modelId, ms = KEY_REHAB_MS) {
  const map = readCooldowns();
  map[modelId] = Date.now() + ms;
  writeCooldowns(map);
}

export function clearVideoCooldowns() {
  writeCooldowns({});
}

// ---------------------------------------------------------------------------
// Replicate prediction lifecycle (same envelope as imageGen.js)
// ---------------------------------------------------------------------------

const TERMINAL_STATES = new Set(['succeeded', 'failed', 'canceled']);

// Build optional `X-User-Replicate-Token` header for BYOK runs.
function authHeaders(userToken) {
  if (!userToken) return {};
  const trimmed = String(userToken).trim();
  return trimmed ? { 'X-User-Replicate-Token': trimmed } : {};
}

async function startPrediction({ model, prompt, aspectRatio, duration, resolution, image, seed, userToken, signal }) {
  const res = await fetch(PROXY_PATH, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...authHeaders(userToken) },
    body: JSON.stringify({ model, prompt, aspectRatio, duration, resolution, image, seed }),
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

// Single-attempt run against one model. `runVideoGen` wraps this with
// failover logic. Polling cadence is slower than image gen because
// video models are typically 30 s – 4 min per prediction.
async function runOnce({
  model, prompt, aspectRatio, duration, resolution, image, seed,
  userToken, onProgress, signal,
}) {
  onProgress(3, 'Submitting…');
  const prediction = await startPrediction({
    model, prompt, aspectRatio, duration, resolution, image, seed, userToken, signal,
  });
  const usedUserToken = !!prediction.__usedUserToken;

  const POLL_INTERVAL_MS = 4000;
  const TIMEOUT_MS = 8 * 60 * 1000;
  const startedAt = Date.now();
  let current = prediction;

  function tickProgress() {
    const elapsed = Date.now() - startedAt;
    // Linear ramp 5% -> 95% over ~3 min, then hold.
    const pct = Math.min(95, 5 + Math.round((elapsed / 180000) * 90));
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
        throw new Error('Video generation timed out after 8 minutes.');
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
 * Run video generation with optional auto-failover.
 *
 * @param {object} args
 * @param {string} args.prompt
 * @param {string} [args.aspectRatio='16:9']
 * @param {number} [args.duration=6]
 * @param {string} [args.resolution='720p']
 * @param {string} [args.image] - https URL or data:image/... base64 URI
 * @param {number} [args.seed]
 * @param {string[]} args.modelChain - ordered model ids to try
 * @param {boolean} [args.autoFailover=true]
 * @param {(pct:number, msg?:string, ctx?:object)=>void} [args.onProgress]
 * @param {AbortSignal} [args.signal]
 * @returns {Promise<{urls:string[], model:string, predictionId:string, attempts:Array}>}
 */
export async function runVideoGen({
  prompt,
  aspectRatio = '16:9',
  duration = 6,
  resolution = '720p',
  image,
  seed,
  userToken,
  modelChain,
  autoFailover = true,
  // Set of provider IDs the admin has switched OFF in the panel.
  // Video gen is currently Replicate-only, so the only meaningful
  // value is `new Set(['replicate'])` — but we keep the same shape
  // as the image-gen helper for symmetry and future providers.
  disabledProviders,
  onProgress = () => {},
  signal,
}) {
  if (!prompt || !prompt.trim()) {
    throw new Error('Prompt is required.');
  }
  const disabled = disabledProviders instanceof Set
    ? disabledProviders
    : new Set(Array.isArray(disabledProviders) ? disabledProviders : []);
  if (disabled.has('replicate')) {
    // Every video model routes through Replicate today, so disabling
    // it disables the whole tool. Bail out before any network call.
    throw new Error('Replicate is switched OFF in the admin panel. Ask the admin to re-enable it to use the AI Video Generator.');
  }
  const baseChain = (modelChain && modelChain.length ? modelChain : ['minimax/hailuo-02']);
  let chain = baseChain.filter((m) => !isVideoModelInCooldown(m));
  // Self-heal: if every model in the requested chain is in cooldown,
  // it's almost always because of a previous run that hit a config
  // error and poisoned the table. Clear it and try again so the user
  // isn't permanently locked out.
  if (!chain.length && baseChain.length) {
    clearVideoCooldowns();
    chain = [...baseChain];
  }
  if (!chain.length) {
    throw new Error('All configured video-gen models are cooling down. Try again in a few minutes.');
  }

  const attempts = [];
  let lastErr = null;
  // Video gen routes everything through Replicate, so a single
  // `service_not_configured` from the proxy means the whole provider
  // is offline — short-circuit the chain instead of making N
  // identical 503 round-trips.
  let providerOffline = false;
  let allConfigErrors = true;

  for (let i = 0; i < chain.length; i += 1) {
    const model = chain[i];
    if (providerOffline) {
      attempts.push({
        model,
        ok: false,
        skipped: true,
        error: 'Replicate is offline — skipped.',
      });
      continue;
    }
    try {
      const result = await runOnce({
        model,
        prompt,
        aspectRatio,
        duration,
        resolution,
        image,
        seed,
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
        providerOffline = true;
      } else {
        allConfigErrors = false;
      }
      if (shouldParkOnFailover(err)) parkVideoModel(model);
      onProgress(0, `Backup model engaged (was: ${model})`, { model, failover: true });
      // continue to next model
    }
  }
  if (allConfigErrors && lastErr?.code === 'service_not_configured') {
    const friendly = new Error(
      'Replicate is offline. Add your own Replicate token in Settings → API Keys, or ask the admin to configure one.',
    );
    friendly.code = 'service_not_configured';
    friendly.status = lastErr.status;
    friendly.attempts = attempts;
    throw friendly;
  }
  throw lastErr || new Error('Video generation failed across all models.');
}

// Helper to download a remote provider URL into a Blob (so the bulk
// download ZIP can include the bytes and so the user can save mp4
// before the provider's CDN expires the link).
export async function downloadVideoBlob(url, signal) {
  const res = await fetch(url, { signal });
  if (!res.ok) throw new Error(`Could not download generated video (HTTP ${res.status}).`);
  return res.blob();
}

// Convert a File (image upload) into a base64 data URI suitable for
// the proxy's `image` field. Caller is responsible for size validation
// (the proxy rejects > ~8 MB).
export function fileToDataUri(file) {
  return new Promise((resolve, reject) => {
    const fr = new FileReader();
    fr.onload = () => resolve(String(fr.result || ''));
    fr.onerror = () => reject(fr.error || new Error('Could not read image.'));
    fr.readAsDataURL(file);
  });
}
