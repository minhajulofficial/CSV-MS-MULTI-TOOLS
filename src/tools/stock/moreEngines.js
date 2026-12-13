// Stock Builder v3 engines: Low-poly, Line Art, Paper Cut, Sunburst,
// Abstract Shapes set. All vector, named layer groups.

import { makeRng, resolvePalette, mix, luminance, fx, smoothPath } from './stockPalettes.js';

const svgWrap = (W, H, defs, bg, body, transparent) =>
  `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}"><defs>${defs}</defs>` +
  (transparent ? '' : `<g id="Background"><rect width="${W}" height="${H}" fill="${bg}"/></g>`) + body + '</svg>';

// ------------------------------------------------------------ low-poly
export const LOWPOLY_STYLES = ['triangles', 'hexagons', 'diamonds', 'isometric cubes'];

export function buildLowPoly({ width: W, height: H, style = 'random', palette = 'random', scale = 'medium', seed }) {
  const rng = makeRng(seed);
  const pal = resolvePalette(palette, rng);
  const st = LOWPOLY_STYLES.includes(style) ? style : rng.pick(LOWPOLY_STYLES);
  const cols = pal.colors;
  const M = Math.max(W, H);
  // Seed varies the cell size, grid offset and how colour is laid out
  // (diagonal ramp, radial glow from a random point, or two hot spots).
  const cell = (M / (scale === 'large' ? 10 : scale === 'small' ? 32 : 18)) * rng.range(0.75, 1.35);
  const ox = rng.range(0, cell), oy = rng.range(0, cell);
  const ang = rng.range(0, Math.PI);
  const rampMode = rng.int(0, 2);
  const hot = [[rng.range(0, W), rng.range(0, H)], [rng.range(0, W), rng.range(0, H)]];
  const ramp = (x, y) => {
    let raw;
    if (rampMode === 1) raw = Math.hypot(x - hot[0][0], y - hot[0][1]) / (M * 0.9);
    else if (rampMode === 2) { const d0 = Math.hypot(x - hot[0][0], y - hot[0][1]); const d1 = Math.hypot(x - hot[1][0], y - hot[1][1]); raw = d0 / (d0 + d1 + 1e-6); }
    else raw = ((x - W / 2) * Math.cos(ang) + (y - H / 2) * Math.sin(ang)) / M + 0.5;
    const t = Math.max(0, Math.min(0.999, raw));
    const k = t * (cols.length - 1);
    const i = Math.floor(k);
    return mix(cols[i], cols[i + 1], k - i);
  };
  const shade = (c) => mix(c, rng.chance(0.5) ? '#FFFFFF' : '#000000', rng.range(0, 0.12));
  const out = [];
  if (st === 'triangles') {
    const cx = Math.ceil(W / cell) + 2, cy = Math.ceil(H / cell) + 2;
    const P = [];
    for (let j = 0; j < cy; j++) { P.push([]); for (let i = 0; i < cx; i++) P[j].push([(i - 0.5) * cell + rng.range(-0.35, 0.35) * cell, (j - 0.5) * cell + rng.range(-0.35, 0.35) * cell]); }
    const tri = (a, b, c) => {
      const mx = (a[0] + b[0] + c[0]) / 3, my = (a[1] + b[1] + c[1]) / 3;
      out.push(`<polygon points="${[a, b, c].map((p) => `${fx(p[0])},${fx(p[1])}`).join(' ')}" fill="${shade(ramp(mx, my))}" stroke="${shade(ramp(mx, my))}" stroke-width="1"/>`);
    };
    for (let j = 0; j < cy - 1; j++) for (let i = 0; i < cx - 1; i++) {
      const a = P[j][i], b = P[j][i + 1], c = P[j + 1][i], d = P[j + 1][i + 1];
      if ((i + j) % 2) { tri(a, b, d); tri(a, d, c); } else { tri(a, b, c); tri(b, d, c); }
    }
  } else if (st === 'hexagons') {
    // Seed varies: gap between cells, flat-top vs pointy-top, empty
    // cells, outlined cells and size pulsing.
    const r = cell * 0.6, hw = Math.sqrt(3) * r;
    const inset = rng.range(0.8, 1);
    const flat = rng.chance(0.5);
    const holes = rng.chance(0.5) ? rng.range(0.03, 0.15) : 0;
    const outlines = rng.chance(0.3) ? rng.range(0.1, 0.35) : 0;
    const pulse = rng.chance(0.35);
    for (let j = -1; j * r * 1.5 < H + r * 2; j++) for (let i = -1; i * hw < W + hw * 2; i++) {
      const x = i * hw + (j % 2 ? hw / 2 : 0) - ox, y = j * r * 1.5 - oy;
      if (holes && rng.chance(holes)) continue;
      const rr = r * inset * (pulse ? 0.55 + (0.45 * Math.abs(Math.sin((x + y) / (cell * 3)))) : 1);
      const pts = [];
      for (let k = 0; k < 6; k++) { const a = (flat ? 0 : Math.PI / 6) + (k * Math.PI) / 3; pts.push(`${fx(x + rr * Math.cos(a))},${fx(y + rr * Math.sin(a))}`); }
      const c = shade(ramp(x, y));
      if (outlines && rng.chance(outlines)) out.push(`<polygon points="${pts.join(' ')}" fill="none" stroke="${c}" stroke-width="${fx(r * 0.08)}"/>`);
      else out.push(`<polygon points="${pts.join(' ')}" fill="${c}" stroke="${mix(c, '#000000', 0.15)}" stroke-width="${fx(r * 0.04)}"/>`);
    }
  } else if (st === 'diamonds') {
    // Seed varies: diamond proportions, which facet is shaded (light
    // direction), 2- or 4-facet gems and per-cell gaps.
    const s = cell * 0.7;
    const sy = s * rng.range(0.6, 1.4);
    const facets = rng.chance(0.5) ? 4 : 2;
    const lightSide = rng.int(0, 3);
    const gap = rng.range(0.86, 1);
    for (let j = -1; j * sy < H + sy * 2; j++) for (let i = -1; i * s * 2 < W + s * 4; i++) {
      const x = i * s * 2 + (j % 2 ? s : 0) - ox, y = j * sy - oy;
      const c = ramp(x, y);
      const a = s * gap, b = sy * gap;
      const N = [x, y - b], E = [x + a, y], S = [x, y + b], Wp = [x - a, y], C = [x, y];
      const P = (q) => q.map((p) => `${fx(p[0])},${fx(p[1])}`).join(' ');
      out.push(`<polygon points="${P([N, E, S, Wp])}" fill="${mix(c, '#FFFFFF', 0.1)}"/>`);
      const tris = [[N, E, C], [E, S, C], [S, Wp, C], [Wp, N, C]];
      if (facets === 2) out.push(`<polygon points="${P([Wp, E, lightSide % 2 ? N : S])}" fill="${mix(c, '#000000', 0.12)}"/>`);
      else tris.forEach((t, k) => out.push(`<polygon points="${P(t)}" fill="${mix(c, k === lightSide ? '#FFFFFF' : '#000000', k === lightSide ? 0.18 : 0.06 * ((k + 4 - lightSide) % 4))}"/>`));
    }
  } else {
    // Seed varies: light from the left or right, missing cubes (holes in
    // the stack) and per-cube colour jumps.
    const s = cell * 0.55, hw = Math.sqrt(3) * s;
    const fromLeft = rng.chance(0.5);
    const holes = rng.chance(0.5) ? rng.range(0.04, 0.18) : 0;
    const jump = rng.chance(0.4) ? rng.range(0.1, 0.3) : 0;
    for (let j = -1; j * s * 1.5 < H + s * 3; j++) for (let i = -1; i * hw < W + hw * 2; i++) {
      const x = i * hw + (j % 2 ? hw / 2 : 0) - ox, y = j * s * 1.5 - oy;
      if (holes && rng.chance(holes)) continue;
      let c = ramp(x, y);
      if (jump && rng.chance(jump)) c = rng.pick(cols.slice(1));
      const top = `${fx(x)},${fx(y - s)} ${fx(x + hw / 2)},${fx(y - s / 2)} ${fx(x)},${fx(y)} ${fx(x - hw / 2)},${fx(y - s / 2)}`;
      const left = `${fx(x - hw / 2)},${fx(y - s / 2)} ${fx(x)},${fx(y)} ${fx(x)},${fx(y + s)} ${fx(x - hw / 2)},${fx(y + s / 2)}`;
      const right = `${fx(x + hw / 2)},${fx(y - s / 2)} ${fx(x)},${fx(y)} ${fx(x)},${fx(y + s)} ${fx(x + hw / 2)},${fx(y + s / 2)}`;
      const lc = fromLeft ? mix(c, '#FFFFFF', 0.08) : mix(c, '#000000', 0.22);
      const rc = fromLeft ? mix(c, '#000000', 0.22) : c;
      out.push(`<polygon points="${top}" fill="${mix(c, '#FFFFFF', 0.25)}"/><polygon points="${left}" fill="${lc}"/><polygon points="${right}" fill="${rc}"/>`);
    }
  }
  return { svg: svgWrap(W, H, '', cols[0], `<g id="Polygons">${out.join('')}</g>`), info: `${st} · ${pal.label} · ${out.length} cells`, style: st };
}

