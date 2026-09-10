// Halftone Studio — professional halftone & stippling generator, cloned
// feature-for-feature from halftonestudio.designwithabir.com into the CSV
// Tree tool framework.
//
// Pure browser-side: amplitude-modulation dot grids (square / hexagonal /
// radial) with circle / square / triangle / hexagon / character shapes,
// plus a threshold-matrix mode. Exports PNG / SVG / clipboard.

import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowLeft, Upload, RefreshCw, Trash2, Download, Copy,
  Image as ImageIcon, Dices, Sliders, Sparkles, Move,
} from 'lucide-react';
import Topbar from '../components/Topbar';
import ToolNav from '../components/ToolNav';
import Footer from '../components/Footer';
import SiteMeta from '../components/SiteMeta';
import { getToolSeo } from '../data/toolSeo';
import { useToast } from '../contexts/ToastContext';

const MAX_FILE_BYTES = 25 * 1024 * 1024;

const DEFAULT_SETTINGS = {
  algorithm: 'am',
  fitMode: 'fit',
  baseResolution: 2000,
  blur: 0,
  gamma: 1,
  contrast: 0,
  gridType: 'square',
  spacing: 10,
  rotation: 0,
  jitterX: 0,
  jitterY: 0,
  jitterRotation: 0,
  channel: 'inverseLuminance',
  invertChannel: false,
  rendererType: 'circle',
  outlineMode: false,
  minSize: 0.1,
  maxSize: 1,
  globalSize: 1,
  characterString: '@#*+=-:. ',
  fontFamily: 'monospace',
  fontSize: 12,
  fontWeight: 400,
  foregroundColor: '#000000',
  backgroundColor: '#ffffff',
  useSourceColors: false,
};

