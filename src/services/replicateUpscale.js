// Cloud upscale path. Hits Replicate's Real-ESRGAN model through the
// `/api/upscale-proxy` Vercel function so the user's GPU compute runs
// on Replicate's hardware instead of in the browser tab.
//
// Why this is a separate file from `services/aiApi.js`:
//   * Replicate is not a metadata-generation provider, so we deliberately
//     do not register it in PROVIDERS — adding it there would pull it
//     into the auto-fallback chain in `buildAttemptPlan`, which would
//     try to drive the upscaler API as if it were a chat-completions
//     vision endpoint.
//   * Keeping the module separate also keeps the upscale-tool code
//     isolated from the larger metadata pipeline so a refactor on one
//     side can't accidentally break the other.
//
// Key storage piggy-backs on aiApi.js's `addKey/listKeys/...` because
// those helpers are keyed by an arbitrary provider string — no need to
// duplicate localStorage handling.

import {
  addKey, listKeys, listKeysMasked, removeKey, setActiveKey,
} from './aiApi';

export const REPLICATE_PROVIDER_ID = 'replicate';

// Models the proxy whitelists. Keep in sync with `api/upscale-proxy.js`.
//   • `nightmareai/real-esrgan` — matches the Colab default
//     (`RealESRGAN_x4plus.pth`). The `face_enhance` flag turns on GFPGAN
//     face restoration, which is the closest equivalent the user gets
//     to the Colab's optional AESRGAN model for portraits.
//
// More models can be added once we map their full input schemas. The
// proxy enforces the same allowlist server-side so adding a new model
// requires touching both files.
export const REPLICATE_MODELS = [
  {
    id: 'nightmareai/real-esrgan',
    label: 'Real-ESRGAN x4plus',
    blurb: 'Same model the popular Real-ESRGAN Colab uses. Best for general photos.',
    supportsFaceEnhance: true,
  },
];

const PROXY_PATH = '/api/upscale-proxy';

// Replicate prediction states we care about. Anything not in this set
// (e.g. very rarely seen `canceled` typo before the typo was fixed
// upstream) is treated as "still working".
const TERMINAL_STATES = new Set(['succeeded', 'failed', 'canceled']);

// ---------------------------------------------------------------------------
// Key storage (delegates to the shared aiApi store).
// ---------------------------------------------------------------------------

export function listReplicateKeysMasked() {
  return listKeysMasked(REPLICATE_PROVIDER_ID);
}

export function listReplicateKeys() {
  return listKeys(REPLICATE_PROVIDER_ID);
}

export function addReplicateKey(value) {
  // Same validation as aiApi.addKey, plus a soft check for the standard
  // Replicate prefix so we can give the user an early error when they
  // paste e.g. an OpenAI key by mistake.
  const trimmed = String(value || '').trim();
  if (!trimmed) throw new Error('API key is empty.');
  if (!trimmed.startsWith('r8_')) {
    throw new Error('Replicate tokens start with `r8_…`. Double-check that you copied the right key.');
  }
  return addKey(REPLICATE_PROVIDER_ID, trimmed);
}

export function removeReplicateKey(keyId) {
  removeKey(REPLICATE_PROVIDER_ID, keyId);
}

export function setActiveReplicateKey(keyId) {
  setActiveKey(REPLICATE_PROVIDER_ID, keyId);
}

export function getActiveReplicateKey() {
  const all = listKeys(REPLICATE_PROVIDER_ID);
  if (!all.length) return null;
  const active = all.find((k) => k.status === 'active') || all[0];
  return active ? active.value : null;
}

export function hasReplicateKey() {
  return Boolean(getActiveReplicateKey());
}

// ---------------------------------------------------------------------------
// Image preparation
//
// Vercel serverless functions cap JSON request bodies at ~4.5 MB. Base64
// inflates by ~4/3, so the source image we put in the prediction body
// can't exceed ~3.3 MB raw. To stay comfortably under the cap *and* keep
// the upstream prediction fast, we re-encode the source as a JPEG with
// quality 0.92 sized to fit within `maxDim` on the longest side. The
// upscale model still produces an output that's `scale`× the prepared
// dimensions, which is plenty for microstock-grade output.
// ---------------------------------------------------------------------------

const CLOUD_PREP_MAX_DIM = 1600;
const CLOUD_PREP_JPEG_QUALITY = 0.92;
// Hard ceiling we send through the proxy. A bit below Vercel's cap so
// we still have room for the JSON envelope + scale/face_enhance fields.
const CLOUD_PAYLOAD_BUDGET_BYTES = 4 * 1024 * 1024;

