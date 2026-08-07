/* eslint-disable */

import React, { useRef, useState, useEffect, useCallback } from 'react';
import { Sparkles, Download, Play, Square, Timer, Image as ImageIcon } from 'lucide-react';
import ToolPanel from './ToolPanel';
import { downloadCanvas, rand, randInt, pick } from './utils';

const BOARD_SIZE = 600;

const SHAPE_TYPES = ['sparkle4', 'sparkle8', 'star5', 'star6', 'burst'];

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

function hslString(h, s, l) {
  return `hsl(${h}, ${s}%, ${l}%)`;
}

function buildPalette() {
  const baseHue = randInt(0, 359);
  const scheme = pick(['mono', 'complementary', 'triad', 'analogous']);
  const bgLight = Math.random() < 0.5;
  const bgL = bgLight ? randInt(85, 96) : randInt(6, 16);
  const bgS = bgLight ? randInt(20, 45) : randInt(25, 55);

  const background = hslString(baseHue, bgS, bgL);

  let starHues;
  if (scheme === 'mono') {
    starHues = [baseHue, (baseHue + 12) % 360, (baseHue - 12 + 360) % 360];
  } else if (scheme === 'complementary') {
    starHues = [baseHue, (baseHue + 180) % 360];
  } else if (scheme === 'triad') {
    starHues = [baseHue, (baseHue + 120) % 360, (baseHue + 240) % 360];
  } else {
    starHues = [baseHue, (baseHue + 30) % 360, (baseHue + 60) % 360, (baseHue - 30 + 360) % 360];
  }

  const starL = bgLight ? randInt(25, 45) : randInt(55, 80);
  const starS = randInt(60, 95);

  const starColors = starHues.map(h => hslString(h, starS, starL));

  if (Math.random() < 0.35) {
    starColors.push(hslString(randInt(0, 359), randInt(70, 100), randInt(55, 75)));
  }

  return { background, starColors };
}

function starPolygonPoints(cx, cy, spikes, outerR, innerR, rotation = 0) {
  const pts = [];
  const step = Math.PI / spikes;
  for (let i = 0; i < spikes * 2; i++) {
    const r = i % 2 === 0 ? outerR : innerR;
    const a = i * step - Math.PI / 2 + rotation;
    pts.push([cx + r * Math.cos(a), cy + r * Math.sin(a)]);
  }
  return pts;
}

function drawSparkle(ctx, cx, cy, spikes, outerR, innerR, rotation = 0) {
  const step = (Math.PI * 2) / spikes;
  ctx.beginPath();
  for (let i = 0; i < spikes; i++) {
    const a = i * step + rotation;
    const tipX = cx + outerR * Math.cos(a);
    const tipY = cy + outerR * Math.sin(a);
    const perp = a + Math.PI / 2;
    const baseW = innerR * 0.18;
    const b1x = cx + baseW * Math.cos(perp);
    const b1y = cy + baseW * Math.sin(perp);
    const b2x = cx - baseW * Math.cos(perp);
    const b2y = cy - baseW * Math.sin(perp);
    const midX = cx + innerR * Math.cos(a);
    const midY = cy + innerR * Math.sin(a);
    if (i === 0) ctx.moveTo(b1x, b1y);
    else ctx.lineTo(b1x, b1y);
    ctx.quadraticCurveTo(midX, midY, tipX, tipY);
    ctx.quadraticCurveTo(midX, midY, b2x, b2y);
    ctx.closePath();
  }
  ctx.fill();
}

function drawShape(ctx, type, cx, cy, radius, color, rotation) {
  ctx.fillStyle = color;
  if (type === 'star5' || type === 'star6') {
    const spikes = type === 'star5' ? 5 : 6;
    const innerR = radius * rand(0.4, 0.5);
    const pts = starPolygonPoints(cx, cy, spikes, radius, innerR, rotation);
    ctx.beginPath();
    pts.forEach(([x, y], i) => (i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y)));
    ctx.closePath();
    ctx.fill();
  } else if (type === 'sparkle4' || type === 'sparkle8') {
    const spikes = type === 'sparkle4' ? 4 : 8;
    const innerR = radius * rand(0.22, 0.32);
    drawSparkle(ctx, cx, cy, spikes, radius, innerR, rotation);
  } else if (type === 'burst') {
    const spikes = randInt(10, 14);
    const innerR = radius * rand(0.1, 0.16);
    drawSparkle(ctx, cx, cy, spikes, radius, innerR, rotation);
  }
}

function layoutShapes() {
  const placed = [];
  const maxAttempts = 4000;
  const minR = BOARD_SIZE * 0.028;
  const maxR = BOARD_SIZE * 0.065;
  const padding = BOARD_SIZE * 0.01;
  const gap = BOARD_SIZE * 0.012;
  const targetCount = randInt(46, 64);

  let attempts = 0;
  while (placed.length < targetCount && attempts < maxAttempts) {
    attempts++;
    const r = rand(minR, maxR);
    const x = rand(padding + r, BOARD_SIZE - padding - r);
    const y = rand(padding + r, BOARD_SIZE - padding - r);

    let ok = true;
    for (const s of placed) {
      const d = Math.hypot(x - s.x, y - s.y);
      if (d < r + s.r + gap) {
        ok = false;
        break;
      }
    }
    if (ok) {
      placed.push({ x, y, r });
    }
  }
  return placed;
}

