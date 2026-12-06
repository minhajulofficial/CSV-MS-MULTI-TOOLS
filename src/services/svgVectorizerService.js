// Magic Layer Pro — orchestration service (browser-only).
//
// Wires the pure engines (svgVectorizerFree / svgVectorizerCv /
// svgVectorizerAi) to the browser: CDN loading, the inpaint worker,
// Tesseract.js OCR, canvas font measuring, image decode/encode and the
// AI rebuild flow via the site's existing vision path (runVisionAi).
//
// No server round-trip for the image in either mode:
//   FREE — Tesseract.js (jsDelivr) + OpenCV.js (jsDelivr) run locally.
//   AI  — the image goes only to the user's own AI provider keys through
//         runVisionAi (same path as the Metadata Generator).
//
// CDN pins (verified 2026-12-05):
//   Tesseract.js 5.1.1 UMD + worker, eng traineddata via
//   @tesseract.js-data/eng@1.0.0 (jsDelivr mirror, one less origin).
//   OpenCV.js 4.12.0-release.1 (@techstark/opencv-js, in the worker).
//   Arimo 400/700 woff2 (@fontsource/arimo@5.3.0) — metric-compatible
//   with Liberation Sans / Arial, used for deterministic font measuring.

import { runVisionAi } from './aiApi.js';
import {
  SVG_VECTORIZER_CFG,
  TESSERACT_MIN_CONFIDENCE,
  buildFreeTextItem,
  buildFreeSvg,
  buildReviewCsv,
  buildErrorsCsv,
  buildSelfTestAssertions,
  makeSelfTestGradient,
  SELF_TEST_PHRASES,
  reviewFlags,
  ACCEPTED_EXTENSIONS,
} from './svgVectorizerFree.js';
import { svgToVector } from '../tools/stock/svgConverter.js';
import {
  rebuildDesignFlow,
  RebuildStoppedError,
  assembleRebuildSvg,
  layoutToReviewItems,
  applyTextCorrections,
  parseAiJson,
  sectionCropSize,
  layoutNeedsOcrCheck,
  detectLayoutDefects,
  repairRebuildLayout,
  applyPhotoCleaningFallback,
} from './svgVectorizerAi.js';

export { RebuildStoppedError, assembleRebuildSvg, layoutToReviewItems, applyTextCorrections };

export const TESSERACT_UMD_URL = 'https://cdn.jsdelivr.net/npm/tesseract.js@5.1.1/dist/tesseract.min.js';
export const TESSERACT_LANG_PATH = 'https://cdn.jsdelivr.net/npm/@tesseract.js-data/eng@1.0.0/4.0.0/';
export const ARIMO_FONTS = {
  400: 'https://cdn.jsdelivr.net/npm/@fontsource/arimo@5.3.0/files/arimo-latin-400-normal.woff2',
  700: 'https://cdn.jsdelivr.net/npm/@fontsource/arimo@5.3.0/files/arimo-latin-700-normal.woff2',
};

/** Largest decoded image (decode-time downscale guard, like the 40 MP cap on the upscaler). */
export const MAX_DECODE_PIXELS = 40_000_000;

const AI_FULL_MAX_DIM = 1536;
const PHOTO_MAX_DIM = 2048;

// ---------------------------------------------------------------------------
// Small helpers
// ---------------------------------------------------------------------------

function loadScriptOnce(url) {
  return new Promise((resolve, reject) => {
    if (document.querySelector(`script[data-svg-vectorizer-src="${url}"]`)) return resolve();
    const script = document.createElement('script');
    script.src = url;
    script.async = true;
    script.dataset.svgVectorizerSrc = url;
    script.onload = () => resolve();
    script.onerror = () => reject(new Error(`Could not load ${url} — check your connection and reload.`));
    document.head.appendChild(script);
  });
}

export function blobToBase64(blob) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = String(reader.result || '');
      resolve(result.includes(',') ? result.split(',')[1] : result);
    };
    reader.onerror = () => reject(new Error('Could not read the image.'));
    reader.readAsDataURL(blob);
  });
}

