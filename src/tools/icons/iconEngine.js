// Icon Builder Pro v2 engine. Renders icons (library or AI, 24×24 element
// format) into stock sheets: hero set (big icon + title panel), grid,
// style variants, single. Looks: line, glyph, two-tone, duotone, flat
// colour, gradient, circle filled, circle outline, squircle, line accent.

import { mix, luminance, fx, makeRng } from '../stock/stockPalettes.js';
import { ICONS } from './iconLibrary.js';
import { ICONS2, CATEGORIES } from './iconLibrary2.js';

export const ALL_ICONS = [...ICONS, ...ICONS2].map((ic) => ({ ...ic, id: `${ic.theme}:${ic.name}` }));
export { CATEGORIES };

export const LAYOUTS = [
  ['hero', 'Hero set', 'Big icon + title panel, labelled grid'],
  ['grid', 'Grid', 'Clean icon grid, optional labels'],
  ['variants', 'Style variants', 'Same icons in 4 styles, one row each'],
  ['single', 'Single icon', 'One big icon for single-icon uploads'],
];
export const LOOKS = [
  ['twotone', 'Two-tone'], ['glyph', 'Glyph / solid'], ['line', 'Line'], ['duotone', 'Duotone'],
  ['flat', 'Flat colour'], ['gradient', 'Gradient'], ['circle', 'Circle filled'], ['ring', 'Circle outline'],
  ['squircle', 'Squircle'], ['accent', 'Line + accent'],
];
export const COLOR_PRESETS = [
  ['Navy & Sky', '#14366B', '#2E90EA'], ['Black', '#111111', '#111111'], ['Charcoal & Orange', '#1F2937', '#F97316'],
  ['Teal & Lime', '#0F766E', '#84CC16'], ['Purple & Pink', '#4C1D95', '#EC4899'], ['Red & Coral', '#B91C1C', '#FB7185'],
  ['Green & Mint', '#166534', '#34D399'], ['Gold & Black', '#111111', '#D4A017'], ['Blue & Yellow', '#1E40AF', '#FACC15'],
];

function parseEl(src) {
  const code = src[0];
  const accent = src[1] === '!';
  const rest = src.slice(accent ? 2 : 1).trim();
  if ('SDL'.includes(code)) return { code, accent, d: rest };
  return { code, accent, n: rest.split(/\s+/).map(Number) };
}
const cache = new Map();
function elsOf(icon) {
  const key = icon.els.join('|');
  if (!cache.has(key)) {
    const els = icon.els.map(parseEl);
    // Icons without "!" marks: auto-pick an accent so two-tone still reads.
    if (!els.some((e) => e.accent)) {
      const shapes = els.filter((e) => 'SCR'.includes(e.code));
      if (shapes.length > 1) shapes[shapes.length - 1].accent = true;
      els.forEach((e) => { if (e.code === 'P' || e.code === 'c') e.accent = true; });
    }
    cache.set(key, els);
  }
  return cache.get(key);
}

const MODS = {
  check: 'M15.8 18 L17.4 19.6 L20.3 16.6', plus: 'M18 15.6 V20.4 M15.6 18 H20.4', close: 'M16.3 16.3 L19.7 19.7 M19.7 16.3 L16.3 19.7',
  clock: 'M18 15.5 V18 L19.8 19.2', up: 'M18 20.3 V15.7 M16.1 17.6 L18 15.7 L19.9 17.6', search: 'M17.4 17.4 m-1.6 0 a1.6 1.6 0 1 0 3.2 0 a1.6 1.6 0 1 0 -3.2 0 M18.6 18.6 L20.2 20.2',
  heart: 'M18 20.2 C16 18.9 15.4 17.8 15.6 16.9 A1.3 1.3 0 0 1 18 16.4 A1.3 1.3 0 0 1 20.4 16.9 C20.6 17.8 20 18.9 18 20.2 Z',
  star: 'M18 15.4 L18.8 17.1 L20.6 17.3 L19.2 18.5 L19.6 20.3 L18 19.4 L16.4 20.3 L16.8 18.5 L15.4 17.3 L17.2 17.1 Z',
  dollar: 'M19.3 16.4 C19 15.9 18.6 15.7 18 15.7 C17.1 15.7 16.8 16.3 16.8 16.7 C16.8 18 19.3 17.5 19.3 19 C19.3 19.6 18.7 20.2 18 20.2 C17.3 20.2 16.9 19.9 16.7 19.5 M18 15 V15.7 M18 20.2 V21',
  lock: 'M16.2 17.6 H19.8 V20.4 H16.2 Z M16.9 17.6 V16.6 A1.1 1.1 0 0 1 19.1 16.6 V17.6',
};
export const MOD_KEYS = Object.keys(MODS);

