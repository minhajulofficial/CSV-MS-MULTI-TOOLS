/* eslint-disable */

import React, { useRef, useState, useEffect, useCallback } from 'react';
import { Lightbulb, Download, Play, Timer } from 'lucide-react';
import ToolPanel from './ToolPanel';
import { downloadCanvas, downloadBlob } from './utils';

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

function randomHslColor(excludeHues = [], sRange = [55, 90], lRange = [55, 78]) {
  let h;
  let tries = 0;
  do {
    h = randInt(0, 359);
    tries++;
  } while (excludeHues.some(e => Math.abs(e - h) < 28 || Math.abs(e - h) > 332) && tries < 30);
  const s = randInt(sRange[0], sRange[1]);
  const l = randInt(lRange[0], lRange[1]);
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

function hexToRgb(hex) {
  const m = hex.replace('#', '');
  return {
    r: parseInt(m.substring(0, 2), 16),
    g: parseInt(m.substring(2, 4), 16),
    b: parseInt(m.substring(4, 6), 16),
  };
}

function rgba(hex, a) {
  const { r, g, b } = hexToRgb(hex);
  return 'rgba(' + r + ',' + g + ',' + b + ',' + a + ')';
}

function lighten(hex, amount) {
  const { r, g, b } = hexToRgb(hex);
  const mix = (c) => Math.round(c + (255 - c) * amount);
  return '#' + mix(r).toString(16).padStart(2, '0') + mix(g).toString(16).padStart(2, '0') + mix(b).toString(16).padStart(2, '0');
}

function lerp(a, b, t) { return a + (b - a) * t; }

function layoutBeams(width, height, minCount, maxCount) {
  const count = randInt(minCount, maxCount);

  const topY = height * rand(0.02, 0.07);
  const floorYBase = height * rand(0.86, 0.94);

  const originSlots = shuffle(Array.from({ length: count }, (_, i) => i));
  const floorSlots = shuffle(Array.from({ length: count }, (_, i) => i));

  const beams = [];
  for (let i = 0; i < count; i++) {
    const oSlot = originSlots[i];
    const fSlot = floorSlots[i];
    const ox = lerp(width * 0.08, width * 0.92, count === 1 ? 0.5 : oSlot / (count - 1)) + rand(-width * 0.02, width * 0.02);
    const fx = lerp(width * 0.02, width * 0.98, count === 1 ? 0.5 : fSlot / (count - 1)) + rand(-width * 0.03, width * 0.03);
    const oy = topY + rand(-height * 0.015, height * 0.015);
    const fy = floorYBase + rand(-height * 0.05, height * 0.05);

    const ow = Math.max(2, width * rand(0.004, 0.009));
    const fw = width * rand(0.022, 0.075);

    const dustCount = randInt(14, 26);
    const dust = [];
    for (let d = 0; d < dustCount; d++) {
      const t = rand(0.08, 0.97);
      const halfW = lerp(ow, fw, t) / 2;
      dust.push({
        t,
        offset: rand(-1, 1) * halfW * rand(0.2, 0.9),
        r: rand(0.6, 2.4) * (width / 1200),
        alpha: rand(0.08, 0.35),
      });
    }

    beams.push({
      ox, oy, fx, fy, ow, fw,
      housing: { w: width * rand(0.014, 0.022), h: height * rand(0.02, 0.032) },
      flareR: Math.min(width, height) * rand(0.018, 0.03),
      poolRx: fw * rand(1.3, 1.9),
      poolRy: fw * rand(0.5, 0.75),
      dust,
      spikeCount: randInt(5, 8),
      spikeLen: Math.min(width, height) * rand(0.05, 0.09),
    });
  }
  return { beams, topY, floorYBase };
}

function averagePoint(pts) {
  let x = 0, y = 0;
  for (const p of pts) { x += p.x; y += p.y; }
  return { x: x / pts.length, y: y / pts.length };
}

function buildPalette(n, excludeHue, forcedHex) {
  if (forcedHex) return new Array(n).fill(forcedHex);
  const used = excludeHue != null ? [excludeHue] : [];
  const colors = [];
  for (let i = 0; i < n; i++) {
    const c = randomHslColor(used, [55, 95], [58, 80]);
    used.push(c.h);
    colors.push(hslToHex(c.h, c.s, c.l));
  }
  return colors;
}

function drawAmbient(c, design) {
  const { x, y, r, color } = design.ambient;
  const g = c.createRadialGradient(x, y, 0, x, y, r);
  g.addColorStop(0, rgba(color, 0.18));
  g.addColorStop(0.55, rgba(color, 0.07));
  g.addColorStop(1, rgba(color, 0));
  c.globalCompositeOperation = 'lighter';
  c.fillStyle = g;
  c.fillRect(0, 0, design.width, design.height);
}

function drawBeam(c, b) {
  c.globalCompositeOperation = 'lighter';

  let g = c.createLinearGradient(b.ox, b.oy, b.fx, b.fy);
  g.addColorStop(0, rgba(b.color, 0.8));
  g.addColorStop(0.12, rgba(b.color, 0.45));
  g.addColorStop(0.45, rgba(b.color, 0.16));
  g.addColorStop(1, rgba(b.color, 0.02));
  c.fillStyle = g;
  c.beginPath();
  c.moveTo(b.ox - b.ow / 2, b.oy);
  c.lineTo(b.ox + b.ow / 2, b.oy);
  c.lineTo(b.fx + b.fw / 2, b.fy);
  c.lineTo(b.fx - b.fw / 2, b.fy);
  c.closePath();
  c.fill();

  const ow2 = b.ow * 0.4, fw2 = b.fw * 0.32;
  g = c.createLinearGradient(b.ox, b.oy, b.fx, b.fy);
  g.addColorStop(0, rgba(b.coreColor, 0.92));
  g.addColorStop(0.2, rgba(b.coreColor, 0.45));
  g.addColorStop(1, rgba(b.coreColor, 0.03));
  c.fillStyle = g;
  c.beginPath();
  c.moveTo(b.ox - ow2 / 2, b.oy);
  c.lineTo(b.ox + ow2 / 2, b.oy);
  c.lineTo(b.fx + fw2 / 2, b.fy);
  c.lineTo(b.fx - fw2 / 2, b.fy);
  c.closePath();
  c.fill();

  const dx = b.fx - b.ox, dy = b.fy - b.oy;
  const len = Math.hypot(dx, dy) || 1;
  const px = -dy / len, py = dx / len;
  c.fillStyle = rgba(b.coreColor, 1);
  for (const d of b.dust) {
    const bx = lerp(b.ox, b.fx, d.t) + px * d.offset;
    const by = lerp(b.oy, b.fy, d.t) + py * d.offset;
    c.globalAlpha = d.alpha;
    c.beginPath();
    c.arc(bx, by, d.r, 0, Math.PI * 2);
    c.fill();
  }
  c.globalAlpha = 1;
}

function drawFloorPool(c, b) {
  c.globalCompositeOperation = 'lighter';
  c.save();
  c.translate(b.fx, b.fy);
  c.scale(1, b.poolRy / b.poolRx);
  const g = c.createRadialGradient(0, 0, 0, 0, 0, b.poolRx);
  g.addColorStop(0, rgba(lighten(b.color, 0.5), 0.7));
  g.addColorStop(0.55, rgba(b.color, 0.3));
  g.addColorStop(1, rgba(b.color, 0));
  c.fillStyle = g;
  c.beginPath();
  c.arc(0, 0, b.poolRx, 0, Math.PI * 2);
  c.fill();
  c.restore();
}

function drawHousing(c, b) {
  c.globalCompositeOperation = 'source-over';
  c.fillStyle = '#15151b';
  const w = b.housing.w, h = b.housing.h;
  c.fillRect(b.ox - w / 2, b.oy - h * 0.85, w, h);
}

function drawFlare(c, b) {
  c.globalCompositeOperation = 'lighter';
  let g = c.createRadialGradient(b.ox, b.oy, 0, b.ox, b.oy, b.flareR);
  g.addColorStop(0, rgba('#ffffff', 0.95));
  g.addColorStop(0.25, rgba(b.color, 0.6));
  g.addColorStop(1, rgba(b.color, 0));
  c.fillStyle = g;
  c.beginPath();
  c.arc(b.ox, b.oy, b.flareR, 0, Math.PI * 2);
  c.fill();

  const baseAngle = Math.random() * Math.PI * 2;
  for (let i = 0; i < b.spikeCount; i++) {
    const ang = baseAngle + (i / b.spikeCount) * Math.PI * 2;
    const tipX = b.ox + Math.cos(ang) * b.spikeLen;
    const tipY = b.oy + Math.sin(ang) * b.spikeLen;
    const spread = 0.05;
    const p1x = b.ox + Math.cos(ang + spread) * b.flareR * 0.3;
    const p1y = b.oy + Math.sin(ang + spread) * b.flareR * 0.3;
    const p2x = b.ox + Math.cos(ang - spread) * b.flareR * 0.3;
    const p2y = b.oy + Math.sin(ang - spread) * b.flareR * 0.3;
    const sg = c.createLinearGradient(b.ox, b.oy, tipX, tipY);
    sg.addColorStop(0, rgba('#ffffff', 0.55));
    sg.addColorStop(1, rgba(b.color, 0));
    c.fillStyle = sg;
    c.beginPath();
    c.moveTo(p1x, p1y);
    c.lineTo(tipX, tipY);
    c.lineTo(p2x, p2y);
    c.closePath();
    c.fill();
  }

  c.fillStyle = rgba('#ffffff', 0.95);
  c.beginPath();
  c.arc(b.ox, b.oy, b.flareR * 0.16, 0, Math.PI * 2);
  c.fill();
}

function renderDesign(c, design, transparentBg = false) {
  c.globalCompositeOperation = 'source-over';
  c.clearRect(0, 0, design.width, design.height);
  if (!transparentBg) {
    c.fillStyle = design.bg;
    c.fillRect(0, 0, design.width, design.height);
  }
  drawAmbient(c, design);
  for (const b of design.beams) drawBeam(c, b);
  for (const b of design.beams) drawFloorPool(c, b);
  for (const b of design.beams) drawHousing(c, b);
  for (const b of design.beams) drawFlare(c, b);
  c.globalCompositeOperation = 'source-over';
  c.globalAlpha = 1;
}

function buildSVG(design) {
  let gid = 0;
  const defs = [];
  const body = [];
  const nextId = (prefix) => prefix + (gid++);

  function linearGrad(id, x1, y1, x2, y2, stops) {
    defs.push('<linearGradient id="' + id + '" gradientUnits="userSpaceOnUse" x1="' + x1.toFixed(2) + '" y1="' + y1.toFixed(2) + '" x2="' + x2.toFixed(2) + '" y2="' + y2.toFixed(2) + '">' +
      stops.map(s => '<stop offset="' + s.o + '" stop-color="' + s.c + '" stop-opacity="' + s.a + '"/>').join('') +
      '</linearGradient>');
  }
  function radialGradUser(id, cx, cy, r, stops) {
    defs.push('<radialGradient id="' + id + '" gradientUnits="userSpaceOnUse" cx="' + cx.toFixed(2) + '" cy="' + cy.toFixed(2) + '" r="' + r.toFixed(2) + '">' +
      stops.map(s => '<stop offset="' + s.o + '" stop-color="' + s.c + '" stop-opacity="' + s.a + '"/>').join('') +
      '</radialGradient>');
  }
  function radialGrad(id, stops) {
    defs.push('<radialGradient id="' + id + '">' +
      stops.map(s => '<stop offset="' + s.o + '" stop-color="' + s.c + '" stop-opacity="' + s.a + '"/>').join('') +
      '</radialGradient>');
  }

  const amb = design.ambient;
  const ambId = nextId('amb');
  radialGradUser(ambId, amb.x, amb.y, amb.r, [
    { o: '0%', c: amb.color, a: 0.18 },
    { o: '55%', c: amb.color, a: 0.07 },
    { o: '100%', c: amb.color, a: 0 },
  ]);
  body.push('<rect x="0" y="0" width="' + design.width + '" height="' + design.height + '" fill="url(#' + ambId + ')"/>');

  for (const b of design.beams) {
    const outerId = nextId('beamOuter');
    linearGrad(outerId, b.ox, b.oy, b.fx, b.fy, [
      { o: '0%', c: b.color, a: 0.8 },
      { o: '12%', c: b.color, a: 0.45 },
      { o: '45%', c: b.color, a: 0.16 },
      { o: '100%', c: b.color, a: 0.02 },
    ]);
    body.push('<polygon fill="url(#' + outerId + ')" points="' + (b.ox - b.ow / 2).toFixed(2) + ',' + b.oy.toFixed(2) + ' ' + (b.ox + b.ow / 2).toFixed(2) + ',' + b.oy.toFixed(2) + ' ' + (b.fx + b.fw / 2).toFixed(2) + ',' + b.fy.toFixed(2) + ' ' + (b.fx - b.fw / 2).toFixed(2) + ',' + b.fy.toFixed(2) + '"/>');

    const coreId = nextId('beamCore');
    const ow2 = b.ow * 0.4, fw2 = b.fw * 0.32;
    linearGrad(coreId, b.ox, b.oy, b.fx, b.fy, [
      { o: '0%', c: b.coreColor, a: 0.92 },
      { o: '20%', c: b.coreColor, a: 0.45 },
      { o: '100%', c: b.coreColor, a: 0.03 },
    ]);
    body.push('<polygon fill="url(#' + coreId + ')" points="' + (b.ox - ow2 / 2).toFixed(2) + ',' + b.oy.toFixed(2) + ' ' + (b.ox + ow2 / 2).toFixed(2) + ',' + b.oy.toFixed(2) + ' ' + (b.fx + fw2 / 2).toFixed(2) + ',' + b.fy.toFixed(2) + ' ' + (b.fx - fw2 / 2).toFixed(2) + ',' + b.fy.toFixed(2) + '"/>');

    const dx = b.fx - b.ox, dy = b.fy - b.oy;
    const len = Math.hypot(dx, dy) || 1;
    const px = -dy / len, py = dx / len;
    const dustCircles = b.dust.map(d => {
      const bx = lerp(b.ox, b.fx, d.t) + px * d.offset;
      const by = lerp(b.oy, b.fy, d.t) + py * d.offset;
      return '<circle cx="' + bx.toFixed(2) + '" cy="' + by.toFixed(2) + '" r="' + d.r.toFixed(2) + '" fill="' + b.coreColor + '" fill-opacity="' + d.alpha.toFixed(2) + '"/>';
    }).join('');
    body.push(dustCircles);
  }

  for (const b of design.beams) {
    const poolId = nextId('pool');
    radialGrad(poolId, [
      { o: '0%', c: '#ffffff', a: 0.7 },
      { o: '55%', c: b.color, a: 0.3 },
      { o: '100%', c: b.color, a: 0 },
    ]);
    body.push('<ellipse cx="' + b.fx.toFixed(2) + '" cy="' + b.fy.toFixed(2) + '" rx="' + b.poolRx.toFixed(2) + '" ry="' + b.poolRy.toFixed(2) + '" fill="url(#' + poolId + ')"/>');
  }

  for (const b of design.beams) {
    body.push('<rect x="' + (b.ox - b.housing.w / 2).toFixed(2) + '" y="' + (b.oy - b.housing.h * 0.85).toFixed(2) + '" width="' + b.housing.w.toFixed(2) + '" height="' + b.housing.h.toFixed(2) + '" fill="#15151b"/>');
  }

  for (const b of design.beams) {
    const flareId = nextId('flare');
    radialGradUser(flareId, b.ox, b.oy, b.flareR, [
      { o: '0%', c: '#ffffff', a: 0.95 },
      { o: '25%', c: b.color, a: 0.6 },
      { o: '100%', c: b.color, a: 0 },
    ]);
    body.push('<circle cx="' + b.ox.toFixed(2) + '" cy="' + b.oy.toFixed(2) + '" r="' + b.flareR.toFixed(2) + '" fill="url(#' + flareId + ')"/>');

    const baseAngle = Math.random() * Math.PI * 2;
    for (let i = 0; i < b.spikeCount; i++) {
      const ang = baseAngle + (i / b.spikeCount) * Math.PI * 2;
      const tipX = b.ox + Math.cos(ang) * b.spikeLen;
      const tipY = b.oy + Math.sin(ang) * b.spikeLen;
      const spread = 0.05;
      const p1x = b.ox + Math.cos(ang + spread) * b.flareR * 0.3;
      const p1y = b.oy + Math.sin(ang + spread) * b.flareR * 0.3;
      const p2x = b.ox + Math.cos(ang - spread) * b.flareR * 0.3;
      const p2y = b.oy + Math.sin(ang - spread) * b.flareR * 0.3;
      const spikeId = nextId('spike');
      linearGrad(spikeId, b.ox, b.oy, tipX, tipY, [
        { o: '0%', c: '#ffffff', a: 0.55 },
        { o: '100%', c: b.color, a: 0 },
      ]);
      body.push('<polygon fill="url(#' + spikeId + ')" points="' + p1x.toFixed(2) + ',' + p1y.toFixed(2) + ' ' + tipX.toFixed(2) + ',' + tipY.toFixed(2) + ' ' + p2x.toFixed(2) + ',' + p2y.toFixed(2) + '"/>');
    }

    body.push('<circle cx="' + b.ox.toFixed(2) + '" cy="' + b.oy.toFixed(2) + '" r="' + (b.flareR * 0.16).toFixed(2) + '" fill="#ffffff" fill-opacity="0.95"/>');
  }

  const bgRect = '<rect x="0" y="0" width="' + design.width + '" height="' + design.height + '" fill="' + design.bg + '" fill-opacity="0"/>';

  return [
    '<?xml version="1.0" encoding="UTF-8" standalone="no"?>',
    '<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" version="1.1" width="' + design.width + '" height="' + design.height + '" viewBox="0 0 ' + design.width + ' ' + design.height + '">',
    '<title>Stage Spotlight Beams</title>',
    '<defs>' + defs.join('') + '</defs>',
    bgRect,
    body.join('\n'),
    '</svg>',
  ].join('\n');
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

const FOLDER_WORDS = ['Batch', 'Set', 'Drop', 'Series', 'Pack', 'Session', 'Mix', 'Rig'];

export default function StageSpotlight() {
  const canvasRef = useRef(null);
  const latestRef = useRef(() => {});
  const designRef = useRef(null);

  const [lockSize, setLockSize] = useState(false);
  const [width, setWidth] = useState('1400');
  const [height, setHeight] = useState('900');
  const [lockBg, setLockBg] = useState(false);
  const [bgColor, setBgColor] = useState('#05060c');
  const [lockBeam, setLockBeam] = useState(false);
  const [beamColor, setBeamColor] = useState('#8fc7ff');
  const [format, setFormat] = useState('random');
  const [minBeams, setMinBeams] = useState('5');
  const [maxBeams, setMaxBeams] = useState('10');
  const [auto, setAuto] = useState(false);
  const [autoDownload, setAutoDownload] = useState(false);
  const [interval, setInterval] = useState('2');
  const [info, setInfo] = useState('');
  const [status, setStatus] = useState('Ready to generate a stage spotlight scene.');

  let lastSignature = '';

  const generateAndRender = useCallback((download = false) => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const pickDim = (v, lo, hi) => {
      if (lockSize) return Math.max(200, parseInt(v || '900', 10) || 900);
      return randInt(lo, hi);
    };

    const designWidth = pickDim(width, 700, 2200);
    const designHeight = pickDim(height, 500, 1600);

    let bgHex, bgHue;
    if (lockBg) {
      bgHex = bgColor;
      bgHue = null;
    } else {
      const bg = randomHslColor([], [15, 55], [3, 10]);
      bgHex = hslToHex(bg.h, bg.s, bg.l);
      bgHue = bg.h;
      setBgColor(bgHex);
    }

    const mn = Math.max(2, parseInt(minBeams, 10) || 5);
    const mx = Math.max(mn, parseInt(maxBeams, 10) || 10);
    const layout = layoutBeams(designWidth, designHeight, mn, mx);

    const forcedColor = lockBeam ? beamColor : null;
    const palette = buildPalette(layout.beams.length, bgHue, forcedColor);
    layout.beams.forEach((b, i) => {
      b.color = palette[i];
      b.coreColor = lighten(b.color, 0.6);
    });
    if (!forcedColor && palette[0]) setBeamColor(palette[0]);

    const ambientColor = lighten(pick(palette.length ? palette : ['#8fc7ff']), 0.05);
    const floorPts = layout.beams.map(b => ({ x: b.fx, y: b.fy }));
    const ambientCenter = floorPts.length ? averagePoint(floorPts) : { x: designWidth / 2, y: designHeight * 0.85 };

    let fmt = format;
    if (fmt === 'random') fmt = pick(['png', 'jpg', 'svg']);

    const design = {
      width: designWidth, height: designHeight, bg: bgHex, format: fmt,
      beams: layout.beams,
      ambient: { x: ambientCenter.x, y: designHeight * 0.8, r: designWidth * 0.55, color: ambientColor },
    };

    const sig = JSON.stringify({ w: designWidth, h: designHeight, bg: bgHex, beams: layout.beams.map(b => [Math.round(b.ox), Math.round(b.fx), Math.round(b.fw), b.color]) });
    if (sig === lastSignature && layout.beams.length) {
      layout.beams[0].fx = Math.min(designWidth - 4, layout.beams[0].fx + 9);
    }
    lastSignature = sig;

    designRef.current = design;

    canvas.width = designWidth;
    canvas.height = designHeight;
    const ctx = canvas.getContext('2d');
    renderDesign(ctx, design, false);

    setInfo(designWidth + ' × ' + designHeight + 'px · ' + design.format.toUpperCase());
    setStatus(layout.beams.length + ' beams · format ' + design.format.toUpperCase());

    if (download) exportDesign(design);
  }, [lockSize, width, height, lockBg, bgColor, lockBeam, beamColor, format, minBeams, maxBeams]);

  latestRef.current = generateAndRender;

  useEffect(() => {
    latestRef.current(false);
  }, []);

  useEffect(() => {
    if (!auto) return;
    const id = setInterval(() => latestRef.current(autoDownload), parseFloat(interval) * 1000);
    return () => clearInterval(id);
  }, [auto, autoDownload, interval]);

  function exportDesign(design) {
    const folder = pick(FOLDER_WORDS) + '-' + randInt(1000, 9999);
    const fname = 'stage-light-' + Date.now() + '-' + randInt(100, 999) + '.' + (design.format === 'jpg' ? 'jpg' : design.format);
    if (design.format === 'svg') {
      downloadBlob(new Blob([buildSVG(design)], { type: 'image/svg+xml' }), fname);
      return;
    }
    const canvas = canvasRef.current;
    if (!canvas) return;
    if (design.format === 'png') {
      canvas.width = design.width;
      canvas.height = design.height;
      const ctx = canvas.getContext('2d');
      renderDesign(ctx, design, true);
    }
    downloadCanvas(canvas, fname, design.format);
  }

  function handleGenerate() {
    generateAndRender(false);
  }

  function handleDownload() {
    const design = designRef.current;
    if (!design) return;
    exportDesign(design);
  }

  const numField = (label, value, onChange) => (
    <label className="flex items-center justify-between gap-2">
      <span className="text-[11px] text-gray-600 dark:text-gray-300">{label}</span>
      <input type="number" value={value} onChange={(e) => onChange(e.target.value)} disabled={lockSize} className={inputCls + ' w-24'} />
    </label>
  );

  return (
    <ToolPanel
      icon={Lightbulb}
      title="Stage Spotlight Beam Generator"
      subtitle="Concert-style light cones, floor pools and lens flares"
      accent="from-sky-400 to-blue-600"
    >
      <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_340px] gap-5">
        <div className="min-w-0">
          <div className="rounded-2xl overflow-hidden border border-gray-200 dark:border-gray-800 bg-gray-50 dark:bg-gray-800/40 mb-3">
            <canvas ref={canvasRef} style={{ width: '100%', height: 'auto', borderRadius: '0.75rem' }} className="block" />
          </div>
          <div className="flex flex-wrap items-center gap-2 mb-3">
            <button onClick={handleGenerate} className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl text-xs font-bold uppercase tracking-wider bg-gradient-to-r from-green-400 to-emerald-600 text-white shadow-md hover:opacity-90 transition-opacity">
              <Lightbulb size={14} /> Generate
            </button>
            <button onClick={() => setAuto(a => !a)} className={'inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl text-xs font-bold uppercase tracking-wider border transition-colors ' + (auto ? 'border-red-300 dark:border-red-800 text-red-500 bg-red-50 dark:bg-red-900/10' : 'border-gray-200 dark:border-gray-700 text-gray-700 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-gray-800')}>
              <Play size={13} /> {auto ? 'Auto On' : 'Auto Off'}
            </button>
            <button onClick={handleDownload} className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl text-xs font-bold uppercase tracking-wider bg-gradient-to-r from-violet-500 to-purple-500 text-white shadow-md hover:opacity-90 transition-opacity">
              <Download size={14} /> Download
            </button>
          </div>
          {info && <p className="text-[10px] text-gray-500 dark:text-gray-400">{info}</p>}
          <p className="text-[10px] text-gray-400 dark:text-gray-500 mt-1">{status}</p>
        </div>

        <aside className="bg-white dark:bg-gray-900 rounded-2xl border border-gray-200 dark:border-gray-800 p-4 md:p-5 h-fit lg:sticky lg:top-[72px] space-y-4">
          <Section title="Canvas Size">
            <Toggle checked={lockSize} onChange={setLockSize} label="Lock size (no random)" />
            {numField('Width', width, setWidth)}
            {numField('Height', height, setHeight)}
          </Section>
          <Section title="Colors">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] text-gray-600 dark:text-gray-300">Background</span>
              <div className="flex items-center gap-2">
                <input type="color" value={bgColor} onChange={(e) => setBgColor(e.target.value)} disabled={!lockBg} className="h-8 w-14 rounded border border-gray-200 dark:border-gray-700 bg-transparent cursor-pointer" />
                <input type="checkbox" checked={lockBg} onChange={(e) => setLockBg(e.target.checked)} className="accent-green-500" />
              </div>
            </div>
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] text-gray-600 dark:text-gray-300">Beam</span>
              <div className="flex items-center gap-2">
                <input type="color" value={beamColor} onChange={(e) => setBeamColor(e.target.value)} disabled={!lockBeam} className="h-8 w-14 rounded border border-gray-200 dark:border-gray-700 bg-transparent cursor-pointer" />
                <input type="checkbox" checked={lockBeam} onChange={(e) => setLockBeam(e.target.checked)} className="accent-green-500" />
              </div>
            </div>
          </Section>
          <Section title="File Format">
            <select value={format} onChange={(e) => setFormat(e.target.value)} className={inputCls}>
              <option value="random">Random (PNG / JPG / SVG)</option>
              <option value="png">PNG (Transparent)</option>
              <option value="jpg">JPG</option>
              <option value="svg">SVG (Vector)</option>
            </select>
          </Section>
          <Section title="Beam Count">
            {numField('Min', minBeams, setMinBeams)}
            {numField('Max', maxBeams, setMaxBeams)}
          </Section>
          <Section icon={Timer} title="Auto Generate">
            <Toggle checked={autoDownload} onChange={setAutoDownload} label="Auto download each tick" />
            <label className="flex items-center justify-between gap-2">
              <span className="text-[11px] text-gray-600 dark:text-gray-300">Interval (s)</span>
              <input type="range" min="0.5" max="10" step="0.5" value={interval} onChange={(e) => setInterval(e.target.value)} className="w-28 accent-green-500" />
            </label>
          </Section>
        </aside>
      </div>
    </ToolPanel>
  );
}
