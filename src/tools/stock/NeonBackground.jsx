/* eslint-disable */

import React, { useRef, useState, useCallback } from 'react';
import { Wand2, Ruler, Image as ImageIcon, Palette } from 'lucide-react';
import ToolPanel, { Section, Toggle, ColorField, SelectField, RatioSizeFields } from './ToolPanel';
import { useStockGenerator, rand, randInt, pick, hexToRgb, RATIO_SIZES, resolveRatioSize } from './utils';
import { drawToFormats } from './vectorRecorder.js';

const PATTERNS = [
  'neonWaves', 'glowFrame', 'particleBurst', 'warpLines',
  'plasmaOrbs', 'laserGrid', 'spiralGlow', 'dnaStrand',
  'electricField', 'bokehCloud', 'crystalShards', 'neonRings'
];

const PALETTES = [
  { bg: '#050010', c1: '#cc00ff', c2: '#0088ff', c3: '#ff0099', frame: '#aa44ff' },
  { bg: '#000a00', c1: '#00ff44', c2: '#00ddbb', c3: '#88ff00', frame: '#22ff88' },
  { bg: '#100000', c1: '#ff3300', c2: '#ff8800', c3: '#ffcc00', frame: '#ff5500' },
  { bg: '#000510', c1: '#00ccff', c2: '#0044ff', c3: '#8800ff', frame: '#0099ff' },
  { bg: '#0a0005', c1: '#ff0066', c2: '#ff44aa', c3: '#cc0088', frame: '#ff22aa' },
  { bg: '#080008', c1: '#aa00ff', c2: '#ff00cc', c3: '#0066ff', frame: '#cc55ff' },
  { bg: '#000808', c1: '#00ffdd', c2: '#00aaff', c3: '#44ff99', frame: '#00eebb' },
  { bg: '#080400', c1: '#ffaa00', c2: '#ff6600', c3: '#ffee00', frame: '#ffcc00' },
  { bg: '#040010', c1: '#6600ff', c2: '#cc00ff', c3: '#0044ff', frame: '#8800ff' },
  { bg: '#001008', c1: '#00ff88', c2: '#00ffee', c3: '#88ff44', frame: '#44ffaa' },
  { bg: '#100004', c1: '#ff4400', c2: '#ff0044', c3: '#ffaa00', frame: '#ff6600' },
  { bg: '#000010', c1: '#4400ff', c2: '#0088ff', c3: '#00ffcc', frame: '#2244ff' },
  { bg: '#080010', c1: '#ff00ff', c2: '#aa00ff', c3: '#ff0088', frame: '#dd00ff' },
  { bg: '#001000', c1: '#66ff00', c2: '#00ff66', c3: '#00ffcc', frame: '#88ff22' },
  { bg: '#0a0002', c1: '#ff0022', c2: '#ff5500', c3: '#ffcc00', frame: '#ff3300' },
  { bg: '#000208', c1: '#00aaff', c2: '#0055ff', c3: '#00ffaa', frame: '#0088ff' },
  { bg: '#050008', c1: '#cc44ff', c2: '#ff44bb', c3: '#8844ff', frame: '#ff00cc' },
  { bg: '#000a06', c1: '#00ff99', c2: '#22ffdd', c3: '#aaff22', frame: '#00ffbb' },
  { bg: '#08000a', c1: '#ff00cc', c2: '#cc00ff', c3: '#ff4488', frame: '#ff00aa' },
  { bg: '#020010', c1: '#2200ff', c2: '#7700ff', c3: '#00ccff', frame: '#5500ff' },
  { bg: '#0a0800', c1: '#ffbb00', c2: '#ff8800', c3: '#ffee55', frame: '#ffaa00' },
  { bg: '#00060a', c1: '#00ddff', c2: '#00aacc', c3: '#55ffee', frame: '#00ccff' }
];