// C = { primary, secondary, knock, sw, cap, gid }
export function iconMarkup(icon, look, C) {
  const { primary: p, secondary: s, knock: k, sw, cap, gid } = C;
  const join = cap === 'round' ? 'round' : 'miter';
  const st = (c, w = sw) => `fill="none" stroke="${c}" stroke-width="${fx(w * 100) / 100}" stroke-linecap="${cap}" stroke-linejoin="${join}"`;
  const fillSt = (f, c, w = sw) => `fill="${f}" stroke="${c}" stroke-width="${fx(w * 100) / 100}" stroke-linecap="${cap}" stroke-linejoin="${join}"`;
  const els = elsOf(icon);
  const shapes = els.filter((e) => 'SCR'.includes(e.code));
  const inside = (x, y) => shapes.some((e) => (e.code === 'C' ? Math.hypot(x - e.n[0], y - e.n[1]) < e.n[2] : e.code === 'R' ? x > e.n[0] && x < e.n[0] + e.n[2] && y > e.n[1] && y < e.n[1] + e.n[3] : false));
  const flat = [s, mix(s, p, 0.45), mix(s, '#FFFFFF', 0.35), p];
  let fi = 0;
  const geo = (e, a) => {
    if ('SDL'.includes(e.code)) return `<path d="${e.d}" ${a}/>`;
    if ('CcP'.includes(e.code)) return `<circle cx="${e.n[0]}" cy="${e.n[1]}" r="${e.n[2]}" ${a}/>`;
    return `<rect x="${e.n[0]}" y="${e.n[1]}" width="${e.n[2]}" height="${e.n[3]}" rx="${e.n[4] || 0}" ${a}/>`;
  };
  const out = els.map((e) => {
    const isShape = 'SCR'.includes(e.code), isDetail = 'Dcr'.includes(e.code);
    const tone = e.accent ? s : p;
    if (look === 'line') return e.code === 'P' ? geo(e, `fill="${p}"`) : geo(e, st(p));
    if (look === 'accent') return e.code === 'P' ? geo(e, `fill="${s}"`) : geo(e, st(e.accent || isDetail ? s : p));
    if (look === 'glyph' || look === 'gradient') {
      const f = look === 'gradient' ? `url(#${gid})` : p;
      if (e.code === 'P') return geo(e, `fill="${inside(e.n[0], e.n[1]) ? k : p}"`);
      if (isShape) return geo(e, fillSt(f, look === 'gradient' ? s : p));
      if (isDetail) return geo(e, st(k));
      return geo(e, st(p));
    }
    if (look === 'twotone') {
      if (e.code === 'P') return geo(e, `fill="${e.accent ? s : (inside(e.n[0], e.n[1]) ? k : p)}"`);
      if (isShape) return geo(e, fillSt(tone, tone));
      if (isDetail) return geo(e, st(e.accent ? s : k));
      return geo(e, st(tone));
    }
    if (look === 'duotone') {
      if (e.code === 'P') return geo(e, `fill="${p}"`);
      if (isShape) return geo(e, fillSt(mix(s, k, 0.65), p));
      return geo(e, st(p));
    }
    if (e.code === 'P') return geo(e, `fill="${inside(e.n[0], e.n[1]) ? '#FFFFFF' : p}"`);
    if (isShape) { const c = e.accent ? s : flat[fi++ % flat.length]; return geo(e, fillSt(c, c, sw * 0.5)); }
    if (isDetail) return geo(e, st('#FFFFFF', sw * 0.9));
    return geo(e, st(p));
  });
  if (icon.mod) {
    const badge = look === 'line' ? p : s;
    out.push(`<circle cx="18" cy="18" r="5.6" fill="${k}"/><circle cx="18" cy="18" r="4.6" fill="${badge}"/>`);
    const m = MODS[icon.mod];
    out.push(icon.mod === 'heart' || icon.mod === 'star' ? `<path d="${m}" fill="${k}"/>` : `<path d="${m}" fill="none" stroke="${k}" stroke-width="1.25" stroke-linecap="round" stroke-linejoin="round"/>`);
  }
  return out.join('');
}

