// Magic Layer Pro — inpaint worker (FREE mode, OpenCV.js side).
//
// Runs in a dedicated Web Worker, never on the main thread: Telea
// inpainting is single-threaded and blocks for seconds on large masks.
// Loaded by svgVectorizerService.js with the standard CRA
// (react-scripts 5 / webpack 5) pattern
//   new Worker(new URL('./svgVectorizerInpaintWorker.js', import.meta.url))
// so webpack bundles it (with its imports below) into a separate
// chunk — no build-config change, no new dependency.
//
// OpenCV.js itself is NOT bundled: a classic worker cannot import() the
// ESM bundle, so the UMD build is loaded by loadCvFromCandidates
// (svgVectorizerCv.js): fetch (bounded per candidate) + importScripts
// on a blob URL, trying the site's own copy first, then jsDelivr, then
// unpkg (reliability round 2026-12-06 — jsDelivr alone never finished
// loading on the user's connection, 90 s timeout, three times). The
// build DOES include the photo module — proven by the fix round's
// real-browser smoke test (2026-12-05, headless Chrome, the jsDelivr
// URL): typeof cv.inpaint is "undefined" immediately after load and
// "function" ~200 ms later, INPAINT_TELEA === 1, and a real cv.inpaint
// call succeeds in both the window and a worker. The worker therefore
// WAITS for runtime init (waitForCvReady) before asserting — asserting
// immediately was the 2026-12-05 live failure.
//
// Protocol (postMessage both ways, plain objects):
//   main -> worker  { type: 'prepare', id, width, height, data, scale }
//                     data is RGBA pixels (Uint8ClampedArray).
//                   { type: 'analyze', id, width, height, data, boxes, cfg }
//                     boxes: [{ poly, text, score }] in OCR order.
//                   { type: 'cancel' } sets the between-boxes flag.
//   worker -> main  { type: 'ready' }            posted once OpenCV.js
//                     loaded AND the inpaint assertion passed.
//                   { type: 'load-progress', label }
//                     posted per load attempt (which source is tried).
//                   { type: 'load-error', message }
//                     OpenCV.js could not load, or cv.inpaint is missing
//                     (build without the photo module).
//                   { type: 'prepared', id, width, height, data }
//                   { type: 'analyzed', id, width, height, data, items }
//                     data is the cleaned RGBA pixels, TRANSFERRED back.
//                   { type: 'error', id, message }

import { prepareForOcr, analyzeAndClean, loadCvFromCandidates, OPENCV_CANDIDATES } from './svgVectorizerCv.js';

// `self` is the worker scope here (this file only ever runs in a
// worker); the react-app rule restricts it because in a window
// context it aliases window — hence the single disable below, and
// every later use goes through workerScope.
// eslint-disable-next-line no-restricted-globals
const workerScope = self;

let cancelled = false;
let cvPromise = null;

function loadCvInWorker() {
  if (!cvPromise) {
    // loadCvFromCandidates resolves to undefined, NEVER to the cv
    // Module (see svgVectorizerCv.js: the Emscripten Module is
    // thenable, so awaiting a promise that resolves TO it deadlocks
    // in a microtask loop). Read the Module from the worker scope
    // AFTER awaiting — never `return cv` here and never
    // `const cv = await loadCvInWorker()` at the call site (the HEAD
    // code did both, which is why FREE mode never posted 'ready' once
    // OpenCV.js had loaded: the main thread's timeout then fired).
    cvPromise = loadCvFromCandidates(OPENCV_CANDIDATES, {
      importScripts: (url) => workerScope.importScripts(url),
      getCv: () => workerScope.cv,
      onProgress: (label) => workerScope.postMessage({ type: 'load-progress', label }),
    });
  }
  return cvPromise;
}

// Load eagerly: the main thread waits for 'ready' (bounded) instead of
// hanging on a worker that never loaded.
loadCvInWorker()
  .then(() => workerScope.postMessage({ type: 'ready' }))
  .catch((e) => workerScope.postMessage({ type: 'load-error', message: e && e.message ? e.message : String(e) }));

workerScope.onmessage = async (event) => {
  const msg = (event && event.data) || {};
  if (msg.type === 'cancel') {
    cancelled = true;
    return;
  }
  if (msg.type !== 'prepare' && msg.type !== 'analyze') return;
  const id = msg.id;
  try {
    // Read the Module from the worker scope AFTER awaiting the load —
    // never `const cv = await loadCvInWorker()`: loadCvInWorker's
    // promise resolves to undefined, and awaiting a promise that
    // resolves TO the thenable Emscripten Module deadlocks (see
    // loadCvInWorker above; the HEAD code did exactly that).
    await loadCvInWorker();
    const cv = workerScope.cv;
    const image = { width: msg.width, height: msg.height, data: msg.data };
    if (msg.type === 'prepare') {
      cancelled = false;
      const out = prepareForOcr(cv, image, msg.scale || 1.5);
      workerScope.postMessage(
        { type: 'prepared', id, width: out.width, height: out.height, data: out.data },
        [out.data.buffer],
      );
      return;
    }
    cancelled = false;
    const out = analyzeAndClean(cv, image, msg.boxes || [], msg.cfg || {}, () => cancelled);
    workerScope.postMessage(
      { type: 'analyzed', id, width: out.cleaned.width, height: out.cleaned.height, data: out.cleaned.data, items: out.items },
      [out.cleaned.data.buffer],
    );
  } catch (e) {
    workerScope.postMessage({ type: 'error', id, message: e && e.message ? e.message : String(e) });
  }
};
