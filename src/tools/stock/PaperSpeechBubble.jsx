/* Paper Speech Bubble Generator — reference-driven rebuild (2026-11-27).
 *
 * Reference: ~30 user-supplied paper speech-bubble images
 * (~/workspace/user/media_library/image/imgi_612…imgi_697 + paper_speech_bubble_*.jpg):
 * pastel paper-cutout bubbles with soft shadows (imgi_697), sticker clouds
 * with white borders + thought dots + long tails (imgi_691), minimal white
 * paper cutouts (imgi_663), hand-drawn black-ink bubbles on graph paper
 * (imgi_637), halftone comic bubbles with shout bursts + star accents
 * (imgi_630), torn-paper edges in pink/orange with heart bubbles
 * (imgi_635), kraft-brown crumpled-paper bubbles (imgi_668), grid-paper
 * cloud with white sticker border (imgi_678), flat sticker bubbles
 * (imgi_652), white cutouts with wavy / zigzag tails + folded corners
 * (imgi_657), lined notebook-paper bubbles (imgi_612), flat textured
 * fills — dots, lines, grid, crosshatch (imgi_638).
 * All art here is procedural (seeded SVG geometry + patterns) — no copied
 * raster, no watermark, no stock-photo bytes.
 *
 * HARD RULE (user, applies to every tool):
 * "ek image duibar gen korbe na, per genaret e new image make korbe" —
 * NEVER generate the same image twice; EVERY Generate produces a NEW
 * unique image. How it is enforced here:
 *   - Every generation rolls a crypto-random seed (randomSeed).
 *   - rollPlan(seed) deterministically samples a full composition
 *     (preset, palette, shape + texture per item, geometry, tail,
 *     accent, layout) from that seed.
 *   - planSignature(plan) is a stable string of the composition's
 *     CONTENT (never the seed) — two plans with the same signature
 *     would render the same image.
 *   - createUniquePlan keeps a session-level Set of used signatures and
 *     re-rolls with a fresh seed until the signature is new (with a
 *     variant-dial fallback so it can never return a repeat).
 *   - The canvas draw and the SVG export render the SAME stored plan
 *     (planRef), so the exported SVG matches the JPG on screen.
 * Seeded determinism is kept: rollPlan(same seed, same opts) always
 * gives the same plan, so a look can be reproduced from its seed.
 *
 * PRESET CARDS: the Style section is a grid of visual thumbnail cards
 * (same pattern as the Abstract Poster round). Each card renders a live
 * mini preview of its preset through the tool's own SVG path at 240x160
 * with a FIXED seed, so the thumbnail is stable.
 *
 * MULTI-PRESET + BUNDLE: the preset picker is checkbox-style multi-select
 * (togglePresetSelection — the last remaining preset can never be removed,
 * so one preset chosen behaves exactly like the old single preset and
 * Generate uses the first selected preset). Generate Bundle rolls one
 * unique image per selected preset in a single run (rollBundle — every
 * image gets its own fresh seed, all rolling against the same session-level
 * used set, so no bundle image duplicates another bundle image or any
 * earlier generation). Each bundle image keeps the SVG==JPG match (its
 * stored plan is replayed onto the main canvas when picked from the
 * gallery). Download Bundle (.zip) ships one JPG + one SVG per bundle
 * image, file names carrying the preset name, zipped with the repo's JSZip
 * path (dynamic import, same as the upscaler's buildUpscaleZip).
 *
 * Contract kept from HEAD: id `bubble`, same hub registration (no hub
 * edit), same ToolPanel + useStockGenerator engine, same default output
 * 3000x2000, same Mode / Artboard Size / Color Control / Export sections
 * (ratios, main + second colours, random toggles, auto interval).
 * Reference-driven changes (flagged): a `png` format option (the tool
 * promises cutout assets — transparent PNG is the natural export) and a
 * Transparent background toggle; both are engine-native (downloadCanvas
 * already handles png; buildSvg already accepts a string).
 */

import React, { useRef, useState, useCallback, useEffect, memo } from 'react';
import { MessageSquare, Palette, Ruler, Layers, Download, LayoutGrid, Package } from 'lucide-react';
import ToolPanel, { Section, Toggle, ColorField, NumberField, SelectField, RatioSizeFields } from './ToolPanel';
import { useStockGenerator, RATIO_SIZES, resolveRatioSize, guardDim, downloadBlob } from './utils';

const TAU = Math.PI * 2;

// --- Seeded RNG (mulberry32) ------------------------------------------------
// All randomness in this tool flows through a seeded RNG, never through an
// unseeded source. That is what makes a plan reproducible from its seed —
// and what lets the no-repeat rule be enforced on the plan's content
// instead of on luck.
export function createRng(seed) {
  let a = (seed >>> 0) || 0x9e3779b9;
  const next = () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  return {
    next,
    range: (min, max) => min + next() * (max - min),
    int: (min, max) => Math.floor(min + next() * (max - min + 1)),
    pick: (arr) => arr[Math.floor(next() * arr.length)],
    chance: (p) => next() < p,
  };
}

// Crypto-random 32-bit seed for every generation. Falls back to a
// time-derived value where WebCrypto is unavailable; uniqueness never
// depends on the seed source alone — createUniquePlan rejects repeats by
// signature no matter where the seed came from.
let fallbackSeedCounter = 0;

export function randomSeed() {
  try {
    // `window` is in the lint env's browser globals; `globalThis` is not.
    // In Node (tests) `window` is undefined and the typeof guard falls
    // through to the time-derived seed below.
    const w = typeof window !== 'undefined' ? window : null;
    const c = w && w.crypto;
    if (c && typeof c.getRandomValues === 'function') {
      const a = new Uint32Array(1);
      c.getRandomValues(a);
      return a[0] >>> 0;
    }
  } catch {
    // fall through to the time-derived seed below
  }
  // The monotonic counter guarantees two fallback seeds can never collide
  // inside one process even if the clocks are coarse: seen live, the
  // time-only fallback gave 86 distinct seeds in 100 under a loaded
  // parallel suite run.
  fallbackSeedCounter = (fallbackSeedCounter + 1) >>> 0;
  const t = (Date.now() % 4294967296) >>> 0;
  const p = typeof performance !== 'undefined' ? Math.floor(performance.now() * 1000) >>> 0 : 0;
  return ((Math.imul(t ^ 0x9e3779b9, 2654435761) ^ p ^ Math.imul(fallbackSeedCounter, 0x9e3779b1)) >>> 0) || 1;
}

// Quantise a sampled value so plan signatures are stable strings.
const q3 = (v) => Math.round(v * 1000) / 1000;

// Deep-quantise every number in a plan tree (coords, sizes, opacities,
// and the floats inside path `d` strings) to 3 decimals, so a plan's
// signature is stable and two equal plans serialise identically.
export function quantiseLayers(layers) {
  const qv = (v) => {
    if (typeof v === 'number') return q3(v);
    if (typeof v === 'string') return v.replace(/-?\d+\.\d+/g, (m) => String(q3(parseFloat(m))));
    if (Array.isArray(v)) return v.map(qv);
    if (v && typeof v === 'object') {
      const out = {};
      for (const k of Object.keys(v)) out[k] = qv(v[k]);
      return out;
    }
    return v;
  };
  return layers.map((l) => qv(l));
}