const CIRCLE = (a) => `<circle cx="12" cy="12" r="11.5" ${a}/>`;
const SQUIRCLE = (a) => `<path d="M12 0.5 C21 0.5 23.5 3 23.5 12 C23.5 21 21 23.5 12 23.5 C3 23.5 0.5 21 0.5 12 C0.5 3 3 0.5 12 0.5 Z" ${a}/>`;

export function placeIcon(icon, look, x, y, s, C) {
  let inner;
  if (look === 'circle' || look === 'squircle') {
    const fill = look === 'circle' ? C.primary : C.secondary;
    const fg = luminance(fill) > 0.62 ? '#151515' : '#FFFFFF';
    inner = (look === 'circle' ? CIRCLE : SQUIRCLE)(`fill="${fill}"`) +
      `<g transform="translate(4.3 4.3) scale(.64)">${iconMarkup(icon, 'line', { ...C, primary: fg, secondary: fg, knock: fill, sw: C.sw * 1.15 })}</g>`;
  } else if (look === 'ring') {
    inner = CIRCLE(`fill="none" stroke="${C.primary}" stroke-width="${fx(C.sw * 80) / 100}"`) +
      `<g transform="translate(4.3 4.3) scale(.64)">${iconMarkup(icon, 'line', { ...C, sw: C.sw * 1.15 })}</g>`;
  } else inner = iconMarkup(icon, look, C);
  return `<g transform="translate(${fx(x)} ${fx(y)}) scale(${fx((s / 24) * 1000) / 1000})">${inner}</g>`;
}

const esc = (t) => String(t).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const FONT = 'Arial, Helvetica, sans-serif';

function bestCols(n, w, h) {
  const ideal = Math.sqrt(n * (w / h));
  let cols = Math.max(1, Math.round(ideal)), best = Infinity;
  for (let c = Math.max(1, Math.floor(ideal) - 2); c <= Math.ceil(ideal) + 2; c++) {
    const r = Math.ceil(n / c);
    const score = (c * r - n) * 2 + Math.abs((w / c) / (h / r) - 1) * 3;
    if (score < best) { best = score; cols = c; }
  }
  return cols;
}

function gridInto(out, icons, look, box, C, labels, labelCol) {
  const n = icons.length;
  if (!n) return;
  const cols = bestCols(n, box.w, box.h);
  const rows = Math.ceil(n / cols);
  const cw = box.w / cols, ch = box.h / rows;
  const s = Math.min(cw * 0.5, ch * (labels ? 0.48 : 0.6));
  icons.forEach((ic, i) => {
    const cx = box.x + (i % cols + 0.5) * cw;
    const cy = box.y + (Math.floor(i / cols) + 0.5) * ch - (labels ? ch * 0.1 : 0);
    out.push(placeIcon(ic, look, cx - s / 2, cy - s / 2, s, C));
    if (labels) {
      const label = ic.label || ic.name;
      const fs = Math.min(ch * 0.085, (cw * 0.9) / (label.length * 0.64));
      out.push(`<text x="${fx(cx)}" y="${fx(cy + s / 2 + fs * 1.7)}" font-family="${FONT}" font-weight="700" font-size="${fx(fs)}" fill="${labelCol}" text-anchor="middle">${esc(label.toUpperCase())}</text>`);
    }
  });
}