export default function StarPattern() {
  const canvasRef = useRef(null);
  const latestRef = useRef(() => {});

  const [format, setFormat] = useState('png');
  const [auto, setAuto] = useState(false);
  const [speed, setSpeed] = useState('4000');
  const [seed, setSeed] = useState('#000000');
  const [info, setInfo] = useState('');

  const generate = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    canvas.width = 1200;
    canvas.height = 1200;
    ctx.setTransform(2, 0, 0, 2, 0, 0);

    const palette = buildPalette();
    ctx.fillStyle = palette.background;
    ctx.fillRect(0, 0, BOARD_SIZE, BOARD_SIZE);

    const placements = layoutShapes();
    const shapesPool = [...SHAPE_TYPES];
    placements.forEach((p) => {
      const type = pick(shapesPool);
      const color = pick(palette.starColors);
      const rotation = rand(0, Math.PI * 2);
      drawShape(ctx, type, p.x, p.y, p.r, color, rotation);
    });

    const newSeed = '#' + Math.floor(Math.random() * 0xffffff).toString(16).padStart(6, '0').toUpperCase();
    setSeed(newSeed);
    setInfo(`${placements.length} shapes · ${palette.starColors.length} colors · ${palette.background}`);
  }, []);

  latestRef.current = generate;

  useEffect(() => {
    latestRef.current();
  }, []);

  useEffect(() => {
    if (!auto) return;
    const id = setInterval(() => latestRef.current(), parseInt(speed, 10) || 4000);
    return () => clearInterval(id);
  }, [auto, speed]);

  function download() {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ext = format === 'jpg' ? 'jpg' : format;
    const fname = `star-pattern-${seed.slice(1)}.${ext}`;
    downloadCanvas(canvas, fname, format);
  }

  return (
    <ToolPanel
      icon={Sparkles}
      title="Star Pattern Generator"
      subtitle="Collision-packed star bursts on a color-schemed background"
      accent="from-yellow-400 to-amber-600"
    >
      <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_340px] gap-5">
        <div className="min-w-0">
          <div className="rounded-2xl overflow-hidden border border-gray-200 dark:border-gray-800 bg-gray-50 dark:bg-gray-800/40 mb-3">
            <canvas ref={canvasRef} style={{ width: '100%', height: 'auto', borderRadius: '0.75rem' }} className="block" />
          </div>
          <div className="flex flex-wrap items-center gap-2 mb-3">
            <button onClick={() => generate()} className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl text-xs font-bold uppercase tracking-wider bg-gradient-to-r from-green-400 to-emerald-600 text-white shadow-md hover:opacity-90 transition-opacity">
              <Sparkles size={14} /> Generate
            </button>
            <button onClick={() => setAuto(a => !a)} className={`inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl text-xs font-bold uppercase tracking-wider border transition-colors ${auto ? 'border-red-300 dark:border-red-800 text-red-500 bg-red-50 dark:bg-red-900/10' : 'border-gray-200 dark:border-gray-700 text-gray-700 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-gray-800'}`}>
              {auto ? <Square size={13} /> : <Play size={13} />} Auto
            </button>
            <button onClick={download} className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl text-xs font-bold uppercase tracking-wider bg-gradient-to-r from-violet-500 to-purple-500 text-white shadow-md hover:opacity-90 transition-opacity">
              <Download size={14} /> Download
            </button>
          </div>
          {seed && (
            <p className="text-[10px] text-gray-500 dark:text-gray-400">
              Seed {seed} · {info}
            </p>
          )}
        </div>

        <aside className="bg-white dark:bg-gray-900 rounded-2xl border border-gray-200 dark:border-gray-800 p-4 md:p-5 h-fit lg:sticky lg:top-[72px] space-y-4">
          <Section icon={Timer} title="Auto Generate">
            <Toggle checked={auto} onChange={setAuto} label="Auto-generate loop" />
            <label className="flex items-center justify-between gap-2">
              <span className="text-[11px] text-gray-600 dark:text-gray-300">Speed</span>
              <select value={speed} onChange={(e) => setSpeed(e.target.value)} className={`${inputCls} w-28`}>
                <option value="2000">Fast (2s)</option>
                <option value="4000">Normal (4s)</option>
                <option value="8000">Slow (8s)</option>
              </select>
            </label>
          </Section>

          <Section icon={ImageIcon} title="Output">
            <label className="flex items-center justify-between gap-2">
              <span className="text-[11px] text-gray-600 dark:text-gray-300">Format</span>
              <select value={format} onChange={(e) => setFormat(e.target.value)} className={`${inputCls} w-28`}>
                <option value="png">PNG</option>
                <option value="jpg">JPG</option>
                <option value="svg">SVG</option>
              </select>
            </label>
          </Section>
        </aside>
      </div>
    </ToolPanel>
  );
}
