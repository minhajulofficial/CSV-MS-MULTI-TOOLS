// Image → ASCII art converter for retro-styled marketing assets.
//
// Pure-canvas implementation, no AI model. Configurable charset,
// output width (in characters), inversion, and color mode. Output can
// be copied to clipboard, downloaded as a .txt file, or rendered to a
// PNG with the same monospace font.

import React, {
  useCallback, useEffect, useMemo, useRef, useState,
} from 'react';
import {
  Upload, Hash, Download, Copy, Check, Trash2,
  Sliders, Palette as PaletteIcon,
} from 'lucide-react';
import Topbar from '../components/Topbar';
import AdSlot from '../components/AdSlot';
import ToolNav from '../components/ToolNav';
import Footer from '../components/Footer';
import SiteMeta from '../components/SiteMeta';
import { getToolSeo } from '../data/toolSeo';
import { useToast } from '../contexts/ToastContext';

const MAX_FILE_BYTES = 25 * 1024 * 1024;

const CHARSETS = [
  { id: 'classic', label: 'Classic',  chars: '@%#*+=-:. ' },
  { id: 'block',   label: 'Blocks',   chars: '█▓▒░ ' },
  { id: 'dense',   label: 'Dense',    chars: '$@B%8&WM#*oahkbdpqwmZO0QLCJUYXzcvunxrjft/\\|()1{}[]?-_+~<>i!lI;:,"^`\'. ' },
  { id: 'binary',  label: 'Binary',   chars: '01 ' },
  { id: 'minimal', label: 'Minimal',  chars: '#+. ' },
];

// Monospace cells aren't square — typical 1.0:1.8 (w:h) ratio. We
// shrink rows accordingly so the output keeps the source aspect.
const CELL_ASPECT = 0.55;

// Tall images used to produce an unbounded row count (a 1:4 portrait at
// width 300 is ~660 rows × 300 cols ≈ 198,000 DOM nodes in color mode,
// recomputed synchronously on every slider tick). Rows are capped and
// the column count is scaled down proportionally so the aspect is kept.
const MAX_ROWS = 200;

function asciiGridSize(naturalWidth, naturalHeight, width) {
  if (!naturalWidth || !naturalHeight) return { cols: 0, rows: 0, capped: false };
  const aspect = naturalHeight / naturalWidth;
  let cols = Math.max(8, Math.min(400, Math.round(width)));
  let rows = Math.max(4, Math.round(cols * aspect * CELL_ASPECT));
  let capped = false;
  if (rows > MAX_ROWS) {
    cols = Math.max(8, Math.floor((cols * MAX_ROWS) / rows));
    rows = MAX_ROWS;
    capped = true;
  }
  return { cols, rows, capped };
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

function rgbToLuminance(r, g, b) {
  return (0.299 * r + 0.587 * g + 0.114 * b) / 255;
}

// Convert image to a 2D array of {char, color}.
function imageToAsciiCells(img, width, charset, invert, color) {
  if (!img.naturalWidth || !img.naturalHeight) {
    throw new Error('This image has no size information (for example, an SVG without width or height).');
  }
  const charsRaw = charset || ' ';
  const chars = invert ? charsRaw.split('').reverse().join('') : charsRaw;
  const { cols, rows } = asciiGridSize(img.naturalWidth, img.naturalHeight, width);

  const canvas = document.createElement('canvas');
  canvas.width = cols;
  canvas.height = rows;
  const ctx = canvas.getContext('2d');
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'medium';
  ctx.drawImage(img, 0, 0, cols, rows);
  const data = ctx.getImageData(0, 0, cols, rows).data;

  const cells = new Array(rows);
  for (let y = 0; y < rows; y += 1) {
    const row = new Array(cols);
    for (let x = 0; x < cols; x += 1) {
      const i = (y * cols + x) * 4;
      const r = data[i];
      const g = data[i + 1];
      const b = data[i + 2];
      const a = data[i + 3];
      const lum = a < 8 ? 0 : rgbToLuminance(r, g, b);
      const idx = Math.min(chars.length - 1, Math.floor(lum * (chars.length - 1)));
      // Transparent pixels are always blank: without this, inverting
      // turned every transparent pixel into the densest character.
      row[x] = {
        char: a < 8 ? ' ' : chars[chars.length - 1 - idx],
        color: a < 8 || !color ? null : `rgb(${r}, ${g}, ${b})`,
      };
    }
    cells[y] = row;
  }
  return cells;
}

function cellsToText(cells) {
  return cells.map((row) => row.map((c) => c.char).join('')).join('\n');
}

// Render the ASCII art to a downloadable PNG.
function cellsToPng(cells, options) {
  const { foreground, background, color, fontPx } = options;
  const charW = fontPx * 0.6;
  const charH = fontPx * 1.05;
  const cols = cells[0]?.length || 0;
  const rows = cells.length;
  const width = Math.ceil(cols * charW);
  const height = Math.ceil(rows * charH);
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = background;
  ctx.fillRect(0, 0, width, height);
  ctx.font = `${fontPx}px ui-monospace, SFMono-Regular, Menlo, monospace`;
  ctx.textBaseline = 'top';
  for (let y = 0; y < rows; y += 1) {
    for (let x = 0; x < cols; x += 1) {
      const c = cells[y][x];
      ctx.fillStyle = color && c.color ? c.color : foreground;
      ctx.fillText(c.char, x * charW, y * charH);
    }
  }
  return new Promise((resolve, reject) => {
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('PNG encoding failed.'))), 'image/png');
  });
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

