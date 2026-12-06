// Magic Layer Pro — OpenCV-dependent FREE-mode pipeline.
//
// Port of core.py §1.3/§1.5-§1.9 (INTER_CUBIC upscale, ring sampling,
// foreground colour, bold contours, mask dilation, Telea inpaint +
// Gaussian smoothing blend). Every function takes the OpenCV namespace
// `cv` as its first argument so the same code runs in the inpaint worker
// (real OpenCV.js from CDN) and in Node tests (real @techstark/opencv-js).
//
// Images are plain { width, height, data: Uint8ClampedArray } RGBA.
// All colour maths is done in RGB space (the browser decodes to RGBA);
// the Python code works in BGR — medians/distances are identical, only
// the final hex formatting reverses channels, and that lives in
// svgVectorizerFree.rgbToHex.

import { median, percentileLinear } from './svgVectorizerFree.js';

/** Startup assertion — the shipped OpenCV.js build MUST include the photo module. */
export function assertCvAvailable(cv) {
  if (!cv || typeof cv.inpaint !== 'function' || cv.INPAINT_TELEA !== 1) {
    throw new Error(
      'OpenCV.js inpaint is unavailable (this build has no photo module). ' +
        'Reload the page — if it persists, the FREE mode cannot run in this browser.',
    );
  }
}

/**
 * Wait until the OpenCV.js WASM runtime has initialised and the photo
 * module is attached, then return cv.
 *
 * WHY THIS EXISTS (live failure 2026-12-05): the UMD script defines
 * `cv` synchronously, but the API functions (inpaint, Mat, ...) are
 * only attached once the WASM runtime initialises — ~200 ms AFTER the
 * script executes. The inpaint worker used to assert immediately after
 * importScripts, so it ALWAYS threw "inpaint is unavailable (this
 * build has no photo module)" even though the build DOES have the photo
 * module. The fix round's real-browser smoke test proved it: on the
 * exact production URL, `typeof cv.inpaint` is "undefined" right after
 * load and "function" ~200 ms later, and a real cv.inpaint call then
 * succeeds (window + worker, both candidate URLs).
 *
 * Polling is deliberate: it is race-free (works whether init already
 * happened or happens later), unlike onRuntimeInitialized, which never
 * fires if it is assigned after init — and unlike awaiting the Module,
 * which never settles (the Module is thenable; see the cv test header).
 *
 * Resolves to `undefined` ON PURPOSE — never to the cv Module itself.
 * Awaiting a promise that resolves to the Emscripten Module hangs
 * forever: the await machinery calls Module.then, which calls the
 * resolve callback with the Module again, which calls Module.then
 * again — an infinite microtask loop that also starves timers (caught
 * by the fix round's CPU profile: Module.then hot + a promise-hook
 * storm, the cv test spinning for 13+ min). Callers must use the `cv`
 * they already hold; this function only waits.
 * Throws the same "no photo module" error as assertCvAvailable if the
 * API never appears within `timeoutMs` (default 30 s).
 */
export async function waitForCvReady(cv, timeoutMs) {
  const timeout = timeoutMs == null ? 30000 : timeoutMs;
  const deadline = Date.now() + timeout;
  let lastError = null;
  while (Date.now() <= deadline) {
    try {
      assertCvAvailable(cv);
      return;
    } catch (e) {
      lastError = e;
    }
    await new Promise((resolve) => setTimeout(resolve, 50));
  }
  throw (
    lastError ||
    new Error(
      'OpenCV.js inpaint is unavailable (this build has no photo module). ' +
        'Reload the page — if it persists, the FREE mode cannot run in this browser.',
    )
  );
}

/**
 * OpenCV.js load candidates (reliability round 2026-12-06).
 *
 * Live 2026-12-06: jsDelivr never finished loading on the user's
 * connection (90 s timeout, three times on the device browser and
 * once in the cloud browser) although the same URL loaded in live
 * check #1 — a single CDN is a single point of failure. The loader
 * now tries, in order: the site's own copy (same origin, fastest
 * once the user has uploaded it — see REPORT §3), jsDelivr (the
 * pinned URL), unpkg (the same npm package from a second CDN).
 *
 * The @techstark 4.12.0-release.1 UMD build embeds its WASM as a
 * base64 data URI INSIDE opencv.js (verified in the installed
 * package: wasmBinaryFile is a data: URI, and dist/ contains no
 * .wasm file) — so there is no separate wasm file to locate: any
 * mirror of the same opencv.js file works as-is, and self-hosting
 * needs exactly one file (public/opencv/opencv.js).
 */
