// Shared engine + helpers for the Stock Image Builder.
// All 15 generators funnel drawing + controls through useStockGenerator, so
// auto-generate, auto-download, interval, format and SVG export behave
// identically and reliably across every tool.

import { useState, useEffect, useRef, useCallback } from 'react';

import { svgToVector } from './svgConverter.js';
import { svgToEps as richSvgToEps } from '../../services/magicLayerSvg.js';

// Standard stock ratios (decided as the expert per the user delegation):
// 3:2 landscape and 2:3 portrait are the dominant stock-photo ratios,
// 1:1 square covers social/stock square; 3000px long edge is a standard
// stock submission size (6MP landscape). Every tool resolves its canvas
// size through resolveRatioSize so the output matches the declared ratio
// exactly; Custom unlocks the W/H fields (200-4000px, so even a square
// custom stays inside the 16MP pixel budget below).
// Stock-ready sizes (v2, Dec 2026): Adobe Stock needs >= 4MP for raster
// illustrations and a >= 15MP artboard for AI/EPS vectors, so every preset
// clears 15MP and one file works for JPG and EPS submissions alike.
export const RATIO_SIZES = {
  landscape: [4800, 3200], // 3:2 · 15.4MP
  portrait: [3200, 4800], // 2:3 · 15.4MP
  square: [4000, 4000], // 1:1 · 16MP
  wide: [5200, 2925], // 16:9 · 15.2MP
};
export const RATIO_OPTIONS = ['landscape', 'portrait', 'square', 'wide', 'custom'];
export const STOCK_MIN_RASTER_MP = 4;
export const STOCK_MIN_VECTOR_MP = 15;
export const DEFAULT_W = String(RATIO_SIZES.landscape[0]);
export const DEFAULT_H = String(RATIO_SIZES.landscape[1]);

export const MIN_PIXELS = STOCK_MIN_RASTER_MP * 1000000; // 4MP floor for every export

// Scale a size up (keeping its ratio) until it has at least `minPx`
// pixels; sides stay ≤ max, the other side grows if one hits the cap.
export function ensureMinPixels(w, h, minPx = MIN_PIXELS, max = 6000) {
  if (w * h >= minPx) return [w, h];
  const s = Math.sqrt(minPx / (w * h));
  let W = Math.ceil(w * s), H = Math.ceil(h * s);
  if (W > max) { W = max; H = Math.ceil(minPx / max); }
  if (H > max) { H = max; W = Math.ceil(minPx / max); }
  return [W, H];
}

export function resolveRatioSize(ratio, width, height, min = 200, max = 6000) {
  if (ratio && RATIO_SIZES[ratio]) return ensureMinPixels(...RATIO_SIZES[ratio]);
  const w = parseInt(width, 10);
  const h = parseInt(height, 10);
  const cw = Number.isFinite(w) ? Math.max(min, Math.min(max, w)) : RATIO_SIZES.landscape[0];
  const ch = Number.isFinite(h) ? Math.max(min, Math.min(max, h)) : RATIO_SIZES.landscape[1];
  return ensureMinPixels(cw, ch, MIN_PIXELS, max);
}

const toVectorPayload = (built, canvas) => {
  if (built && typeof built === 'object' && (built.svg || built.eps || built.ai)) {
    return built;
  }
  // Accept both bare `<svg>` strings and ones that carry a `<?xml …?>` prolog.
  // Several tools serialise with the XML declaration; refusing those silently
  // downgraded every SVG/EPS/AI export to a raster-in-SVG wrapper.
  let svg = null;
  if (typeof built === 'string') {
    const trimmed = built.trim();
    svg = trimmed.startsWith('<svg')
      ? trimmed
      : trimmed.startsWith('<?xml')
        ? trimmed.replace(/^<\?xml[^>]*\?>\s*/i, '')
        : null;
    if (svg && !svg.startsWith('<svg')) svg = null;
  }
  if (!svg) return null;
  const W = canvas && canvas.width ? canvas.width : 0;
  const H = canvas && canvas.height ? canvas.height : 0;
  return svgToVector(svg, W || 100, H || 100);
};

export const rand = (min, max) => Math.random() * (max - min) + min;
export const randInt = (min, max) => Math.floor(rand(min, max + 1));
export const pick = (arr) => arr[randInt(0, arr.length - 1)];

// Cap any raster output to a safe total-pixel budget. Per-pixel effects
// (grain/noise) run getImageData over the full canvas; without this guard an
// oversized random size × export scale can OOM the tab and blank the site.
export const MAX_PIXELS = 25000000; // ~25MP (5000×5000); stock presets top out at 16MP

