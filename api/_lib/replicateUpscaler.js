/**
 * Replicate adapter for the Image Upscaler (Real-ESRGAN).
 *
 * This module is the ONLY place that knows about Replicate. The API route
 * (api/upscale.js) calls `upscaleImage()` and gets back an output URL —
 * switching providers later means replacing this file, not the route.
 *
 * Provider: Replicate `nightmareai/real-esrgan` via the model-predictions
 * endpoint (no pinned version hash — always the model's current release):
 *   POST https://api.replicate.com/v1/models/nightmareai/real-esrgan/predictions
 *   Authorization: Token <REPLICATE_API_TOKEN>
 *   body: { input: { image, scale, face_enhance } }
 * Output is a single image URI (string).
 *
 * Notes on the contract, verified against Replicate's API docs 2026-11-24:
 * - `image` accepts a URL or a data URI.
 * - `scale` is a number (default 4, max 10).
 * - `face_enhance` is a boolean (default false).
 * - The prediction is polled on `urls.get` until `succeeded`, `failed`
 *   or `canceled`. Terminal states also include `canceled`.
 *
 * The adapter never logs or returns the API token.
 */

const REPLICATE_API = 'https://api.replicate.com/v1';
const MODEL = 'nightmareai/real-esrgan';
// Poll every 1.5s; the caller caps the total wait (serverless 60s budget).
const POLL_INTERVAL_MS = 1500;

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function tokenMissingError() {
  const err = new Error('REPLICATE_API_TOKEN is not configured');
  err.code = 'PROVIDER_NOT_CONFIGURED';
  return err;
}

async function replicateFetch(token, path, options, fetchImpl) {
  const res = await fetchImpl(`${REPLICATE_API}${path}`, {
    ...(options || {}),
    headers: {
      Authorization: `Token ${token}`,
      'Content-Type': 'application/json',
      ...(options && options.headers ? options.headers : {}),
    },
  });
  let body = null;
  try {
    body = await res.json();
  } catch (_) {
    body = null;
  }
  if (!res.ok) {
    const detail =
      (body && body.detail) ||
      (body && body.error) ||
      `Replicate request failed (${res.status})`;
    const err = new Error(detail);
    err.code = 'PROVIDER_ERROR';
    err.status = res.status;
    throw err;
  }
  return body;
}

function createPrediction(token, { image, scale, faceEnhance }, fetchImpl) {
  return replicateFetch(
    token,
    `/models/${MODEL}/predictions`,
    {
      method: 'POST',
      body: JSON.stringify({
        input: { image, scale, face_enhance: !!faceEnhance },
      }),
    },
    fetchImpl,
  );
}

async function getPrediction(token, id, fetchImpl) {
  return replicateFetch(token, `/predictions/${id}`, { method: 'GET' }, fetchImpl);
}

function outputUrl(prediction) {
  const out = prediction && prediction.output;
  if (typeof out === 'string') return out;
  if (Array.isArray(out) && typeof out[0] === 'string') return out[0];
  return null;
}

/**
 * Upscale an image via Replicate Real-ESRGAN.
 *
 * @param {object} opts
 * @param {string} opts.imageDataUri  data URI of the source image (jpg/png/webp)
 * @param {number} opts.scale         2, 4, 6 or 8 (validated by the caller)
 * @param {boolean} opts.faceEnhance  face-enhance on/off
 * @param {string} opts.token         Replicate API token (from env; never logged)
 * @param {number} [opts.timeoutMs]   overall deadline (default 45000)
 * @param {function} [opts.fetchFn]   injectable fetch (tests only)
 * @returns {Promise<{ url: string, predictionId: string }>}
 * @throws Error with .code: PROVIDER_NOT_CONFIGURED | PROVIDER_ERROR |
 *         PROVIDER_TIMEOUT | PROVIDER_FAILED
 */
async function upscaleImage({
  imageDataUri,
  scale,
  faceEnhance,
  token,
  timeoutMs,
  fetchFn,
}) {
  if (!token) throw tokenMissingError();
  const deadline = Date.now() + (Number(timeoutMs) || 45000);
  const fetchImpl = typeof fetchFn === 'function' ? fetchFn : fetch;

  const created = await createPrediction(
    token,
    { image: imageDataUri, scale, faceEnhance },
    fetchImpl,
  );
  let prediction = created;
  while (prediction && ['starting', 'processing'].includes(prediction.status)) {
    if (Date.now() >= deadline) {
      const err = new Error('Upscaler timed out — please try again');
      err.code = 'PROVIDER_TIMEOUT';
      throw err;
    }
    await sleep(Math.min(POLL_INTERVAL_MS, Math.max(0, deadline - Date.now())));
    prediction = await getPrediction(token, prediction.id, fetchImpl);
  }
  if (!prediction || prediction.status === 'failed' || prediction.status === 'canceled') {
    const err = new Error(
      (prediction && prediction.error) ||
        'Upscaler failed — please try again with a different image',
    );
    err.code = 'PROVIDER_FAILED';
    throw err;
  }
  const url = outputUrl(prediction);
  if (!url) {
    const err = new Error('Upscaler returned no image');
    err.code = 'PROVIDER_FAILED';
    throw err;
  }
  return { url, predictionId: prediction.id };
}

module.exports = {
  upscaleImage,
  MODEL,
  REPLICATE_API,
};
