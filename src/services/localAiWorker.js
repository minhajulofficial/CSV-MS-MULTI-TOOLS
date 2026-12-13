// On-device AI inference — the WORKER side (see localAiUpscale.js, F3).
//
// This file runs in a dedicated Web Worker, never on the main thread.
// It is loaded by localAiUpscale.js with the standard CRA
// (react-scripts 5 / webpack 5) pattern
//   new Worker(new URL('./localAiWorker.js', import.meta.url))
// so webpack bundles it (with its imports below) into a separate
// chunk — no build-config change, no new dependency.
//
// Why a worker at all: one WASM tile of a 1.2 MP image blocks the
// main thread for ~25 s of synchronous compute, so a full run froze
// the tab for ~9 minutes (Stop unclickable) and a 51-image batch
// killed the tab. The session + tiled inference live here; the page
// only decodes the input and encodes the output.
//
// The worker runs the SAME code as the main-thread fallback
// (ensureSession / inferTiled from localAiCore.js — this module is
// bundled into the worker chunk, so its session cache lives in the
// worker). The one thing that differs is how onnxruntime-web loads:
// a classic worker cannot import() the ESM bundle, so the UMD build
// (ORT_UMD_URL) is loaded with importScripts. Model caching still
// uses CacheStorage (workers have it).
//
// Protocol (postMessage both ways, plain objects):
//   main -> worker  { type: 'run', modelKey, width, height, data }
//                   data is the composited RGB ImageData pixels
//                   (Uint8ClampedArray, structured-cloned in).
//                   { type: 'cancel' } sets the between-tiles flag.
//   worker -> main  { type: 'ready' }            posted at load.
//                   { type: 'progress', phase: 'download'|'inference', pct }
//                   { type: 'done', width, height, data }
//                   data is the 4x RGBA pixels, TRANSFERRED back.
//                   { type: 'cancelled' }        the run was cancelled.
//                   { type: 'transport-error', message }
//                     onnxruntime-web could not load in this worker
//                     (CSP, blocked importScripts, …) — the main
//                     thread falls back to the main-thread path.
//                   { type: 'error', message }   model / session /
//                     tile failure — surfaced, not retried.
//
// Stop is terminate() from the main thread (instant). The 'cancel'
// flag + the throw in the tile callback below is the fallback for a
// 'cancel' message: the setTimeout(0) yield between tiles in
// inferTiled lets that message be processed mid-run.

import {
  ensureSession,
  inferTiled,
  MODEL_FETCH_TIMEOUT_MS,
  ORT_UMD_URL,
} from './localAiCore';

// `self` is the worker scope here (this file only ever runs in a
// worker); the react-app rule restricts it because in a window
// context it aliases window — hence the single disable below, and
// every later use goes through workerScope.
// eslint-disable-next-line no-restricted-globals
const workerScope = self;

let ortPromise = null;
let cancelled = false;

function loadOrtInWorker() {
  if (!ortPromise) {
    ortPromise = (async () => {
      if (typeof workerScope.ort === 'undefined') {
        // UMD build: a classic worker's importScripts executes it in
        // the worker's global scope, defining workerScope.ort. jsdelivr
        // serves it with CORS headers; the main thread already loads
        // the same CDN, so a CSP that allows it there allows it here.
        workerScope.importScripts(ORT_UMD_URL);
      }
      const ort = workerScope.ort;
      if (!ort || !ort.InferenceSession) {
        throw new Error('onnxruntime-web did not define workerScope.ort after importScripts.');
      }
      return ort;
    })();
  }
  return ortPromise;
}

// Posted at load, before any run can be answered: the main thread
// waits for this (bounded) instead of hanging on a worker that never
// loaded.
workerScope.postMessage({ type: 'ready' });

workerScope.onmessage = async (event) => {
  const msg = (event && event.data) || {};
  if (msg.type === 'cancel') {
    cancelled = true;
    return;
  }
  if (msg.type !== 'run') return;
  cancelled = false;
  const imageData = { data: msg.data, width: msg.width, height: msg.height };
  const modelKey = msg.modelKey || 'ai';

  let ort;
  try {
    ort = await loadOrtInWorker();
  } catch (err) {
    workerScope.postMessage({
      type: 'transport-error',
      message: `Could not load onnxruntime-web in the worker: ${err?.message || err}`,
    });
    return;
  }

  const postProgress = (phase, pct) => {
    if (!cancelled) workerScope.postMessage({ type: 'progress', phase, pct });
  };
  try {
    const { session, inputName, outputName, tile } = await ensureSession(
      (p, kind) => postProgress(kind === 'cached' ? 'cached' : 'download', p),
      () => {},
      modelKey,
      async () => ort,
      fetch,
      MODEL_FETCH_TIMEOUT_MS,
    );
    postProgress('inference', 0);
    const out = await inferTiled(session, ort, imageData, inputName, outputName, (p) => {
      // Between-tiles cancel (fallback — the main thread normally
      // terminates the worker outright, which is instant).
      if (cancelled) {
        const err = new Error('Cancelled.');
        err.code = 'cancelled';
        throw err;
      }
      postProgress('inference', p);
    }, tile);
    if (cancelled) {
      workerScope.postMessage({ type: 'cancelled' });
      return;
    }
    // Transfer the output buffer back: it is garbage in the worker
    // once posted, and the 4x pixels are the biggest object in the
    // run (a clone would double memory briefly).
    workerScope.postMessage(
      { type: 'done', width: out.width, height: out.height, data: out.data },
      [out.data.buffer],
    );
  } catch (err) {
    if (err && err.code === 'cancelled') {
      workerScope.postMessage({ type: 'cancelled' });
      return;
    }
    workerScope.postMessage({ type: 'error', message: err?.message || String(err) });
  }
};
