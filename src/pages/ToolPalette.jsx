// Color palette extractor for microstock contributors.
//
// Pulls dominant colors out of any reference image using a small
// k-means quantiser running directly in the browser. Results can be
// exported as PNG, JSON or CSS variables — handy for keeping a
// portfolio on-brand.

import React, {
  useCallback, useEffect, useMemo, useRef, useState,
} from 'react';
import {
  Upload, Palette as PaletteIcon, Download,
  Sparkles, Sliders, Copy, Check, Trash2,
  Contrast, Eye, Pipette,
} from 'lucide-react';
import Topbar from '../components/Topbar';
import AdSlot from '../components/AdSlot';
import ToolNav from '../components/ToolNav';
import Footer from '../components/Footer';
import SiteMeta from '../components/SiteMeta';
import { getToolSeo } from '../data/toolSeo';
import { useToast } from '../contexts/ToastContext';
import { useToolGate } from '../hooks/useToolGate';
import ToolGateBanner, { CreditCostBadge } from '../components/ToolGateBanner';
import {
  PRESET_PALETTES,
  presetToPalette,
  tintsAndShades,
  contrastRatio,
  wcagResult,
  paletteToTailwind,
  paletteToHexList,
  paletteToSvg,
  paletteToAse,
  pickPixelColor,
  clientToImagePixel,
  loupeSourceRect,
} from '../utils/paletteUtils';

const MAX_FILE_BYTES = 25 * 1024 * 1024;
const SAMPLE_DIM = 220;
const KMEANS_ITERATIONS = 16;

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

// sRGB 0-255 → CIE Lab (D65). Palette distances are measured in Lab so
// "different" means different to the eye, not just in RGB numbers.
const SRGB_LIN = (() => {
  const t = new Float64Array(256);
  for (let i = 0; i < 256; i += 1) {
    const c = i / 255;
    t[i] = c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  }
  return t;
})();
function labF(t) { return t > 0.008856 ? Math.cbrt(t) : (7.787 * t) + (16 / 116); }
function rgbToLab(r, g, b) {
  const R = SRGB_LIN[r];
  const G = SRGB_LIN[g];
  const B = SRGB_LIN[b];
  const x = labF(((0.4124 * R) + (0.3576 * G) + (0.1805 * B)) / 0.95047);
  const y = labF((0.2126 * R) + (0.7152 * G) + (0.0722 * B));
  const z = labF(((0.0193 * R) + (0.1192 * G) + (0.9505 * B)) / 1.08883);
  return [(116 * y) - 16, 500 * (x - y), 200 * (y - z)];
}

