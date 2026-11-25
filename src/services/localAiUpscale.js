// On-device AI upscaling — the PC (Local) engine's AI path.
//
// Port of the original PixelBoost frontend/src/services/localUpscale.js
// (AI branch only — its Fast branch already lives in upscalerService.js
// as runLocalUpscale). Real-ESRGAN (realesr-general-x4v3) inference runs
// IN THE BROWSER via onnxruntime-web: the model (~5 MB) downloads once
// from HuggingFace and is cached in CacheStorage; inference runs on
// WebGPU when available and falls back to WASM.
//
// Adaptation vs the original — the onnxruntime-web LOADER:
// onnxruntime-web is NOT an npm dependency here. package-lock.json
// cannot be fetched through the GitHub connector, so package.json must
// not change — a Vercel `npm ci` would break on a desynced lockfile.
// Instead the pinned 1.21.0 ESM build is loaded at runtime from
// jsdelivr (verified live 2026-11-25: bundle + both wasm files +
// model URL all HTTP 200), with a `webpackIgnore` dynamic import so
// CRA's webpack never tries to bundle the remote URL, and
// ort.env.wasm.wasmPaths points at the same CDN dist folder so the
// .wasm binaries load from there. The original deliberately does NOT
// set wasmPaths because Vite bundles the wasm assets — that does not
// apply to a CDN load.
//
// Local 'ai-plus' uses the x4v3 ONNX model — a public x4plus ONNX now
// exists (thisismert/real-esrgan-onnx, 67 MB, verified 2026-11-25) but
// swapping it in is a user decision (see MODEL_CONFIGS); the hint in
// upscalerService.js says plainly that local AI Plus runs x4v3.
//
// Everything runs locally: no image ever leaves the device.

import { hasAlpha, extractAlpha, compositeOverWhite, combineStraight } from './alphaPreserve';

// onnxruntime-web is loaded dynamically (only when the on-device AI path
// is actually used) so the site-wide bundle doesn't grow by several MB.
export const ORT_VERSION = '1.21.0';
export const ORT_CDN_BASE = 'https://cdn.jsdelivr.net/npm/onnxruntime-web@1.21.0/dist';
export const ORT_ESM_URL = `${ORT_CDN_BASE}/ort.webgpu.min.mjs`;
export const MODEL_CACHE = 'pixelboost-models-v1';

// Models per local mode. x4v3 is general (~5 MB), x4plus is best quality.
// x4plus .pth is ~67 MB — and a public fp32 x4plus ONNX DOES now exist:
// https://huggingface.co/thisismert/real-esrgan-onnx/resolve/main/onnx/RealESRGAN_x4plus.onnx
// (67,051,640 B, HTTP 200, public repo — verified 2026-11-25). It is
// NOT swapped in here: a 67 MB download, unverified tensor compat with
// the tiled runner, a heavy RRDBNet, and a WASM OOM risk on phones.
// Swapping it in is a USER DECISION needing a real in-browser run first.
const MODEL_CONFIGS = {
  ai: {
    urls: [
      'https://huggingface.co/CoderViking/realesr-general-x4v3-onnx/resolve/main/realesr-general-x4v3.onnx',
      'https://huggingface.co/Heliosoph/realesrgan-onnx/resolve/main/realesr-general-x4v3.onnx',
    ],
    sizeMB: 5,
  },
  'ai-plus': {
    // x4plus ONNX is gated (401) on many HF repos — use x4v3 fallback for 100% working local.
    // TODO: replace with verified public x4plus ONNX when available.
    // (Update 2026-11-25: one IS now verified public — thisismert/
    // real-esrgan-onnx, 67,051,640 B, HTTP 200 — but swapping a 67 MB
    // model in is a user decision, not a silent upgrade. See the
    // header comment on MODEL_CONFIGS and the round report.)
    urls: [
      'https://huggingface.co/CoderViking/realesr-general-x4v3-onnx/resolve/main/realesr-general-x4v3.onnx',
      'https://huggingface.co/Heliosoph/realesrgan-onnx/resolve/main/realesr-general-x4v3.onnx',
    ],
    sizeMB: 5,
  },
};

// Small tiles keep peak memory sane on phones; output tiles are 4x this.
const TILE = 256;
const PAD = 16;
const NATIVE = 4;

