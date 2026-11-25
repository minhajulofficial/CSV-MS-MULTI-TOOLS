// Client for the internal Image Upscaler — original PixelBoost free design.
//
// Two engines, exactly like the original:
//   fast — runs ENTIRELY in the browser: canvas resize (createImageBitmap
//     + drawImage with smoothing 'high' — the original's local engine).
//     No server call, no credits, instant. GIF input is first frame only,
//     like the original.
//   ai-fast / ai-plus / anime — Real-ESRGAN on the user's own FREE
//     HuggingFace Space (minhajulofficial/pixelboost-upscaler) via the
//     /api/upscale async route (start -> poll). Also free — no credits,
//     no API key. The Space returns PNG; jpg/webp output is converted
//     client-side on a canvas, like the original.
//
// Bulk: the page upscales many files (Fast in sequence, AI strictly
// one job at a time) and zips the results with JSZip. JSZip is imported
// dynamically inside buildUpscaleZip so this module stays importable
// in Node (pure-logic tests) without the dependency.
//
// No charge anywhere: the upscaler is free by design (cost 0 in
// DEFAULT_TOOLS.upscaler). Nothing in this file charges.

export const UPSCALE_MODES = [
  { id: 'fast', label: 'Fast', hint: 'Instant, in your browser — best for large images' },
  { id: 'ai-fast', label: 'AI Fast', hint: 'Real-ESRGAN x4v3 — balanced quality' },
  { id: 'ai-plus', label: 'AI Plus', hint: 'Real-ESRGAN x4plus — best quality' },
  { id: 'anime', label: 'Anime', hint: 'Real-ESRGAN anime — illustrations & line art' },
];
export const UPSCALE_MODE_IDS = UPSCALE_MODES.map((m) => m.id);
export const UPSCALE_DEFAULT_MODE = 'fast';

// Engine toggle — the original's ENGINE_SERVER / ENGINE_LOCAL.
// Server (default): Fast runs in the browser, AI runs Real-ESRGAN on the
// free HF Space via /api/upscale. Local (Your PC): everything runs on the
// device — Fast on canvas, AI as on-device ONNX inference (localAiUpscale).
export const UPSCALE_ENGINES = [
  { id: 'server', label: 'Server', hint: 'Free hosted Real-ESRGAN service' },
  { id: 'local', label: 'Your PC', hint: 'Runs on your device — nothing is uploaded' },
];
export const UPSCALE_ENGINE_IDS = UPSCALE_ENGINES.map((e) => e.id);
export const UPSCALE_DEFAULT_ENGINE = 'server';
export const UPSCALE_ENGINE_STORAGE_KEY = 'pixelboost_engine';

// Server modes = the existing list above. Local modes, exactly like the
// original's LOCAL_MODES (fast/ai/ai-plus — no anime: there is no
// on-device anime model). Local 'ai-plus' runs the x4v3 ONNX model — no
// public x4plus ONNX exists (same TODO as the original); the hint says
// so plainly instead of pretending otherwise.
export const UPSCALE_SERVER_MODES = UPSCALE_MODES;
export const UPSCALE_LOCAL_MODES = [
  { id: 'fast', label: 'Fast', hint: 'Instant, in your browser — best for large images' },
  { id: 'ai', label: 'AI', hint: 'Real-ESRGAN x4v3 on your PC — model downloads once (~5 MB)' },
  { id: 'ai-plus', label: 'AI Plus', hint: 'On your PC — same x4v3 model as AI (no x4plus ONNX published)' },
];