function downloadText(filename, text, mime) {
  const blob = new Blob([text], { type: mime || 'text/plain;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}

export function downloadSvg(filename, svgText) {
  downloadText(filename, svgText, 'image/svg+xml;charset=utf-8');
}

export function downloadReviewCsv(filename, rows) {
  downloadText(filename, buildReviewCsv(rows), 'text/csv;charset=utf-8');
}

export function downloadErrorsCsv(filename, rows) {
  downloadText(filename, buildErrorsCsv(rows), 'text/csv;charset=utf-8');
}

export function isAcceptedImageFile(file) {
  if (!file || !file.name) return false;
  const lower = file.name.toLowerCase();
  return ACCEPTED_EXTENSIONS.some((ext) => lower.endsWith(ext));
}

export function baseNameNoExt(fileName) {
  return String(fileName || 'image').replace(/\.[^.]+$/, '') || 'image';
}

// ---------------------------------------------------------------------------
// Canvas decode / encode
// ---------------------------------------------------------------------------

function decodeToCanvas(source) {
  // source: File | Blob | HTMLCanvasElement
  return new Promise((resolve, reject) => {
    if (source instanceof HTMLCanvasElement) return resolve(source);
    const url = URL.createObjectURL(source);
    const img = new Image();
    img.onload = () => {
      try {
        const scale = Math.min(1, Math.sqrt(MAX_DECODE_PIXELS / (img.naturalWidth * img.naturalHeight)));
        const w = Math.max(1, Math.round(img.naturalWidth * scale));
        const h = Math.max(1, Math.round(img.naturalHeight * scale));
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        ctx.drawImage(img, 0, 0, w, h);
        URL.revokeObjectURL(url);
        resolve(canvas);
      } catch (e) {
        URL.revokeObjectURL(url);
        reject(e);
      }
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error('Could not decode the image. Try a JPG or PNG file.'));
    };
    img.src = url;
  });
}

export function canvasToImageData(canvas) {
  const ctx = canvas.getContext('2d');
  const data = ctx.getImageData(0, 0, canvas.width, canvas.height);
  return { width: canvas.width, height: canvas.height, data: data.data };
}

export function imageDataToDataUrl(image, format, quality) {
  const canvas = document.createElement('canvas');
  canvas.width = image.width;
  canvas.height = image.height;
  const ctx = canvas.getContext('2d');
  ctx.putImageData(new ImageData(image.data, image.width, image.height), 0, 0);
  return canvas.toDataURL(format === 'png' ? 'image/png' : 'image/jpeg', quality == null ? 0.93 : quality);
}

function imageDataToBlob(image, mimeType) {
  const canvas = document.createElement('canvas');
  canvas.width = image.width;
  canvas.height = image.height;
  const ctx = canvas.getContext('2d');
  ctx.putImageData(new ImageData(image.data, image.width, image.height), 0, 0);
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => (blob ? resolve(blob) : reject(new Error('Could not encode the image for OCR.'))),
      mimeType || 'image/png',
    );
  });
}

function resizedCanvas(sourceCanvas, maxDim) {
  const scale = Math.min(1, maxDim / Math.max(sourceCanvas.width, sourceCanvas.height));
  if (scale >= 1) return sourceCanvas;
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(sourceCanvas.width * scale));
  canvas.height = Math.max(1, Math.round(sourceCanvas.height * scale));
  const ctx = canvas.getContext('2d');
  ctx.drawImage(sourceCanvas, 0, 0, canvas.width, canvas.height);
  return canvas;
}

async function canvasToBase64Jpeg(canvas) {
  const blob = await new Promise((resolve, reject) => {
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('Could not encode the image.'))), 'image/jpeg', 0.85);
  });
  return blobToBase64(blob);
}

// ---------------------------------------------------------------------------
// Fonts (Arimo — metric-compatible with Arial / Liberation Sans)
// ---------------------------------------------------------------------------

let fontsReady = false;

async function ensureFonts() {
  if (fontsReady) return true;
  try {
    for (const weight of [400, 700]) {
      const face = new FontFace('Arimo', `url(${ARIMO_FONTS[weight]}) format("woff2")`, { weight: String(weight) });
      const loaded = await face.load();
      document.fonts.add(loaded);
    }
    fontsReady = true;
    return true;
  } catch {
    // Offline / CDN blocked: fall back to the platform Arial for
    // measuring. Sizes stay close (same metrics family); the UI notes it.
    return false;
  }
}

let measureCtx = null;

function getMeasureCtx() {
  if (!measureCtx) {
    const canvas = document.createElement('canvas');
    measureCtx = canvas.getContext('2d');
  }
  return measureCtx;
}

/** Canvas measurer for fitText: { width, ascent, descent } at (text, sizePx, bold). */
export function measureTextOnCanvas(text, sizePx, bold) {
  const ctx = getMeasureCtx();
  ctx.font = `${bold ? 700 : 400} ${sizePx}px Arimo, Arial, sans-serif`;
  const m = ctx.measureText(text);
  return {
    width: m.width,
    ascent: m.actualBoundingBoxAscent || 0,
    descent: m.actualBoundingBoxDescent || 0,
  };
}

// ---------------------------------------------------------------------------
// Engines: Tesseract.js (main thread) + inpaint worker
// ---------------------------------------------------------------------------

let tesseractWorker = null;
let tesseractReadyPromise = null;

