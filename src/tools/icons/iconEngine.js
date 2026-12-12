// Icon Builder Pro engine. Renders the CSV Tree icon library (or AI-drawn
// icons in the same 24×24 element format) as single icons, grid sets,
// titled sets and style-variant sheets. Every generate is a new design:
// the seed picks the icons, compound modifier badges, stroke weight,
// caps, accent colour, container shape and look.

import { makeRng, resolvePalette, mix, luminance, fx } from '../stock/stockPalettes.js';
import { ICONS, ICON_THEMES, SET_TITLES } from './iconLibrary.js';

export const ICON_LAYOUTS = ['grid set', 'titled set', 'style variants', 'single'];
export const ICON_LOOKS = ['random', 'line', 'solid', 'duotone', 'flat colour', 'gradient', 'circle filled', 'circle outline', 'squircle colour', 'line accent'];
export const ICON_THEME_OPTIONS = ['mixed', ...Object.keys(ICON_THEMES)];
export const ICON_COUNTS = ['9', '16', '25', '36', '50'];

// ---------------------------------------------------------------- parsing
function parseEl(src) {
  const code = src[0];
  const rest = src.slice(1).trim();
  if ('SDL'.includes(code)) return { code, d: rest };
  const n = rest.split(/\s+/).map(Number);
  return { code, n };
}
const parsed = new WeakMap();
function elsOf(icon) {
  if (!parsed.has(icon)) parsed.set(icon, icon.els.map(parseEl));
  return parsed.get(icon);
}

// Modifier badges: drawn in a r=5 circle at (18,18) of the 24 grid.
const MODS = {
  check: 'M15.8 18 L17.4 19.6 L20.3 16.6',
  plus: 'M18 15.6 V20.4 M15.6 18 H20.4',
  close: 'M16.3 16.3 L19.7 19.7 M19.7 16.3 L16.3 19.7',
  clock: 'M18 15.5 V18 L19.8 19.2',
  heart: 'M18 20.2 C16 18.9 15.4 17.8 15.6 16.9 A1.3 1.3 0 0 1 18 16.4 A1.3 1.3 0 0 1 20.4 16.9 C20.6 17.8 20 18.9 18 20.2 Z',
  dollar: 'M19.3 16.4 C19 15.9 18.6 15.7 18 15.7 C17.1 15.7 16.8 16.3 16.8 16.7 C16.8 18 19.3 17.5 19.3 19 C19.3 19.6 18.7 20.2 18 20.2 C17.3 20.2 16.9 19.9 16.7 19.5 M18 15 V15.7 M18 20.2 V21',
  lock: 'M16.2 17.6 H19.8 V20.4 H16.2 Z M16.9 17.6 V16.6 A1.1 1.1 0 0 1 19.1 16.6 V17.6',
  star: 'M18 15.4 L18.8 17.1 L20.6 17.3 L19.2 18.5 L19.6 20.3 L18 19.4 L16.4 20.3 L16.8 18.5 L15.4 17.3 L17.2 17.1 Z',
  up: 'M18 20.3 V15.7 M16.1 17.6 L18 15.7 L19.9 17.6',
  search: 'M17.4 17.4 m-1.6 0 a1.6 1.6 0 1 0 3.2 0 a1.6 1.6 0 1 0 -3.2 0 M18.6 18.6 L20.2 20.2',
};
const MOD_KEYS = Object.keys(MODS);

