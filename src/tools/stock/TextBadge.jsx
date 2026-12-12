/* eslint-disable */

import React, { useRef, useState, useCallback } from 'react';
import { Tag, Type, Shapes, Palette, Ruler, Image as ImageIcon, Timer } from 'lucide-react';
import ToolPanel, { Section, Toggle, ColorField, NumberField, SelectField, RatioSizeFields } from './ToolPanel';
import { useStockGenerator, pick, hexToRgb, RATIO_SIZES, resolveRatioSize, DEFAULT_W, DEFAULT_H } from './utils';
import { VectorRecorder } from './vectorRecorder.js';

function clamp(v, min, max) { return Math.max(min, Math.min(max, v)); }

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

// Usable text box for a badge shape, in px, before the text rotation.
// Round burst shapes must fit the inscribed circle (their inner radius is
// the binding width); wide shapes use the badge width with a shape margin.
function badgeTextAvail(shape, badgeW, badgeH) {
  const minSide = Math.min(badgeW, badgeH);
  if (shape === 'starburst') { const d = minSide * 0.78; return { w: d * 0.85, h: d * 0.85 }; }
  if (shape === 'seal') { const d = minSide * 0.84; return { w: d * 0.85, h: d * 0.85 }; }
  if (shape === 'diamond') return { w: badgeW * 0.60, h: badgeH * 0.72 };
  if (shape === 'oval') return { w: badgeW * 0.72, h: badgeH * 0.78 };
  return { w: badgeW * 0.78, h: badgeH * 0.80 };
}

// Containment ratio of a point (dx, dy from the badge centre) inside a
// badge shape: 1.0 = exactly on the outline, < 1 = inside. Round burst
// shapes bind on the inscribed circle, diamond on its taper, oval on its
// ellipse, the rest on the badge box.
function badgeTextContainRatio(shape, dx, dy, badgeW, badgeH) {
  const hw = badgeW / 2, hh = badgeH / 2;
  if (shape === 'starburst') return Math.hypot(dx, dy) / (Math.min(badgeW, badgeH) / 2 * 0.78);
  if (shape === 'seal') return Math.hypot(dx, dy) / (Math.min(badgeW, badgeH) / 2 * 0.84);
  if (shape === 'diamond') return Math.abs(dx) / hw + Math.abs(dy) / hh;
  if (shape === 'oval') return Math.hypot(dx / hw, dy / hh);
  return Math.max(Math.abs(dx) / hw, Math.abs(dy) / hh);
}