export function ensureTesseract() {
  if (!tesseractReadyPromise) {
    tesseractReadyPromise = (async () => {
      await loadScriptOnce(TESSERACT_UMD_URL);
      const Tesseract = window.Tesseract;
      if (!Tesseract || typeof Tesseract.createWorker !== 'function') {
        throw new Error('Tesseract.js did not load (window.Tesseract is missing).');
      }
      // Worker/core paths stay at the UMD build's own defaults (it knows
      // its matching tesseract.js-core version); only the traineddata
      // host is pinned to the jsDelivr mirror.
      const worker = await Tesseract.createWorker('eng', 1, {
        langPath: TESSERACT_LANG_PATH,
      });
      tesseractWorker = worker;
      return worker;
    })();
  }
  return tesseractReadyPromise;
}

let inpaintWorker = null;
let inpaintReadyPromise = null;
let inpaintLoadProgress = null;
let inpaintRequestId = 0;
const inpaintPending = new Map();

/**
 * Create the inpaint worker and wait for OpenCV.js to load in it.
 * onProgress(label) — called with a human-readable label per load
 * attempt (which source is being tried), forwarded to the page's
 * stage display so a slow load shows progress instead of a spinner.
 *
 * Default timeout 180 s (raised from 90 s, reliability round
 * 2026-12-06): opencv.js is ~11 MB with its WASM embedded, and a
 * slow connection needs more than 90 s for two CDN attempts (60 s
 * each) plus script parse/init. The message states the actual
 * timeout — the old text said "(90 s)" even when a caller passed
 * a different value.
 *
 * A failed load must NOT poison retries: the page's Retry calls
 * ensureInpaintWorker() again, and a cached rejection used to fail
 * instantly without a new load attempt — live 2026-12-06 the FREE
 * Retry "did not start a new run". On failure the cached promise is
 * cleared and the dead worker terminated, so the next call starts a
 * fresh load. (A race that only rejects the waitForInpaintWorker
 * 15 s race does NOT touch this — the shared promise keeps loading.)
 */
export function ensureInpaintWorker(timeoutMs, onProgress) {
  if (typeof onProgress === 'function') inpaintLoadProgress = onProgress;
  if (!inpaintReadyPromise) {
    const created = new Promise((resolve, reject) => {
      const limit = timeoutMs || 180000;
      const timeout = setTimeout(
        () => reject(new Error(`OpenCV.js took too long to load (${Math.round(limit / 1000)} s). Check your connection and try again.`)),
        limit,
      );
      try {
        const worker = new Worker(new URL('./svgVectorizerInpaintWorker.js', import.meta.url));
        inpaintWorker = worker;
        worker.onmessage = (event) => {
          const msg = (event && event.data) || {};
          if (msg.type === 'ready') {
            clearTimeout(timeout);
            resolve(worker);
            return;
          }
          if (msg.type === 'load-progress') {
            if (typeof inpaintLoadProgress === 'function') inpaintLoadProgress(msg.label);
            return;
          }
          if (msg.type === 'load-error') {
            clearTimeout(timeout);
            reject(new Error(`OpenCV.js could not start: ${msg.message}`));
            return;
          }
          const pending = inpaintPending.get(msg.id);
          if (!pending) return;
          inpaintPending.delete(msg.id);
          if (msg.type === 'error') pending.reject(new Error(msg.message || 'Inpainting failed.'));
          else pending.resolve(msg);
        };
        worker.onerror = (e) => {
          clearTimeout(timeout);
          reject(new Error(`Inpaint worker error: ${e && e.message ? e.message : 'worker failed to start.'}`));
        };
      } catch (e) {
        clearTimeout(timeout);
        reject(e);
      }
    });
    inpaintReadyPromise = created;
    created.catch(() => {
      // Only clear if this promise is still the cached one — a newer
      // attempt may already have replaced it.
      if (inpaintReadyPromise === created) {
        inpaintReadyPromise = null;
        if (inpaintWorker) {
          try {
            inpaintWorker.terminate();
          } catch {}
          inpaintWorker = null;
        }
        inpaintPending.clear();
      }
    });
  }
  return inpaintReadyPromise;
}

function inpaintWorkerCall(message, transfer) {
  return new Promise((resolve, reject) => {
    const id = ++inpaintRequestId;
    inpaintPending.set(id, { resolve, reject });
    inpaintWorker.postMessage({ ...message, id }, transfer || []);
  });
}

/**
 * Wait for the inpaint worker with a SHORT timeout, without poisoning
 * the shared promise (layout fix round 2). The AI path must NOT call
 * ensureInpaintWorker() with a short timeout: the promise is cached,
 * so a rejection at 15 s would poison FREE mode too. Instead race the
 * shared (180 s) promise against a timeout that only rejects the race
 * — the shared promise keeps loading in the background.
 */