// ---------------------------------------------------------------- rendering
// Returns markup in 24×24 space for one icon in one look.
function renderIcon(icon, look, P) {
  const { ink, accent, knock, light, sw, cap, gid, flat } = P;
  const join = cap === 'round' ? 'round' : 'miter';
  const stroke = (c, w = sw) => `fill="none" stroke="${c}" stroke-width="${fx(w * 10) / 10}" stroke-linecap="${cap}" stroke-linejoin="${join}"`;
  const els = elsOf(icon);
  const solidish = look === 'solid' || look === 'gradient';
  const shapeFill = look === 'gradient' ? `url(#${gid})` : ink;
  const shapes = els.filter((e) => 'SCR'.includes(e.code));
  const insideShape = (x, y) => shapes.some((e) => (e.code === 'C' ? Math.hypot(x - e.n[0], y - e.n[1]) < e.n[2] : e.code === 'R' ? x > e.n[0] && x < e.n[0] + e.n[2] && y > e.n[1] && y < e.n[1] + e.n[3] : false));
  let si = 0;
  const out = els.map((e) => {
    const shp = (attrs) => {
      if (e.code === 'S' || e.code === 'D' || e.code === 'L') return `<path d="${e.d}" ${attrs}/>`;
      if (e.code === 'C' || e.code === 'c' || e.code === 'P') return `<circle cx="${e.n[0]}" cy="${e.n[1]}" r="${e.n[2]}" ${attrs}/>`;
      return `<rect x="${e.n[0]}" y="${e.n[1]}" width="${e.n[2]}" height="${e.n[3]}" rx="${e.n[4] || 0}" ${attrs}/>`;
    };
    const isShape = 'SCR'.includes(e.code);
    const isDetail = 'Dcr'.includes(e.code);
    if (e.code === 'P') return shp(`fill="${solidish && insideShape(e.n[0], e.n[1]) ? knock : look === 'line accent' ? accent : ink}"`);
    if (solidish) {
      if (isShape) return shp(`fill="${shapeFill}" ${stroke(look === 'gradient' ? accent : ink)}`.replace('fill="none" ', ''));
      if (isDetail) return shp(stroke(knock));
      return shp(stroke(ink));
    }
    if (look === 'duotone') {
      if (isShape) return shp(`fill="${light}" ${stroke(ink)}`.replace('fill="none" ', ''));
      return shp(stroke(ink));
    }
    if (look === 'flat colour') {
      if (isShape) { const c = flat[si++ % flat.length]; return shp(`fill="${c}" ${stroke(mix(c, '#000000', 0.35), sw * 0.6)}`.replace('fill="none" ', '')); }
      if (isDetail) return shp(stroke('#FFFFFF', sw * 0.9));
      return shp(stroke(ink));
    }
    if (look === 'line accent') return shp(stroke(isDetail ? accent : ink));
    return shp(stroke(ink)); // line, circle*, squircle (ink is set by caller)
  });
  if (icon.mod) {
    const badge = look === 'line' || look === 'circle outline' || look === 'line accent' ? accent : look === 'duotone' ? accent : ink === knock ? accent : (solidish ? accent : ink);
    out.push(`<circle cx="18" cy="18" r="5.6" fill="${knock}"/><circle cx="18" cy="18" r="4.6" fill="${badge}"/>`);
    const m = MODS[icon.mod];
    const fillMod = icon.mod === 'heart' || icon.mod === 'star';
    out.push(fillMod ? `<path d="${m}" fill="${knock}"/>` : `<path d="${m}" fill="none" stroke="${knock}" stroke-width="1.25" stroke-linecap="round" stroke-linejoin="round"/>`);
  }
  return out.join('');
}

function container(kind, color, strokeOnly, sw) {
  const attrs = strokeOnly ? `fill="none" stroke="${color}" stroke-width="${fx(sw * 10) / 10}"` : `fill="${color}"`;
  if (kind === 'circle') return `<circle cx="12" cy="12" r="11.5" ${attrs}/>`;
  if (kind === 'rounded') return `<rect x="0.5" y="0.5" width="23" height="23" rx="6" ${attrs}/>`;
  if (kind === 'squircle') return `<path d="M12 0.5 C21 0.5 23.5 3 23.5 12 C23.5 21 21 23.5 12 23.5 C3 23.5 0.5 21 0.5 12 C0.5 3 3 0.5 12 0.5 Z" ${attrs}/>`;
  return `<path d="M12 0.5 L22 6.25 V17.75 L12 23.5 L2 17.75 V6.25 Z" ${attrs}/>`;
}

