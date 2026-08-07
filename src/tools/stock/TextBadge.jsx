/* eslint-disable */

import React, { useRef, useState, useEffect, useCallback } from 'react';
import { Tag, Download, Square, PenLine } from 'lucide-react';
import ToolPanel from './ToolPanel';
import { downloadCanvas, hexToRgb } from './utils';

function clamp(v, min, max) { return Math.max(min, Math.min(max, v)); }
function pick(arr) { return arr[Math.floor(Math.random() * arr.length)]; }

const SIZE_PRESETS = [[2400, 1800], [3000, 2000], [3200, 2400], [3600, 2400], [4000, 3000], [4200, 2800], [4800, 3200], [5200, 3600], [3000, 4000]];

const BADGE_COLOR_PALETTES = [
  { fill1: '#ffffff', fill2: '#f7f7f7', stroke1: '#ff3232', stroke2: '#9b1010', text1: '#ff5d5d', text2: '#900000', bg: '#dfe3d8' },
  { fill1: '#fff9ef', fill2: '#fff2d8', stroke1: '#f08a00', stroke2: '#9a4700', text1: '#ffbf3a', text2: '#ba4b00', bg: '#e4e2da' },
  { fill1: '#f7fbff', fill2: '#eaf4ff', stroke1: '#1c7dff', stroke2: '#103d8f', text1: '#61b5ff', text2: '#1948a8', bg: '#d8dde2' },
  { fill1: '#f8fff8', fill2: '#ebffee', stroke1: '#00a35a', stroke2: '#0b5d3c', text1: '#56dc85', text2: '#117544', bg: '#dde4db' },
  { fill1: '#fff7fb', fill2: '#ffe8f3', stroke1: '#e83e8c', stroke2: '#8a1e56', text1: '#ff73bc', text2: '#ac2b6f', bg: '#e2dbe0' },
  { fill1: '#fff8ff', fill2: '#f2e8ff', stroke1: '#8856f7', stroke2: '#4e2b99', text1: '#b388ff', text2: '#6433cc', bg: '#dbd9e5' },
  { fill1: '#fbfffb', fill2: '#f0fff5', stroke1: '#00a9a5', stroke2: '#0f5f68', text1: '#54ddd1', text2: '#1c8184', bg: '#dae3e0' },
  { fill1: '#fffdf5', fill2: '#fff3bc', stroke1: '#d9aa00', stroke2: '#8d6400', text1: '#ffe66b', text2: '#bd8600', bg: '#e7e3d1' },
  { fill1: '#fff8f6', fill2: '#ffe1d7', stroke1: '#ff6f47', stroke2: '#a93b20', text1: '#ff9d7d', text2: '#bd4628', bg: '#e8dfda' },
  { fill1: '#f7f7f7', fill2: '#e8e8e8', stroke1: '#404040', stroke2: '#111111', text1: '#9d9d9d', text2: '#3a3a3a', bg: '#dddddd' }
];

const BADGE_BASE_SHAPES = [
  'rounded-rect', 'skew-rect', 'ticket', 'oval', 'pill', 'hexagon', 'octagon', 'diamond', 'starburst', 'seal', 'notched-banner', 'ribbon', 'tab-tag', 'parallelogram', 'cloud', 'arch-label', 'clip-corner', 'double-notch', 'pointer-tag', 'frame-plate',
  'shield', 'burst-ribbon', 'flag-tag', 'capsule-notch', 'ticket-wave', 'angled-plate'
];
const BADGE_BORDER_STYLES = ['double', 'inner', 'stamp', 'offset', 'seal', 'corner'];
const BADGE_TILTS = [-16, -11, -8, -4, 0, 4, 8, 11, 16];

function buildBadgeFamilyLibrary() {
  const arr = []; let id = 1;
  for (const shape of BADGE_BASE_SHAPES)
    for (const border of BADGE_BORDER_STYLES)
      for (const tilt of BADGE_TILTS)
        arr.push({ id: id++, shape, border, tilt, label: shape + ' • ' + border + ' • ' + tilt + 'deg' });
  return arr;
}
const BADGE_FAMILY_LIBRARY = buildBadgeFamilyLibrary();

