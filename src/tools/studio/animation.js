import { U } from './core';
/* eslint-disable no-mixed-operators, no-loop-func, no-sequences, no-unused-expressions */

// Animation Studio: animate any SVG element-by-element (line draw, fade,
// pop, slide, spin, drop) with stagger and easing, plus an optional idle
// loop. Export as MP4/WebM video, animated SVG (CSS) or an HTML5 page.
const SAMPLE = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 300"><rect x="40" y="170" width="70" height="90" rx="8" fill="#10b981"/><rect x="130" y="120" width="70" height="140" rx="8" fill="#34d399"/><rect x="220" y="80" width="70" height="180" rx="8" fill="#6ee7b7"/><rect x="310" y="40" width="70" height="220" rx="8" fill="#a7f3d0"/><path d="M40 150 L150 100 L240 70 L360 25" fill="none" stroke="#0f172a" stroke-width="6" stroke-linecap="round"/><circle cx="360" cy="25" r="12" fill="#f43f5e"/></svg>`;
const EASE = {
  outCubic: (t) => 1 - (1 - t) ** 3,
  outBack: (t) => { const c = 1.70158; return 1 + (c + 1) * (t - 1) ** 3 + c * (t - 1) ** 2; },
  outBounce: (t) => { const n = 7.5625; const d = 2.75; if (t < 1 / d) return n * t * t; if (t < 2 / d) return n * (t -= 1.5 / d) * t + 0.75; if (t < 2.5 / d) return n * (t -= 2.25 / d) * t + 0.9375; return n * (t -= 2.625 / d) * t + 0.984375; },
  inOut: (t) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2),
  linear: (t) => t,
};
const CSS_EASE = { outCubic: 'cubic-bezier(.33,1,.68,1)', outBack: 'cubic-bezier(.34,1.56,.64,1)', outBounce: 'cubic-bezier(.34,1.56,.64,1)', inOut: 'cubic-bezier(.65,0,.35,1)', linear: 'linear' };
const SHAPES = 'path,circle,rect,ellipse,polygon,polyline,line,text';

