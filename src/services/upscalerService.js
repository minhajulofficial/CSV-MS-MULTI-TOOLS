// Client for the internal Image Upscaler — original PixelBoost free design.
//
// Two engines, exactly like the original:
//   fast — runs ENTIRELY in the browser: canvas resize (createImageBitmap
//     + drawImage with smoothing 'high' — the original's local engine).
//     No server call, no credits, instant. GIF input is first frame only,
//     like the original.
//   ai-fast / ai-plus / anime — Real-ESRGAN on the user's own FREE
//     HuggingFace Space (minhajulofficial/pixelboost-upscaler) via the
//     /api/upscale async route (start -> the BROWSER streams the Space
//     queue itself, then reports the outcome with action 'finish').
//     Also free — no credits, no API key. The Space returns PNG;
//     jpg/webp output is converted client-side on a canvas, like the
//     original.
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
  { id: 'ai-fast', label: 'AI Fast', hint: 'Real-ESRGAN x4v3 — balanced quality, fastest AI' },
  { id: 'ai-plus', label: 'AI Plus', hint: 'Real-ESRGAN x4plus — best quality, slowest on large images' },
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
// on-device anime model). Local 'ai-plus' runs the x4v3 ONNX model — a
// public x4plus ONNX exists now (thisismert/real-esrgan-onnx, 67 MB,
// verified 2026-11-25) but swapping it in is a user decision, not a
// silent upgrade; the hint says plainly that local AI Plus runs x4v3.
export const UPSCALE_SERVER_MODES = UPSCALE_MODES;
export const UPSCALE_LOCAL_MODES = [
  { id: 'fast', label: 'Fast', hint: 'Instant, in your browser — best for large images' },
  { id: 'ai', label: 'AI', hint: 'Real-ESRGAN x4v3 on your PC — model downloads once (~5 MB)' },
  { id: 'ai-plus', label: 'AI Plus', hint: 'Real-ESRGAN x4plus on your GPU — finest detail (~67 MB once). CPU-only devices use the x4v3 model' },
];

// Re-exported from the local-AI module so the page can cancel an
// on-device run (Stop during a model download, E7) without importing
// localAiUpscale directly: the jsdom test stubs for localAiUpscale
// carry only its old export names, while the upscalerService stub
// re-exports everything from this module (`export *`), so a name
// added here stays importable by the page under test. localAiUpscale
// does not import this module, so there is no import cycle.
export { cancelLocalAiUpscale } from './localAiUpscale.js';

export function modesForEngine(engine) {
  return engine === 'local' ? UPSCALE_LOCAL_MODES : UPSCALE_SERVER_MODES;
}
export const UPSCALE_SCALES = [2, 3, 4, 6, 8];
export const UPSCALE_DEFAULT_SCALE = 2;
export const UPSCALE_FORMATS = ['png', 'jpg', 'webp'];
export const UPSCALE_DEFAULT_FORMAT = 'png';
export const UPSCALE_DEFAULT_QUALITY = 95;
// Client-side guards, mirroring the server limits in api/upscale.js.
export const UPSCALE_MAX_BYTES = 4 * 1024 * 1024;
// Upload cap for SERVER-AI runs. The server rejects a data URI longer
// than 4 MiB of CHARACTERS (api/upscale.js MAX_DATA_URI_CHARS), and a
// data URI is ~4/3 the binary size + a "data:image/jpeg;base64," prefix
// (23 chars worst case). A 4 MiB file would base64-encode to ~5.59 M
// chars and 413 on the server even though the client accepted it.
// 3,145,710 bytes is the largest binary size whose base64
// (4 * ceil(n / 3) = 4,194,280 chars) + 23-char prefix (4,194,303)
// still fits in 4 MiB of characters (4,194,304). Fast and local-AI
// runs never upload, so they keep the 4 MiB client cap.
export const UPSCALE_MAX_UPLOAD_BYTES = 3145710;
// One batch is capped at 50 files so a single add cannot queue an
// unbounded run; total work stays unlimited across batches.
export const UPSCALE_MAX_BATCH = 50;
// The per-pixel Fast finishing pass (UnsharpMask + Contrast +
// Saturation over a full-res ImageData) is skipped above this output
// size. It used to be 12 MP — but the pass is pure JS on the main
// thread (~650M ops + a 192 MB temp at 12 MP), so a multi-MP Fast run
// froze the tab for seconds and Stop could not interrupt it (S1).
// At 4 MP the async chunked pass below still finishes in well under
// a second on a phone; above it the resize alone (canvas, GPU-backed)
// is fast and the unsharpened output is the trade-off. The sync
// applyFastFinishing() stays for small images in tests; the run path
// below uses the async version at every size.
export const UPSCALE_FINISHING_MAX_MP = 4;
export const UPSCALE_MAX_INPUT_MP = 4; // AI modes: input cap (the original's 4 MP)
export const UPSCALE_MAX_OUTPUT_MP = 40; // Fast mode: output cap (the original's 40 MP)
export const UPSCALE_ACCEPTED_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/gif'];

