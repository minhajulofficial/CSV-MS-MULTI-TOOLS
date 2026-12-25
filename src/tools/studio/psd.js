import { writePsd } from 'ag-psd';
import { U } from './core';
/* eslint-disable no-mixed-operators, no-loop-func, no-sequences, no-unused-expressions */

// Image to PSD (LayerGen): split an image into editable Photoshop layers —
// colour separation, AI subject / background, tonal bands or line art +
// colour — and download a real layered .psd. All in the browser.
export function mount(root) {
  root.innerHTML = `<div class="split"><div><div class="card dz"></div><div class="card col ctrls">
    <label>Layer mode<select data-k="mode"><option value="colors">Colour separation (one layer per colour)</option><option value="subject">AI subject + background</option><option value="tones">Shadows / midtones / highlights</option><option value="lineart">Line art + colour fill</option></select></label>
    ${U.range('k', 'Colour layers', 2, 24, 1, 8)}
    <label class="chk"><input type="checkbox" data-k="flat"> Flat colours (posterised) instead of original pixels</label>
    <label class="chk"><input type="checkbox" data-k="orig" checked> Keep original as a hidden bottom layer</label>
    <label>Max size<select data-k="max"><option value="2000">2000 px</option><option value="4000" selected>4000 px</option><option value="0">Original</option></select></label></div>
    <div class="card col"><div class="row"><button data-a="go">▶ Build layers</button><button class="sec" data-a="psd">⬇ Download PSD</button><button class="sec" data-a="zip">PNG layers (ZIP)</button></div>
    <div class="progress"><div></div></div><div class="small muted st">Add an image to start.</div></div></div>
    <div class="col"><div class="preview"><span class="muted">Layer preview</span></div><div class="card layers small"></div></div></div>`;
  const ctr = U.$('.ctrls', root); U.bindShow(ctr);
  const st = U.$('.st', root); const bar = U.$('.progress div', root);
  let file = null; let img = null; let layers = []; let base = null;

  U.$('.dz', root).append(U.drop({ label: 'Drop an image (JPG, PNG, WebP)', onFiles: async (f) => { file = f[0]; img = await U.fileToImage(file); layers = []; st.textContent = `${file.name} ready — choose a mode and build.`; const pv = U.$('.preview', root); pv.innerHTML = ''; const i = new Image(); i.src = img.src; pv.append(i); } }));
  const blank = () => U.canvas(base.width, base.height);
  const fromMask = (src, test, flatRGB) => {
    const c = blank(); const x = c.getContext('2d'); const out = x.createImageData(c.width, c.height); const d = src.data; const o = out.data; let n = 0;
    for (let p = 0; p < d.length; p += 4) { const a = test(p / 4, d[p], d[p + 1], d[p + 2], d[p + 3]); if (a > 0) { n += 1; if (flatRGB) { o[p] = flatRGB[0]; o[p + 1] = flatRGB[1]; o[p + 2] = flatRGB[2]; } else { o[p] = d[p]; o[p + 1] = d[p + 1]; o[p + 2] = d[p + 2]; } o[p + 3] = Math.round(d[p + 3] * a); } }
    x.putImageData(out, 0, 0); return { c, n };
  };

  U.$('[data-a="go"]', root).onclick = async (e) => {
    if (!img) { U.toast('Add an image first'); return; }
    const v = U.vals(ctr); e.target.disabled = true; layers = []; bar.style.width = '10%';
    try {
      base = U.imgToCanvas(img, +v.max || 0); const bx = base.getContext('2d'); const src = bx.getImageData(0, 0, base.width, base.height);
      if (v.mode === 'colors') {
        st.textContent = 'Finding colours…'; await U.sleep(20);
        const pal = U.kmeans(U.samplePixels(img, 220), v.k, 14).map((c) => c.rgb);
        const asg = new Uint8Array(base.width * base.height); const d = src.data;
        for (let i = 0; i < asg.length; i += 1) asg[i] = U.nearest(pal, d[i * 4], d[i * 4 + 1], d[i * 4 + 2]);
        const counts = pal.map((_, j) => asg.reduce((s, a) => s + (a === j ? 1 : 0), 0));
        const orderIdx = pal.map((_, j) => j).sort((a, b) => counts[b] - counts[a]);
        orderIdx.forEach((j, n) => { const { c, n: px } = fromMask(src, (i, r, g, b, a) => (asg[i] === j && a > 10 ? 1 : 0), v.flat ? pal[j] : null); if (px) layers.push({ name: `Colour ${n + 1} ${U.hex(...pal[j])}`, canvas: c }); bar.style.width = `${20 + 70 * (n / pal.length)}%`; });
      }
      if (v.mode === 'tones') {
        const band = (lo, hi) => (i, r, g, b, a) => { if (a < 10) return 0; const l = U.lum(r, g, b); const s = 18; return Math.max(0, Math.min(1, (l - lo + s) / s, (hi + s - l) / s)); };
        [['Shadows', 0, 85], ['Midtones', 85, 170], ['Highlights', 170, 255]].forEach(([n, lo, hi]) => layers.push({ name: n, canvas: fromMask(src, band(lo, hi)).c }));
        layers.reverse();
      }
      if (v.mode === 'lineart') {
        const W = base.width; const H = base.height; const g = new Float32Array(W * H); const d = src.data;
        for (let i = 0; i < W * H; i += 1) g[i] = U.lum(d[i * 4], d[i * 4 + 1], d[i * 4 + 2]);
        const line = blank(); const lx = line.getContext('2d'); const li = lx.createImageData(W, H);
        for (let y = 1; y < H - 1; y += 1) for (let x = 1; x < W - 1; x += 1) { const i = y * W + x; const gx = -g[i - W - 1] - 2 * g[i - 1] - g[i + W - 1] + g[i - W + 1] + 2 * g[i + 1] + g[i + W + 1]; const gy = -g[i - W - 1] - 2 * g[i - W] - g[i - W + 1] + g[i + W - 1] + 2 * g[i + W] + g[i + W + 1]; const m = Math.min(255, Math.hypot(gx, gy)); if (m > 60) { li.data[i * 4 + 3] = Math.min(255, m * 1.4); } }
        lx.putImageData(li, 0, 0);
        const pal = U.kmeans(U.samplePixels(img, 160), Math.min(v.k, 12), 12).map((c) => c.rgb); const fill = blank(); const fx = fill.getContext('2d'); const fi = fx.createImageData(W, H);
        for (let i = 0; i < W * H; i += 1) { const p = pal[U.nearest(pal, d[i * 4], d[i * 4 + 1], d[i * 4 + 2])]; fi.data[i * 4] = p[0]; fi.data[i * 4 + 1] = p[1]; fi.data[i * 4 + 2] = p[2]; fi.data[i * 4 + 3] = d[i * 4 + 3]; }
        fx.putImageData(fi, 0, 0);
        layers.push({ name: 'Colour fill', canvas: fill }, { name: 'Line art', canvas: line });
      }
      if (v.mode === 'subject') {
        st.textContent = 'Loading the AI cut-out model (first time ~40 MB)…';
        const { removeBackground } = await import('@imgly/background-removal');
        const blob = await removeBackground(await U.canvasBlob(base), { output: { format: 'image/png' }, progress: (k, c, t) => { if (t) st.textContent = `Model download ${Math.round((100 * c) / t)}%`; } });
        const cut = U.imgToCanvas(await U.loadImage(URL.createObjectURL(blob))); const cd = cut.getContext('2d').getImageData(0, 0, cut.width, cut.height).data;
        const bg = fromMask(src, (i, r, g, b, a) => (a > 10 ? 1 - cd[i * 4 + 3] / 255 : 0)).c;
        layers.push({ name: 'Background (subject removed)', canvas: bg }, { name: 'Subject', canvas: cut });
      }
      if (v.orig) layers.unshift({ name: 'Original', canvas: base, hidden: true });
      U.$('.layers', root).innerHTML = `<b>${layers.length} layers</b> (top first)<br>${[...layers].reverse().map((l) => `${l.hidden ? '🙈' : '👁'} ${U.esc(l.name)}`).join('<br>')}`;
      const pv = U.$('.preview', root); pv.innerHTML = ''; const comp = blank(); const cx = comp.getContext('2d'); layers.forEach((l) => { if (!l.hidden) cx.drawImage(l.canvas, 0, 0); }); pv.append(comp);
      st.textContent = `Done ✓ ${base.width}×${base.height}`; bar.style.width = '100%';
    } catch (err) { st.textContent = err.message; }
    e.target.disabled = false;
  };
  U.$('[data-a="psd"]', root).onclick = () => {
    if (!layers.length) { U.toast('Build the layers first'); return; }
    const comp = blank(); const cx = comp.getContext('2d'); layers.forEach((l) => { if (!l.hidden) cx.drawImage(l.canvas, 0, 0); });
    const buf = writePsd({ width: base.width, height: base.height, canvas: comp, children: layers.map((l) => ({ name: l.name, canvas: l.canvas, hidden: !!l.hidden })) });
    U.download(new Blob([buf], { type: 'image/vnd.adobe.photoshop' }), `${U.base(file.name)}_layers.psd`);
  };
  U.$('[data-a="zip"]', root).onclick = async () => {
    if (!layers.length) { U.toast('Build the layers first'); return; }
    const files = []; for (const [i, l] of layers.entries()) files.push({ name: `${String(i + 1).padStart(2, '0')}_${l.name.replace(/[^\w-]+/g, '_')}.png`, blob: await U.canvasBlob(l.canvas) });
    await U.zip(files, `${U.base(file.name)}_layers.zip`);
  };
}