export function modesForEngine(engine) {
  return engine === 'local' ? UPSCALE_LOCAL_MODES : UPSCALE_SERVER_MODES;
}
export const UPSCALE_SCALES = [2, 4, 6];
export const UPSCALE_DEFAULT_SCALE = 2;
export const UPSCALE_FORMATS = ['png', 'jpg', 'webp'];
export const UPSCALE_DEFAULT_FORMAT = 'png';
export const UPSCALE_DEFAULT_QUALITY = 95;
// Client-side guards, mirroring the server limits in api/upscale.js.
export const UPSCALE_MAX_BYTES = 4 * 1024 * 1024;
export const UPSCALE_MAX_INPUT_MP = 4; // AI modes: input cap (the original's 4 MP)
export const UPSCALE_MAX_OUTPUT_MP = 40; // Fast mode: output cap (the original's 40 MP)
export const UPSCALE_ACCEPTED_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/gif'];

const CODE_MESSAGES = {
  'image-too-large': 'Image is too large — please use an image under 4 MB.',
  'bad-image': 'Unsupported image — please upload a JPG, PNG, WebP or GIF image.',
  'bad-scale': 'Scale must be 2, 4 or 6.',
  'bad-mode': 'Please choose Fast, AI Fast, AI Plus or Anime.',
  'bad-format': 'Format must be PNG, JPG or WebP.',
  'fast-is-local': 'Fast mode runs in your browser — no server call is needed.',
  'ai-input-too-large': 'Image is too large for AI mode (over 4 MP). Use Fast mode for large sources.',
  'output-too-large': 'That scale would make an image over 40 MP. Try a smaller scale.',
  'space-unavailable': 'The free AI service is starting up — please try again in a minute.',
  'job-expired': 'Job expired — please start a new upscale.',
  'job-lost': 'The AI job was lost (the service may have restarted). Please try again.',
  unauthenticated: 'Sign in required.',
};

export function isAiMode(mode) {
  return mode === 'ai' || mode === 'ai-fast' || mode === 'ai-plus' || mode === 'anime';
}

// 'ai-plus' exists in BOTH engines (server x4plus on the Space, local
// x4v3 fallback on-device), so callers must branch on engine + mode,
// never on mode alone. The page does: localAi = engine==='local' &&
// isLocalAiMode(mode); serverAi = engine==='server' && isServerAiMode(mode).
export function isServerAiMode(mode) {
  return mode === 'ai-fast' || mode === 'ai-plus' || mode === 'anime';
}

export function isLocalAiMode(mode) {
  return mode === 'ai' || mode === 'ai-plus';
}

export function modeLabel(mode) {
  const found = UPSCALE_MODES.find((m) => m.id === mode);
  return found ? found.label : mode;
}

export function mimeForFormat(format) {
  if (format === 'jpg') return 'image/jpeg';
  if (format === 'webp') return 'image/webp';
  return 'image/png';
}

export function validateUpscaleFile(file) {
  if (!file) return 'Please choose an image first.';
  if (!UPSCALE_ACCEPTED_TYPES.includes(file.type)) {
    return 'Unsupported image — please upload a JPG, PNG, WebP or GIF image.';
  }
  if (file.size > UPSCALE_MAX_BYTES) {
    return 'Image is too large — please use an image under 4 MB.';
  }
  return null;
}

// Mirror of the server caps in api/upscale.js, so the user gets the
// message before any upload. AI input is capped at 4 MP; Fast output
// is capped at 40 MP (with the highest fitting scale as a suggestion).
export function validateUpscaleCaps({ width, height, scale, mode }) {
  const w = Number(width) || 0;
  const h = Number(height) || 0;
  if (!w || !h) return 'Could not read the image size.';
  const s = Number(scale) || UPSCALE_DEFAULT_SCALE;
  if (isAiMode(mode)) {
    const mp = (w * h) / 1_000_000;
    if (mp > UPSCALE_MAX_INPUT_MP) {
      return `Image is too large for AI mode (${w}×${h} ≈ ${mp.toFixed(1)} MP; cap 4 MP). Use Fast mode for large sources.`;
    }
    return null;
  }
  const outMp = (w * s * h * s) / 1_000_000;
  if (outMp > UPSCALE_MAX_OUTPUT_MP) {
    const fitting = [...UPSCALE_SCALES].sort((a, b) => b - a).find((x) => x < s && (w * x * h * x) / 1_000_000 <= UPSCALE_MAX_OUTPUT_MP);
    return fitting
      ? `That scale would make an image over 40 MP (${outMp.toFixed(1)} MP). Try ${fitting}× instead.`
      : `That scale would make an image over 40 MP (${outMp.toFixed(1)} MP). Try a smaller image.`;
  }
  return null;
}

