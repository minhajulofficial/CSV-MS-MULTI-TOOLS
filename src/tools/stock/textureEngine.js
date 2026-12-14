// Texture Studio (Stock Builder Phase 3): the background / texture types
// that sell steadily on microstock. Vector shapes where possible; organic
// surfaces (marble veins, watercolor bleed, paper, concrete, grunge) use
// SVG turbulence filters scaled to the artboard so they look the same at
// any export size.

import { makeRng, resolvePalette, mix, luminance, fx, smoothPath } from './stockPalettes.js';

export const TEXTURE_STYLES = ['bokeh', 'marble', 'watercolor', 'terrazzo', 'liquid', 'glitter', 'grunge', 'paper', 'concrete', 'memphis', 'gradient', 'geometric'];

const TINTS = {
  marble: ['#F7F5F2', '#2B2B2B', '#B08D57'], concrete: ['#B9B9B5', '#6E6E6A', '#DADAD5'], paper: ['#F4EFE6', '#D9CFBE', '#FFFFFF'],
};

export function buildTexture({ width: W, height: H, style = 'random', palette = 'random', intensity = 'medium', seed }) {
  const rng = makeRng(seed);
  const pal = resolvePalette(palette, rng);
  const st = TEXTURE_STYLES.includes(style) ? style : rng.pick(TEXTURE_STYLES);
  const M = Math.max(W, H);
  const k = intensity === 'low' ? 0.65 : intensity === 'high' ? 1.45 : 1;
  const base = pal.colors[0];
  const cols = pal.colors.slice(1);
  const defs = [];
  const body = [];
  let n = 0;
  const id = (p = 't') => `${p}${n++}`;
  const freq = (f) => ((f * 1000) / M / 100).toFixed(5); // per-px frequency
  const rect = (fill, extra = '') => `<rect width="${W}" height="${H}" fill="${fill}"${extra}/>`;
  const lin = (a, b, ang = rng.range(0, 360)) => {
    const g = id('g');
    defs.push(`<linearGradient id="${g}" gradientTransform="rotate(${fx(ang)} .5 .5)"><stop offset="0" stop-color="${a}"/><stop offset="1" stop-color="${b}"/></linearGradient>`);
    return `url(#${g})`;
  };
  // Noise overlay: turbulence → alpha, tinted.
  const noise = (f, oct, color, op, type = 'fractalNoise', contrast = 1.6) => {
    const fi = id('n');
    defs.push(`<filter id="${fi}" x="0" y="0" width="100%" height="100%" filterUnits="userSpaceOnUse" color-interpolation-filters="sRGB"><feTurbulence type="${type}" baseFrequency="${freq(f)}" numOctaves="${oct}" seed="${rng.int(1, 999)}" result="t"/><feColorMatrix in="t" type="matrix" values="0 0 0 0 ${hexC(color, 0).toFixed(3)} 0 0 0 0 ${hexC(color, 1).toFixed(3)} 0 0 0 0 ${hexC(color, 2).toFixed(3)} ${contrast.toFixed(2)} 0 0 0 ${(-(contrast - 1) * 0.6).toFixed(2)}"/></filter>`);
    body.push(`<rect width="${W}" height="${H}" filter="url(#${fi})" opacity="${fx(op)}"/>`);
  };
  let label = st;

  if (st === 'bokeh') {
    const dark = pal.dark ? base : mix(cols[0], '#000000', 0.75);
    body.push(rect(lin(dark, mix(dark, cols[1], 0.35))));
    const bl = id('b'); defs.push(`<filter id="${bl}" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="${fx(M * 0.012)}"/></filter>`);
    const sh = id('b'); defs.push(`<filter id="${sh}" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="${fx(M * 0.0015)}"/></filter>`);
    const layers = [[30 * k, 0.05, 0.11, bl, 0.35], [55 * k, 0.015, 0.045, sh, 0.55], [90 * k, 0.004, 0.012, sh, 0.8]];
    const cy = rng.range(0.3, 0.7);
    layers.forEach(([cnt, r0, r1, f, op]) => {
      const g = [];
      for (let i = 0; i < cnt; i++) {
        const x = rng.range(-0.05, 1.05) * W;
        const y = (cy + rng.range(-0.45, 0.45) * rng.range(0.4, 1)) * H;
        const c = rng.pick(cols);
        const r = M * rng.range(r0, r1);
        g.push(`<circle cx="${fx(x)}" cy="${fx(y)}" r="${fx(r)}" fill="${c}" fill-opacity="${fx(op * rng.range(0.4, 1))}" stroke="${mix(c, '#FFFFFF', 0.5)}" stroke-opacity="${fx(op * 0.6)}" stroke-width="${fx(r * 0.06)}"/>`);
      }
      body.push(`<g filter="url(#${f})" style="mix-blend-mode:screen">${g.join('')}</g>`);
    });
  } else if (st === 'marble') {
    const useTint = rng.chance(0.45);
    const [bg, vein, gold] = useTint ? TINTS.marble : pal.dark ? [base, mix(cols[3] || cols[0], '#FFFFFF', 0.4), cols[2]] : [mix(base, '#FFFFFF', 0.3), mix(cols[3] || cols[0], '#000000', 0.35), cols[2]];
    body.push(rect(lin(bg, mix(bg, vein, 0.08))));
    noise(1.2, 4, vein, 0.18);
    const disp = id('d');
    defs.push(`<filter id="${disp}" x="-10%" y="-10%" width="120%" height="120%" filterUnits="userSpaceOnUse"><feTurbulence type="fractalNoise" baseFrequency="${freq(0.7)}" numOctaves="3" seed="${rng.int(1, 999)}"/><feDisplacementMap in="SourceGraphic" scale="${fx(M * 0.035)}" xChannelSelector="R" yChannelSelector="G"/></filter>`);
    const soft = id('s'); defs.push(`<filter id="${soft}"><feGaussianBlur stdDeviation="${fx(M * 0.0012)}"/></filter>`);
    const veins = [];
    const ang = rng.range(-0.6, 0.6);
    const count = Math.round(14 * k);
    for (let i = 0; i < count; i++) {
      const p = [];
      let x = -0.1 * W, y = rng.range(-0.2, 1.2) * H;
      while (x < W * 1.1) { p.push([x, y]); x += M * rng.range(0.04, 0.1); y += Math.tan(ang) * M * 0.07 + rng.range(-1, 1) * M * 0.04; }
      const main = i < 3;
      const col = main && gold && rng.chance(0.5) ? gold : vein;
      veins.push(`<path d="${smoothPath(p)}" fill="none" stroke="${col}" stroke-opacity="${fx(main ? 0.75 : 0.35)}" stroke-width="${fx(M * (main ? rng.range(0.003, 0.007) : rng.range(0.0008, 0.0022)))}" stroke-linecap="round"/>`);
    }
    body.push(`<g filter="url(#${disp})"><g filter="url(#${soft})">${veins.join('')}</g></g>`);
    label = useTint ? 'white marble' : 'marble';
  } else if (st === 'watercolor') {
    const paper = pal.dark ? '#FBF8F3' : mix(base, '#FFFFFF', 0.6);
    body.push(rect(paper));
    const wf = id('w');
    defs.push(`<filter id="${wf}" x="-30%" y="-30%" width="160%" height="160%"><feTurbulence type="fractalNoise" baseFrequency="${freq(1.6)}" numOctaves="4" seed="${rng.int(1, 999)}" result="n"/><feDisplacementMap in="SourceGraphic" in2="n" scale="${fx(M * 0.06)}" xChannelSelector="R" yChannelSelector="G" result="d"/><feGaussianBlur in="d" stdDeviation="${fx(M * 0.006)}"/></filter>`);
    const count = Math.round(7 * k);
    for (let i = 0; i < count; i++) {
      const cx = rng.range(-0.1, 1.1) * W, cy = rng.range(-0.1, 1.1) * H, r = M * rng.range(0.12, 0.3);
      const p = [];
      for (let j = 0; j < 10; j++) { const a = (j / 10) * Math.PI * 2; const rr = r * rng.range(0.7, 1.2); p.push([cx + rr * Math.cos(a), cy + rr * Math.sin(a)]); }
      const c = rng.pick(cols);
      body.push(`<g filter="url(#${wf})" style="mix-blend-mode:multiply"><path d="${smoothPath(p, true)}" fill="${c}" fill-opacity="${fx(rng.range(0.35, 0.6))}"/><path d="${smoothPath(p, true)}" fill="none" stroke="${mix(c, '#000000', 0.15)}" stroke-opacity=".35" stroke-width="${fx(M * 0.004)}"/></g>`);
    }
    noise(2.2, 3, '#8A7F70', 0.12);
  } else if (st === 'terrazzo') {
    const bg = pal.dark ? mix(base, '#FFFFFF', 0.05) : mix(base, '#FFFFFF', 0.5);
    body.push(rect(bg));
    noise(3, 2, mix(bg, '#000000', 0.3), 0.12);
    const count = Math.round(260 * k * (W * H) / (M * M * 0.667));
    for (let i = 0; i < count; i++) {
      const x = rng.range(0, W), y = rng.range(0, H);
      const r = M * (rng.chance(0.15) ? rng.range(0.012, 0.022) : rng.range(0.003, 0.009));
      const p = [];
      const sides = rng.int(4, 7);
      for (let j = 0; j < sides; j++) { const a = (j / sides) * Math.PI * 2 + rng.range(-0.3, 0.3); const rr = r * rng.range(0.55, 1.1); p.push(`${fx(x + rr * Math.cos(a))},${fx(y + rr * Math.sin(a))}`); }
      body.push(`<polygon points="${p.join(' ')}" fill="${rng.pick(cols)}" stroke-linejoin="round"/>`);
    }
  } else if (st === 'liquid') {
    // Marbled fluid bands (suminagashi / acrylic pour look), pure vector.
    body.push(rect(base));
    const bands = Math.round(26 * k);
    const amp = M * rng.range(0.06, 0.12);
    const wl = M * rng.range(0.35, 0.6);
    const ph2 = rng.range(0, 6);
    for (let i = 0; i <= bands; i++) {
      const off = (i / bands) * (H + amp * 4) - amp * 2;
      const p = [];
      for (let x = -0.1 * W; x <= W * 1.1; x += M * 0.02) {
        const y = off + amp * Math.sin((x / wl) * Math.PI * 2 + i * 0.25) + amp * 0.45 * Math.sin((x / wl) * 5.1 + ph2 + i * 0.6);
        p.push([x, y]);
      }
      const d = `${smoothPath(p)} L${fx(W * 1.1)} ${fx(H * 1.2)} L${fx(-0.1 * W)} ${fx(H * 1.2)} Z`;
      const c = i % 2 && rng.chance(0.3) ? mix(base, '#FFFFFF', pal.dark ? 0.1 : 0.4) : cols[i % cols.length];
      body.push(`<path d="${d}" fill="${c}"/>`);
      if (rng.chance(0.35)) body.push(`<path d="${smoothPath(p)}" fill="none" stroke="#FFFFFF" stroke-opacity=".7" stroke-width="${fx(M * 0.0015)}"/>`);
    }
    const sw = id('s');
    defs.push(`<filter id="${sw}" filterUnits="userSpaceOnUse" x="0" y="0" width="${W}" height="${H}"><feTurbulence type="fractalNoise" baseFrequency="${freq(0.5)}" numOctaves="1" seed="${rng.int(1, 999)}"/><feDisplacementMap in="SourceGraphic" scale="${fx(M * 0.08)}" xChannelSelector="R" yChannelSelector="B"/></filter>`);
    const all = body.splice(0);
    body.push(`<g filter="url(#${sw})">${all.join('')}</g>`);
  } else if (st === 'glitter') {
    const dark = pal.dark ? base : mix(cols[0], '#000000', 0.6);
    body.push(rect(lin(dark, mix(dark, cols[1], 0.4))));
    const count = Math.round(2600 * k * (W * H) / (M * M * 0.667));
    const dots = [];
    for (let i = 0; i < count; i++) {
      const x = rng.range(0, W), y = rng.range(0, H), r = M * rng.range(0.0006, 0.0028);
      const c = rng.chance(0.2) ? '#FFFFFF' : rng.pick(cols);
      dots.push(rng.chance(0.5) ? `<circle cx="${fx(x)}" cy="${fx(y)}" r="${fx(r)}" fill="${c}" fill-opacity="${fx(rng.range(0.4, 1))}"/>` : `<rect x="${fx(x)}" y="${fx(y)}" width="${fx(r * 2)}" height="${fx(r * 2)}" fill="${c}" fill-opacity="${fx(rng.range(0.4, 1))}" transform="rotate(${fx(rng.range(0, 90))} ${fx(x)} ${fx(y)})"/>`);
    }
    body.push(dots.join(''));
    const stars = [];
    for (let i = 0; i < 40 * k; i++) {
      const x = rng.range(0, W), y = rng.range(0, H), s = M * rng.range(0.004, 0.014);
      stars.push(`<path d="M${fx(x)} ${fx(y - s)} Q${fx(x)} ${fx(y)} ${fx(x + s)} ${fx(y)} Q${fx(x)} ${fx(y)} ${fx(x)} ${fx(y + s)} Q${fx(x)} ${fx(y)} ${fx(x - s)} ${fx(y)} Q${fx(x)} ${fx(y)} ${fx(x)} ${fx(y - s)} Z" fill="#FFFFFF"/>`);
    }
    body.push(stars.join(''));
  } else if (st === 'grunge') {
    const ink = pal.dark ? mix(cols[3] || cols[0], '#FFFFFF', 0.4) : mix(cols[3] || cols[0], '#000000', 0.55);
    const bg = pal.dark ? base : mix(base, '#FFFFFF', 0.3);
    body.push(rect(lin(bg, mix(bg, ink, 0.12))));
    noise(0.8, 5, ink, 0.4 * k, 'fractalNoise', 2.6);
    noise(5, 2, ink, 0.25, 'turbulence', 2.4);
    for (let i = 0; i < 18 * k; i++) {
      const x = rng.range(0, W), y = rng.range(0, H), r = M * rng.range(0.001, 0.006);
      body.push(`<circle cx="${fx(x)}" cy="${fx(y)}" r="${fx(r)}" fill="${ink}" fill-opacity=".6"/>`);
    }
  } else if (st === 'paper') {
    const tint = rng.chance(0.5) ? TINTS.paper[0] : mix(base, '#FFFFFF', pal.dark ? 0.85 : 0.35);
    body.push(rect(tint));
    const pf = id('p');
    defs.push(`<filter id="${pf}" x="0" y="0" width="100%" height="100%" filterUnits="userSpaceOnUse"><feTurbulence type="fractalNoise" baseFrequency="${freq(6)}" numOctaves="3" seed="${rng.int(1, 999)}" result="n"/><feDiffuseLighting in="n" lighting-color="#FFFFFF" surfaceScale="${fx(1.6 * k)}" result="l"><feDistantLight azimuth="45" elevation="55"/></feDiffuseLighting><feComposite in="l" in2="SourceGraphic" operator="arithmetic" k1="1" k2="0" k3="0" k4="0"/></filter>`);
    body.push(`<rect width="${W}" height="${H}" fill="${tint}" filter="url(#${pf})"/>`);
    noise(0.6, 3, mix(tint, '#000000', 0.4), 0.12);
    label = 'paper texture';
  } else if (st === 'concrete') {
    const tone = rng.chance(0.5) ? TINTS.concrete : [mix(base, '#888888', 0.5), mix(base, '#000000', 0.5), mix(base, '#FFFFFF', 0.4)];
    body.push(rect(lin(tone[0], tone[2])));
    noise(0.7, 5, tone[1], 0.45 * k, 'fractalNoise', 2);
    noise(4, 3, tone[2], 0.35, 'fractalNoise', 2.2);
    for (let i = 0; i < 300 * k; i++) {
      const x = rng.range(0, W), y = rng.range(0, H);
      body.push(`<circle cx="${fx(x)}" cy="${fx(y)}" r="${fx(M * rng.range(0.0005, 0.002))}" fill="${tone[1]}" fill-opacity=".55"/>`);
    }
  } else if (st === 'memphis') {
    const bg = pal.dark ? base : mix(base, '#FFFFFF', 0.4);
    body.push(rect(bg));
    const cell = M / (10 * Math.sqrt(k));
    for (let y = cell / 2; y < H + cell; y += cell) {
      for (let x = cell / 2; x < W + cell; x += cell) {
        if (rng.chance(0.35)) continue;
        const cx = x + rng.range(-0.3, 0.3) * cell, cy = y + rng.range(-0.3, 0.3) * cell, s = cell * rng.range(0.15, 0.32);
        const c = rng.pick(cols), rot = rng.range(0, 180), sw = cell * 0.045;
        const kind = rng.int(0, 6);
        const g = (inner) => `<g transform="rotate(${fx(rot)} ${fx(cx)} ${fx(cy)})">${inner}</g>`;
        if (kind === 0) body.push(g(`<path d="M${fx(cx - s)} ${fx(cy)} q${fx(s / 2)} ${fx(-s / 2)} ${fx(s)} 0 t${fx(s)} 0" fill="none" stroke="${c}" stroke-width="${fx(sw)}" stroke-linecap="round"/>`));
        else if (kind === 1) body.push(`<circle cx="${fx(cx)}" cy="${fx(cy)}" r="${fx(s * 0.6)}" fill="${c}"/>`);
        else if (kind === 2) body.push(g(`<polygon points="${fx(cx)},${fx(cy - s)} ${fx(cx + s)},${fx(cy + s * 0.7)} ${fx(cx - s)},${fx(cy + s * 0.7)}" fill="none" stroke="${c}" stroke-width="${fx(sw)}" stroke-linejoin="round"/>`));
        else if (kind === 3) body.push(g(`<path d="M${fx(cx - s)} ${fx(cy)} H${fx(cx + s)} M${fx(cx)} ${fx(cy - s)} V${fx(cy + s)}" stroke="${c}" stroke-width="${fx(sw)}" stroke-linecap="round"/>`));
        else if (kind === 4) body.push(g(`<rect x="${fx(cx - s * 0.6)}" y="${fx(cy - s * 0.6)}" width="${fx(s * 1.2)}" height="${fx(s * 1.2)}" fill="${c}"/>`));
        else if (kind === 5) body.push(`<circle cx="${fx(cx)}" cy="${fx(cy)}" r="${fx(s * 0.7)}" fill="none" stroke="${c}" stroke-width="${fx(sw)}"/>`);
        else { for (let d = 0; d < 3; d++) for (let e = 0; e < 3; e++) body.push(`<circle cx="${fx(cx + (d - 1) * s * 0.55)}" cy="${fx(cy + (e - 1) * s * 0.55)}" r="${fx(s * 0.1)}" fill="${c}"/>`); }
      }
    }
  } else if (st === 'gradient') {
    const a = rng.pick(cols); let b = rng.pick(cols); if (b === a) b = base;
    const radial = rng.chance(0.4);
    if (radial) {
      const g = id('r');
      defs.push(`<radialGradient id="${g}" cx="${fx(rng.range(0.2, 0.8))}" cy="${fx(rng.range(0.2, 0.8))}" r="0.9"><stop offset="0" stop-color="${a}"/><stop offset=".55" stop-color="${mix(a, b, 0.5)}"/><stop offset="1" stop-color="${b}"/></radialGradient>`);
      body.push(rect(`url(#${g})`));
    } else body.push(rect(lin(a, b)));
    noise(4, 2, luminance(a) > 0.5 ? '#000000' : '#FFFFFF', 0.12 * k);
    label = radial ? 'radial gradient' : 'linear gradient';
  } else {
    // geometric: seed picks the tiling (triangles / squares split on a
    // diagonal / rhombus / hexagon), cell size, gradient direction and
    // how strong the tonal jitter is.
    const kind = rng.int(0, 3);
    const t = (M / (14 * Math.sqrt(k))) * rng.range(0.6, 1.5);
    const h = t * 0.866;
    const a = cols[0], b = cols[2] || cols[1];
    const ga = rng.range(0, Math.PI * 2);
    const jitter = rng.range(0.05, 0.2);
    const tone = rng.range(0.1, 0.35);
    const shade = (x, y) => {
      const u = Math.min(1, Math.max(0, 0.5 + (((x - W / 2) * Math.cos(ga) + (y - H / 2) * Math.sin(ga)) / M) + rng.range(-jitter, jitter)));
      return mix(mix(a, b, u), pal.dark ? '#000000' : '#FFFFFF', rng.range(0, tone));
    };
    const poly = (p, col) => body.push(`<polygon points="${p.map(([px, py]) => `${fx(px)},${fx(py)}`).join(' ')}" fill="${col}" stroke="${col}" stroke-width="1"/>`);
    if (kind === 0) {
      for (let r = -1; r * h < H + h; r++) {
        for (let c = -1; c * t / 2 < W + t; c++) {
          const x = (c * t) / 2, y = r * h, up = (r + c) % 2 === 0;
          poly(up ? [[x, y + h], [x + t / 2, y], [x + t, y + h]] : [[x, y], [x + t, y], [x + t / 2, y + h]], shade(x, y));
        }
      }
    } else if (kind === 1) {
      for (let y = 0; y < H + t; y += t) for (let x = 0; x < W + t; x += t) {
        const flip = rng.chance(0.5);
        poly(flip ? [[x, y], [x + t, y], [x, y + t]] : [[x, y], [x + t, y], [x + t, y + t]], shade(x, y));
        poly(flip ? [[x + t, y], [x + t, y + t], [x, y + t]] : [[x, y], [x + t, y + t], [x, y + t]], shade(x + t, y + t));
      }
    } else if (kind === 2) {
      const sy = t * rng.range(0.5, 0.9);
      for (let r = -1; r * sy < H + sy; r++) for (let c = -1; c * t < W + t; c++) {
        const x = c * t + (r % 2 ? t / 2 : 0), y = r * sy;
        poly([[x, y - sy], [x + t / 2, y], [x, y + sy], [x - t / 2, y]], shade(x, y));
      }
    } else {
      const r0 = t * 0.6, hw = Math.sqrt(3) * r0;
      for (let j = -1; j * r0 * 1.5 < H + r0; j++) for (let i = -1; i * hw < W + hw; i++) {
        const x = i * hw + (j % 2 ? hw / 2 : 0), y = j * r0 * 1.5;
        const p = [];
        for (let q = 0; q < 6; q++) { const an = Math.PI / 6 + (q * Math.PI) / 3; p.push([x + r0 * Math.cos(an), y + r0 * Math.sin(an)]); }
        poly(p, shade(x, y));
      }
    }
    label = `geometric ${['triangles', 'split squares', 'rhombus', 'hexagons'][kind]}`;
  }

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}"><defs>${defs.join('')}</defs><g id="Background">${body.join('')}</g></svg>`;
  return { svg, style: st, palette: pal, info: `${label} · ${pal.label}`, textureLabel: label };
}

function hexC(hex, i) {
  const h = hex.replace('#', '');
  return parseInt(h.slice(i * 2, i * 2 + 2), 16) / 255;
}