const CODE_MESSAGES = {
  'image-too-large': 'Image is too large — please use an image under 4 MB.',
  'bad-image': 'Unsupported image — please upload a JPG, PNG, WebP or GIF image.',
  'bad-scale': 'Scale must be 2, 3, 4, 6 or 8.',
  'bad-mode': 'Please choose Fast, AI Fast, AI Plus or Anime.',
  'bad-format': 'Format must be PNG, JPG or WebP.',
  'upload-too-large': 'Image is too large for AI upload — please use an image under 3 MB.',
  'fast-is-local': 'Fast mode runs in your browser — no server call is needed.',
  'ai-input-too-large': 'Image is too large for AI mode (over 4 MP). Use Fast mode for large sources.',
  'output-too-large': 'That scale would make an image over 40 MP. Try a smaller scale.',
  'space-unavailable': 'The free AI service is starting up — please try again in a minute.',
  'queue-full': 'The AI queue is full — please try again in a few minutes.',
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

export function validateUpscaleFile(file, { upload = false } = {}) {
  if (!file) return 'Please choose an image first.';
  if (!UPSCALE_ACCEPTED_TYPES.includes(file.type)) {
    return 'Unsupported image — please upload a JPG, PNG, WebP or GIF image.';
  }
  // Server-AI uploads go over the wire as a data URI: the upload cap
  // (UPSCALE_MAX_UPLOAD_BYTES) is what keeps a client-accepted file
  // from 413ing on the server. Fast / local-AI never upload, so they
  // keep the plain 4 MiB cap.
  if (upload && file.size > UPSCALE_MAX_UPLOAD_BYTES) {
    return CODE_MESSAGES['upload-too-large'];
  }
  if (file.size > UPSCALE_MAX_BYTES) {
    return 'Image is too large — please use an image under 4 MB.';
  }
  return null;
}

// Mirror of the server caps in api/upscale.js, so the user gets the
// message before any upload. AI input is capped at 4 MP AND AI output
// at 40 MP (with the highest fitting scale as a suggestion, same as
// the Fast branch); Fast output is capped at 40 MP.
// `engine` is accepted so engine-dependent caps can be expressed by
// callers: 'ai-plus' exists in both engines, so a cap must never be
// decided from the mode alone. Today both engines share the same caps
// (the local-AI 4 MP input cap is deliberately KEPT — a 4 MP input
// already infers into a ~768 MB Float32Array before downscale — see
// the round report); the parameter exists for the next cap that does
// differ by engine.
export function validateUpscaleCaps({ width, height, scale, mode, engine } = {}) {
  const w = Number(width) || 0;
  const h = Number(height) || 0;
  if (!w || !h) return 'Could not read the image size.';
  const s = Number(scale) || UPSCALE_DEFAULT_SCALE;
  const fittingScale = () => [...UPSCALE_SCALES].sort((a, b) => b - a)
    .find((x) => x < s && (w * x * h * x) / 1_000_000 <= UPSCALE_MAX_OUTPUT_MP);
  if (isAiMode(mode)) {
    const mp = (w * h) / 1_000_000;
    if (mp > UPSCALE_MAX_INPUT_MP) {
      return `Image is too large for AI mode (${w}×${h} ≈ ${mp.toFixed(1)} MP; cap 4 MP). Use Fast mode for large sources.`;
    }
    const outMp = (w * s * h * s) / 1_000_000;
    if (outMp > UPSCALE_MAX_OUTPUT_MP) {
      const fitting = fittingScale();
      return fitting
        ? `That scale would make an image over 40 MP (${outMp.toFixed(1)} MP). Try ${fitting}× instead.`
        : `That scale would make an image over 40 MP (${outMp.toFixed(1)} MP). Try a smaller image.`;
    }
    return null;
  }
  const outMp = (w * s * h * s) / 1_000_000;
  if (outMp > UPSCALE_MAX_OUTPUT_MP) {
    const fitting = fittingScale();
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

// ── Fast finishing pass (port of the original Pillow server Fast) ────
// _upscale_fast in /tmp/pb-main.py (verified 2026-11-25):
//   two-step LANCZOS resize for scale >= 4 (2x intermediate, then final)
//   low-chroma  = channel-mean spread < 7.0
//   UnsharpMask(radius 1.15 low-chroma / 1.3, percent 95 low-chroma /
//               105 at 2x / 125 at 4x+, threshold 3 low-chroma / 2)
//   Contrast    1.03 low-chroma / 1.05, Saturation 1.00 low-chroma / 1.02
// Pillow's UnsharpMask blurs with a Gaussian (radius ~= sigma) and
// sharpens where |orig - blur| >= threshold:
//   out = orig + (orig - blur) * percent / 100.
// Pillow's Contrast enhances around the image's mean luminance;
// Pillow's Color (saturation) enhances around each pixel's luma
// (ITU-R 601: 0.299 R + 0.587 G + 0.114 B).
// Everything here is pure over { data, width, height } — no canvas,
// no DOM — so it unit-tests in Node. runLocalUpscale is the thin
// canvas shell (drawImage wiring + the white JPG fill) around it.

export function detectLowChroma(data) {
  const n = Math.floor(data.length / 4);
  if (!n) return true;
  let r = 0;
  let g = 0;
  let b = 0;
  for (let i = 0; i < n; i++) {
    r += data[i * 4];
    g += data[i * 4 + 1];
    b += data[i * 4 + 2];
  }
  const means = [r / n, g / n, b / n];
  return Math.max(...means) - Math.min(...means) < 7.0;
}

export function finishingParamsFor(scale, lowChroma) {
  return {
    lowChroma,
    radius: lowChroma ? 1.15 : 1.3,
    percent: lowChroma ? 95 : (scale === 2 ? 105 : 125),
    threshold: lowChroma ? 3 : 2,
    contrast: lowChroma ? 1.03 : 1.05,
    saturation: lowChroma ? 1.0 : 1.02,
  };
}

function gaussianKernel(sigma) {
  const radius = Math.max(1, Math.ceil(3 * sigma));
  const kernel = [];
  let sum = 0;
  for (let i = -radius; i <= radius; i++) {
    const w = Math.exp(-(i * i) / (2 * sigma * sigma));
    kernel.push(w);
    sum += w;
  }
  return { kernel, radius, sum };
}

// Separable Gaussian blur over the RGB channels; alpha is copied.
export function gaussianBlur(data, width, height, sigma) {
  const { kernel, radius, sum } = gaussianKernel(sigma);
  const tmp = new Float32Array(data.length);
  const out = new Uint8ClampedArray(data.length);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      for (let c = 0; c < 3; c++) {
        let acc = 0;
        for (let k = -radius; k <= radius; k++) {
          const sx = Math.max(0, Math.min(width - 1, x + k));
          acc += data[(y * width + sx) * 4 + c] * kernel[k + radius];
        }
        tmp[(y * width + x) * 4 + c] = acc / sum;
      }
      tmp[(y * width + x) * 4 + 3] = data[(y * width + x) * 4 + 3];
    }
  }
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      for (let c = 0; c < 3; c++) {
        let acc = 0;
        for (let k = -radius; k <= radius; k++) {
          const sy = Math.max(0, Math.min(height - 1, y + k));
          acc += tmp[(sy * width + x) * 4 + c] * kernel[k + radius];
        }
        out[(y * width + x) * 4 + c] = Math.round(acc / sum);
      }
      out[(y * width + x) * 4 + 3] = data[(y * width + x) * 4 + 3];
    }
  }
  return out;
}

export function applyUnsharpMask(data, width, height, { radius, percent, threshold }) {
  const blur = gaussianBlur(data, width, height, radius);
  const out = new Uint8ClampedArray(data.length);
  const boost = percent / 100;
  for (let i = 0; i < data.length; i += 4) {
    for (let c = 0; c < 3; c++) {
      const orig = data[i + c];
      const diff = orig - blur[i + c];
      out[i + c] = Math.abs(diff) >= threshold
        ? Math.max(0, Math.min(255, Math.round(orig + diff * boost)))
        : orig;
    }
    out[i + 3] = data[i + 3];
  }
  return out;
}

export function applyContrastSaturation(data, contrast, saturation) {
  const n = Math.floor(data.length / 4);
  if (!n) return new Uint8ClampedArray(data);
  let mean = 0;
  for (let i = 0; i < n; i++) {
    mean += 0.299 * data[i * 4] + 0.587 * data[i * 4 + 1] + 0.114 * data[i * 4 + 2];
  }
  mean /= n;
  const out = new Uint8ClampedArray(data.length);
  for (let i = 0; i < n; i++) {
    const o = i * 4;
    const gray = 0.299 * data[o] + 0.587 * data[o + 1] + 0.114 * data[o + 2];
    for (let c = 0; c < 3; c++) {
      const contrasted = mean + (data[o + c] - mean) * contrast;
      out[o + c] = Math.max(0, Math.min(255, Math.round(gray + (contrasted - gray) * saturation)));
    }
    out[o + 3] = data[o + 3];
  }
  return out;
}

