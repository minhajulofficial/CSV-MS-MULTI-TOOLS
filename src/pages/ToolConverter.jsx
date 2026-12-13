// File converter for microstock contributors.
//
// Three modes, all browser-side:
//   • image -> image  (PNG / JPG / WebP via Canvas + toBlob; BMP accepted as input only)
//   • images -> PDF   (multi-image merge, page size + orientation + fit
//                      options, single combined PDF — pdf-lib)
//   • PDF    -> images (per-page render to PNG/JPG via pdfjs-dist)
//
// Heavy deps (pdf-lib, pdfjs-dist) are dynamically imported on first use
// so the route's main JS chunk stays small.

import React, {
  useCallback, useEffect, useMemo, useRef, useState,
} from 'react';
import {
  Upload, FileSymlink, X, Download, Loader2,
  Image as ImageIcon, Trash2, FileText, ImageDown, Layers, Plus,
  Minimize2,
} from 'lucide-react';
import Topbar from '../components/Topbar';
import AdSlot from '../components/AdSlot';
import ToolNav from '../components/ToolNav';
import Footer from '../components/Footer';
import SiteMeta from '../components/SiteMeta';
import { getToolSeo } from '../data/toolSeo';
import { useToast } from '../contexts/ToastContext';
import { useSiteSettings } from '../contexts/SettingsContext';
import { getToolUploadLimit } from '../services/userService';
import { useToolGate } from '../hooks/useToolGate';
import ToolGateBanner, { CreditCostBadge } from '../components/ToolGateBanner';

const MODES = [
  {
    id: 'img2img',
    label: 'Image → Image',
    blurb: 'Convert PNG, JPG, JPEG, WebP — and BMP files — to PNG, JPG or WebP.',
    Icon: ImageIcon,
    accept: 'image/png,image/jpeg,image/webp,image/bmp,image/gif',
  },
  {
    id: 'img2pdf',
    label: 'Images → PDF',
    blurb: 'Merge multiple images into one combined PDF document.',
    Icon: FileText,
    accept: 'image/png,image/jpeg,image/webp',
  },
  {
    id: 'pdf2img',
    label: 'PDF → Images',
    blurb: 'Split each PDF page into a separate PNG or JPG.',
    Icon: ImageDown,
    accept: 'application/pdf',
  },
];

const IMG_FORMATS = [
  { id: 'png',  ext: 'png',  mime: 'image/png',  label: 'PNG',  blurb: 'Lossless · keeps transparency', alpha: true  },
  { id: 'jpg',  ext: 'jpg',  mime: 'image/jpeg', label: 'JPG',  blurb: 'Smallest · stock-friendly',     alpha: false },
  { id: 'jpeg', ext: 'jpeg', mime: 'image/jpeg', label: 'JPEG', blurb: 'Same as JPG (just .jpeg)',      alpha: false },
  { id: 'webp', ext: 'webp', mime: 'image/webp', label: 'WebP', blurb: 'Modern · ~30% smaller',         alpha: true  },
];

const PAGE_SIZES = [
  { id: 'a4',       label: 'A4',         w: 595,  h: 842  }, // 72 dpi pts
  { id: 'letter',   label: 'US Letter',  w: 612,  h: 792  },
  { id: 'legal',    label: 'US Legal',   w: 612,  h: 1008 },
  { id: 'a3',       label: 'A3',         w: 842,  h: 1191 },
  { id: 'a5',       label: 'A5',         w: 420,  h: 595  },
  { id: 'square',   label: 'Square (1:1)', w: 595, h: 595  },
  { id: 'auto',     label: 'Auto (image size)', w: 0, h: 0 },
];

const FIT_MODES = [
  { id: 'contain', label: 'Contain', blurb: 'Whole image fits the page (may add margins).' },
  { id: 'cover',   label: 'Cover',   blurb: 'Image fills the page (may crop edges).' },
  { id: 'stretch', label: 'Stretch', blurb: 'Squish image to fit page exactly.' },
];

const PDF_RENDER_DPI = [
  { id: 72,  label: '72 dpi',  blurb: 'Web · smallest' },
  { id: 150, label: '150 dpi', blurb: 'Print · balanced' },
  { id: 300, label: '300 dpi', blurb: 'Stock · sharpest' },
];

const MAX_FILE_BYTES = 50 * 1024 * 1024;
// MAX_BATCH_FILES is now admin-configurable via settings.tools.converter.uploadLimit
// (read at render-time below). 0 / blank → Infinity (no batch cap).

function uid() {
  return `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

function formatBytes(bytes) {
  if (!bytes) return '';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function loadImageElement(src) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = reject;
    img.src = src;
  });
}

async function fileToImage(file) {
  const url = URL.createObjectURL(file);
  try {
    const img = await loadImageElement(url);
    return { img, url };
  } catch (err) {
    URL.revokeObjectURL(url);
    throw err;
  }
}

async function canvasToBlob(canvas, mime, quality) {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (b) => (b ? resolve(b) : reject(new Error('Could not encode image.'))),
      mime,
      quality,
    );
  });
}

// ---- Image -> Image -----------------------------------------------------

async function convertImage(file, format, qualityPct) {
  const fmt = IMG_FORMATS.find((f) => f.id === format) || IMG_FORMATS[0];
  const { img, url } = await fileToImage(file);
  try {
    const canvas = document.createElement('canvas');
    canvas.width = img.naturalWidth;
    canvas.height = img.naturalHeight;
    const ctx = canvas.getContext('2d');
    if (!fmt.alpha) {
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
    }
    ctx.drawImage(img, 0, 0);
    const quality = Math.max(0.4, Math.min(1, qualityPct / 100));
    const blob = await canvasToBlob(canvas, fmt.mime, quality);
    return { blob, ext: fmt.ext, mime: fmt.mime };
  } finally {
    URL.revokeObjectURL(url);
  }
}

// ---- Images -> PDF ------------------------------------------------------

// EXIF orientation of a JPEG (1 = upright; 0 when unknown).
function jpegOrientation(buf) {
  try {
    const v = new DataView(buf);
    if (v.getUint16(0) !== 0xFFD8) return 0;
    let o = 2;
    while (o + 4 < v.byteLength) {
      const marker = v.getUint16(o);
      const len = v.getUint16(o + 2);
      if (marker === 0xFFE1 && v.getUint32(o + 4) === 0x45786966) {
        const t = o + 10;
        const le = v.getUint16(t) === 0x4949;
        const ifd = t + v.getUint32(t + 4, le);
        const count = v.getUint16(ifd, le);
        for (let i = 0; i < count; i += 1) {
          const e = ifd + 2 + (i * 12);
          if (v.getUint16(e, le) === 0x0112) return v.getUint16(e + 8, le);
        }
        return 1;
      }
      if ((marker & 0xFF00) !== 0xFF00) break;
      o += 2 + len;
    }
  } catch { /* not a readable JPEG */ }
  return 1;
}

async function imagesToPdf(files, opts) {
  const { pageSize, orientation, fit, marginPct } = opts;
  const { PDFDocument } = await import('pdf-lib');
  const pdf = await PDFDocument.create();

  for (const file of files) {
    const buf = await file.arrayBuffer();
    let embedded;
    if (/^image\/png$/i.test(file.type)) {
      embedded = await pdf.embedPng(buf);
    } else if (/^image\/jpe?g$/i.test(file.type) && jpegOrientation(buf) <= 1) {
      embedded = await pdf.embedJpg(buf);
    } else {
      // Rotated phone photos (EXIF orientation > 1) and other formats are
      // redrawn through a canvas, which applies the EXIF rotation — pdf-lib
      // would embed the raw sensor orientation (sideways pages).
      const { img, url } = await fileToImage(file);
      const canvas = document.createElement('canvas');
      canvas.width = img.naturalWidth;
      canvas.height = img.naturalHeight;
      const ctx = canvas.getContext('2d');
      // A rotated JPEG stays a JPEG (smaller PDF); the rest go via PNG.
      const asJpg = /^image\/jpe?g$/i.test(file.type);
      if (asJpg) { ctx.fillStyle = '#ffffff'; ctx.fillRect(0, 0, canvas.width, canvas.height); }
      ctx.drawImage(img, 0, 0);
      const blob = await canvasToBlob(canvas, asJpg ? 'image/jpeg' : 'image/png', asJpg ? 0.92 : 1);
      URL.revokeObjectURL(url);
      const reBuf = await blob.arrayBuffer();
      embedded = asJpg ? await pdf.embedJpg(reBuf) : await pdf.embedPng(reBuf);
    }

    const sizeDef = PAGE_SIZES.find((p) => p.id === pageSize) || PAGE_SIZES[0];
    let pageW = sizeDef.w;
    let pageH = sizeDef.h;
    if (sizeDef.id === 'auto') {
      pageW = embedded.width;
      pageH = embedded.height;
    } else if (orientation === 'landscape' && pageW < pageH) {
      [pageW, pageH] = [pageH, pageW];
    } else if (orientation === 'portrait' && pageW > pageH) {
      [pageW, pageH] = [pageH, pageW];
    }

    const page = pdf.addPage([pageW, pageH]);
    const margin = (Math.max(0, Math.min(20, Number(marginPct) || 0)) / 100) * Math.min(pageW, pageH);
    const innerW = Math.max(1, pageW - margin * 2);
    const innerH = Math.max(1, pageH - margin * 2);

    let drawW = innerW;
    let drawH = innerH;
    if (fit === 'contain') {
      const scale = Math.min(innerW / embedded.width, innerH / embedded.height);
      drawW = embedded.width * scale;
      drawH = embedded.height * scale;
    } else if (fit === 'cover') {
      const scale = Math.max(innerW / embedded.width, innerH / embedded.height);
      drawW = embedded.width * scale;
      drawH = embedded.height * scale;
    }

    const x = margin + (innerW - drawW) / 2;
    const y = margin + (innerH - drawH) / 2;
    page.drawImage(embedded, { x, y, width: drawW, height: drawH });
  }

  const bytes = await pdf.save();
  return new Blob([bytes], { type: 'application/pdf' });
}

// ---- PDF -> Images ------------------------------------------------------

// PDF -> images caps: rendering every page of a long PDF at 300 dpi would
// OOM the tab (one canvas + blob + object URL per page), so render at most
// the first MAX_PDF_PAGES pages and shrink any single page past the pixel
// budget instead of allocating a giant canvas.
const MAX_PDF_PAGES = 50;
const MAX_PDF_PAGE_PIXELS = 64 * 1024 * 1024;

let _pdfjsLib = null;
// Worker CDNs, tried in order. pdf.js loads the worker lazily, so a dead
// CDN would otherwise fail the whole PDF -> images mode with a cryptic
// worker error — probe first and fail with a clear message when both are down.
const PDF_WORKER_CDNS = [
  (ver) => `https://unpkg.com/pdfjs-dist@${ver}/build/pdf.worker.min.mjs`,
  (ver) => `https://cdn.jsdelivr.net/npm/pdfjs-dist@${ver}/build/pdf.worker.min.mjs`,
];