// One icon cell (icon + optional container) placed at x,y with size s.
function cell(icon, look, x, y, s, P, defs) {
  let inner;
  const knock = P.bg;
  const contained = ['circle filled', 'circle outline', 'squircle colour'].includes(look);
  if (look === 'circle filled' || look === 'squircle colour') {
    const cfill = look === 'squircle colour' ? P.flat[(P.k++) % P.flat.length] : P.ink;
    const fg = luminance(cfill) > 0.6 ? '#1A1A1A' : '#FFFFFF';
    inner = container(look === 'circle filled' ? P.shape : 'squircle', cfill, false) +
      `<g transform="translate(4.2 4.2) scale(.65)">${renderIcon(icon, 'line', { ...P, ink: fg, accent: fg, knock: cfill, sw: P.sw * 1.15 })}</g>`;
  } else if (look === 'circle outline') {
    inner = container(P.shape, P.ink, true, P.sw * 0.85) + `<g transform="translate(4.2 4.2) scale(.65)">${renderIcon(icon, 'line', { ...P, knock, sw: P.sw * 1.15 })}</g>`;
  } else {
    if (look === 'gradient' && !defs.includes(`id="${P.gid}"`)) defs.push(`<linearGradient id="${P.gid}" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${P.accent}"/><stop offset="1" stop-color="${P.ink}"/></linearGradient>`);
    inner = renderIcon(icon, look, { ...P, knock });
  }
  const k = s / 24;
  return `<g transform="translate(${fx(x)} ${fx(y)}) scale(${fx(k * 1000) / 1000})"${contained ? '' : ''}>${inner}</g>`;
}

// Pick n distinct icons for a theme; tops up with compound (badge) icons.
function pickIcons(rng, theme, n, pool) {
  const base = theme === 'mixed' || theme === 'ai' ? pool : pool.filter((i) => i.theme === theme);
  const src = base.length ? base : pool;
  const plain = rng.shuffle(src);
  const out = [];
  const used = new Set();
  // Roughly a third become compound icons even when the theme has enough.
  for (const ic of plain) {
    if (out.length >= n) break;
    if (rng.chance(0.3)) {
      const mod = rng.pick(MOD_KEYS.filter((m) => !ic.name.includes(m)));
      out.push({ ...ic, mod, name: `${ic.name} ${mod}` });
      used.add(`${ic.name} ${mod}`);
    } else { out.push(ic); used.add(ic.name); }
  }
  let guard = 0;
  while (out.length < n && guard++ < 2000) {
    const ic = rng.pick(src), mod = rng.pick(MOD_KEYS.filter((m) => !ic.name.includes(m))), name = `${ic.name} ${mod}`;
    if (!used.has(name)) { used.add(name); out.push({ ...ic, mod, name }); }
  }
  return out;
}