// Full finishing pass. Returns a NEW { data, width, height } (the input
// is never mutated) so callers can putImageData the result.
export function applyFastFinishing(image, scale) {
  const { data, width, height } = image;
  const params = finishingParamsFor(scale, detectLowChroma(data));
  const sharpened = applyUnsharpMask(data, width, height, params);
  const finished = applyContrastSaturation(sharpened, params.contrast, params.saturation);
  return { data: finished, width, height, params };
}

// ── Async, chunked, cancellable finishing (S1 fallback) ───────────────
// The sync pass above cannot be interrupted: one call blocks the main
// thread for the whole image, so Stop is dead during it and the tab
// freezes for seconds on multi-MP outputs. Moving it into a worker
// was the preferred fix, but it needs a new worker entry file (the
// fix brief's editable list does not include one) and a worker chunk
// that cannot be proven without a live build — so the sanctioned
// fallback instead: the same math, run in row-chunks with a macrotask
// yield between chunks (the tab stays responsive) and a cancellation
// check before every chunk (Stop works mid-pass). `hooks` is
// { shouldCancel?: () => boolean, onProgress?: (fraction) => void }.
// A cancelled run rejects with an Error whose code is 'cancelled',
// the same shape the page's Stop path already handles. The sync
// functions above are untouched — existing tests keep using them.
export const yieldToUi = () => new Promise((resolve) => setTimeout(resolve, 0));

// Rows per chunk: 64 rows of a 4 MP image is ~1M pixels per yield —
// small enough to keep the tab responsive, large enough that the
// yields do not dominate the runtime.
export const FINISHING_CHUNK_ROWS = 64;

function throwIfCancelled(hooks) {
  if (hooks && typeof hooks.shouldCancel === 'function' && hooks.shouldCancel()) {
    const err = new Error('Cancelled.');
    err.code = 'cancelled';
    throw err;
  }
}

export async function gaussianBlurAsync(data, width, height, sigma, hooks) {
  const { kernel, radius, sum } = gaussianKernel(sigma);
  const tmp = new Float32Array(data.length);
  const out = new Uint8ClampedArray(data.length);
  // Horizontal pass, chunked by rows.
  for (let y0 = 0; y0 < height; y0 += FINISHING_CHUNK_ROWS) {
    throwIfCancelled(hooks);
    const y1 = Math.min(height, y0 + FINISHING_CHUNK_ROWS);
    for (let y = y0; y < y1; y++) {
      for (let x = 0; x < width; x++) {
        for (let c = 0; c < 3; c++) {
          let acc = 0;
          for (let k = -radius; k <= radius; k++) {
            const sx = Math.max(0, Math.min(width - 1, x + k));
            acc += data[(y * width + sx) * 4 + c] * kernel[k + radius];
          }
          tmp[(y * width + x) * 4 + c] = acc / sum;
        }
        tmp[(y * width + x) * 4 + 3] = data[(y * width + x) * 4 + 3];
      }
    }
    if (hooks && typeof hooks.onProgress === 'function') hooks.onProgress((y1 / height) * 0.5);
    await yieldToUi();
  }
  // Vertical pass, chunked by rows.
  for (let y0 = 0; y0 < height; y0 += FINISHING_CHUNK_ROWS) {
    throwIfCancelled(hooks);
    const y1 = Math.min(height, y0 + FINISHING_CHUNK_ROWS);
    for (let y = y0; y < y1; y++) {
      for (let x = 0; x < width; x++) {
        for (let c = 0; c < 3; c++) {
          let acc = 0;
          for (let k = -radius; k <= radius; k++) {
            const sy = Math.max(0, Math.min(height - 1, y + k));
            acc += tmp[(sy * width + x) * 4 + c] * kernel[k + radius];
          }
          out[(y * width + x) * 4 + c] = Math.round(acc / sum);
        }
        out[(y * width + x) * 4 + 3] = data[(y * width + x) * 4 + 3];
      }
    }
    if (hooks && typeof hooks.onProgress === 'function') hooks.onProgress(0.5 + (y1 / height) * 0.5);
    await yieldToUi();
  }
  return out;
}

export async function applyUnsharpMaskAsync(data, width, height, { radius, percent, threshold }, hooks) {
  const blur = await gaussianBlurAsync(data, width, height, radius, hooks);
  const out = new Uint8ClampedArray(data.length);
  const boost = percent / 100;
  for (let y0 = 0; y0 < height; y0 += FINISHING_CHUNK_ROWS) {
    throwIfCancelled(hooks);
    const y1 = Math.min(height, y0 + FINISHING_CHUNK_ROWS);
    for (let y = y0; y < y1; y++) {
      const row = y * width * 4;
      for (let x = 0; x < width; x++) {
        const i = row + x * 4;
        for (let c = 0; c < 3; c++) {
          const orig = data[i + c];
          const diff = orig - blur[i + c];
          out[i + c] = Math.abs(diff) >= threshold
            ? Math.max(0, Math.min(255, Math.round(orig + diff * boost)))
            : orig;
        }
        out[i + 3] = data[i + 3];
      }
    }
    await yieldToUi();
  }
  return out;
}

export async function applyContrastSaturationAsync(data, contrast, saturation, hooks) {
  const n = Math.floor(data.length / 4);
  if (!n) return new Uint8ClampedArray(data);
  let mean = 0;
  for (let i = 0; i < n; i++) {
    mean += 0.299 * data[i * 4] + 0.587 * data[i * 4 + 1] + 0.114 * data[i * 4 + 2];
  }
  mean /= n;
  const out = new Uint8ClampedArray(data.length);
  // Chunk by flat pixel count (FINISHING_CHUNK_ROWS * 256 pixels per
  // chunk) — this stage does not need the row width.
  const CHUNK_PIXELS = FINISHING_CHUNK_ROWS * 256;
  for (let p0 = 0; p0 < n; p0 += CHUNK_PIXELS) {
    throwIfCancelled(hooks);
    const p1 = Math.min(n, p0 + CHUNK_PIXELS);
    for (let i = p0; i < p1; i++) {
      const o = i * 4;
      const gray = 0.299 * data[o] + 0.587 * data[o + 1] + 0.114 * data[o + 2];
      for (let c = 0; c < 3; c++) {
        const contrasted = mean + (data[o + c] - mean) * contrast;
        out[o + c] = Math.max(0, Math.min(255, Math.round(gray + (contrasted - gray) * saturation)));
      }
      out[o + 3] = data[o + 3];
    }
    await yieldToUi();
  }
  return out;
}

// Async twin of applyFastFinishing: same params, same result shape,
// chunked + cancellable. The run path (runLocalUpscale) uses this at
// every size; the sync version stays for tests and small callers.
export async function applyFastFinishingAsync(image, scale, hooks) {
  const { data, width, height } = image;
  const params = finishingParamsFor(scale, detectLowChroma(data));
  throwIfCancelled(hooks);
  const sharpened = await applyUnsharpMaskAsync(data, width, height, params, hooks);
  const finished = await applyContrastSaturationAsync(sharpened, params.contrast, params.saturation, hooks);
  return { data: finished, width, height, params };
}