async function pickPdfWorkerSrc(ver) {
  for (const buildSrc of PDF_WORKER_CDNS) {
    const src = buildSrc(ver);
    try {
      const ctrl = new AbortController();
      const timer = setTimeout(() => ctrl.abort(), 8000);
      try {
        const res = await fetch(src, { signal: ctrl.signal });
        if (res.ok) return src;
      } finally {
        clearTimeout(timer);
      }
    } catch {
      // Unreachable / blocked — try the next CDN.
    }
  }
  return null;
}

async function getPdfJs() {
  if (_pdfjsLib) return _pdfjsLib;
  const lib = await import('pdfjs-dist/build/pdf.mjs');
  const ver = lib.version || '5.6.205';
  const workerSrc = await pickPdfWorkerSrc(ver);
  if (!workerSrc) {
    throw new Error('Could not load the PDF worker from unpkg or jsDelivr. Check your connection and try again.');
  }
  lib.GlobalWorkerOptions.workerSrc = workerSrc;
  _pdfjsLib = lib;
  return lib;
}

async function pdfToImages(file, opts) {
  const { format, qualityPct, dpi } = opts;
  const fmt = IMG_FORMATS.find((f) => f.id === format) || IMG_FORMATS[0];
  const lib = await getPdfJs();
  const buf = await file.arrayBuffer();
  const doc = await lib.getDocument({ data: buf }).promise;
  const totalPages = doc.numPages;
  const pageCount = Math.min(totalPages, MAX_PDF_PAGES);
  const pages = [];
  const scale = (Number(dpi) || 150) / 72;
  try {
    for (let i = 1; i <= pageCount; i += 1) {
      // eslint-disable-next-line no-await-in-loop
      const page = await doc.getPage(i);
      let viewport = page.getViewport({ scale });
      const px = Math.ceil(viewport.width) * Math.ceil(viewport.height);
      if (px > MAX_PDF_PAGE_PIXELS) {
        viewport = page.getViewport({ scale: scale * Math.sqrt(MAX_PDF_PAGE_PIXELS / px) });
      }
      const canvas = document.createElement('canvas');
      canvas.width = Math.ceil(viewport.width);
      canvas.height = Math.ceil(viewport.height);
      const ctx = canvas.getContext('2d');
      if (!fmt.alpha) {
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
      }
      // eslint-disable-next-line no-await-in-loop
      await page.render({ canvasContext: ctx, viewport, canvas }).promise;
      const quality = Math.max(0.4, Math.min(1, qualityPct / 100));
      // eslint-disable-next-line no-await-in-loop
      const blob = await canvasToBlob(canvas, fmt.mime, quality);
      pages.push({ index: i, blob, ext: fmt.ext });
    }
  } finally {
    await doc.cleanup();
  }
  return { pages, totalPages, renderedPages: pageCount };
}

// -----------------------------------------------------------------------
// Compressor
// -----------------------------------------------------------------------

function formatPct(saved) {
  if (saved <= 0) return '0%';
  return `-${Math.round(saved)}%`;
}

// Median-cut palette (up to `k` colours, alpha included) from a pixel
// sample, then a nearest-colour map with a 15-bit+alpha cache. A PNG with
// few distinct colours deflates far better, so this is what makes PNG
// "compression" actually shrink files while keeping transparency.
function quantizeRgba(data, k) {
  const n = data.length / 4;
  const step = Math.max(1, Math.floor(n / 60000));
  const sample = [];
  for (let i = 0; i < n; i += step) {
    const o = i * 4;
    sample.push([data[o], data[o + 1], data[o + 2], data[o + 3]]);
  }
  let boxes = [sample];
  while (boxes.length < k) {
    let bi = -1;
    let bestRange = -1;
    let bestCh = 0;
    for (let i = 0; i < boxes.length; i += 1) {
      const box = boxes[i];
      if (box.length < 2) continue;
      for (let c = 0; c < 4; c += 1) {
        let lo = 255;
        let hi = 0;
        for (const px of box) { if (px[c] < lo) lo = px[c]; if (px[c] > hi) hi = px[c]; }
        if (hi - lo > bestRange) { bestRange = hi - lo; bi = i; bestCh = c; }
      }
    }
    if (bi < 0 || bestRange <= 0) break;
    const box = boxes[bi].sort((p, q) => p[bestCh] - q[bestCh]);
    const mid = box.length >> 1;
    boxes = [...boxes.slice(0, bi), box.slice(0, mid), box.slice(mid), ...boxes.slice(bi + 1)];
  }
  const pal = boxes.filter((b) => b.length).map((box) => {
    const sum = [0, 0, 0, 0];
    for (const px of box) { sum[0] += px[0]; sum[1] += px[1]; sum[2] += px[2]; sum[3] += px[3]; }
    return sum.map((v) => Math.round(v / box.length));
  });
  const cache = new Map();
  for (let o = 0; o < data.length; o += 4) {
    const key = ((data[o] >> 3) << 15) | ((data[o + 1] >> 3) << 10) | ((data[o + 2] >> 3) << 5) | (data[o + 3] >> 3);
    let best = cache.get(key);
    if (best === undefined) {
      let bd = Infinity;
      for (let j = 0; j < pal.length; j += 1) {
        const c = pal[j];
        const dr = c[0] - data[o];
        const dg = c[1] - data[o + 1];
        const db = c[2] - data[o + 2];
        const da = c[3] - data[o + 3];
        const d = (dr * dr) + (dg * dg) + (db * db) + (da * da * 2);
        if (d < bd) { bd = d; best = j; }
      }
      cache.set(key, best);
    }
    const c = pal[best];
    data[o] = c[0]; data[o + 1] = c[1]; data[o + 2] = c[2]; data[o + 3] = c[3];
  }
}

