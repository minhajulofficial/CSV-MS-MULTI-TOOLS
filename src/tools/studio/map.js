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

function mountWorld(root) {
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

// ═══════════════════ Street & 3D map (MapLibre + OpenFreeMap) ═══════════════════
const OFM = { Liberty: 'https://tiles.openfreemap.org/styles/liberty', Bright: 'https://tiles.openfreemap.org/styles/bright', Positron: 'https://tiles.openfreemap.org/styles/positron' };
const ease = (x) => (x < 0.5 ? 4 * x * x * x : 1 - (-2 * x + 2) ** 3 / 2);
const ANIMS = ['None', 'Fade', 'Pop', 'Zoom', 'Slide', 'Draw / wipe'];
async function mountStreet(root) {
  root.innerHTML = '<div class="small muted" style="padding:30px;text-align:center">Loading street map engine…</div>';
  const [{ default: maplibregl }] = await Promise.all([import('maplibre-gl'), import('maplibre-gl/dist/maplibre-gl.css')]);
  let ann = []; let hist = []; let fut = []; let tool = 'pan'; let draft = null; let keys = []; let dur = 8; let tNow = 0; let playing = false; let raf = 0; let selA = -1;
  root.innerHTML = `<div class="split" style="grid-template-columns:340px minmax(0,1fr)"><div>
    <div class="card col"><h3>🔎 Search</h3><div class="row"><input class="q" placeholder="City, landmark or lat, lon" style="flex:1"><button data-a="search">Go</button></div><div class="hits small col" style="gap:2px"></div></div>
    <div class="card col cam"><h3>🗺 Style & camera</h3>
      <div class="row"><label style="flex:1">Style<select data-m="style">${Object.keys(OFM).map((k) => `<option>${k}</option>`).join('')}</select></label><label>Format<select data-m="aspect"><option value="16/9">16:9</option><option value="9/16">9:16</option><option value="1/1">1:1</option><option value="4/5">4:5</option></select></label></div>
      <div class="row"><label style="flex:1">Zoom <b class="zv"></b><input type="range" data-m="zoom" min="1" max="20" step="0.1"></label><label style="flex:1">Pitch <b class="pv"></b><input type="range" data-m="pitch" min="0" max="85" step="1"></label><label style="flex:1">Bearing <b class="bv"></b><input type="range" data-m="bearing" min="-180" max="180" step="1"></label></div>
      <div class="row"><label class="chk"><input type="checkbox" data-m="roads" checked> Roads</label><label class="chk"><input type="checkbox" data-m="water" checked> Water</label><label class="chk"><input type="checkbox" data-m="labels" checked> Labels</label><label class="chk"><input type="checkbox" data-m="buildings" checked> 3D buildings</label><label class="chk"><input type="checkbox" data-m="terrain"> Terrain</label></div>
      <div class="row"><label>Land<input type="color" data-c="land" value="#f2efe9"></label><label>Water<input type="color" data-c="water" value="#a8d5f2"></label><label>Roads<input type="color" data-c="road" value="#ffffff"></label><label>Buildings<input type="color" data-c="building" value="#d9d0c3"></label><label class="chk"><input type="checkbox" data-m="recolor"> Apply palette</label></div>
      <div class="row"><button class="sec small" data-pal="#0b1220,#1d4ed8,#334155,#1e293b">Dark</button><button class="sec small" data-pal="#f8fafc,#bfdbfe,#ffffff,#e2e8f0">Minimal</button><button class="sec small" data-pal="#fef3c7,#7dd3fc,#fde68a,#fcd34d">Warm</button><button class="sec small" data-pal="#ecfdf5,#6ee7b7,#ffffff,#a7f3d0">Mint</button><button class="sec small" data-pal="#111111,#333333,#ff2e88,#222222">Neon</button></div></div>
    <div class="card col"><h3>📍 Annotations</h3>
      <div class="row tools">${[['pan', '✋ Pan'], ['pin', '📍 Pin'], ['route', '〰 Route'], ['circle', '◯ Circle'], ['text', '🅣 Callout'], ['arrow', '➜ Arrow']].map(([k, n]) => `<button class="${k === 'pan' ? '' : 'sec'} small" data-t="${k}">${n}</button>`).join('')}</div>
      <div class="row"><label>Colour<input type="color" class="acol" value="#e11d48"></label><label style="flex:1">Label<input class="alab" placeholder="optional text"></label><label>Size<input type="number" class="asz" value="14" min="6" max="60" style="width:60px"></label></div>
      <div class="small muted">Route: click points, double-click to finish. Circle: click centre (radius in km below). Arrow: click start then end.</div>
      <div class="row"><label>Circle radius km<input type="number" class="arad" value="2" step="0.1" style="width:70px"></label><label class="chk"><input type="checkbox" class="adash"> Dashed lines</label><button class="sec small" data-a="undo">↶</button><button class="sec small" data-a="redo">↷</button><button class="sec small" data-a="clearA">Clear</button></div>
      <div class="alist small col" style="gap:4px;max-height:200px;overflow:auto"></div></div>
    <div class="card col"><h3>🎬 Timeline</h3>
      <div class="row"><label>Length (s)<input type="number" class="dur" value="8" min="1" max="120" style="width:64px"></label><button class="sec small" data-a="addKey">+ Camera keyframe @ <span class="tk">0.0</span>s</button><button class="sec small" data-a="clrKeys">Clear keys</button></div>
      <input type="range" class="scrub" min="0" max="1000" value="0"><div class="keys small muted"></div>
      <div class="row"><button data-a="play">▶ Play</button><label>Video<select class="vsize"><option value="1920">1080p</option><option value="1280">720p</option><option value="3840">4K</option></select></label><label>FPS<select class="vfps"><option>30</option><option>60</option></select></label><button data-a="vid">● MP4</button></div>
      <div class="row"><label>Image px (long side)<select class="isize"><option>2000</option><option selected>4000</option><option>6000</option></select></label><button class="sec" data-a="png">PNG</button><button class="sec" data-a="jpg">JPG</button></div>
      <div class="progress"><div></div></div><div class="small muted st">Map data © OpenStreetMap contributors · tiles by OpenFreeMap</div></div>
  </div><div style="position:sticky;top:70px"><div class="mapbox" style="width:100%;aspect-ratio:16/9;border-radius:16px;overflow:hidden;border:1px solid var(--sf-line)"></div></div></div>`;
  const $ = (s) => U.$(s, root); const st = $('.st'); const bar = $('.progress div'); const box = $('.mapbox');
  const map = new maplibregl.Map({ container: box, style: OFM.Liberty, center: [90.4125, 23.8103], zoom: 13, pitch: 50, bearing: -15, canvasContextAttributes: { preserveDrawingBuffer: true, antialias: true }, attributionControl: { compact: true } });
  map.addControl(new maplibregl.NavigationControl({ visualizePitch: true }), 'top-right');
  const M = () => Object.fromEntries(U.$$('[data-m]', root).map((el) => [el.dataset.m, el.type === 'checkbox' ? el.checked : el.value]));
  const syncCamUI = () => { $('[data-m="zoom"]').value = map.getZoom().toFixed(1); $('[data-m="pitch"]').value = Math.round(map.getPitch()); $('[data-m="bearing"]').value = Math.round(map.getBearing()); $('.zv').textContent = map.getZoom().toFixed(1); $('.pv').textContent = Math.round(map.getPitch()); $('.bv').textContent = Math.round(map.getBearing()); };
  map.on('move', syncCamUI);
  const layersMatching = (re, types) => (map.getStyle()?.layers || []).filter((l) => re.test(l.id) && (!types || types.includes(l.type)));
  function applyStyle() { const v = M(); const vis = (ls, on) => ls.forEach((l) => map.setLayoutProperty(l.id, 'visibility', on ? 'visible' : 'none'));
    vis(layersMatching(/road|highway|transportation|bridge|tunnel|railway|aeroway/i), v.roads); vis(layersMatching(/water|ocean|river|lake/i), v.water); vis(layersMatching(/label|place|poi|name|housenum/i, ['symbol']), v.labels); vis(layersMatching(/building.?3d|building-3d|extrusion/i), v.buildings);
    if (v.recolor) { const c = Object.fromEntries(U.$$('[data-c]', root).map((el) => [el.dataset.c, el.value])); layersMatching(/background/i, ['background']).forEach((l) => map.setPaintProperty(l.id, 'background-color', c.land)); layersMatching(/landcover|landuse|park/i, ['fill']).forEach((l) => map.setPaintProperty(l.id, 'fill-color', c.land));
      layersMatching(/water/i, ['fill']).forEach((l) => map.setPaintProperty(l.id, 'fill-color', c.water)); layersMatching(/road|highway|transportation/i, ['line']).forEach((l) => map.setPaintProperty(l.id, 'line-color', c.road)); layersMatching(/building/i, ['fill']).forEach((l) => map.setPaintProperty(l.id, 'fill-color', c.building)); layersMatching(/building/i, ['fill-extrusion']).forEach((l) => map.setPaintProperty(l.id, 'fill-extrusion-color', c.building)); }
    if (v.terrain) { if (!map.getSource('dem')) map.addSource('dem', { type: 'raster-dem', url: 'https://demotiles.maplibre.org/terrain-tiles/tiles.json', tileSize: 256 }); map.setTerrain({ source: 'dem', exaggeration: 1.4 }); } else if (map.getTerrain && map.getTerrain()) map.setTerrain(null);
    ensureAnnLayers(); }
  // annotations as GeoJSON
  const circlePoly = (c, km) => { const pts = []; for (let i = 0; i <= 64; i += 1) { const a = (i / 64) * Math.PI * 2; const dx = (km / (111.32 * Math.cos((c[1] * Math.PI) / 180))) * Math.cos(a); const dy = (km / 110.57) * Math.sin(a); pts.push([c[0] + dx, c[1] + dy]); } return [pts]; };
  const arrowHead = (a, b) => { const p1 = map.project(a); const p2 = map.project(b); const ang = Math.atan2(p2.y - p1.y, p2.x - p1.x); const L = 18; const q = (d) => map.unproject([p2.x - L * Math.cos(ang + d), p2.y - L * Math.sin(ang + d)]).toArray(); return [[b, q(0.45), q(-0.45), b]]; };
  const animState = (A2, t) => { if (!A2.anim || A2.anim === 'None') return { op: 1, sc: 1, prog: 1, dx: 0 }; const p = ease(Math.max(0, Math.min(1, (t - A2.start) / Math.max(0.05, A2.len)))); return { op: A2.anim === 'Draw / wipe' ? (p > 0 ? 1 : 0) : p, sc: A2.anim === 'Pop' ? (p < 1 ? Math.max(0, 1 + Math.sin(p * Math.PI) * 0.3) * p : 1) : A2.anim === 'Zoom' ? 2 - p : 1, prog: A2.anim === 'Draw / wipe' ? p : 1, dx: A2.anim === 'Slide' ? (1 - p) * -0.004 : 0 }; };
  function features(t = null) { const pts = []; const lines = []; const polys = [];
    ann.forEach((A2, i) => { const s = t == null ? { op: 1, sc: 1, prog: 1, dx: 0 } : animState(A2, t); const props = { i, color: A2.color, label: A2.label || '', size: A2.size, op: s.op, sc: s.sc, dash: A2.dash ? 1 : 0, sel: i === selA ? 1 : 0 }; const sh = (c) => [c[0] + s.dx, c[1]];
      if (A2.type === 'pin' || A2.type === 'text') pts.push({ type: 'Feature', properties: { ...props, kind: A2.type }, geometry: { type: 'Point', coordinates: sh(A2.coords[0]) } });
      if (A2.type === 'route' || A2.type === 'arrow') { let cs = A2.coords.map(sh); if (s.prog < 1 && cs.length > 1) { const seg = []; let tot = 0; for (let k = 1; k < cs.length; k += 1) { const d = Math.hypot(cs[k][0] - cs[k - 1][0], cs[k][1] - cs[k - 1][1]); seg.push(d); tot += d; } let left = tot * s.prog; const out = [cs[0]]; for (let k = 1; k < cs.length && left > 0; k += 1) { if (seg[k - 1] <= left) { out.push(cs[k]); left -= seg[k - 1]; } else { const f2 = left / seg[k - 1]; out.push([cs[k - 1][0] + (cs[k][0] - cs[k - 1][0]) * f2, cs[k - 1][1] + (cs[k][1] - cs[k - 1][1]) * f2]); left = 0; } } cs = out; }
        if (cs.length > 1) lines.push({ type: 'Feature', properties: props, geometry: { type: 'LineString', coordinates: cs } }); if (A2.type === 'arrow' && s.prog >= 1 && cs.length > 1) polys.push({ type: 'Feature', properties: { ...props, fillop: 1 }, geometry: { type: 'Polygon', coordinates: arrowHead(cs[cs.length - 2], cs[cs.length - 1]) } });
        if (A2.label && cs.length) pts.push({ type: 'Feature', properties: { ...props, kind: 'label' }, geometry: { type: 'Point', coordinates: cs[cs.length - 1] } }); }
      if (A2.type === 'circle') { polys.push({ type: 'Feature', properties: { ...props, fillop: 0.22 }, geometry: { type: 'Polygon', coordinates: circlePoly(sh(A2.coords[0]), A2.km * s.sc) } }); if (A2.label) pts.push({ type: 'Feature', properties: { ...props, kind: 'label' }, geometry: { type: 'Point', coordinates: sh(A2.coords[0]) } }); } });
    if (draft && draft.coords.length) lines.push({ type: 'Feature', properties: { color: '#2563eb', op: 0.8, size: 14, dash: 1 }, geometry: { type: 'LineString', coordinates: draft.coords.length > 1 ? draft.coords : [draft.coords[0], draft.coords[0]] } });
    const fc = (f) => ({ type: 'FeatureCollection', features: f }); return { pts: fc(pts), lines: fc(lines), polys: fc(polys) }; }
  function ensureAnnLayers() { if (!map.isStyleLoaded()) return; const f = features(); ['pts', 'lines', 'polys'].forEach((k) => { if (!map.getSource(`ann-${k}`)) map.addSource(`ann-${k}`, { type: 'geojson', data: f[k] }); });
    if (!map.getLayer('ann-poly-fill')) map.addLayer({ id: 'ann-poly-fill', type: 'fill', source: 'ann-polys', paint: { 'fill-color': ['get', 'color'], 'fill-opacity': ['*', ['get', 'op'], ['get', 'fillop']] } });
    if (!map.getLayer('ann-poly-line')) map.addLayer({ id: 'ann-poly-line', type: 'line', source: 'ann-polys', paint: { 'line-color': ['get', 'color'], 'line-width': 2.5, 'line-opacity': ['get', 'op'] } });
    if (!map.getLayer('ann-line')) map.addLayer({ id: 'ann-line', type: 'line', source: 'ann-lines', layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': ['get', 'color'], 'line-width': ['/', ['get', 'size'], 3], 'line-opacity': ['get', 'op'] } });
    if (!map.getLayer('ann-line-dash')) map.addLayer({ id: 'ann-line-dash', type: 'line', source: 'ann-lines', filter: ['==', ['get', 'dash'], 1], paint: { 'line-color': '#ffffff', 'line-width': ['/', ['get', 'size'], 6], 'line-dasharray': [1, 2], 'line-opacity': ['get', 'op'] } });
    if (!map.getLayer('ann-pin')) map.addLayer({ id: 'ann-pin', type: 'circle', source: 'ann-pts', filter: ['==', ['get', 'kind'], 'pin'], paint: { 'circle-color': ['get', 'color'], 'circle-radius': ['*', ['/', ['get', 'size'], 1.6], ['get', 'sc']], 'circle-stroke-color': '#ffffff', 'circle-stroke-width': ['+', 2, ['*', 2, ['get', 'sel']]], 'circle-opacity': ['get', 'op'], 'circle-stroke-opacity': ['get', 'op'] } });
    if (!map.getLayer('ann-text')) map.addLayer({ id: 'ann-text', type: 'symbol', source: 'ann-pts', layout: { 'text-field': ['get', 'label'], 'text-size': ['*', ['get', 'size'], ['get', 'sc']], 'text-offset': ['case', ['==', ['get', 'kind'], 'text'], ['literal', [0, 0]], ['literal', [0, -1.4]]], 'text-anchor': 'center', 'text-allow-overlap': true, 'text-font': ['Noto Sans Bold'] }, paint: { 'text-color': ['case', ['==', ['get', 'kind'], 'text'], '#ffffff', '#111111'], 'text-halo-color': ['case', ['==', ['get', 'kind'], 'text'], ['get', 'color'], '#ffffff'], 'text-halo-width': ['case', ['==', ['get', 'kind'], 'text'], 6, 2], 'text-opacity': ['get', 'op'] } });
    refresh(); }
  function refresh(t = null) { const f = features(t); ['pts', 'lines', 'polys'].forEach((k) => { const src = map.getSource(`ann-${k}`); if (src) src.setData(f[k]); }); }
  map.on('style.load', applyStyle); map.on('load', () => { syncCamUI(); applyStyle(); });
  $('.cam').addEventListener('input', (e) => { const k = e.target.dataset.m; if (k === 'zoom') map.setZoom(+e.target.value); else if (k === 'pitch') map.setPitch(+e.target.value); else if (k === 'bearing') map.setBearing(+e.target.value); else if (k === 'style') { map.setStyle(OFM[e.target.value]); } else if (k === 'aspect') { box.style.aspectRatio = e.target.value; setTimeout(() => map.resize(), 50); } else applyStyle(); });
  U.$$('[data-pal]', root).forEach((b) => { b.onclick = () => { const [l, w, r, bd] = b.dataset.pal.split(','); const c = { land: l, water: w, road: r, building: bd }; U.$$('[data-c]', root).forEach((el) => { el.value = c[el.dataset.c]; }); $('[data-m="recolor"]').checked = true; applyStyle(); }; });
  // search (Nominatim)
  U.$('[data-a="search"]', root).onclick = async () => { const q = $('.q').value.trim(); if (!q) return; const ll = q.match(/^\s*(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?)\s*$/); if (ll) { map.flyTo({ center: [+ll[2], +ll[1]], zoom: 14 }); return; }
    try { const r = await fetch(`https://nominatim.openstreetmap.org/search?format=json&limit=6&q=${encodeURIComponent(q)}`, { headers: { Accept: 'application/json' } }); const j = await r.json(); $('.hits').innerHTML = j.map((h, i) => `<button class="sec small" style="text-align:left" data-hit="${i}">${U.esc(h.display_name.slice(0, 90))}</button>`).join('') || '<span class="muted">No results</span>'; $('.hits').onclick = (e) => { const h = j[+e.target.dataset.hit]; if (h) map.flyTo({ center: [+h.lon, +h.lat], zoom: h.type === 'city' ? 12 : 15 }); }; } catch { st.textContent = 'Search failed — check your connection.'; } };
  $('.q').addEventListener('keydown', (e) => { if (e.key === 'Enter') U.$('[data-a="search"]', root).click(); });
  // drawing
  const snap = () => { hist.push(JSON.stringify(ann)); if (hist.length > 60) hist.shift(); fut = []; };
  const style0 = () => ({ color: $('.acol').value, label: $('.alab').value, size: +$('.asz').value || 14, dash: $('.adash').checked, anim: 'Pop', start: 0, len: 0.8 });
  const setTool = (t) => { tool = t; draft = null; U.$$('[data-t]', root).forEach((b) => b.classList.toggle('sec', b.dataset.t !== t)); map.getCanvas().style.cursor = t === 'pan' ? '' : 'crosshair'; if (t === 'route' || t === 'arrow') map.doubleClickZoom.disable(); else map.doubleClickZoom.enable(); };
  U.$$('[data-t]', root).forEach((b) => { b.onclick = () => setTool(b.dataset.t); });
  map.on('click', (e) => { const c = e.lngLat.toArray(); if (tool === 'pan') { const hit = map.queryRenderedFeatures(e.point, { layers: ['ann-pin', 'ann-line', 'ann-poly-fill'].filter((l) => map.getLayer(l)) })[0]; selA = hit ? hit.properties.i : -1; drawList(); refresh(); return; }
    if (tool === 'pin') { snap(); ann.push({ type: 'pin', coords: [c], ...style0() }); }
    if (tool === 'text') { const label = $('.alab').value || prompt('Callout text', 'Here!') || ''; if (!label) return; snap(); ann.push({ type: 'text', coords: [c], ...style0(), label }); }
    if (tool === 'circle') { snap(); ann.push({ type: 'circle', coords: [c], km: +$('.arad').value || 2, ...style0(), anim: 'Zoom' }); }
    if (tool === 'route') { draft = draft || { coords: [] }; draft.coords.push(c); }
    if (tool === 'arrow') { draft = draft || { coords: [] }; draft.coords.push(c); if (draft.coords.length === 2) { snap(); ann.push({ type: 'arrow', coords: draft.coords, ...style0(), anim: 'Draw / wipe' }); draft = null; } }
    drawList(); refresh(); });
  map.on('dblclick', (e) => { if (tool === 'route' && draft && draft.coords.length > 1) { e.preventDefault(); snap(); ann.push({ type: 'route', coords: draft.coords, ...style0(), anim: 'Draw / wipe', len: 2 }); draft = null; drawList(); refresh(); } });
  function drawList() { $('.alist').innerHTML = ann.map((A2, i) => `<div class="card" style="margin:0;padding:6px;${i === selA ? 'outline:2px solid var(--sf-acc)' : ''}"><div class="row" style="align-items:center;gap:6px"><b style="flex:1">${{ pin: '📍', route: '〰', circle: '◯', text: '🅣', arrow: '➜' }[A2.type]} ${U.esc(A2.label || A2.type)}</b><input type="color" data-ac="${i}" value="${A2.color}"><button class="sec small" data-ad="${i}">✕</button></div>
      <div class="row"><label>Anim<select data-aa="${i}">${ANIMS.map((a) => `<option ${a === A2.anim ? 'selected' : ''}>${a}</option>`).join('')}</select></label><label>Start s<input type="number" data-as="${i}" value="${A2.start}" step="0.1" style="width:56px"></label><label>Len s<input type="number" data-al="${i}" value="${A2.len}" step="0.1" style="width:56px"></label></div></div>`).join('') || '<span class="muted">No annotations yet.</span>'; }
  $('.alist').addEventListener('input', (e) => { const d = e.target.dataset; const i = +(d.ac ?? d.aa ?? d.as ?? d.al); if (Number.isNaN(i)) return; if (d.ac != null) ann[i].color = e.target.value; if (d.aa != null) ann[i].anim = e.target.value; if (d.as != null) ann[i].start = +e.target.value; if (d.al != null) ann[i].len = +e.target.value; refresh(); });
  $('.alist').addEventListener('click', (e) => { if (e.target.dataset.ad == null) return; snap(); ann.splice(+e.target.dataset.ad, 1); drawList(); refresh(); });
  const B = (a) => U.$(`[data-a="${a}"]`, root);
  B('undo').onclick = () => { if (!hist.length) return; fut.push(JSON.stringify(ann)); ann = JSON.parse(hist.pop()); drawList(); refresh(); };
  B('redo').onclick = () => { if (!fut.length) return; hist.push(JSON.stringify(ann)); ann = JSON.parse(fut.pop()); drawList(); refresh(); };
  B('clearA').onclick = () => { snap(); ann = []; drawList(); refresh(); };
  // timeline
  const camNow = () => ({ c: map.getCenter().toArray(), z: map.getZoom(), p: map.getPitch(), b: map.getBearing() });
  const drawKeys = () => { $('.keys').textContent = keys.length ? keys.map((k) => `◆ ${k.t.toFixed(1)}s (z${k.z.toFixed(1)})`).join('  ') : 'No camera keyframes — the camera stays where it is. Add 2+ keyframes for a fly-through.'; $('.tk').textContent = tNow.toFixed(1); };
  B('addKey').onclick = () => { keys = keys.filter((k) => Math.abs(k.t - tNow) > 0.05); keys.push({ t: tNow, ...camNow() }); keys.sort((a, b) => a.t - b.t); drawKeys(); };
  B('clrKeys').onclick = () => { keys = []; drawKeys(); };
  $('.dur').addEventListener('input', (e) => { dur = Math.max(1, +e.target.value || 8); });
  const camAt = (t) => { if (!keys.length) return null; if (t <= keys[0].t) return keys[0]; const last = keys[keys.length - 1]; if (t >= last.t) return last; for (let i = 1; i < keys.length; i += 1) if (t <= keys[i].t) { const a = keys[i - 1]; const b = keys[i]; const f = ease((t - a.t) / (b.t - a.t || 1)); let db = b.b - a.b; if (db > 180) db -= 360; if (db < -180) db += 360; return { c: [a.c[0] + (b.c[0] - a.c[0]) * f, a.c[1] + (b.c[1] - a.c[1]) * f], z: a.z + (b.z - a.z) * f, p: a.p + (b.p - a.p) * f, b: a.b + db * f }; } return last; };
  const setT = (t) => { tNow = t; const k = camAt(t); if (k) map.jumpTo({ center: k.c, zoom: k.z, pitch: k.p, bearing: k.b }); refresh(t); $('.scrub').value = String(Math.round((t / dur) * 1000)); drawKeys(); };
  $('.scrub').addEventListener('input', (e) => setT((+e.target.value / 1000) * dur));
  B('play').onclick = () => { playing = !playing; B('play').textContent = playing ? '❚❚ Pause' : '▶ Play'; const t0 = performance.now() - tNow * 1000; const step = () => { if (!playing) return; let t = (performance.now() - t0) / 1000; if (t > dur) { playing = false; B('play').textContent = '▶ Play'; t = dur; } setT(t); raf = requestAnimationFrame(step); }; if (playing) step(); else refresh(); };
  const idle = () => new Promise((r) => { let done = false; const fin = () => { if (!done) { done = true; r(); } }; map.once('idle', fin); map.triggerRepaint(); setTimeout(fin, 4000); });
  const capture = async (longSide) => { const w = box.clientWidth; const h = box.clientHeight; const pr = longSide / Math.max(w, h); const old = map.getPixelRatio ? map.getPixelRatio() : window.devicePixelRatio; map.setPixelRatio(pr); await idle(); const c = map.getCanvas(); const out = U.canvas(c.width, c.height); out.getContext('2d').drawImage(c, 0, 0); map.setPixelRatio(old); return out; };
  B('png').onclick = async () => { st.textContent = 'Rendering…'; const c = await capture(+$('.isize').value); U.download(await U.canvasBlob(c), `map_${c.width}x${c.height}.png`); st.textContent = 'Saved ✓'; };
  B('jpg').onclick = async () => { const c = await capture(+$('.isize').value); U.download(await U.canvasBlob(c, 'image/jpeg', 0.95), `map_${c.width}x${c.height}.jpg`); };
  B('vid').onclick = async (e) => { e.target.disabled = true; playing = false; const long = +$('.vsize').value; const w = box.clientWidth; const h = box.clientHeight; const pr = long / Math.max(w, h); const old = map.getPixelRatio ? map.getPixelRatio() : window.devicePixelRatio; map.setPixelRatio(pr); await idle(); const mc = map.getCanvas(); const out = U.canvas(mc.width & ~1, mc.height & ~1); const ox = out.getContext('2d');
    try { const r = await U.encodeVideo(out, { fps: +$('.vfps').value, duration: dur, draw: async (t) => { setT(t); await idle(); ox.drawImage(map.getCanvas(), 0, 0, out.width, out.height); }, onProgress: (p) => { bar.style.width = `${p * 100}%`; st.textContent = `Rendering ${Math.round(p * 100)}% (waits for map tiles each frame)`; } }); U.download(r.blob, `map_animation_${out.width}x${out.height}.${r.ext}`); st.textContent = 'Video saved ✓'; } catch (err) { st.textContent = err.message; }
    map.setPixelRatio(old); e.target.disabled = false; bar.style.width = '0'; };
  drawList(); drawKeys();
  return () => { cancelAnimationFrame(raf); map.remove(); };
}

export function mount(root) {
  root.innerHTML = '<div class="card row" style="padding:10px"><button data-mode="world">🌍 World vector map (SVG)</button><button class="sec" data-mode="street">🏙 Street & 3D map</button><span class="small muted" style="margin-left:auto">Vector maps export SVG · street maps export PNG/JPG/MP4</span></div><div class="mbody"></div>';
  const body = U.$('.mbody', root); let cleanup = null;
  const go = async (m) => { U.$$('[data-mode]', root).forEach((b) => b.classList.toggle('sec', b.dataset.mode !== m)); if (cleanup) { try { cleanup(); } catch { /* */ } cleanup = null; } body.innerHTML = ''; try { cleanup = m === 'world' ? mountWorld(body) : await mountStreet(body); } catch (e) { body.innerHTML = `<div class="bad small">${U.esc(e.message)}</div>`; } };
  U.$$('[data-mode]', root).forEach((b) => { b.onclick = () => go(b.dataset.mode); });
  go('world');
  return () => { if (cleanup) cleanup(); };
}