export async function waitForInpaintWorker(timeoutMs) {
  let timer = null;
  try {
    await Promise.race([
      ensureInpaintWorker(),
      new Promise((_, reject) => {
        timer = setTimeout(
          () => reject(new Error(`Inpaint worker did not become ready within ${Math.round((timeoutMs || 15000) / 1000)} s.`)),
          timeoutMs || 15000,
        );
      }),
    ]);
  } finally {
    if (timer) clearTimeout(timer);
  }
}

/**
 * Inpaint the baked-in text out of one AI photo (layout fix round 2).
 * Crops the photo at native resolution, masks the live-text boxes
 * (photo-local coords, dilated ~6px by the repair) and runs the
 * shared inpaint worker's analyze pass on the crop. Returns a data
 * URL of the cleaned crop (JPEG 0.9 / PNG, like cropPhotoDataUrl).
 * Throws on any worker failure — the caller keeps the original photo.
 */
export async function cleanPhotoWithInpaint(sourceCanvas, globalRect, cleanBoxes, format) {
  const { x, y, w, h } = globalRect;
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(w));
  canvas.height = Math.max(1, Math.round(h));
  const ctx = canvas.getContext('2d');
  ctx.drawImage(sourceCanvas, x, y, w, h, 0, 0, canvas.width, canvas.height);
  const image = canvasToImageData(canvas);
  const boxes = (cleanBoxes || []).map((b, i) => ({
    n: i + 1,
    poly: [
      [b.x, b.y],
      [b.x + b.w, b.y],
      [b.x + b.w, b.y + b.h],
      [b.x, b.y + b.h],
    ],
    text: '',
    score: 1,
  }));
  const analyzed = await inpaintWorkerCall(
    {
      type: 'analyze',
      width: image.width,
      height: image.height,
      data: image.data,
      boxes,
      cfg: {},
    },
    [image.data.buffer],
  );
  const cleaned = { width: analyzed.width, height: analyzed.height, data: analyzed.data };
  return imageDataToDataUrl(cleaned, format === 'png' ? 'png' : 'jpeg', 0.9);
}

export function cancelInpaintWork() {
  if (inpaintWorker) {
    try {
      inpaintWorker.postMessage({ type: 'cancel' });
    } catch {}
  }
}

export function terminateEngines() {
  inpaintPending.forEach(({ reject }) => {
    try {
      reject(new Error('Stopped.'));
    } catch {}
  });
  inpaintPending.clear();
  if (tesseractWorker) {
    try {
      tesseractWorker.terminate();
    } catch {}
    tesseractWorker = null;
    tesseractReadyPromise = null;
  }
  if (inpaintWorker) {
    try {
      inpaintWorker.terminate();
    } catch {}
    inpaintWorker = null;
    inpaintReadyPromise = null;
    inpaintPending.clear();
  }
  fontsReady = false;
}

// ---------------------------------------------------------------------------
// FREE mode pipeline
// ---------------------------------------------------------------------------

/**
 * Vectorize one image with the FREE (offline) pipeline.
 * onStage(stage, detail) — stage: 'engines' | 'ocr' | 'inpaint' | 'fitting' | 'done'.
 * Returns { svg, width, height, items, reviewRows, bgDataUrl, cleanedDataUrl, fontUsed }.
 * items: [{ n, text, score, x, y, size, bold, color, anchor, bbox }] in OCR order.
 */
