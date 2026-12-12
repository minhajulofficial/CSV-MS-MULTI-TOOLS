// Scene Illustrations (Phase 5): layered flat landscape illustrations —
// mountains, sea, forest, desert, city, hills, winter, lake. Each scene
// comes in day / sunset / night lighting. Pure vector, depth by layers.

import { makeRng, mix, fx, smoothPath } from './stockPalettes.js';

export const SCENE_STYLES = ['mountains', 'sea', 'forest', 'desert', 'city', 'hills', 'winter', 'lake'];

const SKY = {
  day: ['#7EC8F2', '#D9F1FF', '#FFF6D5'],
  sunset: ['#3B2A6B', '#F2766B', '#FFD27A'],
  night: ['#0B1534', '#24346B', '#4C5C9A'],
};
const LAND = {
  mountains: ['#5B6C8F', '#3E4E73', '#2A3656', '#1B2440'],
  sea: ['#2E86C1', '#1F6FA3', '#145A87', '#E9C98A'],
  forest: ['#4F8A5B', '#3A7048', '#285737', '#1A3F27'],
  desert: ['#E9B872', '#D99A4E', '#C27C35', '#9C5E25'],
  city: ['#6C7A99', '#4D5A78', '#343F5A', '#1F2740'],
  hills: ['#9BCB6B', '#77B255', '#58963E', '#3D7A2B'],
  winter: ['#E8F1FA', '#C9DBEE', '#A8C1DE', '#7F9CC4'],
  lake: ['#6B9C7A', '#4F8261', '#3A6A4C', '#2C5A8C'],
};

