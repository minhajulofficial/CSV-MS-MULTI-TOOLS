// Color palette extractor for microstock contributors.
//
// Pulls dominant colors out of any reference image using a small
// k-means quantiser running directly in the browser. Results can be
// exported as PNG, JSON or CSS variables — handy for keeping a
// portfolio on-brand.

import React, {
  useCallback, useEffect, useMemo, useRef, useState,
} from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowLeft, Upload, Palette as PaletteIcon, Download,
  Sparkles, Sliders, Copy, Check, Trash2,
} from 'lucide-react';
import Topbar from '../components/Topbar';
import Footer from '../components/Footer';
import SiteMeta from '../components/SiteMeta';
import { useToast } from '../contexts/ToastContext';

const MAX_FILE_BYTES = 25 * 1024 * 1024;
const SAMPLE_DIM = 160;
const KMEANS_ITERATIONS = 12;

function loadImageElement(src) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = reject;
    img.src = src;
  });
}

function rgbToHex(r, g, b) {
  const h = (n) => Math.max(0, Math.min(255, Math.round(n))).toString(16).padStart(2, '0');
  return `#${h(r)}${h(g)}${h(b)}`;
}

function rgbToHsl(r, g, b) {
  const rn = r / 255;
  const gn = g / 255;
  const bn = b / 255;
  const max = Math.max(rn, gn, bn);
  const min = Math.min(rn, gn, bn);
  let h = 0;
  let s = 0;
  const l = (max + min) / 2;
  if (max !== min) {
    const d = max - min;
    s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
    switch (max) {
      case rn: h = (gn - bn) / d + (gn < bn ? 6 : 0); break;
      case gn: h = (bn - rn) / d + 2; break;
      default: h = (rn - gn) / d + 4;
    }
    h /= 6;
  }
  return [Math.round(h * 360), Math.round(s * 100), Math.round(l * 100)];
}

// Pick a readable text color (white or near-black) for a swatch.
function readableTextColor(r, g, b) {
  const lum = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  return lum > 0.6 ? '#0a1a0f' : '#ffffff';
}

// Sample pixels from an image down to SAMPLE_DIM on the longest side.
// Returns Uint8ClampedArray of [r,g,b,r,g,b,...].
function samplePixels(img) {
  const ratio = SAMPLE_DIM / Math.max(img.naturalWidth, img.naturalHeight);
  const w = Math.max(1, Math.round(img.naturalWidth * ratio));
  const h = Math.max(1, Math.round(img.naturalHeight * ratio));
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  ctx.drawImage(img, 0, 0, w, h);
  const data = ctx.getImageData(0, 0, w, h).data;
  // Strip alpha-zero pixels and pack RGB-only.
  const out = [];
  for (let i = 0; i < data.length; i += 4) {
    if (data[i + 3] < 8) continue;
    out.push(data[i], data[i + 1], data[i + 2]);
  }
  return new Uint8Array(out);
}