export function fileToDataUri(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(new Error('Could not read the image file.'));
    reader.readAsDataURL(file);
  });
}

export function imageDimensions(dataUri) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve({ width: img.naturalWidth, height: img.naturalHeight });
    img.onerror = () => reject(new Error('Could not read the image.'));
    img.src = dataUri;
  });
}

// Same filename rule as the server (api/upscale.js outputFilename):
// AI keeps the mode in the name, Fast does not.
export function outputFileName(originalName, mode, scale, format) {
  const stem = String(originalName || 'image').replace(/\.[^.]+$/, '') || 'image';
  if (mode && mode !== 'fast') return `${stem}_upscaled_${mode}_${scale}x.${format}`;
  return `${stem}_upscaled_${scale}x.${format}`;
}

function canvasToBlob(canvas, mime, quality) {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => (blob ? resolve(blob) : reject(new Error('Could not encode the image.'))),
      mime,
      quality,
    );
  });
}

// Fast mode — the original's local engine: one canvas resize with
// high-quality smoothing. No unsharp/contrast/color finishing pass
// (the Pillow server Fast has one; the canvas engine does not — the
// original ships this exact engine as its local Fast, and a server
// Fast would need the sharp dependency + a synced package-lock.json,
// which the GitHub connector cannot fetch; see the round report).
// GIF input decodes to its first frame (createImageBitmap behaviour).
export async function runLocalUpscale({ file, scale = UPSCALE_DEFAULT_SCALE, format = UPSCALE_DEFAULT_FORMAT, quality = UPSCALE_DEFAULT_QUALITY } = {}) {
  if (!file) throw new Error('Please choose an image first.');
  if (!UPSCALE_SCALES.includes(scale)) throw new Error(CODE_MESSAGES['bad-scale']);
  if (!UPSCALE_FORMATS.includes(format)) throw new Error(CODE_MESSAGES['bad-format']);
  const bitmap = await createImageBitmap(file);
  const outW = Math.round(bitmap.width * scale);
  const outH = Math.round(bitmap.height * scale);
  const outMp = (outW * outH) / 1_000_000;
  if (outMp > UPSCALE_MAX_OUTPUT_MP) {
    const err = new Error(CODE_MESSAGES['output-too-large']);
    err.code = 'output-too-large';
    throw err;
  }
  const canvas = document.createElement('canvas');
  canvas.width = outW;
  canvas.height = outH;
  const ctx = canvas.getContext('2d');
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(bitmap, 0, 0, outW, outH);
  if (typeof bitmap.close === 'function') bitmap.close();
  const mime = mimeForFormat(format);
  const q = format === 'png' ? undefined : Math.min(1, Math.max(0.01, Number(quality) / 100));
  return canvasToBlob(canvas, mime, q);
}

// Convert a result blob (the Space always returns PNG) to the user's
// chosen format on a canvas — the original does the same for webp.
// JPEG has no alpha, so a white background is painted first.
export async function convertBlobFormat(blob, format = UPSCALE_DEFAULT_FORMAT, quality = UPSCALE_DEFAULT_QUALITY) {
  const mime = mimeForFormat(format);
  if (blob && blob.type === mime) return blob;
  const bitmap = await createImageBitmap(blob);
  const canvas = document.createElement('canvas');
  canvas.width = bitmap.width;
  canvas.height = bitmap.height;
  const ctx = canvas.getContext('2d');
  if (mime === 'image/jpeg') {
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
  }
  ctx.drawImage(bitmap, 0, 0);
  if (typeof bitmap.close === 'function') bitmap.close();
  const q = format === 'png' ? undefined : Math.min(1, Math.max(0.01, Number(quality) / 100));
  return canvasToBlob(canvas, mime, q);
}