let sessionPromises = {};
let didConfigure = false;

// Default loader: pinned jsdelivr ESM build. The `webpackIgnore` magic
// comment keeps CRA's webpack from trying to bundle the remote URL at
// build time — this is a runtime native dynamic import instead.
// `ortLoader` is injectable (runLocalAiUpscale's `ortLoader` option) so
// tests can supply a fake onnxruntime-web module without a network call.
export async function loadOrtFromCdn() {
  const ortModule = await import(/* webpackIgnore: true */ ORT_ESM_URL);
  return ortModule.default || ortModule;
}

function configureOrt(ort) {
  if (didConfigure) return;
  didConfigure = true;
  // CDN load: the .wasm binaries must come from the same CDN dist folder
  // (same-origin would 404 — there is no bundled copy). The original does
  // NOT set wasmPaths because Vite bundles the wasm assets; that does not
  // apply to a CDN load.
  if (ort.env && ort.env.wasm) {
    ort.env.wasm.wasmPaths = `${ORT_CDN_BASE}/`;
    ort.env.wasm.numThreads =
      typeof window !== 'undefined' && typeof window.crossOriginIsolated === 'boolean' && window.crossOriginIsolated
        ? Math.min(4, (typeof navigator !== 'undefined' && navigator.hardwareConcurrency) || 2)
        : 1; // without COOP/COEP, SharedArrayBuffer is unavailable
    // Prefer WASM only by default; WebGPU is tried only if available and will fallback gracefully.
    ort.env.wasm.simd = true;
  }
}

/** True when WebGPU is likely usable (Chrome/Edge/Opera, secure context). */
export function canUseWebGpu() {
  return typeof navigator !== 'undefined' && !!navigator.gpu;
}

// A stalled model download used to hang forever (no timeout, no
// mirror). Two minutes is generous for a ~5 MB model on any
// connection and still bounds the hang.
export const MODEL_FETCH_TIMEOUT_MS = 120000;

async function fetchWithProgress(url, onProgress, fetchFn = fetch, timeoutMs = MODEL_FETCH_TIMEOUT_MS) {
  const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
  const timer = controller ? setTimeout(() => controller.abort(), timeoutMs) : null;
  let res;
  try {
    res = await fetchFn(url, controller ? { signal: controller.signal } : undefined);
  } catch (err) {
    if (err && err.name === 'AbortError') {
      throw new Error(`Model download timed out after ${timeoutMs} ms: ${url}`);
    }
    throw err;
  } finally {
    if (timer) clearTimeout(timer);
  }
  if (!res.ok) throw new Error(`Model download failed (HTTP ${res.status}).`);
  if (!res.body) return res.arrayBuffer();
  const reader = res.body.getReader();
  const length = Number(res.headers.get('content-length')) || 0;
  const chunks = [];
  let received = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    if (value) {
      chunks.push(value);
      received += value.byteLength;
      if (length && onProgress) onProgress(Math.round((received / length) * 88));
    }
  }
  const buf = new Uint8Array(received);
  let offset = 0;
  for (const c of chunks) {
    buf.set(c, offset);
    offset += c.byteLength;
  }
  return buf.buffer;
}

async function getModelBuffer(onProgress, modelKey = 'ai', fetchFn = fetch, timeoutMs = MODEL_FETCH_TIMEOUT_MS) {
  const cfg = MODEL_CONFIGS[modelKey] || MODEL_CONFIGS.ai;
  const urls = cfg.urls;
  if (typeof window !== 'undefined' && 'caches' in window) {
    const cache = await caches.open(MODEL_CACHE);
    for (const url of urls) {
      const hit = await cache.match(url);
      if (hit && hit.ok) {
        const blob = await hit.blob();
        if (onProgress) onProgress(90);
        return await blob.arrayBuffer();
      }
    }
    // Try each mirror in order: a 404/500 on the primary must not kill
    // the run when the fallback mirror is fine. The model is cached
    // under the URL it actually came from.
    let buffer = null;
    let lastErr = null;
    let fetchedUrl = null;
    for (const url of urls) {
      try {
        buffer = await fetchWithProgress(url, onProgress, fetchFn, timeoutMs);
        fetchedUrl = url;
        break;
      } catch (err) {
        lastErr = err;
      }
    }
    if (buffer === null) throw lastErr || new Error('Model download failed.');
    try {
      await cache.put(fetchedUrl, new Response(new Blob([buffer])));
    } catch {
      // caching is best-effort
    }
    return buffer;
  }
  let buffer = null;
  let lastErr = null;
  for (const url of urls) {
    try {
      buffer = await fetchWithProgress(url, onProgress, fetchFn, timeoutMs);
      break;
    } catch (err) {
      lastErr = err;
    }
  }
  if (buffer === null) throw lastErr || new Error('Model download failed.');
  return buffer;
}