function rgbCss(c, a = 1) { return 'rgba(' + Math.round(c.r) + ',' + Math.round(c.g) + ',' + Math.round(c.b) + ',' + a + ')'; }

function getBadgeFont(text) {
  const len = text.length;
  if (len <= 10) return { size: 0.22 };
  if (len <= 18) return { size: 0.18 };
  if (len <= 28) return { size: 0.15 };
  return { size: 0.12 };
}

function wrapBadgeText(ctx, text, maxWidth) {
  const words = text.split(/\s+/).filter(Boolean);
  if (words.length <= 1) return [text];
  const lines = [];
  let line = '';
  for (const word of words) {
    const test = line ? line + ' ' + word : word;
    if (ctx.measureText(test).width > maxWidth && line) { lines.push(line); line = word; }
    else line = test;
  }
  if (line) lines.push(line);
  return lines.slice(0, 3);
}

function roundRectPath(ctx, x, y, w, h, r) {
  const rr = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rr, y);
  ctx.arcTo(x + w, y, x + w, y + h, rr);
  ctx.arcTo(x + w, y + h, x, y + h, rr);
  ctx.arcTo(x, y + h, x, y, rr);
  ctx.arcTo(x, y, x + w, y, rr);
  ctx.closePath();
}

function burstPath(ctx, x, y, w, h, points = 14, inner = 0.78) {
  const cx = x + w / 2, cy = y + h / 2, outer = Math.min(w, h) / 2, innerR = outer * inner;
  ctx.beginPath();
  for (let i = 0; i < points * 2; i++) {
    const ang = -Math.PI / 2 + i * Math.PI / points;
    const r = i % 2 === 0 ? outer : innerR;
    const px = cx + Math.cos(ang) * r, py = cy + Math.sin(ang) * r;
    if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
  }
  ctx.closePath();
}

function polygonPath(ctx, pts) {
  ctx.beginPath();
  pts.forEach((p, i) => { if (i === 0) ctx.moveTo(p[0], p[1]); else ctx.lineTo(p[0], p[1]); });
  ctx.closePath();
}

function cloudPath(ctx, x, y, w, h) {
  const bumps = 6;
  const step = w / bumps;
  ctx.beginPath();
  ctx.moveTo(x + step * 0.3, y + h * 0.75);
  for (let i = 0; i < bumps; i++) {
    const bx = x + i * step;
    ctx.bezierCurveTo(bx + step * 0.1, y + h * 0.2, bx + step * 0.5, y, bx + step * 0.8, y + h * 0.38);
  }
  ctx.bezierCurveTo(x + w, y + h * 0.8, x + w * 0.72, y + h, x + w * 0.48, y + h * 0.9);
  ctx.bezierCurveTo(x + w * 0.25, y + h, x, y + h * 0.86, x + step * 0.3, y + h * 0.75);
  ctx.closePath();
}

function archLabelPath(ctx, x, y, w, h) {
  ctx.beginPath();
  ctx.moveTo(x + w * 0.14, y + h);
  ctx.lineTo(x + w * 0.14, y + h * 0.36);
  ctx.quadraticCurveTo(x + w * 0.5, y - h * 0.06, x + w * 0.86, y + h * 0.36);
  ctx.lineTo(x + w * 0.86, y + h);
  ctx.closePath();
}

function ribbonPath(ctx, x, y, w, h) {
  polygonPath(ctx, [[x + w * 0.06, y + h * 0.18], [x + w * 0.94, y + h * 0.06], [x + w * 0.86, y + h * 0.48], [x + w * 0.95, y + h * 0.82], [x + w * 0.08, y + h * 0.94], [x + w * 0.16, y + h * 0.54]]);
}