function drawNeonWaves(ctx, W, H, pal) {
  const colors = [pal.c1, pal.c2, pal.c3];
  const numWaves = randInt(4, 9);
  for (let w = 0; w < numWaves; w++) {
    const color = colors[w % 3];
    const rgb = hexToRgb(color);
    const amplitude = rand(H * 0.05, H * 0.22);
    const freq = rand(0.003, 0.012);
    const yBase = rand(H * 0.2, H * 0.8);
    const phase = rand(0, Math.PI * 2);
    const lineW = rand(1.5, 5);
    const glowSize = rand(8, 30);

    ctx.save();
    ctx.shadowBlur = glowSize;
    ctx.shadowColor = color;
    ctx.strokeStyle = `rgba(${rgb.r},${rgb.g},${rgb.b},${rand(0.6, 1)})`;
    ctx.lineWidth = lineW;
    ctx.beginPath();
    for (let x = 0; x <= W; x += 2) {
      const y = yBase + Math.sin(x * freq + phase) * amplitude
                      + Math.sin(x * freq * 2.3 + phase * 1.7) * amplitude * 0.4;
      x === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y);
    }
    ctx.stroke();

    ctx.shadowBlur = glowSize * 0.4;
    ctx.strokeStyle = `rgba(255,255,255,${rand(0.3, 0.7)})`;
    ctx.lineWidth = lineW * 0.35;
    ctx.stroke();
    ctx.restore();
  }
}

function drawGlowFrame(ctx, W, H, pal) {
  const margin = rand(W * 0.04, W * 0.12);
  const mY = rand(H * 0.08, H * 0.18);
  const x = margin, y = mY, fw = W - margin * 2, fh = H - mY * 2;
  const r = rand(0, 18);
  const colors = [pal.frame, pal.c1, pal.c2];
  const color = pick(colors);
  const rgb = hexToRgb(color);

  for (let pass = 0; pass < 3; pass++) {
    ctx.save();
    ctx.shadowBlur = [40, 20, 6][pass];
    ctx.shadowColor = color;
    ctx.strokeStyle = `rgba(${rgb.r},${rgb.g},${rgb.b},${[0.5, 0.8, 1][pass]})`;
    ctx.lineWidth = [8, 3, 1.5][pass];
    ctx.beginPath();
    ctx.roundRect(x, y, fw, fh, r);
    ctx.stroke();
    ctx.restore();
  }
}

function drawParticleBurst(ctx, W, H, pal) {
  const cx = rand(W * 0.2, W * 0.8);
  const cy = rand(H * 0.2, H * 0.8);
  const numLines = randInt(40, 120);
  const colors = [pal.c1, pal.c2, pal.c3, pal.frame];

  for (let i = 0; i < numLines; i++) {
    const angle = (i / numLines) * Math.PI * 2 + rand(-0.1, 0.1);
    const len = rand(W * 0.05, W * 0.45);
    const color = pick(colors);
    const rgb = hexToRgb(color);

    ctx.save();
    ctx.shadowBlur = rand(5, 25);
    ctx.shadowColor = color;
    const grad = ctx.createLinearGradient(cx, cy, cx + Math.cos(angle) * len, cy + Math.sin(angle) * len);
    grad.addColorStop(0, `rgba(${rgb.r},${rgb.g},${rgb.b},${rand(0.7, 1)})`);
    grad.addColorStop(1, `rgba(${rgb.r},${rgb.g},${rgb.b},0)`);
    ctx.strokeStyle = grad;
    ctx.lineWidth = rand(0.5, 3);
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.lineTo(cx + Math.cos(angle) * len, cy + Math.sin(angle) * len);
    ctx.stroke();
    ctx.restore();
  }
}

function drawWarpLines(ctx, W, H, pal) {
  const numLines = randInt(20, 50);
  const colors = [pal.c1, pal.c2, pal.c3];
  const vanishX = rand(W * 0.3, W * 0.7);
  const vanishY = rand(H * 0.3, H * 0.7);

  for (let i = 0; i < numLines; i++) {
    const angle = rand(0, Math.PI * 2);
    const dist = rand(Math.max(W, H) * 0.4, Math.max(W, H) * 1.2);
    const ex = vanishX + Math.cos(angle) * dist;
    const ey = vanishY + Math.sin(angle) * dist;
    const color = colors[i % 3];
    const rgb = hexToRgb(color);

    ctx.save();
    ctx.shadowBlur = rand(6, 20);
    ctx.shadowColor = color;
    const grad = ctx.createLinearGradient(vanishX, vanishY, ex, ey);
    grad.addColorStop(0, `rgba(${rgb.r},${rgb.g},${rgb.b},0)`);
    grad.addColorStop(0.4, `rgba(${rgb.r},${rgb.g},${rgb.b},${rand(0.5, 0.9)})`);
    grad.addColorStop(1, `rgba(${rgb.r},${rgb.g},${rgb.b},0)`);
    ctx.strokeStyle = grad;
    ctx.lineWidth = rand(0.5, 2.5);
    ctx.beginPath();
    ctx.moveTo(vanishX, vanishY);
    ctx.lineTo(ex, ey);
    ctx.stroke();
    ctx.restore();
  }
}