// Fast mode — the original's local engine: canvas resize with
// high-quality smoothing + the Pillow finishing pass above (ported to
// ImageData). Two-step resize for scale >= 4 (2x intermediate, then
// final — the original's LANCZOS two-step). JPEG has no alpha, so a
// transparent source is composited over WHITE before drawing (the
// original's _encode does the same); a bare canvas starts
// transparent-black, which used to turn transparent PNGs' JPG output
// black. PNG/WebP keep their alpha (no fill).
// The finishing pass is skipped above UPSCALE_FINISHING_MAX_MP of
// output (memory + main-thread bound on phones); the resize itself still runs.
// GIF input decodes to its first frame (createImageBitmap behaviour).
// NOTE: the resize is one synchronous draw and cannot be interrupted
// mid-draw, but the finishing pass below is the async chunked version
// (applyFastFinishingAsync): Stop takes effect between chunks via the
// `shouldCancel` hook the page passes (cancelledRef), and the tab
// stays responsive while it runs. A Fast run's draw itself finishes
// in milliseconds; the pass used to be the multi-second freeze.
export async function runLocalUpscale({ file, scale = UPSCALE_DEFAULT_SCALE, format = UPSCALE_DEFAULT_FORMAT, quality = UPSCALE_DEFAULT_QUALITY, shouldCancel, onProgress } = {}) {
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
  const mime = mimeForFormat(format);
  const needsWhite = mime === 'image/jpeg';
  const makeSizedCanvas = (w, h) => {
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    return c;
  };
  const drawHigh = (canvas, source, ...args) => {
    const ctx = canvas.getContext('2d');
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(source, ...args);
    return ctx;
  };
  let canvas;
  if (scale >= 4) {
    // Two-step resize: 2x intermediate, then final (the original's
    // Pillow path does exactly this for scale >= 4).
    const midW = Math.round(bitmap.width * 2);
    const midH = Math.round(bitmap.height * 2);
    const mid = makeSizedCanvas(midW, midH);
    if (needsWhite) {
      const mctx = mid.getContext('2d');
      mctx.fillStyle = '#ffffff';
      mctx.fillRect(0, 0, midW, midH);
    }
    drawHigh(mid, bitmap, 0, 0, midW, midH);
    canvas = makeSizedCanvas(outW, outH);
    if (needsWhite) {
      const ctx = canvas.getContext('2d');
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, outW, outH);
    }
    drawHigh(canvas, mid, 0, 0, midW, midH, 0, 0, outW, outH);
  } else {
    canvas = makeSizedCanvas(outW, outH);
    if (needsWhite) {
      const ctx = canvas.getContext('2d');
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, outW, outH);
    }
    drawHigh(canvas, bitmap, 0, 0, outW, outH);
  }
  if (typeof bitmap.close === 'function') bitmap.close();
  // Finishing pass on the resized pixels (bounded by output MP).
  // Async + chunked (S1 fallback): the tab stays responsive and Stop
  // cancels between chunks — the old sync call froze the tab here.
  if (outMp <= UPSCALE_FINISHING_MAX_MP) {
    const ctx = canvas.getContext('2d');
    const img = ctx.getImageData(0, 0, outW, outH);
    const finished = await applyFastFinishingAsync(img, scale, {
      shouldCancel,
      onProgress: typeof onProgress === 'function'
        ? (fraction) => onProgress(Math.round(fraction * 100), 'Sharpening…')
        : undefined,
    });
    ctx.putImageData(new ImageData(finished.data, outW, outH), 0, 0);
  }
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
// One AI job takes minutes on the free Space, not seconds: measured
// 2026-11-27, one x4v3 job on a 3.7 MP image is ~80 s of inference
// with an empty queue, and x4plus/anime take several times longer
// (AI_STREAM_TIMEOUTS_MS below carries the per-mode budgets) — plus
// queue waits behind other users' jobs (the free Space runs one job
// at a time) and cold starts. A Vercel function dies at 60 s, so
// start answers 202 immediately and each poll does one bounded
// (~40 s) read of the Space queue, advancing the Firestore job. The
// client polls sequentially until done/error.

// Cold-start back-off for the Space (S3/E2): the free Space wakes in
// 30–60 s, but the start used to retry exactly ONCE after 3 s — the
// first Server AI run of the day failed twice in a row. Retries now
// span ~60 s: the first delay is `retryDelayMs` (default 3 s, kept so
// existing callers/tests that pass 0 still work), then 10 s, 20 s and
// 25 s — 5 attempts in total. Only 503 space-unavailable (and a
// network throw, which is how a waking Space can also present) is
// retried; 400s, 429 queue-full and 502s fail at once.
export const AI_START_BACKOFF_MS = [3000, 10000, 20000, 25000];

export async function startAiUpscale({ imageDataUri, scale = UPSCALE_DEFAULT_SCALE, mode = 'ai-plus', face = false, format = UPSCALE_DEFAULT_FORMAT, quality = UPSCALE_DEFAULT_QUALITY, filename = '', idToken = '', fetchFn = fetch, onStartProgress, retryDelayMs = 3000, maxStartAttempts = 5, sleepFn = sleep } = {}) {
  const delays = [retryDelayMs, ...AI_START_BACKOFF_MS.slice(1)];
  let lastErr;
  for (let attempt = 1; attempt <= maxStartAttempts; attempt++) {
    let res;
    try {
      res = await fetchFn('/api/upscale', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(idToken ? { Authorization: `Bearer ${idToken}` } : {}),
        },
        body: JSON.stringify({ action: 'start', imageDataUri, scale, mode, face, format, quality, filename }),
      });
    } catch (err) {
      lastErr = err;
      if (attempt < maxStartAttempts) {
        if (typeof onStartProgress === 'function') onStartProgress('The AI service is waking up — retrying…');
        await sleepFn(delays[attempt - 1] ?? 25000);
        continue;
      }
      throw new Error('Could not reach the AI service — please check your connection and try again.');
    }
    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data.ok) {
      const err = mapServerError(data, res, 'Could not start the AI upscale.');
      if (attempt < maxStartAttempts && err.code === 'space-unavailable') {
        lastErr = err;
        if (typeof onStartProgress === 'function') onStartProgress('Space is waking up — retrying…');
        await sleepFn(delays[attempt - 1] ?? 25000);
        continue;
      }
      throw err;
    }
    return data; // { ok, jobId, status: 'running', scale, mode }
  }
  throw lastErr || new Error('Could not start the AI upscale.');
}