function uid() {
  return `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

function loadImageElement(src) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = reject;
    img.src = src;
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

// Fit / fill / fitSquare / stretch to baseResolution, then copy pixels.
function processSource(img, settings) {
  const base = settings.baseResolution;
  let w = img.naturalWidth;
  let h = img.naturalHeight;
  switch (settings.fitMode) {
    case 'fitSquare':
      w = base; h = base;
      break;
    case 'fill':
    case 'fit': {
      const scale = Math.min(base / w, base / h);
      w *= scale; h *= scale;
      break;
    }
    case 'stretch':
      w = base; h = base;
      break;
    default:
      break;
  }
  w = Math.floor(w);
  h = Math.floor(h);
  const cv = document.createElement('canvas');
  cv.width = w;
  cv.height = h;
  const ctx = cv.getContext('2d', { willReadFrequently: true });
  ctx.drawImage(img, 0, 0, w, h);
  let data = ctx.getImageData(0, 0, w, h);

  // Blur (box blur over the source data).
  if (settings.blur > 0) {
    const src = new Uint8ClampedArray(data.data);
    const { data: d } = data;
    for (let y = 0; y < h; y += 1) {
      for (let x = 0; x < w; x += 1) {
        let r = 0; let g = 0; let b = 0; let n = 0;
        for (let dy = -settings.blur; dy <= settings.blur; dy += 1) {
          for (let dx = -settings.blur; dx <= settings.blur; dx += 1) {
            const px = x + dx; const py = y + dy;
            if (px >= 0 && px < w && py >= 0 && py < h) {
              const i = (py * w + px) * 4;
              r += src[i]; g += src[i + 1]; b += src[i + 2]; n += 1;
            }
          }
        }
        const i = (y * w + x) * 4;
        d[i] = r / n; d[i + 1] = g / n; d[i + 2] = b / n;
      }
    }
  }

  // Gamma + contrast on every pixel (clamp always applied like source).
  const { data: px } = data;
  const cf = 259 * (settings.contrast + 255) / (255 * (259 - settings.contrast));
  for (let i = 0; i < px.length; i += 4) {
    let r = px[i]; let g = px[i + 1]; let b = px[i + 2];
    if (settings.gamma !== 1) {
      r = Math.pow(r / 255, settings.gamma) * 255;
      g = Math.pow(g / 255, settings.gamma) * 255;
      b = Math.pow(b / 255, settings.gamma) * 255;
    }
    if (settings.contrast !== 0) {
      r = cf * (r - 128) + 128;
      g = cf * (g - 128) + 128;
      b = cf * (b - 128) + 128;
    }
    px[i] = Math.max(0, Math.min(255, r));
    px[i + 1] = Math.max(0, Math.min(255, g));
    px[i + 2] = Math.max(0, Math.min(255, b));
  }
  return { data, width: w, height: h };
}

// Sample a single-channel brightness (0..1) at (x, y).
function samplePixel(imageData, x, y, settings) {
  const { width, height, data } = imageData;
  x = Math.max(0, Math.min(width - 1, Math.floor(x)));
  y = Math.max(0, Math.min(height - 1, Math.floor(y)));
  const i = (y * width + x) * 4;
  const r = data[i]; const g = data[i + 1]; const b = data[i + 2]; const a = data[i + 3];
  let v;
  switch (settings.channel) {
    case 'luminance': v = 0.299 * r + 0.587 * g + 0.114 * b; break;
    case 'inverseLuminance': v = 255 - (0.299 * r + 0.587 * g + 0.114 * b); break;
    case 'red': v = r; break;
    case 'green': v = g; break;
    case 'blue': v = b; break;
    case 'alpha': v = a; break;
    default: v = 0.299 * r + 0.587 * g + 0.114 * b;
  }
  if (settings.invertChannel) v = 255 - v;
  return v / 255;
}

function getPixelColor(imageData, x, y) {
  const { width, height, data } = imageData;
  x = Math.max(0, Math.min(width - 1, Math.floor(x)));
  y = Math.max(0, Math.min(height - 1, Math.floor(y)));
  const i = (y * width + x) * 4;
  return `rgb(${data[i]}, ${data[i + 1]}, ${data[i + 2]})`;
}

// Generate the dot grid centers (square / hexagonal / radial) with jitter.
function generateGrid(w, h, settings) {
  const pts = [];
  const s = settings.spacing;
  switch (settings.gridType) {
    case 'square':
      for (let y = 0; y <= h + s; y += s) {
        for (let x = 0; x <= w + s; x += s) {
          pts.push({
            x: x + (Math.random() - 0.5) * settings.jitterX,
            y: y + (Math.random() - 0.5) * settings.jitterY,
            rotation: settings.rotation + (Math.random() - 0.5) * settings.jitterRotation,
          });
        }
      }
      break;
    case 'hexagonal': {
      const rowH = s * Math.sqrt(3);
      for (let row = 0; row * rowH <= h + rowH; row += 1) {
        const off = (row % 2) * (s / 2);
        for (let x = 0; x * s <= w + s; x += 1) {
          const px = x * s + off;
          const py = row * rowH;
          pts.push({
            x: px + (Math.random() - 0.5) * settings.jitterX,
            y: py + (Math.random() - 0.5) * settings.jitterY,
            rotation: settings.rotation + (Math.random() - 0.5) * settings.jitterRotation,
          });
        }
      }
      break;
    }
    case 'radial': {
      const cx = w / 2;
      const cy = h / 2;
      const maxR = Math.sqrt(cx * cx + cy * cy);
      for (let r = s; r < maxR; r += s) {
        const circ = 2 * Math.PI * r;
        const count = Math.floor(circ / s);
        for (let i = 0; i < count; i += 1) {
          const ang = (i / count) * 2 * Math.PI + settings.rotation * (Math.PI / 180);
          const px = cx + r * Math.cos(ang);
          const py = cy + r * Math.sin(ang);
          if (px >= 0 && px < w && py >= 0 && py < h) {
            pts.push({
              x: px + (Math.random() - 0.5) * settings.jitterX,
              y: py + (Math.random() - 0.5) * settings.jitterY,
              rotation: ang + (Math.random() - 0.5) * settings.jitterRotation,
            });
          }
        }
      }
      break;
    }
    default:
      break;
  }
  return pts;
}

function drawShape(ctx, type, size, settings, brightness) {
  const t = size;
  const strokeOrFill = () => {
    if (settings.outlineMode) {
      ctx.lineWidth = Math.max(1, t * 0.1);
      ctx.stroke();
    } else {
      ctx.fill();
    }
  };
  switch (type) {
    case 'circle':
      ctx.beginPath();
      ctx.arc(0, 0, t / 2, 0, Math.PI * 2);
      strokeOrFill();
      break;
    case 'square': {
      const n = t / 2;
      if (settings.outlineMode) {
        ctx.lineWidth = Math.max(1, t * 0.1);
        ctx.strokeRect(-n, -n, t, t);
      } else {
        ctx.fillRect(-n, -n, t, t);
      }
      break;
    }
    case 'triangle': {
      const n = t * Math.sqrt(3) / 2;
      ctx.beginPath();
      ctx.moveTo(0, -n / 2);
      ctx.lineTo(-t / 2, n / 2);
      ctx.lineTo(t / 2, n / 2);
      ctx.closePath();
      strokeOrFill();
      break;
    }
    case 'hexagon': {
      ctx.beginPath();
      for (let i = 0; i < 6; i += 1) {
        const ang = Math.PI / 3 * i;
        const px = t / 2 * Math.cos(ang);
        const py = t / 2 * Math.sin(ang);
        if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
      }
      ctx.closePath();
      strokeOrFill();
      break;
    }
    case 'character': {
      const chars = settings.characterString;
      const idx = Math.floor(brightness * (chars.length - 1));
      ctx.font = `${settings.fontWeight} ${settings.fontSize}px ${settings.fontFamily}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(chars[idx] || chars[0], 0, 0);
      break;
    }
    default:
      ctx.beginPath();
      ctx.arc(0, 0, t / 2, 0, Math.PI * 2);
      strokeOrFill();
  }
}

