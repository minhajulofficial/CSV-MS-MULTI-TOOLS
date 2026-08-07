/* eslint-disable */

import React, { useRef, useState, useEffect, useCallback } from 'react';
import { StickyNote as StickyNoteIcon, Download, Play, Square, Palette, Ruler, Image as ImageIcon, Timer } from 'lucide-react';
import ToolPanel from './ToolPanel';
import { downloadCanvas, randInt, pick } from './utils';

const NOTE_PALETTE = [
  "#FFE066", "#FFD23F", "#FFC93C", "#F9F871",
  "#FF8FA3", "#FF6B8B", "#FFB3C6", "#F72585",
  "#8ECFFF", "#5FB4FF", "#A0E7E5", "#7BDFF2",
  "#B9FBC0", "#8CFFA1", "#B5EAD7", "#6FCF97",
  "#D8B4FE", "#C77DFF", "#E4C1F9", "#B39DDB",
  "#FFD6A5", "#FFB870", "#FFA45B",
  "#FDFFB6", "#FCE38A"
];

const TAPE_PALETTE = [
  "#E8DCC8cc", "#F6C90Ecc", "#8ECFFFcc", "#FFB3C6cc",
  "#B9FBC0cc", "#D8B4FEcc", "#F0F0F0cc", "#FFA45Bcc"
];

const PIN_PALETTE = ["#E63946", "#2A9D8F", "#264653", "#F4A261", "#457B9D", "#C1121F"];

const BG_PALETTE = [
  "#2B2D42", "#1D3557", "#F1FAEE", "#FFFFFF", "#EDEDED",
  "#3A3D5C", "#22223B", "#F8EDEB", "#FFF3B0", "#D8E2DC",
  "#4A4E69", "#161A30", "#FAF3DD"
];

const inputCls = 'w-full rounded-lg bg-gray-50 dark:bg-gray-800/60 border border-gray-200 dark:border-gray-700 px-2 py-1.5 text-xs text-gray-800 dark:text-gray-200 focus:outline-none focus:border-violet-400 disabled:opacity-40 disabled:cursor-not-allowed';

function Section({ icon: Icon, title, children }) {
  return (
    <div className="pb-4 border-b border-gray-100 dark:border-gray-800 last:border-0 last:pb-0">
      <div className="flex items-center gap-1.5 text-[10px] font-bold text-green-500 uppercase tracking-[0.15em] mb-3">
        {Icon && <Icon size={11} />}
        <span>{title}</span>
      </div>
      <div className="space-y-2.5">{children}</div>
    </div>
  );
}