// ------------------------------------------------------------ line art
export const LINEART_STYLES = ['topographic', 'ridge lines', 'guilloche', 'concentric'];

export function buildLineArt({ width: W, height: H, style = 'random', palette = 'random', background = 'palette', seed }) {
  const rng = makeRng(seed);
  const pal = resolvePalette(palette, rng);
  const st = LINEART_STYLES.includes(style) ? style : rng.pick(LINEART_STYLES);
  const bg = pal.colors[0];
  const ink = pal.colors.slice(1).sort((a, b) => Math.abs(luminance(b) - luminance(bg)) - Math.abs(luminance(a) - luminance(bg)))[0];
  const M = Math.min(W, H);
  const sw = M * 0.0022;
  const paths = [];
  if (st === 'topographic') {
    const centres = Array.from({ length: rng.int(3, 5) }, () => [rng.range(0, W), rng.range(0, H), rng.range(0.25, 0.55) * M]);
    centres.forEach(([cx, cy, R]) => {
      const harm = Array.from({ length: 3 }, (_, k) => [rng.range(0.05, 0.18) / (k + 1), rng.range(0, 6), k + 2]);
      for (let r = R; r > M * 0.015; r -= M * 0.022) {
        const pts = [];
        for (let i = 0; i < 48; i++) {
          const a = (i / 48) * Math.PI * 2;
          const k = 1 + harm.reduce((s, [amp, ph, f]) => s + amp * Math.sin(f * a + ph + r / M * 3), 0);
          pts.push([cx + r * k * Math.cos(a), cy + r * k * Math.sin(a)]);
        }
        paths.push(smoothPath(pts, true));
      }
    });
  } else if (st === 'ridge lines') {
    // "Mountain ridge" wireframe: stacked lines with bumps, each masking the one behind.
    const n = 46;
    const peaks = Array.from({ length: rng.int(2, 4) }, () => [rng.range(0.25, 0.75) * W, rng.range(0.05, 0.12) * W]);
    const fills = [];
    for (let j = 0; j < n; j++) {
      const y0 = H * 0.15 + (j / n) * H * 0.75;
      const pts = [];
      for (let i = 0; i <= 80; i++) {
        const x = (i / 80) * W;
        let bump = 0;
        peaks.forEach(([px, pw], q) => { bump += Math.exp(-((x - px) ** 2) / (2 * pw * pw)) * (0.8 + 0.3 * Math.sin(j * 0.7 + q)); });
        pts.push([x, y0 - bump * H * 0.1 * (1 + 0.25 * Math.sin(x / W * 40 + j))]);
      }
      const d = 'M' + pts.map(([x, y]) => `${fx(x)} ${fx(y)}`).join(' L');
      fills.push(`<path d="${d} L${W} ${H} L0 ${H} Z" fill="${bg}"/><path d="${d}" fill="none" stroke="${ink}" stroke-width="${fx(sw * 1.3)}"/>`);
    }
    paths.push(null);
    return { svg: svgWrap(W, H, '', bg, `<g id="Lines">${fills.join('')}</g>`, background === 'transparent'), info: `${st} · ${pal.label}`, style: st };
  } else if (st === 'guilloche') {
    const R = M * 0.42, cx = W / 2, cy = H / 2;
    const k = rng.int(5, 11), d = rng.range(0.3, 0.7);
    for (let ring = 0; ring < 18; ring++) {
      const rr = R * (0.55 + ring * 0.025);
      const pts = [];
      for (let i = 0; i < 360; i++) {
        const t = (i / 360) * Math.PI * 2;
        const r = rr * (1 + d * 0.18 * Math.sin(k * t + ring * 0.35));
        pts.push([cx + r * Math.cos(t), cy + r * Math.sin(t)]);
      }
      paths.push('M' + pts.map(([x, y]) => `${fx(x)} ${fx(y)}`).join(' L') + ' Z');
    }
  } else {
    const cx = rng.range(0.3, 0.7) * W, cy = rng.range(0.3, 0.7) * H;
    for (let r = M * 0.03; r < Math.hypot(W, H); r += M * 0.025) {
      const pts = [];
      for (let i = 0; i < 64; i++) {
        const a = (i / 64) * Math.PI * 2;
        const k = 1 + 0.05 * Math.sin(3 * a + r / M * 4) + 0.03 * Math.sin(5 * a);
        pts.push([cx + r * k * Math.cos(a), cy + r * k * Math.sin(a)]);
      }
      paths.push(smoothPath(pts, true));
    }
  }
  const body = `<g id="Lines" fill="none" stroke="${ink}" stroke-width="${fx(sw)}">${paths.filter(Boolean).map((d) => `<path d="${d}"/>`).join('')}</g>`;
  return { svg: svgWrap(W, H, '', bg, body, background === 'transparent'), info: `${st} · ${pal.label} · ${paths.length} lines`, style: st };
}

