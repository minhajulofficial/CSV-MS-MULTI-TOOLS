// Shared engine + helpers for the Stock Image Builder.
// All 15 generators funnel drawing + controls through useStockGenerator, so
// auto-generate, auto-download, interval, format and SVG export behave
// identically and reliably across every tool.

import { useState, useEffect, useRef, useCallback } from 'react';

export const rand = (min, max) => Math.random() * (max - min) + min;
export const randInt = (min, max) => Math.floor(rand(min, max + 1));
export const pick = (arr) => arr[randInt(0, arr.length - 1)];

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
  if (format === 'jpg' || format === 'jpeg') return 'jpg';
  return 'png';
};

export const resolveFormat = (format) => {
  if (format === 'random') return Math.random() < 0.5 ? (Math.random() < 0.5 ? 'png' : 'jpg') : 'svg';
  return format;
};

// Download from a canvas, honouring the format.
// - png/jpg : raster Blob.
// - svg     : true vector when `svgText` is supplied; otherwise the raster is
//             embedded inside an <svg> and shipped as a Blob. NEVER materialised
//             as a giant data-URL (browsers truncate those and the download fails).
export function downloadCanvas(canvas, filename, format = 'png', quality = 0.92, svgText) {
  if (format === 'svg') {
    const vector = svgText && svgText.trim().startsWith('<svg');
    const blob = vector
      ? new Blob([svgText], { type: 'image/svg+xml;charset=utf-8' })
      : rasterToSvgBlob(canvas);
    if (blob) blobDownload(blob, filename);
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
}) {
  const canvasRef = useRef(null);
  const drawRef = useRef(draw);
  const svgRef = useRef(buildSvg);

  const [format, setFormat] = useState(initFormat);
  const [auto, setAuto] = useState(initAuto);
  const [autosave, setAutosave] = useState(initAutoDownload);
  const [interval, setInterval] = useState(intervalMs);
  const [status, setStatus] = useState('');

  drawRef.current = draw;
  svgRef.current = buildSvg;

  const doDraw = useCallback(() => {
    drawRef.current && drawRef.current(canvasRef.current);
    return canvasRef.current;
  }, []);

  const save = useCallback(
    (canvas, fmt) => {
      if (!canvas) return;
      const resolved = resolveFormat(fmt);
      const ext = extFor(resolved);
      const svgText = svgRef.current && typeof svgRef.current === 'function' ? svgRef.current() : null;
      downloadCanvas(canvas, `${fileBase()}.${ext}`, resolved, 0.92, svgText);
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