/* eslint-disable */

import React, { useState, useRef, useCallback } from 'react';
import { Sparkles, Timer, Image as ImageIcon } from 'lucide-react';
import ToolPanel, { Section, Toggle, SelectField } from './ToolPanel';
import { useStockGenerator, rand, randInt, pick } from './utils';
import { drawToFormats } from './vectorRecorder.js';

const BOARD_SIZE = 600;

const SHAPE_TYPES = ['sparkle4', 'sparkle8', 'star5', 'star6', 'burst'];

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
  const drawStarPatternRef = useRef(null);
  const [seed, setSeed] = useState('');
  const [info, setInfo] = useState('');

  const drawStarPattern = useCallback((canvas) => {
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
  drawStarPatternRef.current = drawStarPattern;

  const g = useStockGenerator({
    fileBase: () => `star_pattern_${Date.now()}`,
    format: 'png',
    intervalMs: 4000,
    buildSvg: () => drawToFormats(drawStarPatternRef.current),
    draw: drawStarPattern,
  });

  return (
    <ToolPanel
      engine={g}
      icon={Sparkles}
      title="Star Pattern Generator"
      subtitle="Collision-packed star bursts on a color-schemed background"
      accent="from-yellow-400 to-amber-600"
    >
      {seed && (
        <p className="text-[10px] text-gray-500 dark:text-gray-400 pb-3">
          Seed {seed} · {info}
        </p>
      )}

      <Section icon={Timer} title="Auto Generate">
        <Toggle checked={g.auto} onChange={g.setAuto} label="Auto-generate loop" />
        <SelectField
          label="Speed"
          value={g.interval}
          onChange={(v) => g.setInterval(parseInt(v, 10) || 4000)}
          options={[2000, 4000, 8000]}
        />
      </Section>

      <Section icon={ImageIcon} title="Output">
        <SelectField label="Format" value={g.format} onChange={g.setFormat} options={['random', 'png', 'jpg', 'svg', 'eps', 'ai']} />
      </Section>
    </ToolPanel>
  );
}
