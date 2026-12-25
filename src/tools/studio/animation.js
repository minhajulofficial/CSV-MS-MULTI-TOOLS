import { U } from './core';
/* eslint-disable no-mixed-operators, no-loop-func, no-sequences, no-unused-expressions, no-param-reassign */

// ───────────────────────────────────────────────────────────────────────────
// Animation Studio — keyframe timeline for SVG layers.
//  • Tracks per layer: x, y, scale, rotation, opacity, line-draw.
//  • Keyframes with easing, drag on the timeline, auto-key from sliders.
//  • 10 presets with stagger/order, rule-based "Motion ideas" for the SVG.
//  • Export: MP4/WebM/MOV (24/30/60 fps, up to 4K), transparent PNG
//    sequence, animated SVG (CSS keyframes), HTML5 bundle (ZIP).
// ───────────────────────────────────────────────────────────────────────────
const SAMPLE = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 300"><rect id="bar1" x="40" y="170" width="70" height="90" rx="8" fill="#10b981"/><rect id="bar2" x="130" y="120" width="70" height="140" rx="8" fill="#34d399"/><rect id="bar3" x="220" y="80" width="70" height="180" rx="8" fill="#6ee7b7"/><rect id="bar4" x="310" y="40" width="70" height="220" rx="8" fill="#a7f3d0"/><path id="trend" d="M40 150 L150 100 L240 70 L360 25" fill="none" stroke="#0f172a" stroke-width="6" stroke-linecap="round"/><circle id="dot" cx="360" cy="25" r="12" fill="#f43f5e"/></svg>`;
const PROPS = { x: [0, -400, 400, 1, 'X'], y: [0, -400, 400, 1, 'Y'], scale: [1, 0, 4, 0.01, 'Scale'], rot: [0, -720, 720, 1, 'Rotation'], op: [1, 0, 1, 0.01, 'Opacity'], draw: [1, 0, 1, 0.01, 'Line draw'] };
const EASE = {
  linear: (t) => t, easeIn: (t) => t * t * t, easeOut: (t) => 1 - (1 - t) ** 3, easeInOut: (t) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2),
  back: (t) => { const c = 1.70158; return 1 + (c + 1) * (t - 1) ** 3 + c * (t - 1) ** 2; },
  elastic: (t) => (t === 0 || t === 1 ? t : 2 ** (-10 * t) * Math.sin((t * 10 - 0.75) * (2 * Math.PI / 3)) + 1),
  bounce: (t) => { const n = 7.5625; const d = 2.75; if (t < 1 / d) return n * t * t; if (t < 2 / d) return n * (t -= 1.5 / d) * t + 0.75; if (t < 2.5 / d) return n * (t -= 2.25 / d) * t + 0.9375; return n * (t -= 2.625 / d) * t + 0.984375; },
  step: (t) => (t < 1 ? 0 : 1),
};
const CSSE = { linear: 'linear', easeIn: 'cubic-bezier(.32,0,.67,0)', easeOut: 'cubic-bezier(.33,1,.68,1)', easeInOut: 'cubic-bezier(.65,0,.35,1)', back: 'cubic-bezier(.34,1.56,.64,1)', elastic: 'cubic-bezier(.34,1.56,.64,1)', bounce: 'cubic-bezier(.34,1.56,.64,1)', step: 'steps(1,end)' };
const PRESETS = {
  'Fade up': (D) => ({ op: [[0, 0], [1, 1, 'easeOut']], y: [[0, D * 0.08], [1, 0, 'easeOut']] }),
  'Pop in': () => ({ op: [[0, 0], [0.3, 1]], scale: [[0, 0], [1, 1, 'back']] }),
  'Slide from left': (D) => ({ op: [[0, 0], [1, 1, 'easeOut']], x: [[0, -D * 0.25], [1, 0, 'easeOut']] }),
  'Slide from right': (D) => ({ op: [[0, 0], [1, 1, 'easeOut']], x: [[0, D * 0.25], [1, 0, 'easeOut']] }),
  'Drop + bounce': (D) => ({ op: [[0, 0], [0.2, 1]], y: [[0, -D * 0.5], [1, 0, 'bounce']] }),
  'Spin in': () => ({ op: [[0, 0], [1, 1]], rot: [[0, -180], [1, 0, 'easeOut']], scale: [[0, 0.3], [1, 1, 'easeOut']] }),
  'Line draw': () => ({ draw: [[0, 0], [1, 1, 'easeInOut']] }),
  'Elastic grow': () => ({ scale: [[0, 0], [1, 1, 'elastic']], op: [[0, 0], [0.15, 1]] }),
  'Zoom out': () => ({ op: [[0, 0], [1, 1, 'easeOut']], scale: [[0, 1.8], [1, 1, 'easeOut']] }),
  'Wiggle (loop)': () => ({ rot: [[0, 0], [0.25, 6, 'easeInOut'], [0.5, 0, 'easeInOut'], [0.75, -6, 'easeInOut'], [1, 0, 'easeInOut']] }),
};

