/* eslint-disable */

import React, { useRef, useState, useEffect, useCallback } from 'react';
import { MessageSquare, Download, Palette, Ruler, Layers, Sparkles, RefreshCw } from 'lucide-react';
import ToolPanel from './ToolPanel';
import { downloadCanvas, downloadBlob } from './utils';

const shapeTypes = [
  'rounded', 'oval', 'angular', 'burst', 'cloud', 'thought',
  'capsule', 'tall', 'comic', 'leaf', 'tag', 'square',
  'quote', 'ribbon', 'blob', 'hex', 'flower', 'starburst',
  'softCloud', 'doubleTail', 'ticket', 'shield', 'pebble', 'wave'
];
const textureTypes = [
  'crumple', 'grid', 'lined', 'fabric', 'dots', 'crosshatch',
  'foil', 'grain', 'creases', 'solid', 'diagonal', 'woven',
  'fibers', 'speckles', 'patchwork'
];
const sizePresets = [
  [2400, 2400], [3000, 2000], [3200, 2400], [3600, 2400],
  [4000, 3000], [4200, 2400], [5000, 3000], [3000, 4000],
  [5600, 3600], [6000, 4000], [4800, 4800]
];
const randomFormats = ['png', 'jpg', 'svg'];

function hashString(str) {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}
function mulberry32(seed) {
  return function random() {
    let t = seed += 0x6D2B79F5;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
function makeSeed() {
  const a = new Uint32Array(4);
  crypto.getRandomValues(a);
  return Array.from(a).map(v => v.toString(16).padStart(8, '0')).join('');
}
function clamp(n, min, max) { return Math.max(min, Math.min(max, n)); }
function pick(arr, rnd) { return arr[Math.floor(rnd() * arr.length)]; }
function esc(str) { return String(str).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&apos;'}[c])); }
function hex2(n) { return clamp(Math.round(n), 0, 255).toString(16).padStart(2, '0'); }
function hslToHex(h, s, l) {
  h = ((h % 360) + 360) % 360;
  s = clamp(s, 0, 100) / 100;
  l = clamp(l, 0, 100) / 100;
  const c = (1 - Math.abs(2 * l - 1)) * s;
  const x = c * (1 - Math.abs((h / 60) % 2 - 1));
  const m = l - c / 2;
  let r = 0, g = 0, b = 0;
  if (h < 60) [r,g,b] = [c,x,0];
  else if (h < 120) [r,g,b] = [x,c,0];
  else if (h < 180) [r,g,b] = [0,c,x];
  else if (h < 240) [r,g,b] = [0,x,c];
  else if (h < 300) [r,g,b] = [x,0,c];
  else [r,g,b] = [c,0,x];
  return `#${hex2((r+m)*255)}${hex2((g+m)*255)}${hex2((b+m)*255)}`.toUpperCase();
}
function hslColor(index, seed, saturation = 67, lightness = 56) {
  const base = hashString(seed) % 360;
  const hue = (base + index * 137.50776405) % 360;
  return hslToHex(hue, saturation, lightness);
}

function shapeGeometry(type, rnd) {
  const j = (amount = 38) => (rnd() - .5) * amount;
  switch (type) {
    case 'oval':
      return `<path d="M ${120+j()} 330 C ${120+j()} 120, ${300+j()} 55, ${520+j()} 65 C ${795+j()} 65, ${920+j()} 170, ${900+j()} 350 C ${882+j()} 520, ${720+j()} 600, ${505+j()} 590 C ${390+j()} 585, ${310+j()} 560, ${250+j()} 535 L ${170+j()} 660 L ${182+j()} 505 C ${115+j()} 460, ${92+j()} 410, ${120+j()} 330 Z"/>`;
    case 'angular':
      return `<path d="M ${80+j()} ${150+j()} L ${350+j()} ${70+j()} L ${760+j()} ${105+j()} L ${930+j()} ${250+j()} L ${860+j()} ${510+j()} L ${560+j()} ${575+j()} L ${390+j()} ${550+j()} L ${260+j()} ${655+j()} L ${280+j()} ${525+j()} L ${95+j()} ${450+j()} Z"/>`;
    case 'burst':
    case 'starburst': {
      const pts = [];
      const cx = 500, cy = 320;
      const spikes = type === 'starburst' ? 18 + Math.floor(rnd()*7) : 12 + Math.floor(rnd() * 7);
      for (let i = 0; i < spikes * 2; i++) {
        const angle = -Math.PI / 2 + i * Math.PI / spikes;
        const outer = type === 'starburst' ? 300 + rnd()*28 : 285 + rnd()*38;
        const inner = type === 'starburst' ? 205 + rnd()*25 : 190 + rnd()*35;
        const radius = i % 2 === 0 ? outer : inner;
        pts.push(`${(cx + Math.cos(angle)*radius).toFixed(1)},${(cy + Math.sin(angle)*radius).toFixed(1)}`);
      }
      pts.push(`470,603`, `430,690`, `548,600`);
      return `<polygon points="${pts.join(' ')}"/>`;
    }
    case 'cloud':
      return `<path d="M 190 470 C 90 450, 88 325, 180 292 C 115 205, 225 112, 330 155 C 365 55, 535 50, 590 150 C 690 85, 825 155, 804 260 C 925 270, 950 420, 850 475 C 755 565, 330 585, 190 470 Z M 340 530 L 265 665 L 425 565 Z"/>`;
    case 'softCloud':
      return `<path d="M 205 505 C 105 500, 70 405, 132 330 C 82 238, 178 145, 285 170 C 330 65, 485 55, 555 148 C 645 72, 800 118, 815 230 C 920 235, 957 355, 900 435 C 865 535, 725 575, 520 565 C 380 570, 278 545, 205 505 Z M 610 548 C 675 605, 725 650, 805 675 C 735 610, 720 565, 725 535 Z"/>`;
    case 'thought':
      return `<ellipse cx="520" cy="300" rx="365" ry="235"/><circle cx="270" cy="535" r="72"/><circle cx="178" cy="625" r="38"/>`;
    case 'capsule':
      return `<path d="M 175 105 C 95 105, 60 180, 65 320 C 70 485, 120 565, 225 570 L 760 570 C 885 565, 930 480, 930 320 C 930 160, 865 100, 750 100 Z M 730 565 L 830 680 L 842 530 Z"/>`;
    case 'tall':
      return `<path d="M 215 65 C 110 70, 80 145, 92 250 L 128 545 C 142 640, 230 670, 330 648 L 625 590 C 720 570, 760 495, 750 390 L 720 120 C 710 45, 625 28, 520 40 Z M 540 585 L 615 690 L 646 560 Z"/>`;
    case 'comic':
      return `<path d="M 155 120 L 335 82 L 440 125 L 580 70 L 720 112 L 885 95 L 915 230 L 870 330 L 920 465 L 760 545 L 625 535 L 510 610 L 380 565 L 265 610 L 180 520 L 82 460 L 115 330 L 75 240 Z M 305 555 L 255 690 L 405 585 Z"/>`;
    case 'leaf':
      return `<path d="M 120 340 C 135 110, 360 42, 670 92 C 850 125, 930 230, 890 390 C 850 535, 700 600, 470 580 C 340 570, 255 525, 205 470 L 92 605 L 135 445 C 105 410, 112 375, 120 340 Z"/>`;
    case 'tag':
      return `<path d="M 95 135 L 735 82 L 920 215 L 865 505 L 600 580 L 315 550 L 150 610 L 180 500 L 75 385 Z"/>`;
    case 'square':
      return `<path d="M 145 85 Q 70 105 82 205 L 110 480 Q 120 575 230 585 L 690 575 Q 855 568 880 445 L 915 215 Q 930 105 805 88 Z M 650 570 L 780 685 L 785 545 Z"/>`;
    case 'quote':
      return `<path d="M 110 115 Q 75 115 75 165 L 75 470 Q 75 525 130 525 L 420 525 Q 470 525 470 475 L 470 165 Q 470 115 420 115 Z M 235 515 L 160 655 L 320 525 Z M 555 115 Q 520 115 520 165 L 520 470 Q 520 525 575 525 L 865 525 Q 920 525 920 470 L 920 165 Q 920 115 865 115 Z M 705 515 L 635 650 L 790 525 Z"/>`;
    case 'ribbon':
      return `<path d="M 90 150 L 795 92 Q 900 85 920 185 L 875 480 Q 860 565 755 570 L 180 585 Q 85 580 72 490 Z M 720 555 L 870 675 L 830 520 Z"/>`;
    case 'blob':
      return `<path d="M 165 140 C 270 48, 420 75, 505 115 C 610 35, 790 75, 855 175 C 955 280, 895 430, 820 505 C 705 615, 540 560, 430 590 C 275 635, 100 550, 95 390 C 85 280, 90 210, 165 140 Z M 245 535 C 205 610, 175 655, 115 688 C 205 660, 275 618, 330 555 Z"/>`;
    case 'hex':
      return `<path d="M 205 95 L 760 80 L 920 245 L 855 505 L 620 585 L 230 565 L 80 400 L 105 210 Z M 300 548 L 235 680 L 390 565 Z"/>`;
    case 'flower': {
      const pts = [];
      const petals = 12 + Math.floor(rnd()*6);
      for (let i=0;i<petals*3;i++) {
        const a = -Math.PI/2 + i*Math.PI*2/(petals*3);
        const phase = i%3;
        const r = phase===0 ? 300 : (phase===1 ? 240 : 225);
        pts.push(`${(500+Math.cos(a)*(r+j(18))).toFixed(1)},${(320+Math.sin(a)*(r+j(18))).toFixed(1)}`);
      }
      pts.push('470,605','420,690','550,600');
      return `<polygon points="${pts.join(' ')}"/>`;
    }
    case 'doubleTail':
      return `<path d="M 125 100 Q 70 115 78 210 L 98 460 Q 105 560 215 570 L 770 570 Q 900 565 915 445 L 925 210 Q 930 95 805 88 Z M 315 555 L 215 675 L 405 575 Z M 690 555 L 795 675 L 785 535 Z"/>`;
    case 'ticket':
      return `<path d="M 120 115 L 880 115 L 880 220 C 805 220 805 330 880 330 L 880 545 L 120 545 L 120 420 C 195 420 195 310 120 310 Z M 620 535 L 740 685 L 760 520 Z"/>`;
    case 'shield':
      return `<path d="M 150 90 L 850 90 L 900 255 C 890 430 745 550 500 625 C 255 550 110 430 100 255 Z M 420 585 L 355 685 L 530 615 Z"/>`;
    case 'pebble':
      return `<path d="M 150 215 C 190 65 390 65 520 90 C 710 38 900 125 905 305 C 925 470 795 575 620 575 C 485 625 285 585 170 500 C 70 425 70 305 150 215 Z M 300 530 L 250 670 L 405 565 Z"/>`;
    case 'wave':
      return `<path d="M 85 175 C 220 75 325 145 455 95 C 610 35 730 130 900 110 L 915 460 C 780 555 640 500 510 565 C 350 625 230 515 85 555 Z M 625 545 L 760 685 L 770 515 Z"/>`;
    case 'rounded':
    default:
      return `<path d="M ${150+j()} 95 Q ${70+j()} 110 ${80+j()} 215 L ${105+j()} 450 Q ${112+j()} 565 ${235+j()} 575 L ${690+j()} 570 Q ${860+j()} 570 ${890+j()} 445 L ${915+j()} 220 Q ${925+j()} 105 ${790+j()} 90 Z M ${650+j()} 565 L ${785+j()} 680 L ${770+j()} 535 Z"/>`;
  }
}

function textureDefs(id, type, color, rnd) {
  const grid = 18 + Math.floor(rnd()*28);
  const angle = Math.floor(rnd()*76)-38;
  const foil1 = hslToHex(Math.floor(rnd()*360), 24, 88);
  const foil2 = hslToHex(Math.floor(rnd()*360), 38, 58);
  let pattern;
  switch (type) {
    case 'grid':
      pattern = `<pattern id="${id}-pattern" width="${grid}" height="${grid}" patternUnits="userSpaceOnUse"><path d="M ${grid} 0 L 0 0 0 ${grid}" fill="none" stroke="#2D8B8B" stroke-opacity="0.24" stroke-width="2"/></pattern>`; break;
    case 'lined':
      pattern = `<pattern id="${id}-pattern" width="48" height="48" patternUnits="userSpaceOnUse"><path d="M0 45 H48" stroke="#5E88AD" stroke-opacity="0.24" stroke-width="2"/><path d="M12 0 V48" stroke="#E07676" stroke-opacity="0.14" stroke-width="2"/></pattern>`; break;
    case 'fabric':
      pattern = `<pattern id="${id}-pattern" width="18" height="18" patternUnits="userSpaceOnUse" patternTransform="rotate(${angle})"><path d="M0 3 H18 M0 9 H18 M0 15 H18" stroke="#FFFFFF" stroke-opacity="0.22"/><path d="M3 0 V18 M9 0 V18 M15 0 V18" stroke="#111111" stroke-opacity="0.12"/></pattern>`; break;
    case 'dots':
      pattern = `<pattern id="${id}-pattern" width="22" height="22" patternUnits="userSpaceOnUse"><circle cx="5" cy="5" r="2.5" fill="#111111" fill-opacity="0.18"/><circle cx="16" cy="15" r="1.6" fill="#FFFFFF" fill-opacity="0.24"/></pattern>`; break;
    case 'crosshatch':
      pattern = `<pattern id="${id}-pattern" width="24" height="24" patternUnits="userSpaceOnUse" patternTransform="rotate(${angle})"><path d="M-6 6 L6 -6 M0 24 L24 0 M18 30 L30 18" stroke="#161616" stroke-opacity="0.14" stroke-width="3"/><path d="M-6 18 L6 30 M0 0 L24 24 M18 -6 L30 6" stroke="#FFFFFF" stroke-opacity="0.13" stroke-width="2"/></pattern>`; break;
    case 'foil':
      pattern = `<linearGradient id="${id}-pattern" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${foil1}"/><stop offset="0.24" stop-color="${foil2}"/><stop offset="0.47" stop-color="#F8F8F8"/><stop offset="0.73" stop-color="${color}"/><stop offset="1" stop-color="#878787"/></linearGradient>`; break;
    case 'grain':
      pattern = `<pattern id="${id}-pattern" width="44" height="44" patternUnits="userSpaceOnUse"><circle cx="5" cy="8" r="1.5" fill="#111111" fill-opacity="0.12"/><circle cx="18" cy="31" r="1" fill="#FFFFFF" fill-opacity="0.34"/><circle cx="37" cy="12" r="1.2" fill="#111111" fill-opacity="0.11"/><circle cx="29" cy="40" r="0.8" fill="#FFFFFF" fill-opacity="0.28"/><path d="M3 22 L13 19 M23 5 L31 3 M34 29 L42 25" stroke="#111111" stroke-opacity="0.07" stroke-width="1"/></pattern>`; break;
    case 'creases':
      pattern = `<pattern id="${id}-pattern" width="180" height="150" patternUnits="userSpaceOnUse"><path d="M-20 120 Q45 58 185 25 M15 10 Q85 95 155 155 M-20 48 Q90 72 210 130" fill="none" stroke="#FFFFFF" stroke-opacity="0.30" stroke-width="10"/><path d="M-20 128 Q45 66 185 33 M23 10 Q93 95 163 155" fill="none" stroke="#000000" stroke-opacity="0.10" stroke-width="7"/></pattern>`; break;
    case 'crumple':
      pattern = `<pattern id="${id}-pattern" width="220" height="220" patternUnits="userSpaceOnUse"><path d="M-15 48 L60 18 L120 70 L220 32 M-5 165 L74 105 L138 150 L230 92 M35 225 L112 160 L175 220" fill="none" stroke="#FFFFFF" stroke-opacity="0.28" stroke-width="11"/><path d="M-12 58 L63 28 L123 80 L223 42 M-2 175 L77 115 L141 160 L233 102 M38 232 L115 170 L178 228" fill="none" stroke="#000000" stroke-opacity="0.09" stroke-width="7"/></pattern>`; break;
    case 'diagonal':
      pattern = `<pattern id="${id}-pattern" width="34" height="34" patternUnits="userSpaceOnUse" patternTransform="rotate(${angle})"><path d="M0 5 H34 M0 18 H34 M0 31 H34" stroke="#FFFFFF" stroke-opacity="0.18" stroke-width="5"/><path d="M0 10 H34 M0 24 H34" stroke="#111111" stroke-opacity="0.08" stroke-width="2"/></pattern>`; break;
    case 'woven':
      pattern = `<pattern id="${id}-pattern" width="28" height="28" patternUnits="userSpaceOnUse"><path d="M0 7 H28 M0 21 H28" stroke="#FFFFFF" stroke-opacity="0.20" stroke-width="6"/><path d="M7 0 V28 M21 0 V28" stroke="#111111" stroke-opacity="0.10" stroke-width="5"/></pattern>`; break;
    case 'fibers':
      pattern = `<pattern id="${id}-pattern" width="90" height="70" patternUnits="userSpaceOnUse" patternTransform="rotate(${angle})"><path d="M5 12 C18 5 28 20 42 11 S69 8 85 18 M0 44 C16 35 29 52 46 42 S72 38 94 50" fill="none" stroke="#FFFFFF" stroke-opacity="0.21" stroke-width="3"/><path d="M10 25 C26 18 39 30 56 24 S77 23 91 29" fill="none" stroke="#111111" stroke-opacity="0.08" stroke-width="2"/></pattern>`; break;
    case 'speckles':
      pattern = `<pattern id="${id}-pattern" width="54" height="54" patternUnits="userSpaceOnUse"><circle cx="8" cy="9" r="3.1" fill="#111111" fill-opacity="0.13"/><circle cx="27" cy="17" r="1.8" fill="#FFFFFF" fill-opacity="0.32"/><circle cx="45" cy="8" r="1.2" fill="#111111" fill-opacity="0.12"/><circle cx="15" cy="42" r="1.4" fill="#FFFFFF" fill-opacity="0.29"/><circle cx="40" cy="38" r="2.4" fill="#111111" fill-opacity="0.10"/></pattern>`; break;
    case 'patchwork':
      pattern = `<pattern id="${id}-pattern" width="90" height="90" patternUnits="userSpaceOnUse"><path d="M0 0 H45 V45 H0 Z M45 45 H90 V90 H45 Z" fill="#FFFFFF" fill-opacity="0.09"/><path d="M45 0 H90 V45 H45 Z M0 45 H45 V90 H0 Z" fill="#111111" fill-opacity="0.045"/><path d="M0 45 H90 M45 0 V90" stroke="#FFFFFF" stroke-opacity="0.16" stroke-width="3" stroke-dasharray="6 7"/></pattern>`; break;
    case 'solid':
    default:
      pattern = `<pattern id="${id}-pattern" width="40" height="40" patternUnits="userSpaceOnUse"><rect width="40" height="40" fill="#FFFFFF" fill-opacity="0.035"/></pattern>`;
  }
  return pattern;
}

function extraTextureMarkup(textureType, rnd) {
  if (textureType === 'solid') return '';
  const lines = [];
  const lineCount = textureType === 'crumple' || textureType === 'creases' ? 6 : 3;
  for (let i=0; i<lineCount; i++) {
    const x1 = 80 + rnd()*220;
    const y1 = 70 + rnd()*520;
    const x2 = 700 + rnd()*230;
    const y2 = 70 + rnd()*520;
    const cx = 300 + rnd()*420;
    const cy = 60 + rnd()*580;
    lines.push(`<path d="M${x1.toFixed(1)} ${y1.toFixed(1)} Q${cx.toFixed(1)} ${cy.toFixed(1)} ${x2.toFixed(1)} ${y2.toFixed(1)}" fill="none" stroke="#FFFFFF" stroke-opacity="0.10" stroke-width="${(4+rnd()*8).toFixed(1)}"/>`);
  }
  return lines.join('');
}

function buildShapeGroup({index, seed, color, x, y, width, height, shapeType, textureType, rotate}) {
  const rnd = mulberry32(hashString(`${seed}-${index}-${shapeType}-${textureType}`));
  const id = `s${index}-${hashString(seed + index).toString(36)}`;
  const geom = shapeGeometry(shapeType, rnd);
  const defs = textureDefs(id, textureType, color, rnd);
  const sx = width / 1000;
  const sy = height / 700;
  const cx = x + width / 2;
  const cy = y + height / 2;
  const detail = extraTextureMarkup(textureType, rnd);
  const edge = textureType === 'fabric' || textureType === 'woven'
    ? `<g fill="none" stroke="#FFFFFF" stroke-opacity="0.34" stroke-width="8" stroke-dasharray="14 13">${geom}</g>`
    : `<g fill="none" stroke="#171717" stroke-opacity="0.075" stroke-width="5">${geom}</g>`;
  return {
    defs: `${defs}<clipPath id="${id}-clip">${geom}</clipPath>`,
    markup: `<g id="design-${index+1}" data-design-index="${index+1}" transform="translate(${cx.toFixed(2)} ${cy.toFixed(2)}) rotate(${rotate.toFixed(2)}) translate(${-cx.toFixed(2)} ${-cy.toFixed(2)})"><g transform="translate(${x.toFixed(2)} ${y.toFixed(2)})"><g transform="scale(${sx.toFixed(6)} ${sy.toFixed(6)})"><g fill="${color}">${geom}</g><g clip-path="url(#${id}-clip)" opacity="0.94"><rect x="0" y="0" width="1000" height="700" fill="url(#${id}-pattern)"/>${detail}</g>${edge}</g></g></g>`
  };
}

function chooseDimensions(controls, seed, count = 1) {
  if (!controls.randomSize) {
    return [
      clamp(parseInt(controls.width, 10) || 3000, 512, 8000),
      clamp(parseInt(controls.height, 10) || 2000, 512, 8000)
    ];
  }
  const rnd = mulberry32(hashString(seed));
  let candidates = sizePresets;
  if (count > 24) candidates = sizePresets.filter(([w,h]) => w*h >= 12_000_000);
  if (count > 80) candidates = sizePresets.filter(([w,h]) => w*h >= 20_000_000);
  if (!candidates.length) candidates = sizePresets;
  const [w, h] = pick(candidates, rnd);
  return [w, h];
}

function findBestGrid(count, width, height) {
  if (count <= 1) return {cols:1, rows:1};
  const targetAspect = 1.34;
  let best = null;
  for (let cols=1; cols<=count; cols++) {
    const rows = Math.ceil(count / cols);
    const cellAspect = (width / cols) / (height / rows);
    const empty = cols * rows - count;
    const score = Math.abs(Math.log(cellAspect / targetAspect)) + empty * 0.035 + Math.abs(cols-rows)*0.002;
    if (!best || score < best.score) best = {cols, rows, score};
  }
  return {cols:best.cols, rows:best.rows};
}

function buildDesign(controls, seed, opts = {}) {
  const mode = controls.mode;
  const parsedCount = Number.parseInt(controls.bundleCount, 10);
  const count = mode === 'bundle' ? clamp(Number.isFinite(parsedCount) ? parsedCount : 12, 1, 200) : 1;
  const [width, height] = opts.dimensions || chooseDimensions(controls, seed, count);
  const background = controls.randomBg ? hslColor(70, seed, 24, 94) : controls.bgColor.toUpperCase();
  const includeBackground = opts.includeBackground !== false;
  const defs = [];
  const items = [];
  const usedPairs = new Set();
  const usedColors = new Set();

  const grid = mode === 'bundle' ? findBestGrid(count, width, height) : {cols:1, rows:1};
  const cols = grid.cols;
  const rows = grid.rows;
  const margin = Math.max(34, Math.round(Math.min(width, height) * (count > 60 ? .018 : .032)));
  const gap = Math.max(12, Math.round(Math.min(width, height) * (count > 60 ? .008 : .014)));
  const cellW = (width - margin*2 - gap*(cols-1)) / cols;
  const cellH = (height - margin*2 - gap*(rows-1)) / rows;
  if (!(cellW > 0 && cellH > 0)) throw new Error('The artboard is too small for this bundle count. Increase width and height.');

  for (let i = 0; i < count; i++) {
    const col = i % cols;
    const row = Math.floor(i / cols);
    const localRnd = mulberry32(hashString(`${seed}-local-${i}`));
    let shapeType, textureType, pair;
    do {
      shapeType = shapeTypes[Math.floor(localRnd()*shapeTypes.length)];
      textureType = textureTypes[Math.floor(localRnd()*textureTypes.length)];
      pair = `${shapeType}/${textureType}`;
    } while (usedPairs.has(pair) && usedPairs.size < shapeTypes.length * textureTypes.length);
    usedPairs.add(pair);

    let baseColor;
    if (controls.randomColor) {
      let attempt = 0;
      do {
        baseColor = hslColor(i + attempt * count, seed, 60 + Math.floor(localRnd()*22), 47 + Math.floor(localRnd()*18));
        attempt += 1;
      } while (usedColors.has(baseColor) && attempt < 20);
      usedColors.add(baseColor);
    } else {
      baseColor = (i % 2 === 0 ? controls.mainColor : controls.secondColor).toUpperCase();
    }

    const innerPad = mode === 'single' ? .085 : (count > 60 ? .035 : .055);
    const maxW = cellW * (1-innerPad*2);
    const maxH = cellH * (1-innerPad*2);
    const aspect = .92 + localRnd() * .82;
    let itemW = maxW;
    let itemH = itemW / aspect;
    if (itemH > maxH) { itemH = maxH; itemW = itemH * aspect; }
    const scaleFactorW = mode === 'single' ? .86 + localRnd()*.10 : .88 + localRnd()*.10;
    const scaleFactorH = mode === 'single' ? .86 + localRnd()*.10 : .84 + localRnd()*.13;
    itemW *= scaleFactorW;
    itemH *= scaleFactorH;
    const cellX = margin + col*(cellW+gap);
    const cellY = margin + row*(cellH+gap);
    const jitterMax = Math.min(10, cellW*.018, cellH*.018);
    const x = cellX + (cellW-itemW)/2 + (localRnd()-.5)*jitterMax;
    const y = cellY + (cellH-itemH)/2 + (localRnd()-.5)*jitterMax;
    const rotate = mode === 'single' ? (localRnd()-.5)*6 : (localRnd()-.5)*(count > 60 ? 3 : 7);
    const group = buildShapeGroup({index:i, seed, color:baseColor, x, y, width:itemW, height:itemH, shapeType, textureType, rotate});
    defs.push(group.defs);
    items.push(group.markup);
  }

  if (items.length !== count) throw new Error(`Bundle generation mismatch: expected ${count}, created ${items.length}.`);
  const bgRect = includeBackground ? `<rect width="${width}" height="${height}" fill="${background}"/>` : '';
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" version="1.1" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" preserveAspectRatio="xMidYMid meet" color-interpolation="sRGB" color-interpolation-filters="sRGB" shape-rendering="geometricPrecision"><title>Paper Speech Bubble Generator</title><desc>Exactly ${count} unique ${esc(mode)} paper speech-bubble design${count === 1 ? '' : 's'}, seed ${esc(seed)}. All colors use Illustrator-compatible RGB hex values.</desc><defs><clipPath id="artboardClip"><rect x="0" y="0" width="${width}" height="${height}"/></clipPath>${defs.join('')}</defs>${bgRect}<g clip-path="url(#artboardClip)">${items.join('')}</g></svg>`;
  return { svg, width, height, mode, count, generatedCount: items.length, background };
}

function svgToBlob(svg) {
  return new Blob([svg], { type: 'image/svg+xml;charset=utf-8' });
}
function loadSvgImage(svg) {
  return new Promise((resolve, reject) => {
    const blob = svgToBlob(svg);
    const url = URL.createObjectURL(blob);
    const img = new Image();
    img.onload = () => { URL.revokeObjectURL(url); resolve(img); };
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('Could not rasterize the SVG.')); };
    img.src = url;
  });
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

export default function PaperSpeechBubble() {
  const canvasRef = useRef(null);
  const seedRef = useRef(null);
  const designRef = useRef(null);
  const actionsRef = useRef(null);
  const [busy, setBusy] = useState(false);

  const [mode, setMode] = useState('single');
  const [bundleCount, setBundleCount] = useState('12');
  const [randomSize, setRandomSize] = useState(true);
  const [width, setWidth] = useState('3000');
  const [height, setHeight] = useState('2000');
  const [randomColor, setRandomColor] = useState(true);
  const [mainColor, setMainColor] = useState('#f65c8a');
  const [secondColor, setSecondColor] = useState('#2f9b68');
  const [randomBg, setRandomBg] = useState(true);
  const [bgColor, setBgColor] = useState('#fff8e8');
  const [formatSelect, setFormatSelect] = useState('random');
  const [minSize, setMinSize] = useState(true);
  const [interval, setInterval] = useState('3');
  const [autoToggle, setAutoToggle] = useState(false);
  const [uniqueCount, setUniqueCount] = useState(0);
  const [designMeta, setDesignMeta] = useState('Ready to create a unique design.');
  const [formatBadge, setFormatBadge] = useState('PREVIEW');
  const [statusText, setStatusText] = useState('Reference direction: crumpled paper, fabric, graph paper, foil and comic callouts.');

  const controls = { mode, bundleCount, randomSize, width, height, randomColor, mainColor, secondColor, randomBg, bgColor };

  async function drawPreview(design) {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const cap = 2200;
    const scale = Math.min(1, cap / Math.max(design.width, design.height));
    const w = Math.round(design.width * scale);
    const h = Math.round(design.height * scale);
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    ctx.clearRect(0, 0, w, h);
    const img = await loadSvgImage(design.svg);
    ctx.drawImage(img, 0, 0, w, h);
  }

  const generate = useCallback(async (showToast = true) => {
    const seed = makeSeed();
    seedRef.current = seed;
    const design = buildDesign(controls, seed);
    designRef.current = design;
    setUniqueCount(u => u + 1);
    setDesignMeta(`${design.width} × ${design.height}px • ${design.mode === 'single' ? '1 single design' : `EXACTLY ${design.generatedCount} designs in one bundle`} • RGB HEX color • clipped inside artboard`);
    await drawPreview(design);
  }, [controls]);

  const resolveFormat = useCallback(() => {
    if (formatSelect !== 'random') return formatSelect;
    const rnd = mulberry32(hashString(`${seedRef.current || 'seed'}-format-${Date.now()}`));
    return pick(randomFormats, rnd);
  }, [formatSelect]);

  async function renderRaster(seed, format) {
    let scale = 1;
    let blob = null;
    let canvas = null;
    const minBytes = minSize ? 2 * 1024 * 1024 : 0;
    for (let attempt = 0; attempt < 4; attempt++) {
      const base = designRef.current;
      const dims = [Math.min(8000, Math.round(base.width * scale)), Math.min(8000, Math.round(base.height * scale))];
      const design = buildDesign(controls, seed, { dimensions: dims, includeBackground: format !== 'png' });
      const img = await loadSvgImage(design.svg);
      canvas = document.createElement('canvas');
      canvas.width = design.width;
      canvas.height = design.height;
      const ctx = canvas.getContext('2d', { alpha: format === 'png' });
      if (format === 'jpg') {
        ctx.fillStyle = design.background || '#ffffff';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
      } else {
        ctx.clearRect(0, 0, canvas.width, canvas.height);
      }
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      blob = await new Promise((res) => canvas.toBlob(res, format === 'jpg' ? 'image/jpeg' : 'image/png', format === 'jpg' ? 0.98 : undefined));
      if (!blob) throw new Error('Image export failed.');
      if (!minBytes || blob.size >= minBytes) break;
      scale *= 1.35;
    }
    return canvas;
  }

  function fileName(design, format) {
    const stamp = new Date().toISOString().replace(/[:.]/g, '-');
    const m = design && design.mode === 'bundle' ? `bundle-${design.count}` : 'single';
    return `paper-speech-bubble-${m}-${stamp}.${format}`;
  }

  const downloadCurrent = useCallback(async () => {
    if (!seedRef.current) {
      await generate(false);
    }
    const fmt = resolveFormat();
    setFormatBadge(fmt.toUpperCase());
    setStatusText('Rendering high-resolution output…');
    try {
      const cur = designRef.current;
      if (fmt === 'svg') {
        const design = buildDesign(controls, seedRef.current, { includeBackground: true });
        const blob = svgToBlob(design.svg);
        downloadBlob(blob, fileName(design, 'svg'));
        setStatusText(`${fileName(design, 'svg')} saved • ${(blob.size/1024/1024).toFixed(2)} MB`);
      } else {
        const canvas = await renderRaster(seedRef.current, fmt);
        downloadCanvas(canvas, fileName(cur, fmt), fmt, 0.98);
        setStatusText(`${fileName(cur, fmt)} saved`);
      }
    } catch (err) {
      setStatusText('Download failed. Please try again.');
    }
  }, [resolveFormat, minSize, controls, generate]);

  useEffect(() => {
    actionsRef.current = { generate, downloadCurrent };
  }, [generate, downloadCurrent]);

  useEffect(() => {
    actionsRef.current.generate(false);
  }, []);

  useEffect(() => {
    if (!autoToggle) return;
    const secs = clamp(parseInt(interval, 10) || 3, 1, 60);
    const id = setInterval(() => {
      actionsRef.current.generate(false).then(() => actionsRef.current.downloadCurrent());
    }, secs * 1000);
    return () => clearInterval(id);
  }, [autoToggle, interval]);

  return (
    <ToolPanel
      icon={MessageSquare}
      title="Paper Speech Bubble Generator"
      subtitle="Paper, fabric, foil and comic callout shapes with organic textures"
      accent="from-amber-400 to-orange-500"
    >
      <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_340px] gap-5">
        <div className="min-w-0">
          <div className="rounded-xl overflow-hidden border border-gray-200 dark:border-gray-800 bg-gray-50 dark:bg-gray-800/40 mb-3">
            <canvas ref={canvasRef} style={{ width: '100%' }} className="block h-auto" />
          </div>
          <div className="flex flex-wrap items-center gap-2 mb-3">
            <button onClick={() => actionsRef.current.generate(true)} disabled={busy} className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl text-xs font-bold uppercase tracking-wider bg-gradient-to-r from-green-500 to-emerald-500 text-white shadow-md hover:opacity-90 disabled:opacity-40 transition-opacity">
              <RefreshCw size={14} /> Generate Preview
            </button>
            <button onClick={() => actionsRef.current.generate(true)} disabled={busy} className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl text-xs font-bold uppercase tracking-wider bg-gradient-to-r from-amber-500 to-orange-500 text-white shadow-md hover:opacity-90 disabled:opacity-40 transition-opacity">
              <Sparkles size={14} /> Generate
            </button>
            <button onClick={downloadCurrent} disabled={!designRef.current} className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl text-xs font-bold uppercase tracking-wider bg-gradient-to-r from-violet-500 to-purple-500 text-white shadow-md hover:opacity-90 disabled:opacity-40 disabled:cursor-not-allowed transition-opacity">
              <Download size={14} /> Download
            </button>
          </div>
          <p className="text-[10px] text-gray-500 dark:text-gray-400">
            {designMeta}
          </p>
        </div>

        <aside className="bg-white dark:bg-gray-900 rounded-2xl border border-gray-200 dark:border-gray-800 p-4 md:p-5 h-fit lg:sticky lg:top-[72px] space-y-4">
          <Section icon={Layers} title="Mode">
            <div className="grid grid-cols-2 gap-1 p-1 rounded-lg bg-gray-100 dark:bg-gray-800">
              {['single', 'bundle'].map(m => (
                <button
                  key={m}
                  onClick={() => setMode(m)}
                  className={`px-2 py-1.5 rounded-md text-[11px] font-bold uppercase tracking-wider transition-colors ${mode === m ? 'bg-white dark:bg-gray-700 text-green-500 shadow-sm' : 'text-gray-500 dark:text-gray-400 hover:text-gray-700 dark:hover:text-gray-200'}`}
                >
                  {m}
                </button>
              ))}
            </div>
            {mode === 'bundle' && (
              <NumberField label="Exact number of designs" value={bundleCount} onChange={setBundleCount} min={1} max={200} />
            )}
          </Section>

          <Section icon={Ruler} title="Artboard Size">
            <Toggle checked={randomSize} onChange={setRandomSize} label="Random width & height" />
            <NumberField label="Width (px)" value={width} onChange={setWidth} min={512} max={8000} disabled={randomSize} />
            <NumberField label="Height (px)" value={height} onChange={setHeight} min={512} max={8000} disabled={randomSize} />
          </Section>

          <Section icon={Palette} title="Color Control">
            <Toggle checked={randomColor} onChange={setRandomColor} label="Unique random shape colors" />
            <ColorField label="Main color" value={mainColor} onChange={setMainColor} disabled={randomColor} />
            <ColorField label="Second color" value={secondColor} onChange={setSecondColor} disabled={randomColor} />
            <Toggle checked={randomBg} onChange={setRandomBg} label="Random background" />
            <ColorField label="Background color" value={bgColor} onChange={setBgColor} disabled={randomBg} />
          </Section>

          <Section icon={Download} title="Export">
            <label className="flex items-center justify-between gap-2">
              <span className="text-[11px] text-gray-600 dark:text-gray-300">File format</span>
              <select value={formatSelect} onChange={(e) => setFormatSelect(e.target.value)} className={`${inputCls} w-28`}>
                <option value="random">Random</option>
                <option value="png">PNG (transparent)</option>
                <option value="jpg">JPG</option>
                <option value="svg">SVG</option>
              </select>
            </label>
            <Toggle checked={minSize} onChange={setMinSize} label="Keep each file at least 2 MB" />
            <NumberField label="Every (seconds)" value={interval} onChange={setInterval} min={1} max={60} />
            <Toggle checked={autoToggle} onChange={setAutoToggle} label="Auto download" />
          </Section>
        </aside>
      </div>
    </ToolPanel>
  );
}
