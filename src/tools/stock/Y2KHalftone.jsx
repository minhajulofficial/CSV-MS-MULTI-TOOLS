/* eslint-disable */

import React, { useRef, useState, useCallback } from 'react';
import { Shapes, Download, Palette, Ruler } from 'lucide-react';
import ToolPanel, { Section, Toggle, ColorField, NumberField, SelectField } from './ToolPanel';
import { useStockGenerator } from './utils';

function rand(min, max) { return Math.random() * (max - min) + min; }
function randInt(min, max) { return Math.floor(rand(min, max + 1)); }
function pick(arr) { return arr[randInt(0, arr.length - 1)]; }
function shuffle(arr) {
  const a = arr.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = randInt(0, i);
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

function randomHslColor(sExcludeHues = []) {
  let h;
  let tries = 0;
  do {
    h = randInt(0, 359);
    tries++;
  } while (sExcludeHues.some(e => Math.abs(e - h) < 35 || Math.abs(e - h) > 325) && tries < 30);
  const s = randInt(55, 90);
  const l = randInt(45, 68);
  return { h, s, l, css: 'hsl(' + h + ' ' + s + '% ' + l + '%)' };
}

function hslToHex(h, s, l) {
  s /= 100; l /= 100;
  const k = n => (n + h / 30) % 12;
  const a = s * Math.min(l, 1 - l);
  const f = n => l - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1)));
  const to = x => Math.round(255 * x).toString(16).padStart(2, '0');
  return '#' + to(f(0)) + to(f(8)) + to(f(4));
}

function pointInPolygon(x, y, poly) {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const xi = poly[i][0], yi = poly[i][1];
    const xj = poly[j][0], yj = poly[j][1];
    const intersect = ((yi > y) !== (yj > y)) &&
      (x < (xj - xi) * (y - yi) / (yj - yi + 1e-12) + xi);
    if (intersect) inside = !inside;
  }
  return inside;
}

function distToSegment(px, py, x1, y1, x2, y2) {
  const dx = x2 - x1, dy = y2 - y1;
  const lenSq = dx * dx + dy * dy;
  let t = lenSq === 0 ? 0 : ((px - x1) * dx + (py - y1) * dy) / lenSq;
  t = Math.max(0, Math.min(1, t));
  const cx = x1 + t * dx, cy = y1 + t * dy;
  return Math.hypot(px - cx, py - cy);
}

function distToPolygon(x, y, poly) {
  let min = Infinity;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const d = distToSegment(x, y, poly[j][0], poly[j][1], poly[i][0], poly[i][1]);
    if (d < min) min = d;
  }
  return min;
}

function signedDistancePolygon(x, y, poly) {
  const d = distToPolygon(x, y, poly);
  return pointInPolygon(x, y, poly) ? d : -d;
}

function signedDistanceCircle(x, y, cx, cy, r) {
  return r - Math.hypot(x - cx, y - cy);
}

function bboxOfPoly(poly) {
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  for (const [x, y] of poly) {
    if (x < minX) minX = x;
    if (y < minY) minY = y;
    if (x > maxX) maxX = x;
    if (y > maxY) maxY = y;
  }
  return { minX, minY, maxX, maxY };
}

function starPoints(cx, cy, spikes, outerR, innerR, rotation, bulge = 0) {
  const pts = [];
  const step = Math.PI / spikes;
  for (let i = 0; i < spikes * 2; i++) {
    const r = i % 2 === 0 ? outerR : innerR;
    const ang = rotation + i * step - Math.PI / 2;
    pts.push([cx + r * Math.cos(ang), cy + r * Math.sin(ang)]);
  }
  if (bulge > 0) {
    const withBulge = [];
    for (let i = 0; i < pts.length; i++) {
      const a = pts[i];
      const b = pts[(i + 1) % pts.length];
      withBulge.push(a);
      const mx = (a[0] + b[0]) / 2, my = (a[1] + b[1]) / 2;
      const dx = mx - cx, dy = my - cy;
      const len = Math.hypot(dx, dy) || 1;
      const pull = 1 - bulge;
      withBulge.push([cx + dx * pull, cy + dy * pull]);
    }
    return withBulge;
  }
  return pts;
}