function blobToDataUrl(blob) {
  return new Promise((resolve, reject) => {
    const fr = new FileReader();
    fr.onload = () => resolve(String(fr.result || ''));
    fr.onerror = () => reject(new Error('Could not read image bytes.'));
    fr.readAsDataURL(blob);
  });
}

function loadImageElement(src) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Could not decode image.'));
    img.src = src;
  });
}

async function prepareCloudInput(file, { maxDim = CLOUD_PREP_MAX_DIM } = {}) {
  const objUrl = URL.createObjectURL(file);
  try {
    const img = await loadImageElement(objUrl);
    const w = img.naturalWidth;
    const h = img.naturalHeight;
    if (!w || !h) throw new Error('Image has zero dimensions.');

    const longest = Math.max(w, h);
    let targetW = w;
    let targetH = h;
    if (longest > maxDim) {
      const ratio = maxDim / longest;
      targetW = Math.round(w * ratio);
      targetH = Math.round(h * ratio);
    }

    const canvas = document.createElement('canvas');
    canvas.width = targetW;
    canvas.height = targetH;
    const ctx = canvas.getContext('2d');
    // JPEG can't carry alpha; flatten onto white so transparent inputs
    // don't render as black blocks once Replicate returns the upscale.
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, targetW, targetH);
    ctx.drawImage(img, 0, 0, targetW, targetH);

    function encodeAt(q) {
      return new Promise((resolve, reject) => {
        canvas.toBlob(
          (b) => (b ? resolve(b) : reject(new Error('Could not encode prepared image.'))),
          'image/jpeg',
          q,
        );
      });
    }

    let quality = CLOUD_PREP_JPEG_QUALITY;
    let blob = await encodeAt(quality);

    // If we're still over budget after sizing, ratchet the JPEG quality
    // down a couple of times before giving up. 0.6 is the floor — below
    // that we'd start visibly damaging the source.
    while (blob.size > CLOUD_PAYLOAD_BUDGET_BYTES && quality > 0.6) {
      quality -= 0.1;
      // eslint-disable-next-line no-await-in-loop
      blob = await encodeAt(quality);
    }
    if (blob.size > CLOUD_PAYLOAD_BUDGET_BYTES) {
      throw new Error(
        'Image is too large for the cloud upscaler. Resize it under 1600px on the longest side and try again.',
      );
    }

    const dataUrl = await blobToDataUrl(blob);
    return { dataUrl, w: targetW, h: targetH, bytes: blob.size, jpegQuality: quality };
  } finally {
    URL.revokeObjectURL(objUrl);
  }
}

// ---------------------------------------------------------------------------
// Replicate API helpers (talk to /api/upscale-proxy).
// ---------------------------------------------------------------------------

function authHeader(apiKey) {
  return `Token ${apiKey}`;
}

async function startPrediction({ apiKey, model, image, scale, face_enhance, signal }) {
  const res = await fetch(PROXY_PATH, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: authHeader(apiKey),
    },
    body: JSON.stringify({ model, image, scale, face_enhance }),
    signal,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const detail = data?.detail || data?.error || data?.message || `HTTP ${res.status}`;
    throw new Error(typeof detail === 'string' ? detail : JSON.stringify(detail));
  }
  if (!data.id) throw new Error('Replicate did not return a prediction id.');
  return data;
}

async function getPrediction({ apiKey, id, signal }) {
  const res = await fetch(`${PROXY_PATH}?id=${encodeURIComponent(id)}`, {
    method: 'GET',
    headers: { Authorization: authHeader(apiKey) },
    signal,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const detail = data?.detail || data?.error || data?.message || `HTTP ${res.status}`;
    throw new Error(typeof detail === 'string' ? detail : JSON.stringify(detail));
  }
  return data;
}

async function cancelPrediction({ apiKey, id }) {
  // Best-effort. Don't surface errors — the worst that happens is we
  // pay for a few extra seconds of compute we no longer want.
  try {
    await fetch(`${PROXY_PATH}?id=${encodeURIComponent(id)}`, {
      method: 'DELETE',
      headers: { Authorization: authHeader(apiKey) },
    });
  } catch { /* swallow */ }
}

function pickOutputUrl(output) {
  if (!output) return null;
  if (typeof output === 'string') return output;
  if (Array.isArray(output)) {
    // Some Replicate models return an array of URLs (last frame is the
    // final image); some return a single URL. Pick the last URL string.
    for (let i = output.length - 1; i >= 0; i -= 1) {
      if (typeof output[i] === 'string') return output[i];
    }
  }
  if (typeof output === 'object') {
    const candidate = output.image || output.url || output.output;
    if (typeof candidate === 'string') return candidate;
  }
  return null;
}

function sleep(ms, signal) {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) {
      reject(new DOMException('Aborted', 'AbortError'));
      return;
    }
    const t = setTimeout(resolve, ms);
    if (signal) {
      signal.addEventListener(
        'abort',
        () => {
          clearTimeout(t);
          reject(new DOMException('Aborted', 'AbortError'));
        },
        { once: true },
      );
    }
  });
}

