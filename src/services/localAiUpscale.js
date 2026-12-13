// On-device AI upscaling — the PC (Local) engine's AI path.
//
// Orchestration only: decode the input on the main thread, run the
// inference in the dedicated worker (localAiWorker.js — see the
// worker-transport block below), encode the output. The inference
// itself (model download/cache, ORT session, tiled Real-ESRGAN) lives
// in localAiCore.js, which is DOM-free and shared by the main thread
// and the worker; this file re-exports its public names so existing
// importers keep working.
//
// Port of the original PixelBoost frontend/src/services/localUpscale.js
// (AI branch only — its Fast branch already lives in upscalerService.js
// as runLocalUpscale).
//
// Everything runs locally: no image ever leaves the device.

import { hasAlpha, extractAlpha, compositeOverWhite, combineStraight } from './alphaPreserve.js';
import {
  MODEL_FETCH_TIMEOUT_MS,
  loadOrtFromCdn,
  ensureSession,
  inferTiled,
  yieldToUi,
  cancelModelDownload,
  __resetLocalAiCoreForTests,
} from './localAiCore.js';

// Re-exported so existing importers (and the service-level tests)
// keep working after the core split: the pins live in localAiCore.js.
export {
  ORT_VERSION,
  ORT_CDN_BASE,
  ORT_ESM_URL,
  ORT_UMD_URL,
  MODEL_CACHE,
  MODEL_FETCH_TIMEOUT_MS,
  canUseWebGpu,
  loadOrtFromCdn,
  ensureSession,
  inferTiled,
  isModelCached,
  modelSizeEstimateMB,
} from './localAiCore.js';

// OffscreenCanvas keeps off-main-thread rendering nice, but older Safari /
// some webviews don't have it — fall back to a regular canvas for them.
// In a worker there is no document at all: OffscreenCanvas is the only
// canvas there (all modern browsers have it in workers); without it the
// worker cannot make a canvas, so fail loudly instead of throwing a
// bare ReferenceError on `document`.
function makeCanvas(width, height) {
  if (typeof OffscreenCanvas !== 'undefined') return new OffscreenCanvas(width, height);
  if (typeof document !== 'undefined') {
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    return canvas;
  }
  throw new Error('OffscreenCanvas is not available in this context.');
}

function canvasToBlob(canvas, type, quality) {
  if (typeof canvas.convertToBlob === 'function') {
    return canvas.convertToBlob({ type, quality });
  }
  return new Promise((resolve, reject) => {
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('Encoding failed'))), type, quality);
  });
}

/** Lazily build (and reuse) the ORT session per model. Returns { session, inputName, outputName }. Exported for the worker entry (localAiWorker.js) — the worker owns its own copy of this module, so its session cache lives in the worker, not on the main thread. */

// ── Web Worker transport (F3) ───────────────────────────────────────────
// On-device ONNX inference used to run on the main thread: one WASM
// tile of a 1.2 MP image blocks the tab for ~25 s of synchronous
// compute, so a full run froze the tab for ~9 minutes (Stop
// unclickable, reads failing) and a 51-image Upscale All killed the
// tab outright. Awaiting a macrotask between tiles cannot fix that —
// the tile itself is the blocking unit. So the session + tiled
// inference now run in a dedicated worker; the page only decodes the
// input and encodes the output (canvas work, milliseconds).
//
// The worker entry is localAiWorker.js, loaded with the standard CRA
// (react-scripts 5 / webpack 5) pattern
//   new Worker(new URL('./localAiWorker.js', import.meta.url))
// — no build-config change, no new dependency. Inside the worker,
// onnxruntime-web comes from the UMD build (ORT_UMD_URL) via
// importScripts: a classic worker cannot import() the ESM bundle.
// Model caching still uses CacheStorage (workers have it — see
// getCacheStorage), the 4 MP cap, the WebGPU→WASM fallback and the
// 120 s model-fetch timeout + mirror fallback are all unchanged: the
// worker runs the SAME ensureSession / inferTiled code, just in
// another thread (its own copy of localAiCore, so its session cache
// lives in the worker).
//
// Failure policy: a TRANSPORT failure (no Worker in this runtime,
// construction threw, the worker posts nothing within the liveness
// timeout, it errors before starting, or it reports 'transport-error'
// because it could not load onnxruntime-web) falls back to the old main-thread path —
// the run still succeeds, it just blocks the tab like before. An
// INFERENCE failure (model download / session / tile error, reported
// as 'error') is surfaced, not retried on the main thread: the same
// failure would happen there. 'cancelled' (Stop) terminates the
// worker at once — that is the instant cancel; the between-tiles
// check inside the worker is only the fallback for a 'cancel'
// message. The page's existing onProgress-throw is what triggers the
// terminate: when the page's callback throws 'cancelled' inside a
// progress message, this client terminates the worker and rejects
// with that error. The one gap: a fully stalled model download posts
// no progress, so Stop takes effect at the next chunk or at the
// 120 s fetch timeout — see the round report.

