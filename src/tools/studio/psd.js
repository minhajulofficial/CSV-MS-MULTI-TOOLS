import { writePsd } from 'ag-psd';
import { U } from './core';
import { runRmbgRemoval } from '../../services/bgRemovalEngine';
/* eslint-disable no-mixed-operators, no-loop-func, no-sequences, no-unused-expressions, no-param-reassign, no-await-in-loop */

// ───────────────────────────────────────────────────────────────────────────
// Image to PSD (LayerGen) — split a flat image into editable Photoshop layers.
//  • LayerGen (full): background (inpainted) + subject + text layer.
//  • AI subject + inpainted background (uses the site's RMBG model).
//  • Multi-depth: Depth Anything v2 → near / mid / far planes.
//  • Text layer: OCR word boxes lifted onto their own layer.
//  • Colour separation · tonal bands · line art + colour.
// Real layered .psd via ag-psd (opens in Photoshop, Photopea, Affinity).
// ───────────────────────────────────────────────────────────────────────────

// push-pull inpainting: fills masked pixels from their surroundings, multi-scale
function inpaint(src, mask, W, H) {
  const lv = []; let w = W; let h = H; let rgb = new Float32Array(W * H * 3); let wt = new Float32Array(W * H);
  for (let i = 0; i < W * H; i += 1) { wt[i] = mask[i] ? 0 : 1; rgb[i * 3] = src[i * 4]; rgb[i * 3 + 1] = src[i * 4 + 1]; rgb[i * 3 + 2] = src[i * 4 + 2]; }
  lv.push({ rgb, wt, w, h });
  while (w > 1 || h > 1) {
    const nw = Math.max(1, Math.ceil(w / 2)); const nh = Math.max(1, Math.ceil(h / 2)); const nr = new Float32Array(nw * nh * 3); const nwt = new Float32Array(nw * nh);
    for (let y = 0; y < nh; y += 1) for (let x = 0; x < nw; x += 1) { let r = 0; let g = 0; let b = 0; let sw = 0;
      for (let dy = 0; dy < 2; dy += 1) for (let dx = 0; dx < 2; dx += 1) { const sx = x * 2 + dx; const sy = y * 2 + dy; if (sx >= w || sy >= h) continue; const j = sy * w + sx; const q = wt[j]; r += rgb[j * 3] * q; g += rgb[j * 3 + 1] * q; b += rgb[j * 3 + 2] * q; sw += q; }
      const o = y * nw + x; if (sw > 0) { nr[o * 3] = r / sw; nr[o * 3 + 1] = g / sw; nr[o * 3 + 2] = b / sw; } nwt[o] = Math.min(1, sw); }
    rgb = nr; wt = nwt; w = nw; h = nh; lv.push({ rgb, wt, w, h });
  }
  for (let l = lv.length - 2; l >= 0; l -= 1) { const F = lv[l]; const C = lv[l + 1];
    for (let y = 0; y < F.h; y += 1) for (let x = 0; x < F.w; x += 1) { const i = y * F.w + x; const q = F.wt[i]; if (q >= 1) continue;
      const cx = Math.min(C.w - 1, Math.max(0, (x + 0.5) / 2 - 0.5)); const cy = Math.min(C.h - 1, Math.max(0, (y + 0.5) / 2 - 0.5)); const x0 = Math.floor(cx); const y0 = Math.floor(cy); const x1 = Math.min(C.w - 1, x0 + 1); const y1 = Math.min(C.h - 1, y0 + 1); const fx = cx - x0; const fy = cy - y0;
      for (let k = 0; k < 3; k += 1) { const a = C.rgb[(y0 * C.w + x0) * 3 + k]; const b = C.rgb[(y0 * C.w + x1) * 3 + k]; const c = C.rgb[(y1 * C.w + x0) * 3 + k]; const d = C.rgb[(y1 * C.w + x1) * 3 + k]; const up = (a * (1 - fx) + b * fx) * (1 - fy) + (c * (1 - fx) + d * fx) * fy; F.rgb[i * 3 + k] = F.rgb[i * 3 + k] * q + up * (1 - q); }
      F.wt[i] = 1; } }
  const out = new Uint8ClampedArray(W * H * 4); const R = lv[0].rgb;
  for (let i = 0; i < W * H; i += 1) { const m = mask[i]; out[i * 4] = m ? R[i * 3] + (Math.random() - 0.5) * 6 : src[i * 4]; out[i * 4 + 1] = m ? R[i * 3 + 1] + (Math.random() - 0.5) * 6 : src[i * 4 + 1]; out[i * 4 + 2] = m ? R[i * 3 + 2] + (Math.random() - 0.5) * 6 : src[i * 4 + 2]; out[i * 4 + 3] = src[i * 4 + 3]; }
  return out;
}
function dilate(mask, W, H, r) { if (r <= 0) return mask; let m = mask; for (let it = 0; it < r; it += 1) { const n = new Uint8Array(W * H); for (let y = 0; y < H; y += 1) for (let x = 0; x < W; x += 1) { const i = y * W + x; n[i] = m[i] || (x > 0 && m[i - 1]) || (x < W - 1 && m[i + 1]) || (y > 0 && m[i - W]) || (y < H - 1 && m[i + W]) ? 1 : 0; } m = n; } return m; }

