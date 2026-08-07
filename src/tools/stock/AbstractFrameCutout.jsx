/* eslint-disable */

import React, { useRef, useState, useEffect, useCallback } from 'react';
import { Shapes, Download, Palette, Ruler, Lock, Play, Square, Sparkles } from 'lucide-react';
import ToolPanel from './ToolPanel';
import { downloadCanvas, downloadBlob } from './utils';

function rand(min, max) { return min + Math.random() * (max - min); }
function randInt(min, max) { return Math.floor(rand(min, max + 1)); }
function pick(arr) { return arr[Math.floor(Math.random() * arr.length)]; }
function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
function n(v) { return Number.isFinite(v) ? +v.toFixed(3) : 0; }

function hexToRgb(hex) {
  hex = hex.replace('#', '');
  if (hex.length === 3) hex = hex.split('').map(c => c + c).join('');
  const num = parseInt(hex, 16);
  return { r: (num >> 16) & 255, g: (num >> 8) & 255, b: num & 255 };
}

function lerpColor(hexA, hexB, t) {
  const a = hexToRgb(hexA), b = hexToRgb(hexB);
  const r = Math.round(a.r + (b.r - a.r) * t);
  const g = Math.round(a.g + (b.g - a.g) * t);
  const bl = Math.round(a.b + (b.b - a.b) * t);
  return `rgb(${r},${g},${bl})`;
}

function circlePath(cx, cy, r) {
  return `M ${n(cx - r)} ${n(cy)} A ${n(r)} ${n(r)} 0 1 0 ${n(cx + r)} ${n(cy)} A ${n(r)} ${n(r)} 0 1 0 ${n(cx - r)} ${n(cy)} Z`;
}
function capsuleH(cx, cy, w, h) {
  const rr = h / 2;
  const left = cx - w / 2 + rr, right = cx + w / 2 - rr;
  return `M ${n(left)} ${n(cy - rr)} L ${n(right)} ${n(cy - rr)} A ${n(rr)} ${n(rr)} 0 0 1 ${n(right)} ${n(cy + rr)} L ${n(left)} ${n(cy + rr)} A ${n(rr)} ${n(rr)} 0 0 1 ${n(left)} ${n(cy - rr)} Z`;
}
function capsuleV(cx, cy, w, h) {
  const rr = w / 2;
  const top = cy - h / 2 + rr, bottom = cy + h / 2 - rr;
  return `M ${n(cx - rr)} ${n(top)} A ${n(rr)} ${n(rr)} 0 0 1 ${n(cx + rr)} ${n(top)} L ${n(cx + rr)} ${n(bottom)} A ${n(rr)} ${n(rr)} 0 0 1 ${n(cx - rr)} ${n(bottom)} L ${n(cx - rr)} ${n(top)} Z`;
}
function roundRectPath(cx, cy, w, h, radius) {
  const x = cx - w / 2, y = cy - h / 2, r = Math.min(radius, w / 2, h / 2);
  return `M ${n(x + r)} ${n(y)} L ${n(x + w - r)} ${n(y)} A ${n(r)} ${n(r)} 0 0 1 ${n(x + w)} ${n(y + r)} L ${n(x + w)} ${n(y + h - r)} A ${n(r)} ${n(r)} 0 0 1 ${n(x + w - r)} ${n(y + h)} L ${n(x + r)} ${n(y + h)} A ${n(r)} ${n(r)} 0 0 1 ${n(x)} ${n(y + h - r)} L ${n(x)} ${n(y + r)} A ${n(r)} ${n(r)} 0 0 1 ${n(x + r)} ${n(y)} Z`;
}