export const OPENCV_CANDIDATES = [
  { label: 'this site', scriptUrl: '/opencv/opencv.js' },
  {
    label: 'jsDelivr',
    scriptUrl: 'https://cdn.jsdelivr.net/npm/@techstark/opencv-js@4.12.0-release.1/dist/opencv.js',
  },
  {
    label: 'unpkg',
    scriptUrl: 'https://unpkg.com/@techstark/opencv-js@4.12.0-release.1/dist/opencv.js',
  },
];

/** Per-candidate download budget: a stalled CDN must not eat the whole run. */
export const OPENCV_CANDIDATE_TIMEOUT_MS = 60000;

/**
 * Fetch a URL's text with a hard timeout (AbortController).
 * Throws on timeout, network error, or HTTP error.
 */
export async function fetchTextWithTimeout(url, timeoutMs, fetchImpl) {
  const doFetch = fetchImpl || fetch;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await doFetch(url, { signal: controller.signal });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return await res.text();
  } catch (e) {
    if (e && e.name === 'AbortError') throw new Error(`Timed out after ${Math.round(timeoutMs / 1000)} s`);
    throw e;
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Load OpenCV.js from the first candidate that works.
 *
 * hooks: { importScripts, getCv, onProgress, fetchImpl, createObjectUrl, revokeObjectUrl }
 *   - importScripts(url): loads a script URL into the global scope (required).
 *   - getCv(): returns the cv namespace once defined, undefined before.
 *   - onProgress(label): called with a human-readable label per attempt.
 *   - fetchImpl: fetch-compatible function (defaults to global fetch).
 *   - createObjectUrl/revokeObjectUrl: default to URL.createObjectURL/revokeObjectURL.
 *
 * The script is downloaded with fetch (bounded per candidate) and then
 * executed via importScripts on a blob URL — importScripts alone has NO
 * timeout, so a stalled CDN used to hang the worker until the
 * main-thread 90 s timeout killed the whole load (live 2026-12-06).
 * A candidate that answers HTML (the site's SPA fallback for a missing
 * /opencv/opencv.js) is treated as missing, not as a script.
 * A candidate whose script executed far enough to define cv but never
 * initialised is a build problem, not a CDN problem — the loop stops
 * there instead of trying further candidates.
 *
 * Resolves to `undefined`, NEVER to the cv Module — callers read the
 * Module via hooks.getCv() AFTER awaiting. The Emscripten Module is
 * thenable (the @techstark build defines Module.then = func => {
 * if (calledRun) func(Module) ... }), so awaiting a promise that
 * resolves TO the Module assimilates forever in a microtask loop
 * (~100% CPU, no further messages, timers starved) — the exact live
 * 2026-12-06 FREE failure ("took too long to load (90 s)" although
 * the load itself finished in ~2 s), and the same trap the fix round
 * already hit in waitForCvReady (which resolves undefined for this
 * reason). Proven in Node: `await Promise.resolve(Module)` hangs
 * (killed by timeout 5); `await Promise.resolve(undefined)` resolves
 * instantly. The HEAD worker had the same latent bug: its
 * loadCvInWorker returned cv and onmessage did
 * `const cv = await loadCvInWorker()`.
 */
export async function loadCvFromCandidates(candidates, hooks) {
  const h = hooks || {};
  const importScriptsFn = h.importScripts;
  if (typeof importScriptsFn !== 'function') {
    throw new Error('loadCvFromCandidates needs hooks.importScripts.');
  }
  const getCv = h.getCv || (() => undefined);
  const onProgress = h.onProgress || (() => {});
  const createObjectUrl = h.createObjectUrl || ((blob) => URL.createObjectURL(blob));
  const revokeObjectUrl = h.revokeObjectUrl || ((url) => URL.revokeObjectURL(url));
  const errors = [];
  for (const candidate of candidates || []) {
    try {
      onProgress(`Loading OpenCV.js from ${candidate.label}…`);
      const text = await fetchTextWithTimeout(candidate.scriptUrl, OPENCV_CANDIDATE_TIMEOUT_MS, h.fetchImpl);
      // The site's SPA fallback answers unknown paths with index.html
      // (HTTP 200, text/html) — that is not a script.
      const head = text.slice(0, 2048);
      if (/<!doctype html/i.test(head) || /<\s*html[\s>]/i.test(head)) {
        throw new Error('Not found (the server answered with an HTML page).');
      }
      const blobUrl = createObjectUrl(new Blob([text], { type: 'text/javascript' }));
      try {
        importScriptsFn(blobUrl);
      } finally {
        revokeObjectUrl(blobUrl);
      }
      const cv = getCv();
      if (!cv) throw new Error('OpenCV.js did not define cv after importScripts.');
      await waitForCvReady(cv);
      assertCvAvailable(cv);
      // Resolve to undefined, NEVER to cv — see the JSDoc above
      // (the Emscripten Module is thenable; awaiting it deadlocks).
      return;
    } catch (e) {
      errors.push(`${candidate.label}: ${e.message || String(e)}`);
      // A script that executed far enough to define cv would fight a
      // second copy — stop trying further candidates.
      if (typeof getCv() !== 'undefined') {
        throw new Error(
          `OpenCV.js started from ${candidate.label} but did not initialise: ${e.message || String(e)}`,
        );
      }
    }
  }
  throw new Error(`OpenCV.js could not be loaded from any source. Tried: ${errors.join(' | ')}`);
}

function deleteAll(mats) {
  for (const m of mats) {
    try {
      if (m && typeof m.delete === 'function') m.delete();
    } catch {
      // best effort — a double delete must never mask the real result
    }
  }
}

/**
 * Guard: the pixel buffer must belong to the declared dimensions.
 *
 * WHY THIS EXISTS (live failure 2026-12-06, "offset is out of bounds"):
 * vectorizeFree's analyze call sent the 1.5x-UPSCALED pixels with the
 * ORIGINAL width/height, and cv.matFromImageData does
 * mat.data.set(imageData.data) — a TypedArray.set whose source is
 * longer than the target throws RangeError "offset is out of bounds",
 * with nothing in the message saying which side mismatched. The guard
 * fails first, with the expected vs actual lengths, so a future
 * mismatch is diagnosable instead of cryptic. It is checked in both
 * matFromImageData callers (prepareForOcr, analyzeAndClean).
 */
export function assertImageDataMatches(image, where) {
  const expected = image.width * image.height * 4;
  const actual = image.data ? image.data.length : 0;
  if (actual !== expected) {
    throw new Error(
      `${where}: image data length ${actual} does not match ${image.width}x${image.height}x4 (${expected}) — the pixels and dimensions are from different images.`,
    );
  }
}

/**
 * Upscale an RGBA image by `scale` with INTER_CUBIC (core.py run_ocr).
 * Returns a new { width, height, data } RGBA image.
 */
export function prepareForOcr(cv, image, scale) {
  assertImageDataMatches(image, 'prepareForOcr');
  const src = cv.matFromImageData(image);
  const dst = new cv.Mat();
  try {
    cv.resize(src, dst, new cv.Size(0, 0), scale, scale, cv.INTER_CUBIC);
    return {
      width: dst.cols,
      height: dst.rows,
      data: new Uint8ClampedArray(dst.data),
    };
  } finally {
    deleteAll([src, dst]);
  }
}

/** Per-channel median of an array of [r, g, b] triples. */
function medianColor(pixels) {
  if (!pixels.length) return [0, 0, 0];
  return [
    median(pixels.map((p) => p[0])),
    median(pixels.map((p) => p[1])),
    median(pixels.map((p) => p[2])),
  ];
}

/** Ring kernel size: k = max(3, int(min(w,h)*0.25)|1) — forced odd. */
export function ringKernelSize(w, h) {
  return Math.max(3, (Math.floor(Math.min(w, h) * 0.25) | 1));
}

/** Mask dilation: grow = max(7, int(bh*0.34))|1 — forced odd. */
export function maskGrowSize(bh) {
  return Math.max(7, (Math.floor(bh * 0.34) | 1));
}

/**
 * Analyse one OCR box on the crop and return { bg, textColor, bold }.
 * `cropData` is the crop's RGBA bytes (contiguous, cropW x cropH),
 * `localPoly` the polygon in crop coordinates (4x2 ints),
 * `boxW/boxH` the bounding-rect width/height.
 * Returns null when the box must be silently skipped (core.py: empty
 * crop, no inside pixels, fewer than 4 foreground pixels).
 */
export function analyzeBoxPixels(cv, cropData, cropW, cropH, localPoly, boxW, boxH) {
  const toDelete = [];
  try {
    // inner mask: filled polygon, 255 inside.
    const inner = cv.Mat.zeros(cropH, cropW, cv.CV_8UC1);
    toDelete.push(inner);
    const pts = cv.matFromArray(4, 2, cv.CV_32SC1, localPoly.flat());
    toDelete.push(pts);
    const ptsVec = new cv.MatVector();
    toDelete.push(ptsVec);
    ptsVec.push_back(pts);
    cv.fillPoly(inner, ptsVec, new cv.Scalar(255));

    // ring = dilate(inner, kxk ones) minus dilate(inner, 3x3 ones).
    const k = ringKernelSize(boxW, boxH);
    const dilK = new cv.Mat();
    const dil3 = new cv.Mat();
    const notDil3 = new cv.Mat();
    const ring = new cv.Mat();
    toDelete.push(dilK, dil3, notDil3, ring);
    cv.dilate(inner, dilK, cv.Mat.ones(k, k, cv.CV_8U));
    cv.dilate(inner, dil3, cv.Mat.ones(3, 3, cv.CV_8U));
    cv.bitwise_not(dil3, notDil3);
    cv.bitwise_and(dilK, notDil3, ring);

    const innerData = new Uint8Array(inner.data);
    const ringData = new Uint8Array(ring.data);
    const readPixel = (i) => [cropData[i * 4], cropData[i * 4 + 1], cropData[i * 4 + 2]];

    // Background: per-channel median of the ring pixels; fallbacks in
    // order: ring -> crop outside the polygon -> whole crop.
    let bgPixels = [];
    for (let i = 0; i < ringData.length; i++) if (ringData[i] > 0) bgPixels.push(readPixel(i));
    if (!bgPixels.length) {
      for (let i = 0; i < innerData.length; i++) if (innerData[i] === 0) bgPixels.push(readPixel(i));
    }
    if (!bgPixels.length) {
      for (let i = 0; i < cropW * cropH; i++) bgPixels.push(readPixel(i));
    }
    if (!bgPixels.length) return null;
    const bg = medianColor(bgPixels);

    // L2 distance from bg over the crop; p95 over inside pixels.
    const dists = new Float32Array(cropW * cropH);
    const insideIdx = [];
    for (let i = 0; i < cropW * cropH; i++) {
      const p = readPixel(i);
      const dr = p[0] - bg[0];
      const dg = p[1] - bg[1];
      const db = p[2] - bg[2];
      dists[i] = Math.sqrt(dr * dr + dg * dg + db * db);
      if (innerData[i] > 0) insideIdx.push(i);
    }
    if (!insideIdx.length) return null;
    const p95 = percentileLinear(insideIdx.map((i) => dists[i]), 95);
    const thr = Math.max(28.0, 0.45 * p95);
    const fgIdx = insideIdx.filter((i) => dists[i] > thr);
    if (fgIdx.length < 4) return null;
    const strongIdx = insideIdx.filter((i) => dists[i] >= 0.8 * p95);
    const sel = strongIdx.length >= 4 ? strongIdx : fgIdx;
    const textColor = medianColor(sel.map((i) => readPixel(i)));

    // Bold: stroke = 2*fgCount/total contour perimeter (RETR_LIST,
    // CHAIN_APPROX_NONE); density = stroke/box_h; bold = density > 0.095.
    // NOTE: the fg mask MUST be built with matFromArray. Writing through
    // `new Uint8Array(mat.data)` does NOT stick in this OpenCV.js build
    // — `new Uint8Array(view)` copies the view, so the Mat stays zeros,
    // findContours finds 0 contours, per = 0 and EVERYTHING reads bold
    // (stroke = 2*fgCount/1). Caught by the cv tests 2026-12-05: the
    // hollow-outline and regular-text cases both read bold=true until
    // this fix. (The same trap applies in the browser worker — same build.)
    const fgArr = new Uint8Array(cropW * cropH);
    for (const i of fgIdx) fgArr[i] = 255;
    const fgU8 = cv.matFromArray(cropH, cropW, cv.CV_8UC1, Array.from(fgArr));
    toDelete.push(fgU8);
    const contours = new cv.MatVector();
    const hierarchy = new cv.Mat();
    toDelete.push(contours, hierarchy);
    cv.findContours(fgU8, contours, hierarchy, cv.RETR_LIST, cv.CHAIN_APPROX_NONE);
    let per = 0;
    for (let i = 0; i < contours.size(); i++) {
      const cnt = contours.get(i);
      per += cv.arcLength(cnt, true);
      cnt.delete();
    }
    const edgeH = Math.hypot(
      localPoly[2][0] - localPoly[1][0],
      localPoly[2][1] - localPoly[1][1],
    );
    // NOTE: core.py uses the RIGHT edge of the original polygon for
    // box_h; the crop-local polygon has the same edge lengths, so the
    // local computation is identical. (Named edgeH, not boxH: boxH is
    // already a parameter of this function, and redeclaring it throws
    // a TDZ ReferenceError — caught by the cv tests 2026-12-05.)
    const stroke = (2.0 * fgIdx.length) / Math.max(per, 1.0);
    const density = stroke / Math.max(edgeH, 1.0);
    const bold = density > 0.095;

    return {
      bg,
      textColor,
      bold,
      fgMask: { data: fgArr, width: cropW, height: cropH },
    };
  } finally {
    deleteAll(toDelete);
  }
}

/**
 * Full FREE-mode image pass (core.py process_image, OpenCV half):
 * per-box analysis + one combined inpaint + smoothing blend.
 *
 * boxes: [{ poly: [[x,y]x4] (original-image coords, floats),
 *            text, score }] in OCR order.
 * cfg: { inpaintRadius } (default 3).
 * isCancelled: optional () => boolean, checked between boxes.
 *
 * Returns { cleaned: { width, height, data }, items: [{ n, text, score,
 * bg, textColor, bold }] } — items only for surviving boxes, in OCR
 * order, keyed by their 1-based OCR ordinal n (ids keep gaps).
 */
export function analyzeAndClean(cv, image, boxes, cfg, isCancelled) {
  assertCvAvailable(cv);
  assertImageDataMatches(image, 'analyzeAndClean');
  const radius = (cfg && cfg.inpaintRadius) || 3;
  const { width: W, height: H } = image;
  const src = cv.matFromImageData(image);
  const toDelete = [src];
  try {
    const inpaintMask = cv.Mat.zeros(H, W, cv.CV_8UC1);
    toDelete.push(inpaintMask);
    const items = [];

    for (let bi = 0; bi < boxes.length; bi++) {
      if (isCancelled && isCancelled()) break;
      const box = boxes[bi];
      const n = bi + 1;
      const poly = box.poly.map((pt) => [Number(pt[0]), Number(pt[1])]);
      const polyI = poly.map((pt) => [Math.round(pt[0]), Math.round(pt[1])]);
      // boundingRect of the polygon (core.py cv2.boundingRect).
      const xs = polyI.map((p) => p[0]);
      const ys = polyI.map((p) => p[1]);
      const bx = Math.min(...xs);
      const by = Math.min(...ys);
      const bw = Math.max(...xs) - bx;
      const bh = Math.max(...ys) - by;
      const pad = 8;
      const x0 = Math.max(0, bx - pad);
      const y0 = Math.max(0, by - pad);
      const x1 = Math.min(W, bx + bw + pad);
      const y1 = Math.min(H, by + bh + pad);
      const cropW = x1 - x0;
      const cropH = y1 - y0;
      if (cropW <= 0 || cropH <= 0) continue;
      const local = polyI.map((p) => [p[0] - x0, p[1] - y0]);

      // Crop pixels. NOTE: do NOT use src.roi(...).clone() here — in
      // this OpenCV.js build the clone of a non-continuous ROI stays
      // non-continuous (step 4800, not cropW*4), so reading .data
      // linearly scrambles every row after the first (caught by the cv
      // tests 2026-12-05: mean abs diff 41.8, fgCount 10948 -> 3261,
      // every phrase read bold=false). Slice from image.data in JS
      // instead — the bytes are already here and the layout is exact.
      const cropData = new Uint8ClampedArray(cropW * cropH * 4);
      for (let y = 0; y < cropH; y++) {
        const s = ((y0 + y) * W + x0) * 4;
        cropData.set(image.data.subarray(s, s + cropW * 4), y * cropW * 4);
      }

      const analysis = analyzeBoxPixels(cv, cropData, cropW, cropH, local, bw, bh);
      if (!analysis) continue;
      items.push({
        n,
        text: box.text,
        score: box.score,
        bg: analysis.bg,
        textColor: analysis.textColor,
        bold: analysis.bold,
      });

      // Inpaint mask for this box: dilate fg (ellipse, grow) clipped to
      // the polygon dilated by grow+6; OR into the combined mask.
      const edgeBh = Math.hypot(poly[2][0] - poly[1][0], poly[2][1] - poly[1][1]);
      const grow = maskGrowSize(edgeBh);
      const fgFull = cv.Mat.zeros(H, W, cv.CV_8UC1);
      const fgCrop = cv.matFromArray(cropH, cropW, cv.CV_8UC1, Array.from(analysis.fgMask.data));
      fgCrop.copyTo(fgFull.roi(new cv.Rect(x0, y0, cropW, cropH)));
      fgCrop.delete();
      const m = new cv.Mat();
      const lim = cv.Mat.zeros(H, W, cv.CV_8UC1);
      const limDil = new cv.Mat();
      const pts = cv.matFromArray(4, 2, cv.CV_32SC1, polyI.flat());
      const ptsVec = new cv.MatVector();
      ptsVec.push_back(pts);
      cv.fillPoly(lim, ptsVec, new cv.Scalar(255));
      cv.dilate(fgFull, m, cv.getStructuringElement(cv.MORPH_ELLIPSE, new cv.Size(grow, grow)));
      cv.dilate(lim, limDil, cv.getStructuringElement(cv.MORPH_ELLIPSE, new cv.Size(grow + 6, grow + 6)));
      cv.bitwise_and(m, limDil, m);
      cv.bitwise_or(inpaintMask, m, inpaintMask);
      deleteAll([fgFull, m, lim, limDil, pts, ptsVec]);
    }

    if (cv.countNonZero(inpaintMask) === 0) {
      return { cleaned: { width: W, height: H, data: new Uint8ClampedArray(image.data) }, items };
    }

    // Telea inpaint (radius 3) on RGB, then the smoothing blend:
    // smooth = GaussianBlur(clean, sigma 3.0); soft = GaussianBlur(mask,
    // sigma 2.0)/255; clean = smooth*soft + clean*(1-soft).
    const rgb = new cv.Mat();
    const inpainted = new cv.Mat();
    const smooth = new cv.Mat();
    const softMask = new cv.Mat();
    toDelete.push(rgb, inpainted, smooth, softMask);
    cv.cvtColor(src, rgb, cv.COLOR_RGBA2RGB);
    cv.inpaint(rgb, inpaintMask, inpainted, radius, cv.INPAINT_TELEA);
    cv.GaussianBlur(inpainted, smooth, new cv.Size(0, 0), 3.0);
    cv.GaussianBlur(inpaintMask, softMask, new cv.Size(0, 0), 2.0);
    const rgbData = new Uint8Array(inpainted.data);
    const smoothData = new Uint8Array(smooth.data);
    const softData = new Uint8Array(softMask.data);
    const out = new Uint8ClampedArray(W * H * 4);
    for (let i = 0; i < W * H; i++) {
      const soft = softData[i] / 255.0;
      const o = i * 4;
      // NOTE: inpainted/smooth are CV_8UC3 (3 channels) — their pixel i
      // lives at index i*3, NOT i*4. Indexing them with the RGBA stride
      // o silently scrambles every pixel (greenish garbage + black
      // holes). Caught by the cv fixture test 2026-12-05: cleaned-vs-
      // gradient mean 58-108 with cleaned-vs-orig 75-139.
      const t = i * 3;
      out[o] = Math.round(smoothData[t] * soft + rgbData[t] * (1 - soft));
      out[o + 1] = Math.round(smoothData[t + 1] * soft + rgbData[t + 1] * (1 - soft));
      out[o + 2] = Math.round(smoothData[t + 2] * soft + rgbData[t + 2] * (1 - soft));
      out[o + 3] = image.data[o + 3];
    }
    return { cleaned: { width: W, height: H, data: out }, items };
  } finally {
    deleteAll(toDelete);
  }
}