export async function vectorizeFree(file, options, onStage) {
  const opts = options || {};
  const fontFamily = opts.fontFamily || SVG_VECTORIZER_CFG.fontFamily;
  const bgFormat = opts.bgFormat || SVG_VECTORIZER_CFG.bgFormat;
  const stage = (s, d) => {
    if (typeof onStage === 'function') onStage(s, d);
  };

  stage('engines', 'Loading OCR + inpainting engines…');
  const canvas = await decodeToCanvas(file);
  const source = canvasToImageData(canvas);
  // Load progress flows into the engines stage (reliability round
  // 2026-12-06): while OpenCV.js is still downloading, the entry
  // shows which source is being tried instead of a bare spinner.
  const [worker] = await Promise.all([
    ensureTesseract(),
    ensureInpaintWorker(undefined, (label) => stage('engines', label)),
  ]);
  await ensureFonts();
  const fontUsed = fontsReady ? 'Arimo (metric-compatible with Arial)' : 'system Arial (Arimo font file could not load)';

  stage('ocr', 'Reading the text…');
  // NOTE (offset-fix round 2026-12-06): the prepare call must NOT
  // transfer source.data.buffer — the pixels are needed AGAIN by the
  // analyze call below, and a transferred buffer is detached on this
  // side. The copy cost is negligible next to OCR/inpaint time.
  const prepared = await inpaintWorkerCall({
    type: 'prepare',
    width: source.width,
    height: source.height,
    data: source.data,
    scale: SVG_VECTORIZER_CFG.ocrScale,
  });
  const upscaled = { width: prepared.width, height: prepared.height, data: prepared.data };
  // Tesseract.js v5.1.1 loadImage does NOT accept raw pixel objects
  // ({width,height,data} or ImageData) — it falls through to
  // `new Uint8Array(data)`, an empty array, and the worker fails with
  // "truncated file". Encode the upscaled pixels to a PNG Blob first
  // (lossless, so OCR quality is unchanged). Caught by the Node
  // self-test 2026-12-05.
  const upscaledBlob = await imageDataToBlob(upscaled, 'image/png');
  const ocr = await worker.recognize(upscaledBlob);
  if (opts.isStopped && opts.isStopped()) throw new Error('Stopped by you.');
  const lines = ((ocr && ocr.data && ocr.data.lines) || []).filter(
    (line) => line && typeof line.text === 'string' && line.text.trim() !== '' && Number(line.confidence) >= TESSERACT_MIN_CONFIDENCE,
  );
  const scale = SVG_VECTORIZER_CFG.ocrScale;
  const boxes = lines.map((line, index) => {
    const b = line.bbox || {};
    const x0 = (b.x0 || 0) / scale;
    const y0 = (b.y0 || 0) / scale;
    const x1 = (b.x1 || x0) / scale;
    const y1 = (b.y1 || y0) / scale;
    return {
      n: index + 1,
      poly: [
        [x0, y0],
        [x1, y0],
        [x1, y1],
        [x0, y1],
      ],
      text: line.text.trim(),
      score: Number(line.confidence) / 100,
    };
  });

  stage('inpaint', boxes.length ? `Cleaning ${boxes.length} text area${boxes.length === 1 ? '' : 's'}…` : 'No text found — keeping the background as-is.');
  // NOTE (offset-fix round 2026-12-06): the analyze pass runs on the
  // ORIGINAL pixels, not the upscaled ones — the boxes above are in
  // original coordinates (divided by ocrScale). The HEAD code sent
  // `data: upscaled.data` (1.5x pixels, 2.25x bytes) with the original
  // width/height, and the worker's cv.matFromImageData threw RangeError
  // "offset is out of bounds" — the deterministic FREE failure of live
  // check #4. This is also why the prepare call above must not
  // transfer source.data.buffer: the buffer is needed here.
  const analyzed = await inpaintWorkerCall({
    type: 'analyze',
    width: source.width,
    height: source.height,
    data: source.data,
    boxes,
    cfg: {},
  }, [source.data.buffer]);
  const cleaned = { width: analyzed.width, height: analyzed.height, data: analyzed.data };
  if (opts.isStopped && opts.isStopped()) throw new Error('Stopped by you.');
  const analysisByN = new Map((analyzed.items || []).map((item) => [item.n, item]));

  stage('fitting', 'Fitting live text to the boxes…');
  const items = [];
  const reviewRows = [];
  for (const box of boxes) {
    const analysis = analysisByN.get(box.n);
    if (!analysis) continue;
    const item = buildFreeTextItem(box.n, box.poly, box.text, box.score, analysis, measureTextOnCanvas, fontFamily);
    if (!item) continue;
    items.push(item);
    reviewRows.push({
      image: file.name,
      textId: `t${String(box.n).padStart(3, '0')}`,
      text: box.text,
      score: box.score,
      flags: reviewFlags(box.text, box.score),
    });
  }

  const bgDataUrl = imageDataToDataUrl(cleaned, bgFormat, SVG_VECTORIZER_CFG.jpgQuality);
  const cleanedDataUrl = bgFormat === 'png' ? bgDataUrl : imageDataToDataUrl(cleaned, 'png', 1);
  const svg = buildFreeSvg(source.width, source.height, bgDataUrl, items, fontFamily);
  stage('done', `${items.length} editable text layer${items.length === 1 ? '' : 's'}.`);
  return { svg, width: source.width, height: source.height, items, reviewRows, bgDataUrl, cleanedDataUrl, fontUsed };
}

// ---------------------------------------------------------------------------
// AI REBUILD mode pipeline
// ---------------------------------------------------------------------------

/**
 * OCR the whole source image once, in source coordinates.
 * Used by the AI-mode layout repair: lines for the content
 * cross-check, words for the positional snap (layout round
 * 2026-12-05). One recognition serves both, so the repair costs a
 * single Tesseract pass. Mirrors the FREE-mode line extraction
 * (confidence filter + ocrScale division), but upscales with a plain
 * canvas draw instead of the inpaint worker — the AI flow must not
 * depend on the OpenCV worker.
 * Returns { lines, words } — each entry { text, confidence, bbox }.
 */