// Deterministic k-means in Lab space.
// - Seeds: the most populated colour bins first, each at least a minimum
//   Lab distance from the ones already picked (no random noise pixels).
// - Empty clusters are re-seeded with the worst-fit pixel, so asking for K
//   colours returns K colours whenever the image has that many.
// - Near-identical results (ΔE < 6) are merged at the end.
// Output colour = mean of the member pixels in RGB, sorted by share.
function kmeans(pixels, K) {
  const n = pixels.length / 3;
  if (n === 0) return [];
  const lab = new Float64Array(n * 3);
  for (let i = 0; i < n; i += 1) {
    const L = rgbToLab(pixels[i * 3], pixels[(i * 3) + 1], pixels[(i * 3) + 2]);
    lab[i * 3] = L[0]; lab[(i * 3) + 1] = L[1]; lab[(i * 3) + 2] = L[2];
  }
  const d2 = (i, c, cen) => {
    const dl = lab[i * 3] - cen[c * 3];
    const da = lab[(i * 3) + 1] - cen[(c * 3) + 1];
    const db = lab[(i * 3) + 2] - cen[(c * 3) + 2];
    return (dl * dl) + (da * da) + (db * db);
  };

  // Seeds from a 5-bit-per-channel histogram.
  const bins = new Map();
  for (let i = 0; i < n; i += 1) {
    const key = ((pixels[i * 3] >> 3) << 10) | ((pixels[(i * 3) + 1] >> 3) << 5) | (pixels[(i * 3) + 2] >> 3);
    const e = bins.get(key);
    if (e) e.c += 1; else bins.set(key, { c: 1, i });
  }
  const ranked = [...bins.values()].sort((p, q) => q.c - p.c);
  const cen = new Float64Array(K * 3);
  let k = 0;
  for (const minDist of [20, 12, 6, 0]) {
    for (const bin of ranked) {
      if (k >= K) break;
      let ok = true;
      for (let c = 0; c < k; c += 1) if (d2(bin.i, c, cen) < minDist * minDist) { ok = false; break; }
      if (!ok) continue;
      cen[k * 3] = lab[bin.i * 3]; cen[(k * 3) + 1] = lab[(bin.i * 3) + 1]; cen[(k * 3) + 2] = lab[(bin.i * 3) + 2];
      k += 1;
    }
    if (k >= K) break;
  }
  const kk = k; // fewer when the image has fewer distinct colours

  const assign = new Uint16Array(n);
  const best = new Float64Array(n);
  for (let iter = 0; iter < KMEANS_ITERATIONS; iter += 1) {
    for (let i = 0; i < n; i += 1) {
      let bk = 0;
      let bd = Infinity;
      for (let c = 0; c < kk; c += 1) { const d = d2(i, c, cen); if (d < bd) { bd = d; bk = c; } }
      assign[i] = bk; best[i] = bd;
    }
    const sums = new Float64Array(kk * 3);
    const counts = new Uint32Array(kk);
    for (let i = 0; i < n; i += 1) {
      const c = assign[i];
      sums[c * 3] += lab[i * 3]; sums[(c * 3) + 1] += lab[(i * 3) + 1]; sums[(c * 3) + 2] += lab[(i * 3) + 2];
      counts[c] += 1;
    }
    let moved = 0;
    for (let c = 0; c < kk; c += 1) {
      if (counts[c] === 0) {
        // Re-seed an empty cluster with the pixel that fits worst.
        let wi = 0;
        for (let i = 1; i < n; i += 1) if (best[i] > best[wi]) wi = i;
        best[wi] = 0;
        cen[c * 3] = lab[wi * 3]; cen[(c * 3) + 1] = lab[(wi * 3) + 1]; cen[(c * 3) + 2] = lab[(wi * 3) + 2];
        moved += 1;
        continue;
      }
      const nl = sums[c * 3] / counts[c];
      const na = sums[(c * 3) + 1] / counts[c];
      const nb = sums[(c * 3) + 2] / counts[c];
      moved += Math.abs(nl - cen[c * 3]) + Math.abs(na - cen[(c * 3) + 1]) + Math.abs(nb - cen[(c * 3) + 2]);
      cen[c * 3] = nl; cen[(c * 3) + 1] = na; cen[(c * 3) + 2] = nb;
    }
    if (moved < 0.05) break;
  }

  // Final assignment → RGB means + share.
  const rgb = new Float64Array(kk * 3);
  const counts = new Uint32Array(kk);
  for (let i = 0; i < n; i += 1) {
    let bk = 0;
    let bd = Infinity;
    for (let c = 0; c < kk; c += 1) { const d = d2(i, c, cen); if (d < bd) { bd = d; bk = c; } }
    rgb[bk * 3] += pixels[i * 3]; rgb[(bk * 3) + 1] += pixels[(i * 3) + 1]; rgb[(bk * 3) + 2] += pixels[(i * 3) + 2];
    counts[bk] += 1;
  }
  let colors = [];
  for (let c = 0; c < kk; c += 1) {
    if (!counts[c]) continue;
    colors.push({
      r: Math.round(rgb[c * 3] / counts[c]),
      g: Math.round(rgb[(c * 3) + 1] / counts[c]),
      b: Math.round(rgb[(c * 3) + 2] / counts[c]),
      pop: counts[c] / n,
      lab: [cen[c * 3], cen[(c * 3) + 1], cen[(c * 3) + 2]],
    });
  }
  colors.sort((p, q) => q.pop - p.pop);
  // Merge near-duplicates into the bigger swatch.
  const merged = [];
  for (const c of colors) {
    const twin = merged.find((m) => Math.hypot(m.lab[0] - c.lab[0], m.lab[1] - c.lab[1], m.lab[2] - c.lab[2]) < 6);
    if (twin) twin.pop += c.pop; else merged.push(c);
  }
  colors = merged.map(({ lab: _lab, ...rest }) => rest);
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

// Loupe picking: draw the loaded image once onto an offscreen canvas at
// natural size and keep its ImageData, so hovering the (possibly
// downscaled) preview can read the exact pixel under the cursor —
// including for very small images, where the display pixel is many
// natural pixels wide. Returns false when the pixels can't be read.
function prepareLoupeCanvas(img, sourceRef, dataRef) {
  try {
    const canvas = document.createElement('canvas');
    canvas.width = img.naturalWidth;
    canvas.height = img.naturalHeight;
    const ctx = canvas.getContext('2d');
    if (!ctx) return false;
    ctx.drawImage(img, 0, 0);
    const data = ctx.getImageData(0, 0, canvas.width, canvas.height);
    sourceRef.current = canvas;
    dataRef.current = data;
    return true;
  } catch {
    sourceRef.current = null;
    dataRef.current = null;
    return false;
  }
}

// Paint the magnified neighbourhood around (px, py) into the loupe
// canvas (7x7 source pixels -> 84x84, nearest-neighbour) with a
// centre crosshair.
function drawLoupe(canvas, sourceCanvas, px, py) {
  if (!canvas || !sourceCanvas) return;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const { sx, sy, sw, sh } = loupeSourceRect(px, py, sourceCanvas.width, sourceCanvas.height);
  ctx.imageSmoothingEnabled = false;
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(sourceCanvas, sx, sy, sw, sh, 0, 0, canvas.width, canvas.height);
  ctx.strokeStyle = 'rgba(255,255,255,0.9)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(canvas.width / 2, 0);
  ctx.lineTo(canvas.width / 2, canvas.height);
  ctx.moveTo(0, canvas.height / 2);
  ctx.lineTo(canvas.width, canvas.height / 2);
  ctx.stroke();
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
    // Only label swatches wide enough to hold the hex text — a narrow
    // swatch's label would paint over its neighbours.
    if (w >= 110) {
      ctx.fillStyle = readableTextColor(c.r, c.g, c.b);
      ctx.font = 'bold 18px sans-serif';
      ctx.textBaseline = 'bottom';
      ctx.fillText(rgbToHex(c.r, c.g, c.b).toUpperCase(), x + 12, H - 12);
    }
    x += w;
  }
  return new Promise((resolve, reject) => {
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('PNG encoding failed.'))), 'image/png');
  });
}