// Threshold-matrix (4x4 Bayer) render.
function renderThresholdMatrix(ctx, imageData, settings) {
  const matrix = [
    [0, 8, 2, 10],
    [12, 4, 14, 6],
    [3, 11, 1, 9],
    [15, 7, 13, 5],
  ];
  const n = imageData.width;
  const a = imageData.height;
  const s = imageData.data;
  for (let y = 0; y < a; y += 1) {
    for (let x = 0; x < n; x += 1) {
      const i = (y * n + x) * 4;
      const lum = (0.299 * s[i] + 0.587 * s[i + 1] + 0.114 * s[i + 2]) / 255;
      const t = matrix[y % 4][x % 4] / 16;
      if (lum <= t) {
        ctx.fillStyle = settings.foregroundColor;
        ctx.fillRect(x, y, 1, 1);
      }
    }
  }
}

// Render the AM dot grid onto a canvas.
function renderAM(ctx, points, imageData, settings) {
  for (const p of points) {
    const brightness = samplePixel(imageData, p.x, p.y, settings);
    const size = (settings.minSize + (settings.maxSize - settings.minSize) * (1 - brightness))
      * settings.globalSize * settings.spacing;
    if (size < 0.1) continue;
    let color = settings.foregroundColor;
    if (settings.useSourceColors) color = getPixelColor(imageData, p.x, p.y);
    ctx.save();
    ctx.translate(p.x, p.y);
    if (p.rotation) ctx.rotate(p.rotation * Math.PI / 180);
    ctx.fillStyle = color;
    ctx.strokeStyle = color;
    drawShape(ctx, settings.rendererType, size, settings, brightness);
    ctx.restore();
  }
}

// Full render to canvas; returns { width, height, imageData }.
function renderBento(processed, settings) {
  const { width, height } = processed;
  const cv = document.createElement('canvas');
  cv.width = width;
  cv.height = height;
  const ctx = cv.getContext('2d');
  if (!settings.transparent) {
    ctx.fillStyle = settings.backgroundColor;
    ctx.fillRect(0, 0, width, height);
  }
  if (settings.algorithm === 'dithering') {
    renderThresholdMatrix(ctx, processed, settings);
  } else {
    const points = generateGrid(width, height, settings);
    renderAM(ctx, points, processed, settings);
  }
  return {
    width,
    height,
    imageData: ctx.getImageData(0, 0, width, height),
  };
}

