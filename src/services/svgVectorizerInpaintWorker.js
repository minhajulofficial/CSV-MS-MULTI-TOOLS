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
// ESM bundle, so the UMD build is loaded with importScripts from the
// pinned jsDelivr URL (verified 2026-12-05: @techstark/opencv-js
// 4.12.0-release.1). The build DOES include the photo module — proven
// by the fix round's real-browser smoke test (2026-12-05, headless
// Chrome, this exact URL): typeof cv.inpaint is "undefined" immediately
// after load and "function" ~200 ms later, INPAINT_TELEA === 1, and a
// real cv.inpaint call succeeds in both the window and a worker. The
// worker therefore WAITS for runtime init (waitForCvReady) before
// asserting — asserting immediately was the 2026-12-05 live failure.
//
// Protocol (postMessage both ways, plain objects):
//   main -> worker  { type: 'prepare', id, width, height, data, scale }
//                     data is RGBA pixels (Uint8ClampedArray).
//                   { type: 'analyze', id, width, height, data, boxes, cfg }
//                     boxes: [{ poly, text, score }] in OCR order.
//                   { type: 'cancel' } sets the between-boxes flag.
//   worker -> main  { type: 'ready' }            posted once OpenCV.js
//                     loaded AND the inpaint assertion passed.
//                   { type: 'load-error', message }
//                     OpenCV.js could not load, or cv.inpaint is missing
//                     (build without the photo module).
//                   { type: 'prepared', id, width, height, data }
//                   { type: 'analyzed', id, width, height, data, items }
//                     data is the cleaned RGBA pixels, TRANSFERRED back.
//                   { type: 'error', id, message }

import { prepareForOcr, analyzeAndClean, assertCvAvailable, waitForCvReady } from './svgVectorizerCv.js';

const OPENCV_URL =
  'https://cdn.jsdelivr.net/npm/@techstark/opencv-js@4.12.0-release.1/dist/opencv.js';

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
    cvPromise = (async () => {
      if (typeof workerScope.cv === 'undefined') {
        // UMD build: a classic worker's importScripts executes it in
        // the worker's global scope, defining workerScope.cv.
        workerScope.importScripts(OPENCV_URL);
      }
      const cv = workerScope.cv;
      if (!cv) throw new Error('OpenCV.js did not define cv after importScripts.');
      // The photo module must be present — a minimal/custom build can
      // exclude it, and inpaint would then fail silently later.
      // WAIT for the WASM runtime to initialise FIRST: the UMD script
      // defines `cv` synchronously, but inpaint/Mat are only attached
      // ~200 ms later. Asserting immediately after importScripts
      // ALWAYS reported the photo module as missing — the exact live
      // failure of 2026-12-05 ("inpaint is unavailable (this build has
      // no photo module)", reproduced twice incl. after reload), even
      // though the build DOES have it (proven by the fix round's
      // real-browser smoke test on this exact URL). waitForCvReady
      // polls until the API appears (max 30 s) and only then asserts.
      await waitForCvReady(cv);
      assertCvAvailable(cv);
      return cv;
    })();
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
    const cv = await loadCvInWorker();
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