// How long to wait for the worker to say ANYTHING before giving up
// on it and falling back to the main thread. A liveness bound, not
// a 'ready' bound: the worker posts 'ready' once at load, so a warm
// shared worker never posts it again — any first message (ready /
// progress / done / …) clears the timer in the onmessage handler.
export const WORKER_READY_TIMEOUT_MS = 5000;

let sharedWorker = null;
let workerBusy = false;
// The in-flight worker run's reject, so a terminate from outside the
// message handler still settles the run's promise (instead of hanging
// the page on a 'working' item forever).
let workerRunReject = null;

function createLocalAiWorker(workerFactory) {
  // A throwing factory (or a blocked Worker construction) is a
  // transport failure, not a run failure — return null so the caller
  // falls back to the main thread.
  try {
    if (workerFactory) return workerFactory();
    if (typeof Worker === 'undefined') return null;
    return new Worker(new URL('./localAiWorker.js', import.meta.url));
  } catch {
    return null;
  }
}

function getSharedWorker(workerFactory) {
  if (!sharedWorker) {
    sharedWorker = createLocalAiWorker(workerFactory);
    if (!sharedWorker) return null;
  }
  return sharedWorker;
}

function killSharedWorker() {
  if (sharedWorker) {
    try { sharedWorker.terminate(); } catch { /* already dead */ }
    sharedWorker = null;
  }
  workerBusy = false;
  if (workerRunReject) {
    const reject = workerRunReject;
    workerRunReject = null;
    const err = new Error('Cancelled.');
    err.code = 'cancelled';
    reject(err);
  }
}

/**
 * Run tiled inference in the worker. Resolves { data, width, height }
 * (plain RGBA pixels) on success. Returns null when the worker
 * transport itself is unavailable/failed — the caller falls back to
 * the main thread. Rejects with code 'cancelled' on Stop, and with
 * the worker's error on an inference failure.
 */
async function runInferenceViaWorker({ imageData, modelKey, onProgress, workerFactory }) {
  const worker = getSharedWorker(workerFactory);
  if (!worker || workerBusy) return null;
  workerBusy = true;
  return new Promise((resolve, reject) => {
    let settled = false;
    // Liveness guard, not a 'ready' guard: the worker posts 'ready'
    // once, at load — a warm shared worker never posts it again. So
    // ANY message (ready / progress / done / …) proves the worker is
    // alive and clears this timer (see the onmessage handler below).
    // Only a worker that posts NOTHING within 5 s is terminated and
    // fallen back from, instead of hanging the run on a dead worker.
    const readyTimer = setTimeout(() => {
      if (settled) return;
      settled = true;
      workerRunReject = null;
      worker.onmessage = null;
      worker.onerror = null;
      workerBusy = false;
      killSharedWorker();
      resolve(null);
    }, WORKER_READY_TIMEOUT_MS);
    const settle = (fn, value, terminate) => {
      if (settled) return;
      settled = true;
      clearTimeout(readyTimer);
      workerRunReject = null;
      worker.onmessage = null;
      worker.onerror = null;
      workerBusy = false;
      if (terminate) killSharedWorker();
      fn(value);
    };
    workerRunReject = (err) => settle(reject, err, true);
    worker.onmessage = (event) => {
      const msg = (event && event.data) || {};
      // Any message proves the worker is alive — clear the liveness
      // timer here, not only on 'ready': a warm shared worker posts
      // 'ready' once at load and never again, so a second run taking
      // >5 s would otherwise be killed mid-run and fall back to the
      // main thread (parent repro 2026-11-25: run 2 of a 6 s run was
      // terminated at exactly 5 s).
      clearTimeout(readyTimer);
      try {
        if (msg.type === 'progress') {
          // Same staging as the main-thread path: download 0–90%,
          // inference 2–90%. A 'cached' phase is a CacheStorage hit,
          // not a download — it used to arrive as phase 'download'
          // with pct 90 and show as "Downloading AI model… 81%" on
          // every warm run (S6); it now reads as cached at 90%.
          if (msg.phase === 'cached') onProgress(Math.min(90, msg.pct), 'Model already on this device…');
          else if (msg.phase === 'download') onProgress(Math.min(90, msg.pct * 0.9), 'Downloading AI model…');
          else onProgress(Math.min(90, 2 + msg.pct * 0.88), 'Running AI inference…');
        } else if (msg.type === 'done') {
          settle(resolve, { data: msg.data, width: msg.width, height: msg.height }, false);
        } else if (msg.type === 'cancelled') {
          const err = new Error('Cancelled.');
          err.code = 'cancelled';
          settle(reject, err, true);
        } else if (msg.type === 'transport-error') {
          // The worker could not load onnxruntime-web (CSP, blocked
          // importScripts, …) — fall back to the main thread.
          settle(resolve, null, true);
        } else if (msg.type === 'error') {
          settle(reject, new Error(msg.message || 'On-device AI failed in the worker.'), true);
        }
      } catch (e) {
        // onProgress threw — the page's Stop path throws 'cancelled'
        // here. Terminate the worker at once: that is the instant
        // cancel (no waiting for the next tile boundary).
        settle(reject, e, true);
      }
    };
    worker.onerror = () => {
      // A worker that errors before 'ready' never loaded; one that
      // errors mid-run is dead either way — fall back to the main
      // thread instead of failing the run on a transport fault.
      settle(resolve, null, true);
    };
    try {
      // Posted WITHOUT a transfer list on purpose: the buffer is
      // structured-cloned, so the original stays intact for the
      // main-thread fallback if this worker then fails (a transfer
      // would neuter it and the fallback would infer on dead pixels).
      // The worker's reply DOES transfer its output buffer back —
      // that buffer is garbage in the worker once posted.
      worker.postMessage(
        { type: 'run', modelKey, width: imageData.width, height: imageData.height, data: imageData.data },
      );
    } catch (e) {
      settle(resolve, null, true);
    }
  });
}