export function mount(root) {
  root.innerHTML = `<div class="split"><div><div class="card dz"></div><div class="card col ctrls">
    <label>Layer mode<select data-k="mode"><option value="layergen">LayerGen — background + subject + text (recommended)</option><option value="subject">AI subject + inpainted background</option><option value="depth">Multi-depth planes (AI depth)</option><option value="text">Text layer + clean background (OCR)</option><option value="colors">Colour separation (one layer per colour)</option><option value="tones">Shadows / midtones / highlights</option><option value="lineart">Line art + colour fill</option></select></label>
    <div class="row">${U.range('k', 'Colour layers', 2, 24, 1, 8)}${U.range('planes', 'Depth planes', 2, 5, 1, 3)}</div>
    <div class="row">${U.range('feather', 'Edge feather px', 0, 8, 1, 1)}${U.range('grow', 'Inpaint margin px', 0, 12, 1, 3)}</div>
    <label>OCR language<select data-k="lang"><option value="eng">English</option><option value="eng+ben">English + Bangla</option><option value="ben">Bangla</option></select></label>
    <label class="chk"><input type="checkbox" data-k="flat"> Flat colours (posterised) for colour separation</label>
    <label class="chk"><input type="checkbox" data-k="orig" checked> Keep original as a hidden bottom layer</label>
    <label class="chk"><input type="checkbox" data-k="shadow"> Add soft drop-shadow layer under the subject</label>
    <label>Max size<select data-k="max"><option value="2000">2000 px</option><option value="3000" selected>3000 px</option><option value="0">Original</option></select></label></div>
    <div class="card col"><div class="row"><button data-a="go">▶ Build layers</button><button class="sec" data-a="psd">⬇ PSD</button><button class="sec" data-a="zip">PNG layers (ZIP)</button></div>
    <div class="progress"><div></div></div><div class="small muted st">Add an image to start. AI modes download their model once and then run offline.</div></div></div>
    <div class="col"><div class="preview"><span class="muted">Layer preview</span></div><div class="card layers small"></div></div></div>`;
  const ctr = U.$('.ctrls', root); U.bindShow(ctr); const st = U.$('.st', root); const bar = U.$('.progress div', root);
  let file = null; let img = null; let layers = []; let base = null;
  const P = (m, p) => { st.textContent = m; if (p != null) bar.style.width = `${p}%`; };
  U.$('.dz', root).append(U.drop({ label: 'Drop an image (JPG, PNG, WebP, AI-generated art…)', onFiles: async (f) => { file = f[0]; img = await U.fileToImage(file); layers = []; P(`${file.name} ready — choose a mode and build.`, 0); const pv = U.$('.preview', root); pv.innerHTML = ''; const i = new Image(); i.src = img.src; pv.append(i); } }));
  const blank = () => U.canvas(base.width, base.height);
  const fromAlpha = (src, alphaFn, flatRGB) => { const c = blank(); const x = c.getContext('2d'); const out = x.createImageData(c.width, c.height); const d = src.data; const o = out.data; let n = 0; for (let p = 0; p < d.length; p += 4) { const a = alphaFn(p / 4, d[p], d[p + 1], d[p + 2], d[p + 3]); if (a > 0) { n += 1; o[p] = flatRGB ? flatRGB[0] : d[p]; o[p + 1] = flatRGB ? flatRGB[1] : d[p + 1]; o[p + 2] = flatRGB ? flatRGB[2] : d[p + 2]; o[p + 3] = Math.round(d[p + 3] * Math.min(1, a)); } } x.putImageData(out, 0, 0); return { c, n }; };
  const toCanvas = (data) => { const c = blank(); c.getContext('2d').putImageData(new ImageData(data, base.width, base.height), 0, 0); return c; };
  async function subjectAlpha(v) {
    P('Cutting out the subject (first time downloads the AI model)…', 12); const b = await runRmbgRemoval({ file: new File([await U.canvasBlob(base)], 'in.png', { type: 'image/png' }), onProgress: (p, m) => P(m || 'Working…', Math.min(60, p)) });
    const cut = U.canvas(base.width, base.height); const cx = cut.getContext('2d'); if (v.feather) cx.filter = `blur(${v.feather * 0.5}px)`; cx.drawImage(await U.loadImage(URL.createObjectURL(b)), 0, 0, base.width, base.height); return cx.getImageData(0, 0, base.width, base.height).data;
  }
  async function textMask(v) {
    P('Reading text (OCR)…', 62); const T = await import('tesseract.js'); const worker = await T.createWorker(v.lang, 1, { logger: (m) => { if (m.progress != null) P(`OCR ${m.status} ${Math.round(m.progress * 100)}%`); } });
    let words = []; try { const r = await worker.recognize(base, {}, { blocks: true }); (r.data.blocks || []).forEach((bl) => (bl.paragraphs || []).forEach((pa) => (pa.lines || []).forEach((ln) => (ln.words || []).forEach((w) => { if (w.confidence > 55 && w.text.trim().length) words.push(w.bbox); })))); } finally { await worker.terminate(); }
    const W = base.width; const H = base.height; const d = base.getContext('2d').getImageData(0, 0, W, H).data; const mask = new Uint8Array(W * H);
    words.forEach(({ x0, y0, x1, y1 }) => { const lum = []; for (let y = y0; y < y1; y += 2) for (let x = x0; x < x1; x += 2) { const i = (y * W + x) * 4; lum.push(U.lum(d[i], d[i + 1], d[i + 2])); } lum.sort((a, b) => a - b); const bg = lum[Math.floor(lum.length / 2)] || 0; for (let y = Math.max(0, y0 - 2); y < Math.min(H, y1 + 2); y += 1) for (let x = Math.max(0, x0 - 2); x < Math.min(W, x1 + 2); x += 1) { const i = y * W + x; if (Math.abs(U.lum(d[i * 4], d[i * 4 + 1], d[i * 4 + 2]) - bg) > 40) mask[i] = 1; } });
    return { mask, count: words.length };
  }
  async function depthMap() {
    P('Estimating depth (first time downloads ~25 MB)…', 15); const { pipeline } = await import('@huggingface/transformers'); let est = null; let err = null;
    for (const device of (navigator.gpu ? ['webgpu', 'wasm'] : ['wasm'])) { try { est = await pipeline('depth-estimation', 'onnx-community/depth-anything-v2-small', { device, dtype: device === 'webgpu' ? 'fp16' : 'q8', progress_callback: (i) => { if (i?.status === 'progress' && i.progress != null) P(`Downloading depth model ${Math.round(i.progress)}%`, 15 + i.progress * 0.3); } }); break; } catch (e) { err = e; } }
    if (!est) throw err || new Error('Depth model failed to load');
    P('Computing depth…', 50); const r = await est(base.toDataURL('image/png')); const dimg = r.depth; const dc = U.canvas(dimg.width, dimg.height); const id = dc.getContext('2d').createImageData(dimg.width, dimg.height); const ch = dimg.channels || 1;
    for (let i = 0; i < dimg.width * dimg.height; i += 1) { const vv = dimg.data[i * ch]; id.data[i * 4] = id.data[i * 4 + 1] = id.data[i * 4 + 2] = vv; id.data[i * 4 + 3] = 255; } dc.getContext('2d').putImageData(id, 0, 0);
    const full = blank(); full.getContext('2d').drawImage(dc, 0, 0, base.width, base.height); const dd = full.getContext('2d').getImageData(0, 0, base.width, base.height).data; const depth = new Uint8Array(base.width * base.height); for (let i = 0; i < depth.length; i += 1) depth[i] = dd[i * 4]; return { depth, depthCanvas: full };
  }

  U.$('[data-a="go"]', root).onclick = async (e) => {
    if (!img) { U.toast('Add an image first'); return; }
    const v = U.vals(ctr); e.target.disabled = true; layers = []; P('Preparing…', 5);
    try {
      base = U.imgToCanvas(img, +v.max || 0); const W = base.width; const H = base.height; const src = base.getContext('2d').getImageData(0, 0, W, H); const d = src.data;
      if (v.mode === 'subject' || v.mode === 'layergen') {
        const a = await subjectAlpha(v); const hole = dilate(Uint8Array.from({ length: W * H }, (_, i) => (a[i * 4 + 3] > 40 ? 1 : 0)), W, H, +v.grow);
        let textM = null; let txtCount = 0; if (v.mode === 'layergen') { try { const t = await textMask(v); textM = t.mask; txtCount = t.count; } catch { textM = null; } }
        const fillMask = textM ? hole.map((m, i) => (m || textM[i] ? 1 : 0)) : hole; const grown = textM ? dilate(fillMask, W, H, 1) : fillMask;
        P('Inpainting the background…', 80); await U.sleep(20); const bg = inpaint(d, grown, W, H);
        layers.push({ name: 'Background (inpainted)', canvas: toCanvas(bg) });
        if (v.shadow) { const sh = blank(); const sx = sh.getContext('2d'); const sub = fromAlpha(src, (i) => a[i * 4 + 3] / 255).c; sx.filter = `blur(${Math.max(6, W / 120)}px)`; sx.globalAlpha = 0.45; sx.drawImage(sub, W * 0.012, H * 0.02); sx.globalCompositeOperation = 'source-in'; sx.filter = 'none'; sx.fillStyle = '#000'; sx.fillRect(0, 0, W, H); layers.push({ name: 'Subject shadow', canvas: sh, opacity: 0.6, blend: 'multiply' }); }
        layers.push({ name: 'Subject', canvas: fromAlpha(src, (i) => a[i * 4 + 3] / 255).c });
        if (textM && txtCount) layers.push({ name: `Text (${txtCount} words)`, canvas: fromAlpha(src, (i) => (textM[i] && !(a[i * 4 + 3] > 128) ? 1 : 0)).c });
      }
      if (v.mode === 'text') { const t = await textMask(v); if (!t.count) throw new Error('No text found in this image.'); P('Inpainting…', 80); const bg = inpaint(d, dilate(t.mask, W, H, Math.max(1, +v.grow)), W, H); layers.push({ name: 'Background (text removed)', canvas: toCanvas(bg) }, { name: `Text (${t.count} words)`, canvas: fromAlpha(src, (i) => t.mask[i]).c }); }
      if (v.mode === 'depth') { const { depth, depthCanvas } = await depthMap(); const n = +v.planes; const sorted = Array.from(depth).sort((x, y) => x - y); const th = [...Array(n - 1)].map((_, k) => sorted[Math.floor(((k + 1) / n) * sorted.length)]);
        const plane = (i) => { const z = depth[i]; let k = 0; while (k < th.length && z > th[k]) k += 1; return k; };
        const farMask = Uint8Array.from({ length: W * H }, (_, i) => (plane(i) > 0 ? 1 : 0)); P('Inpainting far plane…', 75); await U.sleep(10); layers.push({ name: 'Far (background, inpainted)', canvas: toCanvas(inpaint(d, dilate(farMask, W, H, +v.grow), W, H)) });
        for (let k = 1; k < n; k += 1) layers.push({ name: k === n - 1 ? 'Near (foreground)' : `Mid ${k}`, canvas: fromAlpha(src, (i) => (plane(i) === k ? 1 : 0)).c });
        layers.push({ name: 'Depth map', canvas: depthCanvas, hidden: true }); }
      if (v.mode === 'colors') { P('Finding colours…', 20); await U.sleep(10); const pal = U.kmeans(U.samplePixels(img, 220), v.k, 14).map((c) => c.rgb); const asg = new Uint8Array(W * H); for (let i = 0; i < asg.length; i += 1) asg[i] = U.nearest(pal, d[i * 4], d[i * 4 + 1], d[i * 4 + 2]); const counts = pal.map((_, j) => asg.reduce((s, x) => s + (x === j ? 1 : 0), 0));
        pal.map((_, j) => j).sort((x, y) => counts[y] - counts[x]).forEach((j, n) => { const { c, n: px } = fromAlpha(src, (i, r, g, b, al) => (asg[i] === j && al > 10 ? 1 : 0), v.flat ? pal[j] : null); if (px) layers.push({ name: `Colour ${n + 1} ${U.hex(...pal[j])}`, canvas: c }); }); }
      if (v.mode === 'tones') { const band = (lo, hi) => (i, r, g, b, al) => { if (al < 10) return 0; const l = U.lum(r, g, b); const s = 18; return Math.max(0, Math.min(1, (l - lo + s) / s, (hi + s - l) / s)); }; [['Highlights', 170, 255], ['Midtones', 85, 170], ['Shadows', 0, 85]].forEach(([n, lo, hi]) => layers.push({ name: n, canvas: fromAlpha(src, band(lo, hi)).c })); layers.reverse(); }
      if (v.mode === 'lineart') { const g = new Float32Array(W * H); for (let i = 0; i < W * H; i += 1) g[i] = U.lum(d[i * 4], d[i * 4 + 1], d[i * 4 + 2]); const line = blank(); const lx = line.getContext('2d'); const li = lx.createImageData(W, H);
        for (let y = 1; y < H - 1; y += 1) for (let x = 1; x < W - 1; x += 1) { const i = y * W + x; const gx = -g[i - W - 1] - 2 * g[i - 1] - g[i + W - 1] + g[i - W + 1] + 2 * g[i + 1] + g[i + W + 1]; const gy = -g[i - W - 1] - 2 * g[i - W] - g[i - W + 1] + g[i + W - 1] + 2 * g[i + W] + g[i + W + 1]; const m = Math.min(255, Math.hypot(gx, gy)); if (m > 60) li.data[i * 4 + 3] = Math.min(255, m * 1.4); } lx.putImageData(li, 0, 0);
        const pal = U.kmeans(U.samplePixels(img, 160), Math.min(v.k, 12), 12).map((c) => c.rgb); const fill = blank(); const fx = fill.getContext('2d'); const fi = fx.createImageData(W, H); for (let i = 0; i < W * H; i += 1) { const p = pal[U.nearest(pal, d[i * 4], d[i * 4 + 1], d[i * 4 + 2])]; fi.data.set([p[0], p[1], p[2], d[i * 4 + 3]], i * 4); } fx.putImageData(fi, 0, 0); layers.push({ name: 'Colour fill', canvas: fill }, { name: 'Line art', canvas: line }); }
      if (v.orig) layers.unshift({ name: 'Original', canvas: base, hidden: true });
      U.$('.layers', root).innerHTML = `<b>${layers.length} layers</b> (top first) — click 👁 to toggle in preview<br>${[...layers].map((l, i) => [l, i]).reverse().map(([l, i]) => `<div class="row" style="align-items:center;gap:6px;margin-top:4px"><button class="sec small" data-ly="${i}">${l.hidden ? '🙈' : '👁'}</button><canvas data-th="${i}" width="60" height="40" style="border-radius:6px;background:repeating-conic-gradient(#ddd 0 25%,#fff 0 50%) 0/10px 10px"></canvas><span>${U.esc(l.name)}</span></div>`).join('')}`;
      U.$$('[data-th]', root).forEach((c) => { const l = layers[+c.dataset.th]; const x = c.getContext('2d'); const s = Math.min(60 / W, 40 / H); x.drawImage(l.canvas, (60 - W * s) / 2, (40 - H * s) / 2, W * s, H * s); });
      composite(); P(`Done ✓ ${W}×${H}, ${layers.length} layers`, 100);
    } catch (err) { P(err.message || String(err)); }
    e.target.disabled = false;
  };
  function composite() { const pv = U.$('.preview', root); pv.innerHTML = ''; const comp = blank(); const cx = comp.getContext('2d'); layers.forEach((l) => { if (l.hidden) return; cx.globalAlpha = l.opacity ?? 1; cx.globalCompositeOperation = l.blend === 'multiply' ? 'multiply' : 'source-over'; cx.drawImage(l.canvas, 0, 0); }); cx.globalAlpha = 1; cx.globalCompositeOperation = 'source-over'; pv.append(comp); return comp; }
  U.$('.layers', root).addEventListener('click', (e) => { const i = e.target.dataset.ly; if (i == null) return; layers[+i].hidden = !layers[+i].hidden; e.target.textContent = layers[+i].hidden ? '🙈' : '👁'; composite(); });
  U.$('[data-a="psd"]', root).onclick = () => { if (!layers.length) { U.toast('Build the layers first'); return; } const comp = composite();
    const buf = writePsd({ width: base.width, height: base.height, canvas: comp, children: layers.map((l) => ({ name: l.name, canvas: l.canvas, hidden: !!l.hidden, opacity: l.opacity ?? 1, blendMode: l.blend === 'multiply' ? 'multiply' : 'normal' })) });
    U.download(new Blob([buf], { type: 'image/vnd.adobe.photoshop' }), `${U.base(file.name)}_layers.psd`); };
  U.$('[data-a="zip"]', root).onclick = async () => { if (!layers.length) { U.toast('Build the layers first'); return; } const files = []; for (const [i, l] of layers.entries()) files.push({ name: `${String(i + 1).padStart(2, '0')}_${l.name.replace(/[^\w-]+/g, '_')}.png`, blob: await U.canvasBlob(l.canvas) }); await U.zip(files, `${U.base(file.name)}_layers.zip`); };
}
