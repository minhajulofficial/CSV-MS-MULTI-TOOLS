// POST /api/upscale — internal Image Upscaler (server API, Option A1).
//
// Uploads a photo, upscales it 2x-8x with Replicate Real-ESRGAN, and
// returns a download URL. The provider call lives behind the small
// adapter in ./_lib/replicateUpscaler.js so switching providers later
// means replacing the adapter, not this route.
//
// Auth: Firebase ID token (Bearer header, body.idToken or ?idToken=),
// same shape as api/ai-pool.js / api/adobe-tracker.js. Signed-in users
// only — the tool requires login (DEFAULT_TOOLS.upscaler.requireLogin).
//
// Credits: charged CLIENT-side via gate.charge() after a successful
// upscale (same pattern as the Background Remover / Generator) — this
// route does no credit accounting, so a failed upscale never charges.
//
// Request body (JSON): { imageDataUri, scale, faceEnhance }
//   imageDataUri: data URI, image/jpeg | image/png | image/webp only.
//   scale:        2 | 4 | 6 | 8 (default 4).
//   faceEnhance:  boolean (default false).
// Response: { ok: true, outputUrl, predictionId, scale } — the client
// fetches outputUrl as a blob for preview/download (the URL is NOT
// returned as base64: large outputs could exceed Vercel's 4.5 MB
// response limit).
//
// Limits (Vercel serverless, 60 s budget):
//   - input data URI capped at 4 MiB (Vercel request body limit is
//     4.5 MB) -> 413 when larger, with a clear user-facing message.
//   - provider call capped at 45 s -> 504 on timeout.
//   - no REPLICATE_API_TOKEN -> 503 'upscaler not configured' (never
//     crash, never fake success). Set it in Vercel: Project Settings ->
//     Environment Variables -> REPLICATE_API_TOKEN (Production).
//
// The API token is never logged, never echoed back, never committed.

const { verifyIdToken } = require('./_lib/firebaseAdmin');
const { upscaleImage } = require('./_lib/replicateUpscaler');

// Allowed scales — the Tools page promises 2x-8x.
const ALLOWED_SCALES = [2, 4, 6, 8];
const DEFAULT_SCALE = 4;
// Vercel request body limit is 4.5 MB; cap the data URI at 4 MiB so the
// JSON wrapper still fits. The client checks file size before sending.
const MAX_DATA_URI_CHARS = 4 * 1024 * 1024;
// Provider deadline inside the 60 s serverless budget (vercel.json
// maxDuration: 60 for this route).
const PROVIDER_TIMEOUT_MS = 45000;

const DATA_URI_RE = /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/;

function sendJson(res, code, obj) {
  res.setHeader('Content-Type', 'application/json');
  res.status(code).end(JSON.stringify(obj));
}

function parseScale(raw) {
  if (raw === undefined || raw === null || raw === '') return DEFAULT_SCALE;
  const n = Number(raw);
  return ALLOWED_SCALES.includes(n) ? n : null;
}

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

  // Auth — Firebase ID token (same shape as api/adobe-tracker.js).
  const header = String(req.headers.authorization || '');
  const bearer = header.toLowerCase().startsWith('bearer ') ? header.slice(7).trim() : '';
  const idToken = bearer || String(body.idToken || '') || String((req.query || {}).idToken || '');
  if (!idToken) {
    sendJson(res, 401, { ok: false, error: 'Sign in required.', code: 'unauthenticated' });
    return;
  }
  const verify = (deps && deps.verifyIdTokenFn) || verifyIdToken;
  let uid = '';
  try {
    const decoded = await verify(idToken);
    uid = decoded.uid || '';
  } catch {
    sendJson(res, 401, { ok: false, error: 'Invalid or expired session. Sign in again.', code: 'unauthenticated' });
    return;
  }
  if (!uid) {
    sendJson(res, 401, { ok: false, error: 'Sign in required.', code: 'unauthenticated' });
    return;
  }

  // Validation.
  const imageDataUri = typeof body.imageDataUri === 'string' ? body.imageDataUri : '';
  if (!imageDataUri) {
    sendJson(res, 400, { ok: false, error: 'No image provided.', code: 'bad-image' });
    return;
  }
  if (imageDataUri.length > MAX_DATA_URI_CHARS) {
    sendJson(res, 413, {
      ok: false,
      error: 'Image is too large — please use an image under 4 MB.',
      code: 'image-too-large',
    });
    return;
  }
  if (!DATA_URI_RE.test(imageDataUri)) {
    sendJson(res, 400, {
      ok: false,
      error: 'Unsupported image — please upload a JPG, PNG or WebP image.',
      code: 'bad-image',
    });
    return;
  }
  const scale = parseScale(body.scale);
  if (scale === null) {
    sendJson(res, 400, {
      ok: false,
      error: 'Scale must be 2, 4, 6 or 8.',
      code: 'bad-scale',
    });
    return;
  }
  const faceEnhance = body.faceEnhance === true;

  // Provider key — absent means "not configured", never a crash.
  const token =
    (deps && Object.prototype.hasOwnProperty.call(deps, 'token')
      ? deps.token
      : process.env.REPLICATE_API_TOKEN) || '';
  if (!token) {
    sendJson(res, 503, {
      ok: false,
      error: 'Upscaler is not configured yet — the site admin needs to add a Replicate API key.',
      code: 'not-configured',
    });
    return;
  }

  const upscale = (deps && deps.upscaleFn) || upscaleImage;
  try {
    const { url, predictionId } = await upscale({
      imageDataUri,
      scale,
      faceEnhance,
      token,
      timeoutMs: PROVIDER_TIMEOUT_MS,
    });
    sendJson(res, 200, { ok: true, outputUrl: url, predictionId, scale });
  } catch (err) {
    const code = err && err.code;
    if (code === 'PROVIDER_NOT_CONFIGURED') {
      sendJson(res, 503, {
        ok: false,
        error: 'Upscaler is not configured yet — the site admin needs to add a Replicate API key.',
        code: 'not-configured',
      });
      return;
    }
    if (code === 'PROVIDER_TIMEOUT') {
      sendJson(res, 504, {
        ok: false,
        error: 'Upscaler timed out — please try again.',
        code: 'provider-timeout',
      });
      return;
    }
    // PROVIDER_FAILED / PROVIDER_ERROR and anything unexpected.
    sendJson(res, 502, {
      ok: false,
      error: 'Upscaler failed — please try again with a different image.',
      code: 'provider-error',
    });
  }
}

module.exports = handler;
module.exports.ALLOWED_SCALES = ALLOWED_SCALES;
module.exports.DEFAULT_SCALE = DEFAULT_SCALE;
module.exports.MAX_DATA_URI_CHARS = MAX_DATA_URI_CHARS;
module.exports.PROVIDER_TIMEOUT_MS = PROVIDER_TIMEOUT_MS;
