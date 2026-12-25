import * as d3 from 'd3-geo';
import { feature, mesh } from 'topojson-client';
import world from 'world-atlas/countries-50m.json';
import { U } from './core';
/* eslint-disable no-mixed-operators, no-loop-func, no-sequences, no-unused-expressions */

// Map Creator: vector world maps — 6 projections, flat / dotted / outline /
// neon styles, highlighted countries, city markers, curved great-circle
// routes, labels. Export SVG, PNG (up to 8K) and animated video (spinning
// globe or routes drawing themselves).
const CITIES = { Dhaka: [90.41, 23.81], Chittagong: [91.78, 22.36], Sylhet: [91.87, 24.89], Kolkata: [88.36, 22.57], Delhi: [77.21, 28.61], Mumbai: [72.88, 19.08], Karachi: [67.01, 24.86], Kathmandu: [85.32, 27.72], Colombo: [79.86, 6.93], Dubai: [55.27, 25.2], Riyadh: [46.68, 24.71], Makkah: [39.83, 21.42], Doha: [51.53, 25.29], Istanbul: [28.98, 41.01], Tehran: [51.39, 35.69], Cairo: [31.24, 30.04], Lagos: [3.38, 6.52], Nairobi: [36.82, -1.29], Johannesburg: [28.05, -26.2], 'Cape Town': [18.42, -33.92], London: [-0.13, 51.51], Paris: [2.35, 48.86], Berlin: [13.4, 52.52], Madrid: [-3.7, 40.42], Rome: [12.5, 41.9], Amsterdam: [4.9, 52.37], Moscow: [37.62, 55.76], Stockholm: [18.07, 59.33], 'New York': [-74.01, 40.71], 'Los Angeles': [-118.24, 34.05], Chicago: [-87.63, 41.88], Toronto: [-79.38, 43.65], Vancouver: [-123.12, 49.28], 'Mexico City': [-99.13, 19.43], 'São Paulo': [-46.63, -23.55], 'Rio de Janeiro': [-43.17, -22.91], 'Buenos Aires': [-58.38, -34.6], Lima: [-77.04, -12.05], Bogotá: [-74.07, 4.71], Tokyo: [139.69, 35.69], Seoul: [126.98, 37.57], Beijing: [116.41, 39.9], Shanghai: [121.47, 31.23], 'Hong Kong': [114.17, 22.32], Singapore: [103.82, 1.35], 'Kuala Lumpur': [101.69, 3.14], Bangkok: [100.5, 13.76], Jakarta: [106.85, -6.21], Manila: [120.98, 14.6], Sydney: [151.21, -33.87], Melbourne: [144.96, -37.81], Auckland: [174.76, -36.85], Honolulu: [-157.86, 21.31], Reykjavik: [-21.94, 64.15] };
const STYLES = {
  flat: { ocean: '#dbeafe', land: '#10b981', border: '#ffffff', hl: '#f59e0b', mark: '#e11d48', route: '#0f172a' },
  dotted: { ocean: '#0b1220', land: '#38bdf8', border: '#0b1220', hl: '#f472b6', mark: '#fde047', route: '#fde047' },
  outline: { ocean: '#ffffff', land: '#ffffff', border: '#111827', hl: '#fde68a', mark: '#dc2626', route: '#dc2626' },
  neon: { ocean: '#05010f', land: '#14002b', border: '#c026d3', hl: '#22d3ee', mark: '#facc15', route: '#22d3ee' },
};
const PROJ = { equalEarth: 'Equal Earth', naturalEarth1: 'Natural Earth', mercator: 'Mercator', equirectangular: 'Equirectangular', orthographic: 'Globe (orthographic)', azimuthalEqualArea: 'Azimuthal' };