export default function ToolPalette() {
  const toast = useToast();
  const gate = useToolGate('palette');
  const fileInputRef = useRef();
  const imgRef = useRef(null);
  const loupeCanvasRef = useRef(null);
  const loupeSourceRef = useRef(null);
  const loupeDataRef = useRef(null);
  // Monotonic id of the latest extraction; stale runs (a Replace or a
  // size change fired while another run is in flight) bail out instead
  // of overwriting newer results or clearing `busy` early.
  const runRef = useRef(0);

  const [imageUrl, setImageUrl] = useState(null);
  const [imageFile, setImageFile] = useState(null);
  const [colors, setColors] = useState([]);
  const [paletteSize, setPaletteSize] = useState(6);
  const [busy, setBusy] = useState(false);
  const [dragOver, setDragOver] = useState(false);
  const [copiedHex, setCopiedHex] = useState('');
  // 'extracted' | preset id | null — where the working palette came from.
  const [paletteSource, setPaletteSource] = useState(null);
  // Colors pinned by clicking the image through the loupe.
  const [pickedColors, setPickedColors] = useState([]);
  // { x, y (px inside the image wrapper), hex, px, py (natural px) }.
  const [loupe, setLoupe] = useState(null);
  // Index of the swatch whose tints/shades strip is open, or null.
  const [expandedTint, setExpandedTint] = useState(null);
  // Label of the last copy/export action, shown briefly on its button.
  const [copiedAction, setCopiedAction] = useState('');

  // Repaint the magnifier whenever the hovered pixel changes.
  useEffect(() => {
    if (!loupe) return;
    drawLoupe(loupeCanvasRef.current, loupeSourceRef.current, loupe.px, loupe.py);
  }, [loupe]);

  useEffect(() => () => {
    if (imageUrl) URL.revokeObjectURL(imageUrl);
  }, [imageUrl]);

  const extract = useCallback(async (file, K) => {
    // In-page pre-flight (same pattern as BG Remover): the route-level
    // ToolGateGuard blocks at mount, but the gate can flip mid-session
    // (sign-out, admin disables the tool) — never run without a check.
    const pre = gate.preflight();
    if (!pre.allowed) {
      if (pre.reason === 'sign-in-required') window.location.href = '/login';
      else toast.error("You can't run Color Palette right now. See the banner above for details.");
      return;
    }
    const runId = runRef.current + 1;
    runRef.current = runId;
    setBusy(true);
    const url = URL.createObjectURL(file);
    try {
      const img = await loadImageElement(url);
      const pixels = samplePixels(img);
      if (!pixels.length) {
        throw new Error('No pixels to sample from this image.');
      }
      // Loupe source (natural-size pixels) for hover/click picking.
      prepareLoupeCanvas(img, loupeSourceRef, loupeDataRef);
      // Defer to next tick so the spinner gets a chance to render before
      // the (synchronous) k-means takes over the main thread.
      await new Promise((r) => setTimeout(r, 16));
      if (runRef.current !== runId) {
        // A newer run started while we were loading — drop this one.
        URL.revokeObjectURL(url);
        return;
      }
      const palette = kmeans(pixels, K);
      setColors(palette);
      setPaletteSource('extracted');
      setPickedColors([]);
      setLoupe(null);
      setExpandedTint(null);
      // Replace any previous image url so we don't leak.
      setImageUrl((prev) => {
        if (prev) URL.revokeObjectURL(prev);
        return url;
      });
      setImageFile(file);
      // No-op while cost is 0; keeps charging correct if the admin ever
      // sets a cost for this tool.
      gate.charge().catch(() => {});
    } catch (err) {
      // The url was never adopted as imageUrl — revoke it here so a
      // failed load (corrupt file) does not leak an object URL.
      URL.revokeObjectURL(url);
      if (runRef.current === runId) {
        // Don't leave the previous file's image + palette on screen as
        // if they belonged to the file that just failed.
        setImageUrl((prev) => {
          if (prev) URL.revokeObjectURL(prev);
          return null;
        });
        setImageFile(null);
        setColors([]);
        setPaletteSource(null);
        setPickedColors([]);
        setLoupe(null);
        toast.error(err?.message || 'Could not analyse image.');
      }
    } finally {
      if (runRef.current === runId) setBusy(false);
    }
  }, [toast, gate]);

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
    setPaletteSource(null);
    setPickedColors([]);
    setLoupe(null);
    setExpandedTint(null);
    loupeSourceRef.current = null;
    loupeDataRef.current = null;
  }

  // Load a preset as the working palette. The extracted-image flow is
  // untouched: the image (if any) stays, and Re-extract restores the
  // k-means palette from it.
  function loadPreset(preset) {
    if (busy) return;
    setColors(presetToPalette(preset));
    setPaletteSource(preset.id);
    setExpandedTint(null);
  }

  async function copyText(text, label) {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedAction(label);
      setTimeout(() => setCopiedAction(''), 1200);
    } catch {
      toast.error('Could not copy to clipboard.');
    }
  }

  // Hover the image: show the loupe with the exact pixel under the
  // cursor. Click: pin that color and copy its hex.
  function onImageMove(e) {
    const img = imgRef.current;
    if (!img || !loupeDataRef.current) {
      setLoupe(null);
      return;
    }
    const rect = img.getBoundingClientRect();
    const pos = clientToImagePixel(e.clientX, e.clientY, rect, img.naturalWidth, img.naturalHeight);
    if (!pos) {
      setLoupe(null);
      return;
    }
    const hex = pickPixelColor(loupeDataRef.current, pos.x, pos.y);
    if (!hex) {
      setLoupe(null);
      return;
    }
    const wrapRect = e.currentTarget.getBoundingClientRect();
    setLoupe({
      x: e.clientX - wrapRect.left,
      y: e.clientY - wrapRect.top,
      hex,
      px: pos.x,
      py: pos.y,
    });
  }

  function onImageClick() {
    if (!loupe) return;
    setPickedColors((prev) => {
      if (prev.includes(loupe.hex)) return prev;
      return [loupe.hex, ...prev].slice(0, 12);
    });
    copy(loupe.hex);
  }

  function removePicked(hex) {
    setPickedColors((prev) => prev.filter((h) => h !== hex));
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

  function downloadSvg() {
    if (!colors.length) return;
    const blob = new Blob([paletteToSvg(colors)], { type: 'image/svg+xml' });
    downloadBlob(blob, `${baseName}-palette.svg`);
  }

  // GIMP / Inkscape / Krita palette (.gpl) — plain text, one colour per line.
  function downloadGpl() {
    if (!colors.length) return;
    const lines = colors.map((c) => `${String(c.r).padStart(3)} ${String(c.g).padStart(3)} ${String(c.b).padStart(3)}\t${rgbToHex(c.r, c.g, c.b)}`);
    const text = `GIMP Palette\nName: ${baseName}\nColumns: ${colors.length}\n#\n${lines.join('\n')}\n`;
    downloadBlob(new Blob([text], { type: 'text/plain' }), `${baseName}-palette.gpl`);
  }

  function downloadAse() {
    if (!colors.length) return;
    const bytes = paletteToAse(colors);
    const blob = new Blob([bytes], { type: 'application/octet-stream' });
    downloadBlob(blob, `${baseName}-palette.ase`);
  }

  return (
    <div className="min-h-screen flex flex-col bg-gray-50 dark:bg-[#0a1a0f] text-gray-900 dark:text-gray-100 transition-colors">
      <SiteMeta {...(getToolSeo('palette') || {})} />
      <ToolNav />
      <Topbar hideSidebarToggle withToolNav onToggleSidebar={() => {}} />

      <main className="flex-1 pt-[56px] lg:pl-[var(--toolnav-w,220px)]">
        <AdSlot slotId="tools-top" />
        <div className="max-w-[1100px] mx-auto px-3 md:px-5 py-6">
          <header className="flex items-start gap-4 mb-6">
            <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-violet-400 to-purple-600 text-white flex items-center justify-center shadow-lg shrink-0">
              <PaletteIcon size={22} />
            </div>
            <div className="flex-1 min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h1 className="text-2xl md:text-3xl font-bold">Color Palette</h1>
                <CreditCostBadge cost={gate.cost} />
              </div>
              <p className="text-xs text-gray-500 dark:text-gray-400 mt-1 max-w-2xl leading-relaxed">
                Drop an image and get its dominant color palette extracted by k-means in your browser — or start from a preset. Check WCAG contrast, explore tints and shades, pick any pixel with the loupe, and export as PNG, SVG, ASE, JSON, or CSS variables.
              </p>
            </div>
          </header>

          <ToolGateBanner gate={gate} toolLabel="Color Palette" onSignIn={() => { window.location.href = '/login'; }} />

          <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_280px] gap-4">
            <div className="bg-white dark:bg-gray-900 rounded-2xl border border-gray-200 dark:border-gray-700 p-5 sm:p-6">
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

                  <div className="relative mb-4">
                    <div
                      className="rounded-xl overflow-hidden bg-gray-100 dark:bg-gray-800"
                      onMouseMove={onImageMove}
                      onMouseLeave={() => setLoupe(null)}
                      onClick={onImageClick}
                    >
                      <img
                        ref={imgRef}
                        src={imageUrl}
                        alt={imageFile?.name || 'Reference'}
                        className="block w-full h-auto max-h-[360px] object-contain mx-auto cursor-crosshair"
                      />
                    </div>
                    {loupe && (
                      <div
                        className="absolute z-10 pointer-events-none -translate-x-1/2 -translate-y-[115%] rounded-lg border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-900 shadow-lg p-1.5"
                        style={{ left: loupe.x, top: loupe.y }}
                      >
                        <canvas
                          ref={loupeCanvasRef}
                          width={84}
                          height={84}
                          className="block rounded-md"
                          style={{ imageRendering: 'pixelated' }}
                        />
                        <p className="text-[11px] font-bold text-center mt-1">{loupe.hex}</p>
                      </div>
                    )}
                  </div>

                  <p className="flex items-center gap-1.5 text-[11px] text-gray-500 dark:text-gray-400 mb-3">
                    <Pipette size={11} /> Hover the image to inspect any pixel — click to pin its color below.
                  </p>

                  {pickedColors.length > 0 && (
                    <div className="mb-4">
                      <p className="text-xs font-bold uppercase tracking-wider text-gray-500 dark:text-gray-400 mb-2">Picked from image</p>
                      <div className="flex flex-wrap gap-1.5">
                        {pickedColors.map((hex) => (
                          <span key={hex} className="flex items-center rounded-lg border border-gray-200 dark:border-gray-700 overflow-hidden">
                            <button
                              onClick={() => copy(hex)}
                              className="flex items-center gap-1.5 pl-1.5 pr-1 py-1 hover:bg-gray-50 dark:hover:bg-gray-800"
                              title="Click to copy"
                            >
                              <span className="w-4 h-4 rounded border border-gray-200 dark:border-gray-700" style={{ backgroundColor: hex }} />
                              <span className="text-[11px] font-bold">{hex}</span>
                            </button>
                            <button
                              onClick={() => removePicked(hex)}
                              aria-label={`Remove ${hex}`}
                              className="px-1.5 py-1 text-gray-400 hover:text-red-600 dark:hover:text-red-400 text-xs leading-none"
                            >
                              ×
                            </button>
                          </span>
                        ))}
                      </div>
                    </div>
                  )}

                </div>
              )}

              {busy && (
                <p className="text-xs text-gray-500 dark:text-gray-400 text-center py-6">Extracting palette…</p>
              )}

              {!busy && colors.length > 0 && (
                <>
                  {paletteSource && paletteSource !== 'extracted' && (
                    <p className="text-[11px] text-gray-500 dark:text-gray-400 mb-3">
                      Preset: <strong className="text-gray-700 dark:text-gray-300">{PRESET_PALETTES.find((p) => p.id === paletteSource)?.name}</strong>
                      {' '}— Re-extract restores the palette from your image.
                    </p>
                  )}

                  <div className="flex w-full overflow-x-auto rounded-xl shadow-sm">
                    {colors.map((c, i) => {
                      const hex = rgbToHex(c.r, c.g, c.b).toUpperCase();
                      const text = readableTextColor(c.r, c.g, c.b);
                      const totalPop = colors.reduce((s, x) => s + x.pop, 0) || 1;
                      const widthPct = (c.pop / totalPop) * 100;
                      return (
                        <button
                          key={`${hex}-${i}`}
                          onClick={() => copy(hex)}
                          className="relative h-32 shrink-0 group flex flex-col justify-between p-2 sm:p-3 transition-transform hover:-translate-y-0.5"
                          style={{ backgroundColor: hex, color: text, flexBasis: `${widthPct}%`, minWidth: '64px' }}
                          title="Click to copy"
                        >
                          <span className="text-[10px] font-bold uppercase tracking-wider opacity-80">
                            {Math.round(c.pop * 100)}%
                          </span>
                          <span className="flex items-center gap-1 text-[11px] sm:text-[12px] font-bold whitespace-nowrap">
                            {hex}
                            {copiedHex === hex
                              ? <Check size={11} />
                              : <Copy size={10} className="opacity-0 group-hover:opacity-90 transition-opacity" />}
                          </span>
                        </button>
                      );
                    })}
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 mt-4">
                    {colors.map((c, i) => {
                      const hex = rgbToHex(c.r, c.g, c.b).toUpperCase();
                      const [h, s, l] = rgbToHsl(c.r, c.g, c.b);
                      const { tints, shades } = tintsAndShades(c.r, c.g, c.b);
                      return (
                        <div key={`${hex}-${i}-row`} className="rounded-lg border border-gray-100 dark:border-gray-700">
                          <div className="flex items-center gap-3 p-2">
                            <span className="w-8 h-8 rounded-md shrink-0 border border-gray-200 dark:border-gray-700" style={{ backgroundColor: hex }} />
                            <div className="flex-1 min-w-0">
                              <p className="text-[12px] font-bold">{hex}</p>
                              <p className="text-[10px] text-gray-500 dark:text-gray-400">
                                rgb({c.r}, {c.g}, {c.b}) · hsl({h}, {s}%, {l}%)
                              </p>
                            </div>
                            <button
                              onClick={() => setExpandedTint(expandedTint === i ? null : i)}
                              className="px-2 py-1 rounded-md text-[10px] font-bold uppercase tracking-wider text-gray-600 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-gray-800"
                            >
                              {expandedTint === i ? 'Hide tints' : 'Tints'}
                            </button>
                            <button
                              onClick={() => copy(hex)}
                              className="px-2 py-1 rounded-md text-[10px] font-bold uppercase tracking-wider text-gray-600 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-gray-800 flex items-center gap-1"
                            >
                              {copiedHex === hex ? <Check size={11} /> : <Copy size={11} />}
                              {copiedHex === hex ? 'Copied' : 'Copy'}
                            </button>
                          </div>
                          {expandedTint === i && (
                            <div className="px-2 pb-2">
                              <div className="flex gap-1">
                                {[...tints, hex, ...shades].map((step) => (
                                  <button
                                    key={step}
                                    onClick={() => copy(step)}
                                    title={`${step} — click to copy`}
                                    className="flex-1 h-7 rounded-md border border-black/10 dark:border-white/10 hover:scale-110 transition-transform"
                                    style={{ backgroundColor: step }}
                                  />
                                ))}
                              </div>
                              <p className="text-[10px] text-gray-500 dark:text-gray-400 mt-1">Tints → base → shades · click a step to copy</p>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>

                  <div className="mt-6">
                    <div className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-gray-500 dark:text-gray-400 mb-2">
                      <Contrast size={11} /> Contrast · WCAG
                    </div>
                    <div className="overflow-x-auto rounded-xl border border-gray-100 dark:border-gray-700">
                      <table className="w-full text-left text-xs">
                        <thead>
                          <tr className="border-b border-gray-100 dark:border-gray-700 text-[10px] text-gray-500 dark:text-gray-400 uppercase tracking-wider">
                            <th className="py-2 px-3">Swatch</th>
                            <th className="py-2 px-3">Hex</th>
                            <th className="py-2 px-3">On black</th>
                            <th className="py-2 px-3">On white</th>
                            <th className="py-2 px-3">Best text</th>
                          </tr>
                        </thead>
                        <tbody>
                          {colors.map((c, i) => {
                            const hex = rgbToHex(c.r, c.g, c.b).toUpperCase();
                            const onBlack = contrastRatio(c, { r: 0, g: 0, b: 0 });
                            const onWhite = contrastRatio(c, { r: 255, g: 255, b: 255 });
                            const blackMarks = wcagResult(onBlack);
                            const whiteMarks = wcagResult(onWhite);
                            const bestText = onBlack >= onWhite ? 'Black' : 'White';
                            return (
                              <tr key={`${hex}-${i}-wcag`} className="border-b border-gray-50 dark:border-gray-800 last:border-0">
                                <td className="py-2 px-3">
                                  <span className="block w-6 h-6 rounded-md border border-gray-200 dark:border-gray-700" style={{ backgroundColor: hex }} />
                                </td>
                                <td className="py-2 px-3 font-bold">{hex}</td>
                                <td className="py-2 px-3">
                                  {onBlack.toFixed(2)}:1{' '}
                                  <span className={blackMarks.aaa ? 'text-emerald-600 dark:text-emerald-400 font-bold' : blackMarks.aa ? 'text-emerald-600 dark:text-emerald-400 font-bold' : 'text-amber-600 dark:text-amber-400'}>
                                    {blackMarks.aaa ? 'AAA' : blackMarks.aa ? 'AA' : 'Fail'}
                                  </span>
                                </td>
                                <td className="py-2 px-3">
                                  {onWhite.toFixed(2)}:1{' '}
                                  <span className={whiteMarks.aaa ? 'text-emerald-600 dark:text-emerald-400 font-bold' : whiteMarks.aa ? 'text-emerald-600 dark:text-emerald-400 font-bold' : 'text-amber-600 dark:text-amber-400'}>
                                    {whiteMarks.aaa ? 'AAA' : whiteMarks.aa ? 'AA' : 'Fail'}
                                  </span>
                                </td>
                                <td className="py-2 px-3">{bestText} text</td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                    <p className="text-[10px] text-gray-500 dark:text-gray-400 mt-1.5 leading-relaxed">
                      Ratios use the WCAG relative-luminance formula. AA needs 4.5:1, AAA needs 7:1.
                    </p>
                  </div>

                  <div className="mt-6">
                    <div className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-gray-500 dark:text-gray-400 mb-2">
                      <Eye size={11} /> Preview
                    </div>
                    <div
                      className="h-3 rounded-full overflow-hidden mb-3"
                      style={{ background: `linear-gradient(90deg, ${colors.map((c) => rgbToHex(c.r, c.g, c.b)).join(', ')})` }}
                    />
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div className="rounded-xl bg-gray-900 text-white p-4">
                        <span
                          className="inline-block px-2 py-0.5 rounded-md text-[10px] font-bold"
                          style={{
                            backgroundColor: rgbToHex((colors[1] || colors[0]).r, (colors[1] || colors[0]).g, (colors[1] || colors[0]).b),
                            color: readableTextColor((colors[1] || colors[0]).r, (colors[1] || colors[0]).g, (colors[1] || colors[0]).b),
                          }}
                        >
                          New drop
                        </span>
                        <p className="text-sm font-bold mt-2">Stock cover title</p>
                        <p className="text-[11px] text-gray-300 mt-1 leading-relaxed">Headline and body copy on a dark card, with the palette accent on the badge and button.</p>
                        <button
                          type="button"
                          onClick={() => copy(rgbToHex((colors[1] || colors[0]).r, (colors[1] || colors[0]).g, (colors[1] || colors[0]).b).toUpperCase())}
                          className="mt-3 px-3 py-1.5 rounded-lg text-[11px] font-bold"
                          style={{
                            backgroundColor: rgbToHex((colors[1] || colors[0]).r, (colors[1] || colors[0]).g, (colors[1] || colors[0]).b),
                            color: readableTextColor((colors[1] || colors[0]).r, (colors[1] || colors[0]).g, (colors[1] || colors[0]).b),
                          }}
                        >
                          Download
                        </button>
                      </div>
                      <div className="rounded-xl bg-white border border-gray-200 p-4">
                        <p
                          className="text-sm font-bold"
                          style={{
                            color: (() => {
                              let best = { hex: rgbToHex(colors[0].r, colors[0].g, colors[0].b), ratio: 0 };
                              for (const c of colors) {
                                const ratio = contrastRatio(c, { r: 255, g: 255, b: 255 });
                                if (ratio > best.ratio) best = { hex: rgbToHex(c.r, c.g, c.b), ratio };
                              }
                              return best.hex;
                            })(),
                          }}
                        >
                          Editorial heading
                        </p>
                        <p className="text-[11px] text-gray-500 mt-1 leading-relaxed">Body copy on a light card, with the heading in the palette color that reads best on white.</p>
                        <div
                          className="h-2 rounded-full mt-3"
                          style={{ background: `linear-gradient(90deg, ${colors.map((c) => rgbToHex(c.r, c.g, c.b)).join(', ')})` }}
                        />
                      </div>
                    </div>
                  </div>
                </>
              )}
            </div>

            <aside className="bg-white dark:bg-gray-900 rounded-2xl border border-gray-200 dark:border-gray-700 p-5 sm:p-6 h-fit lg:sticky lg:top-[72px]">
              <div className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-gray-500 dark:text-gray-400 mb-3">
                <Sliders size={11} /> Settings
              </div>

              <p className="text-xs font-bold uppercase tracking-wider text-gray-500 dark:text-gray-400 mb-2">Preset palettes</p>
              <div className="space-y-1.5 mb-4">
                {PRESET_PALETTES.map((preset) => (
                  <button
                    key={preset.id}
                    onClick={() => loadPreset(preset)}
                    disabled={busy}
                    className={`w-full text-left rounded-xl border p-2 transition-all disabled:opacity-40 disabled:cursor-not-allowed ${
                      paletteSource === preset.id
                        ? 'border-violet-500 ring-1 ring-violet-500'
                        : 'border-gray-100 dark:border-gray-800 hover:border-violet-400'
                    }`}
                  >
                    <span className="flex h-7 rounded-lg overflow-hidden mb-1.5">
                      {preset.colors.map((hex) => (
                        <span key={hex} className="flex-1" style={{ backgroundColor: hex }} />
                      ))}
                    </span>
                    <span className="text-[11px] font-bold text-gray-700 dark:text-gray-200">{preset.name}</span>
                  </button>
                ))}
              </div>
              <p className="text-[10px] text-gray-500 dark:text-gray-400 leading-relaxed -mt-2 mb-4">
                A preset replaces the working palette. Re-extract restores the palette from your image.
              </p>

              <p className="text-xs font-bold uppercase tracking-wider text-gray-500 dark:text-gray-400 mb-2">Palette Size</p>
              <div className="grid grid-cols-4 gap-1.5 mb-4">
                {[3, 5, 6, 8].map((K) => (
                  <button
                    key={K}
                    onClick={() => onSizeChange(K)}
                    disabled={busy}
                    className={`px-2 py-2 rounded-lg text-xs font-bold transition-all border disabled:opacity-40 disabled:cursor-not-allowed ${
                      paletteSize === K
                        ? 'bg-violet-500 border-violet-500 text-white'
                        : 'bg-gray-50 dark:bg-gray-800/60 border-gray-100 dark:border-gray-800 text-gray-700 dark:text-gray-300 hover:border-violet-400'
                    }`}
                  >
                    {K}
                  </button>
                ))}
              </div>

              <button
                onClick={() => imageFile && extract(imageFile, paletteSize)}
                disabled={!imageFile || busy}
                className="w-full px-4 py-2.5 rounded-xl text-sm font-semibold bg-gray-900 text-white dark:bg-white dark:text-gray-900 hover:opacity-90 disabled:opacity-40 disabled:cursor-not-allowed transition-opacity flex items-center justify-center gap-2"
              >
                <Sparkles size={14} /> {busy ? 'Working…' : 'Re-extract'}
              </button>

              {colors.length > 0 && (
                <div className="mt-4 pt-4 border-t border-gray-100 dark:border-gray-700">
                  <p className="text-xs font-bold uppercase tracking-wider text-gray-500 dark:text-gray-400 mb-2">Export</p>
                  <div className="space-y-1.5">
                    <button onClick={downloadPng} className="w-full px-3 py-2 rounded-xl border border-gray-200 dark:border-gray-700 text-gray-700 dark:text-gray-200 text-[11px] font-bold uppercase tracking-wider hover:bg-gray-50 dark:hover:bg-gray-800 transition-colors flex items-center justify-center gap-2">
                      <Download size={12} /> PNG strip
                    </button>
                    <button onClick={downloadSvg} className="w-full px-3 py-2 rounded-xl border border-gray-200 dark:border-gray-700 text-gray-700 dark:text-gray-200 text-[11px] font-bold uppercase tracking-wider hover:bg-gray-50 dark:hover:bg-gray-800 transition-colors flex items-center justify-center gap-2">
                      <Download size={12} /> SVG chips
                    </button>
                    <button onClick={downloadAse} className="w-full px-3 py-2 rounded-xl border border-gray-200 dark:border-gray-700 text-gray-700 dark:text-gray-200 text-[11px] font-bold uppercase tracking-wider hover:bg-gray-50 dark:hover:bg-gray-800 transition-colors flex items-center justify-center gap-2">
                      <Download size={12} /> ASE swatches
                    </button>
                    <button onClick={downloadGpl} className="w-full px-3 py-2 rounded-xl border border-gray-200 dark:border-gray-700 text-gray-700 dark:text-gray-200 text-[11px] font-bold uppercase tracking-wider hover:bg-gray-50 dark:hover:bg-gray-800 transition-colors flex items-center justify-center gap-2">
                      <Download size={12} /> GPL (GIMP / Inkscape / Krita)
                    </button>
                    <button onClick={downloadJson} className="w-full px-3 py-2 rounded-xl border border-gray-200 dark:border-gray-700 text-gray-700 dark:text-gray-200 text-[11px] font-bold uppercase tracking-wider hover:bg-gray-50 dark:hover:bg-gray-800 transition-colors flex items-center justify-center gap-2">
                      <Download size={12} /> JSON
                    </button>
                    <button onClick={downloadCss} className="w-full px-3 py-2 rounded-xl border border-gray-200 dark:border-gray-700 text-gray-700 dark:text-gray-200 text-[11px] font-bold uppercase tracking-wider hover:bg-gray-50 dark:hover:bg-gray-800 transition-colors flex items-center justify-center gap-2">
                      <Download size={12} /> CSS variables
                    </button>
                  </div>
                  <p className="text-xs font-bold uppercase tracking-wider text-gray-500 dark:text-gray-400 mt-4 mb-2">Copy</p>
                  <div className="space-y-1.5">
                    <button onClick={() => copyText(paletteToTailwind(colors), 'Tailwind')} className="w-full px-3 py-2 rounded-xl border border-gray-200 dark:border-gray-700 text-gray-700 dark:text-gray-200 text-[11px] font-bold uppercase tracking-wider hover:bg-gray-50 dark:hover:bg-gray-800 transition-colors flex items-center justify-center gap-2">
                      {copiedAction === 'Tailwind' ? <Check size={12} /> : <Copy size={12} />} {copiedAction === 'Tailwind' ? 'Copied' : 'Tailwind config'}
                    </button>
                    <button onClick={() => copyText(paletteToCss(colors), 'CSS')} className="w-full px-3 py-2 rounded-xl border border-gray-200 dark:border-gray-700 text-gray-700 dark:text-gray-200 text-[11px] font-bold uppercase tracking-wider hover:bg-gray-50 dark:hover:bg-gray-800 transition-colors flex items-center justify-center gap-2">
                      {copiedAction === 'CSS' ? <Check size={12} /> : <Copy size={12} />} {copiedAction === 'CSS' ? 'Copied' : 'CSS variables'}
                    </button>
                    <button onClick={() => copyText(paletteToJson(colors), 'JSON')} className="w-full px-3 py-2 rounded-xl border border-gray-200 dark:border-gray-700 text-gray-700 dark:text-gray-200 text-[11px] font-bold uppercase tracking-wider hover:bg-gray-50 dark:hover:bg-gray-800 transition-colors flex items-center justify-center gap-2">
                      {copiedAction === 'JSON' ? <Check size={12} /> : <Copy size={12} />} {copiedAction === 'JSON' ? 'Copied' : 'JSON palette'}
                    </button>
                    <button onClick={() => copyText(paletteToHexList(colors), 'HEX')} className="w-full px-3 py-2 rounded-xl border border-gray-200 dark:border-gray-700 text-gray-700 dark:text-gray-200 text-[11px] font-bold uppercase tracking-wider hover:bg-gray-50 dark:hover:bg-gray-800 transition-colors flex items-center justify-center gap-2">
                      {copiedAction === 'HEX' ? <Check size={12} /> : <Copy size={12} />} {copiedAction === 'HEX' ? 'Copied' : 'HEX list'}
                    </button>
                  </div>
                </div>
              )}

              <div className="mt-4 pt-4 border-t border-gray-100 dark:border-gray-700 space-y-2 text-[10px] text-gray-500 dark:text-gray-400 leading-relaxed">
                <p>
                  <strong className="text-gray-700 dark:text-gray-300">100% local:</strong>{' '}
                  Your image is never uploaded. K-means quantises the pixels in your browser tab.
                </p>
                <p>
                  <strong className="text-gray-700 dark:text-gray-300">Tip:</strong>{' '}
                  Click any swatch to copy its hex. Hover the image to loupe-pick a pixel, click it to pin the color. Use the JSON export to keep a record alongside your stock collections.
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