function Toggle({ checked, onChange, label }) {
  return (
    <button type="button" onClick={() => onChange(!checked)} className="w-full flex items-center justify-between gap-2 py-0.5 text-left">
      <span className="text-[11px] text-gray-600 dark:text-gray-300">{label}</span>
      <span className={`relative inline-flex h-5 w-9 items-center rounded-full transition-colors ${checked ? 'bg-green-500' : 'bg-gray-300 dark:bg-gray-700'}`}>
        <span className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${checked ? 'translate-x-4' : 'translate-x-0.5'}`} />
      </span>
    </button>
  );
}

function ColorField({ label, value, onChange, disabled }) {
  return (
    <label className="flex items-center justify-between gap-2">
      <span className="text-[11px] text-gray-600 dark:text-gray-300">{label}</span>
      <input type="color" value={value} onChange={(e) => onChange(e.target.value)} disabled={disabled} className="h-7 w-10 cursor-pointer rounded border border-gray-200 dark:border-gray-700 bg-transparent p-0.5 disabled:opacity-40" />
    </label>
  );
}

function NumberField({ label, value, onChange, min, max, disabled }) {
  return (
    <label className="flex items-center justify-between gap-2">
      <span className="text-[11px] text-gray-600 dark:text-gray-300">{label}</span>
      <input type="number" min={min} max={max} value={value} onChange={(e) => onChange(e.target.value)} disabled={disabled} className={`${inputCls} w-24`} />
    </label>
  );
}

function randRange(min, max) {
  return Math.random() * (max - min) + min;
}

function pickDistinct(arr, count) {
  const pool = arr.slice();
  const out = [];
  for (let i = 0; i < count && pool.length; i++) {
    const idx = randInt(0, pool.length - 1);
    out.push(pool[idx]);
    pool.splice(idx, 1);
    if (pool.length === 0) pool.push(...arr);
  }
  return out;
}

function generateDesignSpec(options = {}) {
  const width = options.width || randInt(600, 1600);
  const height = options.height || randInt(600, 1600);

  const usePalette = (options.customColors && options.customColors.length >= 2)
    ? options.customColors
    : NOTE_PALETTE;

  const transparentBg = options.transparentBg === true
    ? true
    : (options.transparentBg === false ? false : Math.random() < 0.35);

  const bgColor = transparentBg ? null : pick(BG_PALETTE);

  const noteCount = randInt(2, 6);
  const noteColors = pickDistinct(usePalette, noteCount);

  const margin = Math.min(width, height) * 0.08;
  const notes = [];

  for (let i = 0; i < noteCount; i++) {
    const size = randRange(Math.min(width, height) * 0.22, Math.min(width, height) * 0.42);
    const w = size * randRange(0.85, 1.15);
    const h = size * randRange(0.85, 1.15);

    const x = randRange(margin, Math.max(margin, width - w - margin));
    const y = randRange(margin, Math.max(margin, height - h - margin));
    const rotation = randRange(-16, 16);

    const styleRoll = Math.random();
    const style = {
      folded: styleRoll < 0.4,
      ruled: styleRoll >= 0.4 && styleRoll < 0.65,
      ripped: styleRoll >= 0.65 && styleRoll < 0.8,
      rounded: styleRoll >= 0.8
    };

    const hasTape = Math.random() < 0.45;
    const hasPin = !hasTape && Math.random() < 0.5;
    const hasHandwriting = Math.random() < 0.55;
    const hasShadow = Math.random() < 0.85;

    notes.push({
      x, y, w, h, rotation,
      color: noteColors[i % noteColors.length],
      style,
      shadow: hasShadow,
      handwriting: hasHandwriting ? randInt(2, 5) : 0,
      tape: hasTape ? {
        color: pick(TAPE_PALETTE),
        w: w * randRange(0.28, 0.4),
        h: h * randRange(0.12, 0.16),
        angle: randRange(-35, 35),
        offsetX: randRange(-0.15, 0.15) * w,
        offsetY: -h * 0.5 * randRange(0.7, 0.95)
      } : null,
      pin: hasPin ? {
        color: pick(PIN_PALETTE),
        r: Math.min(w, h) * 0.045,
        offsetX: randRange(-0.3, 0.3) * w,
        offsetY: -h * 0.5 * randRange(0.85, 0.98)
      } : null
    });
  }

  return {
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 9)}`,
    width, height,
    background: transparentBg ? { type: "transparent" } : { type: "solid", color: bgColor },
    notes
  };
}

function specSignature(spec) {
  const bg = spec.background.type === "transparent" ? "T" : spec.background.color;
  const notesSig = spec.notes.map(n =>
    `${n.color}|${Math.round(n.x)}|${Math.round(n.y)}|${Math.round(n.w)}|${Math.round(n.h)}|${Math.round(n.rotation)}|${JSON.stringify(n.style)}|${n.tape ? "T" : n.pin ? "P" : "-"}`
  ).join(";");
  return `${spec.width}x${spec.height}|${bg}|${notesSig}`;
}

function drawRoundedRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function shadeColor(hex, amt) {
  const c = hex.replace("#", "");
  const num = parseInt(c.length === 8 ? c.slice(0, 6) : c, 16);
  let r = (num >> 16) + amt;
  let g = ((num >> 8) & 0x00ff) + amt;
  let b = (num & 0x0000ff) + amt;
  r = Math.max(0, Math.min(255, r));
  g = Math.max(0, Math.min(255, g));
  b = Math.max(0, Math.min(255, b));
  return `rgb(${r},${g},${b})`;
}