// ------------------------------------------------------------ paper cut
export const PAPERCUT_STYLES = ['hills', 'ocean waves', 'mountains', 'tunnel frame'];

export function buildPaperCut({ width: W, height: H, style = 'random', palette = 'random', seed }) {
  const rng = makeRng(seed);
  const pal = resolvePalette(palette, rng);
  const st = PAPERCUT_STYLES.includes(style) ? style : rng.pick(PAPERCUT_STYLES);
  const c0 = pal.colors[1], c1 = pal.colors[pal.colors.length - 1];
  const M = Math.min(W, H);
  const n = 6;
  const defs = [`<filter id="pc" x="-10%" y="-10%" width="120%" height="130%"><feDropShadow dx="0" dy="${fx(M * 0.006)}" stdDeviation="${fx(M * 0.008)}" flood-color="#000" flood-opacity=".35"/></filter>`];
  const layers = [];
  const sky = mix(pal.colors[0], c0, 0.25);
  if (st === 'tunnel frame') {
    // Smallest opening first, so each later (wider-opening) layer frames it.
    for (let k = n - 1; k >= 0; k--) {
      const t = k / (n - 1);
      const m = M * (0.02 + (n - 1 - k) * 0.06);
      const pts = [];
      for (let i = 0; i < 40; i++) {
        const a = (i / 40) * Math.PI * 2;
        const rx = W / 2 - m - M * 0.05, ry = H / 2 - m - M * 0.05;
        const wob = 1 + 0.05 * Math.sin(5 * a + k) + rng.range(-0.015, 0.015);
        pts.push([W / 2 + rx * wob * Math.cos(a), H / 2 + ry * wob * Math.sin(a)]);
      }
      layers.push(`<path fill-rule="evenodd" d="M0 0 H${W} V${H} H0 Z ${smoothPath(pts, true)}" fill="${mix(c0, c1, t)}" filter="url(#pc)"/>`);
    }
    return { svg: svgWrap(W, H, defs.join(''), mix(c1, '#FFFFFF', 0.6), `<g id="Paper_layers">${layers.join('')}</g>`), info: `${st} · ${pal.label}`, style: st };
  }
  if (rng.chance(0.7)) layers.push(`<circle cx="${fx(W * rng.range(0.25, 0.75))}" cy="${fx(H * 0.3)}" r="${fx(M * 0.1)}" fill="${mix(pal.colors[0], '#FFE9A8', 0.6)}" filter="url(#pc)"/>`);
  for (let k = 0; k < n; k++) {
    const t = k / (n - 1);
    const y0 = H * (0.38 + t * 0.5);
    const pts = [];
    const steps = st === 'mountains' ? 9 : 14;
    for (let i = 0; i <= steps; i++) {
      const x = (i / steps) * W * 1.1 - W * 0.05;
      let y;
      if (st === 'mountains') y = y0 - (i % 2 ? rng.range(0.02, 0.06) : rng.range(0.1, 0.2)) * H * (1 - t * 0.5);
      else if (st === 'ocean waves') y = y0 + Math.sin(i * 1.3 + k * 1.7) * H * 0.025 + rng.range(-0.008, 0.008) * H;
      else y = y0 + Math.sin(i * 0.7 + k * 2.1) * H * 0.06 * (1 - t * 0.4);
      pts.push([x, y]);
    }
    const top = st === 'mountains' ? 'M' + pts.map(([x, y]) => `${fx(x)} ${fx(y)}`).join(' L') : smoothPath(pts);
    layers.push(`<path d="${top} L${fx(W * 1.05)} ${fx(H + 10)} L${fx(-W * 0.05)} ${fx(H + 10)} Z" fill="${mix(c0, c1, t)}" filter="url(#pc)"/>`);
  }
  return { svg: svgWrap(W, H, defs.join(''), sky, `<g id="Paper_layers">${layers.join('')}</g>`), info: `${st} · ${pal.label}`, style: st };
}