function shieldPath(ctx, x, y, w, h) {
  polygonPath(ctx, [[x + w * 0.16, y + h * 0.04], [x + w * 0.84, y + h * 0.04], [x + w * 0.94, y + h * 0.22], [x + w * 0.86, y + h * 0.72], [x + w * 0.5, y + h], [x + w * 0.14, y + h * 0.72], [x + w * 0.06, y + h * 0.22]]);
}

function burstRibbonPath(ctx, x, y, w, h) {
  polygonPath(ctx, [[x + w * 0.12, y + h * 0.18], [x + w * 0.28, y], [x + w * 0.52, y + h * 0.12], [x + w * 0.72, y], [x + w * 0.88, y + h * 0.18], [x + w * 0.78, y + h * 0.48], [x + w * 0.95, y + h * 0.74], [x + w * 0.74, y + h * 0.84], [x + w * 0.62, y + h], [x + w * 0.38, y + h], [x + w * 0.26, y + h * 0.84], [x + w * 0.05, y + h * 0.74], [x + w * 0.22, y + h * 0.48]]);
}

function flagTagPath(ctx, x, y, w, h) {
  polygonPath(ctx, [[x + w * 0.08, y], [x + w * 0.88, y], [x + w * 0.78, y + h * 0.34], [x + w * 0.96, y + h * 0.5], [x + w * 0.78, y + h * 0.66], [x + w * 0.88, y + h], [x + w * 0.08, y + h], [x, y + h * 0.5]]);
}

function capsuleNotchPath(ctx, x, y, w, h) {
  polygonPath(ctx, [[x + w * 0.12, y], [x + w * 0.82, y], [x + w, y + h * 0.5], [x + w * 0.82, y + h], [x + w * 0.12, y + h], [x, y + h * 0.76], [x + w * 0.08, y + h * 0.5], [x, y + h * 0.24]]);
}

function ticketWavePath(ctx, x, y, w, h) {
  polygonPath(ctx, [[x + w * 0.1, y + h * 0.02], [x + w * 0.5, y], [x + w * 0.9, y + h * 0.02], [x + w, y + h * 0.24], [x + w * 0.94, y + h * 0.5], [x + w, y + h * 0.76], [x + w * 0.9, y + h * 0.98], [x + w * 0.5, y + h], [x + w * 0.1, y + h * 0.98], [x, y + h * 0.76], [x + w * 0.06, y + h * 0.5], [x, y + h * 0.24]]);
}

function angledPlatePath(ctx, x, y, w, h) {
  polygonPath(ctx, [[x + w * 0.16, y], [x + w * 0.94, y + h * 0.08], [x + w * 0.84, y + h], [x + w * 0.06, y + h * 0.92]]);
}

