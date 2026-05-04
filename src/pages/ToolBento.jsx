// Bento grid builder for portfolio collages.
//
// Pure-canvas composer: pick a template (2x2, 3x3, asymmetric, hero
// + sides), drop images into the slots, tweak gap / radius / bg, and
// export a single PNG. No upload, no AI — just CSS-grid-style layout
// math + Canvas2D.

import React, {
  useCallback, useEffect, useMemo, useRef, useState,
} from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowLeft, Upload, LayoutGrid, X, Download, Trash2,
  Image as ImageIcon, Sparkles, Sliders, RefreshCw,
} from 'lucide-react';
import Topbar from '../components/Topbar';
import Footer from '../components/Footer';
import SiteMeta from '../components/SiteMeta';
import { useToast } from '../contexts/ToastContext';

const MAX_FILE_BYTES = 25 * 1024 * 1024;

// Each template is a list of cells expressed as fractional positions on
// a 12-column / 8-row grid so we can render any output size from the
// same definition.
const TEMPLATES = [
  {
    id: 'square-4',
    label: '2 × 2',
    cells: [
      { x: 0, y: 0, w: 6, h: 4 },
      { x: 6, y: 0, w: 6, h: 4 },
      { x: 0, y: 4, w: 6, h: 4 },
      { x: 6, y: 4, w: 6, h: 4 },
    ],
  },
  {
    id: 'square-9',
    label: '3 × 3',
    cells: Array.from({ length: 9 }, (_, i) => ({
      x: (i % 3) * 4,
      y: Math.floor(i / 3) * (8 / 3),
      w: 4,
      h: 8 / 3,
    })),
  },
  {
    id: 'hero-left',
    label: 'Hero + 4',
    cells: [
      { x: 0, y: 0, w: 8, h: 8 },
      { x: 8, y: 0, w: 4, h: 2 },
      { x: 8, y: 2, w: 4, h: 2 },
      { x: 8, y: 4, w: 4, h: 2 },
      { x: 8, y: 6, w: 4, h: 2 },
    ],
  },
  {
    id: 'asym-5',
    label: 'Asym 5',
    cells: [
      { x: 0, y: 0, w: 6, h: 5 },
      { x: 6, y: 0, w: 6, h: 3 },
      { x: 6, y: 3, w: 3, h: 2 },
      { x: 9, y: 3, w: 3, h: 2 },
      { x: 0, y: 5, w: 12, h: 3 },
    ],
  },
  {
    id: 'strip-6',
    label: 'Filmstrip',
    cells: Array.from({ length: 6 }, (_, i) => ({
      x: i * 2,
      y: 1,
      w: 2,
      h: 6,
    })),
  },
  {
    id: 'mosaic-7',
    label: 'Mosaic 7',
    cells: [
      { x: 0, y: 0, w: 4, h: 4 },
      { x: 4, y: 0, w: 4, h: 4 },
      { x: 8, y: 0, w: 4, h: 8 },
      { x: 0, y: 4, w: 3, h: 4 },
      { x: 3, y: 4, w: 5, h: 2 },
      { x: 3, y: 6, w: 2, h: 2 },
      { x: 5, y: 6, w: 3, h: 2 },
    ],
  },
];

const OUTPUT_SIZES = [
  { id: 'sq', label: '1080 × 1080', w: 1080, h: 1080 },
  { id: 'land', label: '1600 × 900',  w: 1600, h: 900 },
  { id: 'port', label: '1080 × 1350', w: 1080, h: 1350 },
  { id: 'wide', label: '1920 × 1080', w: 1920, h: 1080 },
];

const BG_OPTIONS = [
  { id: 'white', label: 'White', color: '#ffffff' },
  { id: 'black', label: 'Black', color: '#0a0a0a' },
  { id: 'dark',  label: 'Brand', color: '#0a1a0f' },
  { id: 'beige', label: 'Beige', color: '#f4ede1' },
];