// ------------------------------------------------------------ sunburst
export const SUNBURST_STYLES = ['centre', 'rising', 'twist', 'retro badge'];

export function buildSunburst({ width: W, height: H, style = 'random', palette = 'random', rays = '24', seed }) {
  const rng = makeRng(seed);
  const pal = resolvePalette(palette, rng);
  const st = SUNBURST_STYLES.includes(style) ? style : rng.pick(SUNBURST_STYLES);
  const a = pal.colors[1], b = mix(pal.colors[1], pal.colors[0], 0.35);
  const n = Math.max(8, parseInt(rays, 10) || 24);
  // Seed varies: centre position, start angle, ray width ratio, two- or
  // three-colour rays, twist strength / direction, wavy ray edges,
  // concentric bands and the centre medallion.
  const cx = W / 2 + (st === 'centre' || st === 'twist' ? rng.range(-0.18, 0.18) * W : st === 'rising' ? rng.range(-0.2, 0.2) * W : 0);
  const cy = st === 'rising' ? H * rng.range(0.95, 1.12) : H / 2 + (st === 'centre' || st === 'twist' ? rng.range(-0.15, 0.15) * H : 0);
  const R = Math.hypot(W, H) * 1.2;
  const rot = rng.range(0, Math.PI * 2);
  const ratio = rng.range(0.35, 0.65);
  const tri = rng.chance(0.35);
  const c3 = mix(pal.colors[2] || a, a, 0.4);
  const twist = (rng.chance(0.5) ? 1 : -1) * rng.range(0.35, 1.1);
  const wavy = st !== 'twist' && rng.chance(0.3) ? rng.int(2, 4) : 0;
  const out = [];
  const out3 = [];
  const step = (Math.PI * 2) / (n / 2);
  for (let i = 0; i < n / 2; i++) {
    const a0 = rot + (i * step), a1 = a0 + (step * ratio);
    const target = tri && i % 2 ? out3 : out;
    if (st === 'twist') {
      const mid = (a0 + a1) / 2 + (twist * 0.7);
      target.push(`<path d="M${fx(cx)} ${fx(cy)} Q${fx(cx + R * 0.5 * Math.cos(mid))} ${fx(cy + R * 0.5 * Math.sin(mid))} ${fx(cx + R * Math.cos(a0 + twist))} ${fx(cy + R * Math.sin(a0 + twist))} L${fx(cx + R * Math.cos(a1 + twist))} ${fx(cy + R * Math.sin(a1 + twist))} Q${fx(cx + R * 0.5 * Math.cos(mid + (a1 - a0)))} ${fx(cy + R * 0.5 * Math.sin(mid + (a1 - a0)))} ${fx(cx)} ${fx(cy)} Z"/>`);
    } else if (wavy) {
      // Edges as gentle S-curves.
      const edge = (ang, dir) => {
        let d = '';
        for (let k = 1; k <= 12; k++) {
          const t = k / 12;
          const aa = ang + (dir * Math.sin(t * Math.PI * wavy) * step * 0.12);
          d += ` L${fx(cx + R * t * Math.cos(aa))} ${fx(cy + R * t * Math.sin(aa))}`;
        }
        return d;
      };
      target.push(`<path d="M${fx(cx)} ${fx(cy)}${edge(a0, 1)} L${fx(cx + R * Math.cos(a1))} ${fx(cy + R * Math.sin(a1))}${edge(a1, 1).split(' L').reverse().join(' L').replace(/ L$/, '')} Z"/>`);
    } else {
      target.push(`<polygon points="${fx(cx)},${fx(cy)} ${fx(cx + R * Math.cos(a0))},${fx(cy + R * Math.sin(a0))} ${fx(cx + R * Math.cos(a1))},${fx(cy + R * Math.sin(a1))}"/>`);
    }
  }
  const defs = `<radialGradient id="vg" cx="${fx(cx / W)}" cy="${fx(cy / H)}" r=".8"><stop offset=".3" stop-color="#000" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity="${fx(rng.range(0.15, 0.4))}"/></radialGradient>`;
  let body = `<g id="Rays" fill="${b}">${out.join('')}</g>` + (out3.length ? `<g id="Rays2" fill="${c3}">${out3.join('')}</g>` : '');
  if (rng.chance(0.35)) {
    // Concentric bands over the rays.
    const bands = rng.int(2, 4);
    const M = Math.min(W, H);
    body += `<g id="Bands" fill="none" stroke="${pal.colors[0]}" stroke-opacity=".35">${Array.from({ length: bands }, (_, k) => `<circle cx="${fx(cx)}" cy="${fx(cy)}" r="${fx(M * (0.45 + (k * 0.22)))}" stroke-width="${fx(M * 0.012)}"/>`).join('')}</g>`;
  }
  body += `<rect width="${W}" height="${H}" fill="url(#vg)"/>`;
  if (st === 'retro badge' || st === 'rising' || (st === 'centre' && rng.chance(0.4))) {
    const r = Math.min(W, H) * (st === 'rising' ? rng.range(0.22, 0.38) : rng.range(0.14, 0.28));
    const ring = st === 'retro badge' ? rng.int(1, 3) : 0;
    let centre = `<circle cx="${fx(cx)}" cy="${fx(cy)}" r="${fx(r)}" fill="${pal.colors[pal.colors.length - 1]}"/>`;
    for (let k = 0; k < ring; k++) {
      const rr = r * (0.86 - (k * 0.12));
      centre += `<circle cx="${fx(cx)}" cy="${fx(cy)}" r="${fx(rr)}" fill="none" stroke="${pal.colors[0]}" stroke-width="${fx(r * 0.03)}" ${k === 0 ? `stroke-dasharray="${fx(r * rng.range(0.03, 0.1))} ${fx(r * 0.04)}"` : ''}/>`;
    }
    if (st === 'retro badge' && rng.chance(0.5)) {
      // Scalloped badge edge.
      const teeth = rng.int(16, 28);
      let d = '';
      for (let k = 0; k <= teeth * 2; k++) {
        const aa = (k / (teeth * 2)) * Math.PI * 2;
        const rr = r * (k % 2 ? 1.06 : 1.12);
        d += `${k ? 'L' : 'M'}${fx(cx + rr * Math.cos(aa))} ${fx(cy + rr * Math.sin(aa))}`;
      }
      centre = `<path d="${d}Z" fill="${pal.colors[pal.colors.length - 1]}"/>` + centre;
    }
    body += `<g id="Centre">${centre}</g>`;
  }
  return { svg: svgWrap(W, H, defs, a, body), info: `${st} · ${n} rays · ${pal.label}`, style: st };
}