const COMPRESS_OUT = {
  'image/jpeg': { mime: 'image/jpeg', ext: 'jpg' },
  'image/webp': { mime: 'image/webp', ext: 'webp' },
  'image/png': { mime: 'image/png', ext: 'png' },
  // GIF / SVG flatten to PNG so transparency survives (was JPEG → black).
  'image/gif': { mime: 'image/png', ext: 'png' },
  'image/svg+xml': { mime: 'image/png', ext: 'png' },
};

function compressOutFor(file) {
  const t = file.type || '';
  if (COMPRESS_OUT[t]) return COMPRESS_OUT[t];
  if (/\.jpe?g$/i.test(file.name)) return COMPRESS_OUT['image/jpeg'];
  if (/\.webp$/i.test(file.name)) return COMPRESS_OUT['image/webp'];
  return COMPRESS_OUT['image/png'];
}

// Returns { blob, ext, kept } — `kept` when re-encoding would not have made
// the file smaller, in which case the original bytes are returned as-is.
async function compressImage(file, qualityPct) {
  const out = compressOutFor(file);
  const { img, url } = await fileToImage(file);
  try {
    const canvas = document.createElement('canvas');
    canvas.width = img.naturalWidth || 1024;
    canvas.height = img.naturalHeight || 1024;
    const ctx = canvas.getContext('2d', { willReadFrequently: out.mime === 'image/png' });
    if (out.mime === 'image/jpeg') {
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
    }
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    const q = Math.max(0.05, Math.min(1, qualityPct / 100));
    if (out.mime === 'image/png' && qualityPct < 100) {
      // Quality → palette size: 100 = lossless, 80 ≈ 256 colours, 5 ≈ 16.
      const k = Math.max(16, Math.min(256, Math.round(16 * (2 ** (qualityPct / 20)))));
      const im = ctx.getImageData(0, 0, canvas.width, canvas.height);
      quantizeRgba(im.data, k);
      ctx.putImageData(im, 0, 0);
    }
    const blob = await canvasToBlob(canvas, out.mime, q);
    const sameType = (file.type || '') === out.mime;
    if (sameType && blob.size >= file.size) {
      return { blob: file, ext: out.ext, kept: true };
    }
    return { blob, ext: out.ext, kept: false };
  } finally {
    URL.revokeObjectURL(url);
  }
}

function compressedName(item) {
  const name = item.file?.name || 'image';
  const stem = name.replace(/\.[^.]+$/, '');
  return `${stem}-compressed.${item.resultExt || 'jpg'}`;
}

function CompressorCard({ item, onQualityChange, onRemove }) {
  const saved = item.originalSize > 0 ? ((1 - (item.compressedSize || 0) / item.originalSize) * 100) : 0;
  const isSmaller = item.compressedSize && item.compressedSize < item.originalSize;
  // GIF and SVG are flattened to PNG (transparency kept); say so.
  const lossyNote = item.file?.type === 'image/gif'
    ? 'GIF → PNG: only the first frame is kept.'
    : item.file?.type === 'image/svg+xml'
      ? 'SVG → PNG: the vector is flattened to pixels.'
      : item.kept
        ? 'Already optimal at this quality — original kept.'
        : null;
  return (
    <div className="flex items-center gap-4 p-3 rounded-xl bg-gray-50 dark:bg-gray-800/50 border border-gray-200 dark:border-gray-700">
      <div className="w-16 h-16 rounded-lg overflow-hidden bg-gray-200 dark:bg-gray-700 shrink-0">
        {item.previewUrl ? (
          <img src={item.previewUrl} alt="" className="w-full h-full object-cover" />
        ) : (
          <div className="w-full h-full flex items-center justify-center text-gray-400"><ImageIcon size={20} /></div>
        )}
      </div>
      <div className="flex-1 min-w-0">
        <p className="text-xs font-bold truncate">{item.file?.name}</p>
        <div className="flex items-center gap-2 mt-0.5">
          <span className="text-[10px] text-gray-500">{formatBytes(item.originalSize)}</span>
          {item.status === 'done' && (
            <>
              <span className="text-[10px] text-gray-400">→</span>
              <span className={`text-[10px] font-bold ${isSmaller ? 'text-green-600 dark:text-green-400' : 'text-gray-500'}`}>{formatBytes(item.compressedSize)}</span>
              <span className={`text-[10px] font-bold px-1.5 py-0.5 rounded-full ${isSmaller ? 'bg-green-100 dark:bg-green-900/30 text-green-700 dark:text-green-300' : 'bg-gray-100 dark:bg-gray-800 text-gray-500'}`}>
                {formatPct(saved)}
              </span>
            </>
          )}
          {item.status === 'processing' && <Loader2 size={12} className="animate-spin text-indigo-500" />}
          {item.status === 'failed' && <span className="text-[10px] text-red-500">Failed</span>}
        </div>
        {lossyNote && <p className="text-[10px] text-amber-600 dark:text-amber-400 mt-0.5">{lossyNote}</p>}
        {item.status === 'done' && (
          <div className="flex items-center gap-2 mt-1.5">
            <span className="text-[9px] text-gray-400 w-8">Q:</span>
            <input type="range" min={5} max={100} step={1} value={item.quality}
              onChange={(e) => onQualityChange(item.id, Number(e.target.value))}
              className="flex-1 h-1" />
            <span className="text-[10px] font-bold text-gray-500 w-8 text-right">{item.quality}%</span>
          </div>
        )}
      </div>
      <div className="flex flex-col gap-1">
        {item.status === 'done' && item.resultBlob && (
          <button onClick={() => {
            const url = URL.createObjectURL(item.resultBlob);
            const a = document.createElement('a'); a.href = url;
            a.download = compressedName(item); document.body.appendChild(a); a.click(); a.remove();
            setTimeout(() => URL.revokeObjectURL(url), 60 * 1000);
          }} className="p-1.5 rounded-lg bg-green-500 text-white hover:bg-green-600 transition-colors" title="Download">
            <Download size={12} />
          </button>
        )}
        <button onClick={() => onRemove(item.id)} className="p-1.5 rounded-lg bg-gray-200 dark:bg-gray-700 text-gray-500 hover:bg-red-100 hover:text-red-500 transition-colors" title="Remove">
          <X size={12} />
        </button>
      </div>
    </div>
  );
}