export function mount(root) {
  root.innerHTML = `<div class="split"><div><div class="card dz"></div><div class="card col ctrls">
    <label>Intro animation<select data-k="fx"><option value="draw">Line draw → fill</option><option value="fadeUp">Fade up</option><option value="pop">Pop (scale)</option><option value="slideLeft">Slide from left</option><option value="spin">Spin in</option><option value="drop">Drop + bounce</option><option value="fade">Fade only</option></select></label>
    <label>Order<select data-k="order"><option value="doc">Document order</option><option value="ltr">Left → right</option><option value="ttb">Top → bottom</option><option value="center">Centre outwards</option><option value="random">Random</option></select></label>
    <label>Easing<select data-k="ease"><option value="outCubic">Smooth out</option><option value="outBack">Overshoot</option><option value="outBounce">Bounce</option><option value="inOut">Ease in-out</option><option value="linear">Linear</option></select></label>
    ${U.range('dur', 'Element duration (s)', 0.2, 4, 0.05, 0.9)}${U.range('stagger', 'Stagger (s)', 0, 1, 0.01, 0.12)}${U.range('hold', 'Hold at end (s)', 0, 6, 0.1, 1.5)}
    <label>Idle loop after intro<select data-k="idle"><option value="none">None</option><option value="float">Float</option><option value="pulse">Pulse</option><option value="wiggle">Wiggle</option></select></label>
    <div class="row"><label>Background<input type="color" data-k="bg" value="#ffffff"></label><label class="chk"><input type="checkbox" data-k="replay" checked> Loop preview</label></div></div>
    <div class="card col"><div class="row"><label>Video size<select data-k="size"><option value="1920x1080">1920×1080</option><option value="1080x1080">1080×1080</option><option value="1080x1920">1080×1920</option><option value="3840x2160">3840×2160 (4K)</option></select></label><label>FPS<select data-k="fps"><option>30</option><option>60</option></select></label></div>
    <div class="row"><button data-a="vid">● Export video</button><button class="sec" data-a="svg">Animated SVG</button><button class="sec" data-a="html">HTML5</button></div>
    <div class="progress"><div></div></div><div class="small muted st"></div></div></div>
    <div class="preview stage" style="background:#fff"></div></div>`;
  const ctr = U.$('.ctrls', root); U.bindShow(ctr);
  const stage = U.$('.stage', root);
  let svg = null; let els = []; let vb = [0, 0, 400, 300]; let raf = 0; let t0 = performance.now(); let exporting = false;

  const load = (text) => {
    svg = U.sanitizeSVG(text);
    stage.innerHTML = ''; stage.append(document.importNode(svg, true)); svg = stage.querySelector('svg');
    svg.style.width = '100%'; svg.style.height = 'auto'; svg.style.maxHeight = '70vh';
    const v = svg.viewBox?.baseVal; vb = v && v.width ? [v.x, v.y, v.width, v.height] : [0, 0, +svg.getAttribute('width') || 400, +svg.getAttribute('height') || 300];
    if (!svg.getAttribute('viewBox')) svg.setAttribute('viewBox', vb.join(' '));
    els = [...svg.querySelectorAll(SHAPES)].filter((e) => !e.closest('defs,clipPath,mask,pattern,symbol,marker'));
    els = els.map((el) => {
      let bb = { x: 0, y: 0, width: 0, height: 0 }; try { bb = el.getBBox(); } catch { /* ignore */ }
      const cs = getComputedStyle(el); let len = 0; try { len = el.getTotalLength ? el.getTotalLength() : 0; } catch { /* ignore */ }
      return { el, bb, len, hasStroke: cs.stroke && cs.stroke !== 'none', fill: cs.fill, orig: el.getAttribute('style') || '' };
    });
    order(); t0 = performance.now();
    U.$('.st', root).textContent = `${els.length} animatable elements.`;
  };
  const order = () => {
    const o = U.vals(ctr).order; const cx = vb[0] + vb[2] / 2; const cy = vb[1] + vb[3] / 2;
    const k = (e) => (o === 'ltr' ? e.bb.x : o === 'ttb' ? e.bb.y : o === 'center' ? Math.hypot(e.bb.x + e.bb.width / 2 - cx, e.bb.y + e.bb.height / 2 - cy) : 0);
    els.forEach((e, i) => { e.i = i; e.r = Math.random(); });
    els.sort((a, b) => (o === 'doc' ? a.i - b.i : o === 'random' ? a.r - b.r : k(a) - k(b)));
  };
  const total = () => { const v = U.vals(ctr); return Math.max(0.5, (els.length - 1) * v.stagger + v.dur + v.hold); };
  const apply = (t) => {
    const v = U.vals(ctr); const ease = EASE[v.ease]; const D = Math.max(vb[2], vb[3]);
    const introEnd = (els.length - 1) * v.stagger + v.dur;
    els.forEach((e, n) => {
      const p = ease(Math.max(0, Math.min(1, (t - n * v.stagger) / v.dur)));
      const s = e.el.style; s.transformBox = 'fill-box'; s.transformOrigin = 'center';
      let tf = ''; let op = 1;
      if (v.fx === 'fadeUp') { op = p; tf = `translateY(${(1 - p) * D * 0.08}px)`; }
      if (v.fx === 'pop') { op = Math.min(1, p * 2); tf = `scale(${Math.max(0, p)})`; }
      if (v.fx === 'slideLeft') { op = p; tf = `translateX(${-(1 - p) * D * 0.25}px)`; }
      if (v.fx === 'spin') { op = p; tf = `rotate(${(1 - p) * -180}deg) scale(${0.3 + 0.7 * p})`; }
      if (v.fx === 'drop') { op = Math.min(1, p * 3); tf = `translateY(${-(1 - p) * D * 0.5}px)`; }
      if (v.fx === 'fade') op = p;
      if (v.fx === 'draw') {
        const L = e.len || 1; s.strokeDasharray = `${L}`; s.strokeDashoffset = `${L * (1 - Math.min(1, p / 0.7))}`;
        if (!e.hasStroke) { s.stroke = e.fill && e.fill !== 'none' ? e.fill : '#111'; s.strokeWidth = `${Math.max(1, D / 300)}`; }
        s.fillOpacity = `${Math.max(0, (p - 0.6) / 0.4)}`; if (!e.hasStroke && p >= 1) s.strokeOpacity = '0'; else s.strokeOpacity = '1';
      }
      if (t > introEnd && v.idle !== 'none') {
        const w = (t - introEnd) * Math.PI * 2 / 2 + n * 0.6;
        if (v.idle === 'float') tf += ` translateY(${Math.sin(w) * D * 0.01}px)`;
        if (v.idle === 'pulse') tf += ` scale(${1 + Math.sin(w) * 0.04})`;
        if (v.idle === 'wiggle') tf += ` rotate(${Math.sin(w * 1.5) * 4}deg)`;
      }
      s.opacity = `${op}`; s.transform = tf;
    });
  };
  const loop = () => {
    if (!exporting && svg) {
      const v = U.vals(ctr); stage.style.background = v.bg; let t = (performance.now() - t0) / 1000;
      if (v.replay) t %= total(); apply(t);
    }
    raf = requestAnimationFrame(loop);
  };
  load(SAMPLE); loop();
  ctr.addEventListener('change', (e) => { if (e.target.dataset.k === 'order') order(); t0 = performance.now(); });
  U.$('.dz', root).append(U.drop({ accept: '.svg,image/svg+xml', label: 'Drop an SVG (illustration, logo, infographic…) — a chart is loaded as an example', onFiles: async (f) => { try { load(await f[0].text()); } catch (err) { U.toast(err.message); } } }));

  U.$('[data-a="vid"]', root).onclick = async (e) => {
    const v = U.vals(root); const [W, H] = v.size.split('x').map(Number); const fps = +v.fps; const dur = total();
    const types = ['video/mp4;codecs=avc1.640033', 'video/mp4', 'video/webm;codecs=vp9', 'video/webm']; const type = types.find((x) => window.MediaRecorder && MediaRecorder.isTypeSupported(x));
    if (!type) { U.toast('This browser cannot record video — please use Chrome or Edge'); return; }
    e.target.disabled = true; exporting = true; const bar = U.$('.progress div', root);
    const cv = U.canvas(W, H); const x = cv.getContext('2d'); const stream = cv.captureStream(0); const track = stream.getVideoTracks()[0];
    const rec = new MediaRecorder(stream, { mimeType: type, videoBitsPerSecond: Math.min(40e6, W * H * fps * 0.12) }); const chunks = []; rec.ondataavailable = (ev) => ev.data.size && chunks.push(ev.data);
    const stopped = new Promise((r) => { rec.onstop = r; }); rec.start(250);
    const N = Math.ceil(dur * fps); const start = performance.now();
    try {
      for (let f = 0; f <= N; f += 1) {
        apply(f / fps);
        const str = new XMLSerializer().serializeToString(svg);
        const img = await U.loadImage(URL.createObjectURL(new Blob([str], { type: 'image/svg+xml' })));
        x.fillStyle = v.bg; x.fillRect(0, 0, W, H);
        const s = Math.min(W / vb[2], H / vb[3]) * 0.9; x.drawImage(img, (W - vb[2] * s) / 2, (H - vb[3] * s) / 2, vb[2] * s, vb[3] * s);
        URL.revokeObjectURL(img.src);
        const wait = start + (f * 1000) / fps - performance.now(); if (wait > 0) await U.sleep(wait);
        track.requestFrame(); bar.style.width = `${(f / N) * 100}%`;
      }
      await U.sleep(1000 / fps); rec.stop(); await stopped;
      U.download(new Blob(chunks, { type: type.split(';')[0] }), `animation.${type.includes('mp4') ? 'mp4' : 'webm'}`);
      U.$('.st', root).textContent = 'Video saved ✓';
    } catch (err) { U.$('.st', root).textContent = err.message; try { rec.stop(); } catch { /* ignore */ } }
    exporting = false; e.target.disabled = false; bar.style.width = '0';
  };

  const animatedSVG = () => {
    const v = U.vals(ctr); const T = total(); const D = Math.max(vb[2], vb[3]); const clone = svg.cloneNode(true);
    const cEls = [...clone.querySelectorAll(SHAPES)].filter((el) => !el.closest('defs,clipPath,mask,pattern,symbol,marker'));
    const map = new Map(els.map((e, n) => [e.el, n]));
    const orig = [...svg.querySelectorAll(SHAPES)].filter((el) => !el.closest('defs,clipPath,mask,pattern,symbol,marker'));
    const from = {
      fadeUp: `opacity:0;transform:translateY(${D * 0.08}px)`, pop: 'opacity:0;transform:scale(0)', slideLeft: `opacity:0;transform:translateX(${-D * 0.25}px)`,
      spin: 'opacity:0;transform:rotate(-180deg) scale(.3)', drop: `opacity:0;transform:translateY(${-D * 0.5}px)`, fade: 'opacity:0',
    };
    let css = '';
    cEls.forEach((el, k) => {
      const e = els[map.get(orig[k])]; const n = map.get(orig[k]); if (n == null) return;
      const a = ((n * v.stagger) / T) * 100; const b = (((n * v.stagger) + v.dur) / T) * 100; const id = `sfa${k}`;
      el.setAttribute('style', `${e.orig};transform-box:fill-box;transform-origin:center;animation:${id} ${T}s ${v.replay ? 'infinite' : '1 both'}`);
      if (v.fx === 'draw') {
        const L = e.len || 1; el.style.strokeDasharray = L; if (!e.hasStroke) { el.style.stroke = e.fill && e.fill !== 'none' ? e.fill : '#111'; el.style.strokeWidth = Math.max(1, D / 300); }
        css += `@keyframes ${id}{0%,${a.toFixed(2)}%{stroke-dashoffset:${L};fill-opacity:0;animation-timing-function:${CSS_EASE[v.ease]}}${(a + (b - a) * 0.7).toFixed(2)}%{stroke-dashoffset:0;fill-opacity:0}${b.toFixed(2)}%,100%{stroke-dashoffset:0;fill-opacity:1${e.hasStroke ? '' : ';stroke-opacity:0'}}}`;
      } else {
        css += `@keyframes ${id}{0%,${a.toFixed(2)}%{${from[v.fx]};animation-timing-function:${CSS_EASE[v.ease]}}${b.toFixed(2)}%,100%{opacity:1;transform:none}}`;
      }
    });
    const st = document.createElementNS('http://www.w3.org/2000/svg', 'style'); st.textContent = css; clone.insertBefore(st, clone.firstChild);
    clone.removeAttribute('style'); clone.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
    return new XMLSerializer().serializeToString(clone);
  };
  U.$('[data-a="svg"]', root).onclick = () => U.download(new Blob([animatedSVG()], { type: 'image/svg+xml' }), 'animation.svg');
  U.$('[data-a="html"]', root).onclick = () => U.text(`<!DOCTYPE html><html><head><meta charset="utf-8"><title>Animation</title><style>html,body{margin:0;height:100%;display:flex;align-items:center;justify-content:center;background:${U.vals(ctr).bg}}svg{max-width:100vw;max-height:100vh}</style></head><body>${animatedSVG()}</body></html>`, 'animation.html', 'text/html');
  return () => cancelAnimationFrame(raf);
}