function badgeShapePath(ctx, spec, x, y, w, h) {
  switch (spec.shape) {
    case 'rounded-rect': roundRectPath(ctx, x, y, w, h, Math.min(w, h) * 0.16); break;
    case 'skew-rect': polygonPath(ctx, [[x + w * 0.08, y], [x + w, y], [x + w * 0.92, y + h], [x, y + h]]); break;
    case 'ticket': polygonPath(ctx, [[x + w * 0.08, y], [x + w * 0.92, y], [x + w, y + h * 0.18], [x + w, y + h * 0.82], [x + w * 0.92, y + h], [x + w * 0.08, y + h], [x, y + h * 0.82], [x, y + h * 0.18]]); break;
    case 'oval': ctx.beginPath(); ctx.ellipse(x + w / 2, y + h / 2, w / 2, h / 2, 0, 0, Math.PI * 2); ctx.closePath(); break;
    case 'pill': roundRectPath(ctx, x, y, w, h, h / 2); break;
    case 'hexagon': polygonPath(ctx, [[x + w * 0.18, y], [x + w * 0.82, y], [x + w, y + h * 0.5], [x + w * 0.82, y + h], [x + w * 0.18, y + h], [x, y + h * 0.5]]); break;
    case 'octagon': polygonPath(ctx, [[x + w * 0.18, y], [x + w * 0.82, y], [x + w, y + h * 0.18], [x + w, y + h * 0.82], [x + w * 0.82, y + h], [x + w * 0.18, y + h], [x, y + h * 0.82], [x, y + h * 0.18]]); break;
    case 'diamond': polygonPath(ctx, [[x + w * 0.5, y], [x + w, y + h * 0.5], [x + w * 0.5, y + h], [x, y + h * 0.5]]); break;
    case 'starburst': burstPath(ctx, x, y, w, h, 12, 0.78); break;
    case 'seal': burstPath(ctx, x, y, w, h, 18, 0.84); break;
    case 'notched-banner': polygonPath(ctx, [[x + w * 0.06, y + h * 0.14], [x + w * 0.94, y], [x + w * 0.84, y + h * 0.44], [x + w, y + h * 0.5], [x + w * 0.84, y + h * 0.56], [x + w * 0.94, y + h], [x + w * 0.06, y + h * 0.86], [x + w * 0.12, y + h * 0.5]]); break;
    case 'ribbon': ribbonPath(ctx, x, y, w, h); break;
    case 'tab-tag': polygonPath(ctx, [[x + w * 0.14, y], [x + w * 0.92, y], [x + w, y + h * 0.5], [x + w * 0.92, y + h], [x + w * 0.14, y + h], [x, y + h * 0.5]]); break;
    case 'parallelogram': polygonPath(ctx, [[x + w * 0.14, y], [x + w, y], [x + w * 0.86, y + h], [x, y + h]]); break;
    case 'cloud': cloudPath(ctx, x, y, w, h); break;
    case 'arch-label': archLabelPath(ctx, x, y, w, h); break;
    case 'clip-corner': polygonPath(ctx, [[x + w * 0.12, y], [x + w * 0.82, y], [x + w, y + h * 0.18], [x + w, y + h * 0.88], [x + w * 0.88, y + h], [x + w * 0.18, y + h], [x, y + h * 0.82], [x, y + h * 0.12]]); break;
    case 'double-notch': polygonPath(ctx, [[x + w * 0.1, y], [x + w * 0.9, y], [x + w, y + h * 0.18], [x + w * 0.9, y + h * 0.5], [x + w, y + h * 0.82], [x + w * 0.9, y + h], [x + w * 0.1, y + h], [x, y + h * 0.82], [x + w * 0.1, y + h * 0.5], [x, y + h * 0.18]]); break;
    case 'pointer-tag': polygonPath(ctx, [[x + w * 0.08, y], [x + w * 0.82, y], [x + w, y + h * 0.5], [x + w * 0.82, y + h], [x + w * 0.08, y + h], [x, y + h * 0.5]]); break;
    case 'frame-plate': polygonPath(ctx, [[x + w * 0.08, y + h * 0.12], [x + w * 0.2, y], [x + w * 0.8, y], [x + w * 0.92, y + h * 0.12], [x + w * 0.92, y + h * 0.88], [x + w * 0.8, y + h], [x + w * 0.2, y + h], [x + w * 0.08, y + h * 0.88]]); break;
    case 'shield': shieldPath(ctx, x, y, w, h); break;
    case 'burst-ribbon': burstRibbonPath(ctx, x, y, w, h); break;
    case 'flag-tag': flagTagPath(ctx, x, y, w, h); break;
    case 'capsule-notch': capsuleNotchPath(ctx, x, y, w, h); break;
    case 'ticket-wave': ticketWavePath(ctx, x, y, w, h); break;
    case 'angled-plate': angledPlatePath(ctx, x, y, w, h); break;
    default: roundRectPath(ctx, x, y, w, h, Math.min(w, h) * 0.14);
  }
}

function noiseValue(x, y, seed) {
  let n = (x * 374761393 + y * 668265263 + seed * 1442695041) | 0;
  n = (n ^ (n >>> 13)) * 1274126177;
  n ^= n >>> 16;
  return ((n >>> 0) / 4294967295) * 2 - 1;
}

