/* eslint-disable */

import React, { useState, useRef, useCallback } from 'react';
import { Sparkles, Timer, Image as ImageIcon, Paintbrush, Shapes, Ruler } from 'lucide-react';
import ToolPanel, { Section, Toggle, SelectField, NumberField, ColorField, RatioSizeFields } from './ToolPanel';
import { useStockGenerator, rand, randInt, pick, RATIO_SIZES, resolveRatioSize } from './utils';
import { drawToFormats } from './vectorRecorder.js';

const BOARD_SIZE = 600;

const SHAPE_TYPES = ['sparkle4', 'sparkle8', 'star5', 'star6', 'burst'];
const STAR_SET = ['star5', 'star6'];
const SPARKLE_SET = ['sparkle4', 'sparkle8'];
const BURST_SET = ['burst'];

const SHADES = ['natural', 'bright', 'pastel', 'gold'];

function hslString(h, s, l) {
  return `hsl(${h}, ${s}%, ${l}%)`;
}

function buildPalette(scheme, bgMode, bgHex) {
  const baseHue = randInt(0, 359);
  const resolvedScheme = scheme === 'random' ? pick(['mono', 'complementary', 'triad', 'analogous']) : scheme;

  let bgLight = null;
  if (bgMode === 'light') bgLight = true;
  else if (bgMode === 'dark') bgLight = false;
  else bgLight = Math.random() < 0.5;

  const background = bgHex || hslString(baseHue, bgLight ? randInt(20, 45) : randInt(25, 55), bgLight ? randInt(85, 96) : randInt(6, 16));

  let starHues;
  if (resolvedScheme === 'mono') {
    starHues = [baseHue, (baseHue + 12) % 360, (baseHue - 12 + 360) % 360];
  } else if (resolvedScheme === 'complementary') {
    starHues = [baseHue, (baseHue + 180) % 360, (baseHue + 90) % 360, (baseHue - 90 + 360) % 360];
  } else if (resolvedScheme === 'triad') {
    starHues = [baseHue, (baseHue + 120) % 360, (baseHue + 240) % 360];
  } else {
    starHues = [baseHue, (baseHue + 30) % 360, (baseHue + 60) % 360, (baseHue - 30 + 360) % 360];
  }

  const shadeMode = pick(SHADES);
  const starL = bgLight ? randInt(25, 45) : randInt(55, 80);
  const starS = randInt(60, 95);

  const starColors = starHues.map((h) => {
    if (shadeMode === 'bright') return hslString((h + randInt(0, 15)) % 360, randInt(80, 100), randInt(50, 62));
    if (shadeMode === 'pastel') return hslString(h, randInt(45, 70), randInt(70, 88));
    if (shadeMode === 'gold') return hslString(randInt(38, 55), randInt(80, 100), randInt(48, 62));
    return hslString(h, starS, starL);
  });

  if (Math.random() < 0.35) {
    starColors.push(hslString(randInt(0, 359), randInt(70, 100), randInt(55, 75)));
  }

  return { background, starColors };
}

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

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

function layoutShapes(count, size) {
  const placed = [];
  const maxAttempts = 4000;
  const sizeScale = size === 'large' ? 1.55 : size === 'small' ? 0.65 : 1;
  const minR = BOARD_SIZE * 0.02 * sizeScale;
  const maxR = BOARD_SIZE * 0.062 * sizeScale;
  const padding = BOARD_SIZE * 0.012;
  const gap = BOARD_SIZE * 0.012;
  const targetCount = clamp(count, 8, 180);

  let attempts = 0;
  let placedCount = 0;
  while (placedCount < targetCount && attempts < maxAttempts) {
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
      placedCount++;
    }
  }
  return placed;
}