export function buildIcons({ width: W, height: H, style = 'random', palette = 'random', look = 'random', theme = 'mixed', count = '25', labels = 'on', background = 'palette', aiIcons = null, seed }) {
  const rng = makeRng(seed);
  const pal = resolvePalette(palette, rng);
  const layout = ICON_LAYOUTS.includes(style) ? style : rng.pick(ICON_LAYOUTS);
  const lk = look === 'random' || !ICON_LOOKS.includes(look) ? rng.pick(ICON_LOOKS.slice(1)) : look;
  const pool = aiIcons && aiIcons.length ? aiIcons : ICONS;
  const darkBg = luminance(pal.colors[0]) < 0.35;
  const bg = darkBg ? pal.colors[0] : (rng.chance(0.75) ? '#FFFFFF' : pal.colors[0]);
  const byContrast = pal.colors.slice(1).sort((a, b) => Math.abs(luminance(b) - luminance(bg)) - Math.abs(luminance(a) - luminance(bg)));
  const ink = lk === 'line' || lk === 'solid' ? (darkBg ? '#F5F5F5' : rng.pick(['#111111', '#1F2937', byContrast[0]])) : byContrast[0];
  const accent = byContrast.find((c) => c !== ink) || mix(ink, '#FF6B6B', 0.6);
  const P = {
    ink, accent, bg, knock: bg, light: mix(accent, bg, 0.72),
    sw: rng.pick([1.25, 1.5, 1.75, 2]), cap: rng.chance(0.75) ? 'round' : 'square',
    shape: rng.pick(['circle', 'circle', 'rounded', 'squircle', 'hexagon']),
    flat: pal.colors.slice(1).filter((c) => Math.abs(luminance(c) - luminance(bg)) > 0.12).concat(accent), k: 0, gid: 'icg',
  };
  const defs = [];
  const out = [];
  const names = [];
  const M = Math.min(W, H);
  const labelOn = labels === 'on';
  const labelCol = darkBg ? '#E5E7EB' : '#374151';
  const font = 'Arial, Helvetica, sans-serif';

  if (layout === 'single') {
    const icon = pickIcons(rng, theme, 1, pool)[0];
    names.push(icon.name);
    const s = M * 0.62;
    out.push(cell(icon, lk, W / 2 - s / 2, H / 2 - s / 2 - (labelOn ? M * 0.04 : 0), s, P, defs));
    if (labelOn) out.push(`<text x="${fx(W / 2)}" y="${fx(H / 2 + s / 2 + M * 0.06)}" font-family="${font}" font-weight="700" font-size="${fx(M * 0.045)}" fill="${labelCol}" text-anchor="middle" letter-spacing="${fx(M * 0.004)}">${icon.name.toUpperCase()}</text>`);
  } else if (layout === 'style variants') {
    // Same icons across four looks, one row each (classic stock sheet).
    const n = Math.max(5, Math.min(10, Math.round(parseInt(count, 10) / 3) || 8));
    const icons = pickIcons(rng, theme, n, pool);
    names.push(...icons.map((i) => i.name));
    const looks = ['line', 'solid', 'circle filled', 'circle outline'];
    const cw = W / (n + 1), ch = H / (looks.length + 0.8);
    const s = Math.min(cw, ch) * 0.62;
    looks.forEach((l, r) => icons.forEach((ic, i) => out.push(cell(ic, l, cw * (i + 1) - s / 2, ch * (r + 0.9) - s / 2, s, { ...P, ink: l === 'line' || l === 'solid' ? ink : P.ink }, defs))));
  } else {
    const n = Math.max(4, parseInt(count, 10) || 25);
    const icons = pickIcons(rng, theme, n, pool);
    names.push(...icons.map((i) => i.name));
    const titled = layout === 'titled set';
    const top = titled ? H * 0.2 : H * 0.06;
    const areaH = H - top - H * 0.05;
    // Pick the column count that leaves the fewest empty cells while
    // keeping cells close to square for this canvas.
    const ideal = Math.sqrt(n * ((W * 0.92) / areaH));
    let cols = Math.max(1, Math.round(ideal));
    let best = Infinity;
    for (let c = Math.max(1, Math.floor(ideal) - 2); c <= Math.ceil(ideal) + 2; c++) {
      const r = Math.ceil(n / c);
      const score = (c * r - n) * 2 + Math.abs(((W * 0.92) / c) / (areaH / r) - 1) * 3;
      if (score < best) { best = score; cols = c; }
    }
    const rows = Math.ceil(n / cols);
    const cw = W * 0.92 / cols, ch = areaH / rows;
    const s = Math.min(cw * 0.58, ch * (labelOn ? 0.5 : 0.62));
    const x0 = W * 0.04;
    if (titled) {
      const t = SET_TITLES[theme] || SET_TITLES.mixed;
      const band = pal.colors[1];
      const bt = luminance(band) > 0.6 ? '#111111' : '#FFFFFF';
      out.push(`<g id="Title"><rect x="${fx(W * 0.04)}" y="${fx(H * 0.045)}" width="${fx(W * 0.92)}" height="${fx(H * 0.11)}" rx="${fx(M * 0.015)}" fill="${band}"/>` +
        `<text x="${fx(W * 0.07)}" y="${fx(H * 0.115)}" font-family="${font}" font-weight="900" font-size="${fx(H * 0.05)}" fill="${bt}">${t.toUpperCase()} ICONS</text>` +
        `<text x="${fx(W * 0.93)}" y="${fx(H * 0.1)}" font-family="${font}" font-weight="900" font-size="${fx(H * 0.045)}" fill="${bt}" text-anchor="end">${n}</text>` +
        `<text x="${fx(W * 0.93)}" y="${fx(H * 0.135)}" font-family="${font}" font-weight="700" font-size="${fx(H * 0.018)}" fill="${bt}" text-anchor="end" letter-spacing="${fx(H * 0.002)}">${lk === 'line' || lk === 'line accent' ? 'EDITABLE STROKE' : 'VECTOR ICON SET'}</text></g>`);
    }
    icons.forEach((ic, i) => {
      const cx = x0 + (i % cols + 0.5) * cw, cy = top + (Math.floor(i / cols) + 0.5) * ch - (labelOn ? ch * 0.08 : 0);
      out.push(cell(ic, lk, cx - s / 2, cy - s / 2, s, P, defs));
      if (labelOn) {
        const fs = Math.min(ch * 0.09, cw * 0.09, (cw * 0.9) / (ic.name.length * 0.66));
        out.push(`<text x="${fx(cx)}" y="${fx(cy + s / 2 + fs * 1.6)}" font-family="${font}" font-weight="700" font-size="${fx(fs)}" fill="${labelCol}" text-anchor="middle">${ic.name.toUpperCase()}</text>`);
      }
    });
  }
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}"><defs>${defs.join('')}</defs>` +
    (background === 'transparent' ? '' : `<g id="Background"><rect width="${W}" height="${H}" fill="${bg}"/></g>`) +
    `<g id="Icons">${out.join('')}</g></svg>`;
  const themeLabel = theme === 'ai' ? 'AI icons' : (ICON_THEMES[theme] || 'Mixed');
  return { svg, style: layout, palette: pal, info: `${layout} · ${lk} · ${themeLabel} · ${names.length} icons · stroke ${P.sw}`, look: lk, theme: themeLabel, names };
}