function svgEsc(s) {
  return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

// SVG export mirroring renderBento's output as vector primitives.
function renderSVG(processed, settings) {
  const n = processed.width;
  const a = processed.height;
  if (settings.algorithm === 'dithering') {
    let out = `<?xml version="1.0" encoding="UTF-8"?>\n<svg xmlns="http://www.w3.org/2000/svg" width="${n}" height="${a}" viewBox="0 0 ${n} ${a}">`;
    if (!settings.transparent) out += `\n  <rect width="${n}" height="${a}" fill="${settings.backgroundColor}"/>`;
    const matrix = [
      [0, 8, 2, 10],
      [12, 4, 14, 6],
      [3, 11, 1, 9],
      [15, 7, 13, 5],
    ];
    const s = processed.data;
    for (let y = 0; y < a; y += 1) {
      for (let x = 0; x < n; x += 1) {
        const i = (y * n + x) * 4;
        const lum = (0.299 * s[i] + 0.587 * s[i + 1] + 0.114 * s[i + 2]) / 255;
        if (lum <= matrix[y % 4][x % 4] / 16) {
          out += `\n    <rect x="${x}" y="${y}" width="1" height="1" fill="${settings.foregroundColor}"/>`;
        }
      }
    }
    return `${out}\n</svg>`;
  }

  const points = generateGrid(n, a, settings);
  let out = `<?xml version="1.0" encoding="UTF-8"?>\n<svg xmlns="http://www.w3.org/2000/svg" width="${n}" height="${a}" viewBox="0 0 ${n} ${a}">`;
  if (!settings.transparent) out += `\n  <rect width="${n}" height="${a}" fill="${settings.backgroundColor}"/>`;
  out += '\n  <g>';
  for (const p of points) {
    if (p.x < 0 || p.x > n || p.y < 0 || p.y > a) continue;
    const d = samplePixel(processed, p.x, p.y, settings);
    const size = (settings.minSize + (settings.maxSize - settings.minSize) * (1 - d))
      * settings.globalSize * settings.spacing;
    if (size < 0.1) continue;
    let color = settings.foregroundColor;
    if (settings.useSourceColors) color = getPixelColor(processed, p.x, p.y);
    const rot = p.rotation || 0;
    const transform = `translate(${p.x}, ${p.y})${rot !== 0 ? ` rotate(${rot})` : ''}`;
    const fill = settings.outlineMode ? 'none' : color;
    const stroke = settings.outlineMode ? color : 'none';
    const strokeW = settings.outlineMode ? Math.max(1, size * 0.1) : 0;
    switch (settings.rendererType) {
      case 'circle':
        out += `\n    <circle transform="${transform}" r="${size / 2}" fill="${fill}" stroke="${stroke}" stroke-width="${strokeW}"/>`;
        break;
      case 'square': {
        const half = size / 2;
        out += `\n    <rect transform="${transform}" x="${-half}" y="${-half}" width="${size}" height="${size}" fill="${fill}" stroke="${stroke}" stroke-width="${strokeW}"/>`;
        break;
      }
      case 'triangle': {
        const n3 = size * Math.sqrt(3) / 2;
        out += `\n    <polygon transform="${transform}" points="0,${-n3 / 2} ${-size / 2},${n3 / 2} ${size / 2},${n3 / 2}" fill="${fill}" stroke="${stroke}" stroke-width="${strokeW}"/>`;
        break;
      }
      case 'hexagon': {
        let pts = '';
        for (let i = 0; i < 6; i += 1) {
          const ang = Math.PI / 3 * i;
          pts += `${size / 2 * Math.cos(ang)},${size / 2 * Math.sin(ang)} `;
        }
        out += `\n    <polygon transform="${transform}" points="${pts.trim()}" fill="${fill}" stroke="${stroke}" stroke-width="${strokeW}"/>`;
        break;
      }
      case 'character': {
        const chars = settings.characterString;
        const idx = Math.floor(d * (chars.length - 1));
        out += `\n    <text transform="${transform}" font-family="${svgEsc(settings.fontFamily)}" font-size="${settings.fontSize}" font-weight="${settings.fontWeight}" text-anchor="middle" dominant-baseline="central" fill="${color}">${svgEsc(chars[idx] || chars[0])}</text>`;
        break;
      }
      default:
        out += `\n    <circle transform="${transform}" r="${size / 2}" fill="${fill}" stroke="${stroke}" stroke-width="${strokeW}"/>`;
    }
  }
  return `${out}\n  </g>\n</svg>`;
}

function Section({ title, defaultOpen, children }) {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <div className="border-b border-gray-100 dark:border-gray-800">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="w-full flex items-center justify-between px-3 py-2.5 text-[10px] font-bold uppercase tracking-[0.15em] text-gray-500 dark:text-gray-400 hover:text-gray-800 dark:hover:text-gray-200 transition-colors"
      >
        <span className="flex items-center gap-1.5"><Sliders size={11} /> {title}</span>
        <span className={`transform transition-transform ${open ? 'rotate-180' : ''}`}>▾</span>
      </button>
      {open && <div className="px-3 pb-3 space-y-3">{children}</div>}
    </div>
  );
}

function Control({ label, value, children }) {
  return (
    <div>
      <div className="flex items-center justify-between mb-1">
        <label className="text-[10px] font-bold text-gray-500 dark:text-gray-400 uppercase tracking-wider">{label}</label>
        <span className="text-[11px] font-bold text-gray-900 dark:text-white">{value}</span>
      </div>
      {children}
    </div>
  );
}

function Select({ label, value, onChange, options }) {
  return (
    <div>
      <label className="text-[10px] font-bold text-gray-500 dark:text-gray-400 uppercase tracking-wider mb-1 block">{label}</label>
      <select
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="w-full px-2 py-1.5 rounded-lg border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 text-xs font-bold"
      >
        {options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
      </select>
    </div>
  );
}

function Checkbox({ label, checked, onChange }) {
  return (
    <div className="flex items-center justify-between">
      <label className="text-[10px] font-bold text-gray-500 dark:text-gray-400 uppercase tracking-wider">{label}</label>
      <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} />
    </div>
  );
}