function sparklePoints(cx, cy, outerR, rotation) {
  return starPoints(cx, cy, 4, outerR, outerR * 0.13, rotation, 0.45);
}

function crescentPoints(cx, cy, length, curvature, maxWidth, rotation) {
  const N = 28;
  const top = [];
  const bottom = [];
  for (let i = 0; i <= N; i++) {
    const t = i / N;
    const ang = -Math.PI * 0.32 + t * Math.PI * 0.62;
    const cxLocal = Math.sin(ang) * length * 0.5;
    const cyLocal = -Math.cos(ang) * length * 0.5 * curvature + (t - 0.5) * length * (1 - curvature);
    const w = maxWidth * Math.pow(Math.sin(Math.PI * t), 0.7);
    const tangAng = ang + Math.PI / 2;
    const nx = Math.cos(tangAng), ny = Math.sin(tangAng);
    top.push([cxLocal + nx * w * 0.5, cyLocal + ny * w * 0.5]);
    bottom.push([cxLocal - nx * w * 0.5, cyLocal - ny * w * 0.5]);
  }
  const raw = top.concat(bottom.reverse());
  const cosr = Math.cos(rotation), sinr = Math.sin(rotation);
  return raw.map(([x, y]) => [cx + x * cosr - y * sinr, cy + x * sinr + y * cosr]);
}

const SHAPE_TYPES = ['star5', 'star6', 'sparkle', 'sparkleSmall', 'crescent', 'circle'];

function haloRatioFor(type) {
  switch (type) {
    case 'circle': return 0.55;
    case 'crescent': return 0.9;
    case 'sparkleSmall': return 0.5;
    case 'sparkle': return 0.22;
    case 'star6': return 0.16;
    case 'star5':
    default: return 0.14;
  }
}

function buildShapeGeometry(type, cx, cy, size, rotation) {
  switch (type) {
    case 'star5':
      return { kind: 'poly', poly: starPoints(cx, cy, 5, size, size * 0.42, rotation) };
    case 'star6':
      return { kind: 'poly', poly: starPoints(cx, cy, 6, size, size * 0.5, rotation) };
    case 'sparkle':
      return { kind: 'poly', poly: sparklePoints(cx, cy, size, rotation) };
    case 'sparkleSmall':
      return { kind: 'poly', poly: sparklePoints(cx, cy, size * 0.6, rotation) };
    case 'crescent':
      return { kind: 'poly', poly: crescentPoints(cx, cy, size * 2.1, rand(0.35, 0.75), size * 0.42, rotation) };
    case 'circle':
    default:
      return { kind: 'circle', cx, cy, r: size };
  }
}

function geometryBBox(geo, halo) {
  if (geo.kind === 'circle') {
    return {
      minX: geo.cx - geo.r - halo, maxX: geo.cx + geo.r + halo,
      minY: geo.cy - geo.r - halo, maxY: geo.cy + geo.r + halo
    };
  }
  const b = bboxOfPoly(geo.poly);
  return { minX: b.minX - halo, maxX: b.maxX + halo, minY: b.minY - halo, maxY: b.maxY + halo };
}

function signedDistance(geo, x, y) {
  return geo.kind === 'circle'
    ? signedDistanceCircle(x, y, geo.cx, geo.cy, geo.r)
    : signedDistancePolygon(x, y, geo.poly);
}

function dotRadiusFor(d, halo, baseR) {
  const t = d / halo;
  if (t > 0.3) return baseR;
  const clamped = Math.max(-1, Math.min(0.3, t));
  const norm = (clamped + 1) / 1.3;
  const eased = norm * norm * (3 - 2 * norm);
  return baseR * eased;
}

function computeDots(geo, halo, spacing) {
  const bb = geometryBBox(geo, halo);
  const baseR = spacing * 0.46;
  const dots = [];
  let row = 0;
  for (let y = bb.minY; y <= bb.maxY; y += spacing * 0.87) {
    const offset = (row % 2 === 0) ? 0 : spacing / 2;
    for (let x = bb.minX + offset; x <= bb.maxX; x += spacing) {
      const d = signedDistance(geo, x, y);
      if (d > halo * 0.3) continue;
      if (d < -halo) continue;
      const r = dotRadiusFor(d, halo, baseR);
      if (r > spacing * 0.06) dots.push({ x, y, r });
    }
    row++;
  }
  return dots;
}