function buildCluster(targetW, targetH) {
  const cols = randInt(2, 4);
  const rows = randInt(2, 4);
  const cell = Math.min(targetW / cols, targetH / rows);
  const occupied = Array.from({ length: rows }, () => Array(cols).fill(false));
  const blobs = [];
  let d = '';

  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      if (occupied[r][c]) continue;
      const roll = Math.random();
      const cx = (c + 0.5) * cell + rand(-cell * 0.06, cell * 0.06);
      const cy = (r + 0.5) * cell + rand(-cell * 0.06, cell * 0.06);

      if (roll < 0.14 && c + 1 < cols && !occupied[r][c + 1]) {
        const w = cell * 2 * rand(0.82, 0.94);
        const h = cell * rand(0.78, 0.92);
        d += capsuleH((c + 1) * cell, cy, w, h) + ' ';
        blobs.push({ cx: (c + 1) * cell, cy, r: h / 2, w, h, type: 'capsuleH' });
        occupied[r][c] = true; occupied[r][c + 1] = true;
      } else if (roll < 0.28 && r + 1 < rows && !occupied[r + 1][c]) {
        const w = cell * rand(0.78, 0.92);
        const h = cell * 2 * rand(0.82, 0.94);
        d += capsuleV(cx, (r + 1) * cell, w, h) + ' ';
        blobs.push({ cx, cy: (r + 1) * cell, r: w / 2, w, h, type: 'capsuleV' });
        occupied[r][c] = true; occupied[r + 1][c] = true;
      } else if (roll < 0.36) {
        occupied[r][c] = true;
        continue;
      } else {
        const rad = cell / 2 * rand(0.8, 0.98);
        d += circlePath(cx, cy, rad) + ' ';
        blobs.push({ cx, cy, r: rad, type: 'circle' });
        occupied[r][c] = true;
      }
    }
  }
  if (blobs.length === 0) {
    const rad = cell / 2;
    d = circlePath(cell / 2, cell / 2, rad);
    blobs.push({ cx: cell / 2, cy: cell / 2, r: rad, type: 'circle' });
  }
  return { d: d.trim(), bbox: { x: 0, y: 0, w: cols * cell, h: rows * cell }, blobs, cell };
}

function meanderLine(bbox, complexity) {
  const pts = [];
  const count = complexity || randInt(4, 7);
  for (let i = 0; i < count; i++) {
    pts.push([
      rand(bbox.x + bbox.w * 0.08, bbox.x + bbox.w * 0.92),
      rand(bbox.y + bbox.h * 0.08, bbox.y + bbox.h * 0.92)
    ]);
  }
  let d = `M ${n(pts[0][0])} ${n(pts[0][1])} `;
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[i === 0 ? 0 : i - 1];
    const p1 = pts[i];
    const p2 = pts[i + 1];
    const p3 = pts[i + 2] || p2;
    const c1x = p1[0] + (p2[0] - p0[0]) / 6, c1y = p1[1] + (p2[1] - p0[1]) / 6;
    const c2x = p2[0] - (p3[0] - p1[0]) / 6, c2y = p2[1] - (p3[1] - p1[1]) / 6;
    d += `C ${n(c1x)} ${n(c1y)} ${n(c2x)} ${n(c2y)} ${n(p2[0])} ${n(p2[1])} `;
  }
  return d.trim();
}

function cloudPuff(cx, cy, size) {
  let d = '';
  const puffs = randInt(3, 5);
  for (let i = 0; i < puffs; i++) {
    const px = cx + rand(-size * 0.5, size * 0.5);
    const py = cy + rand(-size * 0.22, size * 0.22);
    const pr = size * rand(0.28, 0.42);
    d += circlePath(px, py, pr) + ' ';
  }
  return d.trim();
}

function hillPath(x, y, w, h) {
  const bumpH = h * rand(0.3, 0.6);
  const midY = y + rand(-bumpH * 0.4, bumpH * 0.4);
  return `M ${n(x)} ${n(y + h)} L ${n(x)} ${n(y + bumpH)} ` +
    `Q ${n(x + w * 0.25)} ${n(midY - bumpH)} ${n(x + w * 0.5)} ${n(midY)} ` +
    `Q ${n(x + w * 0.75)} ${n(midY + bumpH)} ${n(x + w)} ${n(y + bumpH)} ` +
    `L ${n(x + w)} ${n(y + h)} Z`;
}