export default function ToolHalftoneStudio() {
  const toast = useToast();
  const fileInputRef = useRef(null);
  const canvasRef = useRef(null);
  const [items, setItems] = useState([]);
  const [settings, setSettings] = useState(DEFAULT_SETTINGS);
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [exportScale, setExportScale] = useState(1);
  const [dragOver, setDragOver] = useState(false);
  const [exporting, setExporting] = useState(false);
  const processedRef = useRef(null);

  const patch = (key, value) => setSettings((s) => ({ ...s, [key]: value }));

  const addFiles = useCallback(async (rawFiles) => {
    const valid = [];
    for (const f of rawFiles) {
      if (!f.type.startsWith('image/')) continue;
      if (f.size > MAX_FILE_BYTES) { toast.error(`${f.name}: file too large (max 25 MB).`); continue; }
      valid.push(f);
    }
    if (!valid.length) return;
    const loaded = await Promise.all(valid.map(async (file) => {
      const url = URL.createObjectURL(file);
      try {
        const img = await loadImageElement(url);
        return { id: uid(), url, img };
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

  function clearAll() {
    setItems((curr) => {
      curr.forEach((it) => { if (it.url) URL.revokeObjectURL(it.url); });
      return [];
    });
    processedRef.current = null;
    setZoom(1);
    setPan({ x: 0, y: 0 });
  }

  function resetSettings() {
    setSettings(DEFAULT_SETTINGS);
  }

  useEffect(() => () => {
    setItems((curr) => {
      curr.forEach((it) => { if (it.url) URL.revokeObjectURL(it.url); });
      return [];
    });
  }, []);

  const source = items[0];
  const sourceImg = source?.img || null;

  function randomizeColors() {
    const rand = () => `#${Array.from({ length: 6 }, () => '0123456789ABCDEF'[Math.floor(Math.random() * 16)]).join('')}`;
    setSettings((s) => ({ ...s, foregroundColor: rand(), backgroundColor: rand() }));
  }

  function resetColors() {
    setSettings((s) => ({ ...s, foregroundColor: '#000000', backgroundColor: '#ffffff' }));
  }

  // Process + render.
  useEffect(() => {
    const cv = canvasRef.current;
    if (!cv || !sourceImg) return;
    const processed = processSource(sourceImg, settings);
    processedRef.current = processed;
    const out = renderBento(processed, settings);
    cv.width = out.width;
    cv.height = out.height;
    const ctx = cv.getContext('2d');
    ctx.clearRect(0, 0, cv.width, cv.height);
    ctx.putImageData(out.imageData, 0, 0);
  }, [sourceImg, settings]);

  function downloadPng() {
    if (!sourceImg) return;
    const cv = canvasRef.current;
    const out = document.createElement('canvas');
    out.width = cv.width * exportScale;
    out.height = cv.height * exportScale;
    const octx = out.getContext('2d');
    octx.scale(exportScale, exportScale);
    octx.drawImage(cv, 0, 0);
    out.toBlob((b) => {
      if (b) downloadBlob(b, `halftone-${Date.now()}.png`);
    }, 'image/png');
  }

  function downloadSvg() {
    if (!processedRef.current) return;
    const svg = renderSVG(processedRef.current, settings);
    downloadBlob(new Blob([svg], { type: 'image/svg+xml' }), `halftone-${Date.now()}.svg`);
  }

  async function copyToClipboard() {
    if (!sourceImg || exporting) return;
    setExporting(true);
    try {
      const cv = canvasRef.current;
      const out = document.createElement('canvas');
      out.width = cv.width * exportScale;
      out.height = cv.height * exportScale;
      const octx = out.getContext('2d');
      octx.scale(exportScale, exportScale);
      octx.drawImage(cv, 0, 0);
      const blob = await new Promise((resolve) => out.toBlob(resolve, 'image/png'));
      if (blob) {
        await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]);
        toast.success('Image copied to clipboard!');
      }
    } catch {
      toast.error('Failed to copy image to clipboard.');
    } finally {
      setExporting(false);
    }
  }

  function onWheel(e) {
    if (!sourceImg) return;
    const factor = e.deltaY > 0 ? 0.9 : 1.1;
    setZoom((z) => Math.max(0.1, Math.min(5, z * factor)));
  }

  function onMouseDown(e) {
    if (!sourceImg || e.button !== 0) return;
    let sx = e.clientX;
    let sy = e.clientY;
    const move = (ev) => {
      setPan((p) => ({ x: p.x + ev.clientX - sx, y: p.y + ev.clientY - sy }));
      sx = ev.clientX;
      sy = ev.clientY;
    };
    const up = () => {
      window.removeEventListener('mousemove', move);
      window.removeEventListener('mouseup', up);
    };
    window.addEventListener('mousemove', move);
    window.addEventListener('mouseup', up);
  }

  const isAM = settings.algorithm === 'am';
  const modeLabel = isAM ? 'Halftone' : 'Threshold Matrix';

  return (
    <div className="min-h-screen flex flex-col bg-gray-50 dark:bg-[#0a1a0f] text-gray-900 dark:text-gray-100 transition-colors">
      <SiteMeta {...(getToolSeo('halftoneStudio') || {})} />
      <ToolNav />
      <Topbar hideSidebarToggle withToolNav onToggleSidebar={() => {}} />

      <main className="flex-1 pt-[56px] lg:pl-[var(--toolnav-w,220px)]">
        <div className="max-w-[1200px] mx-auto px-3 md:px-5 py-6">
          <Link to="/tools/generator" className="inline-flex items-center gap-2 text-gray-500 hover:text-gray-700 dark:text-gray-400 dark:hover:text-gray-200 text-xs mb-4 transition-colors">
            <ArrowLeft size={14} /> Back to Generator
          </Link>

          <header className="flex items-start gap-4 mb-6 animate-slide-up">
            <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-orange-400 to-red-500 text-white flex items-center justify-center shadow-lg shrink-0">
              <Dices size={22} />
            </div>
            <div>
              <h1 className="text-2xl md:text-3xl font-bold">Halftone Studio</h1>
              <p className="text-xs text-gray-500 dark:text-gray-400 mt-1 max-w-2xl leading-relaxed">
                Professional halftone & stippling generator — amplitude-modulation dot grids, threshold matrices and character patterns. Export PNG, SVG or copy to clipboard.
              </p>
            </div>
          </header>

          <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_300px] gap-5">
            {/* Left: workspace */}
            <div className="bg-white dark:bg-gray-900 rounded-2xl border border-gray-200 dark:border-gray-800 p-3 md:p-4">
              {!sourceImg ? (
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  onDragOver={(e) => { e.preventDefault(); setDragOver(true); }}
                  onDragLeave={() => setDragOver(false)}
                  onDrop={onDrop}
                  className={`w-full min-h-[300px] rounded-xl border-2 border-dashed flex flex-col items-center justify-center text-center px-4 transition-colors ${
                    dragOver
                      ? 'border-orange-500 bg-orange-50 dark:bg-orange-900/20'
                      : 'border-gray-200 dark:border-gray-700 hover:border-orange-400 dark:hover:border-orange-500 hover:bg-gray-50 dark:hover:bg-gray-800/40'
                  }`}
                >
                  <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-orange-400 to-red-500 text-white flex items-center justify-center mb-3 shadow-md">
                    <Upload size={20} />
                  </div>
                  <p className="text-sm font-bold mb-1">Choose Image</p>
                  <p className="text-[11px] text-gray-500 dark:text-gray-400">or drag and drop · up to 25 MB</p>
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
                  <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                    <p className="text-xs font-bold truncate max-w-[220px]">{source.img.src.split('/').pop() || 'image'}</p>
                    <div className="flex gap-1.5 shrink-0">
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

                  <div
                    onWheel={onWheel}
                    onMouseDown={onMouseDown}
                    className="rounded-xl overflow-hidden bg-gray-100 dark:bg-gray-800 border border-gray-100 dark:border-gray-800 flex items-center justify-center relative"
                    style={{ height: 'min(60vh, 480px)', cursor: 'grab' }}
                  >
                    <canvas
                      ref={canvasRef}
                      className="max-w-full max-h-full"
                      style={{ transform: `translate(${pan.x}px, ${pan.y}px) scale(${zoom})`, imageRendering: 'pixelated', transformOrigin: 'center' }}
                    />
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 mt-2 text-[10px] text-gray-500 dark:text-gray-400">
                    <div className="flex gap-3">
                      <span>Zoom: <b className="text-gray-800 dark:text-gray-200">{Math.round(zoom * 100)}%</b></span>
                      <span>Mode: <b className="text-gray-800 dark:text-gray-200">{modeLabel}</b></span>
                      <span>Dimensions: <b className="text-gray-800 dark:text-gray-200">{canvasRef.current?.width || sourceImg.naturalWidth} x {canvasRef.current?.height || sourceImg.naturalHeight}</b></span>
                    </div>
                    <span className="flex items-center gap-1"><Move size={10} /> drag to pan · scroll to zoom</span>
                  </div>
                </div>
              )}
            </div>

            {/* Right: controls */}
            <aside className="bg-white dark:bg-gray-900 rounded-2xl border border-gray-200 dark:border-gray-800 overflow-hidden h-fit lg:sticky lg:top-[72px] max-h-[calc(100vh-88px)] overflow-y-auto">
              <Section title="Canvas & Adjustments" defaultOpen>
                <Select
                  label="Algorithm"
                  value={settings.algorithm}
                  onChange={(v) => patch('algorithm', v)}
                  options={[
                    { value: 'am', label: 'Amplitude Modulation' },
                    { value: 'dithering', label: 'Threshold Matrix' },
                  ]}
                />
                <Select
                  label="Fit Mode"
                  value={settings.fitMode}
                  onChange={(v) => patch('fitMode', v)}
                  options={[
                    { value: 'fit', label: 'Fit' },
                    { value: 'fill', label: 'Fill' },
                    { value: 'fitSquare', label: 'Fit to Square' },
                    { value: 'stretch', label: 'Stretch' },
                  ]}
                />
                <Control label="Blur" value={settings.blur}>
                  <input type="range" min={0} max={20} step={0.1} value={settings.blur} onChange={(e) => patch('blur', Number(e.target.value))} className="w-full" />
                </Control>
                <Control label="Gamma" value={settings.gamma}>
                  <input type="range" min={0} max={5} step={0.1} value={settings.gamma} onChange={(e) => patch('gamma', Number(e.target.value))} className="w-full" />
                </Control>
                <Control label="Contrast" value={settings.contrast}>
                  <input type="range" min={-100} max={100} value={settings.contrast} onChange={(e) => patch('contrast', Number(e.target.value))} className="w-full" />
                </Control>
              </Section>

              {isAM && (
                <Section title="Grid Settings" defaultOpen>
                  <Select
                    label="Grid Type"
                    value={settings.gridType}
                    onChange={(v) => patch('gridType', v)}
                    options={[
                      { value: 'square', label: 'Square' },
                      { value: 'hexagonal', label: 'Hexagonal' },
                      { value: 'radial', label: 'Radial' },
                    ]}
                  />
                  <Control label="Spacing" value={settings.spacing}>
                    <input type="range" min={1} max={200} value={settings.spacing} onChange={(e) => patch('spacing', Number(e.target.value))} className="w-full" />
                  </Control>
                  <Control label="Rotation" value={settings.rotation}>
                    <input type="range" min={-360} max={360} value={settings.rotation} onChange={(e) => patch('rotation', Number(e.target.value))} className="w-full" />
                  </Control>
                  <Control label="Jitter X" value={settings.jitterX}>
                    <input type="range" min={0} max={50} step={0.1} value={settings.jitterX} onChange={(e) => patch('jitterX', Number(e.target.value))} className="w-full" />
                  </Control>
                  <Control label="Jitter Y" value={settings.jitterY}>
                    <input type="range" min={0} max={50} step={0.1} value={settings.jitterY} onChange={(e) => patch('jitterY', Number(e.target.value))} className="w-full" />
                  </Control>
                  <Control label="Jitter Rotation" value={settings.jitterRotation}>
                    <input type="range" min={0} max={180} value={settings.jitterRotation} onChange={(e) => patch('jitterRotation', Number(e.target.value))} className="w-full" />
                  </Control>
                </Section>
              )}

              <Section title="Sampling & Channels">
                <Select
                  label="Channel"
                  value={settings.channel}
                  onChange={(v) => patch('channel', v)}
                  options={[
                    { value: 'luminance', label: 'Luminance' },
                    { value: 'inverseLuminance', label: 'Inverse Luminance' },
                    { value: 'red', label: 'Red' },
                    { value: 'green', label: 'Green' },
                    { value: 'blue', label: 'Blue' },
                    { value: 'alpha', label: 'Alpha' },
                  ]}
                />
                <Checkbox label="Invert Channel" checked={settings.invertChannel} onChange={(v) => patch('invertChannel', v)} />
              </Section>

              {isAM && (
                <Section title="Dots & Patterns">
                  <Select
                    label="Style"
                    value={settings.rendererType}
                    onChange={(v) => patch('rendererType', v)}
                    options={[
                      { value: 'circle', label: 'Circle' },
                      { value: 'square', label: 'Square' },
                      { value: 'triangle', label: 'Triangle' },
                      { value: 'hexagon', label: 'Hexagon' },
                      { value: 'character', label: 'Character' },
                    ]}
                  />
                  <Checkbox label="Outline Mode" checked={settings.outlineMode} onChange={(v) => patch('outlineMode', v)} />
                  <Control label="Min Size" value={settings.minSize}>
                    <input type="range" min={0} max={2} step={0.01} value={settings.minSize} onChange={(e) => patch('minSize', Number(e.target.value))} className="w-full" />
                  </Control>
                  <Control label="Max Size" value={settings.maxSize}>
                    <input type="range" min={0} max={2} step={0.01} value={settings.maxSize} onChange={(e) => patch('maxSize', Number(e.target.value))} className="w-full" />
                  </Control>
                  <Control label="Global Size" value={settings.globalSize}>
                    <input type="range" min={0.1} max={3} step={0.1} value={settings.globalSize} onChange={(e) => patch('globalSize', Number(e.target.value))} className="w-full" />
                  </Control>
                </Section>
              )}

              {isAM && settings.rendererType === 'character' && (
                <Section title="Character Settings" defaultOpen>
                  <div>
                    <label className="text-[10px] font-bold text-gray-500 dark:text-gray-400 uppercase tracking-wider mb-1 block">Characters</label>
                    <input
                      type="text"
                      value={settings.characterString}
                      onChange={(e) => patch('characterString', e.target.value)}
                      className="w-full px-2 py-1.5 rounded-lg border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 text-xs font-mono"
                    />
                  </div>
                  <Control label="Font Size" value={settings.fontSize}>
                    <input type="range" min={6} max={48} value={settings.fontSize} onChange={(e) => patch('fontSize', Number(e.target.value))} className="w-full" />
                  </Control>
                  <Control label="Font Weight" value={settings.fontWeight}>
                    <input type="range" min={100} max={900} step={100} value={settings.fontWeight} onChange={(e) => patch('fontWeight', Number(e.target.value))} className="w-full" />
                  </Control>
                </Section>
              )}

              <Section title="Colors & Palette">
                <Select
                  label="Color Count"
                  value={settings.useSourceColors ? 'source' : '2'}
                  onChange={(v) => patch('useSourceColors', v === 'source')}
                  options={[
                    { value: '2', label: '2 Colors' },
                    { value: 'source', label: 'Source Colors' },
                  ]}
                />
                {!settings.useSourceColors && (
                  <>
                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <label className="text-[10px] font-bold text-gray-500 dark:text-gray-400 uppercase tracking-wider mb-1 block">Foreground</label>
                        <input
                          type="color"
                          value={settings.foregroundColor}
                          onChange={(e) => patch('foregroundColor', e.target.value)}
                          className="w-full h-9 rounded-lg border border-gray-200 dark:border-gray-700 cursor-pointer"
                        />
                      </div>
                      <div>
                        <label className="text-[10px] font-bold text-gray-500 dark:text-gray-400 uppercase tracking-wider mb-1 block">Background</label>
                        <input
                          type="color"
                          value={settings.backgroundColor}
                          onChange={(e) => patch('backgroundColor', e.target.value)}
                          className="w-full h-9 rounded-lg border border-gray-200 dark:border-gray-700 cursor-pointer"
                        />
                      </div>
                    </div>
                    <div className="grid grid-cols-2 gap-1.5">
                      <button
                        onClick={randomizeColors}
                        className="flex items-center justify-center gap-1.5 px-2 py-1.5 rounded-lg bg-gradient-to-r from-orange-500 to-red-500 text-white text-[10px] font-bold uppercase tracking-wider shadow-sm hover:opacity-90 transition-opacity"
                      >
                        <RefreshCw size={11} /> Randomize
                      </button>
                      <button
                        onClick={resetColors}
                        className="px-2 py-1.5 rounded-lg border border-gray-200 dark:border-gray-700 text-[10px] font-bold uppercase tracking-wider text-gray-600 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-gray-800 transition-colors"
                      >
                        Reset
                      </button>
                    </div>
                  </>
                )}
              </Section>

              <Section title="Export">
                <div>
                  <label className="text-[10px] font-bold text-gray-500 dark:text-gray-400 uppercase tracking-wider mb-1 block">PNG Scale</label>
                  <select
                    value={exportScale}
                    onChange={(e) => setExportScale(Number(e.target.value))}
                    className="w-full px-2 py-1.5 rounded-lg border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 text-xs font-bold"
                  >
                    {[1, 2, 4, 8].map((s) => <option key={s} value={s}>{s}x Scale</option>)}
                  </select>
                </div>
                <button
                  onClick={downloadPng}
                  disabled={!sourceImg}
                  className="w-full flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg bg-gradient-to-r from-orange-500 to-red-500 text-white text-[10px] font-bold uppercase tracking-wider shadow-md hover:opacity-90 disabled:opacity-40 disabled:cursor-not-allowed transition-opacity"
                >
                  <Download size={12} /> Download PNG
                </button>
                <button
                  onClick={downloadSvg}
                  disabled={!sourceImg}
                  className="w-full flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg border border-gray-200 dark:border-gray-700 text-[10px] font-bold uppercase tracking-wider text-gray-600 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-gray-800 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
                >
                  <ImageIcon size={12} /> Download SVG (Vector)
                </button>
                <button
                  onClick={copyToClipboard}
                  disabled={!sourceImg || exporting}
                  className="w-full flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg border border-gray-200 dark:border-gray-700 text-[10px] font-bold uppercase tracking-wider text-gray-600 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-gray-800 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
                >
                  <Copy size={12} /> {exporting ? 'Copying…' : 'Copy to Clipboard'}
                </button>
              </Section>

              <div className="px-3 py-3 border-t border-gray-100 dark:border-gray-800">
                <button
                  onClick={resetSettings}
                  className="w-full flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg border border-gray-200 dark:border-gray-700 text-[10px] font-bold uppercase tracking-wider text-gray-600 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-gray-800 transition-colors"
                >
                  <RefreshCw size={12} /> Reset Settings
                </button>
              </div>

              <div className="px-3 py-3 text-[10px] text-gray-500 dark:text-gray-400 leading-relaxed space-y-1.5">
                <p><strong className="text-gray-700 dark:text-gray-300">100% local:</strong> everything runs in your browser — nothing is uploaded.</p>
                <p><strong className="text-gray-700 dark:text-gray-300">Tip:</strong> bump <em>Spacing</em> up for stippling, or switch to <em>Character</em> style for ASCII-like halftone.</p>
                <p className="flex items-center gap-1"><Sparkles size={10} className="text-orange-500" /> Created with ❤️ by CSV Tree.</p>
              </div>
            </aside>
          </div>
        </div>
        <Footer />
      </main>
    </div>
  );
}