export default function ToolAscii() {
  const toast = useToast();
  const fileInputRef = useRef();

  const [imageUrl, setImageUrl] = useState(null);
  const [imageFile, setImageFile] = useState(null);
  const [img, setImg] = useState(null);
  const [width, setWidth] = useState(120);
  const [charsetId, setCharsetId] = useState('classic');
  const [invert, setInvert] = useState(false);
  const [color, setColor] = useState(true);
  const [dragOver, setDragOver] = useState(false);
  const [copied, setCopied] = useState(false);
  const [busy, setBusy] = useState(false);
  const [cells, setCells] = useState(null);
  const [convertError, setConvertError] = useState(null);

  useEffect(() => () => {
    if (imageUrl) URL.revokeObjectURL(imageUrl);
  }, [imageUrl]);

  const charset = useMemo(
    () => CHARSETS.find((c) => c.id === charsetId)?.chars || CHARSETS[0].chars,
    [charsetId],
  );

  // Conversion runs in an effect (not a memo) so a throw can surface as
  // a visible error instead of silently rendering an empty preview.
  // Throws here used to be swallowed by the memo's catch and returned
  // null with no message at all.
  useEffect(() => {
    if (!img) {
      setCells(null);
      setConvertError(null);
      return undefined;
    }
    let cancelled = false;
    try {
      const result = imageToAsciiCells(img, width, charset, invert, color);
      if (!cancelled) {
        setCells(result);
        setConvertError(null);
      }
    } catch (err) {
      if (!cancelled) {
        setCells(null);
        setConvertError(err);
      }
    }
    return () => { cancelled = true; };
  }, [img, width, charset, invert, color]);

  const handleFiles = useCallback(async (files) => {
    const file = files[0];
    if (!file) return;
    // A second pick while a load is in flight used to race the first
    // one (and could revoke its URL mid-load). Ignore it; the dropzone
    // shows "Reading image…" while busy.
    if (busy) return;
    // Some systems report an empty MIME type for images; fall back to
    // the file extension instead of rejecting a real image.
    const typeOk = file.type
      ? file.type.startsWith('image/')
      : /\.(png|jpe?g|gif|webp|svg|bmp|avif|ico)$/i.test(file.name || '');
    if (!typeOk) {
      toast.error('Pick an image file.');
      return;
    }
    if (file.size > MAX_FILE_BYTES) {
      toast.error('File too large (max 25 MB).');
      return;
    }
    const url = URL.createObjectURL(file);
    setBusy(true);
    try {
      const loaded = await loadImageElement(url);
      setImageUrl((prev) => {
        if (prev) URL.revokeObjectURL(prev);
        return url;
      });
      setImageFile(file);
      setImg(loaded);
    } catch {
      // A failed load used to leak the new object URL and keep showing
      // the previous image as if nothing had happened. Revoke the new
      // URL and clear the stale image so the failure is visible.
      URL.revokeObjectURL(url);
      setImageUrl((prev) => {
        if (prev) URL.revokeObjectURL(prev);
        return null;
      });
      setImageFile(null);
      setImg(null);
      toast.error('Could not read image.');
    } finally {
      setBusy(false);
    }
  }, [toast, busy]);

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

  function clearAll() {
    if (imageUrl) URL.revokeObjectURL(imageUrl);
    setImageUrl(null);
    setImageFile(null);
    setImg(null);
  }

  const grid = useMemo(
    () => (img ? asciiGridSize(img.naturalWidth, img.naturalHeight, width) : null),
    [img, width],
  );

  const text = useMemo(() => (cells ? cellsToText(cells) : ''), [cells]);
  const baseName = useMemo(
    () => (imageFile?.name || 'ascii').replace(/\.[^.]+$/, ''),
    [imageFile],
  );

  async function copyText() {
    if (!text) return;
    const markCopied = () => {
      setCopied(true);
      setTimeout(() => setCopied(false), 1200);
    };
    try {
      if (!navigator.clipboard?.writeText) throw new Error('Clipboard API unavailable.');
      await navigator.clipboard.writeText(text);
      markCopied();
    } catch {
      // Clipboard API is unavailable in non-secure contexts; fall back
      // to the legacy execCommand path instead of failing outright.
      try {
        const ta = document.createElement('textarea');
        ta.value = text;
        ta.setAttribute('readonly', '');
        ta.style.position = 'fixed';
        ta.style.opacity = '0';
        document.body.appendChild(ta);
        ta.select();
        const ok = document.execCommand('copy');
        ta.remove();
        if (!ok) throw new Error('Copy fallback failed.');
        markCopied();
      } catch {
        toast.error('Could not copy to clipboard.');
      }
    }
  }

  function downloadTxt() {
    if (!text) return;
    const blob = new Blob([text], { type: 'text/plain' });
    downloadBlob(blob, `${baseName}-ascii.txt`);
  }

  async function downloadPng() {
    if (!cells) return;
    try {
      const blob = await cellsToPng(cells, {
        foreground: '#0fff7a',
        background: '#0a1a0f',
        color,
        fontPx: 14,
      });
      downloadBlob(blob, `${baseName}-ascii.png`);
    } catch (err) {
      toast.error(err?.message || 'Could not export PNG.');
    }
  }

  return (
    <div className="min-h-screen flex flex-col bg-gray-50 dark:bg-[#0a1a0f] text-gray-900 dark:text-gray-100 transition-colors">
      <SiteMeta {...(getToolSeo('ascii') || {})} />
      <ToolNav />
      <Topbar hideSidebarToggle withToolNav onToggleSidebar={() => {}} />

      <main className="flex-1 pt-[56px] lg:pl-[var(--toolnav-w,220px)]">
        <AdSlot slotId="tools-top" />
        <div className="max-w-[1100px] mx-auto px-3 md:px-5 py-6">
          <header className="flex items-start gap-4 mb-6">
            <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-emerald-400 to-teal-600 text-white flex items-center justify-center shadow-lg shrink-0">
              <Hash size={22} />
            </div>
            <div>
              <h1 className="text-2xl md:text-3xl font-bold">ASCII Vision</h1>
              <p className="text-xs text-gray-500 dark:text-gray-400 mt-1 max-w-2xl leading-relaxed">
                Turn any image into ASCII art for retro-styled marketing assets. Pick a charset, width, and color mode. Copy as text or export as PNG.
              </p>
            </div>
          </header>

          <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_280px] gap-4">
            <div className="bg-white dark:bg-gray-900 rounded-2xl border border-gray-200 dark:border-gray-800 shadow-sm p-5 sm:p-6">
              {!imageUrl ? (
                <>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => fileInputRef.current?.click()}
                    onDragOver={(e) => { e.preventDefault(); setDragOver(true); }}
                    onDragLeave={() => setDragOver(false)}
                    onDrop={onDrop}
                    className={`w-full min-h-[260px] md:min-h-[360px] rounded-xl border-2 border-dashed flex flex-col items-center justify-center text-center px-4 transition-colors disabled:cursor-not-allowed ${
                      dragOver
                        ? 'border-emerald-500 bg-emerald-50 dark:bg-emerald-900/20'
                        : 'border-gray-200 dark:border-gray-700 hover:border-emerald-400 dark:hover:border-emerald-500 hover:bg-gray-50 dark:hover:bg-gray-800/40'
                    }`}
                  >
                    {busy ? (
                      <>
                        <p className="text-sm font-bold mb-1">Reading image…</p>
                        <p className="text-[11px] text-gray-500 dark:text-gray-400 max-w-md">
                          This only takes a moment.
                        </p>
                      </>
                    ) : (
                      <>
                        <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-emerald-400 to-teal-600 text-white flex items-center justify-center mb-3 shadow-md">
                          <Upload size={20} />
                        </div>
                        <p className="text-sm font-bold mb-1">Drop an image or click to browse</p>
                        <p className="text-[11px] text-gray-500 dark:text-gray-400 max-w-md">
                          PNG, JPG, or WebP · up to 25 MB · processed locally
                        </p>
                      </>
                    )}
                  </button>
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/*"
                    onChange={onFileChange}
                    className="hidden"
                  />
                </>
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

                  {convertError && !busy ? (
                    <div className="rounded-xl border border-red-200 dark:border-red-800/60 bg-red-50 dark:bg-red-900/20 p-4 text-center">
                      <p className="text-sm font-bold text-red-700 dark:text-red-300">Could not convert this image.</p>
                      <p className="text-xs text-red-600 dark:text-red-400 mt-1">
                        {convertError?.message || 'Try a PNG or JPG instead.'}
                      </p>
                    </div>
                  ) : (
                    <div className="rounded-xl overflow-auto bg-[#0a1a0f] p-3 max-h-[480px] border border-gray-100 dark:border-gray-800">
                      {busy && <p className="text-xs text-gray-400 text-center py-6">Reading image…</p>}
                      {!busy && cells && (
                        <pre
                          className="text-[8px] leading-[8px] m-0 whitespace-pre font-mono"
                          style={{ color: '#0fff7a' }}
                        >
                          {color
                            ? cells.map((row, y) => (
                              <span key={y} className="block" style={{ lineHeight: '8px' }}>
                                {row.map((c, x) => (
                                  <span key={x} style={{ color: c.color || undefined }}>{c.char}</span>
                                ))}
                              </span>
                            ))
                            : text}
                        </pre>
                      )}
                    </div>
                  )}

                  <p className="mt-3 text-[10px] text-gray-500 dark:text-gray-400">
                    {cells ? `${cells[0]?.length || 0} × ${cells.length} characters${grid?.capped ? ' · scaled down to 200 rows to keep tall images fast' : ''}` : ''}
                  </p>
                </div>
              )}
            </div>

            <aside className="bg-white dark:bg-gray-900 rounded-2xl border border-gray-200 dark:border-gray-800 shadow-sm p-5 sm:p-6 h-fit lg:sticky lg:top-[72px]">
              <div className="flex items-center gap-1.5 text-[10px] font-bold text-green-500 uppercase tracking-[0.15em] mb-3">
                <Sliders size={11} /> Settings
              </div>

              <p className="text-xs font-bold uppercase tracking-wider text-gray-500 dark:text-gray-400 mb-2">Charset</p>
              <div className="grid grid-cols-2 gap-1.5 mb-4">
                {CHARSETS.map((cs) => (
                  <button
                    key={cs.id}
                    onClick={() => setCharsetId(cs.id)}
                    className={`px-2 py-2 rounded-lg text-[11px] font-bold uppercase tracking-wider transition-all border ${
                      charsetId === cs.id
                        ? 'bg-emerald-500 border-emerald-500 text-white'
                        : 'bg-gray-50 dark:bg-gray-800/60 border-gray-100 dark:border-gray-800 text-gray-700 dark:text-gray-300 hover:border-emerald-400'
                    }`}
                  >
                    {cs.label}
                  </button>
                ))}
              </div>

              <div className="mb-4">
                <div className="flex items-center justify-between mb-1">
                  <span className="text-xs font-bold uppercase tracking-wider text-gray-500 dark:text-gray-400">Width (chars)</span>
                  <span className="text-[11px] font-bold text-gray-900 dark:text-white">{width}</span>
                </div>
                <input
                  type="range"
                  min={40}
                  max={300}
                  step={4}
                  value={width}
                  onChange={(e) => setWidth(Number(e.target.value))}
                  className="w-full"
                />
              </div>

              <div className="space-y-2 mb-4">
                <button
                  onClick={() => setInvert((v) => !v)}
                  className={`w-full px-3 py-2 rounded-lg text-[11px] font-bold uppercase tracking-wider transition-all border ${
                    invert
                      ? 'bg-emerald-500 border-emerald-500 text-white'
                      : 'bg-gray-50 dark:bg-gray-800/60 border-gray-100 dark:border-gray-800 text-gray-700 dark:text-gray-300 hover:border-emerald-400'
                  }`}
                >
                  {invert ? 'Inverted' : 'Normal Tone'}
                </button>
                <button
                  onClick={() => setColor((v) => !v)}
                  className={`w-full px-3 py-2 rounded-lg text-[11px] font-bold uppercase tracking-wider transition-all border flex items-center justify-center gap-2 ${
                    color
                      ? 'bg-emerald-500 border-emerald-500 text-white'
                      : 'bg-gray-50 dark:bg-gray-800/60 border-gray-100 dark:border-gray-800 text-gray-700 dark:text-gray-300 hover:border-emerald-400'
                  }`}
                >
                  <PaletteIcon size={11} /> {color ? 'Color On' : 'Color Off'}
                </button>
              </div>

              <button
                onClick={copyText}
                disabled={!text}
                className="w-full px-4 py-2.5 rounded-xl bg-gradient-to-r from-emerald-500 to-teal-500 text-white text-xs font-bold uppercase tracking-wider shadow-md hover:opacity-90 disabled:opacity-40 disabled:cursor-not-allowed transition-opacity flex items-center justify-center gap-2"
              >
                {copied ? <Check size={14} /> : <Copy size={14} />}
                {copied ? 'Copied' : 'Copy ASCII'}
              </button>

              {text && (
                <div className="mt-4 pt-4 border-t border-gray-100 dark:border-gray-800 space-y-1.5">
                  <p className="text-xs font-bold uppercase tracking-wider text-gray-500 dark:text-gray-400 mb-1">Export</p>
                  <button onClick={downloadTxt} className="w-full px-3 py-2 rounded-xl border border-gray-200 dark:border-gray-700 text-gray-700 dark:text-gray-200 text-[11px] font-bold uppercase tracking-wider hover:bg-gray-50 dark:hover:bg-gray-800 transition-colors flex items-center justify-center gap-2">
                    <Download size={12} /> .txt
                  </button>
                  <button onClick={downloadPng} className="w-full px-3 py-2 rounded-xl border border-gray-200 dark:border-gray-700 text-gray-700 dark:text-gray-200 text-[11px] font-bold uppercase tracking-wider hover:bg-gray-50 dark:hover:bg-gray-800 transition-colors flex items-center justify-center gap-2">
                    <Download size={12} /> .png
                  </button>
                </div>
              )}

              <div className="mt-4 pt-4 border-t border-gray-100 dark:border-gray-800 space-y-2 text-[10px] text-gray-500 dark:text-gray-400 leading-relaxed">
                <p>
                  <strong className="text-gray-700 dark:text-gray-300">100% local:</strong>{' '}
                  Renders entirely in your browser — your image is never uploaded.
                </p>
                <p>
                  <strong className="text-gray-700 dark:text-gray-300">Tip:</strong>{' '}
                  Try <em>Blocks</em> at width 80 for chunky retro art, or <em>Dense</em> at width 200 for photo-realistic detail.
                </p>
              </div>
            </aside>
          </div>
        </div>
        <AdSlot slotId="tools-bottom" />
        <Footer />
      </main>
    </div>
  );
}

// Surfaced for tests / future tooling.
export { CHARSETS, imageToAsciiCells, cellsToText, asciiGridSize };