function leafPath(cx, cy, size, angle) {
  const a = (angle * Math.PI) / 180;
  const dx = Math.cos(a), dy = Math.sin(a);
  const px = -dy, py = dx;
  const tipX = cx + dx * size, tipY = cy + dy * size;
  const bulge = size * 0.55;
  const c1x = cx + px * bulge, c1y = cy + py * bulge;
  const c2x = cx - px * bulge, c2y = cy - py * bulge;
  return `M ${n(cx)} ${n(cy)} Q ${n(c1x)} ${n(c1y)} ${n(tipX)} ${n(tipY)} Q ${n(c2x)} ${n(c2y)} ${n(cx)} ${n(cy)} Z`;
}

function applyCanvasTransform(ctx, t) {
  if (!t) return;
  const [tx, ty] = t.translate || [0, 0];
  ctx.translate(tx, ty);
  if (t.rotate) ctx.rotate((t.rotate * Math.PI) / 180);
  if (t.scale && t.scale !== 1) ctx.scale(t.scale, t.scale);
}

function makeCanvasGradient(ctx, fill, bboxSize) {
  const s = bboxSize || 400;
  const x1 = fill.x1 * s, y1 = fill.y1 * s;
  const x2 = fill.x2 * s, y2 = fill.y2 * s;
  const g = ctx.createLinearGradient(x1, y1, x2, y2);
  fill.stops.forEach(([offset, color]) => g.addColorStop(offset, color));
  return g;
}

function drawNode(ctx, node, boardSize) {
  ctx.save();
  applyCanvasTransform(ctx, node.transform);

  if (node.type === 'clip') {
    const clipPath = new Path2D(node.clipD);
    ctx.clip(clipPath, 'nonzero');
    node.children.forEach((child) => drawNode(ctx, child, boardSize));
    ctx.restore();
    return;
  }

  const path = new Path2D(node.d);
  ctx.globalAlpha = node.opacity != null ? node.opacity : 1;
  if (node.fill) {
    if (node.fill.type === 'solid') {
      ctx.fillStyle = node.fill.color;
    } else if (node.fill.type === 'linear') {
      ctx.fillStyle = makeCanvasGradient(ctx, node.fill, boardSize);
    }
    ctx.fill(path, 'nonzero');
  }
  if (node.stroke) {
    ctx.strokeStyle = node.stroke.color;
    ctx.lineWidth = node.stroke.width || 1;
    ctx.globalAlpha = (node.stroke.opacity != null ? node.stroke.opacity : 1) * (node.opacity != null ? node.opacity : 1);
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    ctx.stroke(path);
  }
  ctx.restore();
}

function drawTreeToCanvas(ctx, tree, boardSize) {
  tree.forEach((node) => drawNode(ctx, node, boardSize));
}