export function mount(root) {
  const countries = feature(world, world.objects.countries).features;
  const land = feature(world, world.objects.land);
  const borders = mesh(world, world.objects.countries, (a, b) => a !== b);
  const names = countries.map((c) => c.properties.name).sort();
  root.innerHTML = `<div class="split"><div class="card col ctrls">
    <label>Projection<select data-k="proj">${Object.entries(PROJ).map(([k, v]) => `<option value="${k}">${v}</option>`).join('')}</select></label>
    <label>Style<select data-k="style"><option value="flat">Flat</option><option value="dotted">Dotted</option><option value="outline">Outline</option><option value="neon">Neon glow</option></select></label>
    <div class="row cols"><label>Ocean<input type="color" data-k="ocean"></label><label>Land<input type="color" data-k="land"></label><label>Border<input type="color" data-k="border"></label><label>Highlight<input type="color" data-k="hl"></label><label>Marker<input type="color" data-k="mark"></label><label>Route<input type="color" data-k="route"></label></div>
    ${U.range('rot', 'Centre longitude', -180, 180, 1, 0)}${U.range('tilt', 'Globe tilt', -60, 60, 1, -15)}${U.range('dot', 'Dot spacing', 3, 20, 0.5, 7)}
    <div class="row"><label class="chk"><input type="checkbox" data-k="grat" checked> Graticule</label><label class="chk"><input type="checkbox" data-k="labels" checked> Labels</label><label class="chk"><input type="checkbox" data-k="noAnt"> Hide Antarctica</label></div>
    <label>Highlight countries (comma separated)<input data-k="hlc" list="sf-countries" value="Bangladesh"></label><datalist id="sf-countries">${names.map((n) => `<option value="${U.esc(n)}">`).join('')}</datalist>
    <label>Markers — city name, or "Name, lat, lon" per line<textarea data-k="marks">Dhaka\nLondon\nNew York\nTokyo</textarea></label>
    <label>Routes — "From > To" per line<textarea data-k="routes">Dhaka > London\nDhaka > New York\nDhaka > Tokyo</textarea></label>
    <label>Size<select data-k="size"><option value="1920x1080">1920×1080</option><option value="3840x2160">3840×2160 (4K)</option><option value="6000x3375">6000×3375</option><option value="7680x4320">7680×4320 (8K)</option><option value="2000x2000">2000×2000</option><option value="1080x1920">1080×1920</option></select></label>
    <div class="row"><button data-a="svg">SVG</button><button data-a="png">PNG</button><button class="sec" data-a="jpg">JPG</button></div>
    <div class="row"><label>Video<select data-k="anim"><option value="routes">Routes draw</option><option value="spin">Globe spin 360°</option></select></label><label>Length<select data-k="len"><option>4</option><option selected>6</option><option>10</option></select></label><button class="sec" data-a="vid">● Video</button></div>
    <div class="progress"><div></div></div><div class="small muted st">${names.length} countries · ${Object.keys(CITIES).length} built-in cities</div></div>
    <div class="preview" style="padding:0;overflow:hidden"><canvas style="width:100%;height:auto;max-height:none;display:block"></canvas></div></div>`;
  const ctr = U.$('.ctrls', root); U.bindShow(ctr);
  const cv = U.$('canvas', root);
  const setStyle = () => { const s = STYLES[U.vals(ctr).style]; Object.entries(s).forEach(([k, c]) => { U.$(`[data-k="${k}"]`, ctr).value = c; }); };
  setStyle();

  const parsePts = (v) => v.marks.split('\n').map((l) => l.trim()).filter(Boolean).map((l) => {
    const p = l.split(',').map((x) => x.trim()); if (p.length >= 3 && !isNaN(+p[1])) return { name: p[0], c: [+p[2], +p[1]] };
    const k = Object.keys(CITIES).find((n) => n.toLowerCase() === l.toLowerCase()); return k ? { name: k, c: CITIES[k] } : null;
  }).filter(Boolean);
  const lookup = (name, pts) => { const n = name.trim().toLowerCase(); const p = pts.find((x) => x.name.toLowerCase() === n); if (p) return p.c; const k = Object.keys(CITIES).find((x) => x.toLowerCase() === n); return k ? CITIES[k] : null; };
  const projFor = (v, W, H, rot) => {
    const p = d3[`geo${v.proj[0].toUpperCase()}${v.proj.slice(1)}`]();
    if (v.proj === 'orthographic') p.rotate([-(rot ?? v.rot), -v.tilt]); else p.rotate([-(rot ?? v.rot), 0]);
    const fitObj = v.proj === 'orthographic' ? { type: 'Sphere' } : (v.noAnt ? { type: 'FeatureCollection', features: countries.filter((c) => c.properties.name !== 'Antarctica') } : { type: 'Sphere' });
    p.fitExtent([[W * 0.04, H * 0.05], [W * 0.96, H * 0.95]], fitObj);
    if (v.proj === 'mercator' && !v.noAnt) p.fitExtent([[W * 0.04, H * 0.05], [W * 0.96, H * 0.95]], { type: 'FeatureCollection', features: countries.filter((c) => c.properties.name !== 'Antarctica') });
    return p;
  };
  const scene = (v, W, H, rot) => {
    const proj = projFor(v, W, H, rot); const hls = new Set(v.hlc.split(',').map((s) => s.trim().toLowerCase()).filter(Boolean));
    const feats = v.noAnt ? countries.filter((c) => c.properties.name !== 'Antarctica') : countries;
    const pts = parsePts(v); const routes = v.routes.split('\n').map((l) => l.split('>')).filter((a) => a.length === 2).map(([a, b]) => [lookup(a, pts), lookup(b, pts)]).filter((r) => r[0] && r[1]);
    return { proj, hls, feats, pts, routes, k: Math.max(W, H) / 1920 };
  };
  // Draw with any d3 "context" (canvas 2D). routeP 0..1 controls route drawing.
  const drawCanvas = (x, W, H, v, rot, routeP = 1) => {
    const S = scene(v, W, H, rot); const path = d3.geoPath(S.proj, x); const k = S.k;
    x.fillStyle = v.ocean; x.fillRect(0, 0, W, H);
    if (v.proj === 'orthographic') { x.beginPath(); path({ type: 'Sphere' }); x.fillStyle = v.ocean; x.fill(); x.strokeStyle = v.style === 'dotted' ? v.land : v.border; x.globalAlpha = v.style === 'dotted' ? 0.35 : 1; x.lineWidth = 1.5 * k; x.stroke(); x.globalAlpha = 1; }
    if (v.grat) { x.beginPath(); path(d3.geoGraticule10()); x.strokeStyle = v.border; x.globalAlpha = 0.18; x.lineWidth = 0.8 * k; x.stroke(); x.globalAlpha = 1; }
    if (v.style === 'dotted') {
      const m = U.canvas(W, H); const mx = m.getContext('2d'); const mp = d3.geoPath(S.proj, mx);
      mx.fillStyle = '#f00'; S.feats.forEach((f) => { mx.beginPath(); mp(f); mx.fill(); });
      mx.fillStyle = '#0f0'; S.feats.filter((f) => S.hls.has(f.properties.name.toLowerCase())).forEach((f) => { mx.beginPath(); mp(f); mx.fill(); });
      const d = mx.getImageData(0, 0, W, H).data; const s = v.dot * k; const r = s * 0.36;
      for (let yy = s / 2; yy < H; yy += s) for (let xx = s / 2; xx < W; xx += s) { const i = (Math.floor(yy) * W + Math.floor(xx)) * 4; if (d[i + 3] > 100) { x.fillStyle = d[i + 1] > 128 ? v.hl : v.land; x.beginPath(); x.arc(xx, yy, r, 0, 7); x.fill(); } }
    } else {
      if (v.style === 'neon') { x.shadowColor = v.border; x.shadowBlur = 12 * k; }
      S.feats.forEach((f) => { x.beginPath(); path(f); x.fillStyle = S.hls.has(f.properties.name.toLowerCase()) ? v.hl : v.land; x.fill(); });
      x.beginPath(); path(borders); x.strokeStyle = v.border; x.lineWidth = (v.style === 'outline' ? 1.2 : 0.7) * k; x.stroke();
      if (v.style === 'outline' || v.style === 'neon') { x.beginPath(); path(land); x.lineWidth = 1.6 * k; x.stroke(); }
      x.shadowBlur = 0;
    }
    S.routes.forEach(([a, b]) => {
      if (routeP <= 0) return;
      const interp = d3.geoInterpolate(a, b); const m = Math.max(2, Math.round(80 * routeP)); const line = { type: 'LineString', coordinates: Array.from({ length: m }, (_, i) => interp((i / (m - 1)) * routeP)) };
      x.beginPath(); path(line); x.strokeStyle = v.route; x.lineWidth = 2.4 * k; x.setLineDash([8 * k, 6 * k]); x.stroke(); x.setLineDash([]);
    });
    S.pts.forEach((p) => {
      const xy = S.proj(p.c); if (!xy) return; if (v.proj === 'orthographic' && d3.geoDistance(p.c, [rot ?? v.rot, v.tilt]) > Math.PI / 2) return;
      x.beginPath(); x.arc(xy[0], xy[1], 6 * k, 0, 7); x.fillStyle = v.mark; x.fill(); x.lineWidth = 2 * k; x.strokeStyle = '#fff'; x.stroke();
      if (v.labels) { x.font = `600 ${Math.round(18 * k)}px Inter,system-ui,sans-serif`; x.lineWidth = 4 * k; x.strokeStyle = v.ocean; x.strokeText(p.name, xy[0] + 10 * k, xy[1] - 8 * k); x.fillStyle = v.style === 'outline' || v.style === 'flat' ? '#111827' : '#fff'; x.fillText(p.name, xy[0] + 10 * k, xy[1] - 8 * k); }
    });
  };
  const svgString = (v, W, H) => {
    const S = scene(v, W, H); const path = d3.geoPath(S.proj); const k = S.k; let out = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}"><rect width="100%" height="100%" fill="${v.ocean}"/>`;
    if (v.proj === 'orthographic') out += `<path d="${path({ type: 'Sphere' })}" fill="${v.ocean}" stroke="${v.border}" stroke-width="${1.5 * k}"/>`;
    if (v.grat) out += `<path d="${path(d3.geoGraticule10())}" fill="none" stroke="${v.border}" stroke-opacity=".18" stroke-width="${0.8 * k}"/>`;
    if (v.style === 'dotted') {
      const m = U.canvas(W, H); const mx = m.getContext('2d'); const mp = d3.geoPath(S.proj, mx); mx.fillStyle = '#f00'; S.feats.forEach((f) => { mx.beginPath(); mp(f); mx.fill(); });
      mx.fillStyle = '#0f0'; S.feats.filter((f) => S.hls.has(f.properties.name.toLowerCase())).forEach((f) => { mx.beginPath(); mp(f); mx.fill(); });
      const d = mx.getImageData(0, 0, W, H).data; const s = v.dot * k; const r = (s * 0.36).toFixed(2); let a = ''; let b = '';
      for (let yy = s / 2; yy < H; yy += s) for (let xx = s / 2; xx < W; xx += s) { const i = (Math.floor(yy) * W + Math.floor(xx)) * 4; if (d[i + 3] > 100) { const c = `<circle cx="${xx.toFixed(1)}" cy="${yy.toFixed(1)}" r="${r}"/>`; if (d[i + 1] > 128) b += c; else a += c; } }
      out += `<g fill="${v.land}">${a}</g><g fill="${v.hl}">${b}</g>`;
    } else {
      out += `<g stroke="none">${S.feats.map((f) => `<path d="${path(f) || ''}" fill="${S.hls.has(f.properties.name.toLowerCase()) ? v.hl : v.land}"><title>${U.esc(f.properties.name)}</title></path>`).join('')}</g>`;
      out += `<path d="${path(borders)}" fill="none" stroke="${v.border}" stroke-width="${(v.style === 'outline' ? 1.2 : 0.7) * k}"/>`;
    }
    S.routes.forEach(([a, b]) => { const interp = d3.geoInterpolate(a, b); out += `<path d="${path({ type: 'LineString', coordinates: Array.from({ length: 80 }, (_, i) => interp(i / 79)) })}" fill="none" stroke="${v.route}" stroke-width="${2.4 * k}" stroke-dasharray="${8 * k} ${6 * k}"/>`; });
    S.pts.forEach((p) => { const xy = S.proj(p.c); if (!xy) return; out += `<circle cx="${xy[0].toFixed(1)}" cy="${xy[1].toFixed(1)}" r="${6 * k}" fill="${v.mark}" stroke="#fff" stroke-width="${2 * k}"/>`; if (v.labels) out += `<text x="${(xy[0] + 10 * k).toFixed(1)}" y="${(xy[1] - 8 * k).toFixed(1)}" font-family="Inter,Arial,sans-serif" font-weight="600" font-size="${18 * k}" fill="${v.style === 'outline' || v.style === 'flat' ? '#111827' : '#fff'}" stroke="${v.ocean}" stroke-width="${4 * k}" paint-order="stroke">${U.esc(p.name)}</text>`; });
    return `${out}</svg>`;
  };
  const size = () => U.vals(ctr).size.split('x').map(Number);
  const preview = U.debounce(() => { const v = U.vals(ctr); const [W, H] = size(); const s = Math.min(1, 1200 / Math.max(W, H)); cv.width = Math.round(W * s); cv.height = Math.round(H * s); try { drawCanvas(cv.getContext('2d'), cv.width, cv.height, v); } catch (e) { U.$('.st', root).textContent = e.message; } }, 120);
  ctr.addEventListener('input', (e) => { if (e.target.dataset.k === 'style') setStyle(); preview(); });
  preview();
  U.$('[data-a="svg"]', root).onclick = () => { const [W, H] = size(); U.download(new Blob([svgString(U.vals(ctr), W, H)], { type: 'image/svg+xml' }), `map_${W}x${H}.svg`); };
  const still = async (type) => { const [W, H] = size(); const c = U.canvas(W, H); drawCanvas(c.getContext('2d'), W, H, U.vals(ctr)); U.download(await U.canvasBlob(c, type, 0.95), `map_${W}x${H}.${type === 'image/png' ? 'png' : 'jpg'}`); };
  U.$('[data-a="png"]', root).onclick = () => still('image/png');
  U.$('[data-a="jpg"]', root).onclick = () => still('image/jpeg');
  U.$('[data-a="vid"]', root).onclick = async (e) => {
    const v = U.vals(ctr); let [W, H] = size(); if (W * H > 3840 * 2160) { W = 3840; H = 2160; }
    const dur = +v.len; e.target.disabled = true; const c = U.canvas(W, H); const x = c.getContext('2d'); const bar = U.$('.progress div', root);
    try {
      const r = await U.record(c, { fps: 30, dur, draw: (t) => { const p = t / dur; if (v.anim === 'spin') drawCanvas(x, W, H, { ...v, proj: 'orthographic' }, v.rot + p * 360); else drawCanvas(x, W, H, v, undefined, Math.min(1, p / 0.8)); }, onProgress: (p) => { bar.style.width = `${p * 100}%`; } });
      U.download(r.blob, `map_${v.anim}.${r.ext}`);
    } catch (err) { U.toast(err.message); }
    e.target.disabled = false; bar.style.width = '0';
  };
}
