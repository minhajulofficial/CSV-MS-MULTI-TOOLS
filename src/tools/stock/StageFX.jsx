/* eslint-disable */

import React, { useState, useRef, useCallback } from 'react';
import { Wand2, Palette, Ruler, Image as ImageIcon } from 'lucide-react';
import ToolPanel, { Section, Toggle, ColorField, NumberField, SelectField, RatioSizeFields } from './ToolPanel';
import { useStockGenerator, RATIO_SIZES, resolveRatioSize, DEFAULT_W, DEFAULT_H } from './utils';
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
  // COVERAGE FLOOR (follow-up fix): hold the beam opaque much further down
  // its length — the old 0.4-stop '88' faded every beam to near-invisible
  // within the first half, so beam styles measured meanLum < 15 on black.
  // The beam still fades to transparent at its tip.
  const g = ctx.createLinearGradient(x, y, x1, y1);
  g.addColorStop(0, color);
  g.addColorStop(0.5, color + 'bb');
  g.addColorStop(0.8, color + '55');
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
  // COVERAGE FLOOR (follow-up fix): 16 puffs (was 12) with an opaque centre
  // stop — the old centre 'aa' / mid '44' stops peaked at ~0.67*alpha, so
  // smoke at alpha 0.1-0.25 rendered as a barely-visible haze (live:
  // smoke_ground "faint grey haze on black"). Puffs still fall to
  // transparent at their rim, so the smoke stays soft, just visible.
  for (let i = 0; i < 16; i++) {
    const cx = x + rnd(-W * 0.4, W * 0.4) * scale;
    const cy = y + rnd(-H * 0.1, H * 0.1) * scale;
    const r = rnd(H * 0.08, H * 0.25) * scale;
    const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, r);
    g.addColorStop(0, color);
    g.addColorStop(0.5, color + '88');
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
  // COVERAGE FLOOR: at least 5 beams (was 4), alpha 0.6-0.9 (was 0.4-0.8),
  // wider beams, stronger floor glow — the worst base render measured
  // meanLum 9.75 with only 4 thin beams.
  const n = rndInt(5, 8);
  for (let i = 0; i < n; i++) {
    const x = W * (i + 0.5) / n + rnd(-W * 0.05, W * 0.05);
    const angle = rnd(-0.15, 0.15);
    drawSpotBeam(ctx, W, H, x, 0, angle, lc[0] || '#ffffff', rnd(0.6, 0.9), W / n * rnd(0.6, 1.0));
    drawGlowCircle(ctx, x, 0, W / n * 0.3, lc[0] || '#ffffff', 0.9);
  }
  const gg = ctx.createLinearGradient(0, H * 0.8, 0, H);
  gg.addColorStop(0, 'transparent');
  gg.addColorStop(1, (lc[0] || '#ffffff') + '88');
  ctx.fillStyle = gg;
  ctx.fillRect(0, H * 0.8, W, H * 0.2);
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
  // COVERAGE FLOOR: the old near-black bg (#050015...) plus 6-10 thin dark
  // beams at alpha 0.3-0.7 measured meanLum 9.66-10.98 on every base render.
  // Lighter deep-purple bg, 8-12 wider brighter beams, more/larger floor
  // glows, denser smoke — still dark purple/blue, just visible.
  const g = ctx.createLinearGradient(0, 0, W, H);
  g.addColorStop(0, '#0a0525');
  g.addColorStop(0.5, '#12082e');
  g.addColorStop(1, '#050818');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);
  const colors = ['#4422cc', '#8800ff', '#2244ff', '#ff44cc', '#0099ff'];
  const n = rndInt(8, 12);
  for (let i = 0; i < n; i++) {
    const x = rnd(0, W);
    const angle = rnd(-0.6, 0.6);
    const c = pick(colors);
    drawSpotBeam(ctx, W, H, x, 0, angle, c, rnd(0.5, 0.85), W * rnd(0.12, 0.22));
  }
  for (let i = 0; i < rndInt(6, 10); i++) {
    drawGlowCircle(ctx, rnd(W * 0.1, W * 0.9), H, rnd(W * 0.04, W * 0.09), pick(colors), 0.9);
  }
  drawSmokeCloud(ctx, W / 2, H * 0.85, W, H, '#6622aa', 0.3, 1);
}