// Tiny k-means in RGB space. Picks K seeds via greedy spread (k-means++
// lite) so we don't end up with all whites or all blacks for skewed
// images.
function kmeans(pixels, K) {
  const n = pixels.length / 3;
  if (n === 0) return [];

  // Greedy farthest-first seeding.
  const centroids = new Float64Array(K * 3);
  const firstIdx = Math.floor(Math.random() * n);
  centroids[0] = pixels[firstIdx * 3];
  centroids[1] = pixels[firstIdx * 3 + 1];
  centroids[2] = pixels[firstIdx * 3 + 2];

  for (let k = 1; k < K; k += 1) {
    let bestIdx = 0;
    let bestDist = -1;
    // Sample ~512 candidates instead of every pixel for speed.
    const samples = Math.min(n, 512);
    for (let s = 0; s < samples; s += 1) {
      const idx = Math.floor(Math.random() * n);
      const r = pixels[idx * 3];
      const g = pixels[idx * 3 + 1];
      const b = pixels[idx * 3 + 2];
      let nearest = Infinity;
      for (let kk = 0; kk < k; kk += 1) {
        const dr = r - centroids[kk * 3];
        const dg = g - centroids[kk * 3 + 1];
        const db = b - centroids[kk * 3 + 2];
        const d = dr * dr + dg * dg + db * db;
        if (d < nearest) nearest = d;
      }
      if (nearest > bestDist) {
        bestDist = nearest;
        bestIdx = idx;
      }
    }
    centroids[k * 3] = pixels[bestIdx * 3];
    centroids[k * 3 + 1] = pixels[bestIdx * 3 + 1];
    centroids[k * 3 + 2] = pixels[bestIdx * 3 + 2];
  }

  const assignments = new Uint16Array(n);
  for (let iter = 0; iter < KMEANS_ITERATIONS; iter += 1) {
    // Assign.
    for (let i = 0; i < n; i += 1) {
      const r = pixels[i * 3];
      const g = pixels[i * 3 + 1];
      const b = pixels[i * 3 + 2];
      let bestK = 0;
      let bestD = Infinity;
      for (let k = 0; k < K; k += 1) {
        const dr = r - centroids[k * 3];
        const dg = g - centroids[k * 3 + 1];
        const db = b - centroids[k * 3 + 2];
        const d = dr * dr + dg * dg + db * db;
        if (d < bestD) { bestD = d; bestK = k; }
      }
      assignments[i] = bestK;
    }
    // Update.
    const sums = new Float64Array(K * 3);
    const counts = new Uint32Array(K);
    for (let i = 0; i < n; i += 1) {
      const k = assignments[i];
      sums[k * 3] += pixels[i * 3];
      sums[k * 3 + 1] += pixels[i * 3 + 1];
      sums[k * 3 + 2] += pixels[i * 3 + 2];
      counts[k] += 1;
    }
    for (let k = 0; k < K; k += 1) {
      if (counts[k] === 0) continue;
      centroids[k * 3] = sums[k * 3] / counts[k];
      centroids[k * 3 + 1] = sums[k * 3 + 1] / counts[k];
      centroids[k * 3 + 2] = sums[k * 3 + 2] / counts[k];
    }
  }

  // Final counts, sorted by population descending.
  const counts = new Uint32Array(K);
  for (let i = 0; i < n; i += 1) counts[assignments[i]] += 1;
  const colors = [];
  for (let k = 0; k < K; k += 1) {
    if (counts[k] === 0) continue;
    colors.push({
      r: Math.round(centroids[k * 3]),
      g: Math.round(centroids[k * 3 + 1]),
      b: Math.round(centroids[k * 3 + 2]),
      pop: counts[k] / n,
    });
  }
  colors.sort((a, b) => b.pop - a.pop);
  return colors;
}

function paletteToCss(colors) {
  const lines = colors.map((c, i) => `  --palette-${i + 1}: ${rgbToHex(c.r, c.g, c.b)};`);
  return `:root {\n${lines.join('\n')}\n}\n`;
}

function paletteToJson(colors) {
  return JSON.stringify(
    colors.map((c) => {
      const hex = rgbToHex(c.r, c.g, c.b);
      const [h, s, l] = rgbToHsl(c.r, c.g, c.b);
      return {
        hex,
        rgb: [c.r, c.g, c.b],
        hsl: [h, s, l],
        weight: Number(c.pop.toFixed(4)),
      };
    }),
    null,
    2,
  );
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

// Render the palette as a downloadable PNG strip.
async function paletteToPng(colors) {
  const W = 1200;
  const H = 200;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  let x = 0;
  const totalPop = colors.reduce((s, c) => s + c.pop, 0) || 1;
  for (const c of colors) {
    const w = (c.pop / totalPop) * W;
    ctx.fillStyle = rgbToHex(c.r, c.g, c.b);
    ctx.fillRect(x, 0, w, H);
    ctx.fillStyle = readableTextColor(c.r, c.g, c.b);
    ctx.font = 'bold 18px sans-serif';
    ctx.textBaseline = 'bottom';
    ctx.fillText(rgbToHex(c.r, c.g, c.b).toUpperCase(), x + 12, H - 12);
    x += w;
  }
  return new Promise((resolve, reject) => {
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('PNG encoding failed.'))), 'image/png');
  });
}