async function ocrFullImage(sourceCanvas) {
  const worker = await ensureTesseract();
  const scale = SVG_VECTORIZER_CFG.ocrScale;
  const up = document.createElement('canvas');
  up.width = Math.max(1, Math.round(sourceCanvas.width * scale));
  up.height = Math.max(1, Math.round(sourceCanvas.height * scale));
  up.getContext('2d').drawImage(sourceCanvas, 0, 0, up.width, up.height);
  const blob = await new Promise((resolve, reject) => {
    up.toBlob((b) => (b ? resolve(b) : reject(new Error('Could not encode the image for OCR.'))), 'image/png');
  });
  const ocr = await worker.recognize(blob);
  const toBox = (b) => ({
    x0: ((b && b.x0) || 0) / scale,
    y0: ((b && b.y0) || 0) / scale,
    x1: ((b && b.x1) || 0) / scale,
    y1: ((b && b.y1) || 0) / scale,
  });
  const lines = ((ocr && ocr.data && ocr.data.lines) || [])
    .filter((line) => line && typeof line.text === 'string' && line.text.trim() !== '' && Number(line.confidence) >= TESSERACT_MIN_CONFIDENCE)
    .map((line) => ({ text: line.text.trim(), confidence: Number(line.confidence), bbox: toBox(line.bbox) }));
  const words = ((ocr && ocr.data && ocr.data.words) || [])
    .filter((word) => word && typeof word.text === 'string' && word.text.trim() !== '' && Number(word.confidence) >= TESSERACT_MIN_CONFIDENCE)
    .map((word) => ({ text: word.text.trim(), confidence: Number(word.confidence), bbox: toBox(word.bbox) }));
  return { lines, words };
}

function parseVisionJson(text) {
  // Robust parser (fix round 2026-12-05): fenced/prose-wrapped JSON,
  // brace-in-prose shadowing, and trailing commas all defeated the old
  // fence-strip + first-balanced-object fallback ("Failed to parse the
  // AI response as JSON." live, 2026-12-05). parseAiJson tries the
  // fence, the whole response, then every balanced object span, each
  // with a trailing-comma repair — and throws the same messages the
  // page already surfaces.
  const safe = String(text || '');
  if (!safe.trim()) throw new Error('Provider returned an empty response.');
  return parseAiJson(safe);
}

async function cropPhotoDataUrl(sourceCanvas, globalRect, format) {
  const { x, y, w, h } = globalRect;
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(w));
  canvas.height = Math.max(1, Math.round(h));
  const ctx = canvas.getContext('2d');
  ctx.drawImage(sourceCanvas, x, y, w, h, 0, 0, canvas.width, canvas.height);
  const resized = resizedCanvas(canvas, PHOTO_MAX_DIM);
  if (format === 'png') return resized.toDataURL('image/png');
  const blob = await new Promise((resolve, reject) => {
    resized.toBlob((b) => (b ? resolve(b) : reject(new Error('Could not encode the photo crop.'))), 'image/jpeg', 0.9);
  });
  return `data:image/jpeg;base64,${await blobToBase64(blob)}`;
}

/**
 * Average colour of a photo region, for the flat replacement rect
 * when a text-bearing photo is dropped (layout round 2026-12-05).
 * Samples the region down to 16x16 and averages it: the average of a
 * gradient banner is a faithful flat stand-in (the footer banners
 * average to muted gold/blue, and the banner texts keep >= 3:1
 * contrast against it — the drop step checks that). A mode colour was
 * tried first and rejected: the mode bucket of a varied photo holds
 * only 4–8% of pixels, so it says nothing about the background.
 * Pure canvas work, no OCR.
 */
function dominantPhotoColor(sourceCanvas, globalRect) {
  try {
    const sample = document.createElement('canvas');
    sample.width = 16;
    sample.height = 16;
    const ctx = sample.getContext('2d');
    ctx.drawImage(sourceCanvas, globalRect.x, globalRect.y, globalRect.w, globalRect.h, 0, 0, 16, 16);
    const data = ctx.getImageData(0, 0, 16, 16).data;
    let r = 0;
    let g = 0;
    let b = 0;
    let n = 0;
    for (let i = 0; i < data.length; i += 4) {
      r += data[i];
      g += data[i + 1];
      b += data[i + 2];
      n++;
    }
    if (!n) return null;
    const hex = (v) => Math.round(v).toString(16).padStart(2, '0');
    return { fill: `#${hex(r / n)}${hex(g / n)}${hex(b / n)}`.toUpperCase() };
  } catch {
    return null;
  }
}