function drawPlasmaOrbs(ctx, W, H, pal) {
  const numOrbs = randInt(2, 6);
  const colors = [pal.c1, pal.c2, pal.c3, pal.frame];
  for (let i = 0; i < numOrbs; i++) {
    const cx = rand(W * 0.1, W * 0.9);
    const cy = rand(H * 0.1, H * 0.9);
    const r = rand(W * 0.06, W * 0.25);
    const color = colors[i % 4];
    const rgb = hexToRgb(color);

    ctx.save();
    const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, r);
    g.addColorStop(0, `rgba(${rgb.r},${rgb.g},${rgb.b},${rand(0.7, 1)})`);
    g.addColorStop(0.4, `rgba(${rgb.r},${rgb.g},${rgb.b},${rand(0.2, 0.4)})`);
    g.addColorStop(1, `rgba(${rgb.r},${rgb.g},${rgb.b},0)`);
    ctx.globalCompositeOperation = pick(['screen', 'lighter', 'overlay']);
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.ellipse(cx, cy, r * rand(0.7, 1.3), r * rand(0.7, 1.3), rand(0, Math.PI), 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
}

function drawLaserGrid(ctx, W, H, pal) {
  const cols = randInt(4, 14);
  const rows = randInt(3, 9);
  const cw = W / cols, ch = H / rows;
  const colors = [pal.c1, pal.c2, pal.c3];

  for (let i = 0; i <= cols; i++) {
    const color = colors[i % 3];
    const rgb = hexToRgb(color);
    ctx.save();
    ctx.shadowBlur = rand(5, 18);
    ctx.shadowColor = color;
    ctx.strokeStyle = `rgba(${rgb.r},${rgb.g},${rgb.b},${rand(0.3, 0.8)})`;
    ctx.lineWidth = rand(0.5, 2);
    ctx.beginPath();
    ctx.moveTo(i * cw, 0);
    ctx.lineTo(i * cw, H);
    ctx.stroke();
    ctx.restore();
  }
  for (let j = 0; j <= rows; j++) {
    const color = colors[(j + 1) % 3];
    const rgb = hexToRgb(color);
    ctx.save();
    ctx.shadowBlur = rand(5, 18);
    ctx.shadowColor = color;
    ctx.strokeStyle = `rgba(${rgb.r},${rgb.g},${rgb.b},${rand(0.3, 0.8)})`;
    ctx.lineWidth = rand(0.5, 2);
    ctx.beginPath();
    ctx.moveTo(0, j * ch);
    ctx.lineTo(W, j * ch);
    ctx.stroke();
    ctx.restore();
  }
}

function drawSpiralGlow(ctx, W, H, pal) {
  const cx = rand(W * 0.25, W * 0.75);
  const cy = rand(H * 0.25, H * 0.75);
  const turns = rand(3, 8);
  const maxR = rand(W * 0.15, W * 0.45);
  const steps = 600;
  const colors = [pal.c1, pal.c2, pal.c3];

  for (let ci = 0; ci < 2; ci++) {
    const color = colors[ci];
    const rgb = hexToRgb(color);
    ctx.save();
    ctx.shadowBlur = rand(10, 30);
    ctx.shadowColor = color;
    ctx.strokeStyle = `rgba(${rgb.r},${rgb.g},${rgb.b},0.8)`;
    ctx.lineWidth = rand(1, 3);
    ctx.beginPath();
    for (let i = 0; i < steps; i++) {
      const t = i / steps;
      const angle = t * turns * Math.PI * 2 + ci * Math.PI;
      const r = t * maxR;
      const x = cx + Math.cos(angle) * r;
      const y = cy + Math.sin(angle) * r;
      i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y);
    }
    ctx.stroke();
    ctx.restore();
  }
}