// Measure the rendered text against the badge and shrink the font until
// the rotated text block's actual corners sit inside the shape with
// margin. Measured widths (not a tuned constant) drive the scale, so it
// holds for any font and any badge shape. Returns the font size and the
// wrapped lines.
function fitBadgeText(ctx, spec, badgeW, badgeH) {
  const avail = badgeTextAvail(spec.shape, badgeW, badgeH);
  const angle = (spec.textAngle || 0) * Math.PI / 180;
  const cos = Math.cos(angle), sin = Math.sin(angle);
  const lineHeight = badgeH * 0.18;
  const MARGIN = 0.92;
  let fontSize = Math.floor(badgeH * getBadgeFont(spec.text).size);
  let lines = [];
  for (let i = 0; i < 8; i++) {
    ctx.font = '900 italic ' + fontSize + 'px Arial Black, Segoe UI, sans-serif';
    lines = wrapBadgeText(ctx, spec.text, avail.w);
    const blockTop = -((lines.length - 1) * lineHeight) / 2;
    let maxR = 0;
    lines.forEach((line, idx) => {
      const w = ctx.measureText(line).width;
      const cy = blockTop + idx * lineHeight;
      for (const sx of [-1, 1]) for (const sy of [-1, 1]) {
        const lx = sx * w / 2, ly = cy + sy * fontSize / 2;
        const dx = lx * cos - ly * sin, dy = lx * sin + ly * cos;
        maxR = Math.max(maxR, badgeTextContainRatio(spec.shape, dx, dy, badgeW, badgeH));
      }
    });
    if (maxR <= MARGIN || fontSize <= 1) break;
    fontSize = Math.max(1, Math.floor(fontSize * (MARGIN / maxR)));
  }
  return { fontSize, lines };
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

function renderSpecToCanvas(spec, targetW, targetH, targetCanvas) {
  const canvas = targetCanvas || document.createElement('canvas');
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

  const { fontSize, lines } = fitBadgeText(ctx, spec, badgeW, badgeH);
  ctx.font = '900 italic ' + fontSize + 'px Arial Black, Segoe UI, sans-serif';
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

export default function TextBadge() {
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
  const [ratio, setRatio] = useState('landscape');
  const [width, setWidth] = useState(DEFAULT_W);
  const [height, setHeight] = useState(DEFAULT_H);
  const [info, setInfo] = useState('');

  const handleRatioChange = (v) => {
    setRatio(v);
    if (RATIO_SIZES[v]) { setWidth(String(RATIO_SIZES[v][0])); setHeight(String(RATIO_SIZES[v][1])); }
  };

  const buildSpec = useCallback(() => {
    const family = randomShapes
      ? pick(BADGE_FAMILY_LIBRARY)
      : BADGE_FAMILY_LIBRARY[clamp(parseInt(familyIndex, 10) || 1, 1, BADGE_FAMILY_LIBRARY.length) - 1];
    const [w, h] = resolveRatioSize(ratio, width, height);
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
  }, [text, randomShapes, familyIndex, randomColors, fill1, fill2, stroke1, stroke2, text1, text2, wg, ratio, width, height]);

  const g = useStockGenerator({
    fileBase: () => `text_badge_${Date.now()}`,
    format: 'jpg',
    intervalMs: 4000,
    buildSvg: () => {
      const spec = specRef.current;
      if (!spec) return null;
      const rec = new VectorRecorder(spec.width, spec.height);
      renderSpecToCanvas(spec, spec.width, spec.height, rec.canvas);
      return { svg: rec.toSVG(), eps: rec.toEPS(), ai: rec.toAI() };
    },
    draw: useCallback((canvas) => {
      if (!canvas) return;
      const spec = buildSpec();
      specRef.current = spec;
      const src = renderSpecToCanvas(spec, spec.width, spec.height);
      canvas.width = src.width;
      canvas.height = src.height;
      const ctx = canvas.getContext('2d');
      ctx.drawImage(src, 0, 0);
      setInfo(spec.width + ' × ' + spec.height + 'px · ' + spec.shape + ' · ' + spec.border + ' · ' + spec.tilt + 'deg');
    }, [buildSpec]),
  });

  return (
    <ToolPanel
      engine={g}
      icon={Tag}
      title="Text Badge Label Generator"
      subtitle="Premium editable badge labels with paper texture"
      accent="from-red-400 to-rose-600"
    >
      {info && (
        <p className="text-[10px] text-gray-500 dark:text-gray-400 pb-3">
          {info}
        </p>
      )}

      <Section icon={Type} title="Text">
        <textarea value={text} onChange={(e) => setText(e.target.value)} rows={2} placeholder="BEST DEAL" className="w-full rounded-lg bg-gray-50 dark:bg-gray-800/60 border border-gray-200 dark:border-gray-700 px-2 py-1.5 text-xs text-gray-800 dark:text-gray-200 focus:outline-none focus:border-red-400 resize-none" />
        <p className="text-[11px] text-gray-400 dark:text-gray-500">Your text keeps its original letter case.</p>
      </Section>

      <Section icon={Shapes} title="Shape">
        <Toggle checked={randomShapes} onChange={setRandomShapes} label="Randomly mix all shapes" />
        <NumberField label="Shape family ID" value={familyIndex} onChange={setFamilyIndex} min={1} />
      </Section>

      <Section icon={Palette} title="Colors">
        <Toggle checked={randomColors} onChange={setRandomColors} label="Random colors & gradient text" />
        <ColorField label="Fill 1" value={fill1} onChange={setFill1} disabled={randomColors} />
        <ColorField label="Fill 2" value={fill2} onChange={setFill2} disabled={randomColors} />
        <ColorField label="Border 1" value={stroke1} onChange={setStroke1} disabled={randomColors} />
        <ColorField label="Border 2" value={stroke2} onChange={setStroke2} disabled={randomColors} />
        <ColorField label="Text 1" value={text1} onChange={setText1} disabled={randomColors} />
        <ColorField label="Text 2" value={text2} onChange={setText2} disabled={randomColors} />
        <ColorField label="Background" value={wg} onChange={setWg} disabled={randomColors} />
      </Section>

      <Section icon={Ruler} title="Artboard Size">
        <RatioSizeFields ratio={ratio} onRatio={handleRatioChange} width={width} height={height} onWidth={setWidth} onHeight={setHeight} />
      </Section>

      <Section icon={ImageIcon} title="Output">
        <SelectField label="Format" value={g.format} onChange={g.setFormat} options={['jpg', 'png', 'svg', 'eps']} />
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
    </ToolPanel>
  );
}