/**
 * Rebuild one image with the AI REBUILD mode (sectioned layout JSON).
 * onProgress(stage, done, total, label) — stage: 'analysis' | 'section' | 'photos' | 'done'.
 * isStopped() — checked between section calls (in-flight call can't be aborted).
 * Returns { svg, layout, reviewItems, warnings, width, height, photoCount }.
 */
export async function rebuildWithAi(file, options, onProgress, isStopped) {
  const opts = options || {};
  const stage = (s, d, t, l) => {
    if (typeof onProgress === 'function') onProgress(s, d, t, l);
  };
  const sourceCanvas = await decodeToCanvas(file);
  const sourceWidth = sourceCanvas.width;
  const sourceHeight = sourceCanvas.height;

  const fullCanvas = resizedCanvas(sourceCanvas, AI_FULL_MAX_DIM);
  const fullBase64 = await canvasToBase64Jpeg(fullCanvas);
  const getFullImage = async () => ({ base64: fullBase64, mimeType: 'image/jpeg' });
  const getSectionImage = async (section) => {
    // Upscale the crop so small text stays legible to the model (live
    // 2026-12-05: the 82x1024 sidebar strip went in at native size and
    // its 7px text came back as 5–6 char fragments). sectionCropSize
    // raises the short side to 512px within the long-side/pixel caps;
    // already-legible crops are sent at native size.
    const b = section.bbox;
    const { width, height, scale } = sectionCropSize(b.w, b.h);
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    ctx.drawImage(sourceCanvas, b.x, b.y, b.w, b.h, 0, 0, width, height);
    // The scale is returned so the flow can divide the model's
    // crop-pixel coords back to the stated section size (layout round
    // 2026-12-05: the model reports y in the enlarged pixels).
    return { base64: await canvasToBase64Jpeg(canvas), mimeType: 'image/jpeg', scale };
  };
  const visionCall = async (prompt, imageBase64, mimeType, callOpts) => {
    const out = await runVisionAi(prompt, imageBase64, mimeType, {
      maxTokens: (callOpts && callOpts.maxTokens) || undefined,
      onFallback: (f) => {
        if (typeof opts.onFallback === 'function') opts.onFallback(f);
      },
    });
    return { text: out.text };
  };

  let { layout, warnings } = await rebuildDesignFlow({
    visionCall,
    parseJson: parseVisionJson,
    getFullImage,
    getSectionImage,
    sourceWidth,
    sourceHeight,
    onProgress: (s, d, t, l) => stage(s, d, t, l),
    isStopped,
  });

  // Dominant colour per photo (layout round 2026-12-05): a photo that
  // overlaps live text is cleaned by inpainting (layout fix round 2);
  // the dominant colour is the flat-fill fallback when inpainting
  // fails — computed here, before the repair, because the repair
  // needs the fill.
  for (const section of layout.sections) {
    for (const photo of section.photos || []) {
      const globalRect = {
        x: section.bbox.x + photo.x,
        y: section.bbox.y + photo.y,
        w: photo.w,
        h: photo.h,
      };
      const dominant = dominantPhotoColor(sourceCanvas, globalRect);
      if (dominant) photo.fallbackFill = dominant.fill;
    }
  }

  // Layout repair (layout rounds 2026-12-05): OCR positional snap +
  // hardened content cross-check + stranded-text reflow + truncated
  // line restore + photo resolve (inpaint marking) + garbage-drop +
  // overlap resolve. OCR runs when the layout has small texts (the old
  // cross-check trigger) or when the layout has defects the snap can
  // fix (texts past the canvas, overlaps, text-bearing photos).
  // Advisory only — any OCR failure is swallowed and the rebuild
  // proceeds with the OCR-free repairs.
  try {
    const defects = detectLayoutDefects(layout);
    if (layoutNeedsOcrCheck(layout) || defects.needsRepair) {
      stage('ocr', 0, 1, 'Cross-checking layout with OCR…');
      const ocr = await ocrFullImage(sourceCanvas);
      const repaired = repairRebuildLayout(layout, ocr);
      layout = repaired.layout;
      warnings.push(...repaired.warnings);
    } else {
      const repaired = repairRebuildLayout(layout, null);
      layout = repaired.layout;
      warnings.push(...repaired.warnings);
    }
  } catch (e) {
    warnings.push(`Layout repair skipped (${e.message}).`);
  }

  stage('photos', 0, 1, 'Embedding photo regions…');
  // Inpaint the text-bearing photos the repair marked (layout fix
  // round 2): the worker is raced against a 15 s timeout that never
  // settles the shared promise, so a slow AI-path load cannot poison
  // FREE mode (the shared promise keeps its 180 s timeout). A photo
  // whose cleaning fails stays as-is here and falls back below.
  const markedPhotos = [];
  for (const section of layout.sections) {
    for (const photo of section.photos || []) {
      if (photo.textBearing && photo.cleaning === 'inpaint' && (photo.cleanBoxes || []).length) {
        markedPhotos.push({ section, photo });
      }
    }
  }
  if (markedPhotos.length) {
    stage('photos', 0, markedPhotos.length, `Cleaning ${markedPhotos.length} photo${markedPhotos.length === 1 ? '' : 's'} with baked-in text…`);
    let workerReady = false;
    try {
      await waitForInpaintWorker(15000);
      workerReady = true;
    } catch (e) {
      warnings.push(`Photo cleaning skipped (${e.message}) — photos kept as-is.`);
    }
    if (workerReady) {
      for (const { section, photo } of markedPhotos) {
        const globalRect = {
          x: section.bbox.x + photo.x,
          y: section.bbox.y + photo.y,
          w: photo.w,
          h: photo.h,
        };
        try {
          photo.cleanedDataUrl = await cleanPhotoWithInpaint(sourceCanvas, globalRect, photo.cleanBoxes, photo.format);
          photo.cleaned = true;
        } catch (e) {
          warnings.push(`Section "${section.name}": photo cleaning failed (${e.message}) — kept as-is.`);
        }
      }
    }
  }
  // Inpaint-unavailable fallback: banners flatten to their legible
  // flat fill (a banner IS a uniform background); a true photo is
  // never flattened — it stays, with a warning.
  {
    const fb = applyPhotoCleaningFallback(layout);
    warnings.push(...fb.warnings);
  }
  const photoDataUrls = new Map();
  let photoCount = 0;
  for (const section of layout.sections) {
    for (let pi = 0; pi < (section.photos || []).length; pi++) {
      const photo = section.photos[pi];
      const globalRect = {
        x: section.bbox.x + photo.x,
        y: section.bbox.y + photo.y,
        w: photo.w,
        h: photo.h,
      };
      const dataUrl = photo.cleanedDataUrl || (await cropPhotoDataUrl(sourceCanvas, globalRect, photo.format));
      photoDataUrls.set(`${section.id}:${pi}`, dataUrl);
      photoCount++;
    }
  }

  const svg = assembleRebuildSvg(layout, photoDataUrls);
  const reviewItems = layoutToReviewItems(layout);
  stage('done', layout.sections.length, layout.sections.length, 'Rebuild complete.');
  return { svg, layout, reviewItems, warnings, width: sourceWidth, height: sourceHeight, photoCount, photoDataUrls };
}

