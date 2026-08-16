// File converter for microstock contributors.
//
// Three modes, all browser-side:
//   • image -> image  (PNG / JPG / WebP / BMP via Canvas + toBlob)
//   • images -> PDF   (multi-image merge, page size + orientation + fit
//                      options, single combined PDF — pdf-lib)
//   • PDF    -> images (per-page render to PNG/JPG via pdfjs-dist)
//
// Heavy deps (pdf-lib, pdfjs-dist) are dynamically imported on first use
// so the route's main JS chunk stays small.

import React, {
  useCallback, useEffect, useMemo, useRef, useState,
} from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowLeft, Upload, FileSymlink, X, Download, Loader2,
  Image as ImageIcon, Trash2, FileText, ImageDown, Layers, Plus,
} from 'lucide-react';
import Topbar from '../components/Topbar';
import ToolNav from '../components/ToolNav';
import Footer from '../components/Footer';
import SiteMeta from '../components/SiteMeta';
import { getToolSeo } from '../data/toolSeo';
import { useToast } from '../contexts/ToastContext';
import { useSiteSettings } from '../contexts/SettingsContext';
import { getToolUploadLimit } from '../services/userService';
import { useToolGate } from '../hooks/useToolGate';
import ToolGateBanner, { CreditCostBadge } from '../components/ToolGateBanner';
import AuthModal from '../components/AuthModal';

const MODES = [
  {
    id: 'img2img',
    label: 'Image → Image',
    blurb: 'Convert PNG, JPG, JPEG, WebP, BMP between formats.',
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
  { id: 'bmp',  ext: 'bmp',  mime: 'image/bmp',  label: 'BMP',  blurb: 'Uncompressed bitmap',           alpha: false },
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

async function imagesToPdf(files, opts) {
  const { pageSize, orientation, fit, marginPct } = opts;
  const { PDFDocument } = await import('pdf-lib');
  const pdf = await PDFDocument.create();

  for (const file of files) {
    const buf = await file.arrayBuffer();
    let embedded;
    if (/^image\/png$/i.test(file.type)) {
      embedded = await pdf.embedPng(buf);
    } else if (/^image\/jpe?g$/i.test(file.type)) {
      embedded = await pdf.embedJpg(buf);
    } else {
      // Re-encode anything else (webp, bmp, gif) to PNG via canvas.
      const { img, url } = await fileToImage(file);
      const canvas = document.createElement('canvas');
      canvas.width = img.naturalWidth;
      canvas.height = img.naturalHeight;
      const ctx = canvas.getContext('2d');
      ctx.drawImage(img, 0, 0);
      const blob = await canvasToBlob(canvas, 'image/png', 1);
      URL.revokeObjectURL(url);
      const reBuf = await blob.arrayBuffer();
      embedded = await pdf.embedPng(reBuf);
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

let _pdfjsLib = null;
async function getPdfJs() {
  if (_pdfjsLib) return _pdfjsLib;
  const lib = await import('pdfjs-dist/build/pdf.mjs');
  // Use unpkg-hosted worker keyed to the installed version so we don't
  // need to bundle / serve the worker file ourselves.
  const ver = lib.version || '5.6.205';
  lib.GlobalWorkerOptions.workerSrc = `https://unpkg.com/pdfjs-dist@${ver}/build/pdf.worker.min.mjs`;
  _pdfjsLib = lib;
  return lib;
}

async function pdfToImages(file, opts) {
  const { format, qualityPct, dpi } = opts;
  const fmt = IMG_FORMATS.find((f) => f.id === format) || IMG_FORMATS[0];
  const lib = await getPdfJs();
  const buf = await file.arrayBuffer();
  const doc = await lib.getDocument({ data: buf }).promise;
  const pages = [];
  const scale = (Number(dpi) || 150) / 72;
  for (let i = 1; i <= doc.numPages; i += 1) {
    // eslint-disable-next-line no-await-in-loop
    const page = await doc.getPage(i);
    const viewport = page.getViewport({ scale });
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
  await doc.cleanup();
  return pages;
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

  const [mode, setMode] = useState('img2img');
  const modeDef = useMemo(() => MODES.find((m) => m.id === mode) || MODES[0], [mode]);

  const [items, setItems] = useState([]);
  const [showAuth, setShowAuth] = useState(false);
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

  useEffect(() => () => {
    items.forEach((it) => {
      if (it.previewUrl) URL.revokeObjectURL(it.previewUrl);
      if (it.resultUrl)  URL.revokeObjectURL(it.resultUrl);
      if (it.pages) it.pages.forEach((p) => p.url && URL.revokeObjectURL(p.url));
    });
    if (pdfBlobUrl) URL.revokeObjectURL(pdfBlobUrl);
  // eslint-disable-next-line react-hooks/exhaustive-deps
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
      if (pre.reason === 'sign-in-required') setShowAuth(true);
      else toast.error('You can\'t run the converter right now. See the banner above for details.');
      return;
    }

    setProcessing(true);
    try {
      if (mode === 'img2img') {
        for (const item of items) {
          if (item.status === 'done') continue;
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
        gate.charge({ mode: 'img2img', count: items.length, format: imgFormat }).catch(() => {});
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
        for (const item of items) {
          if (item.status === 'done') continue;
          updateItem(item.id, { status: 'processing', error: '' });
          try {
            // eslint-disable-next-line no-await-in-loop
            const pages = await pdfToImages(item.file, {
              format: pdfImgFormat,
              qualityPct: pdfImgQuality,
              dpi: pdfImgDpi,
            });
            const withUrls = pages.map((p) => ({ ...p, url: URL.createObjectURL(p.blob) }));
            updateItem(item.id, { status: 'done', pages: withUrls });
          } catch (err) {
            updateItem(item.id, { status: 'failed', error: err?.message || 'PDF read failed.' });
          }
        }
        gate.charge({ mode: 'pdf2img', count: items.length, format: pdfImgFormat }).catch(() => {});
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
        <div className="max-w-[1100px] mx-auto px-3 md:px-5 py-6">
          <Link to="/tools/generator" className="inline-flex items-center gap-2 text-gray-500 hover:text-gray-700 dark:text-gray-400 dark:hover:text-gray-200 text-xs mb-4 transition-colors">
            <ArrowLeft size={14} /> Back to Generator
          </Link>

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
                Convert images between PNG / JPG / WebP / BMP, merge multiple images into one PDF, or split a PDF back into images. Everything runs in your browser — files never upload to any server.
              </p>
            </div>
          </header>

          <ToolGateBanner gate={gate} toolLabel="File Converter" onSignIn={() => setShowAuth(true)} />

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
                        : `PNG, JPG, JPEG, WebP, BMP${hasBatchCap ? ` · up to ${maxBatchFiles} files` : ''}`}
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
                        disabled={processing || mode === 'pdf2img'}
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
                    Quality only affects lossy formats (JPG / WebP). PNG and BMP ignore it.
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
                    Each PDF page becomes one image. Higher DPI = sharper but slower.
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
        </div>
      </main>

      {showAuth && <AuthModal onClose={() => setShowAuth(false)} />}
      <Footer />
    </div>
  );
}