// ------------------------------------------------------------ shapes set
export const SHAPES_STYLES = ['liquid blobs', 'memphis elements', 'boho shapes', 'line doodles'];

function blobPath(rng, cx, cy, R) {
  const n = rng.int(6, 9), pts = [];
  for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2; const r = R * rng.range(0.6, 1); pts.push([cx + r * Math.cos(a), cy + r * Math.sin(a)]); }
  return smoothPath(pts, true);
}

export function buildShapesSet({ width: W, height: H, style = 'random', palette = 'random', layout = 'sheet 12', background = 'palette', seed }) {
  const rng = makeRng(seed);
  const pal = resolvePalette(palette, rng);
  const st = SHAPES_STYLES.includes(style) ? style : rng.pick(SHAPES_STYLES);
  const bg = pal.colors[0];
  const ink = pal.colors.slice(1);
  const n = layout === 'sheet 20' ? 20 : 12;
  const cols = n === 12 ? 4 : 5, rows = Math.ceil(n / cols);
  const cw = W / cols, ch = H / rows, R = Math.min(cw, ch) * 0.34;
  const items = [];
  for (let i = 0; i < n; i++) {
    const cx = (i % cols + 0.5) * cw, cy = (Math.floor(i / cols) + 0.5) * ch;
    const c = ink[i % ink.length];
    const k = rng.int(0, 5);
    let s = '';
    if (st === 'liquid blobs') {
      s = `<path d="${blobPath(rng, cx, cy, R)}" fill="${c}"/>`;
      if (rng.chance(0.4)) s += `<path d="${blobPath(rng, cx + R * 0.2, cy - R * 0.2, R * 0.35)}" fill="${mix(c, '#FFFFFF', 0.35)}"/>`;
    } else if (st === 'boho shapes') {
      const earth = ['#C96F4A', '#E3B587', '#7D8F69', '#B5651D', '#EAD7C3', '#8C5A3C'];
      const e = earth[i % earth.length];
      if (k === 0) [1, 0.72, 0.44].forEach((f, j) => { s += `<path d="M${fx(cx - R * f)} ${fx(cy + R * 0.6)} A${fx(R * f)} ${fx(R * f)} 0 0 1 ${fx(cx + R * f)} ${fx(cy + R * 0.6)}" fill="none" stroke="${earth[(i + j) % 6]}" stroke-width="${fx(R * 0.22)}"/>`; });
      else if (k === 1) { s = `<circle cx="${fx(cx)}" cy="${fx(cy)}" r="${fx(R * 0.45)}" fill="${e}"/>`; for (let r2 = 0; r2 < 12; r2++) { const a = (r2 / 12) * Math.PI * 2; s += `<line x1="${fx(cx + R * 0.6 * Math.cos(a))}" y1="${fx(cy + R * 0.6 * Math.sin(a))}" x2="${fx(cx + R * 0.95 * Math.cos(a))}" y2="${fx(cy + R * 0.95 * Math.sin(a))}" stroke="${e}" stroke-width="${fx(R * 0.08)}" stroke-linecap="round"/>`; } }
      else if (k === 2) s = `<path d="M${fx(cx - R * 0.7)} ${fx(cy + R)} V${fx(cy)} A${fx(R * 0.7)} ${fx(R * 0.7)} 0 0 1 ${fx(cx + R * 0.7)} ${fx(cy)} V${fx(cy + R)} Z" fill="${e}"/>`;
      else if (k === 3) s = `<path d="M${fx(cx)} ${fx(cy - R)} C${fx(cx + R * 0.7)} ${fx(cy - R * 0.3)} ${fx(cx + R * 0.5)} ${fx(cy + R * 0.6)} ${fx(cx)} ${fx(cy + R)} C${fx(cx - R * 0.5)} ${fx(cy + R * 0.6)} ${fx(cx - R * 0.7)} ${fx(cy - R * 0.3)} ${fx(cx)} ${fx(cy - R)} Z" fill="${e}"/><path d="M${fx(cx)} ${fx(cy - R * 0.8)} V${fx(cy + R * 0.9)}" stroke="${mix(e, '#000', 0.3)}" stroke-width="${fx(R * 0.05)}"/>`;
      else if (k === 4) s = `<path d="M${fx(cx - R)} ${fx(cy + R * 0.2)} A${fx(R)} ${fx(R)} 0 0 1 ${fx(cx + R)} ${fx(cy + R * 0.2)} Z" fill="${e}"/>`;
      else s = `<path d="${blobPath(rng, cx, cy, R * 0.9)}" fill="${e}"/>`;
    } else if (st === 'line doodles') {
      const sw = R * 0.09;
      const L = `fill="none" stroke="${c}" stroke-width="${fx(sw)}" stroke-linecap="round" stroke-linejoin="round"`;
      if (k === 0) s = `<path d="M${fx(cx - R)} ${fx(cy)} q${fx(R / 4)} ${fx(-R / 2)} ${fx(R / 2)} 0 t${fx(R / 2)} 0 t${fx(R / 2)} 0 t${fx(R / 2)} 0" ${L}/>`;
      else if (k === 1) { let d = `M${fx(cx)} ${fx(cy)}`; for (let t = 0; t < 22; t++) { const a = t * 0.5, r = R * t / 22; d += ` L${fx(cx + r * Math.cos(a))} ${fx(cy + r * Math.sin(a))}`; } s = `<path d="${d}" ${L}/>`; }
      else if (k === 2) s = `<path d="M${fx(cx - R)} ${fx(cy + R * 0.5)} L${fx(cx - R * 0.5)} ${fx(cy - R * 0.5)} L${fx(cx)} ${fx(cy + R * 0.5)} L${fx(cx + R * 0.5)} ${fx(cy - R * 0.5)} L${fx(cx + R)} ${fx(cy + R * 0.5)}" ${L}/>`;
      else if (k === 3) s = `<path d="M${fx(cx)} ${fx(cy - R)} L${fx(cx + R * 0.25)} ${fx(cy - R * 0.25)} L${fx(cx + R)} ${fx(cy)} L${fx(cx + R * 0.25)} ${fx(cy + R * 0.25)} L${fx(cx)} ${fx(cy + R)} L${fx(cx - R * 0.25)} ${fx(cy + R * 0.25)} L${fx(cx - R)} ${fx(cy)} L${fx(cx - R * 0.25)} ${fx(cy - R * 0.25)} Z" ${L}/>`;
      else if (k === 4) s = `<circle cx="${fx(cx)}" cy="${fx(cy)}" r="${fx(R * 0.8)}" ${L} stroke-dasharray="${fx(sw * 0.1)} ${fx(sw * 2.5)}"/>`;
      else s = `<path d="M${fx(cx - R)} ${fx(cy)} H${fx(cx + R * 0.6)} M${fx(cx + R * 0.2)} ${fx(cy - R * 0.4)} L${fx(cx + R * 0.7)} ${fx(cy)} L${fx(cx + R * 0.2)} ${fx(cy + R * 0.4)}" ${L}/>`;
    } else {
      if (k === 0) s = `<circle cx="${fx(cx)}" cy="${fx(cy)}" r="${fx(R * 0.8)}" fill="${c}"/><circle cx="${fx(cx + R * 0.25)}" cy="${fx(cy - R * 0.25)}" r="${fx(R * 0.8)}" fill="none" stroke="#111" stroke-width="${fx(R * 0.06)}"/>`;
      else if (k === 1) s = `<polygon points="${fx(cx)},${fx(cy - R)} ${fx(cx + R)},${fx(cy + R * 0.8)} ${fx(cx - R)},${fx(cy + R * 0.8)}" fill="${c}"/>`;
      else if (k === 2) s = `<rect x="${fx(cx - R * 0.3)}" y="${fx(cy - R)}" width="${fx(R * 0.6)}" height="${fx(R * 2)}" rx="${fx(R * 0.3)}" fill="${c}" transform="rotate(35 ${fx(cx)} ${fx(cy)})"/>`;
      else if (k === 3) { s = ''; for (let a = 0; a < 3; a++) for (let b = 0; b < 3; b++) s += `<circle cx="${fx(cx - R * 0.6 + a * R * 0.6)}" cy="${fx(cy - R * 0.6 + b * R * 0.6)}" r="${fx(R * 0.12)}" fill="${c}"/>`; }
      else if (k === 4) s = `<path d="M${fx(cx - R)} ${fx(cy)} q${fx(R / 4)} ${fx(-R / 2)} ${fx(R / 2)} 0 t${fx(R / 2)} 0 t${fx(R / 2)} 0 t${fx(R / 2)} 0" fill="none" stroke="${c}" stroke-width="${fx(R * 0.18)}" stroke-linecap="round"/>`;
      else s = `<path d="M${fx(cx - R)} ${fx(cy + R * 0.3)} A${fx(R)} ${fx(R)} 0 0 1 ${fx(cx + R)} ${fx(cy + R * 0.3)} Z" fill="${c}"/>`;
    }
    items.push(`<g id="Shape_${i + 1}" transform="rotate(${fx(rng.range(-12, 12))} ${fx(cx)} ${fx(cy)})">${s}</g>`);
  }
  return { svg: svgWrap(W, H, '', st === 'boho shapes' ? '#F6EFE6' : bg, items.join(''), background === 'transparent'), info: `${st} · ${n} shapes · ${pal.label}`, style: st };
}