function drawPaperTexture(ctx, w, h, seed) {
  const tile = document.createElement('canvas');
  tile.width = 96; tile.height = 96;
  const tctx = tile.getContext('2d');
  const img = tctx.createImageData(96, 96);
  const data = img.data;
  for (let y = 0; y < 96; y++) for (let x = 0; x < 96; x++) {
    const i = (y * 96 + x) * 4;
    const n = noiseValue(x, y, seed);
    const v = 248 + n * 10;
    data[i] = data[i + 1] = data[i + 2] = clamp(v, 0, 255);
    data[i + 3] = 18;
  }
  tctx.putImageData(img, 0, 0);
  ctx.save();
  ctx.globalCompositeOperation = 'multiply';
  ctx.fillStyle = ctx.createPattern(tile, 'repeat');
  ctx.fillRect(0, 0, w, h);
  ctx.restore();
}

function renderSpecToCanvas(spec, targetW, targetH) {
  const canvas = document.createElement('canvas');
  canvas.width = targetW; canvas.height = targetH;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = rgbCss(spec.bg);
  ctx.fillRect(0, 0, targetW, targetH);
  drawPaperTexture(ctx, targetW, targetH, spec.paperSeed);

  const centerX = targetW * 0.5, centerY = targetH * 0.5;
  const badgeW = targetW * 0.74, badgeH = targetH * 0.34;
  const x = centerX - badgeW / 2, y = centerY - badgeH / 2;

  ctx.save();
  ctx.translate(centerX, centerY);
  ctx.rotate(spec.tilt * Math.PI / 180);
  ctx.translate(-centerX, -centerY);
  ctx.shadowColor = 'rgba(0,0,0,.18)';
  ctx.shadowBlur = Math.max(8, Math.min(targetW, targetH) * 0.012);
  ctx.shadowOffsetY = Math.max(4, Math.min(targetW, targetH) * 0.006);

  badgeShapePath(ctx, spec, x, y, badgeW, badgeH);
  const fillGrad = ctx.createLinearGradient(x, y, x + badgeW, y + badgeH);
  fillGrad.addColorStop(0, rgbCss(spec.fill1)); fillGrad.addColorStop(1, rgbCss(spec.fill2));
  ctx.fillStyle = fillGrad; ctx.fill();
  ctx.shadowColor = 'transparent';

  badgeShapePath(ctx, spec, x, y, badgeW, badgeH);
  const borderGrad = ctx.createLinearGradient(x, y, x + badgeW, y);
  borderGrad.addColorStop(0, rgbCss(spec.stroke1)); borderGrad.addColorStop(1, rgbCss(spec.stroke2));
  ctx.strokeStyle = borderGrad;
  ctx.lineWidth = Math.max(8, Math.min(targetW, targetH) * spec.borderWidth);
  ctx.stroke();

  const inset = Math.max(18, Math.min(targetW, targetH) * 0.03);
  badgeShapePath(ctx, spec, x + inset, y + inset, badgeW - inset * 2, badgeH - inset * 2);
  const innerGrad = ctx.createLinearGradient(x, y, x + badgeW, y + badgeH);
  innerGrad.addColorStop(0, rgbCss(spec.stroke2)); innerGrad.addColorStop(1, rgbCss(spec.stroke1));
  ctx.strokeStyle = innerGrad;
  ctx.lineWidth = Math.max(3, Math.min(targetW, targetH) * spec.secondaryBorderWidth);
  if (spec.border === 'stamp') ctx.setLineDash([18, 10]);
  if (spec.border === 'corner') ctx.setLineDash([28, 14, 6, 14]);
  ctx.stroke();
  ctx.setLineDash([]);

  if (spec.border === 'offset') {
    badgeShapePath(ctx, spec, x + inset * 0.55, y + inset * 0.55, badgeW - inset * 1.1, badgeH - inset * 1.1);
    ctx.strokeStyle = 'rgba(255,255,255,.7)';
    ctx.lineWidth = Math.max(2, Math.min(targetW, targetH) * 0.0028);
    ctx.stroke();
  }
  if (spec.border === 'seal') {
    const sealY = y + badgeH * 0.5;
    const sealX = x + badgeW * 0.1;
    ctx.fillStyle = rgbCss(spec.stroke1, 0.12);
    ctx.beginPath();
    ctx.arc(sealX, sealY, badgeH * 0.08, 0, Math.PI * 2);
    ctx.fill();
  }

  const font = getBadgeFont(spec.text);
  ctx.font = '900 italic ' + Math.floor(badgeH * font.size) + 'px Arial Black, Segoe UI, sans-serif';
  const lines = wrapBadgeText(ctx, spec.text, badgeW * 0.78);
  const lineHeight = badgeH * 0.18;
  const textBlockY = centerY - ((lines.length - 1) * lineHeight) / 2;

  const textGrad = ctx.createLinearGradient(x, y, x + badgeW, y + badgeH);
  textGrad.addColorStop(0, rgbCss(spec.text1)); textGrad.addColorStop(1, rgbCss(spec.text2));
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = textGrad;
  ctx.strokeStyle = 'rgba(255,255,255,.9)';
  ctx.lineWidth = Math.max(1.5, badgeH * 0.012);
  ctx.lineJoin = 'round';
  ctx.translate(centerX, centerY);
  ctx.rotate(spec.textAngle * Math.PI / 180);
  ctx.translate(-centerX, -centerY);
  lines.forEach((line, idx) => {
    const yy = textBlockY + idx * lineHeight;
    ctx.strokeText(line, centerX, yy);
    ctx.fillText(line, centerX, yy);
  });
  ctx.restore();
  return canvas;
}