// Validate AI output: [{ name, els: [codes...] }] in the 24-grid format.
export function sanitizeAiIcons(list) {
  const okCode = /^[SDLCcRrP]\s/;
  const okPath = /^[MmLlHhVvCcSsQqTtAaZz0-9.,\s-]+$/;
  return (Array.isArray(list) ? list : []).map((ic) => {
    const name = String((ic && ic.name) || '').toLowerCase().replace(/[^a-z0-9 -]/g, '').slice(0, 28).trim();
    const els = (Array.isArray(ic && ic.els) ? ic.els : []).map(String).filter((e) => okCode.test(e) && ('SDL'.includes(e[0]) ? okPath.test(e.slice(1)) : /^[\d.\s-]+$/.test(e.slice(1)))).slice(0, 14);
    return name && els.length ? { name, theme: 'ai', els } : null;
  }).filter(Boolean);
}

export const AI_ICON_PROMPT = (topic, n) => `You are an expert icon designer. Design ${n} ORIGINAL, distinct line icons for the theme: "${topic}".
Draw each icon on a 24x24 grid, 2px padding, consistent visual weight, simple and instantly readable at small sizes, in the style of premium stock icon sets. Do not copy any existing icon set.
Return ONLY JSON: {"icons":[{"name":"short name","els":["S M3 11 L12 4 L20 11 V20 H3 Z","D M9 20 V14 H15 V20"]}]}
Element codes (each string = code letter, a space, then data):
- "S <svg path>" closed main shape (will be filled in solid styles)
- "D <svg path>" inner detail line drawn on top of a shape
- "L <svg path>" open stroke line
- "C cx cy r" circle shape, "c cx cy r" circle detail
- "R x y w h rx" rect shape, "r x y w h rx" rect detail
- "P cx cy r" small solid dot (r 0.8-1.6)
Use absolute path commands only (M L H V C Q A Z), coordinates 1.5-22.5, at most 10 elements per icon. Names: 1-3 lowercase words.`;