function drawSpotlightGolden(ctx, W, H, bgColors, lc) {
  drawBg(ctx, W, H, '#0a0500', '#1a0a00');
  // COVERAGE FLOOR: at least 4 beams (was 3), alpha 0.55-0.85 (was 0.4-0.75),
  // wider beams, more dust, stronger floor glow — worst base render 13.54.
  const n = rndInt(4, 6);
  for (let i = 0; i < n; i++) {
    const x = W * (i + 0.5) / n + rnd(-W * 0.05, W * 0.05);
    drawSpotBeam(ctx, W, H, x, 0, rnd(-0.1, 0.1), lc[2] || '#ffcc00', rnd(0.55, 0.85), W / n * rnd(0.5, 0.9));
    drawGlowCircle(ctx, x, 0, W / n * 0.25, '#ffdd44', 0.9);
  }
  drawParticles(ctx, W, H, '#ffcc44', 180, 1, 3, 0.7);
  ctx.save();
  ctx.globalAlpha = 0.45;
  const fg = ctx.createLinearGradient(0, H * 0.8, 0, H);
  fg.addColorStop(0, 'transparent');
  fg.addColorStop(1, '#ffaa00bb');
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
  // COVERAGE FLOOR: the live failure — smoke at alpha 0.2/0.12/0.1 read as
  // a "faint grey haze on black" and the meanLum 21-24 was almost entirely
  // the dark floor, not the smoke. Brighter clouds at 0.45/0.3/0.25 with
  // lighter greys, stronger diagonal beam. Floor gradient untouched
  // (still feathered from transparent — no band regression).
  drawSmokeCloud(ctx, W / 2, H * 0.5, W, H, '#cccccc', 0.45, 1.5);
  drawSmokeCloud(ctx, W * 0.3, H * 0.45, W, H, '#999999', 0.3, 0.8);
  drawSmokeCloud(ctx, W * 0.7, H * 0.45, W, H, '#bbbbbb', 0.25, 0.7);
  ctx.save();
  ctx.globalAlpha = 0.35;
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
  // COVERAGE FLOOR: the live failure — ONE thin ellipse on ~90% black
  // (meanLum 1.94-2.2, fracLt12 0.965). Bigger rings, a soft ambient wash
  // behind them, a third (outer) ring, brighter glow passes, 4x particles.
  // Still one ring composition, not a different style.
  const rx = W * rnd(0.25, 0.42);
  const ry = H * rnd(0.15, 0.26);
  const ringColors = ['#00ff44', '#00cc33', '#44ff88'];
  drawGlowCircle(ctx, cx, cy, Math.max(rx, ry) * 2.2, '#00cc44', 0.35);
  const angle = rnd(-0.4, 0.4);
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(angle);
  for (let t = 0; t < 3; t++) {
    ctx.globalAlpha = 0.38 - t * 0.08;
    ctx.strokeStyle = ringColors[0];
    ctx.lineWidth = (14 + t * 16);
    ctx.shadowColor = '#00ff44';
    ctx.shadowBlur = 40 + t * 30;
    ctx.beginPath();
    ctx.ellipse(0, 0, rx + t * 8, ry + t * 5, 0, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.globalAlpha = 0.9;
  ctx.strokeStyle = '#00ff44';
  ctx.lineWidth = 4;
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
  ctx.strokeStyle = '#44ff88';
  ctx.lineWidth = 2;
  ctx.globalAlpha = 0.5;
  ctx.shadowColor = '#00ff44';
  ctx.shadowBlur = 20;
  ctx.beginPath();
  ctx.ellipse(0, 0, rx * 1.2, ry * 1.2, 0, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();
  drawParticles(ctx, W, H, '#00ff44', 200, 1, 3, 0.7);
}

function cubicBezier(p0, p1, p2, p3, t) {
  const mt = 1 - t;
  return mt * mt * mt * p0 + 3 * mt * mt * t * p1 + 3 * mt * t * t * p2 + t * t * t * p3;
}

function drawGoldWave(ctx, W, H, bgColors, lc) {
  // COVERAGE FLOOR: 2-3 hairline waves on pure black measured meanLum
  // 0.65-1.32. Warm dark-gold bg (not pure black), 4-5 thicker waves, an
  // ambient gold wash, more/larger sparkles and dust — still gold waves.
  drawBg(ctx, W, H, '#0a0700', '#120d00');
  drawGlowCircle(ctx, W / 2, H / 2, W * 0.45, '#ffcc00', 0.2);
  const waveCount = rndInt(5, 6);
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
    ctx.lineWidth = 5 + w;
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
      if (Math.random() < 0.7) {
        drawStar(ctx, bx + rnd(-20, 20), by + rnd(-20, 20),
          rnd(3, 8), '#ffcc44', rnd(0.4, 0.9));
      }
    }
  }
  drawParticles(ctx, W, H, '#ffcc44', 200, 0.5, 3, 0.8);
}

function drawBlueBokeh(ctx, W, H, bgColors, lc) {
  // COVERAGE FLOOR: hollow 1-3px outlines at alpha 0.1-0.5 on near-black
  // measured meanLum 0.77-0.82 — a circle outline encloses nothing, so the
  // style's area was ~0. Discs now get a filled radial body, 40-60 discs
  // (was 20-35) at higher alpha, more/larger stars and dust, deeper-blue bg.
  drawBg(ctx, W, H, '#001026', '#001a40');
  for (let i = 0; i < rndInt(50, 70); i++) {
    const x = rnd(0, W);
    const y = rnd(0, H);
    const r = rnd(H * 0.02, H * 0.08);
    const alpha = rnd(0.4, 0.75);
    ctx.save();
    ctx.globalAlpha = alpha;
    const fill = ctx.createRadialGradient(x, y, 0, x, y, r);
    fill.addColorStop(0, '#4488ff88');
    fill.addColorStop(0.7, '#2266ff44');
    fill.addColorStop(1, 'transparent');
    ctx.fillStyle = fill;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#4488ff';
    ctx.lineWidth = rnd(2, 4);
    ctx.shadowColor = '#2266ff';
    ctx.shadowBlur = r * 2;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }
  for (let i = 0; i < rndInt(80, 120); i++) {
    drawStar(ctx, rnd(0, W), rnd(0, H), rnd(3, 9), '#4488ff', rnd(0.4, 0.9));
  }
  drawParticles(ctx, W, H, '#88aaff', 120, 1, 3, 0.8);
}

function drawBubbles(ctx, W, H, bgColors, lc) {
  const useTransparent = Math.random() < 0.5;
  if (!useTransparent) {
    drawBg(ctx, W, H, bgColors[0] || '#000', bgColors[1] || '#111');
  }
  // COVERAGE FLOOR (round 3): round-2 opaque rolls still measured 9.2-13.3
  // (transparent rolls read artificially high in-page — getImageData
  // un-premultiplies, so faint white on transparency reads as full white;
  // the JPG composite is the true measure). 50-70 brighter bubbles.
  // COVERAGE FLOOR (round 5): transparent rolls still bottomed at 14.1-14.3
  // — the variance came from small-bubble rolls (r down to 0.02H). Floor
  // the radius at 0.04H and the count at 60 so every roll carries enough ink.
  const count = rndInt(60, 80);
  for (let i = 0; i < count; i++) {
    const x = rnd(0, W);
    const y = rnd(0, H);
    const r = rnd(H * 0.04, H * 0.12);
    ctx.save();
    ctx.globalAlpha = rnd(0.4, 0.85);
    const bG = ctx.createRadialGradient(x - r * 0.3, y - r * 0.3, r * 0.1, x, y, r);
    bG.addColorStop(0, '#ffffff99');
    bG.addColorStop(0.4, '#ffffff33');
    bG.addColorStop(1, '#ffffff0a');
    ctx.fillStyle = bG;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#ffffff88';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.stroke();
    ctx.globalAlpha = 0.7;
    ctx.fillStyle = '#ffffffcc';
    ctx.beginPath();
    ctx.ellipse(x - r * 0.3, y - r * 0.3, r * 0.15, r * 0.1, -0.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
}

function drawGoldRain(ctx, W, H, bgColors, lc) {
  // COVERAGE FLOOR: 40-80 hairlines starting in the top 10% left the bottom
  // half pure black (meanLum 0.55-1.14). 120-180 thicker brighter lines
  // starting anywhere in the top half and running up to 0.6H, more end
  // stars and dust, a warm bg, and a feathered gold floor glow where the
  // rain lands. Gradient bounds still span each line (audit X3, unchanged).
  drawBg(ctx, W, H, '#050300', '#0d0800');
  const lineCount = rndInt(140, 200);
  for (let i = 0; i < lineCount; i++) {
    const x = rnd(0, W);
    const y0 = rnd(0, H * 0.5);
    const len = rnd(H * 0.15, H * 0.6);
    const alpha = rnd(0.5, 1.0);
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
    ctx.lineWidth = rnd(1, 2.5);
    ctx.shadowColor = '#ffcc00';
    ctx.shadowBlur = 5;
    ctx.beginPath();
    ctx.moveTo(x, y0);
    ctx.lineTo(x, y0 + len);
    ctx.stroke();
    if (Math.random() < 0.7) {
      drawStar(ctx, x, y0 + len, rnd(2, 5), '#ffcc44', alpha);
    }
    ctx.restore();
  }
  drawParticles(ctx, W, H, '#ffdd44', 120, 0.5, 2, 0.5);
  const fg = ctx.createLinearGradient(0, H * 0.75, 0, H);
  fg.addColorStop(0, 'transparent');
  fg.addColorStop(1, '#ffaa0088');
  ctx.fillStyle = fg;
  ctx.fillRect(0, H * 0.75, W, H * 0.25);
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
  // COVERAGE FLOOR: worst base render 13.77 — denser smoke, 5-8 wider
  // brighter beams (was 3-6), stronger floor glow.
  drawSmokeCloud(ctx, W / 2, H * 0.4, W, H, '#334466', 0.35, 1.3);
  const beamColors = ['#4488ff', '#2266cc', '#66aaff'];
  const beamCount = rndInt(5, 8);
  for (let i = 0; i < beamCount; i++) {
    const fromX = rnd(W * 0.05, W * 0.3);
    const angle = rnd(-0.1, 0.6);
    drawSpotBeam(ctx, W, H, fromX, H * rnd(-0.1, 0.2), angle,
      pick(beamColors), rnd(0.5, 0.85), W * rnd(0.12, 0.24));
  }
  const fr = ctx.createLinearGradient(0, H * 0.75, 0, H);
  fr.addColorStop(0, 'transparent');
  fr.addColorStop(1, '#1133aa88');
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
  // COVERAGE FLOOR: the live failure — 2-5 fading beams + tiny dots on
  // near-black (parent byte-verified mean 14.0/255, 71.4% pixels <16).
  // 5-8 wider brighter beams, each with a source glow at its origin
  // (beams previously had none), smoke on every generation (was 60%),
  // 100-160 particles and 25-45 stars on every generation (was 50%).
  const n = rndInt(5, 8);
  const colors = lc.length ? lc : ['#ffffff', '#4488ff', '#ffcc00'];
  for (let i = 0; i < n; i++) {
    const bx = rnd(W * 0.1, W * 0.9);
    const by = rnd(-H * 0.05, H * 0.1);
    const c = pick(colors);
    drawGlowCircle(ctx, bx, by, W * 0.04, c, 0.8);
    drawSpotBeam(ctx, W, H, bx, by,
      rnd(-0.4, 0.4), c, rnd(0.55, 0.9), W * rnd(0.15, 0.3));
  }
  drawSmokeCloud(ctx, W / 2, H * rnd(0.5, 0.9), W, H, '#666688', 0.35, 1.0);
  drawParticles(ctx, W, H, pick(colors), rndInt(100, 160), 1, 3, 0.5);
  for (let i = 0; i < rndInt(25, 45); i++) {
    drawStar(ctx, rnd(0, W), rnd(0, H), rnd(2, 6), pick(colors), rnd(0.4, 0.9));
  }
}

function drawCyberNeon(ctx, W, H, bgColors, lc) {
  ctx.fillStyle = '#000008';
  ctx.fillRect(0, 0, W, H);
  const cyberColors = ['#00ffff', '#ff00ff', '#00ff88', '#ff4400', '#8800ff'];
  // COVERAGE FLOOR: base renders measured meanLum 4.99-6.21 — 4-8 beams
  // fading to transparent plus a 0.08 grid on black. Brighter grid,
  // 6-10 wider brighter beams, 3-5 rings, 100 particles, two ambient
  // neon washes so the canvas is never mostly empty.
  // COVERAGE FLOOR (round 2): the wash bump alone did not lift the worst
  // roll (min 12.99/15) — the random beam/wash rolls can all come up small
  // together. So the floor is now structural: a FIXED large central wash
  // (guaranteed baseline ink on every roll) plus raised beam floors
  // (8-11 beams, alpha 0.6-0.9, width 0.12-0.22W).
  drawGlowCircle(ctx, W / 2, H / 2, W * 0.5, pick(cyberColors), 0.2);
  drawGlowCircle(ctx, rnd(W * 0.2, W * 0.8), rnd(H * 0.2, H * 0.8), W * rnd(0.15, 0.25), pick(cyberColors), 0.22);
  ctx.save();
  ctx.globalAlpha = 0.22;
  ctx.strokeStyle = '#0044ff';
  ctx.lineWidth = 1;
  for (let x = 0; x < W; x += W / 20) {
    ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, H); ctx.stroke();
  }
  for (let y = 0; y < H; y += H / 15) {
    ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(W, y); ctx.stroke();
  }
  ctx.restore();
  for (let i = 0; i < rndInt(8, 11); i++) {
    const c = pick(cyberColors);
    drawSpotBeam(ctx, W, H, rnd(0, W), rnd(0, H * 0.2), rnd(-0.5, 0.5), c, rnd(0.6, 0.9), W * rnd(0.12, 0.22));
  }
  for (let i = 0; i < rndInt(3, 5); i++) {
    const cx = rnd(W * 0.2, W * 0.8);
    const cy = rnd(H * 0.2, H * 0.8);
    const r = rnd(W * 0.05, W * 0.15);
    ctx.save();
    ctx.globalAlpha = rnd(0.6, 0.9);
    ctx.strokeStyle = pick(cyberColors);
    ctx.shadowColor = ctx.strokeStyle;
    ctx.shadowBlur = 20;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }
  drawParticles(ctx, W, H, pick(cyberColors), 100, 1, 3, 0.5);
}

function drawDeepSpaceBokeh(ctx, W, H, bgColors, lc) {
  const g = ctx.createRadialGradient(W / 2, H / 2, 0, W / 2, H / 2, Math.max(W, H));
  g.addColorStop(0, '#0a0a20');
  g.addColorStop(1, '#000005');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);
  // COVERAGE FLOOR (round 2): base 4.12-4.58, round 1 reached only 7.4-10.0.
  // 300-400 stars, 25-35 larger brighter blobs, 5 brighter streaks.
  for (let i = 0; i < rndInt(300, 400); i++) {
    const x = rnd(0, W), y = rnd(0, H), r = rnd(0.5, 3.5);
    ctx.save();
    ctx.globalAlpha = rnd(0.4, 1);
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
  const spaceColors = ['#4466ff', '#8844ff', '#44aaff', '#ff88cc'];
  for (let i = 0; i < rndInt(25, 35); i++) {
    const x = rnd(0, W), y = rnd(0, H), r = rnd(W * 0.05, W * 0.16);
    ctx.save();
    ctx.globalAlpha = rnd(0.3, 0.6);
    const bg = ctx.createRadialGradient(x, y, 0, x, y, r);
    bg.addColorStop(0, pick(spaceColors));
    bg.addColorStop(1, 'transparent');
    ctx.fillStyle = bg;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
  for (let i = 0; i < 5; i++) {
    const sx = rnd(0, W), sy = rnd(0, H);
    const ex = rnd(0, W), ey = rnd(0, H);
    ctx.save();
    ctx.globalAlpha = rnd(0.25, 0.45);
    const lg = ctx.createLinearGradient(sx, sy, ex, ey);
    lg.addColorStop(0, 'transparent');
    lg.addColorStop(0.5, pick(spaceColors));
    lg.addColorStop(1, 'transparent');
    ctx.strokeStyle = lg;
    ctx.lineWidth = rnd(30, 80);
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
  // COVERAGE FLOOR: base renders measured meanLum 7.03-9.72 — 7 beams
  // fading by 0.4 along their length left the bottom ~40% black. Brighter
  // wider beams, stronger source glows, denser floor smoke.
  for (let i = 0; i < n; i++) {
    const x = W * (i + 0.5) / n;
    drawSpotBeam(ctx, W, H, x, 0, rnd(-0.05, 0.05), rainbow[i], rnd(0.6, 0.9), W / n * rnd(0.8, 1.1));
    drawGlowCircle(ctx, x, 0, W / n * 0.3, rainbow[i], 0.9);
  }
  drawSmokeCloud(ctx, W / 2, H * 0.8, W, H, '#334455', 0.3, 1.0);
}

function drawMatrixRainGold(ctx, W, H, bgColors, lc) {
  // COVERAGE FLOOR (round 2): the worst base style (meanLum 0.38-0.68, fracLt12
  // 0.99) — 50-100 hairlines whose gradient was transparent at both ends
  // with only a short gold segment. Round 1 (150-220 threads) reached only
  // 9.1-10.6, so round 2 goes to 250-350 thicker brighter threads with a
  // longer bright segment, three glowing nodes per thread, more dust,
  // warm dark bg instead of pure black.
  drawBg(ctx, W, H, '#050400', '#0a0700');
  const threads = rndInt(300, 400);
  for (let i = 0; i < threads; i++) {
    const x = rnd(0, W);
    const topY = rnd(0, H * 0.3);
    const botY = rnd(H * 0.5, H);
    const alpha = rnd(0.4, 0.9);
    ctx.save();
    ctx.globalAlpha = alpha;
    const tg = ctx.createLinearGradient(x, topY, x, botY);
    tg.addColorStop(0, 'transparent');
    tg.addColorStop(0.25, '#ffcc44');
    tg.addColorStop(0.4, '#ffdd66');
    tg.addColorStop(0.6, '#ffaa00');
    tg.addColorStop(1, 'transparent');
    ctx.strokeStyle = tg;
    ctx.lineWidth = rnd(1.5, 3.5);
    ctx.beginPath();
    ctx.moveTo(x, topY); ctx.lineTo(x, botY);
    ctx.stroke();
    for (let k = 0; k < 3; k++) {
      const nodeY = rnd(topY, botY);
      ctx.globalAlpha = alpha * 0.9;
      ctx.fillStyle = '#ffdd66';
      ctx.shadowColor = '#ffcc00';
      ctx.shadowBlur = 8;
      ctx.beginPath();
      ctx.arc(x, nodeY, rnd(3, 7), 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }
  drawParticles(ctx, W, H, '#ffcc44', 200, 0.5, 2, 0.4);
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
  const [width, setWidth] = useState(DEFAULT_W);
  const [height, setHeight] = useState(DEFAULT_H);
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
        <SelectField label="Format" value={g.format} onChange={g.setFormat} options={['jpg', 'png', 'svg', 'eps']} />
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