function uid() {
  return `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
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

// Round-rect helper: native roundRect was added in Chrome 99 / Safari
// 16, so we shim a path for older browsers.
function pathRoundedRect(ctx, x, y, w, h, r) {
  const radius = Math.max(0, Math.min(r, Math.min(w, h) / 2));
  if (typeof ctx.roundRect === 'function') {
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, radius);
    return;
  }
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.lineTo(x + w - radius, y);
  ctx.arcTo(x + w, y, x + w, y + radius, radius);
  ctx.lineTo(x + w, y + h - radius);
  ctx.arcTo(x + w, y + h, x + w - radius, y + h, radius);
  ctx.lineTo(x + radius, y + h);
  ctx.arcTo(x, y + h, x, y + h - radius, radius);
  ctx.lineTo(x, y + radius);
  ctx.arcTo(x, y, x + radius, y, radius);
  ctx.closePath();
}

// Compute pixel rects for a template at a given output size with gaps.
function computeRects(template, outW, outH, gapPx) {
  const cols = 12;
  const rows = 8;
  const cellW = outW / cols;
  const cellH = outH / rows;
  return template.cells.map((c) => {
    const x = c.x * cellW + gapPx / 2;
    const y = c.y * cellH + gapPx / 2;
    const w = c.w * cellW - gapPx;
    const h = c.h * cellH - gapPx;
    return { x, y, w, h };
  });
}

// Cover-fit an image into a rectangle.
function drawImageCover(ctx, img, rect, radius) {
  ctx.save();
  pathRoundedRect(ctx, rect.x, rect.y, rect.w, rect.h, radius);
  ctx.clip();

  const ir = img.naturalWidth / img.naturalHeight;
  const rr = rect.w / rect.h;
  let sx;
  let sy;
  let sw;
  let sh;
  if (ir > rr) {
    sh = img.naturalHeight;
    sw = sh * rr;
    sx = (img.naturalWidth - sw) / 2;
    sy = 0;
  } else {
    sw = img.naturalWidth;
    sh = sw / rr;
    sx = 0;
    sy = (img.naturalHeight - sh) / 2;
  }
  ctx.drawImage(img, sx, sy, sw, sh, rect.x, rect.y, rect.w, rect.h);
  ctx.restore();
}

function drawPlaceholderRect(ctx, rect, radius, idx) {
  ctx.save();
  pathRoundedRect(ctx, rect.x, rect.y, rect.w, rect.h, radius);
  ctx.fillStyle = 'rgba(180, 180, 180, 0.18)';
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.setLineDash([8, 6]);
  ctx.strokeStyle = 'rgba(120, 120, 120, 0.5)';
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.fillStyle = 'rgba(120, 120, 120, 0.7)';
  ctx.font = `bold ${Math.max(14, Math.min(rect.w, rect.h) * 0.18)}px sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(`+ ${idx + 1}`, rect.x + rect.w / 2, rect.y + rect.h / 2);
  ctx.restore();
}

async function renderBento({
  template, outW, outH, gapPx, radiusPx, background, images,
}) {
  const canvas = document.createElement('canvas');
  canvas.width = outW;
  canvas.height = outH;
  const ctx = canvas.getContext('2d');
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.fillStyle = background;
  ctx.fillRect(0, 0, outW, outH);

  const rects = computeRects(template, outW, outH, gapPx);
  for (let i = 0; i < rects.length; i += 1) {
    const img = images[i];
    if (img) {
      drawImageCover(ctx, img, rects[i], radiusPx);
    } else {
      drawPlaceholderRect(ctx, rects[i], radiusPx, i);
    }
  }
  return canvas;
}