export function clampScale(w, h, scale, maxPixels = MAX_PIXELS) {
  const area = w * h * scale * scale;
  if (!isFinite(area) || area <= maxPixels) return scale;
  return Math.sqrt(maxPixels / (w * h));
}

export function guardDim(w, h, maxPixels = MAX_PIXELS) {
  let W = Math.max(1, Math.round(w));
  let H = Math.max(1, Math.round(h));
  const area = W * H;
  if (area <= maxPixels) return [W, H];
  const k = Math.sqrt(maxPixels / area);
  W = Math.max(1, Math.floor(W * k));
  H = Math.max(1, Math.floor(H * k));
  return [W, H];
}

export function hexToRgb(hex) {
  const r = parseInt(hex.slice(1, 3), 16);
  const g = parseInt(hex.slice(3, 5), 16);
  const b = parseInt(hex.slice(5, 7), 16);
  return { r, g, b };
}

export const randHex = () =>
  '#' + Array.from({ length: 6 }, () => randInt(0, 15).toString(16)).join('');

function blobDownload(blob, filename) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename || 'download';
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function dataUrlToBlob(dataUrl) {
  const [head, body] = dataUrl.split(',');
  const mime = (head.match(/:(.*?);/) || [])[1] || 'image/png';
  const bin = atob(body);
  const arr = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i);
  return new Blob([arr], { type: mime });
}

export function downloadBlob(blob, filename) {
  blobDownload(blob, filename);
}

export function downloadText(text, filename, type = 'text/plain;charset=utf-8') {
  blobDownload(new Blob([text], { type }), filename);
}

export const extFor = (format) => {
  if (format === 'svg') return 'svg';
  if (format === 'eps') return 'eps';
  if (format === 'ai') return 'ai';
  if (format === 'jpg' || format === 'jpeg') return 'jpg';
  return 'png';
};

export const resolveFormat = (format) => {
  if (format === 'random') return Math.random() < 0.5 ? 'jpg' : 'svg';
  return format;
};

// Download from a canvas, honouring the format.
// - png/jpg            : raster Blob.
// - svg / eps / ai     : true vector when a `vector` payload is supplied
//                        ({svg, eps, ai} from the shared recorder); otherwise
//                        the raster is embedded inside an <svg> and shipped as
//                        a Blob. NEVER materialised as a giant data-URL
//                        (browsers truncate those and the download fails).
export function downloadCanvas(canvas, filename, format = 'png', quality = 0.92, svgText) {
  if (format === 'svg' || format === 'eps' || format === 'ai') {
    let vector = null;
    if (svgText && typeof svgText === 'object') vector = svgText;
    else if (svgText && typeof svgText === 'string') vector = { svg: svgText };
    if (vector) {
      if (format === 'svg' && vector.svg && vector.svg.trim().startsWith('<svg')) {
        blobDownload(new Blob([vector.svg], { type: 'image/svg+xml;charset=utf-8' }), filename);
      } else if (format === 'eps' && vector.eps) {
        blobDownload(new Blob([vector.eps], { type: 'application/postscript' }), filename);
      } else if (format === 'ai' && vector.ai) {
        blobDownload(new Blob([vector.ai], { type: 'application/pdf' }), filename);
      } else {
        // Vector requested but unavailable — fall back to raster-in-SVG.
        const safe = vector.svg || rasterToSvgBlob(canvas);
        blobDownload(safe instanceof Blob ? safe : new Blob([safe], { type: 'image/svg+xml;charset=utf-8' }), filename);
      }
    } else {
      const blob = rasterToSvgBlob(canvas);
      if (blob) blobDownload(blob, filename);
    }
    return;
  }
  const safe = format === 'jpg' || format === 'jpeg';
  const type = safe ? 'image/jpeg' : 'image/png';
  try {
    const dataUrl = canvas.toDataURL(type, safe ? quality : 1.0);
    blobDownload(dataUrlToBlob(dataUrl), filename);
  } catch {
    const a = document.createElement('a');
    a.href = canvas.toDataURL(type, safe ? quality : 1.0);
    a.download = filename;
    a.click();
  }
}

function rasterToSvgBlob(canvas) {
  const W = canvas.width;
  const H = canvas.height;
  const png = canvas.toDataURL('image/png', 1.0);
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}"><image width="${W}" height="${H}" xlink:href="${png}"/></svg>`;
  return new Blob([svg], { type: 'image/svg+xml;charset=utf-8' });
}