// ---------------------------------------------------------------------------
// EPS / AI export (vector shapes + live text; photos omitted — see REPORT)
// ---------------------------------------------------------------------------

export function exportVectorFormats(svgText, width, height) {
  return svgToVector(svgText, width, height);
}

// ---------------------------------------------------------------------------
// In-browser self-test (reference selftest.py, browser port)
// ---------------------------------------------------------------------------

/**
 * Draw the reference synthetic image on a canvas (1200x600 gradient +
 * 3 phrases), run the FREE pipeline on it and check the same assertions
 * as the Python self-test: >=2/3 phrases found, >=2 <text> elements,
 * background embedded in the SVG.
 * Returns { ok, found, total, textCount, hasBg, items, svg }.
 */
export async function runFreeSelfTest(onStage) {
  const W = 1200;
  const H = 600;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  const gradient = makeSelfTestGradient(W, H);
  ctx.putImageData(new ImageData(gradient.data, W, H), 0, 0);
  const phrases = [
    { text: 'Executive Overview', x: 80, y: 110, size: 80, bold: true, color: '#FFFFFF' },
    { text: 'USD 100 Billion', x: 80, y: 300, size: 70, bold: true, color: '#facd3c' },
    { text: 'Project at a Glance 2026', x: 80, y: 450, size: 44, bold: false, color: '#FFFFFF' },
  ];
  await ensureFonts();
  for (const p of phrases) {
    ctx.font = `${p.bold ? 700 : 400} ${p.size}px Arimo, Arial, sans-serif`;
    ctx.fillStyle = p.color;
    ctx.textBaseline = 'alphabetic';
    ctx.fillText(p.text, p.x, p.y);
  }
  const blob = await new Promise((resolve, reject) => {
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('Could not encode the self-test image.'))), 'image/png');
  });
  const file = new File([blob], 'self-test.png', { type: 'image/png' });
  const result = await vectorizeFree(file, {}, onStage);
  const checks = buildSelfTestAssertions(result.items, result.svg);
  return {
    ok: checks.ok,
    found: checks.phrasesFound,
    total: SELF_TEST_PHRASES.length,
    textCount: checks.liveTextElements,
    hasBg: checks.backgroundEmbedded,
    ...checks,
    items: result.items,
    svg: result.svg,
  };
}