export function renderSheet(o) {
  const { width: W, height: H, icons, layout = 'hero', look = 'twotone', primary, secondary, bg = '#FFFFFF', sw = 1.6, cap = 'round',
    labels = true, title = '', heroIcon = null, transparent = false, variantLooks = ['line', 'glyph', 'circle', 'ring'] } = o;
  const knock = transparent ? '#FFFFFF' : bg;
  const C = { primary, secondary, knock, sw, cap, gid: 'ibg' };
  const defs = [`<linearGradient id="ibg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${secondary}"/><stop offset="1" stop-color="${primary}"/></linearGradient>`];
  const out = [];
  const M = Math.min(W, H);
  const labelCol = luminance(bg) < 0.4 ? '#E5E7EB' : mix(primary, '#000000', 0.25);
  if (layout === 'single') {
    const ic = icons[0];
    const s = M * 0.66;
    if (ic) out.push(placeIcon(ic, look, W / 2 - s / 2, H / 2 - s / 2 - (labels ? M * 0.04 : 0), s, C));
    if (ic && labels) out.push(`<text x="${fx(W / 2)}" y="${fx(H / 2 + s / 2 + M * 0.06)}" font-family="${FONT}" font-weight="700" font-size="${fx(M * 0.045)}" fill="${labelCol}" text-anchor="middle">${esc((ic.label || ic.name).toUpperCase())}</text>`);
  } else if (layout === 'variants') {
    const list = icons.slice(0, 10);
    const rows = variantLooks.length;
    const cw = W / (list.length + 0.6), ch = H / (rows + 0.6);
    const s = Math.min(cw, ch) * 0.6;
    variantLooks.forEach((l, r) => list.forEach((ic, i) => out.push(placeIcon(ic, l, cw * (i + 0.8) - s / 2, ch * (r + 0.8) - s / 2, s, C))));
  } else if (layout === 'hero' && (title || heroIcon)) {
    const pw = W * 0.24;
    out.push(`<g id="Hero_panel"><rect width="${fx(pw)}" height="${H}" fill="${primary}"/>`);
    const hs = pw * 0.5;
    if (heroIcon) out.push(placeIcon(heroIcon, 'line', pw / 2 - hs / 2, H * 0.14, hs, { ...C, primary: '#FFFFFF', knock: primary, sw: sw * 1.1 }));
    const words = String(title || '').toUpperCase().split(/\s+/).filter(Boolean);
    const lines = [];
    words.forEach((w) => { const last = lines[lines.length - 1]; if (last && `${last} ${w}`.length <= 10) lines[lines.length - 1] = `${last} ${w}`; else lines.push(w); });
    const fs = Math.min(pw * 0.17, (pw * 0.84) / (Math.max(4, ...lines.map((l) => l.length)) * 0.66));
    let y = H * 0.14 + hs + H * 0.08 + fs;
    lines.forEach((l) => { out.push(`<text x="${fx(pw / 2)}" y="${fx(y)}" font-family="${FONT}" font-weight="900" font-size="${fx(fs)}" fill="#FFFFFF" text-anchor="middle">${esc(l)}</text>`); y += fs * 1.05; });
    if (lines.length) {
      out.push(`<rect x="${fx(pw * 0.2)}" y="${fx(y - fs * 0.6)}" width="${fx(pw * 0.6)}" height="${fx(H * 0.008)}" fill="${secondary}"/>`);
      out.push(`<text x="${fx(pw / 2)}" y="${fx(y + fs * 0.55)}" font-family="${FONT}" font-weight="700" font-size="${fx(fs * 0.62)}" fill="${secondary}" text-anchor="middle" letter-spacing="${fx(fs * 0.05)}">ICONS</text>`);
    }
    out.push('</g>');
    const x0 = pw + W * 0.02;
    gridInto(out, icons, look, { x: x0, y: H * 0.05, w: W - x0 - W * 0.02, h: H * 0.9 }, C, labels, labelCol);
  } else {
    gridInto(out, icons, look, { x: W * 0.03, y: H * 0.05, w: W * 0.94, h: H * 0.9 }, C, labels, labelCol);
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}"><defs>${defs.join('')}</defs>` +
    (transparent ? '' : `<g id="Background"><rect width="${W}" height="${H}" fill="${bg}"/></g>`) +
    `<g id="Icons">${out.join('')}</g></svg>`;
}

