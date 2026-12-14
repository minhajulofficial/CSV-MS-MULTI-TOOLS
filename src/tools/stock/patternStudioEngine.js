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
  // Tile count wobbles ±1 per seed so the motif scale changes too.
  const per = Math.max(3, (density === 'low' ? 4 : density === 'high' ? 9 : 6) + rng.int(-1, 1));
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
    // Seed builds the band set: 2-5 bands of random widths and gaps.
    const bands = Array.from({ length: rng.int(2, 5) }, () => rng.range(0.05, 0.5));
    const gap = rng.range(0.04, 0.16);
    const diag = rng.chance(0.5);
    let acc = 0;
    const segs = bands.map((b, i) => { const s = [acc, b, i + rng.int(0, 1)]; acc += b + gap; return s; });
    const scale = 1 / acc;
    add((x, y) => segs.map(([o, b, i]) => {
      if (!diag) return `<rect x="${fx(x)}" y="${fx(y + o * scale * Th)}" width="${fx(Tw + 1)}" height="${fx(b * scale * Th)}" fill="${c(i)}"/>`;
      // diagonal band across the tile, wrap-safe because the tile repeats
      const a = o * scale, bb = (o + b) * scale;
      return `<polygon points="${pp([[x + a * Tw, y], [x + bb * Tw, y], [x + bb * Tw - Tw, y + Th], [x + a * Tw - Tw, y + Th]])}" fill="${c(i)}"/><polygon points="${pp([[x + a * Tw + Tw, y], [x + bb * Tw + Tw, y], [x + bb * Tw, y + Th], [x + a * Tw, y + Th]])}" fill="${c(i)}"/>`;
    }).join(''));
  } else if (st === 'chevron') {
    // Seed varies: chevrons per tile, peak height, line weight, peaks per
    // tile width, point-up / point-down and rounded joints.
    const rowsN = rng.pick([1, 2, 3, 4]);
    const peaks = rng.pick([1, 1, 2]);
    const amp = rng.range(0.12, 0.38) / rowsN;
    const sw = (Th / rowsN) * rng.range(0.12, 0.42);
    const up = rng.chance(0.5) ? 1 : -1;
    const join = rng.chance(0.3) ? 'round' : 'miter';
    add((x, y) => Array.from({ length: rowsN }, (_, i) => {
      const o = (i + 0.5) / rowsN;
      const pts = [];
      for (let k = 0; k <= peaks * 2; k++) pts.push([x + (k * Tw) / (peaks * 2), y + Th * (o + (k % 2 ? -up * amp : up * amp))]);
      return `<polyline points="${pp(pts)}" fill="none" stroke="${c(i)}" stroke-width="${fx(sw)}" stroke-linejoin="${join}" stroke-linecap="square"/>`;
    }).join(''));
  } else if (st === 'gingham') {
    // Seed varies: band width, opacity, accent line count / position /
    // weight, and an optional second colour for the cross bands.
    const a = c(rng.int(0, 2));
    const b2 = rng.chance(0.35) ? c(rng.int(1, 3)) : a;
    const bw = rng.range(0.3, 0.6);
    const op = rng.range(0.3, 0.6).toFixed(2);
    const lines = rng.int(0, 3);
    const lw = rng.range(0.015, 0.05);
    const lpos = Array.from({ length: lines }, () => rng.range(bw + 0.05, 0.95));
    add((x, y) => `<rect x="${fx(x)}" y="${fx(y)}" width="${fx(Tw * bw)}" height="${fx(Th)}" fill="${a}" fill-opacity="${op}"/><rect x="${fx(x)}" y="${fx(y)}" width="${fx(Tw)}" height="${fx(Th * bw)}" fill="${b2}" fill-opacity="${op}"/>` +
      lpos.map((t) => `<rect x="${fx(x + Tw * t)}" y="${fx(y)}" width="${fx(Tw * lw)}" height="${fx(Th)}" fill="${c(1)}" fill-opacity=".6"/><rect x="${fx(x)}" y="${fx(y + Th * t)}" width="${fx(Tw)}" height="${fx(Th * lw)}" fill="${c(1)}" fill-opacity=".6"/>`).join(''));
  } else if (st === 'aztec') {
    // Seed varies: layer count, stepped (pixel) vs smooth diamonds, core
    // shape, zigzag teeth / height / on-off, corner motifs and a colour
    // offset.
    const layers = rng.int(2, 5);
    const outer = rng.range(0.38, 0.48);
    const stepped = rng.chance(0.4);
    const coreKind = rng.int(0, 2);
    const teeth = rng.pick([0, 6, 8, 12]);
    const zh = rng.range(0.04, 0.1);
    const corners = rng.chance(0.65);
    const co = rng.int(0, 3);
    const diamond = (cx, cy, k) => {
      if (!stepped) return [[cx, cy - Th * k], [cx + Tw * k, cy], [cx, cy + Th * k], [cx - Tw * k, cy]];
      const n = 4;
      const pts = [];
      for (let q = 0; q < n; q++) pts.push([cx + (Tw * k * q) / n, cy - Th * k + (Th * k * q) / n], [cx + (Tw * k * (q + 1)) / n, cy - Th * k + (Th * k * q) / n]);
      const right = pts.slice();
      const mirror = (arr, fxn) => arr.map(fxn);
      return [...right, ...mirror(right.slice().reverse(), ([px, py]) => [px, (2 * cy) - py]), ...mirror(right, ([px, py]) => [(2 * cx) - px, (2 * cy) - py]), ...mirror(right.slice().reverse(), ([px, py]) => [(2 * cx) - px, py])];
    };
    add((x, y) => {
      const cx = x + Tw / 2, cy = y + Th / 2;
      let s = '';
      for (let i = 0; i < layers; i++) {
        const k = outer * (1 - (i / layers));
        s += `<polygon points="${pp(diamond(cx, cy, k))}" fill="${i % 2 ? base : c(i + co)}"/>`;
      }
      const ck = Tw * 0.05;
      if (coreKind === 0) s += `<rect x="${fx(cx - ck)}" y="${fx(cy - ck)}" width="${fx(ck * 2)}" height="${fx(ck * 2)}" fill="${c(3 + co)}"/>`;
      else if (coreKind === 1) s += `<circle cx="${fx(cx)}" cy="${fx(cy)}" r="${fx(ck)}" fill="${c(3 + co)}"/>`;
      if (teeth) {
        const z = [];
        for (let k = 0; k <= teeth; k++) z.push([x + (k * Tw) / teeth, y + (k % 2 ? Th * zh : 0)]);
        s += `<polyline points="${pp(z)}" fill="none" stroke="${c(2 + co)}" stroke-width="${fx(Th * 0.025)}"/>`;
      }
      if (corners) [[0, 0], [Tw, 0], [0, Th], [Tw, Th]].forEach(([ox, oy]) => { s += `<polygon points="${pp([[x + ox, y + oy - Th * 0.1], [x + ox + Tw * 0.1, y + oy], [x + ox, y + oy + Th * 0.1], [x + ox - Tw * 0.1, y + oy]])}" fill="${c(1 + co)}"/>`; });
      return s;
    });
  } else if (st === 'moroccan') {
    // Quatrefoil / lantern / eight-point star lattice; seed varies the
    // shape, bulge, line weight, fill and centre.
    const lw = T * rng.range(0.025, 0.08);
    const shape = rng.int(0, 2);
    const bulge = rng.range(0.85, 1.15);
    const fillOp = rng.pick(['0', '.15', '.25', '.45']);
    const centre = rng.int(0, 2);
    const ci0 = rng.int(0, 2);
    add((x, y) => {
      const cx = x + Tw / 2, cy = y + Th / 2, rx = (Tw / 4) * bulge, ry = (Th / 4) * bulge;
      const dot = centre === 0 ? `<circle cx="${fx(cx)}" cy="${fx(cy)}" r="${fx(T * 0.06)}" fill="${c(ci0 + 1)}"/>`
        : centre === 1 ? `<polygon points="${pp([[cx, cy - T * 0.08], [cx + T * 0.08, cy], [cx, cy + T * 0.08], [cx - T * 0.08, cy]])}" fill="${c(ci0 + 1)}"/>` : '';
      if (shape === 1) {
        // Eight-point star.
        const pts = [];
        for (let k = 0; k < 16; k++) { const a = (k * Math.PI) / 8; const rr = k % 2 ? 0.62 : 1; pts.push([cx + Math.cos(a) * rx * 1.9 * rr, cy + Math.sin(a) * ry * 1.9 * rr]); }
        return `<polygon points="${pp(pts)}" fill="${c(ci0)}" fill-opacity="${fillOp}" stroke="${c(ci0)}" stroke-width="${fx(lw)}" stroke-linejoin="round"/>${dot}`;
      }
      if (shape === 2) {
        // Lantern / ogee.
        const d = `M${fx(cx)} ${fx(cy - 2 * ry)} C${fx(cx + rx * 0.4)} ${fx(cy - ry * 1.2)} ${fx(cx + rx * 2)} ${fx(cy - ry * 0.8)} ${fx(cx + rx * 2)} ${fx(cy)} C${fx(cx + rx * 2)} ${fx(cy + ry * 0.8)} ${fx(cx + rx * 0.4)} ${fx(cy + ry * 1.2)} ${fx(cx)} ${fx(cy + 2 * ry)} C${fx(cx - rx * 0.4)} ${fx(cy + ry * 1.2)} ${fx(cx - rx * 2)} ${fx(cy + ry * 0.8)} ${fx(cx - rx * 2)} ${fx(cy)} C${fx(cx - rx * 2)} ${fx(cy - ry * 0.8)} ${fx(cx - rx * 0.4)} ${fx(cy - ry * 1.2)} ${fx(cx)} ${fx(cy - 2 * ry)} Z`;
        return `<path d="${d}" fill="${c(ci0)}" fill-opacity="${fillOp}" stroke="${c(ci0)}" stroke-width="${fx(lw)}"/>${dot}`;
      }
      const d = `M${fx(cx)} ${fx(cy - 2 * ry)} Q${fx(cx + rx)} ${fx(cy - 2 * ry)} ${fx(cx + rx)} ${fx(cy - ry)} Q${fx(cx + 2 * rx)} ${fx(cy - ry)} ${fx(cx + 2 * rx)} ${fx(cy)} Q${fx(cx + 2 * rx)} ${fx(cy + ry)} ${fx(cx + rx)} ${fx(cy + ry)} Q${fx(cx + rx)} ${fx(cy + 2 * ry)} ${fx(cx)} ${fx(cy + 2 * ry)} Q${fx(cx - rx)} ${fx(cy + 2 * ry)} ${fx(cx - rx)} ${fx(cy + ry)} Q${fx(cx - 2 * rx)} ${fx(cy + ry)} ${fx(cx - 2 * rx)} ${fx(cy)} Q${fx(cx - 2 * rx)} ${fx(cy - ry)} ${fx(cx - rx)} ${fx(cy - ry)} Q${fx(cx - rx)} ${fx(cy - 2 * ry)} ${fx(cx)} ${fx(cy - 2 * ry)} Z`;
      return `<path d="${d}" fill="${c(ci0)}" fill-opacity="${fillOp}" stroke="${c(ci0)}" stroke-width="${fx(lw)}"/>${dot}`;
    });
  } else if (st === 'scales' || st === 'seigaiha') {
    // Seed varies: scales per tile, ring count, outline vs filled,
    // pointed (fish-scale) tips and colour rhythm.
    const across = rng.pick([1, 2]);
    const rows = across * rng.pick([2, 2, 3]);
    const rings = rng.int(3, 6);
    const outline = rng.chance(0.3);
    const pointed = st === 'scales' && rng.chance(0.4);
    const sw = T * rng.range(0.01, 0.03);
    const co = rng.int(0, 3);
    add((x, y) => {
      let s = '';
      const R = Tw / across / 2;
      for (let r = 0; r < rows; r++) {
        const off = r % 2 ? R : 0;
        for (let k = -1; k <= across; k++) {
          const cx = x + off + (k * 2 * R) + R, cy = y + (r * Th) / rows + Th / rows;
          const col = c((r + k + 3 + co) % 3);
          if (st === 'scales') {
            const d = pointed
              ? `M${fx(cx - R)} ${fx(cy)} Q${fx(cx - R)} ${fx(cy - R * 0.9)} ${fx(cx)} ${fx(cy - R * 1.25)} Q${fx(cx + R)} ${fx(cy - R * 0.9)} ${fx(cx + R)} ${fx(cy)} Z`
              : `M${fx(cx - R)} ${fx(cy)} A${fx(R)} ${fx(R)} 0 0 1 ${fx(cx + R)} ${fx(cy)} Z`;
            s += outline ? `<path d="${d}" fill="${base}" stroke="${col}" stroke-width="${fx(sw * 1.5)}"/>` : `<path d="${d}" fill="${col}" stroke="${base}" stroke-width="${fx(sw)}"/>`;
          } else {
            for (let q = 0; q < rings; q++) {
              const rr = R * (1 - (q / rings));
              s += outline
                ? `<path d="M${fx(cx - rr)} ${fx(cy)} A${fx(rr)} ${fx(rr)} 0 0 1 ${fx(cx + rr)} ${fx(cy)} Z" fill="${base}" stroke="${c(r + co)}" stroke-width="${fx(sw)}"/>`
                : `<path d="M${fx(cx - rr)} ${fx(cy)} A${fx(rr)} ${fx(rr)} 0 0 1 ${fx(cx + rr)} ${fx(cy)} Z" fill="${q % 2 ? base : c(r + co)}"/>`;
            }
          }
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
