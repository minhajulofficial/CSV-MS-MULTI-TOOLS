// On-device AI inference — the CORE (localAiCore.js).
//
// DOM-free and worker-safe: this module runs unchanged on the main
// thread AND inside the dedicated worker (localAiWorker.js imports
// it; the page's orchestration in localAiUpscale.js imports it too).
// It must NEVER import localAiUpscale.js and must contain no
// `new Worker(...)` expression — the worker chunk is built from this
// module, and a worker entry that (transitively) spawns itself would
// make webpack recurse on the worker chunk. The orchestration that
// spawns the worker lives in localAiUpscale.js only.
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
// apply to a CDN load. The worker loads the UMD build instead
// (ORT_UMD_URL, via importScripts) — a classic worker cannot import()
// the ESM bundle.
//
// Local 'ai-plus' uses the x4v3 ONNX model — a public x4plus ONNX now
// exists (thisismert/real-esrgan-onnx, 67 MB, verified 2026-11-25) but
// swapping it in is a user decision (see MODEL_CONFIGS); the hint in
// upscalerService.js says plainly that local AI Plus runs x4v3.
//
// Everything runs locally: no image ever leaves the device.

export const ORT_VERSION = '1.21.0';
export const ORT_CDN_BASE = 'https://cdn.jsdelivr.net/npm/onnxruntime-web@1.21.0/dist';
export const ORT_ESM_URL = `${ORT_CDN_BASE}/ort.webgpu.min.mjs`;
// Non-module (UMD) WebGPU build — the one a classic Web Worker can
// load with importScripts (a classic worker cannot import() the ESM
// bundle above). Verified 2026-11-25 by the parent (the worker's
// 2,494,306 B figure was wrong): 347,794 B, a UMD global `var ort`
// (no import/export), complete file ending in the UMD footer, and
// jsdelivr serves it with `access-control-allow-origin: *`, so
// importScripts works cross-origin. The main thread keeps the ESM
// build; the worker uses this one. Same version, same dist folder
// (wasmPaths still applies).
export const ORT_UMD_URL = `${ORT_CDN_BASE}/ort.webgpu.min.js`;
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
  // AI Plus = real Real-ESRGAN x4plus (RRDBNet, best detail) on a GPU.
  // ensureSession verifies it with a tiny dry run and falls back to x4v3
  // ('ai') on any download/session/shape problem, and always on CPU-only
  // devices (RRDBNet on WASM is too slow and memory-hungry for phones).
  'ai-plus': {
    urls: [
      'https://huggingface.co/thisismert/real-esrgan-onnx/resolve/main/onnx/RealESRGAN_x4plus.onnx',
    ],
    sizeMB: 67,
    fallbackKey: 'ai',
    gpuOnly: true,
  },
  'ai-plus-legacy': {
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
// On WebGPU a bigger tile is much faster (fewer dispatches, less padding
// overhead) — ensureSession reports which one to use.
const TILE = 256;
const TILE_GPU = 512;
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

// The in-flight model download's AbortController, so Stop can abort
// a stalled download at once instead of waiting for the next chunk or
// the 120 s timeout (E7). Set per fetchWithProgress call, cleared in
// its finally; cancelModelDownload() aborts whatever is current.
let activeDownloadController = null;
let downloadCancelRequested = false;

export function cancelModelDownload() {
  downloadCancelRequested = true;
  try {
    if (activeDownloadController) activeDownloadController.abort();
  } catch {
    // already settled
  }
}

async function fetchWithProgress(url, onProgress, fetchFn = fetch, timeoutMs = MODEL_FETCH_TIMEOUT_MS) {
  const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
  downloadCancelRequested = false;
  activeDownloadController = controller;
  const timer = controller ? setTimeout(() => controller.abort(), timeoutMs) : null;
  let res;
  try {
    res = await fetchFn(url, controller ? { signal: controller.signal } : undefined);
  } catch (err) {
    if (err && err.name === 'AbortError') {
      if (downloadCancelRequested) {
        const cancelled = new Error('Model download cancelled.');
        cancelled.code = 'cancelled';
        throw cancelled;
      }
      throw new Error(`Model download timed out after ${timeoutMs} ms: ${url}`);
    }
    throw err;
  } finally {
    if (timer) clearTimeout(timer);
    if (activeDownloadController === controller) activeDownloadController = null;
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

// CacheStorage is a global in BOTH contexts that run this module:
// on the main thread (window.caches) and in a dedicated worker
// (self.caches). The old code only looked at window.caches, so the
// worker would have re-downloaded the model on every run instead of
// using the cache — the one place the worker path must not differ
// from the main-thread path.
function getCacheStorage() {
  // `caches` is a global in both contexts (window.caches on the main
  // thread, self.caches in a worker). The typeof guard keeps Node
  // (no CacheStorage) on the fall-through to null.
  if (typeof caches !== 'undefined') return caches;
  if (typeof window !== 'undefined' && 'caches' in window) return window.caches;
  return null;
}

async function getModelBuffer(onProgress, modelKey = 'ai', fetchFn = fetch, timeoutMs = MODEL_FETCH_TIMEOUT_MS) {
  const cfg = MODEL_CONFIGS[modelKey] || MODEL_CONFIGS.ai;
  const urls = cfg.urls;
  const cacheStore = getCacheStorage();
  if (cacheStore) {
    const cache = await cacheStore.open(MODEL_CACHE);
    for (const url of urls) {
      const hit = await cache.match(url);
      if (hit && hit.ok) {
        const blob = await hit.blob();
        // Cache HIT, not a download: report it as kind 'cached' (the
        // second onProgress argument) so the page never again shows
        // "Downloading AI model… 81%" for a warm run (S6 — the old
        // onProgress(90) was posted as phase 'download' and mapped to
        // 81%). The pct stays 90: same staging, honest label.
        if (onProgress) onProgress(90, 'cached');
        return await blob.arrayBuffer();
      }
    }
    // Try each mirror in order: a 404/500 on the primary must not kill
    // the run when the fallback mirror is fine. The model is cached
    // under the URL it actually came from. A user CANCEL is not a
    // mirror failure — it rethrows at once instead of starting the
    // next mirror (which would reset the cancel flag and hang to its
    // own 120 s timeout).
    let buffer = null;
    let lastErr = null;
    let fetchedUrl = null;
    for (const url of urls) {
      try {
        buffer = await fetchWithProgress(url, onProgress, fetchFn, timeoutMs);
        fetchedUrl = url;
        break;
      } catch (err) {
        if (err && err.code === 'cancelled') throw err;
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
      if (err && err.code === 'cancelled') throw err;
      lastErr = err;
    }
  }
  if (buffer === null) throw lastErr || new Error('Model download failed.');
  return buffer;
}

export const yieldToUi = () => new Promise((resolve) => setTimeout(resolve, 0));

export function ensureSession(onProgress, onStage, modelKey = 'ai', ortLoader = loadOrtFromCdn, fetchFn = fetch, timeoutMs = MODEL_FETCH_TIMEOUT_MS) {
  const key = modelKey || 'ai';
  const spec = MODEL_CONFIGS[key];
  // GPU-only models (x4plus) on a CPU-only device → the x4v3 model.
  if (spec && spec.gpuOnly && !canUseWebGpu()) {
    return ensureSession(onProgress, onStage, spec.fallbackKey || 'ai', ortLoader, fetchFn, timeoutMs);
  }
  if (spec && spec.fallbackKey && !sessionPromises[key]) {
    sessionPromises[key] = buildSession(key, onProgress, onStage, ortLoader, fetchFn, timeoutMs)
      .then(async (s) => {
        // A GPU-only model that ended up on WASM is too slow: fall back.
        if (spec.gpuOnly && !s.gpu) throw new Error('GPU session unavailable');
        await verifySession(s);
        return s;
      })
      .catch((err) => {
        if (err && err.code === 'cancelled') throw err;
        // Any failure with the big model → the proven x4v3 one.
        return ensureSession(onProgress, onStage, spec.fallbackKey, ortLoader, fetchFn, timeoutMs);
      });
    sessionPromises[key].catch(() => { sessionPromises[key] = null; });
    return sessionPromises[key];
  }
  if (!sessionPromises[key]) {
    sessionPromises[key] = buildSession(key, onProgress, onStage, ortLoader, fetchFn, timeoutMs);
    // reset so a failed download can be retried
    sessionPromises[key].catch(() => { sessionPromises[key] = null; });
  }
  return sessionPromises[key];
}

// Tiny dry run: a 16×16 input must come back 64×64×3, or the model is
// not a drop-in 4× RGB upscaler for the tiled runner.
async function verifySession(s) {
  const { session, inputName, outputName, ort } = s;
  const n = 16;
  const t = new ort.Tensor('float32', new Float32Array(3 * n * n).fill(0.5), [1, 3, n, n]);
  const out = await session.run({ [inputName]: t });
  const dims = out[outputName] && out[outputName].dims;
  if (!dims || dims[1] !== 3 || dims[2] !== n * NATIVE || dims[3] !== n * NATIVE) {
    throw new Error('Upscale model output shape mismatch');
  }
}

function buildSession(key, onProgress, onStage, ortLoader, fetchFn, timeoutMs) {
  {
    const p = (async () => {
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
        // WebGPU→WASM fallback (E5): the old code only retried when
        // the error message contained 'webgpu', 'GPU adapter' or
        // '_OrtGetInputOutputMetadata' — any other WebGPU session
        // failure (unsupported op, adapter loss, …) was a hard run
        // failure instead of a fallback. ANY session-creation error
        // on a WebGPU attempt now falls back to WASM-only once; a
        // failure there is the real error and surfaces as-is.
        if (providers.includes('webgpu')) {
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
      const gpu = providers.includes('webgpu');
      return { session, inputName, outputName, ort, tile: gpu ? TILE_GPU : TILE, gpu, modelKey: key };
    })();
    return p;
  }
}

// Runs tiled Real-ESRGAN inference on a plain { data, width, height }
// image (RGBA, Uint8ClampedArray). Returns a plain { data, width,
// height } at native 4x — NOT an ImageData: ImageData does not exist
// in older worker runtimes, and a plain object lets the worker post
// the pixel buffer back as a TRANSFERABLE instead of a structured
// clone. Callers that need a real ImageData (putImageData) wrap it:
// new ImageData(out.data, out.width, out.height). Exported for the
// worker entry (localAiWorker.js).
export async function inferTiled(session, ort, im, inputName, outputName, onTileDone, tile = TILE) {
  const { data, width: w, height: h } = im;

  // Native 4x output, written straight into RGBA bytes (no 12-byte/px
  // float staging buffer — a quarter of the memory, one pass less).
  const outW = w * NATIVE;
  const outH = h * NATIVE;
  const outData = new Uint8ClampedArray(outW * outH * 4);
  const TILE_SZ = Math.max(64, tile | 0);

  const tilesX = Math.max(1, Math.ceil(w / TILE_SZ));
  const tilesY = Math.max(1, Math.ceil(h / TILE_SZ));
  const total = tilesX * tilesY;
  let done = 0;

  for (let ty = 0; ty < tilesY; ty++) {
    for (let tx = 0; tx < tilesX; tx++) {
      const y0 = ty * TILE_SZ;
      const x0 = tx * TILE_SZ;
      const y1 = Math.min(y0 + TILE_SZ, h);
      const x1 = Math.min(x0 + TILE_SZ, w);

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
          const d = ((y0 * NATIVE + y) * outW + (x0 * NATIVE + x)) * 4;
          outData[d] = result[sR] * 255;
          outData[d + 1] = result[sG] * 255;
          outData[d + 2] = result[sB] * 255;
          outData[d + 3] = 255;
        }
      }

      done += 1;
      if (onTileDone) onTileDone((done / total) * 100);
      await yieldToUi();
    }
  }

  // Plain RGBA pixels for the caller (no ImageData here, so the worker
  // can transfer the buffer back instead of cloning it). Uint8Clamped
  // already clamped and rounded each value on write.
  return { data: outData, width: outW, height: outH };
}

/** True when we have already downloaded/cached the model. */
export async function isModelCached(modelKey = 'ai') {
  try {
    const cacheStore = getCacheStorage();
    if (!cacheStore) return false;
    const cache = await cacheStore.open(MODEL_CACHE);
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
export function __resetLocalAiCoreForTests() {
  sessionPromises = {};
  didConfigure = false;
}