export default function ToolPalette() {
  const toast = useToast();
  const fileInputRef = useRef();

  const [imageUrl, setImageUrl] = useState(null);
  const [imageFile, setImageFile] = useState(null);
  const [colors, setColors] = useState([]);
  const [paletteSize, setPaletteSize] = useState(6);
  const [busy, setBusy] = useState(false);
  const [dragOver, setDragOver] = useState(false);
  const [copiedHex, setCopiedHex] = useState('');

  useEffect(() => () => {
    if (imageUrl) URL.revokeObjectURL(imageUrl);
  }, [imageUrl]);

  const extract = useCallback(async (file, K) => {
    setBusy(true);
    try {
      const url = URL.createObjectURL(file);
      const img = await loadImageElement(url);
      const pixels = samplePixels(img);
      if (!pixels.length) {
        throw new Error('No pixels to sample from this image.');
      }
      // Defer to next tick so the spinner gets a chance to render before
      // the (synchronous) k-means takes over the main thread.
      await new Promise((r) => setTimeout(r, 16));
      const palette = kmeans(pixels, K);
      setColors(palette);
      // Replace any previous image url so we don't leak.
      setImageUrl((prev) => {
        if (prev) URL.revokeObjectURL(prev);
        return url;
      });
      setImageFile(file);
    } catch (err) {
      toast.error(err?.message || 'Could not analyse image.');
    } finally {
      setBusy(false);
    }
  }, [toast]);

  const handleFiles = useCallback((files) => {
    const file = files[0];
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      toast.error('Pick an image file.');
      return;
    }
    if (file.size > MAX_FILE_BYTES) {
      toast.error(`File too large (max 25 MB).`);
      return;
    }
    extract(file, paletteSize);
  }, [extract, paletteSize, toast]);

  function onFileChange(e) {
    const files = Array.from(e.target.files || []);
    if (files.length) handleFiles(files);
    e.target.value = '';
  }

  function onDrop(e) {
    e.preventDefault();
    setDragOver(false);
    const files = Array.from(e.dataTransfer.files || []);
    if (files.length) handleFiles(files);
  }

  function onSizeChange(K) {
    setPaletteSize(K);
    if (imageFile) extract(imageFile, K);
  }

  function clearAll() {
    if (imageUrl) URL.revokeObjectURL(imageUrl);
    setImageUrl(null);
    setImageFile(null);
    setColors([]);
  }

  async function copy(hex) {
    try {
      await navigator.clipboard.writeText(hex);
      setCopiedHex(hex);
      setTimeout(() => setCopiedHex(''), 1200);
    } catch {
      toast.error('Could not copy to clipboard.');
    }
  }

  const baseName = useMemo(
    () => (imageFile?.name || 'palette').replace(/\.[^.]+$/, ''),
    [imageFile],
  );

  async function downloadPng() {
    if (!colors.length) return;
    try {
      const blob = await paletteToPng(colors);
      downloadBlob(blob, `${baseName}-palette.png`);
    } catch (err) {
      toast.error(err?.message || 'Could not export PNG.');
    }
  }

  function downloadJson() {
    if (!colors.length) return;
    const blob = new Blob([paletteToJson(colors)], { type: 'application/json' });
    downloadBlob(blob, `${baseName}-palette.json`);
  }

  function downloadCss() {
    if (!colors.length) return;
    const blob = new Blob([paletteToCss(colors)], { type: 'text/css' });
    downloadBlob(blob, `${baseName}-palette.css`);
  }

  return (
    <div className="min-h-screen flex flex-col bg-gray-50 dark:bg-[#0a1a0f] text-gray-900 dark:text-gray-100 transition-colors">
      <SiteMeta
        title="Color Palette"
        description="Free in-browser color palette extractor. Pull on-brand color palettes from any reference image and export as PNG, JSON or CSS variables. No signup, no upload."
      />
      <Topbar hideSidebarToggle sidebarCollapsed onToggleSidebar={() => {}} />

      <main className="flex-1 pt-[56px]">
        <div className="max-w-[1100px] mx-auto px-3 md:px-5 py-6">
          <Link to="/" className="inline-flex items-center gap-2 text-gray-500 hover:text-gray-700 dark:text-gray-400 dark:hover:text-gray-200 text-xs mb-4 transition-colors">
            <ArrowLeft size={14} /> Back to Generator
          </Link>

          <header className="flex items-start gap-4 mb-6">
            <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-violet-400 to-purple-600 text-white flex items-center justify-center shadow-lg shrink-0">
              <PaletteIcon size={22} />
            </div>
            <div>
              <h1 className="text-2xl md:text-3xl font-bold">Color Palette</h1>
              <p className="text-xs text-gray-500 dark:text-gray-400 mt-1 max-w-2xl leading-relaxed">
                Drop an image and get its dominant color palette extracted by k-means in your browser. Export as a PNG strip, JSON, or CSS variables.
              </p>
            </div>
          </header>

          <div className="grid grid-cols-1 lg:grid-cols-[1fr_280px] gap-5">
            <div className="bg-white dark:bg-gray-900 rounded-2xl border border-gray-200 dark:border-gray-800 p-4 md:p-5">
              {!imageUrl ? (
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  onDragOver={(e) => { e.preventDefault(); setDragOver(true); }}
                  onDragLeave={() => setDragOver(false)}
                  onDrop={onDrop}
                  className={`w-full min-h-[260px] md:min-h-[360px] rounded-xl border-2 border-dashed flex flex-col items-center justify-center text-center px-4 transition-colors ${
                    dragOver
                      ? 'border-violet-500 bg-violet-50 dark:bg-violet-900/20'
                      : 'border-gray-200 dark:border-gray-700 hover:border-violet-400 dark:hover:border-violet-500 hover:bg-gray-50 dark:hover:bg-gray-800/40'
                  }`}
                >
                  <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-violet-400 to-purple-600 text-white flex items-center justify-center mb-3 shadow-md">
                    <Upload size={20} />
                  </div>
                  <p className="text-sm font-bold mb-1">Drop a reference image or click to browse</p>
                  <p className="text-[11px] text-gray-500 dark:text-gray-400 max-w-md">
                    PNG, JPG, or WebP · up to 25 MB · processed locally
                  </p>
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/*"
                    onChange={onFileChange}
                    className="hidden"
                  />
                </button>
              ) : (
                <div>
                  <div className="flex items-center justify-between gap-2 mb-3">
                    <p className="text-xs font-bold truncate">{imageFile?.name}</p>
                    <div className="flex gap-1.5">
                      <button
                        onClick={() => fileInputRef.current?.click()}
                        className="flex items-center gap-1 px-2 py-1 rounded-md text-[10px] font-bold uppercase tracking-wider text-gray-600 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-gray-800 transition-colors"
                      >
                        <Upload size={11} /> Replace
                      </button>
                      <button
                        onClick={clearAll}
                        className="flex items-center gap-1 px-2 py-1 rounded-md text-[10px] font-bold uppercase tracking-wider text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-900/20 transition-colors"
                      >
                        <Trash2 size={11} /> Clear
                      </button>
                      <input
                        ref={fileInputRef}
                        type="file"
                        accept="image/*"
                        onChange={onFileChange}
                        className="hidden"
                      />
                    </div>
                  </div>

                  <div className="rounded-xl overflow-hidden bg-gray-100 dark:bg-gray-800 mb-4">
                    <img
                      src={imageUrl}
                      alt={imageFile?.name || 'Reference'}
                      className="block w-full h-auto max-h-[360px] object-contain mx-auto"
                    />
                  </div>

                  {busy ? (
                    <p className="text-xs text-gray-500 dark:text-gray-400 text-center py-6">Extracting palette…</p>
                  ) : (
                    <div className="flex w-full overflow-hidden rounded-xl shadow-sm">
                      {colors.map((c) => {
                        const hex = rgbToHex(c.r, c.g, c.b).toUpperCase();
                        const text = readableTextColor(c.r, c.g, c.b);
                        const totalPop = colors.reduce((s, x) => s + x.pop, 0) || 1;
                        const widthPct = (c.pop / totalPop) * 100;
                        return (
                          <button
                            key={hex + c.pop}
                            onClick={() => copy(hex)}
                            className="relative h-32 group flex flex-col justify-between p-3 transition-transform hover:-translate-y-0.5"
                            style={{ backgroundColor: hex, color: text, flexBasis: `${widthPct}%`, minWidth: '64px' }}
                            title="Click to copy"
                          >
                            <span className="text-[10px] font-bold uppercase tracking-wider opacity-80">
                              {Math.round(c.pop * 100)}%
                            </span>
                            <span className="flex items-center gap-1 text-[12px] font-bold">
                              {hex}
                              {copiedHex === hex
                                ? <Check size={11} />
                                : <Copy size={10} className="opacity-0 group-hover:opacity-90 transition-opacity" />}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  )}

                  {!busy && colors.length > 0 && (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 mt-4">
                      {colors.map((c) => {
                        const hex = rgbToHex(c.r, c.g, c.b).toUpperCase();
                        const [h, s, l] = rgbToHsl(c.r, c.g, c.b);
                        return (
                          <div key={hex + c.pop + 'row'} className="flex items-center gap-3 p-2 rounded-lg border border-gray-100 dark:border-gray-800">
                            <span className="w-8 h-8 rounded-md shrink-0 border border-gray-200 dark:border-gray-700" style={{ backgroundColor: hex }} />
                            <div className="flex-1 min-w-0">
                              <p className="text-[12px] font-bold">{hex}</p>
                              <p className="text-[10px] text-gray-500 dark:text-gray-400">
                                rgb({c.r}, {c.g}, {c.b}) · hsl({h}, {s}%, {l}%)
                              </p>
                            </div>
                            <button
                              onClick={() => copy(hex)}
                              className="px-2 py-1 rounded-md text-[10px] font-bold uppercase tracking-wider text-gray-600 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-gray-800 flex items-center gap-1"
                            >
                              {copiedHex === hex ? <Check size={11} /> : <Copy size={11} />}
                              {copiedHex === hex ? 'Copied' : 'Copy'}
                            </button>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}
            </div>

            <aside className="bg-white dark:bg-gray-900 rounded-2xl border border-gray-200 dark:border-gray-800 p-4 md:p-5 h-fit lg:sticky lg:top-[72px]">
              <div className="flex items-center gap-1.5 text-[10px] font-bold text-green-500 uppercase tracking-[0.15em] mb-3">
                <Sliders size={11} /> Settings
              </div>

              <p className="text-[10px] font-bold text-gray-500 dark:text-gray-400 uppercase tracking-wider mb-2">Palette Size</p>
              <div className="grid grid-cols-4 gap-1.5 mb-4">
                {[3, 5, 6, 8].map((K) => (
                  <button
                    key={K}
                    onClick={() => onSizeChange(K)}
                    disabled={busy}
                    className={`px-2 py-2 rounded-lg text-xs font-bold transition-all border ${
                      paletteSize === K
                        ? 'bg-violet-500 border-violet-500 text-white'
                        : 'bg-gray-50 dark:bg-gray-800/60 border-gray-100 dark:border-gray-800 text-gray-700 dark:text-gray-300 hover:border-violet-400'
                    } ${busy ? 'opacity-50 cursor-not-allowed' : ''}`}
                  >
                    {K}
                  </button>
                ))}
              </div>

              <button
                onClick={() => imageFile && extract(imageFile, paletteSize)}
                disabled={!imageFile || busy}
                className="w-full px-4 py-2.5 rounded-xl bg-gradient-to-r from-violet-500 to-purple-500 text-white text-xs font-bold uppercase tracking-wider shadow-md hover:opacity-90 disabled:opacity-40 disabled:cursor-not-allowed transition-opacity flex items-center justify-center gap-2"
              >
                <Sparkles size={14} /> {busy ? 'Working…' : 'Re-extract'}
              </button>

              {colors.length > 0 && (
                <div className="mt-4 pt-4 border-t border-gray-100 dark:border-gray-800">
                  <p className="text-[10px] font-bold text-gray-500 dark:text-gray-400 uppercase tracking-wider mb-2">Export</p>
                  <div className="space-y-1.5">
                    <button onClick={downloadPng} className="w-full px-3 py-2 rounded-lg border border-gray-200 dark:border-gray-700 text-gray-700 dark:text-gray-200 text-[11px] font-bold uppercase tracking-wider hover:bg-gray-50 dark:hover:bg-gray-800 transition-colors flex items-center justify-center gap-2">
                      <Download size={12} /> PNG strip
                    </button>
                    <button onClick={downloadJson} className="w-full px-3 py-2 rounded-lg border border-gray-200 dark:border-gray-700 text-gray-700 dark:text-gray-200 text-[11px] font-bold uppercase tracking-wider hover:bg-gray-50 dark:hover:bg-gray-800 transition-colors flex items-center justify-center gap-2">
                      <Download size={12} /> JSON
                    </button>
                    <button onClick={downloadCss} className="w-full px-3 py-2 rounded-lg border border-gray-200 dark:border-gray-700 text-gray-700 dark:text-gray-200 text-[11px] font-bold uppercase tracking-wider hover:bg-gray-50 dark:hover:bg-gray-800 transition-colors flex items-center justify-center gap-2">
                      <Download size={12} /> CSS variables
                    </button>
                  </div>
                </div>
              )}

              <div className="mt-4 pt-4 border-t border-gray-100 dark:border-gray-800 space-y-2 text-[10px] text-gray-500 dark:text-gray-400 leading-relaxed">
                <p>
                  <strong className="text-gray-700 dark:text-gray-300">100% local:</strong>{' '}
                  Your image is never uploaded. K-means quantises the pixels in your browser tab.
                </p>
                <p>
                  <strong className="text-gray-700 dark:text-gray-300">Tip:</strong>{' '}
                  Click any swatch to copy its hex. Use the JSON export to keep a record alongside your stock collections.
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