function coreOutline(geo, halo) {
  if (geo.kind === 'circle') {
    const r = Math.max(0, geo.r - halo * 0.55);
    return { kind: 'circle', cx: geo.cx, cy: geo.cy, r };
  }
  let cx = 0, cy = 0;
  for (const [x, y] of geo.poly) { cx += x; cy += y; }
  cx /= geo.poly.length; cy /= geo.poly.length;
  const inset = geo.poly.map(([x, y]) => {
    const dx = x - cx, dy = y - cy;
    const len = Math.hypot(dx, dy) || 1;
    const pull = Math.max(0, len - halo * 0.55) / len;
    return [cx + dx * pull, cy + dy * pull];
  });
  return { kind: 'poly', poly: inset };
}

const FOLDER_WORDS = ['Batch', 'Set', 'Drop', 'Series', 'Pack', 'Session', 'Mix'];

// Stock ratios contributors actually submit: 3:2 landscape, 2:3 portrait,
// 1:1 square — plus custom W x H. Preset dims are exact pixel sizes.
const RATIO_SIZES = {
  landscape: [3000, 2000],
  portrait: [2000, 3000],
  square: [2400, 2400],
};

function approxHalfExtent(type, size, halo) {
  switch (type) {
    case 'crescent': return size * 1.35 + halo;
    case 'circle': return size + halo;
    default: return size * 1.1 + halo;
  }
}

function bboxesOverlapRatio(a, b) {
  const ix = Math.max(0, Math.min(a.maxX, b.maxX) - Math.max(a.minX, b.minX));
  const iy = Math.max(0, Math.min(a.maxY, b.maxY) - Math.max(a.minY, b.minY));
  const interArea = ix * iy;
  const smaller = Math.min((a.maxX - a.minX) * (a.maxY - a.minY), (b.maxX - b.minX) * (b.maxY - b.minY));
  return smaller > 0 ? interArea / smaller : 0;
}

function layoutShapes(width, height, minCount, maxCount) {
  const count = randInt(minCount, maxCount);
  const typePool = shuffle(SHAPE_TYPES);
  const placed = [];
  const overlapAllowance = rand(0.08, 0.28);

  for (let i = 0; i < count; i++) {
    const type = typePool[i % typePool.length];
    const minDim = Math.min(width, height);
    let accepted = null;

    for (let attempt = 0; attempt < 45 && !accepted; attempt++) {
      let size = rand(minDim * 0.10, minDim * 0.30);
      const rotation = rand(0, Math.PI * 2);
      const halo = size * haloRatioFor(type);
      const halfExt = approxHalfExtent(type, size, halo);

      if (halfExt * 2 > Math.min(width, height) * 0.95) {
        size *= 0.6;
      }

      let cx = rand(0, width);
      let cy = rand(0, height);

      const geo0 = buildShapeGeometry(type, cx, cy, size, rotation);
      const bb0 = geometryBBox(geo0, halo);

      let dx = 0, dy = 0;
      if (bb0.minX < 0) dx = -bb0.minX;
      if (bb0.maxX > width) dx = Math.min(dx, width - bb0.maxX);
      if (bb0.minY < 0) dy = -bb0.minY;
      if (bb0.maxY > height) dy = Math.min(dy, height - bb0.maxY);
      cx += dx; cy += dy;

      const geo = buildShapeGeometry(type, cx, cy, size, rotation);
      const bb = geometryBBox(geo, halo);
      if (bb.minX < -0.01 || bb.minY < -0.01 || bb.maxX > width + 0.01 || bb.maxY > height + 0.01) continue;

      const overlapsTooMuch = placed.some(p => bboxesOverlapRatio(bb, p.bbox) > overlapAllowance);
      if (overlapsTooMuch) continue;

      accepted = { type, cx, cy, size, rotation, halo, bbox: bb };
    }

    if (accepted) placed.push(accepted);
  }
  return placed;
}