const yieldToUi = () => new Promise((resolve) => setTimeout(resolve, 0));

// OffscreenCanvas keeps off-main-thread rendering nice, but older Safari /
// some webviews don't have it — fall back to a regular canvas for them.
function makeCanvas(width, height) {
  if (typeof OffscreenCanvas !== 'undefined') return new OffscreenCanvas(width, height);
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  return canvas;
}

function canvasToBlob(canvas, type, quality) {
  if (typeof canvas.convertToBlob === 'function') {
    return canvas.convertToBlob({ type, quality });
  }
  return new Promise((resolve, reject) => {
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('Encoding failed'))), type, quality);
  });
}

/** Lazily build (and reuse) the ORT session per model. Returns { session, inputName, outputName }. */
function ensureSession(onProgress, onStage, modelKey = 'ai', ortLoader = loadOrtFromCdn, fetchFn = fetch, timeoutMs = MODEL_FETCH_TIMEOUT_MS) {
  const key = modelKey || 'ai';
  if (!sessionPromises[key]) {
    sessionPromises[key] = (async () => {
      const ort = await ortLoader();
      configureOrt(ort);
      const cfg = MODEL_CONFIGS[key] || MODEL_CONFIGS.ai;
      if (onStage) onStage(`Downloading AI model (~${cfg.sizeMB} MB, one time)…`);
      const buffer = await getModelBuffer(onProgress, key, fetchFn, timeoutMs);
      if (onStage) onStage('Running inference…');
      let providers = canUseWebGpu() ? ['webgpu', 'wasm'] : ['wasm'];
      let session;
      try {
        session = await ort.InferenceSession.create(buffer, {
          executionProviders: providers,
          graphOptimizationLevel: 'all',
        });
      } catch (err) {
        const msg = String(err?.message || err);
        if (providers.includes('webgpu') && (msg.includes('webgpu') || msg.includes('GPU adapter') || msg.includes('_OrtGetInputOutputMetadata'))) {
          // WebGPU not available or wasm mismatch — retry with WASM only
          providers = ['wasm'];
          session = await ort.InferenceSession.create(buffer, {
            executionProviders: providers,
            graphOptimizationLevel: 'all',
          });
        } else {
          throw err;
        }
      }
      const inputName = session.inputNames[0];
      const outputName = session.outputNames[0];
      return { session, inputName, outputName, ort };
    })();
    // reset so a failed download can be retried
    sessionPromises[key].catch(() => { sessionPromises[key] = null; });
  }
  return sessionPromises[key];
}