/**
 * On-device AI upscale (PC engine).
 *
 * @param {Blob} file input image file
 * @param {{ mode: 'ai'|'ai-plus', scale: number, quality: number,
 *           format: 'png'|'jpg'|'webp',
 *           onProgress:(pct:number, stage:string)=>void,
 *           ortLoader?: ()=>Promise<any>, fetchFn?: typeof fetch,
 *           workerFactory?: ()=>Worker, useWorker?: boolean }} opts
 * @returns {Promise<Blob>} upscaled blob
 */
export async function runLocalAiUpscale({ file, mode = 'ai', scale = 2, format = 'png', quality = 95, onProgress = () => {}, ortLoader = loadOrtFromCdn, fetchFn = fetch, modelFetchTimeoutMs = MODEL_FETCH_TIMEOUT_MS, workerFactory, useWorker = true } = {}) {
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
  // Worker first (F3): the session + tiled inference run off the main
  // thread, so a large image no longer freezes the tab. ortLoader /
  // fetchFn are main-thread injections for tests — the worker loads
  // its own ort (importScripts, UMD) and uses its own global fetch,
  // so they only apply to the fallback below. A null return means
  // the transport failed; a 'cancelled' rejection propagates (Stop).
  let inferred = null;
  if (useWorker !== false) {
    inferred = await runInferenceViaWorker({
      imageData: aiInput, modelKey, onProgress, workerFactory,
    });
  }
  if (!inferred) {
    // Fallback — no Worker in this runtime, or the transport failed
    // (blocked importScripts, worker posted nothing in time, …). Same
    // code, same caps, same model — on the main thread, so a large
    // image can still freeze the tab the old way. This is the
    // degraded path, not the default.
    const { session, inputName, outputName, ort, tile } = await ensureSession(
      (p, kind) => onProgress(p * 0.9, kind === 'cached' ? 'Model already on this device…' : 'Downloading AI model…'),
      () => {},
      modelKey,
      ortLoader,
      fetchFn,
      modelFetchTimeoutMs,
    );
    inferred = await inferTiled(session, ort, aiInput, inputName, outputName, (p) =>
      onProgress(Math.min(90, 2 + p * 0.88), 'Running AI inference…'),
    tile);
  }
  // inferTiled returns plain pixels (no ImageData — see its header
  // note); wrap them for putImageData below.
  aiIm = new ImageData(inferred.data, inferred.width, inferred.height);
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

// Stop during a model download (E7): terminates the shared worker at
// once (an in-flight worker run rejects with code 'cancelled') and
// aborts an in-flight main-thread model fetch (which rejects with
// code 'cancelled' instead of waiting for the 120 s timeout). Safe to
// call when nothing is running — both halves no-op. The page's Stop
// calls this in addition to setting its cancelled flag, because a
// fully stalled download posts no progress for the flag to be checked
// against.
export function cancelLocalAiUpscale() {
  killSharedWorker();
  cancelModelDownload();
}

// Test-only: drop cached sessions (a failed download must be retriable,
// and tests must not leak a fake session into the next test). Also
// terminates the shared worker, so a fake worker from one test never
// answers a run in the next.
export function __resetLocalAiSessionsForTests() {
  __resetLocalAiCoreForTests();
  killSharedWorker();
}