export default function StarPattern() {
  const drawStarPatternRef = useRef(null);
  const offsetRef = useRef(0);
  const [seed, setSeed] = useState('');
  const [info, setInfo] = useState('');

  const [backgroundMode, setBackgroundMode] = useState('auto');
  const [bgColor, setBgColor] = useState('#14171f');
  const [scheme, setScheme] = useState('random');
  const [shapeMode, setShapeMode] = useState('all');
  const [count, setCount] = useState(60);
  const [sizeMode, setSizeMode] = useState('medium');
  const [ratio, setRatio] = useState('landscape');
  const [width, setWidth] = useState('3000');
  const [height, setHeight] = useState('2000');

  const controlsRef = useRef({});
  controlsRef.current = { backgroundMode, bgColor, scheme, shapeMode, count, sizeMode, ratio, width, height };

  const handleRatioChange = (v) => {
    setRatio(v);
    if (RATIO_SIZES[v]) { setWidth(String(RATIO_SIZES[v][0])); setHeight(String(RATIO_SIZES[v][1])); }
  };

  const drawStarPattern = useCallback((canvas) => {
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    const c = controlsRef.current;
    const [W, H] = resolveRatioSize(c.ratio, c.width, c.height);
    canvas.width = W;
    canvas.height = H;
    // The 600-unit board is drawn at a uniform scale and centred, so the
    // pattern keeps its proportions on any ratio (was: hardcoded 1200x1200
    // with a 2x transform, no size control at all).
    const boardScale = Math.min(W, H) / BOARD_SIZE;
    const boardX = (W - BOARD_SIZE * boardScale) / 2;
    const boardY = (H - BOARD_SIZE * boardScale) / 2;

    const palette = buildPalette(
      c.scheme,
      c.backgroundMode,
      c.backgroundMode === 'custom' ? c.bgColor : null
    );
    ctx.fillStyle = palette.background;
    ctx.fillRect(0, 0, W, H);
    ctx.setTransform(boardScale, 0, 0, boardScale, boardX, boardY);

    const shapesPool =
      c.shapeMode === 'stars' ? [...STAR_SET]
        : c.shapeMode === 'sparkles' ? [...SPARKLE_SET]
          : c.shapeMode === 'bursts' ? [...BURST_SET]
            : [...SHAPE_TYPES];

    const placements = layoutShapes(parseInt(c.count, 10) || 60, c.sizeMode);
    placements.forEach((p) => {
      const type = pick(shapesPool);
      const color = pick(palette.starColors);
      const rotation = rand(0, Math.PI * 2);
      drawShape(ctx, type, p.x, p.y, p.r, color, rotation);
    });

    offsetRef.current += 1;
    const newSeed = '#' + ((Math.floor(Math.random() * 0xffffff) + offsetRef.current * 7) >>> 0).toString(16).padStart(6, '0').toUpperCase();
    setSeed(newSeed);
    setInfo(`${placements.length} shapes · ${palette.starColors.length} colors · ${palette.background} · ${W}×${H}`);
  }, []);
  drawStarPatternRef.current = drawStarPattern;

  const g = useStockGenerator({
    fileBase: () => `star_pattern_${Date.now()}`,
    format: 'jpg',
    intervalMs: 4000,
    buildSvg: () => drawToFormats(drawStarPatternRef.current),
    draw: drawStarPattern,
  });

  return (
    <ToolPanel
      engine={g}
      icon={Sparkles}
      title="Star Pattern Generator"
      subtitle="Collision-packed stars & sparkles on a color-schemed background"
      accent="from-yellow-400 to-amber-600"
    >
      {seed && (
        <p className="text-[10px] text-gray-500 dark:text-gray-400 pb-3">
          Seed {seed} · {info}
        </p>
      )}

      <Section icon={Paintbrush} title="Style">
        <SelectField
          label="Color scheme"
          value={scheme}
          onChange={setScheme}
          options={['random', 'mono', 'complementary', 'triad', 'analogous']}
        />
        <SelectField
          label="Background"
          value={backgroundMode}
          onChange={(v) => { setBackgroundMode(v); if (v !== 'custom') setBgColor('#14171f'); }}
          options={['auto', 'light', 'dark', 'custom']}
        />
        {backgroundMode === 'custom' && (
          <ColorField label="Custom bg" value={bgColor} onChange={setBgColor} />
        )}
      </Section>

      <Section icon={Ruler} title="Canvas Size">
        <RatioSizeFields ratio={ratio} onRatio={handleRatioChange} width={width} height={height} onWidth={setWidth} onHeight={setHeight} />
      </Section>

      <Section icon={Shapes} title="Composition">
        <SelectField
          label="Shape set"
          value={shapeMode}
          onChange={setShapeMode}
          options={['all', 'stars', 'sparkles', 'bursts']}
        />
        <SelectField
          label="Size"
          value={sizeMode}
          onChange={setSizeMode}
          options={['small', 'medium', 'large']}
        />
        <NumberField
          label="Shapes"
          value={count}
          onChange={(v) => setCount(v)}
          min={8}
          max={180}
        />
      </Section>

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
        <SelectField label="Format" value={g.format} onChange={g.setFormat} options={['jpg', 'svg']} />
      </Section>
    </ToolPanel>
  );
}