function drawNoteOnCanvas(ctx, note) {
  ctx.save();
  const cx = note.x + note.w / 2;
  const cy = note.y + note.h / 2;
  ctx.translate(cx, cy);
  ctx.rotate((note.rotation * Math.PI) / 180);
  ctx.translate(-note.w / 2, -note.h / 2);

  if (note.shadow) {
    ctx.shadowColor = "rgba(0,0,0,0.35)";
    ctx.shadowBlur = note.w * 0.06;
    ctx.shadowOffsetX = note.w * 0.02;
    ctx.shadowOffsetY = note.h * 0.03;
  }

  const radius = note.style.rounded ? note.w * 0.09 : note.w * 0.015;

  ctx.fillStyle = note.color;
  if (note.style.ripped) {
    const teeth = randInt(6, 10);
    ctx.beginPath();
    ctx.moveTo(0, note.h * 0.08);
    for (let i = 0; i <= teeth; i++) {
      const tx = (note.w / teeth) * i;
      const ty = note.h * 0.08 + (i % 2 === 0 ? -1 : 1) * note.h * 0.02;
      ctx.lineTo(tx, ty);
    }
    ctx.lineTo(note.w, note.h);
    ctx.lineTo(0, note.h);
    ctx.closePath();
    ctx.fill();
  } else {
    drawRoundedRect(ctx, 0, 0, note.w, note.h, radius);
    ctx.fill();
  }
  ctx.shadowColor = "transparent";

  if (note.style.folded) {
    const fold = note.w * 0.22;
    ctx.beginPath();
    ctx.moveTo(note.w - fold, note.h);
    ctx.lineTo(note.w, note.h - fold);
    ctx.lineTo(note.w, note.h);
    ctx.closePath();
    ctx.fillStyle = shadeColor(note.color, -40);
    ctx.fill();
  }

  if (note.style.ruled) {
    ctx.strokeStyle = "rgba(0,0,0,0.12)";
    ctx.lineWidth = Math.max(1, note.h * 0.006);
    const lines = randInt(5, 8);
    for (let i = 1; i <= lines; i++) {
      const ly = (note.h / (lines + 1)) * i;
      ctx.beginPath();
      ctx.moveTo(note.w * 0.08, ly);
      ctx.lineTo(note.w * 0.92, ly);
      ctx.stroke();
    }
  }

  if (note.handwriting > 0) {
    ctx.strokeStyle = "rgba(40,40,40,0.45)";
    ctx.lineWidth = Math.max(1.2, note.h * 0.012);
    ctx.lineCap = "round";
    for (let i = 0; i < note.handwriting; i++) {
      const ly = note.h * (0.28 + i * 0.16);
      const lw = note.w * randRange(0.4, 0.75);
      const lx = note.w * 0.12;
      ctx.beginPath();
      ctx.moveTo(lx, ly);
      ctx.lineTo(lx + lw, ly);
      ctx.stroke();
    }
  }

  ctx.restore();

  if (note.tape) {
    ctx.save();
    ctx.translate(cx + note.tape.offsetX, cy + note.tape.offsetY);
    ctx.rotate((note.tape.angle * Math.PI) / 180);
    ctx.fillStyle = note.tape.color;
    ctx.fillRect(-note.tape.w / 2, -note.tape.h / 2, note.tape.w, note.tape.h);
    ctx.restore();
  }

  if (note.pin) {
    ctx.save();
    ctx.translate(cx + note.pin.offsetX, cy + note.pin.offsetY);
    ctx.beginPath();
    ctx.arc(0, 0, note.pin.r, 0, Math.PI * 2);
    ctx.fillStyle = note.pin.color;
    ctx.shadowColor = "rgba(0,0,0,0.4)";
    ctx.shadowBlur = note.pin.r * 0.8;
    ctx.fill();
    ctx.shadowColor = "transparent";
    ctx.beginPath();
    ctx.arc(-note.pin.r * 0.3, -note.pin.r * 0.3, note.pin.r * 0.3, 0, Math.PI * 2);
    ctx.fillStyle = "rgba(255,255,255,0.6)";
    ctx.fill();
    ctx.restore();
  }
}

function addNoise(ctx, width, height, strength = 10) {
  const imgData = ctx.getImageData(0, 0, width, height);
  const d = imgData.data;
  for (let i = 0; i < d.length; i += 4) {
    if (d[i + 3] === 0) continue;
    const n = (Math.random() - 0.5) * strength;
    d[i] = Math.min(255, Math.max(0, d[i] + n));
    d[i + 1] = Math.min(255, Math.max(0, d[i + 1] + n));
    d[i + 2] = Math.min(255, Math.max(0, d[i + 2] + n));
  }
  ctx.putImageData(imgData, 0, 0);
}

function renderSpecToCanvas(spec, scale = 1) {
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(spec.width * scale);
  canvas.height = Math.round(spec.height * scale);
  const ctx = canvas.getContext("2d");
  ctx.scale(scale, scale);

  if (spec.background.type === "solid") {
    ctx.fillStyle = spec.background.color;
    ctx.fillRect(0, 0, spec.width, spec.height);
  } else {
    ctx.clearRect(0, 0, spec.width, spec.height);
  }

  for (const note of spec.notes) {
    drawNoteOnCanvas(ctx, note);
  }

  return canvas;
}