async function inferTiled(session, ort, im, inputName, outputName, onTileDone) {
  const { data, width: w, height: h } = im;

  // Native 4x output buffer - interleaved RGB.
  const outW = w * NATIVE;
  const outH = h * NATIVE;
  const outF = new Float32Array(outW * outH * 3);

  const tilesX = Math.max(1, Math.ceil(w / TILE));
  const tilesY = Math.max(1, Math.ceil(h / TILE));
  const total = tilesX * tilesY;
  let done = 0;

  for (let ty = 0; ty < tilesY; ty++) {
    for (let tx = 0; tx < tilesX; tx++) {
      const y0 = ty * TILE;
      const x0 = tx * TILE;
      const y1 = Math.min(y0 + TILE, h);
      const x1 = Math.min(x0 + TILE, w);

      const py0 = Math.max(0, y0 - PAD);
      const px0 = Math.max(0, x0 - PAD);
      const py1 = Math.min(h, y1 + PAD);
      const px1 = Math.min(w, x1 + PAD);
      const ph = py1 - py0;
      const pw = px1 - px0;

      // Build padded [1,3,ph,pw] in NCHW planar layout.
      const patch = new Float32Array(1 * 3 * ph * pw);
      const plane = ph * pw;
      for (let y = py0; y < py1; y++) {
        for (let x = px0; x < px1; x++) {
          const s = (y * w + x) * 4;
          const d = (y - py0) * pw + (x - px0);
          patch[0 * plane + d] = data[s] / 255;
          patch[1 * plane + d] = data[s + 1] / 255;
          patch[2 * plane + d] = data[s + 2] / 255;
        }
      }

      const tensor = new ort.Tensor('float32', patch, [1, 3, ph, pw]);
      const feeds = { [inputName]: tensor };
      const out = await session.run(feeds);
      const result = out[outputName].data; // Float32Array, [1,3,ph*4,pw*4] planar NCHW

      const cropTop = (y0 - py0) * NATIVE;
      const cropLeft = (x0 - px0) * NATIVE;
      const cropH = (y1 - y0) * NATIVE;
      const cropW = (x1 - x0) * NATIVE;
      const ow = pw * NATIVE;
      const oh = ph * NATIVE;
      const outPlane = oh * ow;

      for (let y = 0; y < cropH; y++) {
        for (let x = 0; x < cropW; x++) {
          const sR = 0 * outPlane + (cropTop + y) * ow + (cropLeft + x);
          const sG = 1 * outPlane + (cropTop + y) * ow + (cropLeft + x);
          const sB = 2 * outPlane + (cropTop + y) * ow + (cropLeft + x);
          const d = ((y0 * NATIVE + y) * outW + (x0 * NATIVE + x)) * 3;
          outF[d] = result[sR];
          outF[d + 1] = result[sG];
          outF[d + 2] = result[sB];
        }
      }

      done += 1;
      if (onTileDone) onTileDone((done / total) * 100);
      await yieldToUi();
    }
  }

  // Float output → RGBA ImageData for the caller to draw.
  const outIm = new ImageData(outW, outH);
  const outData = outIm.data;
  for (let i = 0; i < outW * outH; i++) {
    const o = i * 3;
    outData[i * 4] = Math.max(0, Math.min(255, outF[o] * 255));
    outData[i * 4 + 1] = Math.max(0, Math.min(255, outF[o + 1] * 255));
    outData[i * 4 + 2] = Math.max(0, Math.min(255, outF[o + 2] * 255));
    outData[i * 4 + 3] = 255;
  }
  return outIm;
}

/**
 * On-device AI upscale (PC engine).
 *
 * @param {Blob} file input image file
 * @param {{ mode: 'ai'|'ai-plus', scale: number, quality: number,
 *           format: 'png'|'jpg'|'webp',
 *           onProgress:(pct:number, stage:string)=>void,
 *           ortLoader?: ()=>Promise<any>, fetchFn?: typeof fetch }} opts
 * @returns {Promise<Blob>} upscaled blob
 */
