// Cloud upscale path. Hits Replicate's models through the
// `/api/upscale-proxy` Vercel function so the user's GPU compute runs
// on Replicate's hardware instead of in the browser tab.
//
// Authentication is now admin-provisioned: the Replicate token lives in
// Firestore (`app_config/replicate.token`), the proxy reads it
// server-side via the Firebase Admin SDK, and the client sends NO
// Authorization header. Users are no longer required to bring their own
// key.

export const REPLICATE_PROVIDER_ID = 'replicate';

// Models the proxy whitelists. Keep in sync with `api/upscale-proxy.js`
// and the `settings/upscaler_models` Firestore doc that the admin
// panel writes. `accessLevel` is the *default* gating; the admin panel
// can override per-model.
export const REPLICATE_MODELS = [
  {
    id: 'nightmareai/real-esrgan',
    label: 'Real-ESRGAN x4plus',
    blurb: 'General-purpose upscaler. Same model the popular Real-ESRGAN Colab uses.',
    accessLevel: 'free',
    supportsFaceEnhance: true,
  },
  {
    id: 'tencentarc/gfpgan',
    label: 'GFPGAN (face restore)',
    blurb: 'Restores blurry / damaged faces. Great for portraits and old photos.',
    accessLevel: 'premium',
    supportsFaceEnhance: false,
    fixedScale: 2,
  },
  {
    id: 'sczhou/codeformer',
    label: 'CodeFormer (best face)',
    blurb: 'Highest-quality face restoration. Slower than GFPGAN but cleaner.',
    accessLevel: 'premium',
    supportsFaceEnhance: false,
  },
];

const PROXY_PATH = '/api/upscale-proxy';

// Replicate prediction states we care about. Anything not in this set
// (e.g. very rarely seen `canceled` typo before the typo was fixed
// upstream) is treated as "still working".
const TERMINAL_STATES = new Set(['succeeded', 'failed', 'canceled']);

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
//
// No Authorization header — the proxy uses an admin-provisioned token
// from Firestore. If the admin hasn't set one yet, the proxy returns
// 503 with `error: "service_not_configured"` which we surface as a
// readable message.
// ---------------------------------------------------------------------------

async function startPrediction({ model, image, scale, face_enhance, signal }) {
  const res = await fetch(PROXY_PATH, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ model, image, scale, face_enhance }),
    signal,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const detail = data?.detail || data?.error || data?.message || `HTTP ${res.status}`;
    if (data?.error === 'service_not_configured') {
      throw new Error(data.message || 'The cloud upscaler is offline. Contact the site admin.');
    }
    throw new Error(typeof detail === 'string' ? detail : JSON.stringify(detail));
  }
  if (!data.id) throw new Error('Replicate did not return a prediction id.');
  return data;
}

async function getPrediction({ id, signal }) {
  const res = await fetch(`${PROXY_PATH}?id=${encodeURIComponent(id)}`, {
    method: 'GET',
    signal,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const detail = data?.detail || data?.error || data?.message || `HTTP ${res.status}`;
    throw new Error(typeof detail === 'string' ? detail : JSON.stringify(detail));
  }
  return data;
}

async function cancelPrediction({ id }) {
  // Best-effort. Don't surface errors — the worst that happens is we
  // pay for a few extra seconds of compute we no longer want.
  try {
    await fetch(`${PROXY_PATH}?id=${encodeURIComponent(id)}`, {
      method: 'DELETE',
    });
  } catch { /* swallow */ }
}

// ---------------------------------------------------------------------------
// Output download
// ---------------------------------------------------------------------------

async function downloadOutput(outputUrl, signal) {
  const res = await fetch(outputUrl, { signal });
  if (!res.ok) throw new Error(`Could not download upscaled image (HTTP ${res.status}).`);
  const blob = await res.blob();
  const url = URL.createObjectURL(blob);
  const img = new Image();
  const dims = await new Promise((resolve, reject) => {
    img.onload = () => resolve({ w: img.naturalWidth, h: img.naturalHeight });
    img.onerror = () => reject(new Error('Could not decode upscaled image.'));
    img.src = url;
  });
  return { url, blob, w: dims.w, h: dims.h };
}

// ---------------------------------------------------------------------------
// Public entry point
// ---------------------------------------------------------------------------

export async function runReplicateUpscale({
  file,
  scale = 4,
  model = 'nightmareai/real-esrgan',
  faceEnhance = false,
  onProgress = () => {},
  signal,
}) {
  const allowed = REPLICATE_MODELS.some((m) => m.id === model);
  if (!allowed) {
    throw new Error(`Model "${model}" is not supported.`);
  }

  onProgress(2, 'Preparing image…');
  const prep = await prepareCloudInput(file);
  if (signal?.aborted) throw new DOMException('Aborted', 'AbortError');

  onProgress(8, 'Sending to cloud GPU…');
  const prediction = await startPrediction({
    model,
    image: prep.dataUrl,
    scale,
    face_enhance: faceEnhance,
    signal,
  });

  // Poll loop. Replicate's per-image latency is in the 5–30 s range so
  // 1.5 s polling gives us responsive progress without melting the API.
  const POLL_INTERVAL_MS = 1500;
  const TIMEOUT_MS = 4 * 60 * 1000; // 4 minutes
  const startedAt = Date.now();
  let current = prediction;

  // Visual progress: linearly ramp 8% → 95% over the first 30 s, then
  // pin to 95% until the result actually arrives. Replicate doesn't
  // expose a real progress signal so this is just a UX nicety.
  function tickProgress() {
    const elapsed = Date.now() - startedAt;
    const pct = Math.min(95, 8 + Math.round((elapsed / 30000) * 87));
    onProgress(pct, 'Upscaling on cloud GPU…');
  }

  try {
    while (!TERMINAL_STATES.has(current?.status)) {
      if (signal?.aborted) {
        cancelPrediction({ id: current.id });
        throw new DOMException('Aborted', 'AbortError');
      }
      if (Date.now() - startedAt > TIMEOUT_MS) {
        cancelPrediction({ id: current.id });
        throw new Error('Cloud upscale timed out after 4 minutes.');
      }
      tickProgress();
      // eslint-disable-next-line no-await-in-loop
      await new Promise((r) => setTimeout(r, POLL_INTERVAL_MS));
      // eslint-disable-next-line no-await-in-loop
      current = await getPrediction({ id: prediction.id, signal });
    }

    if (current.status !== 'succeeded') {
      const detail = current.error || current.logs || `Prediction ${current.status}.`;
      throw new Error(typeof detail === 'string' ? detail : JSON.stringify(detail));
    }

    // `output` can be a string URL or an array of URLs depending on
    // the model. Pick the last one (final iteration for multi-step
    // models; single result for ESRGAN).
    let outputUrl = current.output;
    if (Array.isArray(outputUrl)) outputUrl = outputUrl[outputUrl.length - 1];
    if (typeof outputUrl !== 'string') {
      throw new Error('Replicate returned no upscaled output.');
    }

    onProgress(96, 'Downloading result…');
    const downloaded = await downloadOutput(outputUrl, signal);
    onProgress(100, 'Done.');
    return downloaded;
  } catch (err) {
    if (err?.name !== 'AbortError') {
      // best-effort cancel so we don't keep paying for compute
      if (current?.id) cancelPrediction({ id: current.id });
    }
    throw err;
  }
}