function CompressorTool({ gate }) {
  const toast = useToast();
  const [items, setItems] = useState([]);
  const [processing, setProcessing] = useState(false);
  const [dragOver, setDragOver] = useState(false);
  const [defaultQuality, setDefaultQuality] = useState(80);
  const fileInputRef = useRef(null);
  const itemsRef = useRef(items);
  itemsRef.current = items;
  // CV-1/CV-2: one debounce timer per item + the set of items currently
  // re-encoding + the latest quality requested while a run was in flight.
  const recompressTimers = useRef({});
  const recompressingRef = useRef(new Set());
  const pendingQualityRef = useRef({});

  useEffect(() => () => {
    Object.values(recompressTimers.current).forEach((t) => clearTimeout(t));
    itemsRef.current.forEach((it) => { if (it.previewUrl) URL.revokeObjectURL(it.previewUrl); });
  }, []);

  function addFiles(fileList) {
    const accepted = ['image/jpeg', 'image/png', 'image/webp', 'image/gif', 'image/svg+xml'];
    const arr = Array.from(fileList || []).filter((f) => accepted.includes(f.type) || /\.(jpe?g|png|webp|gif|svg)$/i.test(f.name));
    if (!arr.length) { toast.error('Only JPG, PNG, WebP, GIF, SVG allowed.'); return; }
    const newItems = arr.map((f) => ({
      id: uid(), file: f, previewUrl: URL.createObjectURL(f), originalSize: f.size,
      compressedSize: 0, quality: defaultQuality, status: 'queued', resultBlob: null,
    }));
    // CV-9: warn once per add — GIF/SVG content does not survive the JPEG
    // re-encode below, so the user should know before compressing.
    if (arr.some((f) => f.type === 'image/gif' || f.type === 'image/svg+xml')) {
      toast.warn('GIF and SVG images are flattened to PNG — GIF animation is lost.');
    }
    setItems((prev) => [...prev, ...newItems]);
  }

  function removeItem(id) {
    setItems((prev) => {
      const it = prev.find((x) => x.id === id);
      if (it?.previewUrl) URL.revokeObjectURL(it.previewUrl);
      return prev.filter((x) => x.id !== id);
    });
  }

  function clearAll() {
    items.forEach((it) => { if (it.previewUrl) URL.revokeObjectURL(it.previewUrl); });
    setItems([]);
  }

  async function compressAll() {
    if (!items.length) return;
    if (!gate.allowed) { toast.error('Access denied.'); return; }
    // CV-7: already-done items are not re-processed.
    const todo = items.filter((it) => it.status !== 'done');
    if (!todo.length) { toast.info('All images are already compressed.'); return; }
    setProcessing(true);
    let done = 0;
    for (const it of todo) {
      setItems((prev) => prev.map((x) => x.id === it.id ? { ...x, status: 'processing' } : x));
      try {
        const res = await compressImage(it.file, it.quality);
        done++;
        setItems((prev) => prev.map((x) => x.id === it.id ? { ...x, status: 'done', compressedSize: res.blob.size, resultBlob: res.blob, resultExt: res.ext, kept: res.kept } : x));
      } catch {
        setItems((prev) => prev.map((x) => x.id === it.id ? { ...x, status: 'failed' } : x));
      }
    }
    setProcessing(false);
    // CV-7: honest toast — a 0-success run is an error, not a success.
    if (done === 0) toast.error(`Compression failed for all ${todo.length} image${todo.length === 1 ? '' : 's'}.`);
    else if (done < todo.length) toast.success(`Compressed ${done} of ${todo.length} images (${todo.length - done} failed).`);
    else toast.success(`Compressed ${done} of ${todo.length} images.`);
  }

  // CV-1: store the new quality in state immediately (so the slider never
  // snaps back) and CV-2: debounce the re-encode so one drag is one run.
  function handleQualityChange(id, quality) {
    const q = Math.max(5, Math.min(100, Number(quality) || 80));
    setItems((prev) => prev.map((x) => x.id === id ? { ...x, quality: q } : x));
    if (recompressTimers.current[id]) clearTimeout(recompressTimers.current[id]);
    recompressTimers.current[id] = setTimeout(() => {
      delete recompressTimers.current[id];
      recompressItem(id, q);
    }, 350);
  }

  async function recompressItem(id, quality) {
    const it = itemsRef.current.find((x) => x.id === id);
    if (!it) return;
    const q = quality ?? it.quality;
    // CV-2: in-flight guard — a second request while one is running is
    // remembered as the latest quality and runs once, after this one.
    if (recompressingRef.current.has(id)) {
      pendingQualityRef.current[id] = q;
      return;
    }
    recompressingRef.current.add(id);
    setItems((prev) => prev.map((x) => x.id === id ? { ...x, status: 'processing', quality: q } : x));
    try {
      const res = await compressImage(it.file, q);
      setItems((prev) => prev.map((x) => x.id === id ? { ...x, status: 'done', quality: q, compressedSize: res.blob.size, resultBlob: res.blob, resultExt: res.ext, kept: res.kept } : x));
    } catch {
      setItems((prev) => prev.map((x) => x.id === id ? { ...x, status: 'failed', quality: q } : x));
    } finally {
      recompressingRef.current.delete(id);
      const pending = pendingQualityRef.current[id];
      delete pendingQualityRef.current[id];
      if (pending !== undefined && pending !== q) recompressItem(id, pending);
    }
  }

  // One file downloads directly; several go into one ZIP (browsers block
  // a burst of separate downloads after the first few).
  async function downloadAll() {
    const ready = items.filter((it) => it.status === 'done' && it.resultBlob);
    if (!ready.length) return;
    let blob = ready[0].resultBlob;
    let name = compressedName(ready[0]);
    if (ready.length > 1) {
      const JSZip = (await import('jszip')).default;
      const zip = new JSZip();
      const used = new Set();
      ready.forEach((it) => {
        let n = compressedName(it);
        for (let i = 2; used.has(n); i += 1) n = compressedName(it).replace(/(\.[^.]+)$/, `-${i}$1`);
        used.add(n);
        zip.file(n, it.resultBlob);
      });
      blob = await zip.generateAsync({ type: 'blob' });
      name = 'compressed-images.zip';
    }
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a'); a.href = url; a.download = name;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 60 * 1000);
  }

  // CV-3: totals count DONE items only — a queued item's compressedSize is
  // 0, so including it inflated the claimed saving. The bar only shows once
  // every item is done, so the % can never describe a half-finished queue.
  const doneItems = items.filter((x) => x.status === 'done');
  const totalOrig = doneItems.reduce((s, x) => s + x.originalSize, 0);
  const totalComp = doneItems.reduce((s, x) => s + (x.compressedSize || 0), 0);
  const totalSaved = totalOrig > 0 ? ((1 - totalComp / totalOrig) * 100) : 0;
  const doneCount = doneItems.length;
  const allDone = items.length > 0 && doneCount === items.length;

  return (
    <>
      {/* Drop zone */}
      <div
        onDragOver={(e) => { e.preventDefault(); setDragOver(true); }}
        onDragLeave={() => setDragOver(false)}
        onDrop={(e) => { e.preventDefault(); setDragOver(false); addFiles(e.dataTransfer.files); }}
        onClick={() => fileInputRef.current?.click()}
        className={`relative border-2 border-dashed rounded-2xl p-8 text-center cursor-pointer transition-all ${dragOver ? 'border-indigo-500 bg-indigo-50 dark:bg-indigo-900/10' : 'border-gray-300 dark:border-gray-700 hover:border-indigo-400'}`}
      >
        <input ref={fileInputRef} type="file" multiple accept="image/jpeg,image/png,image/webp,image/gif,image/svg+xml" className="hidden" onChange={(e) => { addFiles(e.target.files); e.target.value = ''; }} />
        <Upload size={28} className={`mx-auto mb-2 ${dragOver ? 'text-indigo-500' : 'text-gray-400'}`} />
        <p className="text-sm font-bold">Drop images here or click to browse</p>
        <p className="text-[11px] text-gray-400 mt-1">JPG, PNG, WebP, GIF, SVG — up to 50 MB each</p>
      </div>

      {items.length > 0 && (
        <div className="mt-4 space-y-3">
          {/* Summary bar */}
          {allDone && (
            <div className="flex items-center gap-3 p-3 rounded-xl bg-green-50 dark:bg-green-900/10 border border-green-200 dark:border-green-800">
              <div className="w-10 h-10 rounded-full border-[3px] border-green-500 flex items-center justify-center shrink-0">
                <span className="text-[10px] font-extrabold text-green-600 dark:text-green-400">{Math.round(totalSaved)}%</span>
              </div>
              <div className="flex-1">
                <p className="text-xs font-bold text-green-700 dark:text-green-300">Your images are now {Math.round(totalSaved)}% smaller!</p>
                <p className="text-[10px] text-green-600 dark:text-green-400">{formatBytes(totalOrig)} → {formatBytes(totalComp)}</p>
              </div>
            </div>
          )}

          {/* File cards */}
          {items.map((it) => (
            <CompressorCard key={it.id} item={it} onQualityChange={handleQualityChange} onRemove={removeItem} />
          ))}

          {/* Controls */}
          <div className="flex items-center gap-3 pt-2">
            <div className="flex items-center gap-2">
              <span className="text-[10px] font-bold text-gray-500">Default Q:</span>
              <input type="range" min={5} max={100} step={1} value={defaultQuality}
                onChange={(e) => setDefaultQuality(Number(e.target.value))}
                className="w-20 h-1" />
              <span className="text-[10px] font-bold text-gray-500 w-8">{defaultQuality}%</span>
            </div>
            <button onClick={clearAll} className="px-3 py-1.5 rounded-lg text-[10px] font-bold uppercase tracking-wider bg-gray-200 dark:bg-gray-700 text-gray-600 dark:text-gray-300 hover:bg-gray-300 dark:hover:bg-gray-600 transition-colors">
              Clear
            </button>
            <div className="flex-1" />
            <button onClick={compressAll} disabled={processing || !items.length || !gate.allowed}
              className="px-4 py-2 rounded-xl bg-indigo-500 hover:bg-indigo-600 disabled:opacity-50 text-white text-xs font-bold uppercase tracking-wider inline-flex items-center gap-1.5 transition-all">
              {processing ? <><Loader2 size={12} className="animate-spin" /> Compressing…</> : <><Minimize2 size={12} /> Compress {items.length}</>}
            </button>
            {doneCount > 0 && (
              <button onClick={downloadAll} className="px-4 py-2 rounded-xl border border-green-300 dark:border-green-700 text-green-600 dark:text-green-300 text-xs font-bold uppercase tracking-wider inline-flex items-center gap-1.5 hover:bg-green-50 dark:hover:bg-green-900/10 transition-colors">
                <Download size={12} /> Save All ({doneCount})
              </button>
            )}
          </div>
        </div>
      )}
    </>
  );
}