function drawDnaStrand(ctx, W, H, pal) {
  const x0 = rand(W * 0.1, W * 0.5);
  const x1 = rand(W * 0.5, W * 0.9);
  const freq = rand(0.006, 0.015);
  const amp = rand(W * 0.03, W * 0.1);
  const yMid = rand(H * 0.3, H * 0.7);

  for (let strand = 0; strand < 2; strand++) {
    const color = strand === 0 ? pal.c1 : pal.c2;
    const rgb = hexToRgb(color);
    ctx.save();
    ctx.shadowBlur = 15;
    ctx.shadowColor = color;
    ctx.strokeStyle = `rgba(${rgb.r},${rgb.g},${rgb.b},0.9)`;
    ctx.lineWidth = 2;
    ctx.beginPath();
    for (let y = 0; y <= H; y += 2) {
      const phase = strand * Math.PI;
      const x = (x0 + x1) / 2 + Math.sin(y * freq + phase) * amp;
      y === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y);
    }
    ctx.stroke();
    ctx.restore();
  }
  const numBars = randInt(8, 20);
  for (let b = 0; b < numBars; b++) {
    const y = b * (H / numBars) + rand(-10, 10);
    const x1s = (x0 + x1) / 2 + Math.sin(y * freq) * amp;
    const x2s = (x0 + x1) / 2 + Math.sin(y * freq + Math.PI) * amp;
    ctx.save();
    ctx.shadowBlur = 8;
    ctx.shadowColor = pal.c3;
    ctx.strokeStyle = pal.c3;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(x1s, y);
    ctx.lineTo(x2s, y);
    ctx.stroke();
    ctx.restore();
  }
}

function drawLightningBolt(ctx, sx, sy, ex, ey, color, rgb, depth) {
  if (depth === 0) return;
  const mx = (sx + ex) / 2 + rand(-80, 80) * (depth / 6);
  const my = (sy + ey) / 2 + rand(-40, 40) * (depth / 6);
  ctx.save();
  ctx.shadowBlur = depth * 4;
  ctx.shadowColor = color;
  ctx.strokeStyle = `rgba(${rgb.r},${rgb.g},${rgb.b},${Math.min(1, depth / 4)})`;
  ctx.lineWidth = depth * 0.4;
  ctx.beginPath();
  ctx.moveTo(sx, sy);
  ctx.lineTo(mx, my);
  ctx.lineTo(ex, ey);
  ctx.stroke();
  ctx.restore();
  if (Math.random() > 0.5) drawLightningBolt(ctx, mx, my, mx + rand(-60, 60), my + rand(20, 80), color, rgb, depth - 2);
}

function drawElectricField(ctx, W, H, pal) {
  const numBolts = randInt(3, 9);
  const colors = [pal.c1, pal.c2, pal.c3];
  for (let b = 0; b < numBolts; b++) {
    const sx = rand(0, W);
    const sy = rand(0, H * 0.3);
    const ex = rand(0, W);
    const ey = rand(H * 0.7, H);
    const color = colors[b % 3];
    const rgb = hexToRgb(color);
    drawLightningBolt(ctx, sx, sy, ex, ey, color, rgb, 6);
  }
}

function drawCrystalShards(ctx, W, H, pal) {
  const numShards = randInt(8, 20);
  const colors = [pal.c1, pal.c2, pal.c3];
  for (let i = 0; i < numShards; i++) {
    const cx = rand(0, W);
    const cy = rand(0, H);
    const pts = randInt(3, 6);
    const r = rand(W * 0.03, W * 0.15);
    const color = colors[i % 3];
    const rgb = hexToRgb(color);

    ctx.save();
    ctx.globalCompositeOperation = pick(['screen', 'lighter', 'overlay', 'source-over']);
    ctx.shadowBlur = rand(10, 35);
    ctx.shadowColor = color;

    const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, r);
    g.addColorStop(0, `rgba(255,255,255,0.3)`);
    g.addColorStop(0.3, `rgba(${rgb.r},${rgb.g},${rgb.b},0.5)`);
    g.addColorStop(1, `rgba(${rgb.r},${rgb.g},${rgb.b},0)`);
    ctx.fillStyle = g;
    ctx.strokeStyle = `rgba(${rgb.r},${rgb.g},${rgb.b},0.9)`;
    ctx.lineWidth = rand(0.5, 2);

    ctx.beginPath();
    for (let p = 0; p <= pts; p++) {
      const angle = (p / pts) * Math.PI * 2 + rand(-0.3, 0.3);
      const pr = r * rand(0.6, 1.0);
      p === 0
        ? ctx.moveTo(cx + Math.cos(angle) * pr, cy + Math.sin(angle) * pr)
        : ctx.lineTo(cx + Math.cos(angle) * pr, cy + Math.sin(angle) * pr);
    }
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }
}