export async function runLocalAiUpscale({ file, mode = 'ai', scale = 2, format = 'png', quality = 95, onProgress = () => {}, ortLoader = loadOrtFromCdn, fetchFn = fetch, modelFetchTimeoutMs = MODEL_FETCH_TIMEOUT_MS } = {}) {
  if (!file) throw new Error('Please choose an image first.');
  if (mode !== 'ai' && mode !== 'ai-plus') throw new Error('Local AI mode must be AI or AI Plus.');
  if (![2, 3, 4, 6, 8].includes(scale)) throw new Error('Scale must be 2, 3, 4, 6 or 8.');
  if (!['png', 'jpg', 'webp'].includes(format)) throw new Error('Format must be PNG, JPG or WebP.');
  const bitmap = await createImageBitmap(file);
  const { width: srcW, height: srcH } = bitmap;
  const targetW = Math.round(srcW * scale);
  const targetH = Math.round(srcH * scale);

  let fullW = targetW;
  let fullH = targetH;
  let aiIm = null;
  let aiInput = null;
  let aiAlpha = null;

  const modelKey = mode === 'ai-plus' ? 'ai-plus' : 'ai';
  const { session, inputName, outputName, ort } = await ensureSession(
    (p) => onProgress(p * 0.9, 'Downloading AI model…'),
    () => {},
    modelKey,
    ortLoader,
    fetchFn,
    modelFetchTimeoutMs,
  );
  onProgress(1, 'Preparing image…');
  await yieldToUi();
  const srcCanvas = makeCanvas(srcW, srcH);
  const srcCtx = srcCanvas.getContext('2d');
  srcCtx.drawImage(bitmap, 0, 0);
  const im = srcCtx.getImageData(0, 0, srcW, srcH);
  // Real-ESRGAN can't see alpha, so a transparent PNG would come back with a
  // black background. Composite over white for the model, keep the alpha
  // channel, and re-attach it after inference.
  aiInput = im;
  if (hasAlpha(im.data)) {
    aiAlpha = extractAlpha(im.data, srcW, srcH);
    aiInput = new ImageData(compositeOverWhite(im.data, srcW, srcH), srcW, srcH);
  }
  onProgress(2, 'Running AI inference…');
  aiIm = await inferTiled(session, ort, aiInput, inputName, outputName, (p) =>
    onProgress(Math.min(90, 2 + p * 0.88), 'Running AI inference…'),
  );
  fullW = aiIm.width;
  fullH = aiIm.height;

  // Render final image at the requested scale (LANCZOS for fast / downscales,
  // and for upscaling an AI 4x result to 6x/8x).
  const outCanvas = makeCanvas(targetW, targetH);
  const ctx = outCanvas.getContext('2d');
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  if (aiIm) {
    const tmp = makeCanvas(fullW, fullH);
    const tmpCtx = tmp.getContext('2d');
    tmpCtx.putImageData(aiIm, 0, 0);
    ctx.drawImage(tmp, 0, 0, fullW, fullH, 0, 0, targetW, targetH);
  } else {
    ctx.drawImage(bitmap, 0, 0, srcW, srcH, 0, 0, targetW, targetH);
  }
  if (typeof bitmap.close === 'function') bitmap.close();

  // Re-attach the upscaled alpha channel so transparent PNGs stay transparent.
  if (aiAlpha && format !== 'jpg') {
    const alphaCanvas = makeCanvas(targetW, targetH);
    const aCtx = alphaCanvas.getContext('2d');
    aCtx.imageSmoothingEnabled = true;
    aCtx.imageSmoothingQuality = 'high';
    const alphaSrc = makeCanvas(srcW, srcH);
    alphaSrc.getContext('2d').putImageData(new ImageData(aiAlpha, srcW, srcH), 0, 0);
    aCtx.drawImage(alphaSrc, 0, 0, srcW, srcH, 0, 0, targetW, targetH);
    const alphaOut = aCtx.getImageData(0, 0, targetW, targetH).data;
    const rgbData = ctx.getImageData(0, 0, targetW, targetH).data;
    ctx.putImageData(
      new ImageData(combineStraight(rgbData, alphaOut, targetW, targetH), targetW, targetH),
      0,
      0,
    );
  }

  onProgress(95, 'Encoding…');
  let qualityArg;
  if (format === 'png') qualityArg = undefined;
  else if (format === 'jpg') qualityArg = Math.max(0.5, Math.min(1, quality / 100));
  else qualityArg = Math.max(0.4, Math.min(1, quality / 100));

  const mime = format === 'jpg' ? 'image/jpeg' : format === 'webp' ? 'image/webp' : 'image/png';
  return canvasToBlob(outCanvas, mime, qualityArg);
}

/** True when we have already downloaded/cached the model. */
export async function isModelCached(modelKey = 'ai') {
  try {
    if (typeof window === 'undefined' || !('caches' in window)) return false;
    const cache = await caches.open(MODEL_CACHE);
    const cfg = MODEL_CONFIGS[modelKey] || MODEL_CONFIGS.ai;
    for (const url of cfg.urls) {
      if (await cache.match(url)) return true;
    }
    return false;
  } catch {
    return false;
  }
}

export function modelSizeEstimateMB(modelKey = 'ai') {
  const cfg = MODEL_CONFIGS[modelKey] || MODEL_CONFIGS.ai;
  return cfg.sizeMB;
}

// Test-only: drop cached sessions (a failed download must be retriable,
// and tests must not leak a fake session into the next test).
export function __resetLocalAiSessionsForTests() {
  sessionPromises = {};
  didConfigure = false;
}