/**
 * Central engine for a Stock Image Builder tool.
 *
 * cfg.draw()        — draw a fresh frame to a given 2d context; reads current
 *                      state via closure. Called with () => void.
 * cfg.drawSvg()     -> string | null-| for genuine vector export (optional).
 * cfg.fileBase()    -> filename base, e.g. () => 'neon_bg'.
 * cfg.format        -> initial output format.
 * cfg.auto          -> auto-generate on by default?
 * cfg.autoDownload  -> auto-download on by default?
 * cfg.intervalMs    -> auto-loop period (ms).
 * cfg.isReady       -> optional () => boolean probe for tools whose draw()
 *                      paints asynchronously (SVG rasterisation, image
 *                      loads). While it returns false, downloads are
 *                      refused with a "still rendering" status instead of
 *                      saving a blank / half-painted canvas.
 *
 * Everything (canvas size, autosave, format, width/height) is centralised here
 * so the generated image dimensions are pushed live into draw().
 */
export function useStockGenerator({
  draw,
  buildSvg,
  fileBase = () => 'design',
  format: initFormat = 'png',
  auto: initAuto = false,
  autoDownload: initAutoDownload = false,
  intervalMs = 2500,
  isReady,
}) {
  const canvasRef = useRef(null);
  const drawRef = useRef(draw);
  const svgRef = useRef(buildSvg);
  const readyRef = useRef(isReady);

  const [format, setFormat] = useState(initFormat);
  const [auto, setAuto] = useState(initAuto);
  const [autosave, setAutosave] = useState(initAutoDownload);
  const [interval, setInterval] = useState(intervalMs);
  const [status, setStatus] = useState('');

  drawRef.current = draw;
  svgRef.current = buildSvg;
  readyRef.current = isReady;

  const doDraw = useCallback(() => {
    drawRef.current && drawRef.current(canvasRef.current);
    return canvasRef.current;
  }, []);

  const save = useCallback(
    async (canvas, fmt) => {
      if (!canvas) return;
      // Async-painting tools (SVG rasterisation, image loads) report
      // readiness through isReady; refuse the download while the canvas
      // is still blank instead of handing the user an empty file.
      if (readyRef.current && !readyRef.current()) {
        setStatus('Still rendering — try again in a moment');
        return;
      }
      const resolved = resolveFormat(fmt);
      const ext = extFor(resolved);
      let vector = null;
      // Only build the vector payload when a vector format was actually
      // requested. For png/jpg we skip buildSvg entirely — this guarantees
      // raster downloads always work and never fail on a bad vector builder.
      const wantsVector = resolved === 'svg' || resolved === 'eps' || resolved === 'ai';
      if (wantsVector && svgRef.current && typeof svgRef.current === 'function') {
        try {
          const built = await svgRef.current();
          vector = toVectorPayload(built, canvas);
        } catch {
          vector = null; // fall through to raster-in-SVG rather than abort
        }
        // EPS: the Magic Layer converter keeps gradients (smooth shading),
        // embedded images, clip paths and text; the legacy one flattened
        // every gradient to its first stop. Legacy stays as the fallback.
        if (resolved === 'eps' && vector && vector.svg) {
          try {
            const eps = await richSvgToEps(vector.svg, fileBase());
            if (eps && eps.length > 200) vector = { ...vector, eps };
          } catch { /* keep legacy EPS */ }
        }
      }
      downloadCanvas(canvas, `${fileBase()}.${ext}`, resolved, 0.92, vector);
      setStatus(`✓ Saved as ${resolved.toUpperCase()}`);
    },
    [fileBase]
  );

  const generate = useCallback(() => {
    const canvas = doDraw();
    if (canvas) setStatus(`✓ Generated (${canvas.width}×${canvas.height})`);
    return canvas;
  }, [doDraw]);

  const download = useCallback(() => {
    save(canvasRef.current, format);
  }, [format, save]);

  // Auto loop: generate, and download every tick when auto-save is on.
  useEffect(() => {
    if (!auto) return;
    const id = setInterval(() => {
      const canvas = generate();
      if (autosave) save(canvas, format);
    }, Math.max(300, interval));
    return () => clearInterval(id);
  }, [auto, autosave, interval, generate, save, format]);

  // Draw a first frame once mounted so the preview is never blank.
  useEffect(() => {
    doDraw();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return {
    canvasRef,
    format, setFormat,
    auto, setAuto,
    autosave, setAutosave,
    interval, setInterval,
    generate, download,
    status,
  };
}