function drawNeonRings(ctx, W, H, pal) {
  const numRings = randInt(3, 8);
  const cx = rand(W * 0.2, W * 0.8);
  const cy = rand(H * 0.2, H * 0.8);
  const colors = [pal.c1, pal.c2, pal.c3, pal.frame];

  for (let i = 0; i < numRings; i++) {
    const r = rand(W * 0.05, W * 0.4);
    const color = colors[i % 4];
    const rgb = hexToRgb(color);
    const angle = rand(0, Math.PI * 2);
    const arc = rand(Math.PI * 0.3, Math.PI * 1.9);

    ctx.save();
    ctx.shadowBlur = rand(10, 35);
    ctx.shadowColor = color;
    ctx.strokeStyle = `rgba(${rgb.r},${rgb.g},${rgb.b},${rand(0.5, 1)})`;
    ctx.lineWidth = rand(1.5, 6);
    ctx.beginPath();
    ctx.ellipse(cx, cy, r * rand(0.8, 1.2), r * rand(0.6, 1.0), angle, 0, arc);
    ctx.stroke();
    ctx.restore();
  }
}

function drawBokeh(ctx, W, H, pal, count) {
  const colors = [pal.c1, pal.c2, pal.c3, pal.frame, '#ffffff'];
  for (let i = 0; i < count; i++) {
    const x = rand(0, W);
    const y = rand(0, H);
    const r = rand(2, W * 0.025);
    const color = pick(colors);
    const rgb = hexToRgb(color);
    const alpha = rand(0.05, 0.5);

    ctx.save();
    ctx.shadowBlur = rand(10, 40);
    ctx.shadowColor = color;
    ctx.globalCompositeOperation = 'screen';
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, `rgba(255,255,255,${alpha})`);
    g.addColorStop(0.5, `rgba(${rgb.r},${rgb.g},${rgb.b},${alpha * 0.7})`);
    g.addColorStop(1, `rgba(${rgb.r},${rgb.g},${rgb.b},0)`);
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
}

function drawPattern(ctx, name, W, H, pal) {
  switch (name) {
    case 'neonWaves': drawNeonWaves(ctx, W, H, pal); break;
    case 'glowFrame': drawGlowFrame(ctx, W, H, pal); break;
    case 'particleBurst': drawParticleBurst(ctx, W, H, pal); break;
    case 'warpLines': drawWarpLines(ctx, W, H, pal); break;
    case 'plasmaOrbs': drawPlasmaOrbs(ctx, W, H, pal); break;
    case 'laserGrid': drawLaserGrid(ctx, W, H, pal); break;
    case 'spiralGlow': drawSpiralGlow(ctx, W, H, pal); break;
    case 'dnaStrand': drawDnaStrand(ctx, W, H, pal); break;
    case 'electricField': drawElectricField(ctx, W, H, pal); break;
    case 'bokehCloud': drawBokeh(ctx, W, H, pal, randInt(60, 120)); break;
    case 'crystalShards': drawCrystalShards(ctx, W, H, pal); break;
    case 'neonRings': drawNeonRings(ctx, W, H, pal); break;
    default: break;
  }
}

