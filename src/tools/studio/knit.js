import { PDFDocument, rgb } from 'pdf-lib';
import { U } from './core';
/* eslint-disable no-mixed-operators, no-loop-func, no-sequences, no-unused-expressions, no-param-reassign */

// ───────────────────────────────────────────────────────────────────────────
// Knit Pattern Studio — image → stitch chart, or paint from scratch.
// Tools: pencil, eraser, bucket, eyedropper, line, rectangle, motif stamp;
// undo/redo; mirror drawing; flip; palette management & colour reduction.
// Views: chart, knit preview, cross-stitch preview, split, repeat (3×3).
// Exports: PNG chart / PNG pattern / SVG / PDF (vector) / EPS (vector) / CSV /
// project JSON. Gauge → finished size in cm.
// ───────────────────────────────────────────────────────────────────────────
const SYM = '·●▲■◆★✚✖○△□◇☆♥♣♠♦#@%&$+=~^';
const M = (rows) => rows.map((r) => [...r].map((c) => (c === '#' ? 1 : c === '+' ? 2 : 0)));
const MOTIFS = {
  Heart: M(['.##.##.', '#######', '#######', '.#####.', '..###..', '...#...']),
  Star: M(['...#...', '...#...', '#######', '.#####.', '..###..', '.##.##.', '#.....#']),
  Snowflake: M(['#..#..#', '.#.#.#.', '..###..', '#######', '..###..', '.#.#.#.', '#..#..#']),
  Tree: M(['...+...', '...#...', '..###..', '.#####.', '..###..', '.#####.', '#######', '...#...']),
  Diamond: M(['...#...', '..#.#..', '.#.+.#.', '#.+++.#', '.#.+.#.', '..#.#..', '...#...']),
  Reindeer: M(['#.#....', '.#.....', '.##....', '.######', '..#####', '..#...#', '..#...#']),
  Flower: M(['.#.#.', '#####', '.#+#.', '#####', '.#.#.', '..#..', '.##..']),
  'Cat face': M(['#.....#', '##...##', '#######', '#.#.#.#', '#######', '.#####.']),
  'Zigzag band': M(['#...#...#...', '.#.#.#.#.#.#', '..#...#...#.']),
  'Fair Isle band': M(['#.#.#.#.#.#.', '.+.+.+.+.+.+', '#.#.#.#.#.#.']),
  Bow: M(['##...##', '###.###', '.#####.', '..#+#..', '.#####.', '###.###', '##...##']),
};