export function renderSingleSvg(icon, look, C, size = 1000, transparent = true, bg = '#FFFFFF') {
  const s = size * 0.8;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 ${size} ${size}"><defs><linearGradient id="ibg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${C.secondary}"/><stop offset="1" stop-color="${C.primary}"/></linearGradient></defs>` +
    (transparent ? '' : `<rect width="${size}" height="${size}" fill="${bg}"/>`) + placeIcon(icon, look, (size - s) / 2, (size - s) / 2, s, { ...C, gid: 'ibg' }) + '</svg>';
}

// n icons from a pool; ~30% become compound icons with a modifier badge.
// weight(icon) > 0: higher = more likely to come early (icon rotation —
// the page passes 1 / (1 + times used) so rarely used icons lead).
export function randomPick(pool, n, seed, compound = 0.3, weight = null) {
  const rng = makeRng(seed);
  const plain = weight
    // Weighted random order (Efraimidis–Spirakis): key = u^(1/w).
    ? pool.map((ic) => ({ ic, k: Math.pow(rng.next(), 1 / Math.max(1e-3, weight(ic))) })).sort((a, b) => b.k - a.k).map((x) => x.ic)
    : rng.shuffle(pool);
  const out = [];
  const used = new Set();
  for (const ic of plain) {
    if (out.length >= n) break;
    const mods = MOD_KEYS.filter((m) => !ic.name.includes(m));
    if (rng.chance(compound)) {
      const mod = rng.pick(mods), name = `${ic.name} ${mod}`;
      if (!used.has(name)) { used.add(name); out.push({ ...ic, mod, name, id: `${ic.id}+${mod}` }); continue; }
    }
    if (!used.has(ic.name)) { used.add(ic.name); out.push(ic); }
  }
  let guard = 0;
  while (out.length < n && pool.length && guard++ < 3000) {
    const ic = rng.pick(pool), mod = rng.pick(MOD_KEYS.filter((m) => !ic.name.includes(m))), name = `${ic.name} ${mod}`;
    if (!used.has(name)) { used.add(name); out.push({ ...ic, mod, name, id: `${ic.id}+${mod}` }); }
  }
  return out;
}

export function sanitizeAiIcons(list, theme = 'ai') {
  const okCode = /^[SDLCcRrP]!?\s/;
  const okPath = /^[MmLlHhVvCcSsQqTtAaZz0-9.,\s-]+$/;
  return (Array.isArray(list) ? list : []).map((ic) => {
    const name = String((ic && ic.name) || '').toLowerCase().replace(/[^a-z0-9 -]/g, '').slice(0, 28).trim();
    const els = (Array.isArray(ic && ic.els) ? ic.els : []).map(String).filter((e) => {
      if (!okCode.test(e)) return false;
      const body = e.slice(e[1] === '!' ? 2 : 1);
      return 'SDL'.includes(e[0]) ? okPath.test(body) : /^[\d.\s-]+$/.test(body);
    }).slice(0, 14);
    return name && els.length ? { name, theme, els, ai: true, id: `${theme}:ai:${name}` } : null;
  }).filter(Boolean);
}

export const AI_ICON_PROMPT = (topic, n) => `You are a senior icon designer making a premium stock icon set. Design ${n} ORIGINAL, distinct icons for: "${topic}".
Each icon on a 24x24 grid with 2px padding, consistent visual weight, clear silhouettes readable at 24px, modern two-tone style. Never copy existing icon sets or logos.
Return ONLY JSON: {"icons":[{"name":"short name","els":["S M3 11 L12 4 L20 11 V20 H3 Z","D M9 20 V14 H15 V20","C! 18 6 3"]}]}
Element codes (string = code, optional "!" for the ACCENT colour part, a space, then data):
- "S <svg path>" closed main shape (filled in solid styles)
- "D <svg path>" inner detail line drawn on top of a shape
- "L <svg path>" open stroke line
- "C cx cy r" circle shape; "c cx cy r" circle detail
- "R x y w h rx" rect shape; "r x y w h rx" rect detail
- "P cx cy r" small dot (r 0.8-1.6)
Mark one or two elements per icon with "!" (the accent part). Absolute path commands only (M L H V C Q A Z), coordinates 1.5-22.5, 3-10 elements per icon. Names: 1-3 lowercase words.`;