// ---------------------------------------------------------------------------
// Public entry point. Drop-in shape compatible with `runUpscale` in
// `pages/ToolUpscaler.jsx` so the call-site can switch between local and
// cloud paths with the same handler.
//
// Returns: { url, blob, w, h }.
// ---------------------------------------------------------------------------

const POLL_INTERVAL_MS = 1500;
const POLL_TIMEOUT_MS = 4 * 60 * 1000;     // 4 min hard cap
const PROGRESS_COMPLETE_AT_S = 25;          // most 4x upscales finish by here

export async function runReplicateUpscale({
  file,
  scale = 4,
  model = 'nightmareai/real-esrgan',
  faceEnhance = false,
  onProgress = () => {},
  signal,
}) {
  const apiKey = getActiveReplicateKey();
  if (!apiKey) {
    throw new Error('No Replicate API token saved. Add one in the Settings panel of the upscaler.');
  }
  const allowed = REPLICATE_MODELS.some((m) => m.id === model);
  if (!allowed) {
    throw new Error(`Model "${model}" is not supported.`);
  }

  onProgress(2, 'Preparing image…');
  const prep = await prepareCloudInput(file);
  if (signal?.aborted) throw new DOMException('Aborted', 'AbortError');

  onProgress(8, 'Sending to cloud GPU…');
  const prediction = await startPrediction({
    apiKey,
    model,
    image: prep.dataUrl,
    scale,
    face_enhance: faceEnhance,
    signal,
  });

  // Poll until terminal. Translate elapsed time into a 8-95% progress
  // bar so the user has feedback even though Replicate only reports
  // discrete state transitions, not percentage progress.
  const startTs = Date.now();
  let last = prediction;
  for (;;) {
    if (signal?.aborted) {
      cancelPrediction({ apiKey, id: prediction.id });
      throw new DOMException('Aborted', 'AbortError');
    }
    if (Date.now() - startTs > POLL_TIMEOUT_MS) {
      cancelPrediction({ apiKey, id: prediction.id });
      throw new Error('Cloud upscale timed out after 4 minutes. Try a smaller image or a lower scale.');
    }

    const elapsedS = (Date.now() - startTs) / 1000;
    const ratio = Math.min(1, elapsedS / PROGRESS_COMPLETE_AT_S);
    onProgress(Math.round(8 + ratio * 87), prettyStage(last.status));

    if (TERMINAL_STATES.has(last.status)) break;

    // eslint-disable-next-line no-await-in-loop
    await sleep(POLL_INTERVAL_MS, signal);
    // eslint-disable-next-line no-await-in-loop
    last = await getPrediction({ apiKey, id: prediction.id, signal });
  }

  if (last.status !== 'succeeded') {
    const reason = last.error || last.logs?.split('\n').slice(-3).join(' ') || `Prediction ${last.status}.`;
    throw new Error(`Cloud upscale failed: ${reason}`);
  }

  const outputUrl = pickOutputUrl(last.output);
  if (!outputUrl) {
    throw new Error('Cloud upscale finished but did not return an image URL.');
  }

  onProgress(96, 'Downloading upscaled image…');
  const imgRes = await fetch(outputUrl, { signal });
  if (!imgRes.ok) {
    throw new Error(`Could not download upscaled image (HTTP ${imgRes.status}).`);
  }
  const blob = await imgRes.blob();
  const url = URL.createObjectURL(blob);

  // Read final dimensions back so the caller can report w×h to the user.
  const out = await loadImageElement(url);

  onProgress(100, 'Done.');
  return { url, blob, w: out.naturalWidth, h: out.naturalHeight };
}

function prettyStage(status) {
  switch (status) {
    case 'starting':   return 'Booting GPU…';
    case 'processing': return 'Upscaling on cloud GPU…';
    case 'succeeded':  return 'Done.';
    case 'failed':     return 'Failed.';
    case 'canceled':   return 'Cancelled.';
    default:           return 'Working…';
  }
}