export function mount(root) {
  let svg = null; let layers = []; let vb = [0, 0, 400, 300]; let sel = 0; let selKey = null; let dur = 4; let t = 0; let playing = false; let t0 = 0; let raf = 0; let exporting = false;
  root.innerHTML = `<div class="split" style="grid-template-columns:340px minmax(0,1fr)"><div>
    <div class="card col"><div class="dz"></div><div class="row"><label style="flex:1">Layers from<select class="depth"><option value="top">Top-level groups</option><option value="all">Every shape</option></select></label></div></div>
    <div class="card col"><h3>💡 Motion ideas</h3><div class="ideas small"></div></div>
    <div class="card col pre"><h3>🎬 Presets</h3>
      <div class="row"><label style="flex:1">Preset<select data-k="preset">${Object.keys(PRESETS).map((p) => `<option>${p}</option>`).join('')}</select></label><label>Apply to<select data-k="target"><option value="all">All layers</option><option value="sel">Selected layer</option></select></label></div>
      <div class="row"><label>Order<select data-k="order"><option value="doc">Document</option><option value="ltr">Left → right</option><option value="ttb">Top → bottom</option><option value="center">Centre out</option><option value="random">Random</option></select></label><label>Each (s)<input type="number" data-k="each" value="0.8" step="0.1" min="0.1" style="width:64px"></label><label>Stagger (s)<input type="number" data-k="stagger" value="0.12" step="0.02" min="0" style="width:64px"></label></div>
      <div class="row"><button data-a="apply">Apply preset</button><button class="sec small" data-a="clearKeys">Clear keyframes</button></div></div>
    <div class="card col insp"></div>
    <div class="card col"><h3>⬇ Export</h3>
      <div class="row"><label>Size<select data-x="size"><option value="1280x720">720p</option><option value="1920x1080" selected>1080p</option><option value="3840x2160">4K</option><option value="1080x1080">Square</option><option value="1080x1920">Vertical</option><option value="native">SVG size ×2</option></select></label><label>FPS<select data-x="fps"><option>24</option><option>30</option><option selected>60</option></select></label><label>File<select data-x="fmt"><option value="mp4">MP4</option><option value="webm">WebM</option><option value="mov">MOV</option></select></label></div>
      <div class="row"><label>Background<input type="color" data-x="bg" value="#ffffff"></label><label>Padding %<input type="number" data-x="pad" value="8" min="0" max="40" style="width:60px"></label><label class="chk"><input type="checkbox" data-x="loopSvg" checked> Loop in SVG/HTML</label></div>
      <div class="row"><button data-a="vid">● Video</button><button class="sec" data-a="seq">PNG sequence (transparent)</button></div>
      <div class="row"><button class="sec" data-a="svg">Animated SVG</button><button class="sec" data-a="html">HTML5 bundle (ZIP)</button></div>
      <div class="progress"><div></div></div><div class="small muted st"></div></div>
  </div><div style="position:sticky;top:70px"><div class="preview stage" style="background:#fff;min-height:380px"></div>
    <div class="card" style="margin-top:10px;padding:10px"><div class="row" style="align-items:center"><button data-a="play" style="min-width:86px">▶ Play</button><button class="sec small" data-a="key">◆ Key all props</button><label class="chk small"><input type="checkbox" class="autokey" checked> Auto-key</label><label class="chk small"><input type="checkbox" class="loopPv" checked> Loop</label><span style="flex:1"></span><label class="small">Length (s)<input type="number" class="dur" value="4" min="0.5" max="120" step="0.5" style="width:64px"></label><span class="tm small muted" style="min-width:70px;text-align:right"></span></div>
      <canvas class="tl" style="width:100%;height:220px;display:block;margin-top:8px;border-radius:10px;cursor:pointer"></canvas><div class="small muted">Click a row to select a layer · click the ruler to move the playhead · drag ◆ to retime · double-click a row to add a keyframe · Delete removes the selected ◆</div></div></div></div>`;
  const $ = (s) => U.$(s, root); const stage = $('.stage'); const tl = $('.tl'); const tc = tl.getContext('2d'); const st = $('.st'); const bar = $('.progress div');
  const D = () => Math.max(vb[2], vb[3]);

  // ── loading / layers ──
  function load(text) {
    svg = U.sanitizeSVG(text); stage.innerHTML = ''; stage.append(document.importNode(svg, true)); svg = stage.querySelector('svg');
    svg.style.width = '100%'; svg.style.height = 'auto'; svg.style.maxHeight = '62vh'; svg.style.overflow = 'visible';
    const v = svg.viewBox?.baseVal; vb = v && v.width ? [v.x, v.y, v.width, v.height] : [0, 0, +svg.getAttribute('width') || 400, +svg.getAttribute('height') || 300]; if (!svg.getAttribute('viewBox')) svg.setAttribute('viewBox', vb.join(' '));
    buildLayers(); t = 0; draw(); ideas();
  }
  function buildLayers() {
    let els; const shapes = 'path,circle,rect,ellipse,polygon,polyline,line,text,image,use';
    if ($('.depth').value === 'all') els = [...svg.querySelectorAll(shapes)];
    else { let parent = svg; let kids = [...parent.children].filter((e) => !/^(defs|style|title|desc|metadata|clipPath|mask|linearGradient|radialGradient|pattern|symbol)$/i.test(e.tagName)); while (kids.length === 1 && kids[0].tagName.toLowerCase() === 'g') { parent = kids[0]; kids = [...parent.children]; } els = kids; }
    els = els.filter((e) => !e.closest('defs,clipPath,mask,pattern,symbol,marker'));
    els = els.map((el) => { if (!el.getAttribute('transform') || el.parentNode.dataset?.sfWrap) return el.parentNode.dataset?.sfWrap ? el.parentNode : el; const g = document.createElementNS('http://www.w3.org/2000/svg', 'g'); g.dataset.sfWrap = '1'; el.parentNode.insertBefore(g, el); g.appendChild(el); return g; });
    layers = els.map((el, i) => { let bb = { x: 0, y: 0, width: 0, height: 0 }; try { bb = el.getBBox(); } catch { /* */ } const shp = el.matches(shapes) ? [el] : [...el.querySelectorAll(shapes)];
      return { el, name: el.id || (el.dataset?.sfWrap && el.firstElementChild?.id) || el.getAttribute('inkscape:label') || `${(el.dataset?.sfWrap ? el.firstElementChild?.tagName : el.tagName) || 'layer'} ${i + 1}`, bb, tracks: {}, shapes: shp.map((s) => { let len = 0; try { len = s.getTotalLength ? s.getTotalLength() : 0; } catch { /* */ } const cs = getComputedStyle(s); return { s, len, stroke: cs.stroke && cs.stroke !== 'none', fill: cs.fill }; }) }; });
    sel = 0; selKey = null; drawInsp(); drawTL();
  }
  // ── evaluation ──
  const valAt = (L, p, time) => { const k = L.tracks[p]; if (!k || !k.length) return PROPS[p][0]; if (time <= k[0].t) return k[0].v; const last = k[k.length - 1]; if (time >= last.t) return last.v; for (let i = 1; i < k.length; i += 1) if (time <= k[i].t) { const a = k[i - 1]; const b = k[i]; const e = EASE[b.e || 'easeInOut'](Math.max(0, Math.min(1, (time - a.t) / ((b.t - a.t) || 1e-6)))); return a.v + (b.v - a.v) * e; } return last.v; };
  function apply(time) {
    layers.forEach((L) => {
      const s = L.el.style; s.transformBox = 'fill-box'; s.transformOrigin = 'center';
      s.transform = `translate(${valAt(L, 'x', time)}px,${valAt(L, 'y', time)}px) rotate(${valAt(L, 'rot', time)}deg) scale(${valAt(L, 'scale', time)})`; s.opacity = String(valAt(L, 'op', time));
      if (L.tracks.draw && L.tracks.draw.length) { const d = valAt(L, 'draw', time); L.shapes.forEach((sh) => { const ss = sh.s.style; const len = sh.len || 1; ss.strokeDasharray = String(len); ss.strokeDashoffset = String(len * (1 - Math.min(1, d / 0.75))); if (!sh.stroke) { ss.stroke = sh.fill && sh.fill !== 'none' ? sh.fill : '#111'; ss.strokeWidth = String(Math.max(1, D() / 300)); ss.strokeOpacity = d >= 1 ? '0' : '1'; } ss.fillOpacity = String(Math.max(0, (d - 0.7) / 0.3)); }); }
      else L.shapes.forEach((sh) => { const ss = sh.s.style; ss.strokeDasharray = ''; ss.strokeDashoffset = ''; ss.fillOpacity = ''; if (!sh.stroke) { ss.stroke = ''; ss.strokeOpacity = ''; } });
    });
  }
  // ── keyframe ops ──
  const setKey = (L, p, time, v, e) => { const k = (L.tracks[p] = L.tracks[p] || []); const ex = k.find((x) => Math.abs(x.t - time) < 1e-3); if (ex) { ex.v = v; if (e) ex.e = e; } else k.push({ t: +time.toFixed(3), v, e: e || 'easeInOut' }); k.sort((a, b) => a.t - b.t); };
  function applyPreset() {
    const v = U.vals($('.pre')); const fn = PRESETS[v.preset]; const tgt = v.target === 'sel' ? [layers[sel]] : order(v.order); const each = Math.max(0.05, +v.each); const stg = Math.max(0, +v.stagger);
    tgt.forEach((L, n) => { if (!L) return; const tr = fn(D()); const t0k = n * stg; Object.entries(tr).forEach(([p, ks]) => { L.tracks[p] = (L.tracks[p] || []).filter((k) => k.t < t0k - 1e-3 || k.t > t0k + each + 1e-3); ks.forEach(([f, val, e]) => setKey(L, p, t0k + f * each, val, e)); }); });
    const end = Math.max(...layers.flatMap((L) => Object.values(L.tracks).flatMap((k) => k.map((x) => x.t))), 0.5); if (end + 0.8 > dur) { dur = Math.ceil((end + 1) * 2) / 2; $('.dur').value = dur; }
    drawTL(); drawInsp(); draw();
  }
  function order(o) { const cx = vb[0] + vb[2] / 2; const cy = vb[1] + vb[3] / 2; const k = (L) => (o === 'ltr' ? L.bb.x : o === 'ttb' ? L.bb.y : o === 'center' ? Math.hypot(L.bb.x + L.bb.width / 2 - cx, L.bb.y + L.bb.height / 2 - cy) : 0); const arr = layers.slice(); if (o === 'random') arr.sort(() => Math.random() - 0.5); else if (o !== 'doc') arr.sort((a, b) => k(a) - k(b)); return arr; }
  // ── motion ideas (rule-based) ──
  function ideas() {
    const n = layers.length; const strokes = layers.filter((L) => L.shapes.some((s) => s.stroke)).length; const texts = svg.querySelectorAll('text').length; const wide = vb[2] / vb[3] > 1.3; const tall = vb[3] / vb[2] > 1.3; const out = [];
    if (strokes >= Math.max(1, n / 3)) out.push(['Line draw', 'doc', 'Many stroked paths — drawing them on looks hand-made.']);
    if (n >= 4 && wide) out.push(['Slide from left', 'ltr', 'Wide layout with several parts — reveal left to right.']);
    if (n >= 4 && tall) out.push(['Fade up', 'ttb', 'Tall layout — reveal top to bottom like a story.']);
    if (n >= 6) out.push(['Pop in', 'center', 'Lots of small parts — pop them out from the centre.']);
    if (n <= 3) out.push(['Elastic grow', 'doc', 'Few parts (logo-like) — a springy grow feels premium.']);
    if (texts) out.push(['Fade up', 'doc', 'Contains text — gentle fade-up keeps it readable.']);
    out.push(['Drop + bounce', 'ltr', 'Playful option for icons and illustrations.']);
    $('.ideas').innerHTML = `<div class="muted" style="margin-bottom:6px">${n} layers · ${strokes} with strokes · ${texts} text · ${wide ? 'wide' : tall ? 'tall' : 'square-ish'}</div>` + out.slice(0, 4).map(([p, o, why], i) => `<div class="row" style="align-items:center;margin-bottom:6px"><span style="flex:1"><b>${p}</b> · <span class="muted">${why}</span></span><button class="sec small" data-idea="${i}">Use</button></div>`).join('');
    $('.ideas').onclick = (e) => { const i = e.target.dataset.idea; if (i == null) return; const [p, o] = out[+i]; U.$('[data-k="preset"]', root).value = p; U.$('[data-k="order"]', root).value = o; U.$('[data-k="target"]', root).value = 'all'; applyPreset(); };
  }
  // ── inspector ──
  function drawInsp() {
    const L = layers[sel]; const el = $('.insp'); if (!L) { el.innerHTML = '<h3>🔧 Layer</h3><div class="small muted">No layers.</div>'; return; }
    const kf = selKey && L.tracks[selKey.p] ? L.tracks[selKey.p][selKey.i] : null;
    el.innerHTML = `<h3>🔧 ${U.esc(L.name)} <span class="small muted">@ ${t.toFixed(2)} s</span></h3>` + Object.entries(PROPS).map(([p, [, a, b, s, n]]) => { const v = +valAt(L, p, t).toFixed(3); const has = (L.tracks[p] || []).length; return `<label>${has ? '◆ ' : ''}${n} <b>${v}</b><input type="range" data-pp="${p}" min="${a}" max="${b}" step="${s}" value="${v}"></label>`; }).join('')
      + (kf ? `<div class="card" style="margin:6px 0 0;padding:8px"><b class="small">Selected ◆ ${PROPS[selKey.p][4]}</b><div class="row"><label>Time<input type="number" data-kf="t" value="${kf.t}" step="0.05" style="width:70px"></label><label>Value<input type="number" data-kf="v" value="${kf.v}" step="0.01" style="width:80px"></label><label>Easing<select data-kf="e">${Object.keys(EASE).map((e) => `<option ${e === kf.e ? 'selected' : ''}>${e}</option>`).join('')}</select></label><button class="sec small" data-a="delKey">Delete</button></div></div>` : '');
  }
  $('.insp').addEventListener('input', (e) => {
    const L = layers[sel]; if (!L) return; const p = e.target.dataset.pp;
    if (p) { e.target.previousElementSibling.textContent = e.target.value; if ($('.autokey').checked || (L.tracks[p] || []).length) setKey(L, p, t, +e.target.value); else { L.tracks[p] = [{ t: 0, v: +e.target.value, e: 'linear' }]; } draw(); drawTL(); }
    const kf = e.target.dataset.kf; if (kf && selKey) { const k = L.tracks[selKey.p][selKey.i]; if (kf === 'e') k.e = e.target.value; else k[kf] = +e.target.value; L.tracks[selKey.p].sort((a, b) => a.t - b.t); selKey.i = L.tracks[selKey.p].indexOf(k); draw(); drawTL(); }
  });
  $('.insp').addEventListener('click', (e) => { if (e.target.dataset.a === 'delKey') delKey(); });
  const delKey = () => { const L = layers[sel]; if (!selKey || !L) return; L.tracks[selKey.p].splice(selKey.i, 1); if (!L.tracks[selKey.p].length) delete L.tracks[selKey.p]; selKey = null; drawInsp(); drawTL(); draw(); };
  // ── timeline canvas ──
  const LBL = 130; const RUL = 22; const RH = 22;
  function drawTL() {
    const W = tl.clientWidth || 600; const rows = layers.length; const H = Math.max(120, RUL + rows * RH + 8); tl.style.height = `${Math.min(320, H)}px`; const dpr = window.devicePixelRatio || 1; tl.width = W * dpr; tl.height = Math.min(320, H) * dpr; tc.setTransform(dpr, 0, 0, dpr, 0, 0);
    const dark = document.documentElement.classList.contains('dark'); const bg = dark ? '#111827' : '#f9fafb'; const fg = dark ? '#e5e7eb' : '#111827'; const mut = dark ? '#374151' : '#e5e7eb'; tc.fillStyle = bg; tc.fillRect(0, 0, W, H);
    const x = (time) => LBL + (time / dur) * (W - LBL - 10); tc.font = '11px system-ui'; tc.fillStyle = fg; tc.strokeStyle = mut;
    for (let s = 0; s <= dur + 1e-6; s += dur > 20 ? 5 : dur > 8 ? 1 : 0.5) { tc.beginPath(); tc.moveTo(x(s), RUL - 6); tc.lineTo(x(s), H); tc.stroke(); tc.fillText(`${+s.toFixed(1)}s`, x(s) + 2, 12); }
    layers.forEach((L, i) => { const y = RUL + i * RH; if (i === sel) { tc.fillStyle = dark ? '#064e3b' : '#d1fae5'; tc.fillRect(0, y, W, RH); } tc.fillStyle = fg; tc.fillText(L.name.slice(0, 18), 6, y + 15);
      Object.entries(L.tracks).forEach(([p, ks], pi) => { const col = { x: '#3b82f6', y: '#8b5cf6', scale: '#f59e0b', rot: '#ec4899', op: '#10b981', draw: '#ef4444' }[p]; ks.forEach((k, ki) => { const kx = x(k.t); const ky = y + RH / 2 + (pi - 2) * 1.5; tc.save(); tc.translate(kx, ky); tc.rotate(Math.PI / 4); tc.fillStyle = col; const on = i === sel && selKey && selKey.p === p && selKey.i === ki; tc.fillRect(-4, -4, 8, 8); if (on) { tc.strokeStyle = fg; tc.lineWidth = 2; tc.strokeRect(-5, -5, 10, 10); } tc.restore(); }); }); });
    tc.strokeStyle = '#ef4444'; tc.lineWidth = 2; tc.beginPath(); tc.moveTo(x(t), 0); tc.lineTo(x(t), H); tc.stroke(); tc.lineWidth = 1;
  }
  let drag = null;
  const tlPos = (e) => { const r = tl.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top, r.width]; };
  const timeAt = (px, W) => Math.max(0, Math.min(dur, ((px - LBL) / (W - LBL - 10)) * dur));
  tl.addEventListener('pointerdown', (e) => {
    const [px, py, W] = tlPos(e); const row = Math.floor((py - RUL) / RH);
    if (py < RUL || px < LBL) { if (row >= 0 && row < layers.length && px < LBL) { sel = row; selKey = null; drawInsp(); drawTL(); return; } drag = { mode: 'head' }; t = timeAt(px, W); draw(); return; }
    if (row >= 0 && row < layers.length) { sel = row; const L = layers[row]; let hit = null; Object.entries(L.tracks).forEach(([p, ks]) => ks.forEach((k, ki) => { const kx = LBL + (k.t / dur) * (W - LBL - 10); if (Math.abs(kx - px) < 6) hit = { p, i: ki }; })); selKey = hit; if (hit) drag = { mode: 'key', L, k: L.tracks[hit.p][hit.i], p: hit.p }; else { drag = { mode: 'head' }; t = timeAt(px, W); } drawInsp(); draw(); }
    tl.setPointerCapture(e.pointerId);
  });
  tl.addEventListener('pointermove', (e) => { if (!drag) return; const [px, , W] = tlPos(e); if (drag.mode === 'head') { t = timeAt(px, W); draw(); } else { drag.k.t = +timeAt(px, W).toFixed(2); drag.L.tracks[drag.p].sort((a, b) => a.t - b.t); selKey = { p: drag.p, i: drag.L.tracks[drag.p].indexOf(drag.k) }; draw(); } });
  tl.addEventListener('pointerup', () => { drag = null; drawInsp(); });
  tl.addEventListener('dblclick', (e) => { const [px, py, W] = tlPos(e); const row = Math.floor((py - RUL) / RH); if (row < 0 || row >= layers.length) return; sel = row; t = timeAt(px, W); keyAll(); });
  const keyAll = () => { const L = layers[sel]; if (!L) return; Object.keys(PROPS).filter((p) => p !== 'draw' || (L.tracks.draw || []).length).forEach((p) => setKey(L, p, t, +valAt(L, p, t).toFixed(3))); drawTL(); drawInsp(); };
  window.addEventListener('keydown', onKey); function onKey(e) { if (!root.isConnected || e.target.closest('input,textarea,select')) return; if ((e.key === 'Delete' || e.key === 'Backspace') && selKey) { delKey(); e.preventDefault(); } if (e.key === ' ') { togglePlay(); e.preventDefault(); } }
  // ── transport ──
  function draw() { if (svg) apply(t); $('.tm').textContent = `${t.toFixed(2)} / ${dur.toFixed(1)} s`; drawTL(); }
  const playBtn = U.$('[data-a="play"]', root);
  const togglePlay = () => { playing = !playing; playBtn.textContent = playing ? '❚❚ Pause' : '▶ Play'; t0 = performance.now() - t * 1000; if (!playing) drawInsp(); };
  playBtn.onclick = togglePlay;
  const loop = () => { if (playing && !exporting) { t = (performance.now() - t0) / 1000; if (t > dur) { if ($('.loopPv').checked) { t0 = performance.now(); t = 0; } else { t = dur; togglePlay(); } } draw(); } raf = requestAnimationFrame(loop); };
  $('.dur').addEventListener('input', (e) => { dur = Math.max(0.5, +e.target.value || 4); draw(); });
  U.$('[data-a="key"]', root).onclick = keyAll;
  U.$('[data-a="apply"]', root).onclick = applyPreset;
  U.$('[data-a="clearKeys"]', root).onclick = () => { const v = U.vals($('.pre')); (v.target === 'sel' ? [layers[sel]] : layers).forEach((L) => { if (L) L.tracks = {}; }); selKey = null; draw(); drawInsp(); };
  $('.depth').onchange = () => { if (svg) { layers.forEach((L) => { L.el.removeAttribute('style'); }); buildLayers(); ideas(); draw(); } };
  $('.dz').append(U.drop({ accept: '.svg,image/svg+xml', label: 'Drop an SVG (illustration, logo, infographic…) — a chart is loaded as an example', onFiles: async (f) => { try { load(await f[0].text()); } catch (err) { U.toast(err.message); } } }));

  // ── export ──
  const X = () => ({ ...U.vals(root), ...Object.fromEntries(U.$$('[data-x]', root).filter((el) => el.tagName !== 'BUTTON').map((el) => [el.dataset.x, el.type === 'checkbox' ? el.checked : el.value])) });
  async function frameToCanvas(c, W, H, time, bg, pad) { apply(time); const str = new XMLSerializer().serializeToString(svg); const url = URL.createObjectURL(new Blob([str], { type: 'image/svg+xml' })); const img = await U.loadImage(url); URL.revokeObjectURL(url); const x = c.getContext('2d'); x.clearRect(0, 0, W, H); if (bg) { x.fillStyle = bg; x.fillRect(0, 0, W, H); } const s = Math.min(W / vb[2], H / vb[3]) * (1 - pad / 50); x.drawImage(img, (W - vb[2] * s) / 2, (H - vb[3] * s) / 2, vb[2] * s, vb[3] * s); }
  const outSize = () => { const v = X(); if (v.size === 'native') return [Math.round(vb[2] * 2) & ~1, Math.round(vb[3] * 2) & ~1]; return v.size.split('x').map(Number); };
  U.$('[data-a="vid"]', root).onclick = async (e) => { const v = X(); const [W, H] = outSize(); e.target.disabled = true; exporting = true; const c = U.canvas(W, H); const t1 = performance.now();
    try { const r = await U.encodeVideo(c, { fps: +v.fps, duration: dur, format: v.fmt, draw: (time) => frameToCanvas(c, W, H, time, v.bg, +v.pad), onProgress: (p) => { bar.style.width = `${p * 100}%`; st.textContent = `Rendering ${Math.round(p * 100)}%`; } }); U.download(r.blob, `animation_${W}x${H}.${r.ext}`); st.textContent = `Saved ✓ in ${((performance.now() - t1) / 1000).toFixed(1)} s`; } catch (err) { st.textContent = err.message; }
    exporting = false; e.target.disabled = false; bar.style.width = '0'; draw(); };
  U.$('[data-a="seq"]', root).onclick = async (e) => { const v = X(); const [W, H] = outSize(); e.target.disabled = true; exporting = true; const c = U.canvas(W, H); const files = []; const N = Math.round(dur * +v.fps);
    try { for (let f = 0; f < N; f += 1) { await frameToCanvas(c, W, H, f / +v.fps, null, +v.pad); files.push({ name: `frame_${String(f).padStart(5, '0')}.png`, blob: await U.canvasBlob(c) }); if (f % 5 === 0) { bar.style.width = `${(f / N) * 100}%`; st.textContent = `Frame ${f}/${N}`; await U.sleep(0); } } await U.zip(files, `animation_png_${W}x${H}_${v.fps}fps.zip`); st.textContent = `${N} transparent PNG frames ✓`; } catch (err) { st.textContent = err.message; }
    exporting = false; e.target.disabled = false; bar.style.width = '0'; draw(); };
  function animatedSVG() {
    const loopIt = X().loopSvg; const clone = svg.cloneNode(true); const map = layers.map((L) => { const path = []; let n = L.el; while (n && n !== svg) { path.unshift([...n.parentNode.children].indexOf(n)); n = n.parentNode; } return path; });
    let css = '';
    layers.forEach((L, li) => {
      let el = clone; map[li].forEach((i) => { el = el.children[i]; }); if (!el) return; el.removeAttribute('style');
      const times = [...new Set([0, dur, ...Object.values(L.tracks).flatMap((k) => k.map((x) => +x.t.toFixed(3)))])].filter((x) => x >= 0 && x <= dur).sort((a, b) => a - b);
      if (!Object.keys(L.tracks).length) return; const id = `sfk${li}`; const easeAfter = (time) => { for (const ks of Object.values(L.tracks)) { const nx = ks.find((k) => k.t > time + 1e-4); if (nx) return CSSE[nx.e || 'easeInOut']; } return 'linear'; };
      css += `@keyframes ${id}{${times.map((time) => `${((time / dur) * 100).toFixed(3)}%{transform:translate(${valAt(L, 'x', time).toFixed(2)}px,${valAt(L, 'y', time).toFixed(2)}px) rotate(${valAt(L, 'rot', time).toFixed(2)}deg) scale(${valAt(L, 'scale', time).toFixed(3)});opacity:${valAt(L, 'op', time).toFixed(3)};animation-timing-function:${easeAfter(time)}}`).join('')}}`;
      el.setAttribute('style', `transform-box:fill-box;transform-origin:center;animation:${id} ${dur}s ${loopIt ? 'infinite' : '1 both'}`);
      if (L.tracks.draw && L.tracks.draw.length) L.shapes.forEach((sh, si) => { const shapes = 'path,circle,rect,ellipse,polygon,polyline,line,text,image,use'; const target = el.matches(shapes) ? el : el.querySelectorAll(shapes)[si]; if (!target) return; const len = sh.len || 1; const did = `${id}d${si}`;
        css += `@keyframes ${did}{${times.map((time) => { const d = valAt(L, 'draw', time); return `${((time / dur) * 100).toFixed(3)}%{stroke-dashoffset:${(len * (1 - Math.min(1, d / 0.75))).toFixed(2)};fill-opacity:${Math.max(0, (d - 0.7) / 0.3).toFixed(3)}}`; }).join('')}}`;
        target.setAttribute('style', `${target === el ? el.getAttribute('style') + ';' : ''}stroke-dasharray:${len};${sh.stroke ? '' : `stroke:${sh.fill};stroke-width:${Math.max(1, D() / 300)};`}animation:${target === el ? `${id} ${dur}s ${loopIt ? 'infinite' : '1 both'},` : ''}${did} ${dur}s ${loopIt ? 'infinite' : '1 both'}`); });
    });
    const style = document.createElementNS('http://www.w3.org/2000/svg', 'style'); style.textContent = css; clone.insertBefore(style, clone.firstChild); clone.removeAttribute('style'); clone.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
    return new XMLSerializer().serializeToString(clone);
  }
  U.$('[data-a="svg"]', root).onclick = () => U.download(new Blob([animatedSVG()], { type: 'image/svg+xml' }), 'animation.svg');
  U.$('[data-a="html"]', root).onclick = async () => { const s = animatedSVG(); const bg = X().bg;
    const html = `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Animation</title><style>html,body{margin:0;height:100%;background:${bg};display:flex;align-items:center;justify-content:center;font-family:system-ui}#stage{width:min(92vw,1200px)}#stage svg{width:100%;height:auto}#ui{position:fixed;bottom:16px;left:50%;transform:translateX(-50%);display:flex;gap:8px}button{border:0;border-radius:999px;padding:8px 16px;background:#111;color:#fff;cursor:pointer}</style></head><body><div id="stage">${s}</div><div id="ui"><button onclick="replay()">↻ Replay</button><button onclick="toggle()">❚❚ / ▶</button></div><script>function all(){return document.querySelectorAll('#stage *')}function replay(){const st=document.getElementById('stage');const h=st.innerHTML;st.innerHTML='';void st.offsetWidth;st.innerHTML=h;}let p=false;function toggle(){p=!p;all().forEach(e=>e.style.animationPlayState=p?'paused':'running')}</script></body></html>`;
    await U.zip([{ name: 'index.html', blob: new Blob([html], { type: 'text/html' }) }, { name: 'animation.svg', blob: new Blob([s], { type: 'image/svg+xml' }) }, { name: 'README.txt', blob: new Blob([`Open index.html in any browser. Embed: copy the <svg> from animation.svg into your page, or use <img src="animation.svg">.\nLength ${dur}s, ${layers.length} layers.`], { type: 'text/plain' }) }], 'animation_html5.zip'); };

  load(SAMPLE); U.$('[data-k="preset"]', root).value = 'Fade up'; U.$('[data-k="order"]', root).value = 'ltr'; applyPreset(); loop();
  const ro = new ResizeObserver(() => drawTL()); ro.observe(tl);
  return () => { cancelAnimationFrame(raf); ro.disconnect(); window.removeEventListener('keydown', onKey); };
}