function esc(str) {
  return String(str).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

function buildSVGBody(tree, ctx) {
  let out = '';
  tree.forEach((node) => {
    const t = node.transform || {};
    const [tx, ty] = t.translate || [0, 0];
    const rot = t.rotate || 0;
    const scale = t.scale || 1;
    const transformAttr = `translate(${tx} ${ty}) rotate(${rot}) scale(${scale})`;

    if (node.type === 'clip') {
      const id = `clip${ctx.clipId++}`;
      ctx.defs += `<clipPath id="${id}" clipPathUnits="userSpaceOnUse"><path d="${node.clipD}" clip-rule="nonzero"/></clipPath>`;
      out += `<g transform="${transformAttr}" clip-path="url(#${id})">${buildSVGBody(node.children, ctx)}</g>`;
      return;
    }

    let fillAttr = 'none';
    if (node.fill) {
      if (node.fill.type === 'solid') {
        fillAttr = node.fill.color;
      } else if (node.fill.type === 'linear') {
        const id = `g${ctx.clipId++}`;
        const stops = node.fill.stops
          .map(([offset, color]) => `<stop offset="${(offset * 100).toFixed(1)}%" stop-color="${esc(color)}"/>`)
          .join('');
        ctx.defs += `<linearGradient id="${id}" x1="${node.fill.x1}" y1="${node.fill.y1}" x2="${node.fill.x2}" y2="${node.fill.y2}">${stops}</linearGradient>`;
        fillAttr = `url(#${id})`;
      }
    }
    const strokeAttr = node.stroke
      ? `stroke="${esc(node.stroke.color)}" stroke-width="${node.stroke.width || 1}" stroke-linejoin="round" stroke-linecap="round"`
      : 'stroke="none"';
    const strokeOpacity = node.stroke && node.stroke.opacity != null ? ` stroke-opacity="${node.stroke.opacity}"` : '';
    const opacity = node.opacity != null ? ` opacity="${node.opacity}"` : '';

    out += `<path d="${node.d}" fill="${fillAttr}" fill-rule="nonzero" ${strokeAttr}${strokeOpacity}${opacity} transform="${transformAttr}"/>`;
  });
  return out;
}

function buildSVGDocument(tree, width, height, backgroundColor) {
  const ctx = { defs: '', clipId: 0 };
  const body = buildSVGBody(tree, ctx);
  return `<?xml version="1.0" encoding="UTF-8" standalone="no"?>
<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" version="1.1" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">
<defs>${ctx.defs}</defs>
<rect x="0" y="0" width="${width}" height="${height}" fill="${backgroundColor === 'transparent' ? 'none' : esc(backgroundColor)}"/>
<g>${body}</g>
</svg>`;
}

const SCENES = {
  skyGrass: { sky: ['#CFE8F5', '#EAF6FB'], ground: ['#8FB93B', '#5E8C2A'], splitRange: [0.6, 0.78] },
  sunset:   { sky: ['#FF9A6C', '#FFD98E'], ground: ['#B65A3C', '#7A3A28'], splitRange: [0.55, 0.72] },
  ocean:    { sky: ['#A7D8F0', '#DCF2FA'], ground: ['#1B6FA8', '#124E78'], splitRange: [0.45, 0.6] },
  night:    { sky: ['#1B1E3A', '#2B2F5C'], ground: ['#101227', '#05060F'], splitRange: [0.65, 0.82] },
  meadow:   { sky: ['#FCEFD8', '#FFF6E8'], ground: ['#C6D96A', '#96B23E'], splitRange: [0.58, 0.74] }
};
const SCENE_NAMES = Object.keys(SCENES);

const CARD_COLORS = ['#0E6E66', '#4A2E7A', '#7A2E4A', '#22406B', '#2E5C3D', '#7A5A2E'];
const ACCENT_COLORS = ['#F5A623', '#F8E71C', '#264B6B', '#E5533D', '#3FA796'];

const history = [];
const HISTORY_LIMIT = 60;
function sigOf(obj) { return JSON.stringify(obj); }

function buildSceneChildren(sceneName, bbox) {
  const scene = SCENES[sceneName];
  const split = rand(scene.splitRange[0], scene.splitRange[1]);
  const splitY = bbox.y + bbox.h * split;
  const children = [];

  children.push({
    type: 'path',
    d: `M ${bbox.x} ${bbox.y} L ${bbox.x + bbox.w} ${bbox.y} L ${bbox.x + bbox.w} ${splitY} L ${bbox.x} ${splitY} Z`,
    fill: { type: 'linear', stops: [[0, scene.sky[0]], [1, scene.sky[1]]], x1: 0, y1: 0, x2: 0, y2: 1 },
    stroke: null, opacity: 1
  });
  children.push({
    type: 'path',
    d: `M ${bbox.x} ${splitY} L ${bbox.x + bbox.w} ${splitY} L ${bbox.x + bbox.w} ${bbox.y + bbox.h} L ${bbox.x} ${bbox.y + bbox.h} Z`,
    fill: { type: 'linear', stops: [[0, scene.ground[0]], [1, scene.ground[1]]], x1: 0, y1: 0, x2: 0, y2: 1 },
    stroke: null, opacity: 1
  });

  if (sceneName === 'skyGrass' || sceneName === 'meadow') {
    const cloudCount = randInt(1, 3);
    for (let i = 0; i < cloudCount; i++) {
      const cx = rand(bbox.x + bbox.w * 0.15, bbox.x + bbox.w * 0.85);
      const cy = rand(bbox.y + bbox.h * 0.1, splitY - bbox.h * 0.08);
      const size = Math.min(bbox.w, bbox.h) * rand(0.14, 0.22);
      children.push({ type: 'path', d: cloudPuff(cx, cy, size), fill: { type: 'solid', color: '#FFFFFF' }, stroke: null, opacity: rand(0.85, 1) });
    }
  }
  if (sceneName === 'night') {
    const moonR = Math.min(bbox.w, bbox.h) * rand(0.08, 0.12);
    children.push({ type: 'path', d: circlePath(bbox.x + bbox.w * rand(0.6, 0.8), bbox.y + bbox.h * rand(0.18, 0.3), moonR), fill: { type: 'solid', color: '#F4F0E0' }, stroke: null, opacity: 0.95 });
    const stars = randInt(4, 8);
    for (let i = 0; i < stars; i++) {
      const sx = rand(bbox.x + bbox.w * 0.1, bbox.x + bbox.w * 0.9);
      const sy = rand(bbox.y + bbox.h * 0.08, splitY - bbox.h * 0.05);
      children.push({ type: 'path', d: circlePath(sx, sy, Math.min(bbox.w, bbox.h) * 0.008), fill: { type: 'solid', color: '#FFFFFF' }, stroke: null, opacity: rand(0.6, 1) });
    }
  }
  if (sceneName === 'ocean') {
    const waves = randInt(2, 4);
    for (let i = 0; i < waves; i++) {
      const wy = splitY + (bbox.y + bbox.h - splitY) * ((i + 1) / (waves + 1));
      children.push({
        type: 'path',
        d: `M ${bbox.x} ${wy} Q ${bbox.x + bbox.w * 0.25} ${wy - bbox.h * 0.015} ${bbox.x + bbox.w * 0.5} ${wy} Q ${bbox.x + bbox.w * 0.75} ${wy + bbox.h * 0.015} ${bbox.x + bbox.w} ${wy}`,
        fill: null,
        stroke: { color: '#E9F7FF', width: Math.min(bbox.w, bbox.h) * 0.006, opacity: 0.5 },
        opacity: 1
      });
    }
  }
  return children;
}

function buildClusterComposition(width, height, backgroundColor, lockColor) {
  const cluster = buildCluster(width * rand(0.82, 0.98), height * rand(0.82, 0.98));
  const offsetX = (width - cluster.bbox.w) / 2;
  const offsetY = (height - cluster.bbox.h) / 2;
  const sceneName = pick(SCENE_NAMES);
  const sceneChildren = buildSceneChildren(sceneName, cluster.bbox);

  const lineColor = lockColor || '#181818';
  sceneChildren.push({
    type: 'path',
    d: meanderLine(cluster.bbox, randInt(4, 7)),
    fill: null,
    stroke: { color: lineColor, width: Math.min(cluster.bbox.w, cluster.bbox.h) * 0.012, opacity: 0.9 },
    opacity: 1
  });

  const ringCount = randInt(0, 2);
  for (let i = 0; i < ringCount; i++) {
    const rx = rand(cluster.bbox.x + cluster.bbox.w * 0.15, cluster.bbox.x + cluster.bbox.w * 0.85);
    const ry = rand(cluster.bbox.y + cluster.bbox.h * 0.1, cluster.bbox.y + cluster.bbox.h * 0.4);
    const rr = Math.min(cluster.bbox.w, cluster.bbox.h) * rand(0.025, 0.045);
    sceneChildren.push({
      type: 'path', d: circlePath(rx, ry, rr), fill: null,
      stroke: { color: lineColor, width: rr * 0.28, opacity: 0.8 }, opacity: 1
    });
  }

  const tree = [{
    type: 'clip',
    clipD: cluster.d,
    transform: { translate: [offsetX, offsetY], rotate: 0, scale: 1 },
    children: sceneChildren
  }];

  return { tree, styleLabel: `cluster-${sceneName}`, boardSize: Math.min(width, height) };
}

function buildPosterComposition(width, height, backgroundColor, lockColor) {
  const cardColor = lockColor || pick(CARD_COLORS);
  const accent = pick(ACCENT_COLORS.filter((c) => c !== cardColor)) || '#F5A623';
  const tree = [];

  tree.push({ type: 'path', d: `M 0 0 L ${width} 0 L ${width} ${height} L 0 ${height} Z`, fill: { type: 'solid', color: cardColor }, stroke: null, opacity: 1 });

  const sunR = Math.min(width, height) * rand(0.07, 0.11);
  const sunX = width * rand(0.22, 0.4), sunY = height * rand(0.14, 0.24);
  tree.push({ type: 'path', d: circlePath(sunX, sunY, sunR), fill: { type: 'solid', color: accent }, stroke: null, opacity: 1 });

  const ringR = sunR * 0.32;
  tree.push({
    type: 'path', d: circlePath(sunX + sunR * 1.6, sunY - sunR * 0.5, ringR), fill: null,
    stroke: { color: '#FFFFFF', width: ringR * 0.22, opacity: 0.85 }, opacity: 1
  });

  const cloudW = width * rand(0.55, 0.75), cloudH = height * rand(0.28, 0.4);
  const cluster = buildCluster(cloudW, cloudH);
  const cOffX = width * rand(0.18, 0.3), cOffY = height * rand(0.14, 0.22);
  tree.push({
    type: 'clip',
    clipD: cluster.d,
    transform: { translate: [cOffX, cOffY], rotate: 0, scale: 1 },
    children: [{ type: 'path', d: `M 0 0 L ${cluster.bbox.w} 0 L ${cluster.bbox.w} ${cluster.bbox.h} L 0 ${cluster.bbox.h} Z`, fill: { type: 'solid', color: '#EAF6FB' }, stroke: null, opacity: 0.96 }]
  });

  tree.push({
    type: 'path',
    d: hillPath(0, height * rand(0.68, 0.8), width, height * 0.32),
    fill: { type: 'solid', color: pick(['#2E5C3D', '#1F4A55', '#3A6B3A']) },
    stroke: null, opacity: 1
  });

  const leafSize = Math.min(width, height) * rand(0.05, 0.08);
  tree.push({
    type: 'path',
    d: leafPath(width * rand(0.72, 0.85), height * rand(0.86, 0.94), leafSize, rand(20, 70)),
    fill: { type: 'solid', color: pick(['#264B6B', '#1B3A2A', '#5A2E4A']) },
    stroke: null, opacity: 1
  });

  return { tree, styleLabel: 'poster-card', boardSize: Math.min(width, height) };
}

function generateComposition(opts) {
  const { width, height, background, lockColor } = opts;
  let result, sig, attempts = 0;
  do {
    const styleChoice = pick(['cluster', 'cluster', 'poster']);
    result = styleChoice === 'poster'
      ? buildPosterComposition(width, height, background, lockColor)
      : buildClusterComposition(width, height, background, lockColor);
    sig = sigOf({ label: result.styleLabel, w: width, h: height, lockColor });
    attempts++;
  } while (history.includes(sig) && attempts < 30);
  history.push(sig);
  if (history.length > HISTORY_LIMIT) history.shift();

  const bg = background === 'random'
    ? pick(['#1E1F29', '#F4F1EA', '#0D1117', '#FFFFFF', 'transparent'])
    : background;

  return { primitives: result.tree, width, height, background: bg, styles: [result.styleLabel] };
}

function randomDim() { return Math.round(rand(800, 2200) / 4) * 4; }
function clampDim(v) { return Math.max(200, Math.min(6000, v)); }

function renderToCanvas(comp, canvas) {
  canvas.width = comp.width;
  canvas.height = comp.height;
  const ctx = canvas.getContext('2d');
  ctx.clearRect(0, 0, comp.width, comp.height);
  if (comp.background !== 'transparent') {
    ctx.fillStyle = comp.background;
    ctx.fillRect(0, 0, comp.width, comp.height);
  }
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, 0, comp.width, comp.height);
  ctx.clip();
  drawTreeToCanvas(ctx, comp.primitives, Math.min(comp.width, comp.height));
  ctx.restore();
}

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