function buildPalette(n, bgHue, forcedHex) {
  if (forcedHex) return new Array(n).fill(forcedHex);
  const usedHues = [bgHue];
  const colors = [];
  for (let i = 0; i < n; i++) {
    const c = randomHslColor(usedHues);
    usedHues.push(c.h);
    colors.push(hslToHex(c.h, c.s, c.l));
  }
  return colors;
}

function drawShapeToCanvas(c, shape, spacingScale) {
  const geo = buildShapeGeometry(shape.type, shape.cx, shape.cy, shape.size, shape.rotation);
  const halo = shape.halo;
  const core = coreOutline(geo, halo);

  c.fillStyle = shape.color;

  c.beginPath();
  if (core.kind === 'circle') {
    c.arc(core.cx, core.cy, Math.max(core.r, 0), 0, Math.PI * 2);
  } else {
    core.poly.forEach(([x, y], i) => (i === 0 ? c.moveTo(x, y) : c.lineTo(x, y)));
    c.closePath();
  }
  c.fill();

  const spacing = Math.max(3.5, shape.size * 0.055) * spacingScale;
  const dots = computeDots(geo, halo, spacing);
  for (const d of dots) {
    c.beginPath();
    c.arc(d.x, d.y, d.r, 0, Math.PI * 2);
    c.fill();
  }
}

function renderDesign(c, design, transparentBg = false) {
  c.clearRect(0, 0, design.width, design.height);
  if (!transparentBg) {
    c.fillStyle = design.bg;
    c.fillRect(0, 0, design.width, design.height);
  }
  for (const shape of design.shapes) drawShapeToCanvas(c, shape, 1);
}

function svgPathFromPoly(poly) {
  return poly.map(([x, y], i) => (i === 0 ? 'M' : 'L') + x.toFixed(2) + ',' + y.toFixed(2)).join(' ') + ' Z';
}

function buildSVG(design) {
  const parts = [];
  parts.push('<?xml version="1.0" encoding="UTF-8" standalone="no"?>');
  parts.push('<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" version="1.1" width="' + design.width + '" height="' + design.height + '" viewBox="0 0 ' + design.width + ' ' + design.height + '">');
  parts.push('<title>Y2K Halftone Shapes</title>');
  parts.push('<rect x="0" y="0" width="' + design.width + '" height="' + design.height + '" fill="' + design.bg + '" fill-opacity="0"/>');

  for (const shape of design.shapes) {
    const geo = buildShapeGeometry(shape.type, shape.cx, shape.cy, shape.size, shape.rotation);
    const halo = shape.halo;
    const core = coreOutline(geo, halo);
    const spacing = Math.max(3.5, shape.size * 0.055);
    const dots = computeDots(geo, halo, spacing);

    parts.push('<g fill="' + shape.color + '">');
    if (core.kind === 'circle') {
      parts.push('<circle cx="' + core.cx.toFixed(2) + '" cy="' + core.cy.toFixed(2) + '" r="' + Math.max(core.r, 0).toFixed(2) + '"/>');
    } else {
      parts.push('<path d="' + svgPathFromPoly(core.poly) + '"/>');
    }
    const dotStrings = dots.map(d => '<circle cx="' + d.x.toFixed(2) + '" cy="' + d.y.toFixed(2) + '" r="' + d.r.toFixed(2) + '"/>');
    parts.push(dotStrings.join(''));
    parts.push('</g>');
  }

  parts.push('</svg>');
  return parts.join('\n');
}