export default function NeonBackground() {
  const latestPaletteHueRef = useRef(-999);
  const lastPatternsRef = useRef([]);

  const [ratio, setRatio] = useState('landscape');
  const [width, setWidth] = useState('3000');
  const [height, setHeight] = useState('2000');
  const [useCustom, setUseCustom] = useState(false);
  const [colorBg, setColorBg] = useState('#000000');
  const [color1, setColor1] = useState('#ff00cc');
  const [color2, setColor2] = useState('#00eaff');
  const [color3, setColor3] = useState('#aaff00');
  const [colorFrame, setColorFrame] = useState('#ffffff');

  const handleRatioChange = (v) => {
    setRatio(v);
    if (RATIO_SIZES[v]) { setWidth(String(RATIO_SIZES[v][0])); setHeight(String(RATIO_SIZES[v][1])); }
  };

  const uniquePalette = useCallback((custom) => {
    if (custom) {
      return { bg: colorBg, c1: color1, c2: color2, c3: color3, frame: colorFrame };
    }
    let idx;
    do { idx = randInt(0, PALETTES.length - 1); } while (Math.abs(idx - latestPaletteHueRef.current) < 2);
    latestPaletteHueRef.current = idx;
    return PALETTES[idx];
  }, [colorBg, color1, color2, color3, colorFrame]);

  const uniquePatterns = useCallback((count) => {
    const available = [...PATTERNS].filter(p => !lastPatternsRef.current.includes(p));
    const picked = [];
    const pool = available.length >= count ? available : [...PATTERNS];
    while (picked.length < count) {
      const p = pick(pool);
      if (!picked.includes(p)) picked.push(p);
    }
    picked.forEach(p => {
      lastPatternsRef.current.push(p);
      if (lastPatternsRef.current.length > 3) lastPatternsRef.current.shift();
    });
    return picked;
  }, []);

  const drawFnRef = useRef(null);

  const drawNeon = useCallback((canvas) => {
    if (!canvas) return;
    const [W, H] = resolveRatioSize(ratio, width, height);
    const pal = uniquePalette(useCustom);

    canvas.width = W;
    canvas.height = H;
    const ctx = canvas.getContext('2d');
    ctx.clearRect(0, 0, W, H);

    const bgGrad = ctx.createRadialGradient(W / 2, H / 2, 0, W / 2, H / 2, Math.max(W, H) * 0.8);
    const bgRgb = hexToRgb(pal.bg);
    bgGrad.addColorStop(0, `rgba(${Math.min(255, bgRgb.r + 20)},${Math.min(255, bgRgb.g + 20)},${Math.min(255, bgRgb.b + 20)},1)`);
    bgGrad.addColorStop(1, pal.bg);
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, W, H);

    const numLayers = randInt(2, 4);
    const patterns = uniquePatterns(numLayers);
    for (const name of patterns) {
      ctx.save();
      ctx.globalAlpha = rand(0.6, 1.0);
      drawPattern(ctx, name, W, H, pal);
      ctx.restore();
    }

    drawBokeh(ctx, W, H, pal, randInt(30, 80));

    // At most one frame: drawGlowFrame is also a pickable layer (PATTERNS),
    // so the old unconditional 65% call drew a second, concentric rectangle
    // whenever the layer had already been picked (10/50 in the audit).
    const frameDrawn = patterns.includes('glowFrame');
    if (!frameDrawn && Math.random() > 0.35) drawGlowFrame(ctx, W, H, pal);
  }, [ratio, width, height, useCustom, uniquePalette, uniquePatterns]);
  drawFnRef.current = drawNeon;

  const g = useStockGenerator({
    fileBase: () => `neon_bg_${Date.now()}`,
    format: 'jpg',
    buildSvg: () => drawToFormats(drawFnRef.current),
    draw: drawNeon,
  });

  return (
    <ToolPanel
      engine={g}
      icon={Wand2}
      title="Neon Background Generator"
      subtitle="Glowing layered vector-style backgrounds, unique every run"
      accent="from-fuchsia-500 to-purple-600"
    >
      <Section icon={Ruler} title="Canvas Size">
        <RatioSizeFields ratio={ratio} onRatio={handleRatioChange} width={width} height={height} onWidth={setWidth} onHeight={setHeight} />
      </Section>

      <Section icon={ImageIcon} title="Output">
        <SelectField label="Format" value={g.format} onChange={g.setFormat} options={['jpg', 'svg']} />
      </Section>

      <Section icon={Palette} title="Custom Palette">
        <Toggle checked={useCustom} onChange={setUseCustom} label="Use custom colors" />
        <ColorField label="Background" value={colorBg} onChange={setColorBg} disabled={!useCustom} />
        <ColorField label="Accent 1" value={color1} onChange={setColor1} disabled={!useCustom} />
        <ColorField label="Accent 2" value={color2} onChange={setColor2} disabled={!useCustom} />
        <ColorField label="Accent 3" value={color3} onChange={setColor3} disabled={!useCustom} />
        <ColorField label="Frame" value={colorFrame} onChange={setColorFrame} disabled={!useCustom} />
      </Section>
    </ToolPanel>
  );
}