function mapServerError(data, res, fallback) {
  const err = new Error(data.error || CODE_MESSAGES[data.code] || fallback || `Upscale failed (${res.status}).`);
  err.code = data.code || '';
  err.status = res.status;
  return err;
}

// ── AI modes: async start -> poll ─────────────────────────────────────
// The Space takes 20–90 s/image (plus cold starts) and a Vercel
// function dies at 60 s, so start answers 202 immediately and each
// poll does one bounded (~40 s) read of the Space queue, advancing the
// Firestore job. The client polls sequentially until done/error.

export async function startAiUpscale({ imageDataUri, scale = UPSCALE_DEFAULT_SCALE, mode = 'ai-plus', face = false, format = UPSCALE_DEFAULT_FORMAT, quality = UPSCALE_DEFAULT_QUALITY, filename = '', idToken = '', fetchFn = fetch } = {}) {
  const res = await fetchFn('/api/upscale', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...(idToken ? { Authorization: `Bearer ${idToken}` } : {}),
    },
    body: JSON.stringify({ action: 'start', imageDataUri, scale, mode, face, format, quality, filename }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data.ok) throw mapServerError(data, res, 'Could not start the AI upscale.');
  return data; // { ok, jobId, status: 'running', scale, mode }
}

export async function pollAiJob({ jobId, idToken = '', fetchFn = fetch } = {}) {
  const res = await fetchFn(`/api/upscale?jobId=${encodeURIComponent(jobId)}`, {
    method: 'GET',
    headers: idToken ? { Authorization: `Bearer ${idToken}` } : {},
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data.ok) throw mapServerError(data, res, 'Could not check the AI job.');
  return data; // { ok, status: 'running'|'done'|'error', outputUrl?, resultFilename?, error? }
}

export function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

// Poll sequentially until the job is done or errors. Same shape as the
// original frontend (poll every 2 s, up to 180 polls ≈ 6 min); each poll
// itself can take ~40 s on a slow Space, so wall time is bounded by
// the job's 25 min TTL, not by the poll count. onProgress is called
// with { status, poll } after every poll.
export async function waitAiUpscale({ jobId, idToken = '', onProgress, maxPolls = 180, intervalMs = 2000, fetchFn = fetch, sleepFn = sleep } = {}) {
  for (let poll = 1; poll <= maxPolls; poll++) {
    const data = await pollAiJob({ jobId, idToken, fetchFn });
    if (typeof onProgress === 'function') onProgress({ status: data.status, poll });
    if (data.status === 'done') return data;
    if (data.status === 'error') {
      const err = new Error(data.error || 'AI upscaling failed.');
      err.code = 'ai-failed';
      throw err;
    }
    if (poll < maxPolls) await sleepFn(intervalMs);
  }
  const err = new Error('AI upscale is taking too long — please try again in a bit.');
  err.code = 'ai-timeout';
  throw err;
}

export async function fetchUpscaledImage(outputUrl, fetchFn = fetch) {
  const res = await fetchFn(outputUrl);
  if (!res.ok) {
    throw new Error('Could not download the upscaled image — try the direct link instead.');
  }
  return res.blob();
}

// Zip many upscaled results for one download — the original's bulk
// flow (upscaled_images.zip). JSZip is dynamically imported so this
// module stays importable without the dependency (Node tests).
export async function buildUpscaleZip(items) {
  const { default: JSZip } = await import('jszip');
  const zip = new JSZip();
  for (const item of items || []) {
    if (item && item.blob) zip.file(item.name || 'upscaled.png', item.blob);
  }
  return zip.generateAsync({ type: 'blob' });
}

export function downloadBlob(blob, filename) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
  return url;
}