export function buildScene({ width: W, height: H, style = 'random', time = 'random', seed }) {
  const rng = makeRng(seed);
  const st = SCENE_STYLES.includes(style) ? style : rng.pick(SCENE_STYLES);
  const tm = ['day', 'sunset', 'night'].includes(time) ? time : rng.pick(['day', 'sunset', 'night']);
  const sky = SKY[tm];
  const tint = tm === 'night' ? '#0B1534' : tm === 'sunset' ? '#5A2E5C' : null;
  const land = LAND[st].map((c, i) => (tint ? mix(c, tint, tm === 'night' ? 0.55 - i * 0.05 : 0.3) : c));
  const M = Math.max(W, H);
  const defs = [`<linearGradient id="sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${sky[0]}"/><stop offset=".65" stop-color="${sky[1]}"/><stop offset="1" stop-color="${sky[2]}"/></linearGradient>`];
  const out = [`<rect width="${W}" height="${H}" fill="url(#sky)"/>`];
  const hz = H * (st === 'sea' || st === 'lake' ? 0.58 : 0.62);

  // Sun / moon + stars / clouds
  const sx = W * rng.range(0.2, 0.8), sy = tm === 'sunset' ? hz - H * 0.08 : H * rng.range(0.15, 0.28), sr = M * (tm === 'sunset' ? 0.08 : 0.05);
  if (tm === 'night') {
    for (let i = 0; i < 160; i++) out.push(`<circle cx="${fx(rng.range(0, W))}" cy="${fx(rng.range(0, hz * 0.9))}" r="${fx(M * rng.range(0.0006, 0.0022))}" fill="#FFFFFF" fill-opacity="${fx(rng.range(0.4, 1))}"/>`);
    out.push(`<circle cx="${fx(sx)}" cy="${fx(sy)}" r="${fx(sr * 2.2)}" fill="#FFFFFF" fill-opacity=".06"/><circle cx="${fx(sx)}" cy="${fx(sy)}" r="${fx(sr)}" fill="#F4F1DE"/><circle cx="${fx(sx + sr * 0.3)}" cy="${fx(sy - sr * 0.2)}" r="${fx(sr * 0.18)}" fill="#DDD8C0"/>`);
  } else {
    const sc = tm === 'sunset' ? '#FFE08A' : '#FFF4C2';
    out.push(`<circle cx="${fx(sx)}" cy="${fx(sy)}" r="${fx(sr * 2)}" fill="${sc}" fill-opacity=".25"/><circle cx="${fx(sx)}" cy="${fx(sy)}" r="${fx(sr)}" fill="${sc}"/>`);
    for (let i = 0; i < 4; i++) {
      const cx = rng.range(0, W), cy = rng.range(H * 0.08, hz * 0.6), s = M * rng.range(0.03, 0.06);
      out.push(`<path d="M${fx(cx - s * 2)} ${fx(cy)} Q${fx(cx - s * 2)} ${fx(cy - s * 0.8)} ${fx(cx - s)} ${fx(cy - s * 0.7)} Q${fx(cx - s * 0.6)} ${fx(cy - s * 1.6)} ${fx(cx + s * 0.4)} ${fx(cy - s)} Q${fx(cx + s * 1.6)} ${fx(cy - s * 1.2)} ${fx(cx + s * 1.8)} ${fx(cy)} Z" fill="#FFFFFF" fill-opacity="${tm === 'sunset' ? 0.35 : 0.85}"/>`);
    }
  }

  const ridge = (base, amp, rough, col, sharp = false, n = 14) => {
    const p = [];
    for (let i = 0; i <= n; i++) {
      const x = (i / n) * W * 1.1 - W * 0.05;
      const y = base - amp * (sharp ? (i % 2 ? rng.range(0.6, 1) : rng.range(0, 0.35)) : 0.5 + 0.5 * Math.sin(i * rough + rng.range(0, 0.6)));
      p.push([x, y]);
    }
    const d = sharp ? `M${p.map(([x, y]) => `${fx(x)} ${fx(y)}`).join(' L')}` : smoothPath(p);
    out.push(`<path d="${d} L${fx(W * 1.05)} ${fx(H)} L${fx(-W * 0.05)} ${fx(H)} Z" fill="${col}"/>`);
    return p;
  };
  const tree = (x, y, h, col, kind = 'pine') => {
    if (kind === 'pine') return `<polygon points="${fx(x)},${fx(y - h)} ${fx(x + h * 0.28)},${fx(y - h * 0.35)} ${fx(x + h * 0.16)},${fx(y - h * 0.35)} ${fx(x + h * 0.36)},${fx(y)} ${fx(x - h * 0.36)},${fx(y)} ${fx(x - h * 0.16)},${fx(y - h * 0.35)} ${fx(x - h * 0.28)},${fx(y - h * 0.35)}" fill="${col}"/>`;
    return `<rect x="${fx(x - h * 0.03)}" y="${fx(y - h * 0.4)}" width="${fx(h * 0.06)}" height="${fx(h * 0.4)}" fill="${mix(col, '#3B2A1A', 0.6)}"/><circle cx="${fx(x)}" cy="${fx(y - h * 0.6)}" r="${fx(h * 0.32)}" fill="${col}"/>`;
  };

  if (st === 'mountains' || st === 'winter') {
    const snow = st === 'winter' || rng.chance(0.6);
    const far = ridge(hz - H * 0.05, H * 0.32, 0.9, land[0], true, 9);
    if (snow) far.forEach(([x, y], i) => { if (i % 2 && y < hz - H * 0.22) out.push(`<polygon points="${fx(x)},${fx(y)} ${fx(x + W * 0.035)},${fx(y + H * 0.06)} ${fx(x + W * 0.01)},${fx(y + H * 0.05)} ${fx(x - W * 0.01)},${fx(y + H * 0.07)} ${fx(x - W * 0.035)},${fx(y + H * 0.06)}" fill="${tm === 'night' ? '#AEB8D6' : '#FFFFFF'}"/>`); });
    ridge(hz + H * 0.05, H * 0.2, 1.3, land[1], true, 11);
    ridge(hz + H * 0.17, H * 0.08, 0.7, land[2]);
    for (let i = 0; i < 26; i++) { const x = rng.range(0, W); out.push(tree(x, H * rng.range(0.86, 1.02), H * rng.range(0.08, 0.16), land[3])); }
    if (st === 'winter') for (let i = 0; i < 140; i++) out.push(`<circle cx="${fx(rng.range(0, W))}" cy="${fx(rng.range(0, H))}" r="${fx(M * rng.range(0.001, 0.003))}" fill="#FFFFFF" fill-opacity=".85"/>`);
  } else if (st === 'sea' || st === 'lake') {
    if (st === 'lake') { ridge(hz, H * 0.18, 1.1, land[0], true, 10); ridge(hz + H * 0.01, H * 0.07, 0.8, land[1]); }
    else { ridge(hz, H * 0.06, 0.5, mix(land[1], sky[0], 0.3)); }
    const water = st === 'sea' ? land[0] : land[3];
    out.push(`<rect x="0" y="${fx(hz)}" width="${W}" height="${fx(H - hz)}" fill="${water}"/>`);
    out.push(`<rect x="${fx(sx - sr * 0.8)}" y="${fx(hz)}" width="${fx(sr * 1.6)}" height="${fx((H - hz) * 0.7)}" fill="${tm === 'night' ? '#F4F1DE' : '#FFE9A8'}" fill-opacity=".25"/>`);
    for (let i = 0; i < 26; i++) { const y = hz + (H - hz) * rng.range(0.05, 0.9), x = rng.range(0, W), l = M * rng.range(0.02, 0.07); out.push(`<rect x="${fx(x)}" y="${fx(y)}" width="${fx(l)}" height="${fx(M * 0.002)}" rx="${fx(M * 0.001)}" fill="#FFFFFF" fill-opacity=".35"/>`); }
    if (st === 'sea') {
      out.push(`<path d="M${fx(-W * 0.05)} ${fx(H * 0.88)} Q${fx(W * 0.3)} ${fx(H * 0.8)} ${fx(W * 0.55)} ${fx(H * 0.9)} T${fx(W * 1.05)} ${fx(H * 0.86)} V${fx(H)} H${fx(-W * 0.05)} Z" fill="${land[3]}"/>`);
      const px = W * rng.range(0.1, 0.3), py = H * 0.9;
      out.push(`<path d="M${fx(px)} ${fx(py)} Q${fx(px + W * 0.01)} ${fx(py - H * 0.2)} ${fx(px + W * 0.04)} ${fx(py - H * 0.33)}" fill="none" stroke="${mix('#6B4A2B', tint || '#6B4A2B', 0.3)}" stroke-width="${fx(M * 0.008)}" stroke-linecap="round"/>`);
      for (let k = 0; k < 6; k++) { const a = -2.6 + k * 0.6; out.push(`<path d="M${fx(px + W * 0.04)} ${fx(py - H * 0.33)} q${fx(Math.cos(a) * M * 0.05)} ${fx(Math.sin(a) * M * 0.05 - M * 0.02)} ${fx(Math.cos(a) * M * 0.1)} ${fx(Math.sin(a) * M * 0.1 + M * 0.02)}" fill="none" stroke="${tint ? mix('#2F7A3B', tint, 0.5) : '#2F7A3B'}" stroke-width="${fx(M * 0.012)}" stroke-linecap="round"/>`); }
    } else {
      out.push(`<path d="M${fx(-W * 0.05)} ${fx(H * 0.93)} Q${fx(W * 0.25)} ${fx(H * 0.86)} ${fx(W * 0.5)} ${fx(H * 0.94)} T${fx(W * 1.05)} ${fx(H * 0.9)} V${fx(H)} H${fx(-W * 0.05)} Z" fill="${land[1]}"/>`);
      for (let i = 0; i < 14; i++) out.push(tree(rng.range(0, W * 0.3) + (i % 2 ? W * 0.7 : 0), H * rng.range(0.95, 1.04), H * rng.range(0.15, 0.28), land[2]));
    }
  } else if (st === 'forest' || st === 'hills') {
    ridge(hz - H * 0.04, H * 0.12, 0.8, land[0]);
    ridge(hz + H * 0.06, H * 0.12, 1.1, land[1]);
    ridge(hz + H * 0.18, H * 0.1, 0.9, land[2]);
    const kind = st === 'forest' ? 'pine' : 'round';
    const rows = st === 'forest' ? [[hz + H * 0.02, 0.07, 40, land[1]], [hz + H * 0.14, 0.12, 30, land[2]], [H * 0.98, 0.22, 16, land[3]]] : [[hz + H * 0.12, 0.06, 8, land[2]], [H * 0.95, 0.12, 6, land[3]]];
    rows.forEach(([y, h, n, col]) => { for (let i = 0; i < n; i++) out.push(tree(rng.range(0, W), y + rng.range(-0.02, 0.03) * H, H * h * rng.range(0.7, 1.2), mix(col, '#000000', 0.15), kind)); });
    if (st === 'hills') out.push(`<path d="M${fx(W * 0.5)} ${fx(H)} C${fx(W * 0.48)} ${fx(H * 0.85)} ${fx(W * 0.6)} ${fx(hz + H * 0.15)} ${fx(W * 0.55)} ${fx(hz + H * 0.08)} L${fx(W * 0.57)} ${fx(hz + H * 0.08)} C${fx(W * 0.64)} ${fx(hz + H * 0.15)} ${fx(W * 0.58)} ${fx(H * 0.85)} ${fx(W * 0.62)} ${fx(H)} Z" fill="${mix('#E8D7A8', tint || '#E8D7A8', 0.3)}"/>`);
  } else if (st === 'desert') {
    ridge(hz, H * 0.1, 0.6, land[0]);
    ridge(hz + H * 0.1, H * 0.12, 0.9, land[1]);
    ridge(hz + H * 0.24, H * 0.08, 0.7, land[2]);
    const cactus = (x, y, h, col) => `<rect x="${fx(x - h * 0.07)}" y="${fx(y - h)}" width="${fx(h * 0.14)}" height="${fx(h)}" rx="${fx(h * 0.07)}" fill="${col}"/><path d="M${fx(x - h * 0.07)} ${fx(y - h * 0.45)} H${fx(x - h * 0.25)} V${fx(y - h * 0.75)}" fill="none" stroke="${col}" stroke-width="${fx(h * 0.1)}" stroke-linecap="round" stroke-linejoin="round"/><path d="M${fx(x + h * 0.07)} ${fx(y - h * 0.55)} H${fx(x + h * 0.22)} V${fx(y - h * 0.85)}" fill="none" stroke="${col}" stroke-width="${fx(h * 0.1)}" stroke-linecap="round" stroke-linejoin="round"/>`;
    const cc = tint ? mix('#3F7D4E', tint, 0.5) : '#3F7D4E';
    for (let i = 0; i < 5; i++) out.push(cactus(rng.range(0.05, 0.95) * W, H * rng.range(0.9, 0.99), H * rng.range(0.1, 0.22), cc));
    out.push(`<path d="M0 ${fx(H * 0.96)} Q${fx(W * 0.5)} ${fx(H * 0.9)} ${W} ${fx(H * 0.97)} V${H} H0 Z" fill="${land[3]}"/>`);
  } else {
    // city skyline, three depths with lit windows
    [[hz - H * 0.02, 0.25, land[0], 0.5], [hz + H * 0.08, 0.32, land[1], 0.75], [H * 0.98, 0.4, land[2], 1]].forEach(([base, maxH, col, k]) => {
      let x = -W * 0.02;
      while (x < W) {
        const bw = W * rng.range(0.035, 0.08), bh = H * rng.range(0.25, 1) * maxH;
        out.push(`<rect x="${fx(x)}" y="${fx(base - bh)}" width="${fx(bw)}" height="${fx(bh + H)}" fill="${col}"/>`);
        if (rng.chance(0.25)) out.push(`<rect x="${fx(x + bw * 0.45)}" y="${fx(base - bh - H * 0.04)}" width="${fx(bw * 0.1)}" height="${fx(H * 0.04)}" fill="${col}"/>`);
        if (k === 1 || tm === 'night') {
          const wc = tm === 'night' ? '#FFD66B' : mix(col, '#FFFFFF', 0.35);
          for (let wy = base - bh + H * 0.02; wy < Math.min(base, H) - H * 0.02; wy += H * 0.028) for (let wx = x + bw * 0.15; wx < x + bw * 0.85; wx += bw * 0.24) if (rng.chance(tm === 'night' ? 0.45 : 0.7)) out.push(`<rect x="${fx(wx)}" y="${fx(wy)}" width="${fx(bw * 0.12)}" height="${fx(H * 0.012)}" fill="${wc}" fill-opacity="${tm === 'night' ? 0.9 : 0.5}"/>`);
        }
        x += bw + W * rng.range(0, 0.008);
      }
    });
  }
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}"><defs>${defs.join('')}</defs><g id="Scene">${out.join('')}</g></svg>`;
  return { svg, style: st, info: `${st} · ${tm}`, sceneTime: tm };
}