const inputCls = 'w-full rounded-lg bg-gray-50 dark:bg-gray-800/60 border border-gray-200 dark:border-gray-700 px-2 py-1.5 text-xs text-gray-800 dark:text-gray-200 focus:outline-none focus:border-violet-400 disabled:opacity-40 disabled:cursor-not-allowed';

function Section({ title, children }) {
  return (
    <div className="pb-4 border-b border-gray-100 dark:border-gray-800 last:border-0 last:pb-0">
      <div className="flex items-center gap-1.5 text-[10px] font-bold text-green-500 uppercase tracking-[0.15em] mb-3">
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
      <span className={'relative inline-flex h-5 w-9 items-center rounded-full transition-colors ' + (checked ? 'bg-green-500' : 'bg-gray-300 dark:bg-gray-700')}>
        <span className={'inline-block h-4 w-4 transform rounded-full bg-white transition-transform ' + (checked ? 'translate-x-4' : 'translate-x-0.5')} />
      </span>
    </button>
  );
}

export default function TextBadge() {
  const canvasRef = useRef(null);
  const latestRef = useRef(() => {});
  const specRef = useRef(null);

  const [text, setText] = useState('BEST DEAL');
  const [randomShapes, setRandomShapes] = useState(true);
  const [familyIndex, setFamilyIndex] = useState('1');
  const [randomColors, setRandomColors] = useState(true);
  const [fill1, setFill1] = useState('#fff4f4');
  const [fill2, setFill2] = useState('#ffffff');
  const [stroke1, setStroke1] = useState('#ff2e2e');
  const [stroke2, setStroke2] = useState('#921818');
  const [text1, setText1] = useState('#ff4f4f');
  const [text2, setText2] = useState('#980000');
  const [wg, setWg] = useState('#dfe3d8');
  const [randomSize, setRandomSize] = useState(true);
  const [width, setWidth] = useState('3200');
  const [height, setHeight] = useState('2400');
  const [format, setFormat] = useState('png');
  const [auto, setAuto] = useState(false);
  const [intervalMs, setIntervalMs] = useState('4000');
  const [info, setInfo] = useState('');

  const buildSpec = useCallback(() => {
    const family = randomShapes
      ? pick(BADGE_FAMILY_LIBRARY)
      : BADGE_FAMILY_LIBRARY[clamp(parseInt(familyIndex, 10) || 1, 1, BADGE_FAMILY_LIBRARY.length) - 1];
    let w, h;
    if (randomSize) {
      const p = pick(SIZE_PRESETS);
      w = clamp(Math.round(p[0] * (0.9 + Math.random() * 0.2)), 800, 8000);
      h = clamp(Math.round(p[1] * (0.9 + Math.random() * 0.2)), 800, 8000);
    } else {
      w = clamp(parseInt(width, 10) || 3200, 512, 8000);
      h = clamp(parseInt(height, 10) || 2400, 512, 8000);
    }
    let palette;
    if (randomColors) {
      palette = pick(BADGE_COLOR_PALETTES);
    } else {
      palette = { fill1, fill2, stroke1, stroke2, text1, text2, bg: wg };
    }
    const seed = Math.floor(Math.random() * 1e9);
    return {
      text: text || 'BEST DEAL',
      shape: family.shape, border: family.border, tilt: family.tilt,
      bg: hexToRgb(palette.bg), fill1: hexToRgb(palette.fill1), fill2: hexToRgb(palette.fill2),
      stroke1: hexToRgb(palette.stroke1), stroke2: hexToRgb(palette.stroke2),
      text1: hexToRgb(palette.text1), text2: hexToRgb(palette.text2),
      borderWidth: 0.010 + Math.random() * 0.008,
      secondaryBorderWidth: 0.003 + Math.random() * 0.004,
      textAngle: family.tilt + (Math.random() - 0.5) * 2,
      paperSeed: seed,
      width: w, height: h
    };
  }, [text, randomShapes, familyIndex, randomColors, fill1, fill2, stroke1, stroke2, text1, text2, wg, randomSize, width, height]);

  const generate = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const spec = buildSpec();
    specRef.current = spec;
    const src = renderSpecToCanvas(spec, spec.width, spec.height);
    canvas.width = src.width;
    canvas.height = src.height;
    const ctx = canvas.getContext('2d');
    ctx.drawImage(src, 0, 0);
    setInfo(spec.width + ' × ' + spec.height + 'px · ' + spec.shape + ' · ' + spec.border + ' · ' + spec.tilt + 'deg');
  }, [buildSpec]);

  latestRef.current = generate;

  useEffect(() => {
    latestRef.current();
  }, []);

  useEffect(() => {
    if (!auto) return;
    const id = setInterval(() => latestRef.current(), parseInt(intervalMs, 10) || 4000);
    return () => clearInterval(id);
  }, [auto, intervalMs]);

  function download() {
    const canvas = canvasRef.current;
    const spec = specRef.current;
    if (!canvas || !spec) return;
    const ext = format === 'jpg' ? 'jpg' : format === 'svg' ? 'svg' : 'png';
    const stamp = new Date().toISOString().replace(/[:.]/g, '-');
    const fname = 'text-badge-label-' + stamp + '.' + ext;
    downloadCanvas(canvas, fname, format);
  }

  const numField = (label, value, onChange) => (
    <label className="flex items-center justify-between gap-2">
      <span className="text-[11px] text-gray-600 dark:text-gray-300">{label}</span>
      <input type="number" value={value} onChange={(e) => onChange(e.target.value)} disabled={randomSize} className={inputCls + ' w-24'} />
    </label>
  );

  const colorField = (label, value, onChange) => (
    <label className="flex items-center justify-between gap-2">
      <span className="text-[11px] text-gray-600 dark:text-gray-300">{label}</span>
      <input type="color" value={value} onChange={(e) => onChange(e.target.value)} disabled={randomColors} className="h-8 w-14 rounded border border-gray-200 dark:border-gray-700 bg-transparent cursor-pointer" />
    </label>
  );

  return (
    <ToolPanel
      icon={Tag}
      title="Text Badge Label Generator"
      subtitle="Premium editable badge labels with paper texture"
      accent="from-red-400 to-rose-600"
    >
      <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_340px] gap-5">
        <div className="min-w-0">
          <div className="rounded-2xl overflow-hidden border border-gray-200 dark:border-gray-800 bg-gray-50 dark:bg-gray-800/40 mb-3">
            <canvas ref={canvasRef} style={{ width: '100%', height: 'auto', borderRadius: '0.75rem' }} className="block" />
          </div>
          <div className="flex flex-wrap items-center gap-2 mb-3">
            <button onClick={() => generate()} className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl text-xs font-bold uppercase tracking-wider bg-gradient-to-r from-green-400 to-emerald-600 text-white shadow-md hover:opacity-90 transition-opacity">
              <Tag size={14} /> Generate
            </button>
            <button onClick={() => setAuto(a => !a)} className={'inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl text-xs font-bold uppercase tracking-wider border transition-colors ' + (auto ? 'border-red-300 dark:border-red-800 text-red-500 bg-red-50 dark:bg-red-900/10' : 'border-gray-200 dark:border-gray-700 text-gray-700 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-gray-800')}>
              {auto ? <Square size={13} /> : <PenLine size={13} />} Auto
            </button>
            <button onClick={download} className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl text-xs font-bold uppercase tracking-wider bg-gradient-to-r from-violet-500 to-purple-500 text-white shadow-md hover:opacity-90 transition-opacity">
              <Download size={14} /> Download
            </button>
          </div>
          {info && <p className="text-[10px] text-gray-500 dark:text-gray-400">{info}</p>}
        </div>

        <aside className="bg-white dark:bg-gray-900 rounded-2xl border border-gray-200 dark:border-gray-800 p-4 md:p-5 h-fit lg:sticky lg:top-[72px] space-y-4">
          <Section title="Text">
            <textarea value={text} onChange={(e) => setText(e.target.value)} rows={2} placeholder="BEST DEAL" className={inputCls + ' resize-none'} />
            <p className="text-[10px] text-gray-400 dark:text-gray-500">Your text keeps its original letter case.</p>
          </Section>
          <Section title="Shape">
            <Toggle checked={randomShapes} onChange={setRandomShapes} label="Randomly mix all shapes" />
            {numField('Shape family ID', familyIndex, setFamilyIndex)}
          </Section>
          <Section title="Colors">
            <Toggle checked={randomColors} onChange={setRandomColors} label="Random colors & gradient text" />
            {colorField('Fill 1', fill1, setFill1)}
            {colorField('Fill 2', fill2, setFill2)}
            {colorField('Border 1', stroke1, setStroke1)}
            {colorField('Border 2', stroke2, setStroke2)}
            {colorField('Text 1', text1, setText1)}
            {colorField('Text 2', text2, setText2)}
            {colorField('Background', wg, setWg)}
          </Section>
          <Section title="Artboard Size">
            <Toggle checked={randomSize} onChange={setRandomSize} label="Random width & height" />
            {numField('Width', width, setWidth)}
            {numField('Height', height, setHeight)}
          </Section>
          <Section title="Output">
            <label className="flex items-center justify-between gap-2">
              <span className="text-[11px] text-gray-600 dark:text-gray-300">Format</span>
              <select value={format} onChange={(e) => setFormat(e.target.value)} className={inputCls + ' w-28'}>
                <option value="png">PNG</option>
                <option value="jpg">JPG</option>
                <option value="svg">SVG</option>
              </select>
            </label>
          </Section>
          <Section title="Auto Generate">
            <Toggle checked={auto} onChange={setAuto} label="Auto-generate loop" />
            <label className="flex items-center justify-between gap-2">
              <span className="text-[11px] text-gray-600 dark:text-gray-300">Speed</span>
              <select value={intervalMs} onChange={(e) => setIntervalMs(e.target.value)} className={inputCls + ' w-28'}>
                <option value="2000">Fast (2s)</option>
                <option value="4000">Normal (4s)</option>
                <option value="8000">Slow (8s)</option>
              </select>
            </label>
          </Section>
        </aside>
      </div>
    </ToolPanel>
  );
}