export function mount(root) {
  let W = 60; let H = 50; let grid = new Uint8Array(W * H); let pal = [[245, 240, 230], [30, 64, 120], [200, 40, 50], [250, 250, 250]]; let active = 1;
  let tool = 'pencil'; let hist = []; let fut = []; let img = null; let view = 'split'; let lineStart = null; let hover = null;
  root.innerHTML = `<div class="split" style="grid-template-columns:330px minmax(0,1fr)"><div>
    <div class="card col"><h3>🧶 Start</h3><div class="dz"></div>
      <div class="row">${U.range('st', 'Stitches wide', 10, 300, 1, 60)}${U.range('colors', 'Colours', 2, 24, 1, 6)}</div>
      <div class="row"><label class="chk"><input type="checkbox" class="dither"> Dither</label><button data-a="convert">Convert image</button></div>
      <div class="row"><label>W<input type="number" class="nw" value="60" min="4" max="400" style="width:64px"></label><label>H<input type="number" class="nh" value="50" min="4" max="400" style="width:64px"></label><button class="sec" data-a="blank">New blank</button><button class="sec" data-a="resize">Resize</button></div></div>
    <div class="card col"><h3>✏ Tools</h3>
      <div class="row tools">${[['pencil', '✏ Pencil'], ['eraser', '⌫ Eraser'], ['bucket', '🪣 Fill'], ['picker', '💧 Eyedropper'], ['line', '／ Line'], ['rect', '▭ Rectangle'], ['stamp', '❖ Motif']].map(([k, n]) => `<button class="${k === 'pencil' ? '' : 'sec'} small" data-t="${k}">${n}</button>`).join('')}</div>
      <div class="row"><label>Brush<input type="range" class="brush" min="1" max="7" value="1"></label><label>Mirror<select class="mirror"><option value="">Off</option><option value="h">Horizontal</option><option value="v">Vertical</option><option value="hv">Both</option></select></label></div>
      <div class="row"><label style="flex:1">Motif<select class="motif">${Object.keys(MOTIFS).map((m) => `<option>${m}</option>`).join('')}</select></label><label>Size ×<input type="number" class="mscale" value="1" min="1" max="6" style="width:52px"></label></div>
      <div class="row"><button class="sec small" data-a="undo">↶ Undo</button><button class="sec small" data-a="redo">↷ Redo</button><button class="sec small" data-a="flipH">⇋ Flip H</button><button class="sec small" data-a="flipV">⇵ Flip V</button><button class="sec small" data-a="clear">Clear</button></div></div>
    <div class="card col"><h3>🎨 Palette <span class="small muted">(click = active, right-click = delete)</span></h3><div class="row pal"></div>
      <div class="row"><button class="sec small" data-a="addc">+ Colour</button><button class="sec small" data-a="reduce">Reduce to</button><input type="number" class="redN" value="4" min="2" max="24" style="width:56px"><button class="sec small" data-a="merge">Merge similar</button></div></div>
    <div class="card col"><h3>📏 Gauge & stats</h3><div class="row"><label>Stitches / 10 cm<input type="number" class="gs" value="22" style="width:70px"></label><label>Rows / 10 cm<input type="number" class="gr" value="30" style="width:70px"></label></div><div class="small stats"></div></div>
    <div class="card col"><h3>⬇ Export</h3>
      <div class="row"><button data-a="pngChart">PNG chart</button><button class="sec" data-a="pngPat">PNG pattern</button><button class="sec" data-a="svg">SVG</button></div>
      <div class="row"><button class="sec" data-a="pdf">PDF (vector)</button><button class="sec" data-a="eps">EPS (vector)</button><button class="sec" data-a="csv">CSV</button></div>
      <div class="row"><label>Pattern px / stitch<input type="number" class="pxs" value="20" min="1" max="100" style="width:60px"></label><label class="chk"><input type="checkbox" class="tile3"> 3×3 seamless tile</label></div>
      <div class="row"><button class="sec small" data-a="save">Save project</button><label class="small">Open<input type="file" class="projIn" accept=".json,.knit" style="width:110px"></label></div></div>
  </div><div style="position:sticky;top:70px"><div class="card row" style="padding:8px;align-items:center">${[['chart', 'Chart'], ['knit', 'Knit preview'], ['xstitch', 'Cross-stitch'], ['split', 'Split'], ['repeat', 'Repeat 3×3']].map(([k, n]) => `<button class="${k === view ? '' : 'sec'} small" data-v="${k}">${n}</button>`).join('')}<span style="flex:1"></span><label class="chk small"><input type="checkbox" class="sym"> Symbols</label><label class="chk small"><input type="checkbox" class="nums" checked> Numbers</label><label class="small">Stitch ratio<select class="ratio"><option value="1">1:1</option><option value="0.8" selected>Knit 5:4</option><option value="0.75">4:3</option></select></label><label class="small">Zoom<input type="range" class="zoom" min="4" max="40" value="12"></label></div>
    <div class="preview" style="align-items:flex-start;justify-content:flex-start;overflow:auto;max-height:78vh;background:var(--sf-panel)"><div class="views row" style="flex-wrap:nowrap;align-items:flex-start;gap:16px"><canvas class="chart" style="max-width:none;max-height:none;cursor:crosshair;touch-action:none"></canvas><canvas class="pv" style="max-width:none;max-height:none"></canvas></div></div></div></div>`;
  const $ = (s) => U.$(s, root); const ch = $('.chart'); const pv = $('.pv'); const cx = ch.getContext('2d'); const px = pv.getContext('2d');
  const hex = (c) => U.hex(...c); const idx = (x, y) => y * W + x;
  const snap = () => { hist.push({ grid: grid.slice(), W, H, pal: pal.map((c) => c.slice()) }); if (hist.length > 80) hist.shift(); fut = []; };
  const restore = (s) => { grid = s.grid; W = s.W; H = s.H; pal = s.pal; };
  const cell = () => +$('.zoom').value; const ratio = () => +$('.ratio').value; const margin = () => ($('.nums').checked ? 26 : 2);

  // ── conversion ──
  function convert() {
    if (!img) { U.toast('Drop an image first'); return; } snap(); const vv = U.vals(root); W = Math.round(vv.st); const [iw, ih] = U.imgSize(img); H = Math.max(1, Math.round(W * ih / iw * ratio()));
    const c = U.canvas(W, H); const x = c.getContext('2d'); x.drawImage(img, 0, 0, W, H); const d = x.getImageData(0, 0, W, H).data; const P = []; for (let i = 0; i < d.length; i += 4) P.push([d[i], d[i + 1], d[i + 2]]);
    pal = U.kmeans(P, vv.colors, 14).map((k) => k.rgb); grid = new Uint8Array(W * H);
    if ($('.dither').checked) { const buf = P.map((p) => p.slice()); for (let y = 0; y < H; y += 1) for (let xx = 0; xx < W; xx += 1) { const i = idx(xx, y); const p = buf[i]; const n = U.nearest(pal, ...p); grid[i] = n; const e = [0, 1, 2].map((k) => p[k] - pal[n][k]); [[1, 0, 7], [-1, 1, 3], [0, 1, 5], [1, 1, 1]].forEach(([dx, dy, w]) => { const X2 = xx + dx; const Y2 = y + dy; if (X2 >= 0 && X2 < W && Y2 < H) { const q = buf[idx(X2, Y2)]; for (let k = 0; k < 3; k += 1) q[k] += (e[k] * w) / 16; } }); } } else P.forEach((p, i) => { grid[i] = U.nearest(pal, ...p); });
    active = Math.min(active, pal.length - 1); $('.nw').value = W; $('.nh').value = H; all();
  }
  // ── drawing ──
  function drawChart() {
    const c = cell(); const cw = c; const chh = c * ratio(); const m = margin(); ch.width = W * cw + m * 2; ch.height = H * chh + m * 2; cx.fillStyle = '#fff'; cx.fillRect(0, 0, ch.width, ch.height);
    for (let y = 0; y < H; y += 1) for (let x = 0; x < W; x += 1) { cx.fillStyle = hex(pal[grid[idx(x, y)]] || [255, 0, 255]); cx.fillRect(m + x * cw, m + y * chh, cw + 0.5, chh + 0.5); }
    if ($('.sym').checked && c >= 9) { cx.font = `${Math.round(chh * 0.62)}px sans-serif`; cx.textAlign = 'center'; cx.textBaseline = 'middle'; for (let y = 0; y < H; y += 1) for (let x = 0; x < W; x += 1) { const k = grid[idx(x, y)]; const p = pal[k]; cx.fillStyle = U.lum(...p) > 140 ? '#000' : '#fff'; cx.fillText(SYM[k % SYM.length], m + x * cw + cw / 2, m + y * chh + chh / 2); } }
    if (c >= 5) { for (let i = 0; i <= W; i += 1) { cx.fillStyle = i % 10 === 0 ? 'rgba(0,0,0,.9)' : 'rgba(0,0,0,.25)'; cx.fillRect(m + i * cw - (i % 10 ? 0 : 0.5), m, i % 10 ? 1 : 2, H * chh); } for (let j = 0; j <= H; j += 1) { cx.fillStyle = j % 10 === 0 ? 'rgba(0,0,0,.9)' : 'rgba(0,0,0,.25)'; cx.fillRect(m, m + j * chh - (j % 10 ? 0 : 0.5), W * cw, j % 10 ? 1 : 2); } }
    if ($('.nums').checked) { cx.fillStyle = '#333'; cx.font = '10px sans-serif'; cx.textAlign = 'center'; cx.textBaseline = 'middle'; for (let i = 10; i <= W; i += 10) cx.fillText(String(W - i + 1), m + (W - i) * cw + cw / 2, m / 2); for (let j = 10; j <= H; j += 10) cx.fillText(String(j), m / 2, m + (H - j) * chh + chh / 2); }
    if (hover && tool === 'stamp') { const mot = motif(); cx.globalAlpha = 0.55; mot.forEach((r, yy) => r.forEach((v, xx) => { if (!v) return; cx.fillStyle = hex(pal[v === 2 ? Math.min(pal.length - 1, active + 1) : active]); cx.fillRect(m + (hover[0] + xx) * cw, m + (hover[1] + yy) * chh, cw, chh); })); cx.globalAlpha = 1; }
  }
  function drawPreview(mode) {
    const c = Math.max(6, cell()); const rep = mode === 'repeat' ? 3 : 1; const cw = c; const chh = c * ratio();
    pv.width = W * cw * rep; pv.height = H * chh * rep; const x = px;
    if (mode === 'xstitch') { x.fillStyle = '#f7f3ea'; x.fillRect(0, 0, pv.width, pv.height); x.strokeStyle = 'rgba(0,0,0,.08)'; for (let i = 0; i <= W; i += 1) { x.beginPath(); x.moveTo(i * cw, 0); x.lineTo(i * cw, pv.height); x.stroke(); } for (let j = 0; j <= H; j += 1) { x.beginPath(); x.moveTo(0, j * chh); x.lineTo(pv.width, j * chh); x.stroke(); }
      x.lineCap = 'round'; x.lineWidth = Math.max(1.5, cw * 0.28); for (let y = 0; y < H; y += 1) for (let xx = 0; xx < W; xx += 1) { const k = grid[idx(xx, y)]; if (k === 0) continue; const p = pal[k]; x.strokeStyle = hex(p); const a = xx * cw + cw * 0.18; const b = y * chh + chh * 0.18; const e = cw * 0.64; const f = chh * 0.64; x.beginPath(); x.moveTo(a, b); x.lineTo(a + e, b + f); x.moveTo(a + e, b); x.lineTo(a, b + f); x.stroke(); }
      return; }
    for (let ry = 0; ry < rep; ry += 1) for (let rx = 0; rx < rep; rx += 1) for (let y = 0; y < H; y += 1) for (let xx = 0; xx < W; xx += 1) {
      const p = pal[grid[idx(xx, y)]]; const ox = (rx * W + xx) * cw; const oy = (ry * H + y) * chh;
      if (mode === 'repeat' || mode === 'chartonly') { x.fillStyle = hex(p); x.fillRect(ox, oy, cw + 0.5, chh + 0.5); continue; }
      x.fillStyle = hex(p.map((v) => v * 0.55)); x.fillRect(ox, oy, cw + 0.5, chh + 0.5);
      const light = hex(p.map((v) => Math.min(255, v * 1.12 + 8))); const mid = hex(p);
      [[-1, light], [1, mid]].forEach(([s, col]) => { const g = x.createLinearGradient(ox, oy, ox, oy + chh); g.addColorStop(0, col); g.addColorStop(1, hex(p.map((v) => v * 0.75))); x.fillStyle = g; x.beginPath(); x.ellipse(ox + cw / 2 + s * cw * 0.22, oy + chh * 0.55, cw * 0.27, chh * 0.62, s * 0.55, 0, Math.PI * 2); x.fill(); });
    }
    if (mode === 'repeat') { x.strokeStyle = 'rgba(255,0,80,.7)'; x.setLineDash([6, 4]); x.lineWidth = 2; x.strokeRect(W * cw, H * chh, W * cw, H * chh); x.setLineDash([]); }
  }
  function drawPal() { $('.pal').innerHTML = pal.map((c, i) => { const n = grid.reduce((s, v) => s + (v === i ? 1 : 0), 0); return `<label title="${n} stitches" style="align-items:center;gap:2px;${i === active ? 'outline:3px solid var(--sf-acc);border-radius:8px' : ''}"><input type="color" data-pc="${i}" value="${hex(c)}" style="width:40px"><span class="small">${SYM[i % SYM.length]} ${n}</span></label>`; }).join(''); }
  function drawStats() { const gs = +$('.gs').value || 22; const gr = +$('.gr').value || 30; $('.stats').innerHTML = `${W} × ${H} stitches = <b>${(W * H).toLocaleString()}</b> · ${pal.length} colours<br>Finished size ≈ <b>${((W / gs) * 10).toFixed(1)} × ${((H / gr) * 10).toFixed(1)} cm</b> (${((W / gs) * 10 / 2.54).toFixed(1)} × ${((H / gr) * 10 / 2.54).toFixed(1)} in)`; }
  function all() { drawChart(); const show = view === 'split' || view === 'knit' || view === 'xstitch' || view === 'repeat'; ch.style.display = view === 'chart' || view === 'split' ? 'block' : 'none'; pv.style.display = show ? 'block' : 'none'; if (show) drawPreview(view === 'split' ? 'knit' : view); drawPal(); drawStats(); }
  // ── editing ──
  const cellAt = (e) => { const r = ch.getBoundingClientRect(); const sx = ch.width / r.width; const sy = ch.height / r.height; const m = margin(); const x = Math.floor(((e.clientX - r.left) * sx - m) / cell()); const y = Math.floor(((e.clientY - r.top) * sy - m) / (cell() * ratio())); return [x, y]; };
  const setPx = (x, y, v) => { const b = +$('.brush').value; const mir = $('.mirror').value; const pts = []; for (let dy = 0; dy < b; dy += 1) for (let dx = 0; dx < b; dx += 1) pts.push([x + dx - Math.floor(b / 2), y + dy - Math.floor(b / 2)]);
    pts.forEach(([a, c]) => { const list = [[a, c]]; if (mir.includes('h')) list.push([W - 1 - a, c]); if (mir.includes('v')) list.push([a, H - 1 - c]); if (mir === 'hv') list.push([W - 1 - a, H - 1 - c]); list.forEach(([p, q]) => { if (p >= 0 && q >= 0 && p < W && q < H) grid[idx(p, q)] = v; }); }); };
  const flood = (x, y, v) => { const from = grid[idx(x, y)]; if (from === v) return; const stack = [[x, y]]; while (stack.length) { const [a, b] = stack.pop(); if (a < 0 || b < 0 || a >= W || b >= H || grid[idx(a, b)] !== from) continue; grid[idx(a, b)] = v; stack.push([a + 1, b], [a - 1, b], [a, b + 1], [a, b - 1]); } };
  const lineCells = (a, b) => { const out = []; let [x0, y0] = a; const [x1, y1] = b; const dx = Math.abs(x1 - x0); const dy = -Math.abs(y1 - y0); const sx = x0 < x1 ? 1 : -1; const sy = y0 < y1 ? 1 : -1; let err = dx + dy; for (;;) { out.push([x0, y0]); if (x0 === x1 && y0 === y1) break; const e2 = 2 * err; if (e2 >= dy) { err += dy; x0 += sx; } if (e2 <= dx) { err += dx; y0 += sy; } } return out; };
  const motif = () => { const m = MOTIFS[$('.motif').value]; const k = Math.max(1, +$('.mscale').value || 1); const out = []; m.forEach((r) => { for (let i = 0; i < k; i += 1) { const row = []; r.forEach((v) => { for (let j = 0; j < k; j += 1) row.push(v); }); out.push(row); } }); return out; };
  let painting = false; let lastCell = null;
  ch.addEventListener('pointerdown', (e) => {
    const [x, y] = cellAt(e); if (x < 0 || y < 0 || x >= W || y >= H) return; const v = tool === 'eraser' ? 0 : active;
    if (tool === 'picker') { active = grid[idx(x, y)]; setTool('pencil'); drawPal(); return; }
    snap();
    if (tool === 'bucket') { flood(x, y, active); all(); return; }
    if (tool === 'stamp') { motif().forEach((r, yy) => r.forEach((mv, xx) => { if (mv && x + xx < W && y + yy < H) grid[idx(x + xx, y + yy)] = mv === 2 ? Math.min(pal.length - 1, active + 1) : active; })); all(); return; }
    if (tool === 'line' || tool === 'rect') { lineStart = [x, y]; return; }
    painting = true; lastCell = [x, y]; setPx(x, y, v); drawChart(); ch.setPointerCapture(e.pointerId);
  });
  ch.addEventListener('pointermove', (e) => { const [x, y] = cellAt(e); if (tool === 'stamp') { hover = [x, y]; drawChart(); } if (!painting) return; const v = tool === 'eraser' ? 0 : active; lineCells(lastCell, [x, y]).forEach(([a, b]) => setPx(a, b, v)); lastCell = [x, y]; drawChart(); });
  ch.addEventListener('pointerup', (e) => { if (lineStart) { const [x, y] = cellAt(e); const v = active; if (tool === 'line') lineCells(lineStart, [Math.max(0, Math.min(W - 1, x)), Math.max(0, Math.min(H - 1, y))]).forEach(([a, b]) => setPx(a, b, v)); else { const [x0, y0] = lineStart; for (let yy = Math.min(y0, y); yy <= Math.max(y0, y); yy += 1) for (let xx = Math.min(x0, x); xx <= Math.max(x0, x); xx += 1) if (xx >= 0 && yy >= 0 && xx < W && yy < H) grid[idx(xx, yy)] = v; } lineStart = null; } painting = false; all(); });
  ch.addEventListener('pointerleave', () => { hover = null; if (tool === 'stamp') drawChart(); });
  ch.addEventListener('contextmenu', (e) => e.preventDefault());
  const setTool = (t) => { tool = t; U.$$('[data-t]', root).forEach((b) => b.classList.toggle('sec', b.dataset.t !== t)); };
  U.$$('[data-t]', root).forEach((b) => { b.onclick = () => setTool(b.dataset.t); });
  U.$$('[data-v]', root).forEach((b) => { b.onclick = () => { view = b.dataset.v; U.$$('[data-v]', root).forEach((x) => x.classList.toggle('sec', x.dataset.v !== view)); all(); }; });
  $('.pal').addEventListener('click', (e) => { const i = e.target.closest('label')?.querySelector('[data-pc]')?.dataset.pc; if (i != null) { active = +i; drawPal(); } });
  $('.pal').addEventListener('input', (e) => { const i = e.target.dataset.pc; if (i == null) return; pal[+i] = U.rgb(e.target.value); all(); });
  $('.pal').addEventListener('contextmenu', (e) => { e.preventDefault(); const i = +e.target.closest('label')?.querySelector('[data-pc]')?.dataset.pc; if (Number.isNaN(i) || pal.length <= 2) return; snap(); for (let k = 0; k < grid.length; k += 1) { if (grid[k] === i) grid[k] = 0; else if (grid[k] > i) grid[k] -= 1; } pal.splice(i, 1); active = Math.min(active, pal.length - 1); all(); });
  const B = (a) => U.$(`[data-a="${a}"]`, root);
  B('addc').onclick = () => { if (pal.length >= SYM.length) return; pal.push(U.rgb(U.hsl2hex(Math.random() * 360, 60, 50))); active = pal.length - 1; drawPal(); };
  B('reduce').onclick = () => { const n = Math.max(2, +$('.redN').value); if (n >= pal.length) return; snap(); const P = []; grid.forEach((v) => P.push(pal[v])); const np = U.kmeans(P, n, 12).map((k) => k.rgb); const map = pal.map((c) => U.nearest(np, ...c)); grid = grid.map((v) => map[v]); pal = np; active = Math.min(active, pal.length - 1); all(); };
  B('merge').onclick = () => { snap(); let changed = true; while (changed) { changed = false; for (let i = 0; i < pal.length && !changed; i += 1) for (let j = i + 1; j < pal.length && !changed; j += 1) { const d = Math.hypot(...pal[i].map((v, k) => v - pal[j][k])); if (d < 40) { for (let k = 0; k < grid.length; k += 1) { if (grid[k] === j) grid[k] = i; else if (grid[k] > j) grid[k] -= 1; } pal.splice(j, 1); changed = true; } } } active = Math.min(active, pal.length - 1); all(); };
  B('undo').onclick = () => { if (!hist.length) return; fut.push({ grid: grid.slice(), W, H, pal: pal.map((c) => c.slice()) }); restore(hist.pop()); all(); };
  B('redo').onclick = () => { if (!fut.length) return; hist.push({ grid: grid.slice(), W, H, pal: pal.map((c) => c.slice()) }); restore(fut.pop()); all(); };
  B('flipH').onclick = () => { snap(); const g = new Uint8Array(W * H); for (let y = 0; y < H; y += 1) for (let x = 0; x < W; x += 1) g[idx(x, y)] = grid[idx(W - 1 - x, y)]; grid = g; all(); };
  B('flipV').onclick = () => { snap(); const g = new Uint8Array(W * H); for (let y = 0; y < H; y += 1) for (let x = 0; x < W; x += 1) g[idx(x, y)] = grid[idx(x, H - 1 - y)]; grid = g; all(); };
  B('clear').onclick = () => { snap(); grid.fill(0); all(); };
  B('blank').onclick = () => { snap(); W = Math.max(4, Math.min(400, +$('.nw').value)); H = Math.max(4, Math.min(400, +$('.nh').value)); grid = new Uint8Array(W * H); all(); };
  B('resize').onclick = () => { snap(); const nw = Math.max(4, Math.min(400, +$('.nw').value)); const nh = Math.max(4, Math.min(400, +$('.nh').value)); const g = new Uint8Array(nw * nh); for (let y = 0; y < Math.min(H, nh); y += 1) for (let x = 0; x < Math.min(W, nw); x += 1) g[y * nw + x] = grid[idx(x, y)]; W = nw; H = nh; grid = g; all(); };
  B('convert').onclick = convert;
  window.addEventListener('keydown', onKey); function onKey(e) { if (!root.isConnected || e.target.closest('input,textarea,select')) return; if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') { e.preventDefault(); (e.shiftKey ? B('redo') : B('undo')).click(); } const k = { p: 'pencil', e: 'eraser', f: 'bucket', i: 'picker', l: 'line', r: 'rect', m: 'stamp' }[e.key]; if (k && !e.ctrlKey) setTool(k); }
  ['.sym', '.nums', '.ratio', '.zoom', '.gs', '.gr'].forEach((s) => $(s).addEventListener('input', all));
  $('.dz').append(U.drop({ label: 'Drop an image to convert into a chart', onFiles: async (f) => { img = await U.fileToImage(f[0]); convert(); } }));

  // ── exports ──
  const name = 'knit_pattern';
  const chartCanvas = () => { const c = U.canvas(1, 1); const cs = Math.max(14, cell()); const m = 30; const cw = cs; const chh = cs * ratio(); const legend = Math.ceil(pal.length / 4) * 34 + 30; c.width = W * cw + m * 2; c.height = H * chh + m * 2 + legend; const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height);
    for (let y = 0; y < H; y += 1) for (let xx = 0; xx < W; xx += 1) { x.fillStyle = hex(pal[grid[idx(xx, y)]]); x.fillRect(m + xx * cw, m + y * chh, cw + 0.5, chh + 0.5); }
    if ($('.sym').checked) { x.font = `${Math.round(chh * 0.6)}px sans-serif`; x.textAlign = 'center'; x.textBaseline = 'middle'; for (let y = 0; y < H; y += 1) for (let xx = 0; xx < W; xx += 1) { const k = grid[idx(xx, y)]; x.fillStyle = U.lum(...pal[k]) > 140 ? '#000' : '#fff'; x.fillText(SYM[k % SYM.length], m + xx * cw + cw / 2, m + y * chh + chh / 2); } }
    for (let i = 0; i <= W; i += 1) { x.fillStyle = i % 10 ? 'rgba(0,0,0,.3)' : '#000'; x.fillRect(m + i * cw, m, i % 10 ? 1 : 2, H * chh); } for (let j = 0; j <= H; j += 1) { x.fillStyle = j % 10 ? 'rgba(0,0,0,.3)' : '#000'; x.fillRect(m, m + j * chh, W * cw, j % 10 ? 1 : 2); }
    x.fillStyle = '#333'; x.font = '11px sans-serif'; x.textAlign = 'center'; for (let i = 10; i <= W; i += 10) x.fillText(String(i), m + W * cw - (i - 0.5) * cw, m / 2); for (let j = 10; j <= H; j += 10) x.fillText(String(j), m / 2, m + H * chh - (j - 0.5) * chh);
    const ly = m * 2 + H * chh; x.textAlign = 'left'; x.font = '13px sans-serif'; pal.forEach((p, i) => { const n = grid.reduce((s, v) => s + (v === i ? 1 : 0), 0); const lx = m + (i % 4) * 190; const yy = ly + Math.floor(i / 4) * 34; x.fillStyle = hex(p); x.fillRect(lx, yy, 24, 24); x.strokeStyle = '#000'; x.strokeRect(lx, yy, 24, 24); x.fillStyle = '#000'; x.fillText(`${SYM[i % SYM.length]}  ${hex(p)}  ${n} st`, lx + 32, yy + 16); }); return c; };
  B('pngChart').onclick = async () => U.download(await U.canvasBlob(chartCanvas()), `${name}_chart.png`);
  B('pngPat').onclick = async () => { const s = Math.max(1, +$('.pxs').value); const rep = $('.tile3').checked ? 3 : 1; const c = U.canvas(W * s * rep, Math.round(H * s * ratio()) * rep); const x = c.getContext('2d'); const hh = Math.round(s * ratio()); for (let ry = 0; ry < rep; ry += 1) for (let rx = 0; rx < rep; rx += 1) for (let y = 0; y < H; y += 1) for (let xx = 0; xx < W; xx += 1) { x.fillStyle = hex(pal[grid[idx(xx, y)]]); x.fillRect((rx * W + xx) * s, (ry * H + y) * hh, s, hh); } U.download(await U.canvasBlob(c), `${name}_${rep > 1 ? 'tile' : 'pattern'}.png`); };
  const runs = () => { const out = []; for (let y = 0; y < H; y += 1) { let x0 = 0; for (let x = 1; x <= W; x += 1) { if (x === W || grid[idx(x, y)] !== grid[idx(x0, y)]) { out.push([x0, y, x - x0, grid[idx(x0, y)]]); x0 = x; } } } return out; };
  B('svg').onclick = () => { const cw = 10; const chh = 10 * ratio(); const rs = runs(); let s = rs.map(([x, y, w, k]) => `<rect x="${x * cw}" y="${(y * chh).toFixed(2)}" width="${w * cw}" height="${chh.toFixed(2)}" fill="${hex(pal[k])}"/>`).join(''); let gl = ''; for (let i = 0; i <= W; i += 1) gl += `<line x1="${i * cw}" y1="0" x2="${i * cw}" y2="${(H * chh).toFixed(2)}" stroke="#000" stroke-opacity="${i % 10 ? 0.25 : 1}" stroke-width="${i % 10 ? 0.4 : 1.2}"/>`; for (let j = 0; j <= H; j += 1) gl += `<line x1="0" y1="${(j * chh).toFixed(2)}" x2="${W * cw}" y2="${(j * chh).toFixed(2)}" stroke="#000" stroke-opacity="${j % 10 ? 0.25 : 1}" stroke-width="${j % 10 ? 0.4 : 1.2}"/>`; U.download(new Blob([`<svg xmlns="http://www.w3.org/2000/svg" width="${W * cw}" height="${(H * chh).toFixed(2)}" viewBox="0 0 ${W * cw} ${(H * chh).toFixed(2)}" shape-rendering="crispEdges"><g>${s}</g><g>${gl}</g></svg>`], { type: 'image/svg+xml' }), `${name}.svg`); s = null; };
  B('eps').onclick = () => { const cw = 10; const chh = 10 * ratio(); const Ht = H * chh; const rs = runs(); let ps = `%!PS-Adobe-3.0 EPSF-3.0\n%%BoundingBox: 0 0 ${Math.ceil(W * cw)} ${Math.ceil(Ht)}\n%%Title: Knit pattern\n%%Creator: CSV Tree Knit Studio\n%%EndComments\n/r { newpath moveto dup 0 rlineto exch 0 exch rlineto neg 0 rlineto closepath fill } bind def\n`;
    rs.forEach(([x, y, w, k]) => { const [R, G, Bc] = pal[k].map((v) => (v / 255).toFixed(3)); ps += `${R} ${G} ${Bc} setrgbcolor ${chh.toFixed(2)} ${(w * cw).toFixed(2)} ${(x * cw).toFixed(2)} ${(Ht - (y + 1) * chh).toFixed(2)} r\n`; });
    ps += '0 0 0 setrgbcolor\n'; for (let i = 0; i <= W; i += 1) ps += `${i % 10 ? 0.4 : 1.2} setlinewidth newpath ${i * cw} 0 moveto ${i * cw} ${Ht.toFixed(2)} lineto stroke\n`; for (let j = 0; j <= H; j += 1) ps += `${j % 10 ? 0.4 : 1.2} setlinewidth newpath 0 ${(Ht - j * chh).toFixed(2)} moveto ${W * cw} ${(Ht - j * chh).toFixed(2)} lineto stroke\n`; ps += 'showpage\n%%EOF\n';
    U.download(new Blob([ps], { type: 'application/postscript' }), `${name}.eps`); };
  B('pdf').onclick = async () => { const doc = await PDFDocument.create(); const pageW = 595; const pageH = 842; const m = 36; const cs = Math.min((pageW - m * 2) / W, (pageH - m * 2 - 120) / (H * ratio())); const chh = cs * ratio(); const page = doc.addPage([pageW, pageH]); const top = pageH - m;
    runs().forEach(([x, y, w, k]) => { const [r, g, b] = pal[k].map((v) => v / 255); page.drawRectangle({ x: m + x * cs, y: top - (y + 1) * chh, width: w * cs, height: chh, color: rgb(r, g, b) }); });
    for (let i = 0; i <= W; i += 1) page.drawLine({ start: { x: m + i * cs, y: top }, end: { x: m + i * cs, y: top - H * chh }, thickness: i % 10 ? 0.2 : 0.8, color: rgb(0, 0, 0), opacity: i % 10 ? 0.4 : 1 }); for (let j = 0; j <= H; j += 1) page.drawLine({ start: { x: m, y: top - j * chh }, end: { x: m + W * cs, y: top - j * chh }, thickness: j % 10 ? 0.2 : 0.8, color: rgb(0, 0, 0), opacity: j % 10 ? 0.4 : 1 });
    const ly = top - H * chh - 30; pal.forEach((p, i) => { const n = grid.reduce((s, v) => s + (v === i ? 1 : 0), 0); const lx = m + (i % 4) * 130; const yy = ly - Math.floor(i / 4) * 22; page.drawRectangle({ x: lx, y: yy, width: 14, height: 14, color: rgb(...p.map((v) => v / 255)), borderColor: rgb(0, 0, 0), borderWidth: 0.5 }); page.drawText(`${hex(p)}  ${n} st`, { x: lx + 20, y: yy + 3, size: 9 }); });
    page.drawText(`${W} x ${H} stitches`, { x: m, y: m / 2, size: 9 }); U.download(new Blob([await doc.save()], { type: 'application/pdf' }), `${name}.pdf`); };
  B('csv').onclick = () => { const rows = []; for (let y = 0; y < H; y += 1) rows.push([...grid.slice(y * W, (y + 1) * W)].map((g) => g + 1)); U.text(U.csv([['# colours', ...pal.map((p, i) => `${i + 1}=${hex(p)}`)], ...rows]), `${name}_grid.csv`, 'text/csv'); };
  B('save').onclick = () => U.text(JSON.stringify({ W, H, pal, grid: [...grid], ratio: ratio() }), `${name}.knit.json`, 'application/json');
  $('.projIn').onchange = async (e) => { try { const j = JSON.parse(await e.target.files[0].text()); snap(); W = j.W; H = j.H; pal = j.pal; grid = Uint8Array.from(j.grid); if (j.ratio) $('.ratio').value = String(j.ratio); all(); } catch { U.toast('Not a valid project file'); } };

  // starter pattern: a simple sweater band with motifs
  for (let x = 0; x < W; x += 1) { grid[idx(x, 2)] = 2; grid[idx(x, H - 3)] = 2; }
  MOTIFS.Snowflake.forEach((r, yy) => r.forEach((v, xx) => { [6, 26, 46].forEach((ox) => { if (v) grid[idx(ox + xx, 8 + yy)] = 1; }); }));
  MOTIFS.Tree.forEach((r, yy) => r.forEach((v, xx) => { [16, 36].forEach((ox) => { if (v) grid[idx(ox + xx, 24 + yy)] = v === 2 ? 2 : 1; }); }));
  MOTIFS.Heart.forEach((r, yy) => r.forEach((v, xx) => { [6, 26, 46].forEach((ox) => { if (v) grid[idx(ox + xx, 38 + yy)] = 2; }); }));
  all();
  return () => window.removeEventListener('keydown', onKey);
}