export default function Y2KHalftone() {
  const designRef = useRef(null);
  const gRef = useRef(null);

  const [ratio, setRatio] = useState('landscape');
  const [width, setWidth] = useState('3000');
  const [height, setHeight] = useState('2000');
  const [lockBg, setLockBg] = useState(false);
  const [bgColor, setBgColor] = useState('#121214');
  const [lockShape, setLockShape] = useState(false);
  const [shapeColor, setShapeColor] = useState('#ffffff');
  const [minShapes, setMinShapes] = useState('3');
  const [maxShapes, setMaxShapes] = useState('6');

  const handleRatioChange = (v) => {
    setRatio(v);
    if (RATIO_SIZES[v]) { setWidth(String(RATIO_SIZES[v][0])); setHeight(String(RATIO_SIZES[v][1])); }
  };

  const g = useStockGenerator({
    fileBase: () => `y2k_halftone_${Date.now()}`,
    format: 'jpg',
    intervalMs: 2500,
    buildSvg: () => {
      const design = designRef.current;
      if (!design) return '';
      return buildSVG(design);
    },
    draw: useCallback((canvas) => {
      if (!canvas) return;

      // Fixed stock ratios: the canvas is exactly the declared ratio.
      const designWidth = ratio === 'custom'
        ? Math.min(3000, Math.max(200, parseInt(width, 10) || 3000))
        : RATIO_SIZES[ratio][0];
      const designHeight = ratio === 'custom'
        ? Math.min(3000, Math.max(200, parseInt(height, 10) || 2000))
        : RATIO_SIZES[ratio][1];

      let bgHex, bgHue;
      if (lockBg) {
        bgHex = bgColor;
        bgHue = 0;
      } else {
        const isDark = Math.random() < 0.65;
        const bg = randomHslColor([]);
        bgHex = hslToHex(bg.h, isDark ? randInt(15, 35) : randInt(70, 92), isDark ? randInt(6, 16) : randInt(85, 95));
        bgHue = bg.h;
        setBgColor(bgHex);
      }

      const mn = Math.max(1, parseInt(minShapes, 10) || 3);
      const mx = Math.max(mn, parseInt(maxShapes, 10) || 6);
      const shapes = layoutShapes(designWidth, designHeight, mn, mx);

      const forcedColor = lockShape ? shapeColor : null;
      const palette = buildPalette(shapes.length, bgHue, forcedColor);
      shapes.forEach((s, i) => { s.color = palette[i]; });
      if (!forcedColor && palette[0]) setShapeColor(palette[0]);

      const design = { width: designWidth, height: designHeight, bg: bgHex, shapes };
      designRef.current = design;

      canvas.width = designWidth;
      canvas.height = designHeight;
      const ctx = canvas.getContext('2d');
      const resolved = gRef.current ? gRef.current.format : 'random';
      renderDesign(ctx, design, resolved === 'png');
    }, [ratio, width, height, lockBg, bgColor, lockShape, shapeColor, minShapes, maxShapes]),
  });

  gRef.current = g;

  return (
    <ToolPanel
      engine={g}
      icon={Shapes}
      title="Y2K Halftone Shape Generator"
      subtitle="Retro halftone dot-fringe shapes on bold backgrounds"
      accent="from-fuchsia-500 to-purple-600"
    >
      <Section icon={Ruler} title="Canvas Size">
        <SelectField label="Ratio" value={ratio} onChange={handleRatioChange} options={['landscape', 'portrait', 'square', 'custom']} />
        <NumberField label="Width (px)" value={width} onChange={setWidth} min={200} max={3000} disabled={ratio !== 'custom'} />
        <NumberField label="Height (px)" value={height} onChange={setHeight} min={200} max={3000} disabled={ratio !== 'custom'} />
      </Section>

      <Section icon={Palette} title="Colors">
        <Toggle checked={lockBg} onChange={setLockBg} label="Lock background" />
        <ColorField label="Background" value={bgColor} onChange={setBgColor} disabled={!lockBg} />
        <Toggle checked={lockShape} onChange={setLockShape} label="Lock shape color" />
        <ColorField label="Shape color" value={shapeColor} onChange={setShapeColor} disabled={!lockShape} />
      </Section>

      <Section icon={Shapes} title="Shape Count">
        <NumberField label="Min" value={minShapes} onChange={setMinShapes} min={1} max={30} />
        <NumberField label="Max" value={maxShapes} onChange={setMaxShapes} min={1} max={30} />
      </Section>

      <Section icon={Download} title="Format">
        <SelectField label="Format" value={g.format} onChange={g.setFormat} options={['jpg', 'png', 'svg']} />
      </Section>
    </ToolPanel>
  );
}