// -----------------------------------------------------------------------

function statusBadge(status) {
  switch (status) {
    case 'queued':     return { text: 'Queued',    cls: 'bg-gray-100 text-gray-600 dark:bg-gray-800 dark:text-gray-300' };
    case 'processing': return { text: 'Working',   cls: 'bg-indigo-100 text-indigo-700 dark:bg-indigo-900/40 dark:text-indigo-300' };
    case 'done':       return { text: 'Done',      cls: 'bg-green-100 text-green-700 dark:bg-green-900/40 dark:text-green-300' };
    case 'failed':     return { text: 'Failed',    cls: 'bg-red-100 text-red-700 dark:bg-red-900/40 dark:text-red-300' };
    default:           return { text: status,      cls: 'bg-gray-100 text-gray-600 dark:bg-gray-800 dark:text-gray-300' };
  }
}

export default function ToolConverter() {
  const toast = useToast();
  const { settings: siteSettings } = useSiteSettings();
  const maxBatchFiles = getToolUploadLimit(siteSettings, 'converter');
  const hasBatchCap = Number.isFinite(maxBatchFiles);
  const gate = useToolGate('converter');

  const [toolTab, setToolTab] = useState('converter');

  const [mode, setMode] = useState('img2img');
  const modeDef = useMemo(() => MODES.find((m) => m.id === mode) || MODES[0], [mode]);

  const [items, setItems] = useState([]);
    const [processing, setProcessing] = useState(false);
  const [dragOver, setDragOver] = useState(false);

  // img2img settings
  const [imgFormat, setImgFormat] = useState('png');
  const [imgQuality, setImgQuality] = useState(92);

  // img2pdf settings
  const [pdfPageSize, setPdfPageSize] = useState('a4');
  const [pdfOrientation, setPdfOrientation] = useState('portrait');
  const [pdfFit, setPdfFit] = useState('contain');
  const [pdfMargin, setPdfMargin] = useState(5);
  const [pdfBlob, setPdfBlob] = useState(null);
  const [pdfBlobUrl, setPdfBlobUrl] = useState(null);

  // pdf2img settings
  const [pdfImgFormat, setPdfImgFormat] = useState('png');
  const [pdfImgQuality, setPdfImgQuality] = useState(92);
  const [pdfImgDpi, setPdfImgDpi] = useState(150);

  const fileInputRef = useRef(null);
  // CV-8: the unmount cleanup must read the LATEST items/pdfBlobUrl. The old
  // effect had empty deps and captured the initial (empty) state, so it
  // revoked nothing. Refs mirror the live values, like CompressorTool does.
  const itemsRef = useRef(items);
  itemsRef.current = items;
  const pdfBlobUrlRef = useRef(pdfBlobUrl);
  pdfBlobUrlRef.current = pdfBlobUrl;

  useEffect(() => () => {
    itemsRef.current.forEach((it) => {
      if (it.previewUrl) URL.revokeObjectURL(it.previewUrl);
      if (it.resultUrl)  URL.revokeObjectURL(it.resultUrl);
      if (it.pages) it.pages.forEach((p) => p.url && URL.revokeObjectURL(p.url));
    });
    if (pdfBlobUrlRef.current) URL.revokeObjectURL(pdfBlobUrlRef.current);
  }, []);

  function clearAll() {
    if (processing) return;
    items.forEach((it) => {
      if (it.previewUrl) URL.revokeObjectURL(it.previewUrl);
      if (it.resultUrl)  URL.revokeObjectURL(it.resultUrl);
      if (it.pages) it.pages.forEach((p) => p.url && URL.revokeObjectURL(p.url));
    });
    setItems([]);
    if (pdfBlobUrl) {
      URL.revokeObjectURL(pdfBlobUrl);
      setPdfBlobUrl(null);
    }
    setPdfBlob(null);
  }

  function switchMode(next) {
    if (processing) return;
    if (next === mode) return;
    clearAll();
    setMode(next);
  }

  function updateItem(id, patch) {
    setItems((curr) => curr.map((it) => (it.id === id ? { ...it, ...patch } : it)));
  }

  function removeItem(id) {
    setItems((curr) => curr.filter((it) => {
      if (it.id !== id) return true;
      if (it.previewUrl) URL.revokeObjectURL(it.previewUrl);
      if (it.resultUrl)  URL.revokeObjectURL(it.resultUrl);
      if (it.pages) it.pages.forEach((p) => p.url && URL.revokeObjectURL(p.url));
      return false;
    }));
  }

  const addFiles = useCallback(async (rawFiles) => {
    if (processing) return;
    const isPdfMode = mode === 'pdf2img';
    const allowMultiple = mode !== 'pdf2img';
    let valid = [];
    for (const f of rawFiles) {
      if (isPdfMode) {
        if (f.type !== 'application/pdf' && !/\.pdf$/i.test(f.name)) {
          toast.error(`${f.name}: not a PDF.`);
          continue;
        }
      } else if (!f.type.startsWith('image/')) {
        toast.error(`${f.name}: not an image.`);
        continue;
      }
      if (mode === 'img2img' && f.type === 'image/gif') {
        toast.warn(`${f.name}: GIF converts as a still image — animation is lost.`);
      }
      if (f.size > MAX_FILE_BYTES) {
        toast.error(`${f.name}: file too large (max ${formatBytes(MAX_FILE_BYTES)}).`);
        continue;
      }
      valid.push(f);
    }
    if (!allowMultiple) valid = valid.slice(0, 1);
    if (!valid.length) return;
    setItems((curr) => {
      const base = allowMultiple ? curr : [];
      let accepted;
      if (!hasBatchCap) {
        accepted = valid;
      } else {
        const remaining = maxBatchFiles - base.length;
        accepted = valid.slice(0, Math.max(0, remaining));
        if (valid.length > accepted.length) {
          toast.error(`Only ${accepted.length} of ${valid.length} files added (queue limit ${maxBatchFiles}).`);
        }
      }
      const next = accepted.map((file) => ({
        id: uid(),
        file,
        status: 'queued',
        previewUrl: file.type.startsWith('image/') ? URL.createObjectURL(file) : null,
        resultUrl: null,
        resultExt: null,
        resultSize: null,
        pages: null,
        error: '',
      }));
      return [...base, ...next];
    });
  }, [mode, processing, toast, hasBatchCap, maxBatchFiles]);

  function onFileChange(e) {
    const files = Array.from(e.target.files || []);
    if (files.length) addFiles(files);
    e.target.value = '';
  }

  function onDrop(e) {
    e.preventDefault();
    setDragOver(false);
    const files = Array.from(e.dataTransfer.files || []);
    if (files.length) addFiles(files);
  }

  async function runQueue() {
    if (processing) return;
    if (!items.length) {
      toast.error('Add at least one file first.');
      return;
    }
    const pre = gate.preflight();
    if (!pre.allowed) {
      if (pre.reason === 'sign-in-required') window.location.href = '/login';
      else toast.error('You can\'t run the converter right now. See the banner above for details.');
      return;
    }

    setProcessing(true);
    try {
      if (mode === 'img2img') {
        let imgAttempted = 0;
        for (const item of items) {
          if (item.status === 'done') continue;
          imgAttempted += 1;
          updateItem(item.id, { status: 'processing', error: '' });
          try {
            // eslint-disable-next-line no-await-in-loop
            const { blob, ext } = await convertImage(item.file, imgFormat, imgQuality);
            const url = URL.createObjectURL(blob);
            updateItem(item.id, { status: 'done', resultUrl: url, resultExt: ext, resultSize: blob.size });
          } catch (err) {
            updateItem(item.id, { status: 'failed', error: err?.message || 'Conversion failed.' });
          }
        }
        gate.charge({ mode: 'img2img', count: imgAttempted, format: imgFormat }).catch(() => {});
      } else if (mode === 'img2pdf') {
        if (pdfBlobUrl) {
          URL.revokeObjectURL(pdfBlobUrl);
          setPdfBlobUrl(null);
        }
        setItems((curr) => curr.map((it) => ({ ...it, status: 'processing', error: '' })));
        try {
          const blob = await imagesToPdf(items.map((it) => it.file), {
            pageSize: pdfPageSize,
            orientation: pdfOrientation,
            fit: pdfFit,
            marginPct: pdfMargin,
          });
          const url = URL.createObjectURL(blob);
          setPdfBlob(blob);
          setPdfBlobUrl(url);
          setItems((curr) => curr.map((it) => ({ ...it, status: 'done' })));
          gate.charge({ mode: 'img2pdf', count: items.length, pageSize: pdfPageSize }).catch(() => {});
        } catch (err) {
          toast.error(err?.message || 'PDF build failed.');
          setItems((curr) => curr.map((it) => ({ ...it, status: 'failed', error: err?.message || 'PDF build failed.' })));
        }
      } else if (mode === 'pdf2img') {
        let pdfAttempted = 0;
        for (const item of items) {
          if (item.status === 'done') continue;
          pdfAttempted += 1;
          updateItem(item.id, { status: 'processing', error: '' });
          try {
            // eslint-disable-next-line no-await-in-loop
            const { pages, totalPages, renderedPages } = await pdfToImages(item.file, {
              format: pdfImgFormat,
              qualityPct: pdfImgQuality,
              dpi: pdfImgDpi,
            });
            if (totalPages > renderedPages) {
              toast.warn(`This PDF has ${totalPages} pages — only the first ${renderedPages} were rendered (50-page limit).`);
            }
            const withUrls = pages.map((p) => ({ ...p, url: URL.createObjectURL(p.blob) }));
            updateItem(item.id, { status: 'done', pages: withUrls });
          } catch (err) {
            updateItem(item.id, { status: 'failed', error: err?.message || 'PDF read failed.' });
          }
        }
        gate.charge({ mode: 'pdf2img', count: pdfAttempted, format: pdfImgFormat }).catch(() => {});
      }
    } finally {
      setProcessing(false);
    }
  }

  async function downloadItem(item) {
    if (!item.resultUrl) return;
    const a = document.createElement('a');
    a.href = item.resultUrl;
    const baseName = (item.file?.name || 'image').replace(/\.[^.]+$/, '');
    a.download = `${baseName}.${item.resultExt || 'png'}`;
    document.body.appendChild(a);
    a.click();
    a.remove();
  }

  async function downloadAll() {
    if (mode === 'img2img') {
      const ready = items.filter((it) => it.status === 'done' && it.resultUrl);
      for (const it of ready) {
        // eslint-disable-next-line no-await-in-loop
        await downloadItem(it);
        // eslint-disable-next-line no-await-in-loop
        await new Promise((r) => setTimeout(r, 200));
      }
    } else if (mode === 'pdf2img') {
      const ready = items.flatMap((it) => (it.pages || []).map((p) => ({ ...p, base: (it.file?.name || 'document').replace(/\.[^.]+$/, '') })));
      for (const p of ready) {
        const a = document.createElement('a');
        a.href = p.url;
        a.download = `${p.base}-page-${String(p.index).padStart(3, '0')}.${p.ext}`;
        document.body.appendChild(a);
        a.click();
        a.remove();
        // eslint-disable-next-line no-await-in-loop
        await new Promise((r) => setTimeout(r, 150));
      }
    }
  }

  function downloadPdf() {
    if (!pdfBlobUrl) return;
    const a = document.createElement('a');
    a.href = pdfBlobUrl;
    a.download = `merged-${items.length}-images.pdf`;
    document.body.appendChild(a);
    a.click();
    a.remove();
  }

  const queueCount = items.length;
  const doneCount = useMemo(() => items.filter((it) => it.status === 'done').length, [items]);

  return (
    <div className="min-h-screen flex flex-col bg-gray-50 dark:bg-[#0a1a0f] text-gray-900 dark:text-gray-100 transition-colors">
      <SiteMeta {...(getToolSeo('converter') || {})} />
      <ToolNav />
      <Topbar hideSidebarToggle withToolNav onToggleSidebar={() => {}} />

      <main className="flex-1 pt-[56px] lg:pl-[var(--toolnav-w,220px)]">
        <AdSlot slotId="tools-top" />
        <div className="max-w-[1100px] mx-auto px-3 md:px-5 py-6">
          <header className="flex items-start gap-4 mb-6">
            <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-indigo-400 to-blue-600 text-white flex items-center justify-center shadow-lg shrink-0">
              <FileSymlink size={22} />
            </div>
            <div className="flex-1">
              <div className="flex items-center gap-2 flex-wrap">
                <h1 className="text-2xl md:text-3xl font-bold">File Converter</h1>
                <CreditCostBadge cost={gate.cost} />
              </div>
              <p className="text-xs text-gray-500 dark:text-gray-400 mt-1 max-w-2xl leading-relaxed">
                Convert images between PNG / JPG / WebP (BMP files accepted as input), merge multiple images into one PDF, or split a PDF back into images. Everything runs in your browser — files never upload to any server.
              </p>
            </div>
          </header>

          <ToolGateBanner gate={gate} toolLabel="File Converter" onSignIn={() => window.location.href = '/login'} />

          {/* Tool tabs */}
          <div className="flex gap-1 p-1 rounded-xl bg-gray-100 dark:bg-gray-800 mb-5 w-fit">
            {[
              { id: 'converter', label: 'Converter', Icon: FileSymlink },
              { id: 'compressor', label: 'Compressor', Icon: Minimize2 },
            ].map(({ id, label, Icon }) => (
              <button key={id} type="button" onClick={() => setToolTab(id)}
                className={`px-4 py-2 rounded-lg text-xs font-bold uppercase tracking-wider transition-all inline-flex items-center gap-1.5 ${toolTab === id ? 'bg-white dark:bg-gray-900 shadow text-indigo-600 dark:text-indigo-400' : 'text-gray-500 dark:text-gray-400 hover:text-gray-700 dark:hover:text-gray-300'}`}>
                <Icon size={13} /> {label}
              </button>
            ))}
          </div>

          {toolTab === 'compressor' ? (
            <CompressorTool gate={gate} />
          ) : (<>
          {/* Mode picker */}
          <div className="grid sm:grid-cols-3 gap-2 mb-5">
            {MODES.map((m) => {
              const active = m.id === mode;
              const Icon = m.Icon;
              return (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => switchMode(m.id)}
                  disabled={processing}
                  className={`text-left rounded-xl border p-3 transition-all ${
                    active
                      ? 'border-indigo-500 bg-indigo-50 dark:bg-indigo-900/20 shadow'
                      : 'border-gray-200 dark:border-gray-800 bg-white dark:bg-gray-900 hover:border-indigo-400'
                  }`}
                >
                  <div className="flex items-center gap-2 mb-1">
                    <Icon size={14} className={active ? 'text-indigo-500' : 'text-gray-400'} />
                    <span className="text-xs font-extrabold uppercase tracking-wider">{m.label}</span>
                  </div>
                  <p className="text-[11px] text-gray-500 dark:text-gray-400 leading-relaxed">{m.blurb}</p>
                </button>
              );
            })}
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_280px] gap-5">
            {/* Drop zone + queue */}
            <div className="bg-white dark:bg-gray-900 rounded-2xl border border-gray-200 dark:border-gray-800 p-4 md:p-5">
              {items.length === 0 ? (
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  onDragOver={(e) => { e.preventDefault(); setDragOver(true); }}
                  onDragLeave={() => setDragOver(false)}
                  onDrop={onDrop}
                  className={`w-full min-h-[260px] md:min-h-[360px] rounded-xl border-2 border-dashed flex flex-col items-center justify-center text-center px-4 transition-colors ${
                    dragOver
                      ? 'border-indigo-500 bg-indigo-50 dark:bg-indigo-900/20'
                      : 'border-gray-200 dark:border-gray-700 hover:border-indigo-400 dark:hover:border-indigo-500 hover:bg-gray-50 dark:hover:bg-gray-800/40'
                  }`}
                >
                  <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-indigo-400 to-blue-600 text-white flex items-center justify-center mb-3 shadow-md">
                    <Upload size={20} />
                  </div>
                  <p className="text-sm font-bold mb-1">
                    {mode === 'pdf2img' ? 'Drop a PDF here or click to browse' : 'Drop files here or click to browse'}
                  </p>
                  <p className="text-[11px] text-gray-500 dark:text-gray-400 max-w-md">
                    {mode === 'pdf2img'
                      ? `One PDF up to ${formatBytes(MAX_FILE_BYTES)}`
                      : mode === 'img2pdf'
                        ? `Multiple images merge into one PDF${hasBatchCap ? ` · up to ${maxBatchFiles} files` : ''}`
                        : `PNG, JPG, JPEG, WebP, BMP input${hasBatchCap ? ` · up to ${maxBatchFiles} files` : ''}`}
                  </p>
                </button>
              ) : (
                <div>
                  <div className="flex items-center justify-between mb-3">
                    <p className="text-xs font-bold uppercase tracking-wider text-gray-500 dark:text-gray-400">
                      Queue · {queueCount} {queueCount === 1 ? 'file' : 'files'}{doneCount ? ` · ${doneCount} done` : ''}
                    </p>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => fileInputRef.current?.click()}
                        disabled={processing}
                        className="text-[10px] font-bold uppercase tracking-wider px-2.5 py-1 rounded border border-gray-200 dark:border-gray-700 hover:border-indigo-400 transition-all inline-flex items-center gap-1 disabled:opacity-50"
                      >
                        <Plus size={11} /> Add
                      </button>
                      <button
                        type="button"
                        onClick={clearAll}
                        disabled={processing}
                        className="text-[10px] font-bold uppercase tracking-wider px-2.5 py-1 rounded border border-gray-200 dark:border-gray-700 hover:border-red-400 hover:text-red-600 transition-all inline-flex items-center gap-1 disabled:opacity-50"
                      >
                        <Trash2 size={11} /> Clear
                      </button>
                    </div>
                  </div>

                  <div className="space-y-2 max-h-[480px] overflow-auto pr-1">
                    {items.map((it) => {
                      const sb = statusBadge(it.status);
                      return (
                        <div
                          key={it.id}
                          className="border border-gray-200 dark:border-gray-800 rounded-xl p-2 flex items-center gap-3 bg-gray-50 dark:bg-gray-900/40"
                        >
                          <div className="w-12 h-12 rounded-md bg-gray-100 dark:bg-gray-800 flex items-center justify-center overflow-hidden shrink-0">
                            {it.previewUrl ? (
                              <img src={it.previewUrl} alt="" className="w-full h-full object-cover" />
                            ) : (
                              <FileText size={18} className="text-gray-400" />
                            )}
                          </div>
                          <div className="flex-1 min-w-0">
                            <p className="text-xs font-bold truncate">{it.file?.name || 'file'}</p>
                            <p className="text-[10px] text-gray-500 dark:text-gray-400">{formatBytes(it.file?.size || 0)}{it.resultSize ? ` → ${formatBytes(it.resultSize)}` : ''}</p>
                            {it.error && <p className="text-[10px] text-red-500 mt-0.5 truncate">{it.error}</p>}
                            {it.pages && (
                              <p className="text-[10px] text-indigo-500 mt-0.5">{it.pages.length} page{it.pages.length === 1 ? '' : 's'} rendered</p>
                            )}
                          </div>
                          <span className={`text-[9px] px-1.5 py-0.5 rounded font-bold uppercase tracking-wider ${sb.cls}`}>
                            {sb.text}
                          </span>
                          {it.status === 'done' && it.resultUrl && (
                            <button
                              type="button"
                              onClick={() => downloadItem(it)}
                              title="Download"
                              className="p-1.5 rounded-md text-indigo-600 dark:text-indigo-300 hover:bg-indigo-50 dark:hover:bg-indigo-900/20 transition-colors"
                            >
                              <Download size={13} />
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => removeItem(it.id)}
                            disabled={processing}
                            title="Remove from queue"
                            className="p-1.5 rounded-md text-gray-400 hover:text-red-500 hover:bg-gray-100 dark:hover:bg-gray-800 transition-colors disabled:opacity-50"
                          >
                            <X size={13} />
                          </button>
                        </div>
                      );
                    })}
                  </div>

                  {/* Per-mode result blocks */}
                  {mode === 'img2pdf' && pdfBlobUrl && (
                    <div className="mt-4 rounded-xl bg-indigo-50 dark:bg-indigo-900/20 border border-indigo-200 dark:border-indigo-800 p-4 flex items-center gap-3">
                      <div className="w-10 h-10 rounded-lg bg-gradient-to-br from-indigo-500 to-blue-600 text-white flex items-center justify-center shrink-0">
                        <FileText size={18} />
                      </div>
                      <div className="flex-1 min-w-0">
                        <p className="text-sm font-bold">Combined PDF ready</p>
                        <p className="text-[11px] text-gray-500 dark:text-gray-400">
                          {items.length} image{items.length === 1 ? '' : 's'} merged · {formatBytes(pdfBlob?.size || 0)}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={downloadPdf}
                        className="px-3 py-2 rounded-full bg-indigo-500 hover:bg-indigo-600 text-white text-[11px] font-bold uppercase tracking-wider transition-all inline-flex items-center gap-1"
                      >
                        <Download size={12} /> Download PDF
                      </button>
                    </div>
                  )}

                  {mode === 'pdf2img' && items.some((it) => it.pages?.length) && (
                    <div className="mt-4 grid grid-cols-3 sm:grid-cols-4 md:grid-cols-6 gap-2">
                      {items.flatMap((it) => (it.pages || []).map((p) => ({ ...p, base: (it.file?.name || 'document').replace(/\.[^.]+$/, '') }))).map((p) => (
                        <a
                          key={`${p.base}-${p.index}`}
                          href={p.url}
                          download={`${p.base}-page-${String(p.index).padStart(3, '0')}.${p.ext}`}
                          className="block rounded-md overflow-hidden border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-900 hover:border-indigo-400 transition-all"
                          title={`Page ${p.index} (${p.ext.toUpperCase()})`}
                        >
                          <img src={p.url} alt={`Page ${p.index}`} className="w-full h-24 object-cover" />
                          <p className="text-[10px] font-bold text-center py-1 text-gray-600 dark:text-gray-300">Page {p.index}</p>
                        </a>
                      ))}
                    </div>
                  )}
                </div>
              )}

              <input
                ref={fileInputRef}
                type="file"
                multiple={mode !== 'pdf2img'}
                accept={modeDef.accept}
                onChange={onFileChange}
                className="hidden"
              />
            </div>

            {/* Settings sidebar */}
            <aside className="bg-white dark:bg-gray-900 rounded-2xl border border-gray-200 dark:border-gray-800 p-4 md:p-5 self-start">
              <p className="text-[10px] font-extrabold uppercase tracking-[0.2em] text-indigo-500 mb-3">Settings</p>

              {mode === 'img2img' && (
                <>
                  <p className="text-[10px] font-bold uppercase tracking-wider text-gray-500 dark:text-gray-400 mb-1.5">Output format</p>
                  <div className="grid grid-cols-2 gap-1.5 mb-4">
                    {IMG_FORMATS.map((f) => (
                      <button
                        key={f.id}
                        type="button"
                        onClick={() => setImgFormat(f.id)}
                        className={`px-2 py-1.5 rounded-md text-[10px] font-bold uppercase tracking-wider border transition-all ${
                          imgFormat === f.id
                            ? 'bg-indigo-500 text-white border-indigo-500 shadow'
                            : 'bg-white dark:bg-gray-900 text-gray-500 dark:text-gray-400 border-gray-200 dark:border-gray-700 hover:border-indigo-400'
                        }`}
                        title={f.blurb}
                      >
                        {f.label}
                      </button>
                    ))}
                  </div>
                  <p className="text-[10px] font-bold uppercase tracking-wider text-gray-500 dark:text-gray-400 mb-1.5">Quality · {imgQuality}%</p>
                  <input
                    type="range"
                    min={40}
                    max={100}
                    step={1}
                    value={imgQuality}
                    onChange={(e) => setImgQuality(Number(e.target.value))}
                    className="w-full mb-2"
                  />
                  <p className="text-[10px] text-gray-500 dark:text-gray-400 leading-relaxed">
                    Quality only affects lossy formats (JPG / WebP). PNG ignores it.
                  </p>
                </>
              )}

              {mode === 'img2pdf' && (
                <>
                  <p className="text-[10px] font-bold uppercase tracking-wider text-gray-500 dark:text-gray-400 mb-1.5">Page size</p>
                  <div className="grid grid-cols-2 gap-1.5 mb-3">
                    {PAGE_SIZES.map((p) => (
                      <button
                        key={p.id}
                        type="button"
                        onClick={() => setPdfPageSize(p.id)}
                        className={`px-2 py-1.5 rounded-md text-[10px] font-bold uppercase tracking-wider border transition-all ${
                          pdfPageSize === p.id
                            ? 'bg-indigo-500 text-white border-indigo-500 shadow'
                            : 'bg-white dark:bg-gray-900 text-gray-500 dark:text-gray-400 border-gray-200 dark:border-gray-700 hover:border-indigo-400'
                        }`}
                      >
                        {p.label}
                      </button>
                    ))}
                  </div>

                  <p className="text-[10px] font-bold uppercase tracking-wider text-gray-500 dark:text-gray-400 mb-1.5">Orientation</p>
                  <div className="grid grid-cols-2 gap-1.5 mb-3">
                    {['portrait', 'landscape'].map((o) => (
                      <button
                        key={o}
                        type="button"
                        onClick={() => setPdfOrientation(o)}
                        disabled={pdfPageSize === 'auto'}
                        className={`px-2 py-1.5 rounded-md text-[10px] font-bold uppercase tracking-wider border transition-all disabled:opacity-50 ${
                          pdfOrientation === o
                            ? 'bg-indigo-500 text-white border-indigo-500 shadow'
                            : 'bg-white dark:bg-gray-900 text-gray-500 dark:text-gray-400 border-gray-200 dark:border-gray-700 hover:border-indigo-400'
                        }`}
                      >
                        {o}
                      </button>
                    ))}
                  </div>

                  <p className="text-[10px] font-bold uppercase tracking-wider text-gray-500 dark:text-gray-400 mb-1.5">Fit</p>
                  <div className="grid grid-cols-3 gap-1.5 mb-3">
                    {FIT_MODES.map((f) => (
                      <button
                        key={f.id}
                        type="button"
                        onClick={() => setPdfFit(f.id)}
                        title={f.blurb}
                        className={`px-2 py-1.5 rounded-md text-[10px] font-bold uppercase tracking-wider border transition-all ${
                          pdfFit === f.id
                            ? 'bg-indigo-500 text-white border-indigo-500 shadow'
                            : 'bg-white dark:bg-gray-900 text-gray-500 dark:text-gray-400 border-gray-200 dark:border-gray-700 hover:border-indigo-400'
                        }`}
                      >
                        {f.label}
                      </button>
                    ))}
                  </div>

                  <p className="text-[10px] font-bold uppercase tracking-wider text-gray-500 dark:text-gray-400 mb-1.5">Margin · {pdfMargin}%</p>
                  <input
                    type="range"
                    min={0}
                    max={20}
                    step={1}
                    value={pdfMargin}
                    onChange={(e) => setPdfMargin(Number(e.target.value))}
                    className="w-full mb-3"
                  />

                  <p className="text-[10px] text-gray-500 dark:text-gray-400 leading-relaxed">
                    Drop multiple images, hit <em>Convert</em>, and you'll get one combined PDF with one image per page.
                  </p>
                </>
              )}

              {mode === 'pdf2img' && (
                <>
                  <p className="text-[10px] font-bold uppercase tracking-wider text-gray-500 dark:text-gray-400 mb-1.5">Output format</p>
                  <div className="grid grid-cols-3 gap-1.5 mb-3">
                    {IMG_FORMATS.filter((f) => ['png', 'jpg', 'webp'].includes(f.id)).map((f) => (
                      <button
                        key={f.id}
                        type="button"
                        onClick={() => setPdfImgFormat(f.id)}
                        className={`px-2 py-1.5 rounded-md text-[10px] font-bold uppercase tracking-wider border transition-all ${
                          pdfImgFormat === f.id
                            ? 'bg-indigo-500 text-white border-indigo-500 shadow'
                            : 'bg-white dark:bg-gray-900 text-gray-500 dark:text-gray-400 border-gray-200 dark:border-gray-700 hover:border-indigo-400'
                        }`}
                      >
                        {f.label}
                      </button>
                    ))}
                  </div>

                  <p className="text-[10px] font-bold uppercase tracking-wider text-gray-500 dark:text-gray-400 mb-1.5">Render DPI</p>
                  <div className="grid grid-cols-3 gap-1.5 mb-3">
                    {PDF_RENDER_DPI.map((d) => (
                      <button
                        key={d.id}
                        type="button"
                        onClick={() => setPdfImgDpi(d.id)}
                        title={d.blurb}
                        className={`px-2 py-1.5 rounded-md text-[10px] font-bold uppercase tracking-wider border transition-all ${
                          pdfImgDpi === d.id
                            ? 'bg-indigo-500 text-white border-indigo-500 shadow'
                            : 'bg-white dark:bg-gray-900 text-gray-500 dark:text-gray-400 border-gray-200 dark:border-gray-700 hover:border-indigo-400'
                        }`}
                      >
                        {d.label}
                      </button>
                    ))}
                  </div>

                  {pdfImgFormat !== 'png' && (
                    <>
                      <p className="text-[10px] font-bold uppercase tracking-wider text-gray-500 dark:text-gray-400 mb-1.5">Quality · {pdfImgQuality}%</p>
                      <input
                        type="range"
                        min={40}
                        max={100}
                        step={1}
                        value={pdfImgQuality}
                        onChange={(e) => setPdfImgQuality(Number(e.target.value))}
                        className="w-full mb-3"
                      />
                    </>
                  )}

                  <p className="text-[10px] text-gray-500 dark:text-gray-400 leading-relaxed">
                    Each PDF page becomes one image. Higher DPI = sharper but slower. PDFs over 50 pages render only the first 50.
                  </p>
                </>
              )}

              <button
                type="button"
                onClick={runQueue}
                disabled={processing || !items.length || !gate.allowed}
                className="mt-4 w-full px-3 py-2.5 rounded-full bg-indigo-500 hover:bg-indigo-600 disabled:opacity-50 disabled:cursor-not-allowed text-white text-xs font-bold uppercase tracking-wider transition-all inline-flex items-center justify-center gap-2"
              >
                {processing ? <><Loader2 size={13} className="animate-spin" /> Working…</> : <><Layers size={13} /> Convert</>}
              </button>

              {(mode === 'img2img' && doneCount > 0) || (mode === 'pdf2img' && doneCount > 0) ? (
                <button
                  type="button"
                  onClick={downloadAll}
                  className="mt-2 w-full px-3 py-2 rounded-full border border-indigo-300 dark:border-indigo-700 text-indigo-600 dark:text-indigo-300 text-[11px] font-bold uppercase tracking-wider transition-all inline-flex items-center justify-center gap-1"
                >
                  <Download size={11} /> Download all
                </button>
              ) : null}
            </aside>
          </div>
          </>)}
        </div>
        <AdSlot slotId="tools-bottom" />
      </main>

            <Footer />
    </div>
  );
}