function clamp(n, min, max) { return Math.max(min, Math.min(max, n)); }
function esc(str) { return String(str).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;' }[c])); }

// --- Shapes (32) + textures (21) --------------------------------------------
// HEAD's 24 shapes kept verbatim (rounded, oval, angular, burst, cloud,
// thought, capsule, tall, comic, leaf, tag, square, quote, ribbon, blob,
// hex, flower, starburst, softCloud, doubleTail, ticket, shield, pebble,
// wave) — including their tail-joint fixes. New from this round's
// references: shout, heart, wobbly, torn, watercolor, folded, zigzag,
// scallop.
export const SHAPES = [
  'rounded', 'oval', 'angular', 'burst', 'cloud', 'thought',
  'capsule', 'tall', 'comic', 'leaf', 'tag', 'square',
  'quote', 'ribbon', 'blob', 'hex', 'flower', 'starburst',
  'softCloud', 'doubleTail', 'ticket', 'shield', 'pebble', 'wave',
  'shout', 'heart', 'wobbly', 'torn', 'watercolor', 'folded', 'zigzag', 'scallop',
];

// HEAD's 15 textures kept (crumple, grid, lined, fabric, dots,
// crosshatch, foil, grain, creases, solid, diagonal, woven, fibers,
// speckles, patchwork). New: halftone (imgi_630), kraft (imgi_668),
// watercolor (wash refs), sticker (imgi_652 / imgi_691 white border),
// graph (imgi_637 / imgi_678), newsprint (imgi_638 dense dots).
export const TEXTURES = [
  'crumple', 'grid', 'lined', 'fabric', 'dots', 'crosshatch',
  'foil', 'grain', 'creases', 'solid', 'diagonal', 'woven',
  'fibers', 'speckles', 'patchwork',
  'halftone', 'kraft', 'watercolor', 'sticker', 'graph', 'newsprint',
];

// Shapes whose outline is drawn as a bold hand-inked stroke (imgi_637
// graph-paper ink, imgi_630 halftone comic) instead of HEAD's faint edge.
const INK_SHAPES = new Set(['wobbly', 'comic', 'shout', 'zigzag', 'torn']);

// Tail tip in the shape's 1000x700 geometry space, per shape — the tail
// is part of the body geometry, so every bubble ships with a tail except
// `thought`, which trails thought dots instead. Used by the tests to pin
// "tail present" and "tail tip clear of the text area".
export const SHAPE_TAILS = {
  rounded: [785, 680], oval: [182, 660], angular: [280, 655], burst: [430, 690],
  cloud: [265, 665], thought: null, capsule: [842, 680], tall: [646, 690],
  comic: [255, 690], leaf: [92, 605], tag: [150, 610], square: [785, 685],
  quote: [160, 655], ribbon: [870, 675], blob: [115, 688], hex: [235, 680],
  flower: [420, 690], starburst: [430, 690], softCloud: [805, 675],
  doubleTail: [215, 675], ticket: [740, 685], shield: [355, 685],
  pebble: [250, 670], wave: [760, 685], shout: [420, 690], heart: [420, 680],
  wobbly: [770, 685], torn: [240, 680], watercolor: [400, 675],
  folded: [760, 685], zigzag: [340, 690], scallop: [780, 685],
};

// --- Palettes (16, reference-tuned) -----------------------------------------
// Each palette is a page background + [fill A, fill B, accent]. Fills are
// the bubble colours; accent is used for stars / motion lines only.
export const PALETTES = [
  { name: 'Paper White', bg: '#f3ede0', colors: ['#ffffff', '#fffdf5', '#e8b04b'] },
  { name: 'Pastel Pop', bg: '#fdf6ec', colors: ['#ffd166', '#ff8fa3', '#2f6fed'] },
  { name: 'Comic Bright', bg: '#fffbe8', colors: ['#ff3b30', '#ffcc00', '#111111'] },
  { name: 'Ink on White', bg: '#fbfbf7', colors: ['#ffffff', '#efefea', '#111111'] },
  { name: 'Kraft Brown', bg: '#e8dcc8', colors: ['#c98f5f', '#e0b183', '#8a6d3b'] },
  { name: 'Candy', bg: '#ffeef5', colors: ['#ff5da2', '#7c5cff', '#ffd166'] },
  { name: 'Ocean', bg: '#e6f4f8', colors: ['#2dd4ff', '#2f6fed', '#ff8fa3'] },
  { name: 'Citrus', bg: '#fff7e0', colors: ['#ffb703', '#fb8500', '#2f9b68'] },
  { name: 'Mint', bg: '#eafaf1', colors: ['#80ed99', '#2f9b68', '#ffb703'] },
  { name: 'Rose Torn', bg: '#241a20', colors: ['#f65c8a', '#ff8fa3', '#ffd166'] },
  { name: 'Sunset', bg: '#fff1e6', colors: ['#ff7a18', '#ff3d68', '#2f6fed'] },
  { name: 'Sky', bg: '#eaf6ff', colors: ['#7ec8e3', '#4a90d9', '#ffb703'] },
  { name: 'Lime', bg: '#f4ffe0', colors: ['#d8e83c', '#3ddc97', '#111111'] },
  { name: 'Grape', bg: '#f3eaff', colors: ['#9b5de5', '#f15bb5', '#ffd166'] },
  { name: 'Charcoal', bg: '#1a1a1a', colors: ['#ffffff', '#ffd166', '#ff3b30'] },
  { name: 'Grid Paper', bg: '#eef4fb', colors: ['#ffffff', '#b8e986', '#2f6fed'] },
];

// One-click reference looks. `palettes` restricts the palette pool (null =
// any palette); `shapes` / `textures` restrict the pools (null = all).
// Every generation still samples fresh params + a fresh seed, so even a
// fixed preset never repeats an image.
export const PRESETS = {
  'Random Mix': { shapes: null, textures: null, palettes: null },
  'Classic Paper': { shapes: ['rounded', 'oval', 'square', 'capsule', 'tall', 'leaf', 'pebble'], textures: ['crumple', 'grain', 'creases', 'solid'], palettes: [0, 3, 15] },
  'Comic Ink': { shapes: ['comic', 'shout', 'zigzag', 'burst', 'starburst', 'wobbly'], textures: ['halftone', 'solid', 'crosshatch', 'dots'], palettes: [3, 2] },
  'Thought Clouds': { shapes: ['cloud', 'thought', 'softCloud', 'scallop', 'flower'], textures: ['solid', 'dots', 'speckles'], palettes: [1, 5, 13] },
  'Torn Paper': { shapes: ['torn', 'wobbly', 'heart', 'blob'], textures: ['crumple', 'kraft', 'grain'], palettes: [9, 4, 0] },
  'Kraft & Grid': { shapes: ['rounded', 'cloud', 'square', 'capsule'], textures: ['kraft', 'graph', 'lined', 'fibers'], palettes: [4, 15, 0] },
  'Sticker Pop': { shapes: ['rounded', 'oval', 'heart', 'cloud', 'square'], textures: ['sticker', 'solid'], palettes: [2, 5, 7, 12] },
  'Watercolor Wash': { shapes: ['watercolor', 'blob', 'leaf', 'oval', 'scallop'], textures: ['watercolor', 'grain', 'speckles'], palettes: [1, 11, 8, 10] },
  'Halftone Comic': { shapes: ['burst', 'shout', 'comic', 'starburst', 'zigzag'], textures: ['halftone', 'dots', 'crosshatch'], palettes: [3, 2, 14] },
  'Minimal Clean': { shapes: ['rounded', 'oval', 'capsule', 'square', 'tall'], textures: ['solid', 'lined'], palettes: [0, 3, 15] },
};
export const PRESET_NAMES = Object.keys(PRESETS);

// Fixed seed per preset for the thumbnail cards: the same preset always
// shows the same mini preview, so the card grid is stable.
export function presetThumbSeed(name) {
  const idx = PRESET_NAMES.indexOf(name);
  return ((0x51ab ^ Math.imul(idx + 1, 2654435761)) >>> 0) || 1;
}

// --- Shape geometry ----------------------------------------------------------
// One bubble body in a 1000x700 space, tail included as a second subpath.
// HEAD's tail-joint rule is kept for every shape: the tail's top edge sits
// well INSIDE the body (never edge-to-edge), and the tail is wound the SAME
// way as the body, so SVG's nonzero fill rule fills the overlap instead of
// cancelling it to a white wedge (the ticket/cloud/comic sliver HEAD fixed).
function shapeGeometry(type, rnd) {
  const j = (amount = 38) => (rnd() - 0.5) * amount;
  switch (type) {
    case 'oval':
      return `<path d="M ${120 + j()} 330 C ${120 + j()} 120, ${300 + j()} 55, ${520 + j()} 65 C ${795 + j()} 65, ${920 + j()} 170, ${900 + j()} 350 C ${882 + j()} 520, ${720 + j()} 600, ${505 + j()} 590 C ${390 + j()} 585, ${310 + j()} 560, ${250 + j()} 535 L ${170 + j()} 660 L ${182 + j()} 505 C ${115 + j()} 460, ${92 + j()} 410, ${120 + j()} 330 Z"/>`;
    case 'angular':
      return `<path d="M ${80 + j()} ${150 + j()} L ${350 + j()} ${70 + j()} L ${760 + j()} ${105 + j()} L ${930 + j()} ${250 + j()} L ${860 + j()} ${510 + j()} L ${560 + j()} ${575 + j()} L ${390 + j()} ${550 + j()} L ${260 + j()} ${655 + j()} L ${280 + j()} ${525 + j()} L ${95 + j()} ${450 + j()} Z"/>`;
    case 'burst':
    case 'starburst': {
      const pts = [];
      const cx = 500, cy = 320;
      const spikes = type === 'starburst' ? 18 + Math.floor(rnd() * 7) : 12 + Math.floor(rnd() * 7);
      for (let i = 0; i < spikes * 2; i++) {
        const angle = -Math.PI / 2 + i * Math.PI / spikes;
        const outer = type === 'starburst' ? 300 + rnd() * 28 : 285 + rnd() * 38;
        const inner = type === 'starburst' ? 205 + rnd() * 25 : 190 + rnd() * 35;
        const radius = i % 2 === 0 ? outer : inner;
        pts.push(`${(cx + Math.cos(angle) * radius).toFixed(1)},${(cy + Math.sin(angle) * radius).toFixed(1)}`);
      }
      return `<path d="M ${pts.join(' L ')} Z M 440,480 L 560,480 L 548,600 L 430,690 L 470,603 Z"/>`;
    }
    case 'cloud':
      return `<path d="M 190 470 C 90 450, 88 325, 180 292 C 115 205, 225 112, 330 155 C 365 55, 535 50, 590 150 C 690 85, 825 155, 804 260 C 925 270, 950 420, 850 475 C 755 565, 330 585, 190 470 Z M 340 530 L 425 515 L 425 565 L 265 665 Z"/>`;
    case 'softCloud':
      return `<path d="M 205 505 C 105 500, 70 405, 132 330 C 82 238, 178 145, 285 170 C 330 65, 485 55, 555 148 C 645 72, 800 118, 815 230 C 920 235, 957 355, 900 435 C 865 535, 725 575, 520 565 C 380 570, 278 545, 205 505 Z M 725 535 C 720 565, 735 610, 805 675 C 725 650, 675 605, 610 548 Z"/>`;
    case 'thought':
      return `<ellipse cx="520" cy="300" rx="365" ry="235"/><circle cx="270" cy="535" r="72"/><circle cx="178" cy="625" r="38"/>`;
    case 'capsule':
      return `<path d="M 175 105 C 95 105, 60 180, 65 320 C 70 485, 120 565, 225 570 L 760 570 C 885 565, 930 480, 930 320 C 930 160, 865 100, 750 100 Z M 730 565 L 830 680 L 842 530 Z"/>`;
    case 'tall':
      return `<path d="M 215 65 C 110 70, 80 145, 92 250 L 128 545 C 142 640, 230 670, 330 648 L 625 590 C 720 570, 760 495, 750 390 L 720 120 C 710 45, 625 28, 520 40 Z M 540 585 L 615 690 L 646 560 Z"/>`;
    case 'comic':
      return `<path d="M 155 120 L 335 82 L 440 125 L 580 70 L 720 112 L 885 95 L 915 230 L 870 330 L 920 465 L 760 545 L 625 535 L 510 610 L 380 565 L 265 610 L 180 520 L 82 460 L 115 330 L 75 240 Z M 350,520 L 405,585 L 255,690 L 305,555 Z"/>`;
    case 'leaf':
      return `<path d="M 120 340 C 135 110, 360 42, 670 92 C 850 125, 930 230, 890 390 C 850 535, 700 600, 470 580 C 340 570, 255 525, 205 470 L 92 605 L 135 445 C 105 410, 112 375, 120 340 Z"/>`;
    case 'tag':
      return `<path d="M 95 135 L 735 82 L 920 215 L 865 505 L 600 580 L 315 550 L 150 610 L 180 500 L 75 385 Z"/>`;
    case 'square':
      return `<path d="M 145 85 Q 70 105 82 205 L 110 480 Q 120 575 230 585 L 690 575 Q 855 568 880 445 L 915 215 Q 930 105 805 88 Z M 650 570 L 780 685 L 785 545 Z"/>`;
    case 'quote':
      return `<path d="M 110 115 Q 75 115 75 165 L 75 470 Q 75 525 130 525 L 420 525 Q 470 525 470 475 L 470 165 Q 470 115 420 115 Z M 235 515 L 160 655 L 320 525 Z M 555 115 Q 520 115 520 165 L 520 470 Q 520 525 575 525 L 865 525 Q 920 525 920 470 L 920 165 Q 920 115 865 115 Z M 705 515 L 635 650 L 790 525 Z"/>`;
    case 'ribbon':
      return `<path d="M 90 150 L 795 92 Q 900 85 920 185 L 875 480 Q 860 565 755 570 L 180 585 Q 85 580 72 490 Z M 720 555 L 830 520 L 870 675 Z"/>`;
    case 'blob':
      return `<path d="M 165 140 C 270 48, 420 75, 505 115 C 610 35, 790 75, 855 175 C 955 280, 895 430, 820 505 C 705 615, 540 560, 430 590 C 275 635, 100 550, 95 390 C 85 280, 90 210, 165 140 Z M 330 555 C 275 618, 205 660, 115 688 C 175 655, 205 610, 245 535 Z"/>`;
    case 'hex':
      return `<path d="M 205 95 L 760 80 L 920 245 L 855 505 L 620 585 L 230 565 L 80 400 L 105 210 Z M 300 548 L 390 565 L 235 680 Z"/>`;
    case 'flower': {
      const pts = [];
      const petals = 12 + Math.floor(rnd() * 6);
      for (let i = 0; i < petals * 3; i++) {
        const a = -Math.PI / 2 + i * Math.PI * 2 / (petals * 3);
        const phase = i % 3;
        const r = phase === 0 ? 300 : (phase === 1 ? 240 : 225);
        pts.push(`${(500 + Math.cos(a) * (r + j(18))).toFixed(1)},${(320 + Math.sin(a) * (r + j(18))).toFixed(1)}`);
      }
      return `<path d="M ${pts.join(' L ')} Z M 440,480 L 560,480 L 550,600 L 420,690 L 470,605 Z"/>`;
    }
    case 'doubleTail':
      return `<path d="M 125 100 Q 70 115 78 210 L 98 460 Q 105 560 215 570 L 770 570 Q 900 565 915 445 L 925 210 Q 930 95 805 88 Z M 360,520 L 315,555 L 215,675 L 405,575 Z M 690 555 L 795 675 L 785 535 Z"/>`;
    case 'ticket':
      return `<path d="M 120 115 L 880 115 L 880 220 C 805 220 805 330 880 330 L 880 545 L 120 545 L 120 420 C 195 420 195 310 120 310 Z M 620 535 L 760 520 L 740 685 Z"/>`;
    case 'shield':
      return `<path d="M 150 90 L 850 90 L 900 255 C 890 430 745 550 500 625 C 255 550 110 430 100 255 Z M 420 585 L 530 615 L 355 685 Z"/>`;
    case 'pebble':
      return `<path d="M 150 215 C 190 65 390 65 520 90 C 710 38 900 125 905 305 C 925 470 795 575 620 575 C 485 625 285 585 170 500 C 70 425 70 305 150 215 Z M 300 530 L 405 565 L 250 670 Z"/>`;
    case 'wave':
      return `<path d="M 85 175 C 220 75 325 145 455 95 C 610 35 730 130 900 110 L 915 460 C 780 555 640 500 510 565 C 350 625 230 515 85 555 Z M 700,470 L 770,515 L 760,685 L 625,545 Z"/>`;
    // --- New shapes (this round's references) ------------------------------
    case 'shout': {
      // Jagged shout burst (imgi_630 halftone comic, imgi_657): long sharp
      // spikes around the body + a long spiky tail.
      const pts = [];
      const spikes = 15 + Math.floor(rnd() * 5);
      for (let i = 0; i < spikes * 2; i++) {
        const angle = -Math.PI / 2 + i * Math.PI / spikes;
        const radius = i % 2 === 0 ? 285 + rnd() * 45 : 175 + rnd() * 30;
        pts.push(`${(500 + Math.cos(angle) * radius).toFixed(1)},${(320 + Math.sin(angle) * radius * 0.86).toFixed(1)}`);
      }
      return `<path d="M ${pts.join(' L ')} Z M 430,430 L 560,430 L 545,590 L 420,690 L 465,595 Z"/>`;
    }
    case 'heart':
      // Heart bubble (imgi_635 torn pink hearts, imgi_652 sticker heart):
      // two lobes, point at the bottom, tail rooted inside the lower body.
      return `<path d="M 500 585 C 380 505, 210 430, 150 300 C 105 195, 165 85, 285 80 C 370 77, 450 135, 500 205 C 550 135, 630 77, 715 80 C 835 85, 895 195, 850 300 C 790 430, 620 505, 500 585 Z M 430,500 L 560,500 L 545,595 L 420,680 L 460,600 Z"/>`;
    case 'wobbly':
      // Hand-drawn wobbly rect (imgi_637 graph-paper ink): uneven corners
      // and edges, drawn with the bold ink outline. Tail base raised into
      // the body like HEAD's rounded fix.
      return `<path d="M ${150 + j(16)} ${100 + j(16)} Q ${75 + j(16)} ${120 + j(16)} ${88 + j(16)} ${230 + j(16)} L ${108 + j(16)} ${450 + j(16)} Q ${118 + j(16)} ${560 + j(16)} ${240 + j(16)} ${572 + j(16)} L ${685 + j(16)} ${566 + j(16)} Q ${855 + j(16)} ${562 + j(16)} ${888 + j(16)} ${440 + j(16)} L ${912 + j(16)} ${220 + j(16)} Q ${920 + j(16)} ${108 + j(16)} ${785 + j(16)} ${92 + j(16)} Z M ${650 + j(10)} 500 L ${780 + j(10)} 680 L ${768 + j(10)} 480 Z"/>`;
    case 'torn': {
      // Torn-paper edge (imgi_635): an irregular rect-ish body whose whole
      // perimeter is small random tears, tail rooted inside the body.
      const pts = [];
      const n = 34;
      for (let i = 0; i < n; i++) {
        const a = -Math.PI / 2 + i * TAU / n;
        const rx = 400 + (rnd() - 0.5) * 52;
        const ry = 255 + (rnd() - 0.5) * 44;
        pts.push(`${(500 + Math.cos(a) * rx).toFixed(1)},${(320 + Math.sin(a) * ry).toFixed(1)}`);
      }
      return `<path d="M ${pts.join(' L ')} Z M 380,480 L 520,480 L 500,590 L 240,680 L 330,560 Z"/>`;
    }
    case 'watercolor':
      // Soft wash blob: smooth C-curve body with a gentle wobble, small
      // curved tail. The wash texture adds the bleed.
      return `<path d="M 170 330 C 180 150, 380 70, 540 95 C 700 55, 860 130, 885 280 C 920 420, 830 540, 660 570 C 520 610, 330 585, 240 520 C 160 470, 150 400, 170 330 Z M 380,520 L 480,545 L 400,675 L 335,555 Z"/>`;
    case 'folded':
      // Rect with a dog-eared corner (imgi_657 folded corners): the
      // top-right corner is cut on the diagonal, tail rooted inside.
      return `<path d="M 120 110 L 760 92 L 920 210 L 918 460 Q 912 565 800 572 L 250 580 Q 108 575 102 470 L 92 215 Q 88 118 120 110 Z M 640,500 L 760,500 L 745,600 L 700,685 L 690,585 Z"/>`;
    case 'zigzag':
      // Comic bubble with a zigzag bottom edge and a bent lightning tail
      // (imgi_657 bottom-left lightning tail).
      return `<path d="M 120 110 L 880 95 L 915 250 L 860 330 L 905 460 L 780 520 L 700 480 L 580 560 L 470 500 L 350 570 L 250 510 L 140 540 L 95 420 L 130 300 L 85 220 Z M 380,500 L 500,520 L 450,600 L 340,690 L 385,585 L 330,555 Z"/>`;
    case 'scallop': {
      // Scalloped-edge oval (imgi_691 cloud edges, imgi_657 clouds):
      // bumps around an ellipse, tail rooted inside the body.
      const pts = [];
      const bumps = 16;
      for (let i = 0; i < bumps * 2; i++) {
        const a = -Math.PI / 2 + i * Math.PI / bumps;
        const r = i % 2 === 0 ? 1 : 0.9;
        pts.push(`${(500 + Math.cos(a) * 400 * r).toFixed(1)},${(320 + Math.sin(a) * 255 * r).toFixed(1)}`);
      }
      return `<path d="M ${pts.join(' L ')} Z M 620,500 L 740,500 L 730,600 L 780,685 L 660,585 Z"/>`;
    }
    case 'rounded':
    default:
      return `<path d="M ${150 + j()} 95 Q ${70 + j()} 110 ${80 + j()} 215 L ${105 + j()} 450 Q ${112 + j()} 565 ${235 + j()} 575 L ${690 + j()} 570 Q ${860 + j()} 570 ${890 + j()} 445 L ${915 + j()} 220 Q ${925 + j()} 105 ${790 + j()} 90 Z M ${650 + j()} 500 L ${785 + j()} 680 L ${770 + j()} 480 Z"/>`;
  }
}

// --- Textures ---------------------------------------------------------------
// SVG <pattern>/<gradient> defs, clipped to the bubble body by the caller.
function textureDefs(id, type, color, rnd) {
  const grid = 18 + Math.floor(rnd() * 28);
  const angle = Math.floor(rnd() * 76) - 38;
  const foil1 = `#${Math.floor(rnd() * 0xffffff).toString(16).padStart(6, '0')}`;
  const foil2 = `#${Math.floor(rnd() * 0xffffff).toString(16).padStart(6, '0')}`;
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
    // --- New textures (this round's references) ---------------------------
    case 'halftone':
      // Halftone dot field (imgi_630): offset dot rows, dark on the fill.
      pattern = `<pattern id="${id}-pattern" width="16" height="16" patternUnits="userSpaceOnUse"><circle cx="4" cy="4" r="2.4" fill="#111111" fill-opacity="0.30"/><circle cx="12" cy="12" r="2.4" fill="#111111" fill-opacity="0.30"/><circle cx="12" cy="4" r="1.2" fill="#111111" fill-opacity="0.18"/><circle cx="4" cy="12" r="1.2" fill="#111111" fill-opacity="0.18"/></pattern>`; break;
    case 'kraft':
      // Kraft paper (imgi_668): warm fibres + speckles on the fill.
      pattern = `<pattern id="${id}-pattern" width="96" height="96" patternUnits="userSpaceOnUse" patternTransform="rotate(${angle})"><path d="M6 14 C22 8 34 20 50 12 S78 10 92 18 M2 58 C18 50 30 64 48 56 S76 54 94 62" fill="none" stroke="#8a6d3b" stroke-opacity="0.14" stroke-width="2"/><circle cx="12" cy="80" r="1.6" fill="#8a6d3b" fill-opacity="0.16"/><circle cx="66" cy="34" r="1.2" fill="#8a6d3b" fill-opacity="0.14"/><circle cx="84" cy="82" r="1.8" fill="#FFFFFF" fill-opacity="0.12"/></pattern>`; break;
    case 'watercolor':
      // Wash blotches: large soft low-opacity blobs, like a wet wash.
      pattern = `<pattern id="${id}-pattern" width="140" height="140" patternUnits="userSpaceOnUse"><circle cx="35" cy="40" r="34" fill="#FFFFFF" fill-opacity="0.12"/><circle cx="105" cy="30" r="26" fill="#111111" fill-opacity="0.06"/><circle cx="70" cy="105" r="38" fill="#FFFFFF" fill-opacity="0.10"/><circle cx="120" cy="110" r="20" fill="#111111" fill-opacity="0.05"/></pattern>`; break;
    case 'sticker':
      // Sticker sheen — the white border itself is drawn as an outline
      // group under the fill in buildShapeGroup (imgi_652 / imgi_691).
      pattern = `<pattern id="${id}-pattern" width="40" height="40" patternUnits="userSpaceOnUse"><rect width="40" height="40" fill="#FFFFFF" fill-opacity="0.05"/></pattern>`; break;
    case 'graph':
      // Graph paper (imgi_637 / imgi_678): fine grid + a bolder line
      // every 100 units.
      pattern = `<pattern id="${id}-pattern" width="100" height="100" patternUnits="userSpaceOnUse"><path d="M20 0 V100 M40 0 V100 M60 0 V100 M80 0 V100 M0 20 H100 M0 40 H100 M0 60 H100 M0 80 H100" stroke="#2f6fed" stroke-opacity="0.16" stroke-width="1"/><path d="M0 0 H100 M0 0 V100" stroke="#2f6fed" stroke-opacity="0.30" stroke-width="2"/></pattern>`; break;
    case 'newsprint':
      // Dense tiny dots (imgi_638 flat textured fills).
      pattern = `<pattern id="${id}-pattern" width="12" height="12" patternUnits="userSpaceOnUse"><circle cx="3" cy="3" r="0.9" fill="#111111" fill-opacity="0.22"/><circle cx="9" cy="9" r="0.9" fill="#111111" fill-opacity="0.22"/></pattern>`; break;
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
  for (let i = 0; i < lineCount; i++) {
    const x1 = 80 + rnd() * 220;
    const y1 = 70 + rnd() * 520;
    const x2 = 700 + rnd() * 230;
    const y2 = 70 + rnd() * 520;
    const cx = 300 + rnd() * 420;
    const cy = 60 + rnd() * 580;
    lines.push(`<path d="M${x1.toFixed(1)} ${y1.toFixed(1)} Q${cx.toFixed(1)} ${cy.toFixed(1)} ${x2.toFixed(1)} ${y2.toFixed(1)}" fill="none" stroke="#FFFFFF" stroke-opacity="0.10" stroke-width="${(4 + rnd() * 8).toFixed(1)}"/>`);
  }
  return lines.join('');
}

// Accent markup in the item's local 1000x700 space: a 4-point star, a set
// of motion lines, or small dots. Accents are only ever placed in the top
// corners (rollPlan), so they never cover the central text area and never
// collide with the tail (all tails point down).
function accentMarkup(accent) {
  if (!accent) return '';
  const { kind, cx, cy, size, color } = accent;
  if (kind === 'star') {
    const s = size;
    const s2 = size * 0.32;
    return `<path d="M ${cx} ${cy - s} L ${cx + s2} ${cy - s2} L ${cx + s} ${cy} L ${cx + s2} ${cy + s2} L ${cx} ${cy + s} L ${cx - s2} ${cy + s2} L ${cx - s} ${cy} L ${cx - s2} ${cy - s2} Z" fill="${color}"/>`;
  }
  if (kind === 'motion') {
    const lines = [];
    for (let i = 0; i < 3; i++) {
      const y = cy + i * size * 0.55;
      lines.push(`<path d="M ${cx} ${y} L ${cx + size * 1.6} ${y}" stroke="${color}" stroke-width="${Math.max(3, size * 0.14)}" stroke-linecap="round"/>`);
    }
    return lines.join('');
  }
  // dots
  return `<circle cx="${cx}" cy="${cy}" r="${size * 0.32}" fill="${color}"/><circle cx="${cx + size * 0.9}" cy="${cy + size * 0.5}" r="${size * 0.2}" fill="${color}"/>`;
}

function buildShapeGroup({ index, geomSeed, texSeed, color, accent, x, y, width, height, shapeType, textureType, rotate }) {
  const rndGeom = createRng(geomSeed >>> 0).next;
  const rndTex = createRng(texSeed >>> 0).next;
  const id = `s${index}-${(geomSeed >>> 0).toString(36)}`;
  const geom = shapeGeometry(shapeType, rndGeom);
  const defs = textureDefs(id, textureType, color, rndTex);
  const sx = width / 1000;
  const sy = height / 700;
  const cx = x + width / 2;
  const cy = y + height / 2;
  const detail = extraTextureMarkup(textureType, rndTex);
  // Sticker bubbles (imgi_652 / imgi_691) wear a thick white border: it is
  // drawn UNDER the fill so the fill covers its inner half and the white
  // shows outside the body as a border.
  const stickerOutline = textureType === 'sticker'
    ? `<g fill="none" stroke="#FFFFFF" stroke-width="30">${geom}</g>`
    : '';
  const edge = INK_SHAPES.has(shapeType)
    ? `<g fill="none" stroke="#111111" stroke-opacity="0.85" stroke-width="7">${geom}</g>`
    : textureType === 'fabric' || textureType === 'woven'
      ? `<g fill="none" stroke="#FFFFFF" stroke-opacity="0.34" stroke-width="8" stroke-dasharray="14 13">${geom}</g>`
      : `<g fill="none" stroke="#171717" stroke-opacity="0.075" stroke-width="5">${geom}</g>`;
  return {
    defs: `${defs}<clipPath id="${id}-clip">${geom}</clipPath>`,
    markup: `<g id="design-${index + 1}" data-design-index="${index + 1}" transform="translate(${cx.toFixed(2)} ${cy.toFixed(2)}) rotate(${rotate.toFixed(2)}) translate(${-cx.toFixed(2)} ${-cy.toFixed(2)})"><g transform="translate(${x.toFixed(2)} ${y.toFixed(2)})"><g transform="scale(${sx.toFixed(6)} ${sy.toFixed(6)})">${stickerOutline}<g fill="${color}">${geom}</g><g clip-path="url(#${id}-clip)" opacity="0.94"><rect x="0" y="0" width="1000" height="700" fill="url(#${id}-pattern)"/>${detail}</g>${edge}${accentMarkup(accent)}</g></g></g>`,
  };
}

function findBestGrid(count, width, height) {
  if (count <= 1) return { cols: 1, rows: 1 };
  const targetAspect = 1.34;
  let best = null;
  for (let cols = 1; cols <= count; cols++) {
    const rows = Math.ceil(count / cols);
    const cellAspect = (width / cols) / (height / rows);
    const empty = cols * rows - count;
    const score = Math.abs(Math.log(cellAspect / targetAspect)) + empty * 0.035 + Math.abs(cols - rows) * 0.002;
    if (!best || score < best.score) best = { cols, rows, score };
  }
  return { cols: best.cols, rows: best.rows };
}

// --- Plan sampling (deterministic from a seed) ------------------------------
// Every param is sampled from one seeded stream; plans are
// resolution-independent (items live in canvas coords, geometry in the
// shape's 1000x700 space), so the same plan renders at any canvas size
// and its signature is stable.
export function rollPlan(seed, opts = {}) {
  const variant = opts.variant != null ? opts.variant : 0;
  // The variant is mixed into the RNG seed: two plans that differ only by
  // variant sample different params, so the variant dial always mints a
  // genuinely different image (used by the createUniquePlan fallback).
  const rng = createRng(((seed >>> 0) ^ Math.imul(variant + 1, 2654435761)) >>> 0);
  const presetId = opts.preset && PRESETS[opts.preset] ? opts.preset : 'Random Mix';
  const preset = PRESETS[presetId];
  const width = opts.width || 3000;
  const height = opts.height || 2000;
  const mode = opts.mode === 'bundle' ? 'bundle' : 'single';
  const parsedCount = Number.parseInt(opts.count, 10);
  const count = mode === 'bundle' ? clamp(Number.isFinite(parsedCount) ? parsedCount : 12, 1, 200) : 1;
  const pool = preset.palettes || PALETTES.map((_, i) => i);
  const pickedIdx = pool[rng.int(0, pool.length - 1)];
  const sampled = PALETTES[pickedIdx];
  const custom = !!(opts.bgColor || opts.paletteColors || opts.transparent);
  const palette = {
    name: custom ? 'Custom' : sampled.name,
    bg: opts.transparent ? 'transparent' : (opts.bgColor ? opts.bgColor.toUpperCase() : sampled.bg),
    colors: opts.paletteColors ? [opts.paletteColors[0].toUpperCase(), (opts.paletteColors[1] || opts.paletteColors[0]).toUpperCase(), opts.paletteColors[0].toUpperCase()] : sampled.colors.slice(),
  };
  const shapePool = preset.shapes || SHAPES;
  const texturePool = preset.textures || TEXTURES;
  // opts.shape / opts.texture pin one shape/texture for every item
  // (used by the tests to prove every shape renders).
  const pinnedShape = opts.shape && SHAPES.includes(opts.shape) ? opts.shape : null;
  const pinnedTexture = opts.texture && TEXTURES.includes(opts.texture) ? opts.texture : null;

  const grid = findBestGrid(count, width, height);
  const cols = grid.cols;
  const rows = grid.rows;
  const margin = Math.max(34, Math.round(Math.min(width, height) * (count > 60 ? 0.018 : 0.032)));
  const gap = Math.max(12, Math.round(Math.min(width, height) * (count > 60 ? 0.008 : 0.014)));
  const cellW = (width - margin * 2 - gap * (cols - 1)) / cols;
  const cellH = (height - margin * 2 - gap * (rows - 1)) / rows;
  if (!(cellW > 0 && cellH > 0)) throw new Error('The artboard is too small for this bundle count. Increase width and height.');

  const usedPairs = new Set();
  const items = [];
  for (let i = 0; i < count; i++) {
    const col = i % cols;
    const row = Math.floor(i / cols);
    let shapeType;
    let textureType;
    let pair;
    let guard = 0;
    do {
      shapeType = pinnedShape || rng.pick(shapePool);
      textureType = pinnedTexture || rng.pick(texturePool);
      pair = `${shapeType}/${textureType}`;
      guard += 1;
    } while (usedPairs.has(pair) && usedPairs.size < shapePool.length * texturePool.length && guard < 50);
    usedPairs.add(pair);
    // Alternate the two palette fills across items (HEAD's behaviour).
    const color = (i % 2 === 0 ? palette.colors[0] : palette.colors[1]).toUpperCase();
    const innerPad = mode === 'single' ? 0.085 : (count > 60 ? 0.035 : 0.055);
    const maxW = cellW * (1 - innerPad * 2);
    const maxH = cellH * (1 - innerPad * 2);
    const aspect = 0.92 + rng.next() * 0.82;
    let itemW = maxW;
    let itemH = itemW / aspect;
    if (itemH > maxH) { itemH = maxH; itemW = itemH * aspect; }
    const scaleFactorW = mode === 'single' ? 0.86 + rng.next() * 0.10 : 0.88 + rng.next() * 0.10;
    const scaleFactorH = mode === 'single' ? 0.86 + rng.next() * 0.10 : 0.84 + rng.next() * 0.13;
    itemW *= scaleFactorW;
    itemH *= scaleFactorH;
    const cellX = margin + col * (cellW + gap);
    const cellY = margin + row * (cellH + gap);
    const jitterMax = Math.min(10, cellW * 0.018, cellH * 0.018);
    const x = cellX + (cellW - itemW) / 2 + (rng.next() - 0.5) * jitterMax;
    const y = cellY + (cellH - itemH) / 2 + (rng.next() - 0.5) * jitterMax;
    const rotate = mode === 'single' ? (rng.next() - 0.5) * 6 : (rng.next() - 0.5) * (count > 60 ? 3 : 7);
    const geomSeed = rng.int(1, 0xffffffff);
    const texSeed = rng.int(1, 0xffffffff);
    // The text area is the bubble's centre (local 1000x700 space:
    // x 300..700, y 224..406) — the part a user types into. Every tail
    // points down from the bottom edge and every accent sits in a top
    // corner, so both stay clear of it.
    const textArea = { x: x + itemW * 0.30, y: y + itemH * 0.32, w: itemW * 0.40, h: itemH * 0.26 };
    let accent = null;
    if (mode === 'single' && rng.chance(0.5)) {
      const kind = rng.pick(['star', 'motion', 'dots']);
      const topLeft = rng.chance(0.5);
      accent = {
        kind,
        cx: topLeft ? rng.range(70, 210) : rng.range(790, 930),
        cy: rng.range(70, 150),
        size: rng.range(26, 44),
        color: palette.colors[2],
      };
    }
    items.push({
      shape: shapeType,
      texture: textureType,
      color,
      x, y, width: itemW, height: itemH, rotate,
      geomSeed, texSeed,
      tail: SHAPE_TAILS[shapeType] || null,
      thoughtDots: shapeType === 'thought',
      textArea,
      accent,
    });
  }

  return {
    seed: seed >>> 0,
    variant,
    preset: presetId,
    paletteIndex: custom ? -1 : pickedIdx,
    palette,
    custom,
    width,
    height,
    mode,
    count,
    generatedCount: items.length,
    background: palette.bg,
    items: quantiseLayers(items),
    shapeIds: items.map((it) => it.shape),
    textureIds: items.map((it) => it.texture),
  };
}

// The signature is the plan's CONTENT (preset, palette, variant, items)
// — never the seed. Two plans with the same signature render the same
// image; different signatures render different images.
export function planSignature(plan) {
  return JSON.stringify([
    plan.preset,
    plan.palette.bg,
    plan.palette.colors,
    plan.variant,
    plan.width,
    plan.height,
    plan.mode,
    plan.count,
    plan.items.map((it) => [
      it.shape, it.texture, it.color, it.x, it.y, it.width, it.height,
      it.rotate, it.geomSeed, it.texSeed, it.accent,
    ]),
  ]);
}

// Roll fresh crypto-random plans until one is new to this session. `used` is
// a Set of signatures (session-level; a new page load starts a fresh set).
// `seedFn` is injectable so tests can force collisions. Returns
// { plan, signature, attempts, rerolled }.
export function createUniquePlan(used, opts = {}, seedFn = randomSeed) {
  for (let attempt = 1; attempt <= 200; attempt++) {
    const plan = rollPlan(seedFn(), opts);
    const sig = planSignature(plan);
    if (!used.has(sig)) {
      used.add(sig);
      return { plan, signature: sig, attempts: attempt, rerolled: attempt > 1 };
    }
  }
  // Practically unreachable (200 fresh 32-bit seeds colliding on content):
  // walk the variant dial — each variant re-rolls the params from a
  // different RNG stream, so it can never return a repeat.
  for (let v = 0; v < 10000; v++) {
    const plan = rollPlan(seedFn(), { ...opts, variant: v });
    const sig = planSignature(plan);
    if (!used.has(sig)) {
      used.add(sig);
      return { plan, signature: sig, attempts: 201 + v, rerolled: true };
    }
  }
  // Last resort (only if all 10,000 variants were somehow used): fresh seed.
  const plan = rollPlan(seedFn(), opts);
  const sig = planSignature(plan);
  used.add(sig);
  return { plan, signature: sig, attempts: 10201, rerolled: true };
}

// Thumbnail plan for a preset card: fixed seed, small size, same SVG path.
export function rollThumbPlan(name) {
  return rollPlan(presetThumbSeed(name), { preset: name, width: 240, height: 160 });
}

// --- SVG rendering (deterministic given a plan) ------------------------------
// The SVG string is the single source of truth: the canvas draw rasterises
// THIS string, and the SVG export downloads THIS string, so the exported
// SVG always matches the JPG on screen (HEAD re-rolled fresh randomness
// on every SVG export, so the two never matched).
export function buildSvgFromPlan(plan) {
  const defs = [];
  const items = [];
  plan.items.forEach((item, i) => {
    const group = buildShapeGroup({
      index: i,
      geomSeed: item.geomSeed,
      texSeed: item.texSeed,
      color: item.color,
      accent: item.accent,
      x: item.x, y: item.y, width: item.width, height: item.height,
      shapeType: item.shape, textureType: item.texture, rotate: item.rotate,
    });
    defs.push(group.defs);
    items.push(group.markup);
  });
  if (items.length !== plan.count) throw new Error(`Bundle generation mismatch: expected ${plan.count}, created ${items.length}.`);
  const bgRect = plan.background === 'transparent' ? '' : `<rect width="${plan.width}" height="${plan.height}" fill="${plan.background}"/>`;
  return `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" version="1.1" width="${plan.width}" height="${plan.height}" viewBox="0 0 ${plan.width} ${plan.height}" preserveAspectRatio="xMidYMid meet" color-interpolation="sRGB" color-interpolation-filters="sRGB" shape-rendering="geometricPrecision"><title>Paper Speech Bubble Generator</title><desc>Exactly ${plan.count} unique ${esc(plan.mode)} paper speech-bubble design${plan.count === 1 ? '' : 's'}, preset ${esc(plan.preset)}, seed ${plan.seed}. All colors use Illustrator-compatible RGB hex values.</desc><defs><clipPath id="artboardClip"><rect x="0" y="0" width="${plan.width}" height="${plan.height}"/></clipPath>${defs.join('')}</defs>${bgRect}<g clip-path="url(#artboardClip)">${items.join('')}</g></svg>`;
}

// --- Multi-preset selection ---------------------------------------------------
// Pure toggle for the checkbox-style preset picker. Selecting a preset
// adds it; selecting it again removes it — except the last remaining
// preset can never be removed, so the picker is never empty and the
// single-preset default behaviour (one preset chosen) is preserved.
export function togglePresetSelection(selected, name) {
  if (!PRESETS[name]) return selected.slice();
  if (selected.includes(name)) {
    if (selected.length <= 1) return selected.slice();
    return selected.filter((n) => n !== name);
  }
  return [...selected, name];
}

// --- Bundle ------------------------------------------------------------------
// One unique image per selected preset, in a single run. Every image gets
// its own fresh seed, and all of them roll against the SAME session-level
// `used` set — so no bundle image can duplicate another bundle image or
// any earlier generation (single or bundle). Each item carries its stored
// plan + SVG, so every bundle image keeps the SVG==JPG match when it is
// loaded onto the main canvas (stored-plan replay).
export function rollBundle(used, presetNames, opts = {}, seedFn = randomSeed) {
  if (!Array.isArray(presetNames) || presetNames.length < 2) {
    throw new Error('Bundle needs at least 2 selected presets.');
  }
  const items = [];
  let attempts = 0;
  let rerolled = false;
  for (const name of presetNames) {
    const r = createUniquePlan(used, { ...opts, preset: name }, seedFn);
    attempts += r.attempts;
    rerolled = rerolled || r.rerolled;
    items.push({ preset: name, plan: r.plan, signature: r.signature, svg: buildSvgFromPlan(r.plan) });
  }
  return { items, attempts, rerolled };
}

// Bundle file names carry the preset name, so a ZIP's files are
// self-describing: paper_speech_bubble_comic-ink_1.jpg / _1.svg, …
export function bundleFileName(preset, index, ext) {
  const slug = String(preset).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || 'preset';
  return `paper_speech_bubble_${slug}_${index + 1}.${ext}`;
}

// The ZIP entry list for a bundle: one JPG + one SVG per bundle image.
// Pure (no JSZip, no DOM) so the naming/count contract is unit-testable;
// the actual zipping is buildBundleZip below.
export function bundleZipEntries(items, jpgBlobs) {
  if (!Array.isArray(jpgBlobs) || jpgBlobs.length !== items.length) {
    throw new Error('Bundle ZIP needs exactly one JPG per bundle image.');
  }
  const entries = [];
  items.forEach((item, i) => {
    entries.push({ name: bundleFileName(item.preset, i, 'jpg'), blob: jpgBlobs[i] });
    entries.push({ name: bundleFileName(item.preset, i, 'svg'), blob: new Blob([item.svg], { type: 'image/svg+xml;charset=utf-8' }) });
  });
  return entries;
}

// ZIP builder — the repo's existing ZIP approach, exactly as the upscaler
// does it (src/services/upscalerService.js buildUpscaleZip): JSZip is
// imported DYNAMICALLY so this module stays importable in Node (pure-logic
// tests) without the dependency, `zip.file(name, blob)` per entry, then
// `generateAsync({ type: 'blob' })`. jszip ^3.10.1 is a repo dependency.
// The one deliberate difference: the upscaler's builder lives in
// upscalerService.js, whose top level re-exports ./localAiUpscale.js —
// importing that 1434-line service (AI engines, Space client) into a stock
// tool just for six lines of ZIP code would drag the whole upscaler
// service into this tool's bundle, and no stock tool imports from
// services/ today. So the same six lines live here instead.
// `loadZip` is injectable so tests can supply their own JSZip module;
// the component calls buildBundleZip(entries) and takes the default path.
export async function buildBundleZip(entries, loadZip) {
  const mod = await (loadZip ? loadZip() : import('jszip'));
  const JSZip = mod.default || mod;
  const zip = new JSZip();
  for (const entry of entries || []) {
    if (entry && entry.blob) zip.file(entry.name || 'image.jpg', entry.blob);
  }
  return zip.generateAsync({ type: 'blob' });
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

// Rasterise one stored plan to a JPG blob (used for bundle ZIPs). The JPG
// is painted over white when the plan has no background, so a transparent
// bundle image never flattens to black in the JPG.
export function rasterizePlanToBlob(plan, mime = 'image/jpeg', quality = 0.92) {
  return new Promise((resolve, reject) => {
    const svg = buildSvgFromPlan(plan);
    loadSvgImage(svg).then((img) => {
      const [w, h] = guardDim(plan.width, plan.height);
      const canvas = document.createElement('canvas');
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext('2d');
      if (mime === 'image/jpeg') {
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, w, h);
      }
      ctx.drawImage(img, 0, 0, w, h);
      canvas.toBlob(
        (b) => (b ? resolve(b) : reject(new Error('Could not rasterize the bundle image.'))),
        mime,
        quality,
      );
    }).catch(reject);
  });
}

export default function PaperSpeechBubble() {
  const usedSignaturesRef = useRef(new Set());
  // The plan currently on screen. Both the canvas draw and the SVG export
  // render THIS plan — the SVG can never be a different image than the JPG.
  const planRef = useRef(null);
  const drawTokenRef = useRef(0);
  const paintedRef = useRef(false);

  // Multi-select presets (checkbox-style): one preset chosen behaves
  // exactly like the old single preset; Generate uses the first selected.
  const [selectedPresets, setSelectedPresets] = useState(['Random Mix']);
  const [mode, setMode] = useState('single');
  const [bundleCount, setBundleCount] = useState('12');
  const [ratio, setRatio] = useState('landscape');
  const [width, setWidth] = useState('3000');
  const [height, setHeight] = useState('2000');
  const [randomColor, setRandomColor] = useState(true);
  const [mainColor, setMainColor] = useState('#f65c8a');
  const [secondColor, setSecondColor] = useState('#2f9b68');
  const [randomBg, setRandomBg] = useState(true);
  const [bgColor, setBgColor] = useState('#fff8e8');
  const [transparent, setTransparent] = useState(false);
  const [bundle, setBundle] = useState(null);
  const [bundleThumbs, setBundleThumbs] = useState([]);
  const [bundleBusy, setBundleBusy] = useState(false);
  const [zipBusy, setZipBusy] = useState(false);
  const [bundleStatus, setBundleStatus] = useState('');

  const preset = selectedPresets[0];

  const handleRatioChange = (v) => {
    setRatio(v);
    if (RATIO_SIZES[v]) { setWidth(String(RATIO_SIZES[v][0])); setHeight(String(RATIO_SIZES[v][1])); }
  };

  // Paint one stored plan onto a canvas (stored-plan replay: the canvas
  // and the SVG export both render this exact plan). Tag the request so a
  // stale, slower SVG never paints over a newer one.
  const paintPlan = useCallback((plan, canvas) => {
    if (!canvas) return;
    planRef.current = plan;
    const svg = buildSvgFromPlan(plan);
    // Raster at the declared design size (guardDim only caps absurd
    // customs at the 16MP pixel budget, preserving the ratio).
    const [w, h] = guardDim(plan.width, plan.height);
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    ctx.clearRect(0, 0, w, h);
    paintedRef.current = false;
    const token = ++drawTokenRef.current;
    loadSvgImage(svg)
      .then((img) => {
        if (drawTokenRef.current === token) {
          ctx.drawImage(img, 0, 0, w, h);
          paintedRef.current = true;
        }
      })
      .catch(() => {});
    if (randomColor) {
      setMainColor(plan.palette.colors[0]);
      setSecondColor(plan.palette.colors[1]);
    }
    if (randomBg && plan.background !== 'transparent') setBgColor(plan.background);
  }, [randomColor, randomBg]);

  // SVG export replays the CURRENT plan (same image as the canvas), not a
  // fresh random one.
  const buildSvg = useCallback(() => {
    if (!planRef.current) return null;
    return buildSvgFromPlan(planRef.current);
  }, []);

  const g = useStockGenerator({
    fileBase: () => `paper_speech_bubble_${Date.now()}`,
    format: 'jpg',
    intervalMs: 3000,
    buildSvg,
    isReady: () => paintedRef.current,
    draw: useCallback((canvas) => {
      if (!canvas) return;
      const [dw, dh] = resolveRatioSize(ratio, width, height);
      const opts = { width: dw, height: dh, preset, mode, count: bundleCount };
      if (!randomBg) opts.bgColor = bgColor;
      if (!randomColor) opts.paletteColors = [mainColor, secondColor];
      opts.transparent = transparent;
      const { plan } = createUniquePlan(usedSignaturesRef.current, opts);
      paintPlan(plan, canvas);
    }, [ratio, width, height, preset, mode, bundleCount, randomBg, bgColor, randomColor, mainColor, secondColor, transparent, paintPlan]),
  });

  const togglePreset = useCallback((name) => {
    setSelectedPresets((prev) => togglePresetSelection(prev, name));
  }, []);

  // Generate Bundle: one unique image per selected preset, in a single
  // run. All images roll against the same session-level used set, so no
  // bundle image duplicates another bundle image or any earlier
  // generation. The first bundle image is shown on the main canvas.
  const handleGenerateBundle = useCallback(() => {
    if (selectedPresets.length < 2 || bundleBusy) return;
    setBundleBusy(true);
    setBundleStatus('');
    try {
      const [dw, dh] = resolveRatioSize(ratio, width, height);
      const opts = { width: dw, height: dh, mode, count: bundleCount };
      if (!randomBg) opts.bgColor = bgColor;
      if (!randomColor) opts.paletteColors = [mainColor, secondColor];
      opts.transparent = transparent;
      const result = rollBundle(usedSignaturesRef.current, selectedPresets, opts);
      setBundle(result);
      setBundleStatus(`✓ Bundle ready — ${result.items.length} unique images, one per preset.`);
      const canvas = g.canvasRef.current;
      if (canvas && result.items.length > 0) paintPlan(result.items[0].plan, canvas);
    } catch {
      setBundleStatus('Could not generate the bundle — try again.');
    } finally {
      setBundleBusy(false);
    }
  }, [selectedPresets, bundleBusy, ratio, width, height, mode, bundleCount, randomBg, bgColor, randomColor, mainColor, secondColor, transparent, g, paintPlan]);

  // Load one bundle image onto the main canvas (stored-plan replay, so
  // its SVG export still matches the JPG on screen).
  const handleLoadBundleItem = useCallback((index) => {
    if (!bundle || !bundle.items[index]) return;
    const canvas = g.canvasRef.current;
    if (canvas) paintPlan(bundle.items[index].plan, canvas);
  }, [bundle, g, paintPlan]);

  // Download Bundle (.zip): one JPG + one SVG per bundle image, file
  // names carrying the preset name. ZIP via the repo's JSZip path
  // (dynamic import, same as the upscaler's buildUpscaleZip).
  const handleDownloadBundle = useCallback(async () => {
    if (!bundle || zipBusy) return;
    setZipBusy(true);
    setBundleStatus('Building ZIP…');
    try {
      const jpgBlobs = [];
      for (const item of bundle.items) {
        jpgBlobs.push(await rasterizePlanToBlob(item.plan));
      }
      const entries = bundleZipEntries(bundle.items, jpgBlobs);
      const zipBlob = await buildBundleZip(entries);
      downloadBlob(zipBlob, `paper_speech_bubble_bundle_${Date.now()}.zip`);
      setBundleStatus(`✓ Bundle ZIP saved — ${entries.length} files (${bundle.items.length} JPG + ${bundle.items.length} SVG).`);
    } catch {
      setBundleStatus('Could not build the ZIP — download the images one by one instead.');
    } finally {
      setZipBusy(false);
    }
  }, [bundle, zipBusy]);

  // Bundle gallery thumbnails: blob URLs from each bundle item's SVG.
  useEffect(() => {
    if (!bundle) {
      setBundleThumbs([]);
      return undefined;
    }
    const urls = bundle.items.map((item) => URL.createObjectURL(new Blob([item.svg], { type: 'image/svg+xml;charset=utf-8' })));
    setBundleThumbs(urls);
    return () => { urls.forEach((u) => URL.revokeObjectURL(u)); };
  }, [bundle]);

  return (
    <ToolPanel
      engine={g}
      icon={MessageSquare}
      title="Paper Speech Bubble Generator"
      subtitle="Paper, fabric, foil and comic callout shapes with organic textures"
      accent="from-amber-400 to-orange-500"
    >
      <Section icon={LayoutGrid} title="Style">
        <div className="grid grid-cols-3 gap-2">
          {PRESET_NAMES.map((name, i) => {
            const selected = selectedPresets.includes(name);
            return (
              <button
                key={name}
                type="button"
                onClick={() => togglePreset(name)}
                aria-pressed={selected}
                title={selected ? `${name} — selected, click to remove` : `${name} — click to select`}
                className={`overflow-hidden rounded-md border text-left transition ${selected ? 'border-violet-400 ring-2 ring-violet-400/60' : 'border-white/10 hover:border-white/30'}`}
              >
                <PresetThumb preset={name} />
                <span className="block px-1.5 py-1 text-[10px] leading-tight">
                  <span className="font-semibold">{String(i + 1).padStart(2, '0')}</span>
                  {' · '}
                  {name}
                </span>
              </button>
            );
          })}
        </div>
        <div className="mt-2 flex flex-wrap items-center gap-1.5">
          <span className="text-[11px] font-semibold text-gray-500 dark:text-gray-400">
            {selectedPresets.length} selected:
          </span>
          {selectedPresets.map((name) => (
            <button
              key={name}
              type="button"
              onClick={() => togglePreset(name)}
              aria-label={`Remove ${name}`}
              title={`Remove ${name}`}
              className="rounded-full bg-violet-100 px-2 py-0.5 text-[11px] font-semibold text-violet-700 hover:bg-violet-200 dark:bg-violet-900/40 dark:text-violet-200 dark:hover:bg-violet-900/70"
            >
              {name} ×
            </button>
          ))}
        </div>
      </Section>

      <Section icon={Package} title="Bundle">
        <p className="text-[11px] text-gray-500 dark:text-gray-400">
          Select 2 or more presets above, then generate one unique image per preset in a single run.
        </p>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={handleGenerateBundle}
            disabled={selectedPresets.length < 2 || bundleBusy}
            className="rounded-xl px-4 py-2.5 text-sm font-semibold bg-gray-900 text-white dark:bg-white dark:text-gray-900 hover:opacity-90 disabled:opacity-40 disabled:cursor-not-allowed"
          >
            {bundleBusy ? 'Generating bundle…' : `Generate Bundle (${selectedPresets.length} preset${selectedPresets.length === 1 ? '' : 's'})`}
          </button>
          <button
            type="button"
            onClick={handleDownloadBundle}
            disabled={!bundle || zipBusy}
            className="rounded-xl border border-gray-200 dark:border-gray-700 px-4 py-2.5 text-sm font-semibold hover:bg-gray-50 dark:hover:bg-gray-800 disabled:opacity-40 disabled:cursor-not-allowed"
          >
            {zipBusy ? 'Building ZIP…' : 'Download Bundle (.zip)'}
          </button>
        </div>
        {selectedPresets.length < 2 && (
          <p className="text-[11px] text-gray-500 dark:text-gray-400">
            Select at least 2 presets to enable Generate Bundle.
          </p>
        )}
        {bundleStatus && (
          <p className="text-[11px] text-gray-600 dark:text-gray-300">{bundleStatus}</p>
        )}
        {bundle && bundle.items.length > 0 && (
          <div className="grid grid-cols-3 gap-2">
            {bundle.items.map((item, i) => (
              <button
                key={`${item.preset}-${item.plan.seed}`}
                type="button"
                onClick={() => handleLoadBundleItem(i)}
                title={`${item.preset} — click to show on the main canvas`}
                className="overflow-hidden rounded-md border border-gray-200 text-left transition hover:border-gray-400 dark:border-gray-700 dark:hover:border-gray-500"
              >
                {bundleThumbs[i] ? (
                  <img src={bundleThumbs[i]} alt={item.preset} className="h-auto w-full" />
                ) : (
                  <div className="aspect-[3/2] w-full bg-gray-100 dark:bg-gray-800" aria-hidden="true" />
                )}
                <span className="block px-1.5 py-1 text-[10px] leading-tight">
                  <span className="font-semibold">{String(i + 1).padStart(2, '0')}</span>
                  {' · '}
                  {item.preset}
                </span>
              </button>
            ))}
          </div>
        )}
      </Section>

      <Section icon={Layers} title="Mode">
        <div className="grid grid-cols-2 gap-1 p-1 rounded-lg bg-gray-100 dark:bg-gray-800">
          {['single', 'bundle'].map((m) => (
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
        <RatioSizeFields ratio={ratio} onRatio={handleRatioChange} width={width} height={height} onWidth={setWidth} onHeight={setHeight} />
      </Section>

      <Section icon={Palette} title="Color Control">
        <Toggle checked={randomColor} onChange={setRandomColor} label="Unique random shape colors" />
        <ColorField label="Main color" value={mainColor} onChange={setMainColor} disabled={randomColor} />
        <ColorField label="Second color" value={secondColor} onChange={setSecondColor} disabled={randomColor} />
        <Toggle checked={randomBg} onChange={setRandomBg} label="Random background" />
        <ColorField label="Background color" value={bgColor} onChange={setBgColor} disabled={randomBg} />
        <Toggle checked={transparent} onChange={setTransparent} label="Transparent background" />
      </Section>

      <Section icon={Download} title="Export">
        <SelectField label="File format" value={g.format} onChange={g.setFormat} options={['jpg', 'png', 'svg']} />
        <NumberField label="Auto every (seconds)" value={Math.round(g.interval / 1000)} onChange={(v) => g.setInterval((parseInt(v, 10) || 3) * 1000)} min={1} max={60} />
        <Toggle checked={g.autosave} onChange={g.setAutosave} label="Auto download" />
      </Section>
    </ToolPanel>
  );
}

// --- Visual preset card ------------------------------------------------------
// One thumbnail per preset: a live mini render of the preset through the
// tool's own SVG path (rollThumbPlan — fixed seed, 240x160), rendered into
// an <img> via a blob URL. Defined below the component so the pure helpers
// above stay JSX-free.
const PresetThumb = memo(function PresetThumb({ preset }) {
  const [src, setSrc] = useState('');
  useEffect(() => {
    const svg = buildSvgFromPlan(rollThumbPlan(preset));
    const url = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml;charset=utf-8' }));
    setSrc(url);
    return () => URL.revokeObjectURL(url);
  }, [preset]);
  if (!src) return <div className="aspect-[3/2] w-full bg-gray-100 dark:bg-gray-800" aria-hidden="true" />;
  return <img src={src} width={240} height={160} className="h-auto w-full rounded-sm" alt="" />;
});
