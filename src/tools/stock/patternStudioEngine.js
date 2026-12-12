// Pattern Studio (Phase 4): 12 classic seamless surface patterns. Each is
// drawn in tile space and repeated so the canvas is an exact whole number
// of tiles — the exported image tiles seamlessly, all plain vector.

import { makeRng, resolvePalette, mix, luminance, fx } from './stockPalettes.js';

export const PATTERN_STUDIO_STYLES = ['floral', 'botanical', 'polka', 'stripes', 'chevron', 'gingham', 'aztec', 'moroccan', 'scales', 'seigaiha', 'geometric', 'leopard'];

const pp = (a) => a.map(([x, y]) => `${fx(x)},${fx(y)}`).join(' ');

export function buildPatternStudio({ width: W, height: H, style = 'random', palette = 'random', density = 'medium', seed }) {
  const rng = makeRng(seed);
  const pal = resolvePalette(palette, rng);
  const st = PATTERN_STUDIO_STYLES.includes(style) ? style : rng.pick(PATTERN_STUDIO_STYLES);
  const per = density === 'low' ? 4 : density === 'high' ? 9 : 6;
  const nx = per, Tw = W / nx;
  const ny = Math.max(1, Math.round(H / Tw)), Th = H / ny;
  const T = Math.min(Tw, Th);
  const base = pal.colors[0];
  const cols = pal.colors.slice(1);
  const light = luminance(base) > 0.5;
  const ink = light ? mix(cols[3] || cols[0], '#000000', 0.2) : mix(cols[3] || cols[0], '#FFFFFF', 0.1);
  const body = [`<rect width="${W}" height="${H}" fill="${base}"/>`];
  // Motifs for one tile, in tile units (0..1); repeated with wrap.
  const tile = [];
  const add = (fn) => tile.push(fn);
  const c = (i) => { const col = cols[i % cols.length]; return Math.abs(luminance(col) - luminance(base)) < 0.25 ? mix(col, light ? '#000000' : '#FFFFFF', 0.35) : col; };

  if (st === 'floral' || st === 'botanical') {
    const n = st === 'floral' ? 5 : 6;
    const spots = [];
    for (let i = 0; i < n; i++) spots.push([rng.next(), rng.next(), rng.range(0.13, 0.22), rng.int(0, 3), rng.range(0, 360)]);
    spots.forEach(([u, v, r, ci, rot], i) => add((x, y) => {
      const X = x + u * Tw, Y = y + v * Th, R = r * T;
      if (st === 'floral' && i % 2 === 0) {
        let s = '';
        const petals = 5 + (i % 3);
        for (let k = 0; k < petals; k++) s += `<ellipse cx="${fx(X)}" cy="${fx(Y - R * 0.55)}" rx="${fx(R * 0.32)}" ry="${fx(R * 0.55)}" fill="${c(ci)}" transform="rotate(${fx(rot + (k * 360) / petals)} ${fx(X)} ${fx(Y)})"/>`;
        return `${s}<circle cx="${fx(X)}" cy="${fx(Y)}" r="${fx(R * 0.22)}" fill="${c(ci + 2)}"/>`;
      }
      if (st === 'floral') return `<circle cx="${fx(X)}" cy="${fx(Y)}" r="${fx(R * 0.25)}" fill="${c(ci + 1)}"/>${[0, 120, 240].map((a) => `<ellipse cx="${fx(X)}" cy="${fx(Y - R * 0.6)}" rx="${fx(R * 0.18)}" ry="${fx(R * 0.38)}" fill="${c(ci + 3)}" transform="rotate(${fx(rot + a)} ${fx(X)} ${fx(Y)})"/>`).join('')}`;
      // botanical sprig: stem + leaves
      const L = R * 1.6;
      let s = `<path d="M${fx(X)} ${fx(Y + L / 2)} Q${fx(X + L * 0.15)} ${fx(Y)} ${fx(X)} ${fx(Y - L / 2)}" fill="none" stroke="${c(ci)}" stroke-width="${fx(T * 0.008)}" stroke-linecap="round" transform="rotate(${fx(rot)} ${fx(X)} ${fx(Y)})"/>`;
      for (let k = 0; k < 4; k++) {
        const t = -0.35 + k * 0.22, side = k % 2 ? 1 : -1;
        const lx = X + side * L * 0.12, ly = Y + t * L;
        s += `<path d="M${fx(X)} ${fx(ly)} Q${fx(lx + side * L * 0.12)} ${fx(ly - L * 0.12)} ${fx(X + side * L * 0.32)} ${fx(ly - L * 0.08)} Q${fx(lx + side * L * 0.06)} ${fx(ly + L * 0.06)} ${fx(X)} ${fx(ly)} Z" fill="${c(ci + (k % 2))}" transform="rotate(${fx(rot)} ${fx(X)} ${fx(Y)})"/>`;
      }
      return s;
    }));
    // ditsy filler dots
    for (let i = 0; i < 6; i++) { const u = rng.next(), v = rng.next(); add((x, y) => `<circle cx="${fx(x + u * Tw)}" cy="${fx(y + v * Th)}" r="${fx(T * 0.012)}" fill="${ink}" fill-opacity=".5"/>`); }
  } else if (st === 'polka') {
    const r = rng.range(0.08, 0.14);
    const second = rng.chance(0.5) ? 0 : 1;
    add((x, y) => `<circle cx="${fx(x + Tw * 0.25)}" cy="${fx(y + Th * 0.25)}" r="${fx(T * r)}" fill="${c(0)}"/><circle cx="${fx(x + Tw * 0.75)}" cy="${fx(y + Th * 0.75)}" r="${fx(T * r)}" fill="${c(second)}"/>`);
  } else if (st === 'stripes') {
    const bands = rng.pick([[0.5, 0.15, 0.1], [0.3, 0.3], [0.2, 0.08, 0.2, 0.08]]);
    const diag = rng.chance(0.5);
    let acc = 0;
    const segs = bands.map((b, i) => { const s = [acc, b, i]; acc += b + 0.08; return s; });
    const scale = 1 / acc;
    add((x, y) => segs.map(([o, b, i]) => {
      if (!diag) return `<rect x="${fx(x)}" y="${fx(y + o * scale * Th)}" width="${fx(Tw + 1)}" height="${fx(b * scale * Th)}" fill="${c(i)}"/>`;
      // diagonal band across the tile, wrap-safe because the tile repeats
      const a = o * scale, bb = (o + b) * scale;
      return `<polygon points="${pp([[x + a * Tw, y], [x + bb * Tw, y], [x + bb * Tw - Tw, y + Th], [x + a * Tw - Tw, y + Th]])}" fill="${c(i)}"/><polygon points="${pp([[x + a * Tw + Tw, y], [x + bb * Tw + Tw, y], [x + bb * Tw, y + Th], [x + a * Tw, y + Th]])}" fill="${c(i)}"/>`;
    }).join(''));
  } else if (st === 'chevron') {
    const sw = Th * 0.22;
    add((x, y) => [0, 0.5].map((o, i) => `<polyline points="${pp([[x, y + Th * (o + 0.35)], [x + Tw / 2, y + Th * (o + 0.05)], [x + Tw, y + Th * (o + 0.35)]])}" fill="none" stroke="${c(i)}" stroke-width="${fx(sw)}" stroke-linejoin="miter"/>`).join(''));
  } else if (st === 'gingham') {
    const a = c(0);
    add((x, y) => `<rect x="${fx(x)}" y="${fx(y)}" width="${fx(Tw / 2)}" height="${fx(Th)}" fill="${a}" fill-opacity=".45"/><rect x="${fx(x)}" y="${fx(y)}" width="${fx(Tw)}" height="${fx(Th / 2)}" fill="${a}" fill-opacity=".45"/><rect x="${fx(x + Tw * 0.62)}" y="${fx(y)}" width="${fx(Tw * 0.04)}" height="${fx(Th)}" fill="${c(1)}" fill-opacity=".6"/><rect x="${fx(x)}" y="${fx(y + Th * 0.62)}" width="${fx(Tw)}" height="${fx(Th * 0.04)}" fill="${c(1)}" fill-opacity=".6"/>`);
  } else if (st === 'aztec') {
    add((x, y) => {
      const cx = x + Tw / 2, cy = y + Th / 2;
      let s = '';
      [0.46, 0.33, 0.2].forEach((k, i) => { s += `<polygon points="${pp([[cx, cy - Th * k], [cx + Tw * k, cy], [cx, cy + Th * k], [cx - Tw * k, cy]])}" fill="${i % 2 ? base : c(i)}"/>`; });
      s += `<rect x="${fx(cx - Tw * 0.05)}" y="${fx(cy - Th * 0.05)}" width="${fx(Tw * 0.1)}" height="${fx(Th * 0.1)}" fill="${c(3)}"/>`;
      // zigzag rows at the tile edge
      const z = [];
      for (let k = 0; k <= 8; k++) z.push([x + (k * Tw) / 8, y + (k % 2 ? Th * 0.06 : 0)]);
      s += `<polyline points="${pp(z)}" fill="none" stroke="${c(2)}" stroke-width="${fx(Th * 0.025)}"/>`;
      [[0, 0], [Tw, 0], [0, Th], [Tw, Th]].forEach(([ox, oy]) => { s += `<polygon points="${pp([[x + ox, y + oy - Th * 0.1], [x + ox + Tw * 0.1, y + oy], [x + ox, y + oy + Th * 0.1], [x + ox - Tw * 0.1, y + oy]])}" fill="${c(1)}"/>`; });
      return s;
    });
  } else if (st === 'moroccan') {
    // Quatrefoil lattice.
    const lw = T * 0.05;
    add((x, y) => {
      const cx = x + Tw / 2, cy = y + Th / 2, rx = Tw / 4, ry = Th / 4;
      const d = `M${fx(cx)} ${fx(cy - 2 * ry)} Q${fx(cx + rx)} ${fx(cy - 2 * ry)} ${fx(cx + rx)} ${fx(cy - ry)} Q${fx(cx + 2 * rx)} ${fx(cy - ry)} ${fx(cx + 2 * rx)} ${fx(cy)} Q${fx(cx + 2 * rx)} ${fx(cy + ry)} ${fx(cx + rx)} ${fx(cy + ry)} Q${fx(cx + rx)} ${fx(cy + 2 * ry)} ${fx(cx)} ${fx(cy + 2 * ry)} Q${fx(cx - rx)} ${fx(cy + 2 * ry)} ${fx(cx - rx)} ${fx(cy + ry)} Q${fx(cx - 2 * rx)} ${fx(cy + ry)} ${fx(cx - 2 * rx)} ${fx(cy)} Q${fx(cx - 2 * rx)} ${fx(cy - ry)} ${fx(cx - rx)} ${fx(cy - ry)} Q${fx(cx - rx)} ${fx(cy - 2 * ry)} ${fx(cx)} ${fx(cy - 2 * ry)} Z`;
      return `<path d="${d}" fill="${c(0)}" fill-opacity=".25" stroke="${c(0)}" stroke-width="${fx(lw)}"/><circle cx="${fx(cx)}" cy="${fx(cy)}" r="${fx(T * 0.06)}" fill="${c(1)}"/>`;
    });
  } else if (st === 'scales' || st === 'seigaiha') {
    const rows = 2;
    add((x, y) => {
      let s = '';
      for (let r = 0; r < rows; r++) {
        const off = r % 2 ? Tw / 2 : 0;
        for (let k = -1; k <= 1; k++) {
          const cx = x + off + k * Tw, cy = y + (r * Th) / rows + Th / rows;
          const R = Tw / 2;
          if (st === 'scales') s += `<path d="M${fx(cx - R)} ${fx(cy)} A${fx(R)} ${fx(R)} 0 0 1 ${fx(cx + R)} ${fx(cy)} Z" fill="${c((r + k + 3) % 3)}" stroke="${base}" stroke-width="${fx(T * 0.015)}"/>`;
          else for (let q = 0; q < 4; q++) { const rr = R * (1 - q * 0.22); s += `<path d="M${fx(cx - rr)} ${fx(cy)} A${fx(rr)} ${fx(rr)} 0 0 1 ${fx(cx + rr)} ${fx(cy)} Z" fill="${q % 2 ? base : c(r)}"/>`; }
        }
      }
      return s;
    });
  } else if (st === 'geometric') {
    const kinds = rng.shuffle(['tri', 'diamond', 'circle', 'square']);
    add((x, y) => {
      let s = '';
      for (let i = 0; i < 2; i++) for (let j = 0; j < 2; j++) {
        const cx = x + (i + 0.5) * Tw / 2, cy = y + (j + 0.5) * Th / 2, r = T * 0.17, k = kinds[(i + j * 2) % 4], col = c(i + j);
        if (k === 'tri') s += `<polygon points="${pp([[cx, cy - r], [cx + r, cy + r * 0.8], [cx - r, cy + r * 0.8]])}" fill="${col}"/>`;
        else if (k === 'diamond') s += `<polygon points="${pp([[cx, cy - r], [cx + r, cy], [cx, cy + r], [cx - r, cy]])}" fill="none" stroke="${col}" stroke-width="${fx(T * 0.03)}"/>`;
        else if (k === 'circle') s += `<circle cx="${fx(cx)}" cy="${fx(cy)}" r="${fx(r * 0.8)}" fill="${col}"/>`;
        else s += `<rect x="${fx(cx - r * 0.7)}" y="${fx(cy - r * 0.7)}" width="${fx(r * 1.4)}" height="${fx(r * 1.4)}" fill="none" stroke="${col}" stroke-width="${fx(T * 0.03)}" transform="rotate(15 ${fx(cx)} ${fx(cy)})"/>`;
      }
      return s;
    });
  } else {
    // leopard rosettes
    const spots = [];
    for (let i = 0; i < 7; i++) spots.push([rng.next(), rng.next(), rng.range(0.06, 0.1), rng.range(0, 360)]);
    const dark = light ? '#2B1D12' : mix(cols[0], '#000000', 0.6);
    const mid = light ? mix(base, '#8B5A2B', 0.55) : c(1);
    spots.forEach(([u, v, r, rot]) => {
      const arcs = [];
      const n = 4;
      for (let k = 0; k < n; k++) { const a0 = (k / n) * Math.PI * 2 + rng.range(0, 0.4); arcs.push([a0, a0 + rng.range(0.7, 1.15)]); }
      add((x, y) => {
        const X = x + u * Tw, Y = y + v * Th, R = r * T;
        let s = `<ellipse cx="${fx(X)}" cy="${fx(Y)}" rx="${fx(R * 0.85)}" ry="${fx(R * 0.65)}" fill="${mid}" transform="rotate(${fx(rot)} ${fx(X)} ${fx(Y)})"/>`;
        arcs.forEach(([a0, a1]) => {
          const p = (a) => [X + Math.cos(a) * R, Y + Math.sin(a) * R * 0.8];
          const [x0, y0] = p(a0), [x1, y1] = p(a1);
          s += `<path d="M${fx(x0)} ${fx(y0)} A${fx(R)} ${fx(R * 0.8)} 0 0 1 ${fx(x1)} ${fx(y1)}" fill="none" stroke="${dark}" stroke-width="${fx(R * 0.32)}" stroke-linecap="round" transform="rotate(${fx(rot)} ${fx(X)} ${fx(Y)})"/>`;
        });
        return s;
      });
    });
    for (let i = 0; i < 5; i++) { const u = rng.next(), v = rng.next(), r = rng.range(0.015, 0.03); add((x, y) => `<circle cx="${fx(x + u * Tw)}" cy="${fx(y + v * Th)}" r="${fx(r * T)}" fill="${dark}"/>`); }
  }

  for (let j = -1; j <= ny; j++) for (let i = -1; i <= nx; i++) tile.forEach((fn) => body.push(fn(i * Tw, j * Th)));
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}"><defs><clipPath id="pc"><rect width="${W}" height="${H}"/></clipPath></defs><g id="Pattern" clip-path="url(#pc)">${body.join('')}</g></svg>`;
  return { svg, style: st, palette: pal, info: `${st} pattern · ${nx}×${ny} tiles · ${pal.label}` };
}