export default function AbstractFrameCutout() {
  const canvasRef = useRef(null);
  const compRef = useRef(null);
  const latestRef = useRef(() => {});
  const downloadRef = useRef(() => {});

  const [randomSize, setRandomSize] = useState(true);
  const [width, setWidth] = useState('1200');
  const [height, setHeight] = useState('1200');
  const [randomBg, setRandomBg] = useState(true);
  const [bgColor, setBgColor] = useState('#1E1F29');
  const [lockColor, setLockColor] = useState(false);
  const [lockColorValue, setLockColorValue] = useState('#181818');
  const [format, setFormat] = useState('random');
  const [autoInterval, setAutoInterval] = useState('3');
  const [auto, setAuto] = useState(false);
  const [styles, setStyles] = useState('');
  const [fileInfo, setFileInfo] = useState('');

  const generate = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    let w, h;
    if (randomSize) {
      w = randomDim();
      h = randomDim();
    } else {
      w = clampDim(parseInt(width, 10) || 1200);
      h = clampDim(parseInt(height, 10) || 1200);
    }
    const background = randomBg ? 'random' : bgColor;
    const lock = lockColor ? lockColorValue : null;
    const comp = generateComposition({ width: w, height: h, background, lockColor: lock });
    compRef.current = comp;
    if (!randomBg) setBgColor(comp.background === 'transparent' ? '#1e1f29' : comp.background);
    renderToCanvas(comp, canvas);
    setStyles(comp.styles.join(', '));
    setFileInfo(`${w} × ${h}px`);
  }, [randomSize, width, height, randomBg, bgColor, lockColor, lockColorValue]);

  latestRef.current = generate;

  useEffect(() => {
    latestRef.current();
  }, []);

  useEffect(() => {
    if (!auto) return;
    latestRef.current();
    const seconds = Math.max(1, parseFloat(autoInterval) || 3);
    const id = setInterval(() => latestRef.current(), seconds * 1000);
    return () => clearInterval(id);
  }, [auto, autoInterval]);

  const resolveFormat = useCallback(() => {
    if (format !== 'random') return format;
    return pick(['png', 'jpg', 'svg']);
  }, [format]);

  function download() {
    const comp = compRef.current;
    const canvas = canvasRef.current;
    if (!comp || !canvas) return;
    const fmt = resolveFormat();
    const stamp = Date.now();
    const rand4 = Math.random().toString(36).slice(2, 6);
    if (fmt === 'svg') {
      const svgText = buildSVGDocument(comp.primitives, comp.width, comp.height, comp.background);
      downloadBlob(new Blob([svgText], { type: 'image/svg+xml' }), `frame-cutout-${stamp}-${rand4}.svg`);
      setFileInfo(`SVG downloaded`);
      return;
    }
    downloadCanvas(canvas, `frame-cutout-${stamp}-${rand4}.${fmt}`, fmt);
    setFileInfo(`${fmt.toUpperCase()} downloaded`);
  }

  downloadRef.current = download;

  return (
    <ToolPanel
      icon={Shapes}
      title="Abstract Frame Cutout Generator"
      subtitle="Blob-cluster frames and poster cards from layered vector primitives"
      accent="from-green-400 to-teal-600"
    >
      <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_340px] gap-5">
        <div className="min-w-0">
          <div className="rounded-xl overflow-hidden border border-gray-200 dark:border-gray-800 bg-gray-50 dark:bg-gray-800/40 mb-3" style={compRef.current && compRef.current.background === 'transparent' ? { background: 'repeating-conic-gradient(#f0f0f0 0% 25%, #ffffff 0% 50%) 0 0 / 16px 16px' } : undefined}>
            <canvas ref={canvasRef} style={{ width: '100%' }} className="block h-auto" />
          </div>
          <div className="flex flex-wrap items-center gap-2 mb-3">
            <button onClick={() => generate()} className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl text-xs font-bold uppercase tracking-wider bg-gradient-to-r from-green-500 to-emerald-500 text-white shadow-md hover:opacity-90 transition-opacity">
              <Sparkles size={14} /> Generate
            </button>
            <button onClick={() => setAuto(a => !a)} className={`inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl text-xs font-bold uppercase tracking-wider border transition-colors ${auto ? 'border-red-300 dark:border-red-800 text-red-500 bg-red-50 dark:bg-red-900/10' : 'border-gray-200 dark:border-gray-700 text-gray-700 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-gray-800'}`}>
              {auto ? <Square size={13} /> : <Play size={13} />} Auto
            </button>
            <button onClick={download} disabled={!compRef.current} className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl text-xs font-bold uppercase tracking-wider bg-gradient-to-r from-violet-500 to-purple-500 text-white shadow-md hover:opacity-90 disabled:opacity-40 disabled:cursor-not-allowed transition-opacity">
              <Download size={14} /> Download
            </button>
          </div>
          {(styles || fileInfo) && (
            <p className="text-[10px] text-gray-500 dark:text-gray-400">
              {styles} · {fileInfo}
            </p>
          )}
        </div>

        <aside className="bg-white dark:bg-gray-900 rounded-2xl border border-gray-200 dark:border-gray-800 p-4 md:p-5 h-fit lg:sticky lg:top-[72px] space-y-4">
          <Section icon={Ruler} title="Size">
            <Toggle checked={randomSize} onChange={setRandomSize} label="Random width / height" />
            <NumberField label="Width (px)" value={width} onChange={setWidth} min={200} max={6000} disabled={randomSize} />
            <NumberField label="Height (px)" value={height} onChange={setHeight} min={200} max={6000} disabled={randomSize} />
          </Section>

          <Section icon={Palette} title="Colors">
            <Toggle checked={randomBg} onChange={setRandomBg} label="Random background" />
            <ColorField label="Background" value={bgColor} onChange={setBgColor} disabled={randomBg} />
            <Toggle checked={lockColor} onChange={setLockColor} label="Lock line / card color" />
            <ColorField label="Locked color" value={lockColorValue} onChange={setLockColorValue} disabled={!lockColor} />
          </Section>

          <Section icon={Lock} title="Output">
            <label className="flex items-center justify-between gap-2">
              <span className="text-[11px] text-gray-600 dark:text-gray-300">File format</span>
              <select value={format} onChange={(e) => setFormat(e.target.value)} className={`${inputCls} w-28`}>
                <option value="random">Random</option>
                <option value="png">PNG</option>
                <option value="jpg">JPG</option>
                <option value="svg">SVG (true vector)</option>
              </select>
            </label>
            <NumberField label="Auto interval (s)" value={autoInterval} onChange={setAutoInterval} min={1} max={60} />
          </Section>
        </aside>
      </div>
    </ToolPanel>
  );
}