export default function StickyNote() {
  const canvasRef = useRef(null);
  const latestRef = useRef(() => {});
  const historyRef = useRef(new Set());
  const lastSpecRef = useRef(null);
  const lastFormatRef = useRef('png');

  const [randomSize, setRandomSize] = useState(true);
  const [width, setWidth] = useState(1000);
  const [height, setHeight] = useState(1000);
  const [format, setFormat] = useState('random');
  const [bgMode, setBgMode] = useState('random');
  const [customBg, setCustomBg] = useState('#ffffff');
  const [customPalette, setCustomPalette] = useState(false);
  const [swatch1, setSwatch1] = useState('#FFE066');
  const [swatch2, setSwatch2] = useState('#FF8FA3');
  const [swatch3, setSwatch3] = useState('#8ECFFF');
  const [swatch4, setSwatch4] = useState('#B9FBC0');
  const [swatch5, setSwatch5] = useState('#D8B4FE');
  const [highRes, setHighRes] = useState(true);
  const [auto, setAuto] = useState(false);
  const [autoInterval, setAutoInterval] = useState(3);
  const [status, setStatus] = useState('');

  const resolveFormat = useCallback(() => {
    if (format !== 'random') return format;
    const opts = ['png', 'jpg', 'svg'];
    return opts[Math.floor(Math.random() * opts.length)];
  }, [format]);

  const generate = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const fmt = resolveFormat();
    lastFormatRef.current = fmt;

    const useRandomSize = randomSize;
    const specW = useRandomSize ? null : (parseInt(width, 10) || 1000);
    const specH = useRandomSize ? null : (parseInt(height, 10) || 1000);

    let transparentBg;
    let forceColor = null;

    if (fmt === 'png') {
      transparentBg = true;
    } else if (bgMode === 'transparent') {
      if (fmt === 'svg') {
        transparentBg = true;
      } else {
        transparentBg = false;
        forceColor = '#ffffff';
      }
    } else if (bgMode === 'custom') {
      transparentBg = false;
      forceColor = customBg;
    } else {
      transparentBg = false;
    }

    const customColors = customPalette ? [swatch1, swatch2, swatch3, swatch4, swatch5] : null;

    const options = {
      width: specW,
      height: specH,
      transparentBg,
      forceColor,
      customColors
    };

    let spec;
    let sig;
    let tries = 0;
    do {
      spec = generateDesignSpec(options);
      sig = specSignature(spec);
      tries++;
    } while (historyRef.current.has(sig) && tries < 8);

    if (forceColor) {
      spec.background = { type: 'solid', color: forceColor };
    }

    historyRef.current.add(sig);
    if (historyRef.current.size > 500) historyRef.current.clear();

    const scale = highRes ? (fmt === 'png' ? 3 : 3.2) : 1.4;
    const rendered = renderSpecToCanvas(spec, scale);

    canvas.width = rendered.width;
    canvas.height = rendered.height;
    const ctx = canvas.getContext('2d');
    ctx.drawImage(rendered, 0, 0);

    if (highRes) {
      addNoise(ctx, canvas.width, canvas.height, fmt === 'png' ? 22 : 30);
    }

    lastSpecRef.current = spec;
    setStatus(`${spec.width}×${spec.height}px · ${fmt.toUpperCase()} · ${spec.notes.length} notes`);
  }, [resolveFormat, randomSize, width, height, bgMode, customBg, customPalette, swatch1, swatch2, swatch3, swatch4, swatch5, highRes]);

  latestRef.current = generate;

  useEffect(() => {
    latestRef.current();
  }, []);

  useEffect(() => {
    if (!auto) return;
    const id = setInterval(() => latestRef.current(), Math.max(1, parseInt(autoInterval, 10) || 3) * 1000);
    return () => clearInterval(id);
  }, [auto, autoInterval]);

  function download() {
    const canvas = canvasRef.current;
    if (!canvas || !lastSpecRef.current) return;
    const fmt = lastFormatRef.current || 'png';
    const ext = fmt === 'jpg' ? 'jpg' : fmt;
    const fname = `sticky-note-${Date.now()}.${ext}`;
    downloadCanvas(canvas, fname, fmt);
  }

  return (
    <ToolPanel
      icon={StickyNoteIcon}
      title="Sticky Note Generator"
      subtitle="Collage of rotated notes with folds, tape, pins & handwriting"
      accent="from-yellow-400 to-amber-500"
    >
      <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_340px] gap-5">
        <div className="min-w-0">
          <div className="rounded-2xl overflow-hidden border border-gray-200 dark:border-gray-800 bg-gray-50 dark:bg-gray-800/40 mb-3">
            <canvas ref={canvasRef} style={{ width: '100%', height: 'auto', borderRadius: '0.75rem' }} className="block bg-white dark:bg-gray-900" />
          </div>
          <div className="flex flex-wrap items-center gap-2 mb-3">
            <button onClick={() => generate()} className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl text-xs font-bold uppercase tracking-wider bg-gradient-to-r from-green-400 to-emerald-600 text-white shadow-md hover:opacity-90 transition-opacity">
              <StickyNoteIcon size={14} /> Generate
            </button>
            <button onClick={() => setAuto(a => !a)} className={`inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl text-xs font-bold uppercase tracking-wider border transition-colors ${auto ? 'border-red-300 dark:border-red-800 text-red-500 bg-red-50 dark:bg-red-900/10' : 'border-gray-200 dark:border-gray-700 text-gray-700 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-gray-800'}`}>
              {auto ? <Square size={13} /> : <Play size={13} />} Auto
            </button>
            <button onClick={download} className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl text-xs font-bold uppercase tracking-wider bg-gradient-to-r from-violet-500 to-purple-500 text-white shadow-md hover:opacity-90 transition-opacity">
              <Download size={14} /> Download
            </button>
          </div>
          {status && <p className="text-[10px] text-gray-500 dark:text-gray-400">{status}</p>}
        </div>

        <aside className="bg-white dark:bg-gray-900 rounded-2xl border border-gray-200 dark:border-gray-800 p-4 md:p-5 h-fit lg:sticky lg:top-[72px] space-y-4">
          <Section icon={Timer} title="Auto Generate">
            <Toggle checked={auto} onChange={setAuto} label="Auto generate" />
            <NumberField label="Interval (s)" value={autoInterval} onChange={setAutoInterval} min={1} />
          </Section>

          <Section icon={Ruler} title="Size">
            <Toggle checked={randomSize} onChange={setRandomSize} label="Random size" />
            <NumberField label="Width (px)" value={width} onChange={setWidth} min={100} disabled={randomSize} />
            <NumberField label="Height (px)" value={height} onChange={setHeight} min={100} disabled={randomSize} />
          </Section>

          <Section icon={ImageIcon} title="Output">
            <label className="flex items-center justify-between gap-2">
              <span className="text-[11px] text-gray-600 dark:text-gray-300">Format</span>
              <select value={format} onChange={(e) => setFormat(e.target.value)} className={`${inputCls} w-28`}>
                <option value="random">Random</option>
                <option value="png">PNG</option>
                <option value="jpg">JPG</option>
                <option value="svg">SVG</option>
              </select>
            </label>
            <label className="flex items-center justify-between gap-2">
              <span className="text-[11px] text-gray-600 dark:text-gray-300">Background</span>
              <select value={bgMode} onChange={(e) => setBgMode(e.target.value)} className={`${inputCls} w-28`}>
                <option value="random">Random</option>
                <option value="transparent">Transparent</option>
                <option value="custom">Custom</option>
              </select>
            </label>
            {bgMode === 'custom' && (
              <ColorField label="Background" value={customBg} onChange={setCustomBg} />
            )}
            <Toggle checked={highRes} onChange={setHighRes} label="High resolution" />
          </Section>

          <Section icon={Palette} title="Custom Palette">
            <Toggle checked={customPalette} onChange={setCustomPalette} label="Use custom colors" />
            <ColorField label="Color 1" value={swatch1} onChange={setSwatch1} disabled={!customPalette} />
            <ColorField label="Color 2" value={swatch2} onChange={setSwatch2} disabled={!customPalette} />
            <ColorField label="Color 3" value={swatch3} onChange={setSwatch3} disabled={!customPalette} />
            <ColorField label="Color 4" value={swatch4} onChange={setSwatch4} disabled={!customPalette} />
            <ColorField label="Color 5" value={swatch5} onChange={setSwatch5} disabled={!customPalette} />
          </Section>
        </aside>
      </div>
    </ToolPanel>
  );
}
