/* eslint-disable */

import React, { useState, useRef, useCallback } from 'react';
import { Wand2, Palette, Ruler, Image as ImageIcon } from 'lucide-react';
import ToolPanel, { Section, Toggle, ColorField, NumberField, SelectField, RatioSizeFields } from './ToolPanel';
import { useStockGenerator, RATIO_SIZES, resolveRatioSize } from './utils';
import { drawToFormats } from './vectorRecorder.js';

const STYLES = [
  'spotlight_white',
  'spotlight_blue',
  'spotlight_purple_blue',
  'spotlight_golden',
  'smoke_dark',
  'smoke_ground',
  'neon_ring_green',
  'gold_wave_sparkle',
  'blue_bokeh_stars',
  'bubbles_transparent',
  'gold_rain_curtain',
  'led_dot_panel',
  'blue_beam_smoke',
  'gold_stage_glow',
  'mixed_stage',
  'cyber_neon',
  'deep_space_bokeh',
  'fire_smoke_blend',
  'rainbow_spotlight',
  'matrix_rain_gold'
];

const rnd = (a, b) => Math.random() * (b - a) + a;
const rndInt = (a, b) => Math.floor(rnd(a, b + 1));
const pick = arr => arr[rndInt(0, arr.length - 1)];

function randomHex() {
  return '#' + Math.floor(Math.random() * 0xffffff).toString(16).padStart(6, '0');
}

function randomDarkBg() {
  const palettes = [
    ['#000000', '#03000a'],
    ['#000010', '#00001e'],
    ['#050005', '#120020'],
    ['#0a0500', '#1a0a00'],
    ['#001005', '#002010'],
    ['#100010', '#200025'],
    ['#000810', '#001020'],
    ['#0d0000', '#200000'],
  ];
  return pick(palettes);
}

function randomLightColors() {
  const sets = [
    ['#ffffff', '#ccccff', '#aaaaff'],
    ['#2266ff', '#44aaff', '#88ccff'],
    ['#ffcc00', '#ffaa00', '#ff8800'],
    ['#cc44ff', '#8822cc', '#4400aa'],
    ['#00ffcc', '#00ccaa', '#008866'],
    ['#ff4444', '#ff8800', '#ffcc00'],
    ['#44ffcc', '#2244ff', '#cc44ff'],
    ['#ffffff', '#ffee88', '#ffcc44'],
    ['#ff88ff', '#8844ff', '#44aaff'],
    ['#88ff44', '#44ff88', '#00ffcc'],
  ];
  return pick(sets);
}

function drawBg(ctx, W, H, c1, c2) {
  const g = ctx.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, c1);
  g.addColorStop(1, c2);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);
}

function drawSpotBeam(ctx, W, H, x, y, angle, color, alpha, width) {
  ctx.save();
  ctx.globalAlpha = alpha;
  const beamLen = H * rnd(0.6, 1.0);
  const halfW = width / 2;
  const x1 = x - Math.sin(angle) * beamLen;
  const y1 = y + Math.cos(angle) * beamLen;
  const g = ctx.createLinearGradient(x, y, x1, y1);
  g.addColorStop(0, color);
  g.addColorStop(0.4, color + '88');
  g.addColorStop(1, 'transparent');
  ctx.beginPath();
  ctx.moveTo(x - halfW * 0.3, y);
  ctx.lineTo(x + halfW * 0.3, y);
  ctx.lineTo(x1 + halfW, y1);
  ctx.lineTo(x1 - halfW, y1);
  ctx.closePath();
  ctx.fillStyle = g;
  ctx.fill();
  ctx.restore();
}