// Warm the Space (GET /api/upscale?action=warm) so a Server AI run
// that follows does not pay the 30–60 s cold start. Called ONLY when
// the user SELECTS the Server engine — never on page load (standing
// decision). Fire-and-forget from the page; never throws, never
// blocks a run: a failed warm just means the start retry above does
// the waking instead.
export async function warmSpace({ fetchFn = fetch, timeoutMs = 10000 } = {}) {
  const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
  const timer = controller ? setTimeout(() => controller.abort(), timeoutMs) : null;
  try {
    const res = await fetchFn('/api/upscale?action=warm', controller ? { signal: controller.signal } : undefined);
    const data = await res.json().catch(() => ({}));
    return { awake: data.awake === true };
  } catch {
    return { awake: false };
  } finally {
    if (timer) clearTimeout(timer);
  }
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
// original frontend (poll every 2 s). Each poll itself is one bounded
// ~40 s SSE read of the Space queue, so one poll costs up to ~42 s of
// wall time: the default budget of 40 polls is ≈ 27.5 min, matching the
// job's TTL (JOB_TTL_MS) — NOT "180 polls ≈ 6 min" as the old comment
// claimed (180 × 40 s would have been ~2 h; the real end was always
// the 25-min TTL 410). onProgress is called with
// { status, poll, queueRank, queueSize } after every successful poll.
//
// A failed long-poll must not discard minutes of Space work: transient
// failures (network errors, 5xx) are retried up to 3 times in a row
// before giving up. Terminal failures are never retried: 410
// job-expired, 404 job-not-found, and any other 4xx.
export async function waitAiUpscale({ jobId, idToken = '', onProgress, maxPolls = 40, intervalMs = 2000, fetchFn = fetch, sleepFn = sleep } = {}) {
  let poll = 0;
  let consecutiveFailures = 0;
  while (poll < maxPolls) {
    let data;
    try {
      data = await pollAiJob({ jobId, idToken, fetchFn });
    } catch (err) {
      const status = Number(err && err.status) || 0;
      const terminal = status === 410 || status === 404 || (status >= 400 && status < 500);
      if (terminal) throw err;
      consecutiveFailures += 1;
      if (consecutiveFailures > 3) {
        const giveUp = new Error('Could not check the AI job — please try again.');
        giveUp.code = 'poll-failed';
        giveUp.cause = err;
        throw giveUp;
      }
      await sleepFn(intervalMs);
      continue;
    }
    consecutiveFailures = 0;
    poll += 1;
    if (typeof onProgress === 'function') {
      onProgress({
        status: data.status,
        poll,
        queueRank: data.queueRank ?? null,
        queueSize: data.queueSize ?? null,
        // Poll honesty (E1): the server flags a read against a Space
        // that is down/waking instead of silently reporting 'running'.
        spaceDown: data.spaceDown === true,
        spaceError: data.spaceError || null,
      });
    }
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

// ── Server AI, direct Space stream (streamAiUpscale) ─────────────────
// WHY THE BROWSER STREAMS THE QUEUE ITSELF — root cause of the
// 2026-11-26 live failure ("404: Session not found." on every x4plus
// attempt, while x4v3 worked):
//
// Gradio 5.25.0 keeps one event queue per session_hash
// (pending_messages_per_session) and serves it over ONE SSE stream
// (GET /gradio_api/queue/data). The moment that stream closes, the
// server cancels its task and runs (routes.py queue_data_helper):
//   del pending_messages_per_session[session_hash]
//   await clean_events(session_hash)   # marks the running event dead
// A later GET /queue/data for the same session then raises
//   HTTPException 404 "Session not found."
// which the stream yields as
//   {"msg":"unexpected_error","message":"404: Session not found.",
//    "success":false}
// There is NO re-attach in Gradio 5.25.0: gradio_client holds one
// unbroken SSE connection for the whole job, and so must we.
//
// The old path polled /api/upscale, and each poll opened the Space
// stream for one bounded 40 s window (Vercel maxDuration is 60 s, so
// the window cannot grow past ~55 s). x4v3 finishes in ~7 s, inside
// one window — it worked. x4plus takes ~62 s: poll 1's window always
// expired mid-job, closing the stream and deleting the session, and
// poll 2 always 404'd. An overlapping second stream does not save it
// either (proven live: a stream attached throughout still got the
// 404 123 ms after the first stream closed — the close deletes the
// shared session entry and marks the event dead, so the completion
// message is never even queued).
//
// So the long-lived connection has to live where no 60 s cap exists:
// the browser. startAiUpscale returns the queue coordinates
// (sessionHash, eventId, space) and this function opens ONE fetch to
// the Space and reads it until process_completed — no window, no
// reconnect — bounded only by an overall timeout (default 10 min,
// inside the job's 27.5-min TTL) and the caller's AbortSignal (Stop).
// The Space allows it: it answers Access-Control-Allow-Origin for
// csvtree.pro.bd on /config and on the /queue/data preflight (verified
// live 2026-11-26). On a terminal outcome the caller reports it to
// /api/upscale (action 'finish', finishAiUpscale below) so the
// Firestore job becomes done/error. waitAiUpscale (server polling)
// stays ONLY for resume, where the job is already done or already
// dead — it must never follow a live job.
//
// The SSE parsing and failure-detail rules below mirror the server's
// api/_lib/hfSpaceClient.js (parseSseEvents / extractQueueFailureDetail
// / handleQueueEvent) so a Space failure reads the same from either side.
export const AI_STREAM_TIMEOUTS_MS = {
  // Per-mode stream timeouts. Measured live 2026-11-27 on a 3.7 MP image
  // (stock_image_7, 2560x1440, empty Space queue): one x4v3 job takes
  // ~80 s of inference, one x4plus job takes ~24.4 min (probe-x4plus-
  // run1.log: process duration 1464 s, 97 heartbeats, stream alive
  // throughout), anime ~8.0 min (probe-anime-run1.log: 477.5 s total,
  // 10-min timeout fired while Plus/Anime jobs were still legitimately
  // running — 0/10 on both live checks — and aborting the stream
  // deletes the Gradio session, so the job was lost, not merely
  // delayed. ai-plus (35 min) deliberately exceeds the 27.5-min job
  // TTL: the job itself takes ~24.4 min, so no in-TTL budget could
  // cover it plus queue waits. That is safe because the finish report
  // is best-effort — past the TTL it answers 410, the page catches
  // it, and the already-streamed result is still delivered (the item
  // is marked done from the streamed result, not from the job doc).
  // Queue waits behind other users' jobs (the free Space runs one job
  // at a time) are the remaining variance, which is why each mode gets
  // headroom above its measured inference time.
  'ai-fast': 15 * 60 * 1000,
  anime: 20 * 60 * 1000,
  'ai-plus': 35 * 60 * 1000,
};
export function aiStreamTimeoutMsForMode(mode) {
  return AI_STREAM_TIMEOUTS_MS[mode] || AI_STREAM_DEFAULT_TIMEOUT_MS;
}
export const AI_STREAM_DEFAULT_TIMEOUT_MS = 10 * 60 * 1000;
export const AI_STREAM_SPACE = 'minhajulofficial/pixelboost-upscaler';

// The Space origin for a slug ('owner/name') or a full origin — the
// same mapping the server's hfSpaceClient.spaceOrigin uses.
export function spaceStreamOrigin(space) {
  const raw = String(space || AI_STREAM_SPACE).trim() || AI_STREAM_SPACE;
  if (/^https?:\/\//i.test(raw)) return raw.replace(/\/+$/, '');
  const slug = raw.replace(/^\/+|\/+$/g, '');
  const parts = slug.split('/');
  if (parts.length === 2 && parts[0] && parts[1]) {
    return `https://${parts[0]}-${parts[1]}.hf.space`;
  }
  return `https://${slug}.hf.space`;
}

export function spaceQueueUrl({ sessionHash, eventId, space } = {}) {
  const origin = spaceStreamOrigin(space);
  return `${origin}/gradio_api/queue/data?session_hash=${encodeURIComponent(sessionHash || '')}` +
    `&event_id=${encodeURIComponent(eventId || '')}`;
}

// Pure SSE parser: feed it the accumulated stream text, it returns the
// parsed `data:` messages and the leftover partial tail (kept for the
// next chunk).
export function parseSpaceSseEvents(text) {
  const events = [];
  let tail = text;
  let idx = tail.indexOf('\n\n');
  while (idx !== -1) {
    const block = tail.slice(0, idx);
    tail = tail.slice(idx + 2);
    for (const line of block.split('\n')) {
      const trimmed = line.trim();
      if (!trimmed.startsWith('data:')) continue;
      const payload = trimmed.slice(5).trim();
      if (!payload) continue;
      try {
        events.push(JSON.parse(payload));
      } catch {
        // A truncated JSON line at a chunk boundary is recovered by
        // the tail handling only when it spans blocks; ignore a
        // single unparseable line rather than failing the whole read.
      }
    }
    idx = tail.indexOf('\n\n');
  }
  return { events, tail };
}

function spaceFailureDetailString(value) {
  if (typeof value === 'string') {
    const s = value.trim();
    return s ? s : null;
  }
  if (value && typeof value === 'object') {
    return spaceFailureDetailString(value.message || value.error || value.detail || null);
  }
  return null;
}

// Pull the real failure reason out of a Gradio queue event, wherever
// this Gradio version puts it (ev.error / ev.output.error, ev.message
// / ev.output.message, ev.detail / ev.output.detail, then title —
// with the bare word "Error" treated as no reason, exactly like the
// server's extractQueueFailureDetail).
export function spaceQueueFailureDetail(ev) {
  if (!ev || typeof ev !== 'object') return null;
  const candidates = [
    ev.error,
    ev.output && ev.output.error,
    ev.message,
    ev.output && ev.output.message,
    ev.detail,
    ev.output && ev.output.detail,
  ];
  for (const c of candidates) {
    const s = spaceFailureDetailString(c);
    if (s) return s;
  }
  for (const t of [ev.title, ev.output && ev.output.title]) {
    const s = spaceFailureDetailString(t);
    if (s && s !== 'Error') return s;
  }
  return null;
}

function resolveSpaceResultUrl(fileData, origin) {
  if (typeof fileData === 'string' && fileData) {
    if (/^https?:\/\//i.test(fileData)) return fileData;
    return `${origin}/gradio_api/file=${fileData}`;
  }
  if (!fileData || typeof fileData !== 'object') return null;
  if (typeof fileData.url === 'string' && fileData.url) {
    if (/^https?:\/\//i.test(fileData.url)) return fileData.url;
    return `${origin}${fileData.url.startsWith('/') ? '' : '/'}${fileData.url}`;
  }
  if (typeof fileData.path === 'string' && fileData.path) {
    return `${origin}/gradio_api/file=${fileData.path}`;
  }
  return null;
}

// One queue event -> a terminal outcome, or null to keep streaming.
// Returns { outcome: 'completed', outputUrl, fileName } or
// { outcome: 'failed', error } (error is an Error with code
// 'ai-failed'). A process_completed with success:false and no reason
// anywhere says so honestly instead of inventing one.
export function handleSpaceQueueEvent(ev, origin) {
  if (!ev || typeof ev !== 'object') return null;
  if (ev.msg === 'process_completed') {
    if (ev.success === false) {
      const detail = spaceQueueFailureDetail(ev);
      const err = new Error(detail
        ? `AI upscaling failed on the service: ${detail}`
        : 'AI upscaling failed on the service: The service reported failure but gave no reason. Please try again.');
      err.code = 'ai-failed';
      return { outcome: 'failed', error: err };
    }
    const output = ev.output && typeof ev.output === 'object' ? ev.output : null;
    const data = output && Array.isArray(output.data) ? output.data[0] : null;
    if (data === null || data === undefined) {
      const why = !output ? 'no output object'
        : output.data === undefined ? 'output.data is missing'
        : !Array.isArray(output.data) ? 'output.data is not an array'
        : 'output.data is empty';
      const err = new Error(`AI upscaling finished but returned no image (${why}).`);
      err.code = 'ai-failed';
      return { outcome: 'failed', error: err };
    }
    const outputUrl = resolveSpaceResultUrl(data, origin);
    if (!outputUrl) {
      const err = new Error('AI upscaling finished but returned no image.');
      err.code = 'ai-failed';
      return { outcome: 'failed', error: err };
    }
    const fileName = typeof data === 'string'
      ? (data.split('/').pop() || 'upscaled.png')
      : (data && data.orig_name) || 'upscaled.png';
    return { outcome: 'completed', outputUrl, fileName };
  }
  if (ev.msg === 'process_failed') {
    const detail = spaceQueueFailureDetail(ev);
    const err = new Error(detail || 'AI upscaling failed on the HuggingFace Space.');
    err.code = 'ai-failed';
    return { outcome: 'failed', error: err };
  }
  if (ev.msg === 'unexpected_error') {
    // Gradio's UnexpectedErrorMessage { message, session_not_found,
    // success: false } — this is the shape a dead session arrives in
    // ("404: Session not found."). It is terminal: fail with its
    // message verbatim.
    const detail = spaceQueueFailureDetail(ev);
    const err = new Error(detail || 'The AI service returned an unexpected error. Please try again.');
    err.code = 'ai-failed';
    return { outcome: 'failed', error: err };
  }
  return null;
}

// "M:SS" for an elapsed-ms value; anything non-numeric, negative or
// NaN reads 0:00 — the display must never show a negative or NaN time.
export function formatAiElapsedMs(elapsedMs) {
  const totalSeconds = typeof elapsedMs === 'number' && Number.isFinite(elapsedMs) && elapsedMs > 0
    ? Math.floor(elapsedMs / 1000)
    : 0;
  return `${Math.floor(totalSeconds / 60)}:${String(totalSeconds % 60).padStart(2, '0')}`;
}

// The running-job line the page shows: "AI working… (queue #0 of 1) ·
// 1:15 elapsed". The queue part appears only when a rank is known —
// the service sends rank on estimation only; process_starts and
// heartbeats carry none, so the page keeps the last known rank.
export function formatAiWorkingProgress({ rank, queueSize, elapsedMs } = {}) {
  const elapsed = typeof elapsedMs === 'number' && elapsedMs >= 0
    ? ` · ${formatAiElapsedMs(elapsedMs)} elapsed`
    : '';
  return rank !== null && rank !== undefined
    ? `AI working… (queue #${rank}${queueSize ? ` of ${queueSize}` : ''})${elapsed}`
    : `AI working…${elapsed}`;
}

// Elapsed ticker for the page. The Space sends only estimation +
// process_starts in the first ~2 s and then nothing but heartbeat
// data events for the whole inference (a 25-min x4plus job: 97
// heartbeats, no other events — probe-x4plus-run1.log), so a display
// fed only by onProgress freezes at "0:00 elapsed" (live check
// 2026-11-27). The page ticks its own 1 s clock from the stream
// start instead and re-renders the running item's progress from it.
// Returns a stop function; stop() is safe to call twice. The ticker
// keeps ticking through SSE silence by design — that is the fix.
export function startAiElapsedTicker({ onTick, intervalMs = 1000 } = {}) {
  const startedAt = Date.now();
  const timer = setInterval(() => {
    onTick(Date.now() - startedAt);
  }, intervalMs);
  let stopped = false;
  return () => {
    if (stopped) return;
    stopped = true;
    clearInterval(timer);
  };
}

// Hold ONE SSE stream to the Space until the job completes. The fetch
// is never re-opened: a reconnect after a close 404s (see the section
// comment above), so the only window is the overall timeout. onProgress
// is called with { status, rank, queueSize, elapsedMs } on estimation /
// process_starts / heartbeat — elapsedMs is the honest wall time since
// the stream opened, so the page can show "AI working… 3:12 elapsed"
// instead of leaving the user staring at a spinner with no sense of
// progress. (The heartbeat call matters: estimation + process_starts
// both arrive in the first ~2 s, and without it onProgress would not
// fire again until the job completes minutes later — the 2026-11-27
// "0:00 elapsed" freeze. The page ALSO runs its own 1 s ticker, so
// the display moves every second even between the ~15 s heartbeats.)
// A throw from onProgress (the page throws 'cancelled' from it when
// Stop was hit) aborts the stream and propagates. An aborted signal
// rejects with code 'cancelled'; the overall timeout rejects with code
// 'ai-timeout'. The timeout is per-mode (aiStreamTimeoutMsForMode):
// one 10-min budget for every model was the 2026-11-26 failure —
// x4plus/anime jobs on 3.7 MP images legitimately run past 10 min.
// Returns { outputUrl, fileName }.
export async function streamAiUpscale({
  sessionHash, eventId, space, onProgress, mode,
  signal, timeoutMs = aiStreamTimeoutMsForMode(mode), fetchFn = fetch,
} = {}) {
  if (!sessionHash || !eventId) {
    const err = new Error('Could not start the AI stream — the job has no queue coordinates.');
    err.code = 'ai-failed';
    throw err;
  }
  const origin = spaceStreamOrigin(space);
  const url = spaceQueueUrl({ sessionHash, eventId, space });
  const startedAt = Date.now();
  const elapsedMs = () => Date.now() - startedAt;
  const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
  let timer = null;
  let onAbort = null;
  let timedOut = false;
  try {
    if (controller) {
      timer = setTimeout(() => { timedOut = true; controller.abort(); }, timeoutMs);
      if (signal) {
        if (signal.aborted) controller.abort();
        else {
          onAbort = () => controller.abort();
          signal.addEventListener('abort', onAbort, { once: true });
        }
      }
    }
    let res;
    try {
      res = await fetchFn(url, controller
        ? { headers: { Accept: 'text/event-stream' }, signal: controller.signal }
        : { headers: { Accept: 'text/event-stream' } });
    } catch (err) {
      if (err && err.name === 'AbortError') {
        if (signal && signal.aborted) {
          const cancelled = new Error('Cancelled.');
          cancelled.code = 'cancelled';
          throw cancelled;
        }
        if (timedOut) {
          const timeoutErr = new Error('AI upscale is taking too long — please try again in a bit.');
          timeoutErr.code = 'ai-timeout';
          throw timeoutErr;
        }
        const cancelled = new Error('Cancelled.');
        cancelled.code = 'cancelled';
        throw cancelled;
      }
      // A raw fetch rejection is the "network error" the 2026-11-26
      // device check saw on Plus image 7: the long SSE connection
      // dropped (proxy / Space restart / network blip). The job is
      // lost with it — no re-attach exists — so say so honestly with
      // code 'ai-failed' instead of leaking the bare "network error"
      // (which also left a dead entry in the resume strip: only
      // 'ai-failed' removes it).
      const lost = new Error('The connection to the AI service dropped — the job was lost. Please try again.');
      lost.code = 'ai-failed';
      throw lost;
    }
    if (!res.ok) {
      if (res.status === 503) {
        const err = new Error('The AI service is waking up — please try again in a moment.');
        err.code = 'ai-failed';
        throw err;
      }
      const err = new Error(`Could not read the AI job (HTTP ${res.status}).`);
      err.code = 'ai-failed';
      throw err;
    }
    const reader = res.body && typeof res.body.getReader === 'function'
      ? res.body.getReader()
      : null;
    // No streaming body (mocked non-stream response): read it whole.
    if (!reader) {
      const text = await res.text();
      const { events } = parseSpaceSseEvents(text);
      for (const ev of events) {
        if (typeof onProgress === 'function' && ev && ev.msg === 'estimation') {
          onProgress({ status: 'running', rank: ev.rank ?? null, queueSize: ev.queue_size ?? null, elapsedMs: elapsedMs() });
        }
        if (typeof onProgress === 'function' && ev && ev.msg === 'process_starts') {
          onProgress({ status: 'running', rank: null, queueSize: null, elapsedMs: elapsedMs() });
        }
        if (typeof onProgress === 'function' && ev && ev.msg === 'heartbeat') {
          // Heartbeats are the ONLY events during a long inference
          // (estimation + process_starts both arrive in the first
          // ~2 s) — forwarding them keeps elapsedMs flowing so the
          // page's display moves instead of freezing at 0:00.
          onProgress({ status: 'running', rank: null, queueSize: null, elapsedMs: elapsedMs() });
        }
        const done = handleSpaceQueueEvent(ev, origin);
        if (done) {
          if (done.outcome === 'completed') return { outputUrl: done.outputUrl, fileName: done.fileName };
          throw done.error;
        }
      }
      const err = new Error('The AI job was lost (the Space may have restarted). Please try again.');
      err.code = 'ai-failed';
      throw err;
    }
    const decoder = new TextDecoder();
    let buf = '';
    try {
      for (;;) {
        let chunk;
        try {
          chunk = await reader.read();
        } catch (err) {
          if (err && err.name === 'AbortError') {
            if (signal && signal.aborted) {
              const cancelled = new Error('Cancelled.');
              cancelled.code = 'cancelled';
              throw cancelled;
            }
            if (timedOut) {
              const timeoutErr = new Error('AI upscale is taking too long — please try again in a bit.');
              timeoutErr.code = 'ai-timeout';
              throw timeoutErr;
            }
            const cancelled = new Error('Cancelled.');
            cancelled.code = 'cancelled';
            throw cancelled;
          }
          // Same dropped-connection mapping as the fetch above: the
          // stream died mid-read and the job is lost with it.
          const lost = new Error('The connection to the AI service dropped — the job was lost. Please try again.');
          lost.code = 'ai-failed';
          throw lost;
        }
        if (chunk.done) {
          // The stream ended with no terminal event: the session is
          // gone (Space restart / job dropped). Nothing to reconnect
          // to — a re-open would 404 (see the section comment).
          const err = new Error('The AI job was lost (the Space may have restarted). Please try again.');
          err.code = 'ai-failed';
          throw err;
        }
        buf += decoder.decode(chunk.value, { stream: true });
        const { events, tail } = parseSpaceSseEvents(buf);
        buf = tail;
        for (const ev of events) {
          if (typeof onProgress === 'function' && ev && ev.msg === 'estimation') {
            onProgress({ status: 'running', rank: ev.rank ?? null, queueSize: ev.queue_size ?? null, elapsedMs: elapsedMs() });
          }
          if (typeof onProgress === 'function' && ev && ev.msg === 'process_starts') {
            onProgress({ status: 'running', rank: null, queueSize: null, elapsedMs: elapsedMs() });
          }
          if (typeof onProgress === 'function' && ev && ev.msg === 'heartbeat') {
            // Heartbeats are the ONLY events during a long inference
            // (estimation + process_starts both arrive in the first
            // ~2 s) — forwarding them keeps elapsedMs flowing so the
            // page's display moves instead of freezing at 0:00.
            onProgress({ status: 'running', rank: null, queueSize: null, elapsedMs: elapsedMs() });
          }
          const done = handleSpaceQueueEvent(ev, origin);
          if (done) {
            if (done.outcome === 'completed') return { outputUrl: done.outputUrl, fileName: done.fileName };
            throw done.error;
          }
        }
      }
    } finally {
      try { await reader.cancel(); } catch { /* already closed */ }
    }
  } finally {
    if (timer) clearTimeout(timer);
    if (signal && onAbort && typeof signal.removeEventListener === 'function') {
      signal.removeEventListener('abort', onAbort);
    }
  }
}

// Report the stream's terminal outcome to /api/upscale (action
// 'finish') so the Firestore job becomes done/error. Best-effort from
// the page: a failed report must never fail the run itself — the
// result was already streamed, the job doc just stays 'running' until
// its TTL. Returns the server's status payload.
export async function finishAiUpscale({ jobId, idToken = '', outputUrl = '', error = '', fetchFn = fetch } = {}) {
  if (!jobId) {
    const err = new Error('Could not save the AI job result — missing jobId.');
    err.code = 'ai-failed';
    throw err;
  }
  const body = { action: 'finish', jobId };
  if (outputUrl) body.outputUrl = outputUrl;
  if (error) body.error = error;
  const res = await fetchFn('/api/upscale', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...(idToken ? { Authorization: `Bearer ${idToken}` } : {}),
    },
    body: JSON.stringify(body),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data.ok) throw mapServerError(data, res, 'Could not save the AI job result.');
  return data; // { ok, status: 'done'|'error', outputUrl?, resultFilename?, error? }
}

// Fetch the finished result from the Space as a blob. Bounded by a
// 30 s timeout (the old plain fetch could hang forever on a stalled
// Space file) and cancellable via an AbortSignal — the page passes its
// Stop signal, so Stop works during the result download (E3). A
// user-cancel rejects with code 'cancelled' (the page's quiet-stop
// shape); a timeout rejects with code 'download-timeout' and a
// message that names the direct link. Any other failure keeps the
// old "try the direct link" message.
export async function fetchUpscaledImage(outputUrl, fetchFn = fetch, { timeoutMs = 30000, signal } = {}) {
  const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
  let timer = null;
  let onAbort = null;
  try {
    if (controller) {
      timer = setTimeout(() => controller.abort(), timeoutMs);
      if (signal) {
        if (signal.aborted) controller.abort();
        else {
          onAbort = () => controller.abort();
          signal.addEventListener('abort', onAbort, { once: true });
        }
      }
    }
    const res = await fetchFn(outputUrl, controller ? { signal: controller.signal } : undefined);
    if (!res.ok) {
      throw new Error('Could not download the upscaled image — try the direct link instead.');
    }
    return res.blob();
  } catch (err) {
    if (err && err.name === 'AbortError') {
      if (signal && signal.aborted) {
        const cancelled = new Error('Cancelled.');
        cancelled.code = 'cancelled';
        throw cancelled;
      }
      const timeoutErr = new Error('The upscaled image took too long to download — try the direct link instead.');
      timeoutErr.code = 'download-timeout';
      throw timeoutErr;
    }
    throw err;
  } finally {
    if (timer) clearTimeout(timer);
    if (signal && onAbort && typeof signal.removeEventListener === 'function') {
      signal.removeEventListener('abort', onAbort);
    }
  }
}

// ── Pending AI jobs (E4) ─────────────────────────────────────────────────
// A started Server AI job used to live only in React state: a refresh
// or tab close orphaned it on the Space with no way back. The job
// coordinates are now persisted in sessionStorage (tab-scoped, so a
// closed tab does not resurrect stale jobs in a new one) and the page
// offers to resume them. The image itself is NOT stored (megabytes —
// sessionStorage cannot hold it); a resumed job fetches the finished
// result straight from the Space.
export const UPSCALE_PENDING_JOBS_KEY = 'pixelboost_pending_ai_jobs';

export function loadPendingAiJobs() {
  try {
    if (typeof sessionStorage === 'undefined') return [];
    const raw = sessionStorage.getItem(UPSCALE_PENDING_JOBS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((j) => j && typeof j.jobId === 'string') : [];
  } catch {
    return [];
  }
}

function storePendingAiJobs(list) {
  try {
    if (typeof sessionStorage === 'undefined') return;
    sessionStorage.setItem(UPSCALE_PENDING_JOBS_KEY, JSON.stringify(list));
  } catch {
    // Private mode / quota — resume is best-effort, never fatal.
  }
}

export function savePendingAiJob(job) {
  if (!job || !job.jobId) return;
  const list = loadPendingAiJobs().filter((j) => j.jobId !== job.jobId);
  list.push({ ...job, startedAt: job.startedAt || Date.now() });
  storePendingAiJobs(list);
}

export function removePendingAiJob(jobId) {
  if (!jobId) return;
  storePendingAiJobs(loadPendingAiJobs().filter((j) => j.jobId !== jobId));
}

// Zip many upscaled results for one download — the original's bulk
// flow (upscaled_images.zip). JSZip is dynamically imported so this
// module stays importable without the dependency (Node tests).
// `opts.errors` is the list of failed/skipped items
// ({ name, error }); when non-empty the ZIP also carries an
// `_errors.txt` report in the original backend's format
// (upscale-bulk in /tmp/pb-main.py writes exactly this file), so a
// failed item is visible in the download instead of silently missing.
// `opts` may also be passed as a bare errors array.
export async function buildUpscaleZip(items, opts = {}) {
  const { default: JSZip } = await import('jszip');
  const zip = new JSZip();
  const errors = Array.isArray(opts) ? opts : (opts.errors || []);
  const mode = Array.isArray(opts) ? undefined : opts.mode;
  let succeeded = 0;
  for (const item of items || []) {
    if (item && item.blob) {
      zip.file(item.name || 'upscaled.png', item.blob);
      succeeded += 1;
    }
  }
  if (errors.length) {
    const lines = [
      'PixelBoost ZIP report',
      '=====================',
      `Succeeded: ${succeeded}`,
      `Failed: ${errors.length}`,
      ...(mode ? [`Mode: ${mode}`] : []),
      '',
      ...errors.map((e) => `- ${e.name || e.file || 'image'}: ${e.error || 'failed'}`),
      '',
    ];
    zip.file('_errors.txt', lines.join('\n'));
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