function downloadBlob(blob, filename) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export default function ToolBento() {
  const toast = useToast();
  const fileInputRef = useRef();
  const previewCanvasRef = useRef(null);

  const [templateId, setTemplateId] = useState('square-4');
  const [outputId, setOutputId] = useState('sq');
  const [bgId, setBgId] = useState('white');
  const [gap, setGap] = useState(16);
  const [radius, setRadius] = useState(18);
  const [items, setItems] = useState([]);
  const [exporting, setExporting] = useState(false);
  const [dragOver, setDragOver] = useState(false);

  const template = useMemo(
    () => TEMPLATES.find((t) => t.id === templateId) || TEMPLATES[0],
    [templateId],
  );
  const output = useMemo(
    () => OUTPUT_SIZES.find((s) => s.id === outputId) || OUTPUT_SIZES[0],
    [outputId],
  );
  const bg = useMemo(
    () => BG_OPTIONS.find((b) => b.id === bgId) || BG_OPTIONS[0],
    [bgId],
  );
  const slotCount = template.cells.length;

  useEffect(() => () => {
    setItems((curr) => {
      curr.forEach((it) => { if (it.url) URL.revokeObjectURL(it.url); });
      return [];
    });
  }, []);

  const addFiles = useCallback(async (rawFiles) => {
    const valid = [];
    for (const f of rawFiles) {
      if (!f.type.startsWith('image/')) continue;
      if (f.size > MAX_FILE_BYTES) {
        toast.error(`${f.name}: file too large (max 25 MB).`);
        continue;
      }
      valid.push(f);
    }
    if (!valid.length) return;
    const loaded = await Promise.all(valid.map(async (file) => {
      const url = URL.createObjectURL(file);
      try {
        const img = await loadImageElement(url);
        return { id: uid(), file, url, img };
      } catch {
        URL.revokeObjectURL(url);
        toast.error(`${file.name}: could not read image.`);
        return null;
      }
    }));
    setItems((curr) => [...curr, ...loaded.filter(Boolean)]);
  }, [toast]);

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

  function removeItem(id) {
    setItems((curr) => curr.filter((it) => {
      if (it.id !== id) return true;
      if (it.url) URL.revokeObjectURL(it.url);
      return false;
    }));
  }

  function clearAll() {
    setItems((curr) => {
      curr.forEach((it) => { if (it.url) URL.revokeObjectURL(it.url); });
      return [];
    });
  }

  function shuffle() {
    setItems((curr) => {
      const copy = [...curr];
      for (let i = copy.length - 1; i > 0; i -= 1) {
        const j = Math.floor(Math.random() * (i + 1));
        [copy[i], copy[j]] = [copy[j], copy[i]];
      }
      return copy;
    });
  }

  // Render a low-res preview into the visible canvas whenever inputs
  // change. We cap at ~720px on the longest side to keep the UI snappy
  // while editing — the export path renders at full resolution.
  useEffect(() => {
    const cv = previewCanvasRef.current;
    if (!cv) return;
    const longest = 720;
    const ratio = output.w / output.h;
    const w = ratio >= 1 ? longest : Math.round(longest * ratio);
    const h = ratio >= 1 ? Math.round(longest / ratio) : longest;
    cv.width = w;
    cv.height = h;
    const scale = w / output.w;
    const scaledGap = gap * scale;
    const scaledRadius = radius * scale;
    const ctx = cv.getContext('2d');
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.fillStyle = bg.color;
    ctx.fillRect(0, 0, w, h);
    const rects = computeRects(template, w, h, scaledGap);
    for (let i = 0; i < rects.length; i += 1) {
      const it = items[i];
      if (it?.img) {
        drawImageCover(ctx, it.img, rects[i], scaledRadius);
      } else {
        drawPlaceholderRect(ctx, rects[i], scaledRadius, i);
      }
    }
  }, [template, output, gap, radius, bg, items]);

  async function exportPng() {
    if (exporting) return;
    setExporting(true);
    try {
      const canvas = await renderBento({
        template,
        outW: output.w,
        outH: output.h,
        gapPx: gap,
        radiusPx: radius,
        background: bg.color,
        images: items.map((it) => it.img),
      });
      const blob = await new Promise((resolve, reject) => {
        canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('PNG encoding failed.'))), 'image/png');
      });
      downloadBlob(blob, `bento-${template.id}-${output.w}x${output.h}.png`);
    } catch (err) {
      toast.error(err?.message || 'Could not export bento.');
    } finally {
      setExporting(false);
    }
  }

  return (
    <div className="min-h-screen flex flex-col bg-gray-50 dark:bg-[#0a1a0f] text-gray-900 dark:text-gray-100 transition-colors">
      <SiteMeta
        title="Bento Builder"
        description="Free in-browser bento grid composer. Drop your microstock images into a template, tweak gaps and corners, and export a single PNG. No upload, no signup."
      />
      <Topbar hideSidebarToggle sidebarCollapsed onToggleSidebar={() => {}} />

      <main className="flex-1 pt-[56px]">
        <div className="max-w-[1100px] mx-auto px-3 md:px-5 py-6">
          <Link to="/" className="inline-flex items-center gap-2 text-gray-500 hover:text-gray-700 dark:text-gray-400 dark:hover:text-gray-200 text-xs mb-4 transition-colors">
            <ArrowLeft size={14} /> Back to Generator
          </Link>

          <header className="flex items-start gap-4 mb-6">
            <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-amber-400 to-orange-600 text-white flex items-center justify-center shadow-lg shrink-0">
              <LayoutGrid size={22} />
            </div>
            <div>
              <h1 className="text-2xl md:text-3xl font-bold">Bento Builder</h1>
              <p className="text-xs text-gray-500 dark:text-gray-400 mt-1 max-w-2xl leading-relaxed">
                Compose stunning bento grids from your stock library. Pick a template, drop in {slotCount} images, and export as PNG.
              </p>
            </div>
          </header>

          <div className="grid grid-cols-1 lg:grid-cols-[1fr_280px] gap-5">
            <div className="bg-white dark:bg-gray-900 rounded-2xl border border-gray-200 dark:border-gray-800 p-4 md:p-5">
              <div
                onDragOver={(e) => { e.preventDefault(); setDragOver(true); }}
                onDragLeave={() => setDragOver(false)}
                onDrop={onDrop}
                className={`rounded-xl border-2 border-dashed flex items-center justify-center mb-4 transition-colors ${
                  dragOver ? 'border-amber-500 bg-amber-50 dark:bg-amber-900/10' : 'border-transparent'
                }`}
              >
                <canvas
                  ref={previewCanvasRef}
                  className="block max-w-full h-auto rounded-lg shadow-sm"
                  style={{ background: '#ddd' }}
                />
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                <p className="text-xs font-bold">
                  {items.length} / {slotCount} images
                  {items.length > slotCount && (
                    <span className="text-amber-600 dark:text-amber-400 font-normal ml-2">
                      (extras ignored)
                    </span>
                  )}
                </p>
                <div className="flex gap-1.5">
                  <button
                    onClick={() => fileInputRef.current?.click()}
                    className="flex items-center gap-1 px-2 py-1 rounded-md text-[10px] font-bold uppercase tracking-wider text-gray-600 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-gray-800 transition-colors"
                  >
                    <Upload size={11} /> Add Images
                  </button>
                  <button
                    onClick={shuffle}
                    disabled={items.length < 2}
                    className="flex items-center gap-1 px-2 py-1 rounded-md text-[10px] font-bold uppercase tracking-wider text-gray-600 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-gray-800 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
                  >
                    <RefreshCw size={11} /> Shuffle
                  </button>
                  <button
                    onClick={clearAll}
                    disabled={!items.length}
                    className="flex items-center gap-1 px-2 py-1 rounded-md text-[10px] font-bold uppercase tracking-wider text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-900/20 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
                  >
                    <Trash2 size={11} /> Clear
                  </button>
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/*"
                    multiple
                    onChange={onFileChange}
                    className="hidden"
                  />

                </div>
              </div>

              {items.length > 0 ? (
                <div className="grid grid-cols-3 sm:grid-cols-5 gap-2">
                  {items.map((it, idx) => (
                    <div key={it.id} className="relative group rounded-lg overflow-hidden border border-gray-100 dark:border-gray-800">
                      <img src={it.url} alt="" className="block w-full aspect-square object-cover" />
                      <span className="absolute top-1 left-1 px-1.5 py-0.5 rounded bg-black/60 text-white text-[9px] font-bold">
                        {idx + 1}
                      </span>
                      <div className="absolute inset-x-0 bottom-0 flex items-center justify-between p-1 bg-gradient-to-t from-black/70 to-transparent opacity-0 group-hover:opacity-100 transition-opacity">
                        <div className="flex gap-1">
                          <button
                            onClick={() => setItems((curr) => {
                              if (idx === 0) return curr;
                              const next = [...curr];
                              [next[idx - 1], next[idx]] = [next[idx], next[idx - 1]];
                              return next;
                            })}
                            className="px-1.5 py-0.5 rounded text-[9px] font-bold bg-white/90 text-gray-900 hover:bg-white"
                          >
                            ←
                          </button>
                          <button
                            onClick={() => setItems((curr) => {
                              if (idx >= curr.length - 1) return curr;
                              const next = [...curr];
                              [next[idx + 1], next[idx]] = [next[idx], next[idx + 1]];
                              return next;
                            })}
                            className="px-1.5 py-0.5 rounded text-[9px] font-bold bg-white/90 text-gray-900 hover:bg-white"
                          >
                            →
                          </button>
                        </div>
                        <button
                          onClick={() => removeItem(it.id)}
                          className="px-1.5 py-0.5 rounded text-[9px] font-bold bg-red-500 text-white hover:bg-red-600"
                        >
                          <X size={10} />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="text-center py-6 text-xs text-gray-500 dark:text-gray-400 border border-dashed border-gray-200 dark:border-gray-800 rounded-xl flex flex-col items-center gap-2">
                  <ImageIcon size={20} className="text-gray-400" />
                  Drop images here or click <strong>Add Images</strong> to start filling slots.
                </div>
              )}
            </div>

            <aside className="bg-white dark:bg-gray-900 rounded-2xl border border-gray-200 dark:border-gray-800 p-4 md:p-5 h-fit lg:sticky lg:top-[72px]">
              <div className="flex items-center gap-1.5 text-[10px] font-bold text-green-500 uppercase tracking-[0.15em] mb-3">
                <Sliders size={11} /> Settings
              </div>

              <p className="text-[10px] font-bold text-gray-500 dark:text-gray-400 uppercase tracking-wider mb-2">Template</p>
              <div className="grid grid-cols-3 gap-1.5 mb-4">
                {TEMPLATES.map((tpl) => (
                  <button
                    key={tpl.id}
                    onClick={() => setTemplateId(tpl.id)}
                    className={`px-2 py-1.5 rounded-lg text-[10px] font-bold uppercase tracking-wider transition-all border ${
                      templateId === tpl.id
                        ? 'bg-amber-500 border-amber-500 text-white'
                        : 'bg-gray-50 dark:bg-gray-800/60 border-gray-100 dark:border-gray-800 text-gray-700 dark:text-gray-300 hover:border-amber-400'
                    }`}
                  >
                    {tpl.label}
                  </button>
                ))}
              </div>

              <p className="text-[10px] font-bold text-gray-500 dark:text-gray-400 uppercase tracking-wider mb-2">Output</p>
              <div className="grid grid-cols-2 gap-1.5 mb-4">
                {OUTPUT_SIZES.map((s) => (
                  <button
                    key={s.id}
                    onClick={() => setOutputId(s.id)}
                    className={`px-2 py-1.5 rounded-lg text-[10px] font-bold uppercase tracking-wider transition-all border ${
                      outputId === s.id
                        ? 'bg-amber-500 border-amber-500 text-white'
                        : 'bg-gray-50 dark:bg-gray-800/60 border-gray-100 dark:border-gray-800 text-gray-700 dark:text-gray-300 hover:border-amber-400'
                    }`}
                  >
                    {s.label}
                  </button>
                ))}
              </div>

              <p className="text-[10px] font-bold text-gray-500 dark:text-gray-400 uppercase tracking-wider mb-2">Background</p>
              <div className="grid grid-cols-2 gap-1.5 mb-4">
                {BG_OPTIONS.map((b) => (
                  <button
                    key={b.id}
                    onClick={() => setBgId(b.id)}
                    className={`flex items-center gap-2 px-2 py-1.5 rounded-lg text-left transition-all border ${
                      bgId === b.id
                        ? 'border-amber-500 bg-amber-50 dark:bg-amber-900/20 text-gray-900 dark:text-white'
                        : 'bg-gray-50 dark:bg-gray-800/60 border-gray-100 dark:border-gray-800 text-gray-700 dark:text-gray-300 hover:border-amber-400'
                    }`}
                  >
                    <span className="w-4 h-4 rounded border border-gray-200 dark:border-gray-700" style={{ backgroundColor: b.color }} />
                    <span className="text-[10px] font-bold uppercase tracking-wider">{b.label}</span>
                  </button>
                ))}
              </div>

              <div className="mb-3">
                <div className="flex items-center justify-between mb-1">
                  <span className="text-[10px] font-bold text-gray-500 dark:text-gray-400 uppercase tracking-wider">Gap</span>
                  <span className="text-[11px] font-bold text-gray-900 dark:text-white">{gap}px</span>
                </div>
                <input type="range" min={0} max={64} step={2} value={gap} onChange={(e) => setGap(Number(e.target.value))} className="w-full" />
              </div>

              <div className="mb-4">
                <div className="flex items-center justify-between mb-1">
                  <span className="text-[10px] font-bold text-gray-500 dark:text-gray-400 uppercase tracking-wider">Corners</span>
                  <span className="text-[11px] font-bold text-gray-900 dark:text-white">{radius}px</span>
                </div>
                <input type="range" min={0} max={48} step={1} value={radius} onChange={(e) => setRadius(Number(e.target.value))} className="w-full" />
              </div>

              <button
                onClick={exportPng}
                disabled={exporting || items.length === 0}
                className="w-full px-4 py-2.5 rounded-xl bg-gradient-to-r from-amber-500 to-orange-500 text-white text-xs font-bold uppercase tracking-wider shadow-md hover:opacity-90 disabled:opacity-40 disabled:cursor-not-allowed transition-opacity flex items-center justify-center gap-2"
              >
                {exporting ? <Sparkles size={14} className="animate-pulse" /> : <Download size={14} />}
                {exporting ? 'Exporting…' : 'Export PNG'}
              </button>

              <div className="mt-4 pt-4 border-t border-gray-100 dark:border-gray-800 space-y-2 text-[10px] text-gray-500 dark:text-gray-400 leading-relaxed">
                <p>
                  <strong className="text-gray-700 dark:text-gray-300">100% local:</strong>{' '}
                  Images are composed with Canvas2D in your browser — nothing is uploaded.
                </p>
                <p>
                  <strong className="text-gray-700 dark:text-gray-300">Tip:</strong>{' '}
                  Hover an image thumbnail to reorder or remove it. Hit <em>Shuffle</em> for a fresh arrangement.
                </p>
              </div>
            </aside>
          </div>
        </div>
        <Footer />
      </main>
    </div>
  );
}