function drawGlowCircle(ctx, x, y, r, color, alpha) {
  ctx.save();
  ctx.globalAlpha = alpha;
  const g = ctx.createRadialGradient(x, y, 0, x, y, r);
  g.addColorStop(0, color);
  g.addColorStop(0.4, color + '88');
  g.addColorStop(1, 'transparent');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawSmokeCloud(ctx, x, y, W, H, color, alpha, scale) {
  ctx.save();
  ctx.globalAlpha = alpha;
  for (let i = 0; i < 12; i++) {
    const cx = x + rnd(-W * 0.4, W * 0.4) * scale;
    const cy = y + rnd(-H * 0.1, H * 0.1) * scale;
    const r = rnd(H * 0.08, H * 0.25) * scale;
    const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, r);
    g.addColorStop(0, color + 'aa');
    g.addColorStop(0.5, color + '44');
    g.addColorStop(1, 'transparent');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function drawParticles(ctx, W, H, color, count, minR, maxR, alpha) {
  ctx.save();
  for (let i = 0; i < count; i++) {
    const x = rnd(0, W);
    const y = rnd(0, H);
    const r = rnd(minR, maxR);
    ctx.globalAlpha = rnd(alpha * 0.3, alpha);
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function drawStar(ctx, x, y, r, color, alpha) {
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.strokeStyle = color;
  ctx.lineWidth = r * 0.3;
  ctx.shadowColor = color;
  ctx.shadowBlur = r * 3;
  ctx.beginPath();
  ctx.moveTo(x - r, y); ctx.lineTo(x + r, y);
  ctx.moveTo(x, y - r); ctx.lineTo(x, y + r);
  ctx.moveTo(x - r * 0.6, y - r * 0.6); ctx.lineTo(x + r * 0.6, y + r * 0.6);
  ctx.moveTo(x + r * 0.6, y - r * 0.6); ctx.lineTo(x - r * 0.6, y + r * 0.6);
  ctx.stroke();
  ctx.restore();
}

function hexToRgb(hex) {
  const r = parseInt(hex.slice(1, 3), 16);
  const g = parseInt(hex.slice(3, 5), 16);
  const b = parseInt(hex.slice(5, 7), 16);
  return { r, g, b };
}

function drawSpotlightWhite(ctx, W, H, bgColors, lc) {
  drawBg(ctx, W, H, bgColors[0] || '#222', bgColors[1] || '#444');
  const n = rndInt(4, 7);
  for (let i = 0; i < n; i++) {
    const x = W * (i + 0.5) / n + rnd(-W * 0.05, W * 0.05);
    const angle = rnd(-0.15, 0.15);
    drawSpotBeam(ctx, W, H, x, 0, angle, lc[0] || '#ffffff', rnd(0.4, 0.8), W / n * rnd(0.5, 0.9));
    drawGlowCircle(ctx, x, 0, W / n * 0.3, lc[0] || '#ffffff', 0.9);
  }
  const gg = ctx.createLinearGradient(0, H * 0.85, 0, H);
  gg.addColorStop(0, 'transparent');
  gg.addColorStop(1, (lc[0] || '#ffffff') + '33');
  ctx.fillStyle = gg;
  ctx.fillRect(0, H * 0.85, W, H * 0.15);
}

function drawSpotlightBlue(ctx, W, H, bgColors, lc) {
  drawBg(ctx, W, H, '#000520', '#001040');
  const n = rndInt(3, 5);
  const positions = [];
  for (let i = 0; i < n; i++) {
    positions.push({ x: W * rnd(0.05, 0.45), y: H * rnd(0, 0.1), side: 'left' });
    positions.push({ x: W * rnd(0.55, 0.95), y: H * rnd(0, 0.1), side: 'right' });
  }
  positions.forEach(p => {
    const angle = p.side === 'left' ? rnd(0.1, 0.5) : rnd(-0.5, -0.1);
    drawSpotBeam(ctx, W, H, p.x, p.y, angle, lc[1] || '#2266ff', rnd(0.5, 0.85), W * rnd(0.1, 0.2));
  });
  drawParticles(ctx, W, H, '#4488ff', 80, 1, 3, 0.6);
  const groundG = ctx.createLinearGradient(0, H * 0.9, 0, H);
  groundG.addColorStop(0, '#1144ff44');
  groundG.addColorStop(1, '#2266ff88');
  ctx.fillStyle = groundG;
  ctx.fillRect(0, H * 0.9, W, H * 0.1);
}

function drawSpotlightPurpleBlue(ctx, W, H, bgColors, lc) {
  const g = ctx.createLinearGradient(0, 0, W, H);
  g.addColorStop(0, '#050015');
  g.addColorStop(0.5, '#0a0020');
  g.addColorStop(1, '#000510');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);
  const colors = ['#4422cc', '#8800ff', '#2244ff', '#ff44cc', '#0099ff'];
  const n = rndInt(6, 10);
  for (let i = 0; i < n; i++) {
    const x = rnd(0, W);
    const angle = rnd(-0.6, 0.6);
    const c = pick(colors);
    drawSpotBeam(ctx, W, H, x, 0, angle, c, rnd(0.3, 0.7), W * rnd(0.08, 0.18));
  }
  for (let i = 0; i < rndInt(4, 8); i++) {
    drawGlowCircle(ctx, rnd(W * 0.1, W * 0.9), H, rnd(W * 0.03, W * 0.07), pick(colors), 0.8);
  }
  drawSmokeCloud(ctx, W / 2, H * 0.85, W, H, '#6622aa', 0.15, 1);
}

function drawSpotlightGolden(ctx, W, H, bgColors, lc) {
  drawBg(ctx, W, H, '#0a0500', '#1a0a00');
  const n = rndInt(3, 6);
  for (let i = 0; i < n; i++) {
    const x = W * (i + 0.5) / n + rnd(-W * 0.05, W * 0.05);
    drawSpotBeam(ctx, W, H, x, 0, rnd(-0.1, 0.1), lc[2] || '#ffcc00', rnd(0.4, 0.75), W / n * rnd(0.4, 0.8));
    drawGlowCircle(ctx, x, 0, W / n * 0.25, '#ffdd44', 0.9);
  }
  drawParticles(ctx, W, H, '#ffcc44', 120, 1, 3, 0.7);
  ctx.save();
  ctx.globalAlpha = 0.3;
  const fg = ctx.createLinearGradient(0, H * 0.8, 0, H);
  fg.addColorStop(0, 'transparent');
  fg.addColorStop(1, '#ffaa0088');
  ctx.fillStyle = fg;
  ctx.fillRect(0, H * 0.8, W, H * 0.2);
  ctx.restore();
}

function drawSmokeDark(ctx, W, H, bgColors, lc) {
  drawBg(ctx, W, H, '#050505', '#111111');
  drawSmokeCloud(ctx, W / 2, H * 0.35, W, H, '#888888', 0.25, 1.2);
  // Feather the floor's top edge and drop the 2px white hairline at 0.7H:
  // the old fill started at solid #111111 (hard step at 0.6H) and the
  // full-width white line read as a hairline across the canvas — the same
  // floor-band/hairline class the audit measured in smoke_ground and the
  // led panel.
  const groundG = ctx.createLinearGradient(0, H * 0.6, 0, H);
  groundG.addColorStop(0, 'rgba(17,17,17,0)');
  groundG.addColorStop(0.12, '#111111');
  groundG.addColorStop(1, '#333333');
  ctx.fillStyle = groundG;
  ctx.fillRect(0, H * 0.6, W, H * 0.4);
}

function drawSmokeGround(ctx, W, H, bgColors, lc) {
  ctx.fillStyle = '#000000';
  ctx.fillRect(0, 0, W, H);
  // Feather the floor's top edge: the old fill started at solid #1a1a1a on
  // a pure-black background, a hard straight step at 0.55H spanning the
  // full width (audit: 5/50, row-profile step +20..+22 at y~1100).
  const floorG = ctx.createLinearGradient(0, H * 0.55, 0, H);
  floorG.addColorStop(0, 'rgba(26,26,26,0)');
  floorG.addColorStop(0.12, '#1a1a1a');
  floorG.addColorStop(1, '#2a2a2a');
  ctx.fillStyle = floorG;
  ctx.fillRect(0, H * 0.55, W, H * 0.45);
  drawSmokeCloud(ctx, W / 2, H * 0.5, W, H, '#aaaaaa', 0.2, 1.5);
  drawSmokeCloud(ctx, W * 0.3, H * 0.45, W, H, '#777777', 0.12, 0.8);
  drawSmokeCloud(ctx, W * 0.7, H * 0.45, W, H, '#999999', 0.1, 0.7);
  ctx.save();
  ctx.globalAlpha = 0.2;
  const rg = ctx.createLinearGradient(0, 0, W * 0.6, H * 0.7);
  rg.addColorStop(0, '#ffffff');
  rg.addColorStop(1, 'transparent');
  ctx.fillStyle = rg;
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(W * 0.05, 0);
  ctx.lineTo(W * 0.7, H);
  ctx.lineTo(W * 0.5, H);
  ctx.fill();
  ctx.restore();
}

function drawNeonRing(ctx, W, H, bgColors, lc) {
  ctx.fillStyle = '#000000';
  ctx.fillRect(0, 0, W, H);
  const cx = W * rnd(0.35, 0.65);
  const cy = H * rnd(0.4, 0.65);
  const rx = W * rnd(0.2, 0.38);
  const ry = H * rnd(0.12, 0.22);
  const ringColors = ['#00ff44', '#00cc33', '#44ff88'];
  const angle = rnd(-0.4, 0.4);
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(angle);
  for (let t = 0; t < 3; t++) {
    ctx.globalAlpha = 0.15 - t * 0.04;
    ctx.strokeStyle = ringColors[0];
    ctx.lineWidth = (8 + t * 12);
    ctx.shadowColor = '#00ff44';
    ctx.shadowBlur = 30 + t * 20;
    ctx.beginPath();
    ctx.ellipse(0, 0, rx + t * 8, ry + t * 5, 0, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.globalAlpha = 0.9;
  ctx.strokeStyle = '#00ff44';
  ctx.lineWidth = 3;
  ctx.shadowColor = '#00ff44';
  ctx.shadowBlur = 20;
  ctx.beginPath();
  ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
  ctx.stroke();
  ctx.strokeStyle = '#88ffaa';
  ctx.lineWidth = 1.5;
  ctx.globalAlpha = 0.7;
  ctx.beginPath();
  ctx.ellipse(0, 0, rx * 0.85, ry * 0.85, 0, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();
  drawParticles(ctx, W, H, '#00ff44', 30, 1, 2, 0.4);
}

function cubicBezier(p0, p1, p2, p3, t) {
  const mt = 1 - t;
  return mt * mt * mt * p0 + 3 * mt * mt * t * p1 + 3 * mt * t * t * p2 + t * t * t * p3;
}

function drawGoldWave(ctx, W, H, bgColors, lc) {
  ctx.fillStyle = '#000000';
  ctx.fillRect(0, 0, W, H);
  const waveCount = rndInt(2, 3);
  for (let w = 0; w < waveCount; w++) {
    ctx.save();
    ctx.globalAlpha = rnd(0.7, 0.95);
    const startX = rnd(0, W * 0.3);
    const startY = rnd(H * 0.3, H * 0.7);
    const cp1x = rnd(W * 0.2, W * 0.5);
    const cp1y = rnd(H * 0.1, H * 0.4);
    const cp2x = rnd(W * 0.5, W * 0.8);
    const cp2y = rnd(H * 0.6, H * 0.9);
    const endX = rnd(W * 0.7, W);
    const endY = rnd(H * 0.2, H * 0.6);
    ctx.shadowColor = '#ffcc00';
    ctx.shadowBlur = 15;
    ctx.strokeStyle = '#ffcc00';
    ctx.lineWidth = 2.5 + w;
    ctx.beginPath();
    ctx.moveTo(startX, startY);
    ctx.bezierCurveTo(cp1x, cp1y, cp2x, cp2y, endX, endY);
    ctx.stroke();
    ctx.strokeStyle = '#fff5aa';
    ctx.lineWidth = 1;
    ctx.shadowBlur = 5;
    ctx.beginPath();
    ctx.moveTo(startX, startY);
    ctx.bezierCurveTo(cp1x, cp1y, cp2x, cp2y, endX, endY);
    ctx.stroke();
    ctx.restore();
    const steps = rndInt(15, 30);
    for (let s = 0; s <= steps; s++) {
      const t = s / steps;
      const bx = cubicBezier(startX, cp1x, cp2x, endX, t);
      const by = cubicBezier(startY, cp1y, cp2y, endY, t);
      if (Math.random() < 0.4) {
        drawStar(ctx, bx + rnd(-20, 20), by + rnd(-20, 20),
          rnd(2, 6), '#ffcc44', rnd(0.4, 0.9));
      }
    }
  }
  drawParticles(ctx, W, H, '#ffcc44', 80, 0.5, 2, 0.6);
}

function drawBlueBokeh(ctx, W, H, bgColors, lc) {
  ctx.fillStyle = '#000008';
  ctx.fillRect(0, 0, W, H);
  for (let i = 0; i < rndInt(20, 35); i++) {
    const x = rnd(0, W);
    const y = rnd(0, H);
    const r = rnd(H * 0.02, H * 0.08);
    const alpha = rnd(0.1, 0.5);
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.strokeStyle = '#4488ff';
    ctx.lineWidth = rnd(1, 3);
    ctx.shadowColor = '#2266ff';
    ctx.shadowBlur = r * 2;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }
  for (let i = 0; i < rndInt(30, 60); i++) {
    drawStar(ctx, rnd(0, W), rnd(0, H), rnd(2, 7), '#4488ff', rnd(0.4, 0.9));
  }
  drawParticles(ctx, W, H, '#88aaff', 50, 1, 3, 0.8);
}

function drawBubbles(ctx, W, H, bgColors, lc) {
  const useTransparent = Math.random() < 0.5;
  if (!useTransparent) {
    drawBg(ctx, W, H, bgColors[0] || '#000', bgColors[1] || '#111');
  }
  const count = rndInt(15, 30);
  for (let i = 0; i < count; i++) {
    const x = rnd(0, W);
    const y = rnd(0, H);
    const r = rnd(H * 0.015, H * 0.1);
    ctx.save();
    ctx.globalAlpha = rnd(0.3, 0.8);
    const bG = ctx.createRadialGradient(x - r * 0.3, y - r * 0.3, r * 0.1, x, y, r);
    bG.addColorStop(0, '#ffffff33');
    bG.addColorStop(0.4, '#ffffff11');
    bG.addColorStop(1, '#ffffff05');
    ctx.fillStyle = bG;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#ffffff55';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.stroke();
    ctx.globalAlpha = 0.5;
    ctx.fillStyle = '#ffffffcc';
    ctx.beginPath();
    ctx.ellipse(x - r * 0.3, y - r * 0.3, r * 0.15, r * 0.1, -0.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
}

function drawGoldRain(ctx, W, H, bgColors, lc) {
  ctx.fillStyle = '#000000';
  ctx.fillRect(0, 0, W, H);
  const lineCount = rndInt(40, 80);
  for (let i = 0; i < lineCount; i++) {
    const x = rnd(0, W);
    const y0 = rnd(0, H * 0.1);
    const len = rnd(H * 0.05, H * 0.45);
    const alpha = rnd(0.3, 0.9);
    ctx.save();
    ctx.globalAlpha = alpha;
    // The gradient must span the line itself: the old (x, 0)-(x, len)
    // gradient ended at y=len while the line runs y0..y0+len, so lines
    // starting below the gradient's opaque part rendered faint or fully
    // transparent — a wrong-bounds logic error in this sparse style.
    const lg = ctx.createLinearGradient(x, y0, x, y0 + len);
    lg.addColorStop(0, '#ffcc44');
    lg.addColorStop(0.7, '#ffaa00');
    lg.addColorStop(1, 'transparent');
    ctx.strokeStyle = lg;
    ctx.lineWidth = rnd(0.5, 1.5);
    ctx.shadowColor = '#ffcc00';
    ctx.shadowBlur = 5;
    ctx.beginPath();
    ctx.moveTo(x, y0);
    ctx.lineTo(x, y0 + len);
    ctx.stroke();
    if (Math.random() < 0.5) {
      drawStar(ctx, x, y0 + len, rnd(2, 5), '#ffcc44', alpha);
    }
    ctx.restore();
  }
  drawParticles(ctx, W, H, '#ffdd44', 60, 0.5, 2, 0.5);
}

function drawLedPanel(ctx, W, H, bgColors, lc) {
  drawBg(ctx, W, H, '#000510', '#001030');
  const cols = rndInt(20, 35);
  const rows = rndInt(12, 22);
  const dotW = W / cols;
  const dotH = H * 0.7 / rows;
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const x = c * dotW + dotW / 2;
      const y = r * dotH + dotH / 2;
      const dist = Math.sqrt(Math.pow((c - cols / 2) / cols, 2) + Math.pow(r / rows, 2));
      const brightness = Math.max(0, 1 - dist * rnd(1.2, 2.0));
      if (brightness > 0.05) {
        ctx.save();
        ctx.globalAlpha = brightness * rnd(0.5, 1);
        ctx.fillStyle = '#2266ff';
        ctx.shadowColor = '#4488ff';
        ctx.shadowBlur = 8;
        ctx.beginPath();
        ctx.arc(x, y, dotW * 0.35, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
    }
  }
  // Feather the floor's top edge and drop the 4px horizon line at 0.695H:
  // the line + the hard floor edge read as a hairline + band across the
  // full width (audit: 3/50, row step at 0.695-0.70H, ink bbox ending
  // exactly at y=1401).
  const floorG = ctx.createLinearGradient(0, H * 0.7, 0, H);
  floorG.addColorStop(0, 'rgba(17,34,68,0)');
  floorG.addColorStop(0.15, '#112244');
  floorG.addColorStop(0.5, '#1a3366');
  floorG.addColorStop(1, '#000820');
  ctx.fillStyle = floorG;
  ctx.fillRect(0, H * 0.7, W, H * 0.3);
}

function drawBlueBeamSmoke(ctx, W, H, bgColors, lc) {
  drawBg(ctx, W, H, '#030818', '#050a20');
  drawSmokeCloud(ctx, W / 2, H * 0.4, W, H, '#334466', 0.2, 1.3);
  const beamColors = ['#4488ff', '#2266cc', '#66aaff'];
  const beamCount = rndInt(3, 6);
  for (let i = 0; i < beamCount; i++) {
    const fromX = rnd(W * 0.05, W * 0.3);
    const angle = rnd(-0.1, 0.6);
    drawSpotBeam(ctx, W, H, fromX, H * rnd(-0.1, 0.2), angle,
      pick(beamColors), rnd(0.3, 0.65), W * rnd(0.08, 0.18));
  }
  const fr = ctx.createLinearGradient(0, H * 0.75, 0, H);
  fr.addColorStop(0, 'transparent');
  fr.addColorStop(1, '#1133aa44');
  ctx.fillStyle = fr;
  ctx.fillRect(0, H * 0.75, W, H * 0.25);
  ctx.save();
  ctx.globalAlpha = 0.15;
  ctx.strokeStyle = '#4488ff';
  ctx.lineWidth = 1;
  for (let l = 0; l < 8; l++) {
    const y = H * 0.75 + l * (H * 0.25 / 8);
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(W, y);
    ctx.stroke();
  }
  ctx.restore();
}

function drawGoldStageGlow(ctx, W, H, bgColors, lc) {
  const g = ctx.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, '#0a0500');
  g.addColorStop(0.5, '#150800');
  g.addColorStop(1, '#1a0a00');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);
  for (let i = 0; i < 120; i++) {
    const x = rnd(0, W), y = rnd(0, H);
    const r = rnd(1, 5);
    ctx.save();
    ctx.globalAlpha = rnd(0.2, 0.8);
    ctx.fillStyle = '#ffcc44';
    ctx.shadowColor = '#ffaa00';
    ctx.shadowBlur = r * 3;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
  const positions = [W * 0.5, W * 0.2, W * 0.8];
  positions.forEach((px, i) => {
    if (i === 0) {
      // The centre beam launches from the top edge: give it a visible
      // source glow at its origin, as the other spotlight styles do —
      // without one the wide beam reads as flat-cut at y=0 with no light
      // source (audit: 2/50, gen-003/022).
      drawGlowCircle(ctx, px, 0, W * 0.06, '#ffdd44', 0.9);
      drawSpotBeam(ctx, W, H, px, 0, 0, '#ffcc00', 0.5, W * 0.25);
    } else {
      drawGlowCircle(ctx, px, H * 0.95, W * 0.12, '#ffcc00', 0.8);
      drawSpotBeam(ctx, W, H, px, H, i === 1 ? 0.5 : -0.5, '#ffaa00', 0.35, W * 0.12);
    }
  });
}

function drawMixedStage(ctx, W, H, bgColors, lc) {
  drawBg(ctx, W, H, bgColors[0] || '#000', bgColors[1] || '#111');
  const n = rndInt(2, 5);
  const colors = lc.length ? lc : ['#ffffff', '#4488ff', '#ffcc00'];
  for (let i = 0; i < n; i++) {
    drawSpotBeam(ctx, W, H, rnd(W * 0.1, W * 0.9), rnd(-H * 0.05, H * 0.1),
      rnd(-0.4, 0.4), pick(colors), rnd(0.3, 0.7), W * rnd(0.1, 0.25));
  }
  if (Math.random() < 0.6) {
    drawSmokeCloud(ctx, W / 2, H * rnd(0.5, 0.9), W, H, '#666688', 0.15, 1.0);
  }
  drawParticles(ctx, W, H, pick(colors), rndInt(30, 80), 1, 3, 0.5);
  if (Math.random() < 0.5) {
    for (let i = 0; i < rndInt(10, 25); i++) {
      drawStar(ctx, rnd(0, W), rnd(0, H), rnd(2, 6), pick(colors), rnd(0.4, 0.9));
    }
  }
}

function drawCyberNeon(ctx, W, H, bgColors, lc) {
  ctx.fillStyle = '#000008';
  ctx.fillRect(0, 0, W, H);
  const cyberColors = ['#00ffff', '#ff00ff', '#00ff88', '#ff4400', '#8800ff'];
  ctx.save();
  ctx.globalAlpha = 0.08;
  ctx.strokeStyle = '#0044ff';
  ctx.lineWidth = 1;
  for (let x = 0; x < W; x += W / 20) {
    ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, H); ctx.stroke();
  }
  for (let y = 0; y < H; y += H / 15) {
    ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(W, y); ctx.stroke();
  }
  ctx.restore();
  for (let i = 0; i < rndInt(4, 8); i++) {
    const c = pick(cyberColors);
    drawSpotBeam(ctx, W, H, rnd(0, W), rnd(0, H * 0.2), rnd(-0.5, 0.5), c, rnd(0.3, 0.6), W * rnd(0.05, 0.15));
  }
  for (let i = 0; i < rndInt(2, 4); i++) {
    const cx = rnd(W * 0.2, W * 0.8);
    const cy = rnd(H * 0.2, H * 0.8);
    const r = rnd(W * 0.05, W * 0.15);
    ctx.save();
    ctx.globalAlpha = rnd(0.4, 0.8);
    ctx.strokeStyle = pick(cyberColors);
    ctx.shadowColor = ctx.strokeStyle;
    ctx.shadowBlur = 20;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }
  drawParticles(ctx, W, H, pick(cyberColors), 40, 1, 3, 0.5);
}

function drawDeepSpaceBokeh(ctx, W, H, bgColors, lc) {
  const g = ctx.createRadialGradient(W / 2, H / 2, 0, W / 2, H / 2, Math.max(W, H));
  g.addColorStop(0, '#050510');
  g.addColorStop(1, '#000005');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);
  for (let i = 0; i < rndInt(100, 200); i++) {
    const x = rnd(0, W), y = rnd(0, H), r = rnd(0.5, 2.5);
    ctx.save();
    ctx.globalAlpha = rnd(0.4, 1);
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
  const spaceColors = ['#4466ff', '#8844ff', '#44aaff', '#ff88cc'];
  for (let i = 0; i < rndInt(8, 15); i++) {
    const x = rnd(0, W), y = rnd(0, H), r = rnd(W * 0.03, W * 0.1);
    ctx.save();
    ctx.globalAlpha = rnd(0.05, 0.25);
    const bg = ctx.createRadialGradient(x, y, 0, x, y, r);
    bg.addColorStop(0, pick(spaceColors));
    bg.addColorStop(1, 'transparent');
    ctx.fillStyle = bg;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
  for (let i = 0; i < 3; i++) {
    const sx = rnd(0, W), sy = rnd(0, H);
    const ex = rnd(0, W), ey = rnd(0, H);
    ctx.save();
    ctx.globalAlpha = rnd(0.05, 0.15);
    const lg = ctx.createLinearGradient(sx, sy, ex, ey);
    lg.addColorStop(0, 'transparent');
    lg.addColorStop(0.5, pick(spaceColors));
    lg.addColorStop(1, 'transparent');
    ctx.strokeStyle = lg;
    ctx.lineWidth = rnd(20, 60);
    ctx.beginPath();
    ctx.moveTo(sx, sy);
    ctx.lineTo(ex, ey);
    ctx.stroke();
    ctx.restore();
  }
}

function drawFireSmoke(ctx, W, H, bgColors, lc) {
  drawBg(ctx, W, H, '#050000', '#0a0500');
  const fg = ctx.createLinearGradient(0, H, 0, H * 0.4);
  fg.addColorStop(0, '#ff4400aa');
  fg.addColorStop(0.4, '#ff880055');
  fg.addColorStop(0.7, '#ffaa0022');
  fg.addColorStop(1, 'transparent');
  ctx.fillStyle = fg;
  ctx.fillRect(0, H * 0.4, W, H * 0.6);
  drawSmokeCloud(ctx, W / 2, H * 0.35, W, H, '#664422', 0.2, 1.2);
  drawSmokeCloud(ctx, W * 0.3, H * 0.25, W, H, '#443322', 0.12, 0.7);
  for (let i = 0; i < 80; i++) {
    const x = rnd(0, W);
    const y = rnd(H * 0.4, H);
    const r = rnd(2, 8);
    ctx.save();
    ctx.globalAlpha = rnd(0.3, 0.8);
    ctx.fillStyle = pick(['#ff4400', '#ff8800', '#ffcc00', '#ff2200']);
    ctx.shadowColor = '#ff6600';
    ctx.shadowBlur = r * 3;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
  drawSpotBeam(ctx, W, H, W * 0.5, 0, 0, '#ff8800', 0.25, W * 0.2);
}

function drawRainbowSpotlight(ctx, W, H, bgColors, lc) {
  ctx.fillStyle = '#000000';
  ctx.fillRect(0, 0, W, H);
  const rainbow = ['#ff0000', '#ff8800', '#ffff00', '#00ff00', '#0088ff', '#8800ff', '#ff00ff'];
  const n = rainbow.length;
  for (let i = 0; i < n; i++) {
    const x = W * (i + 0.5) / n;
    drawSpotBeam(ctx, W, H, x, 0, rnd(-0.05, 0.05), rainbow[i], rnd(0.35, 0.6), W / n * rnd(0.6, 0.9));
    drawGlowCircle(ctx, x, 0, W / n * 0.3, rainbow[i], 0.8);
  }
  drawSmokeCloud(ctx, W / 2, H * 0.8, W, H, '#334455', 0.15, 1.0);
}

function drawMatrixRainGold(ctx, W, H, bgColors, lc) {
  ctx.fillStyle = '#000000';
  ctx.fillRect(0, 0, W, H);
  const threads = rndInt(50, 100);
  for (let i = 0; i < threads; i++) {
    const x = rnd(0, W);
    const topY = rnd(0, H * 0.3);
    const botY = rnd(H * 0.5, H);
    const alpha = rnd(0.2, 0.8);
    ctx.save();
    ctx.globalAlpha = alpha;
    const tg = ctx.createLinearGradient(x, topY, x, botY);
    tg.addColorStop(0, 'transparent');
    tg.addColorStop(rnd(0.1, 0.4), '#ffcc44');
    tg.addColorStop(1, 'transparent');
    ctx.strokeStyle = tg;
    ctx.lineWidth = rnd(0.5, 1.5);
    ctx.beginPath();
    ctx.moveTo(x, topY); ctx.lineTo(x, botY);
    ctx.stroke();
    const nodeY = rnd(topY, botY);
    ctx.globalAlpha = alpha * 0.9;
    ctx.fillStyle = '#ffdd66';
    ctx.shadowColor = '#ffcc00';
    ctx.shadowBlur = 8;
    ctx.beginPath();
    ctx.arc(x, nodeY, rnd(1, 4), 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
  drawParticles(ctx, W, H, '#ffcc44', 40, 0.5, 2, 0.4);
}

function drawFX(canvas, style, bgColors, lightColors) {
  const ctx = canvas.getContext('2d');
  const W = canvas.width;
  const H = canvas.height;
  ctx.clearRect(0, 0, W, H);
  switch (style) {
    case 'spotlight_white': drawSpotlightWhite(ctx, W, H, bgColors, lightColors); break;
    case 'spotlight_blue': drawSpotlightBlue(ctx, W, H, bgColors, lightColors); break;
    case 'spotlight_purple_blue': drawSpotlightPurpleBlue(ctx, W, H, bgColors, lightColors); break;
    case 'spotlight_golden': drawSpotlightGolden(ctx, W, H, bgColors, lightColors); break;
    case 'smoke_dark': drawSmokeDark(ctx, W, H, bgColors, lightColors); break;
    case 'smoke_ground': drawSmokeGround(ctx, W, H, bgColors, lightColors); break;
    case 'neon_ring_green': drawNeonRing(ctx, W, H, bgColors, lightColors); break;
    case 'gold_wave_sparkle': drawGoldWave(ctx, W, H, bgColors, lightColors); break;
    case 'blue_bokeh_stars': drawBlueBokeh(ctx, W, H, bgColors, lightColors); break;
    case 'bubbles_transparent': drawBubbles(ctx, W, H, bgColors, lightColors); break;
    case 'gold_rain_curtain': drawGoldRain(ctx, W, H, bgColors, lightColors); break;
    case 'led_dot_panel': drawLedPanel(ctx, W, H, bgColors, lightColors); break;
    case 'blue_beam_smoke': drawBlueBeamSmoke(ctx, W, H, bgColors, lightColors); break;
    case 'gold_stage_glow': drawGoldStageGlow(ctx, W, H, bgColors, lightColors); break;
    case 'mixed_stage': drawMixedStage(ctx, W, H, bgColors, lightColors); break;
    case 'cyber_neon': drawCyberNeon(ctx, W, H, bgColors, lightColors); break;
    case 'deep_space_bokeh': drawDeepSpaceBokeh(ctx, W, H, bgColors, lightColors); break;
    case 'fire_smoke_blend': drawFireSmoke(ctx, W, H, bgColors, lightColors); break;
    case 'rainbow_spotlight': drawRainbowSpotlight(ctx, W, H, bgColors, lightColors); break;
    case 'matrix_rain_gold': drawMatrixRainGold(ctx, W, H, bgColors, lightColors); break;
    default: drawMixedStage(ctx, W, H, bgColors, lightColors);
  }
}

export default function StageFX() {
  const drawStageFXRef = useRef(null);
  const [ratio, setRatio] = useState('landscape');
  const [width, setWidth] = useState('3000');
  const [height, setHeight] = useState('2000');
  const [styleChoice, setStyleChoice] = useState('random');
  const [randomColor, setRandomColor] = useState(true);
  const [bgColor1, setBgColor1] = useState('#000000');
  const [bgColor2, setBgColor2] = useState('#0a0a2a');
  const [lightColor1, setLightColor1] = useState('#ffffff');
  const [lightColor2, setLightColor2] = useState('#4488ff');
  const [lightColor3, setLightColor3] = useState('#ffcc00');
  const [info, setInfo] = useState(null);

  const handleRatioChange = (v) => {
    setRatio(v);
    if (RATIO_SIZES[v]) { setWidth(String(RATIO_SIZES[v][0])); setHeight(String(RATIO_SIZES[v][1])); }
  };

  const drawStageFX = useCallback((canvas) => {
      if (!canvas) return;
      const [W, H] = resolveRatioSize(ratio, width, height);
      canvas.width = W;
      canvas.height = H;
      const style = styleChoice === 'random' ? pick(STYLES) : styleChoice;
      let bgColors, lightColors;
      if (randomColor) {
        bgColors = randomDarkBg();
        lightColors = randomLightColors();
      } else {
        bgColors = [bgColor1, bgColor2];
        lightColors = [lightColor1, lightColor2, lightColor3];
      }
      drawFX(canvas, style, bgColors, lightColors);
      setInfo({ style, W, H, bg: bgColors[0] });
    }, [ratio, width, height, styleChoice, randomColor, bgColor1, bgColor2, lightColor1, lightColor2, lightColor3]);
  drawStageFXRef.current = drawStageFX;

  const g = useStockGenerator({
    fileBase: () => `stagefx_${Date.now()}`,
    format: 'jpg',
    auto: false,
    autoDownload: false,
    intervalMs: 2500,
    buildSvg: () => drawToFormats(drawStageFXRef.current),
    draw: drawStageFX,
  });

  return (
    <ToolPanel
      engine={g}
      icon={Wand2}
      title="Stage FX Generator"
      subtitle="Spotlights, smoke, neon rings and gold waves for stage art"
      accent="from-emerald-400 to-green-600"
    >
      <Section icon={Ruler} title="Size">
        <RatioSizeFields ratio={ratio} onRatio={handleRatioChange} width={width} height={height} onWidth={setWidth} onHeight={setHeight} />
      </Section>

      <Section icon={Palette} title="Colors">
        <Toggle checked={randomColor} onChange={setRandomColor} label="Random colors" />
        <div className="grid grid-cols-2 gap-2">
          <ColorField label="BG 1" value={bgColor1} onChange={setBgColor1} />
          <ColorField label="BG 2" value={bgColor2} onChange={setBgColor2} />
          <ColorField label="Light 1" value={lightColor1} onChange={setLightColor1} />
          <ColorField label="Light 2" value={lightColor2} onChange={setLightColor2} />
          <ColorField label="Light 3" value={lightColor3} onChange={setLightColor3} />
        </div>
      </Section>

      <Section icon={ImageIcon} title="Output">
        <SelectField label="Style" value={styleChoice} onChange={setStyleChoice} options={['random', ...STYLES]} className="w-48" />
        <SelectField label="Format" value={g.format} onChange={g.setFormat} options={['jpg', 'svg']} />
        <NumberField label="Auto every (seconds)" value={Math.round(g.interval / 1000)} onChange={(v) => g.setInterval((parseInt(v, 10) || 3) * 1000)} min={1} max={60} />
        <Toggle checked={g.autosave} onChange={g.setAutosave} label="Auto download" />
      </Section>

      {info && (
        <Section icon={Wand2} title="Last Generated">
          <p className="text-[10px] text-gray-500 dark:text-gray-400">
            {info.style.replace(/_/g, ' ')} · {info.W}×{info.H} · BG {info.bg}
          </p>
        </Section>
      )}
    </ToolPanel>
  );
}
