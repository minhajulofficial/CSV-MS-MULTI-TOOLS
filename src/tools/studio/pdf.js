import { PDFDocument, degrees, rgb, StandardFonts } from 'pdf-lib';
import { U } from './core';
/* eslint-disable no-mixed-operators, no-loop-func, no-sequences, no-unused-expressions, no-param-reassign, no-await-in-loop */

// ───────────────────────────────────────────────────────────────────────────
// PDF Tools — 37 offline operations (pdf-lib, pdf.js, @cantoo/pdf-lib for
// encryption, tesseract.js for OCR). Files never leave the browser
// (OCR downloads its language data once from the tesseract CDN).
// ───────────────────────────────────────────────────────────────────────────
let PJ = null;
// Embed every page; pages with no content stream (blank scans) become empty placeholders instead of failing.
async function embedSafe(d, s) {
  const out = [];
  for (const pg of s.getPages()) {
    try { if (!pg.node.Contents()) throw new Error('empty'); out.push(await d.embedPage(pg)); } catch { const { width, height } = pg.getSize(); out.push({ width, height, blank: true }); }
  }
  return out;
}
async function pdfjs() { if (PJ) return PJ; const lib = await import('pdfjs-dist/build/pdf.mjs'); lib.GlobalWorkerOptions.workerSrc = `https://unpkg.com/pdfjs-dist@${lib.version || '5.6.205'}/build/pdf.worker.min.mjs`; PJ = lib; return lib; }
const SIZES = { A4: [595.28, 841.89], Letter: [612, 792], Legal: [612, 1008], A3: [841.89, 1190.55], A5: [419.53, 595.28] };
const mm = (v) => (v * 72) / 25.4;
const latin = (s) => /^[\x20-\x7E\u00A0-\u00FF\n]*$/.test(s);
const hexRgb = (h) => { const [r, g, b] = U.rgb(h); return rgb(r / 255, g / 255, b / 255); };
const parse = (s, n) => { const out = []; String(s || '').split(',').map((x) => x.trim()).filter(Boolean).forEach((p) => { const m = p.match(/^(\d*)\s*-\s*(\d*)$/); if (m) { const a = m[1] ? +m[1] : 1; const b = m[2] ? +m[2] : n; for (let i = a; i <= Math.min(b, n); i += 1) out.push(i - 1); } else if (+p >= 1 && +p <= n) out.push(+p - 1); }); return out; };
const load = async (f, password) => PDFDocument.load(await f.arrayBuffer(), { ignoreEncryption: true, password });
const blob = async (doc) => new Blob([await doc.save()], { type: 'application/pdf' });

async function render(file, pages, scale, onP) { const lib = await pdfjs(); const pdf = await lib.getDocument({ data: await file.arrayBuffer() }).promise; const out = []; const idx = pages || [...Array(pdf.numPages).keys()];
  for (const i of idx) { onP && onP(`Rendering page ${i + 1}/${pdf.numPages}…`); const pg = await pdf.getPage(i + 1); const vp = pg.getViewport({ scale }); const c = U.canvas(Math.ceil(vp.width), Math.ceil(vp.height)); const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); await pg.render({ canvasContext: x, viewport: vp }).promise; out.push({ i, c, w: vp.width / scale, h: vp.height / scale }); } return out; }
async function textOf(file) { const lib = await pdfjs(); const pdf = await lib.getDocument({ data: await file.arrayBuffer() }).promise; const pages = []; for (let i = 1; i <= pdf.numPages; i += 1) { const tc = await (await pdf.getPage(i)).getTextContent(); let last = null; let s = ''; tc.items.forEach((it) => { const y = it.transform ? it.transform[5] : 0; if (last !== null && Math.abs(y - last) > 2) s += '\n'; s += it.str + (it.hasEOL ? '\n' : ''); last = y; }); pages.push(s.replace(/\n{3,}/g, '\n\n').trim()); } return pages; }
async function canvasesToPDF(cs, quality = 0.88, pageSize) { const doc = await PDFDocument.create(); for (const { c, w, h } of cs) { const jpg = await doc.embedJpg(await (await U.canvasBlob(c, 'image/jpeg', quality)).arrayBuffer()); const [pw, ph] = pageSize || [w || c.width * 0.75, h || c.height * 0.75]; const p = doc.addPage([pw, ph]); p.drawImage(jpg, { x: 0, y: 0, width: pw, height: ph }); } return doc; }
// HTML → page canvases (any script incl. Bangla) using SVG foreignObject rasterisation
async function htmlToCanvases(html, { pageW = 794, pageH = 1123, margin = 48, landscape = false } = {}) {
  if (landscape) [pageW, pageH] = [pageH, pageW]; const inner = pageW - margin * 2; const css = 'body{margin:0;font-family:"Hind Siliguri",Inter,Arial,sans-serif;color:#111;font-size:14px;line-height:1.55}table{border-collapse:collapse;width:100%}td,th{border:1px solid #bbb;padding:4px 6px;font-size:12px;vertical-align:top}th{background:#f1f5f9}img{max-width:100%}h1,h2,h3{line-height:1.25}';
  const holder = document.createElement('div'); holder.style.cssText = `position:fixed;left:-99999px;top:0;width:${inner}px`; holder.innerHTML = `<style>${css}</style>${html}`; document.body.append(holder); await U.sleep(50); const totalH = Math.max(holder.scrollHeight, 10);
  const xhtml = new XMLSerializer().serializeToString(holder); holder.remove(); const scale = 2; const pages = []; const usable = pageH - margin * 2;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${inner}" height="${totalH}"><foreignObject width="100%" height="100%">${xhtml.replace(/position:fixed;left:-99999px;top:0;/, '')}</foreignObject></svg>`;
  // data: URL (not blob:) so Chrome does not taint the canvas for foreignObject
  const img = await U.loadImage(`data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`);
  for (let y = 0; y < totalH; y += usable) { const c = U.canvas(pageW * scale, pageH * scale); const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.drawImage(img, 0, y, inner, Math.min(usable, totalH - y), margin * scale, margin * scale, inner * scale, Math.min(usable, totalH - y) * scale); pages.push({ c, w: (pageW * 72) / 96, h: (pageH * 72) / 96 }); }
  return pages;
}
async function textPNG(doc, text, size, color, fontFam = 'Inter,"Hind Siliguri",Arial') { const c = U.canvas(10, 10); let x = c.getContext('2d'); const px = size * 4; x.font = `600 ${px}px ${fontFam}`; const lines = String(text).split('\n'); const w = Math.max(...lines.map((l) => x.measureText(l).width)) + px * 0.4; const h = lines.length * px * 1.3; c.width = Math.ceil(w); c.height = Math.ceil(h); x = c.getContext('2d'); x.font = `600 ${px}px ${fontFam}`; x.fillStyle = color; x.textBaseline = 'top'; lines.forEach((l, i) => x.fillText(l, px * 0.2, i * px * 1.3)); return { img: await doc.embedPng(await (await U.canvasBlob(c)).arrayBuffer()), w: w / 4, h: h / 4 }; }
async function drawText(doc, page, text, { x, y, size, color = '#000000', opacity = 1, rotate = 0, font }) { if (latin(text)) { const f = font || await doc.embedFont(StandardFonts.HelveticaBold); text.split('\n').forEach((ln, i) => page.drawText(ln, { x, y: y - i * size * 1.2, size, font: f, color: hexRgb(color), opacity, rotate: degrees(rotate) })); return; } const t = await textPNG(doc, text, size, color); page.drawImage(t.img, { x, y: y - t.h + size, width: t.w, height: t.h, opacity, rotate: degrees(rotate) }); }
const textWidth = async (doc, text, size) => { if (latin(text)) { const f = await doc.embedFont(StandardFonts.HelveticaBold); return Math.max(...text.split('\n').map((l) => f.widthOfTextAtSize(l, size))); } const c = U.canvas(10, 10).getContext('2d'); c.font = `600 ${size}px Inter,"Hind Siliguri",Arial`; return c.measureText(text).width; };

const F = {
  range: '<label>Pages (e.g. 1-3,5,8-)<input data-k="range" value="1-"></label>',
  order: '<label style="flex:1">New order (e.g. 3,1,2,4-)<input data-k="order" placeholder="3,1,2,4-"></label>',
  ranges: '<label style="flex:1">Ranges, separated by ; (e.g. 1-3; 4-6; 7-)<input data-k="ranges" value="1-2; 3-"></label>',
  every: '<label>Every N pages<input type="number" data-k="every" value="2" min="1" style="width:80px"></label>',
  angle: '<label>Angle<select data-k="angle"><option>90</option><option>180</option><option>270</option></select></label>',
  copies: '<label>Copies<input type="number" data-k="copies" value="1" min="1" max="20" style="width:70px"></label>',
  after: '<label>After page (0 = at start)<input type="number" data-k="after" value="0" style="width:80px"></label><label>How many<input type="number" data-k="count" value="1" min="1" style="width:70px"></label>',
  revB: '<label class="chk"><input type="checkbox" data-k="revB" checked> Reverse 2nd file (duplex back sides)</label>',
  crop: '<label>Top mm<input type="number" data-k="ct" value="10" style="width:64px"></label><label>Right mm<input type="number" data-k="cr" value="10" style="width:64px"></label><label>Bottom mm<input type="number" data-k="cb" value="10" style="width:64px"></label><label>Left mm<input type="number" data-k="cl" value="10" style="width:64px"></label>',
  size: `<label>Page size<select data-k="psize">${Object.keys(SIZES).map((s) => `<option>${s}</option>`).join('')}</select></label><label>Orientation<select data-k="orient"><option value="auto">Auto</option><option value="portrait">Portrait</option><option value="landscape">Landscape</option></select></label>`,
  fit: '<label>Fit<select data-k="fit"><option value="fit">Fit (keep all)</option><option value="fill">Fill (crop)</option></select></label>',
  nup: '<label>Pages per sheet<select data-k="nup"><option>2</option><option>4</option><option>6</option><option>9</option></select></label>',
  pagesize: '<label>Page size<select data-k="ps"><option value="fit">Same as image</option><option value="A4">A4</option><option value="Letter">Letter</option></select></label><label>Margin (pt)<input type="number" data-k="margin" value="0" style="width:70px"></label>',
  dpi: '<label>DPI<input type="number" data-k="dpi" value="150" min="36" max="600" style="width:80px"></label>',
  imgfmt: '<label>Format<select data-k="imgfmt"><option value="image/jpeg">JPG</option><option value="image/png">PNG</option><option value="image/webp">WebP</option></select></label>',
  quality: '<label>JPG quality<input type="number" data-k="quality" value="0.7" step="0.05" min="0.2" max="1" style="width:70px"></label>',
  ocr: '<label>Language<select data-k="lang"><option value="eng">English</option><option value="ben">Bangla</option><option value="eng+ben">English + Bangla</option><option value="hin">Hindi</option><option value="ara">Arabic</option><option value="spa">Spanish</option><option value="fra">French</option></select></label><label>Output<select data-k="ocrOut"><option value="both">Searchable PDF + TXT</option><option value="pdf">Searchable PDF</option><option value="txt">Text only</option></select></label>',
  html: '<label style="flex:1 1 100%">HTML (or drop an .html file)<textarea data-k="html" rows="6"><h1>Invoice #1024</h1><p>Thank you for your order.</p><table><tr><th>Item</th><th>Qty</th><th>Price</th></tr><tr><td>Vector pack</td><td>1</td><td>$12</td></tr></table></textarea></label>',
  text: '<label style="flex:1 1 100%">Text (or drop a .txt file)<textarea data-k="text" rows="6">Type or paste text here. Bangla works too: আমার সোনার বাংলা।</textarea></label><label>Font size<input type="number" data-k="fsize" value="13" min="6" max="40" style="width:70px"></label>',
  landscape: '<label class="chk"><input type="checkbox" data-k="land"> Landscape</label><label>Margin px<input type="number" data-k="hm" value="48" style="width:70px"></label>',
  wm: '<label style="flex:1">Text<input data-k="wtext" value="CONFIDENTIAL"></label><label>Size<input type="number" data-k="wsize" value="54" style="width:70px"></label><label>Opacity<input type="number" data-k="wop" value="0.18" step="0.02" style="width:70px"></label><label>Colour<input type="color" data-k="wcol" value="#888888"></label><label>Layout<select data-k="wpos"><option value="diag">Diagonal centre</option><option value="center">Centre</option><option value="tile">Tiled</option><option value="bottom">Bottom</option></select></label>',
  wimg: '<label>Watermark image<input type="file" class="wimgIn" accept="image/png,image/jpeg"></label><label>Scale %<input type="number" data-k="wis" value="30" style="width:70px"></label><label>Opacity<input type="number" data-k="wio" value="0.3" step="0.05" style="width:70px"></label><label>Position<select data-k="wip"><option value="center">Centre</option><option value="br">Bottom right</option><option value="bl">Bottom left</option><option value="tr">Top right</option><option value="tile">Tiled</option></select></label>',
  numbers: '<label>Position<select data-k="npos"><option value="bc">Bottom centre</option><option value="br">Bottom right</option><option value="bl">Bottom left</option><option value="tc">Top centre</option><option value="tr">Top right</option><option value="tl">Top left</option></select></label><label>Format<input data-k="nfmt" value="{n} / {total}" style="width:130px"></label><label>Start at<input type="number" data-k="nstart" value="1" style="width:60px"></label><label>Size<input type="number" data-k="nsize" value="11" style="width:60px"></label><label class="chk"><input type="checkbox" data-k="nskip"> Skip first page</label>',
  hf: '<label style="flex:1">Header<input data-k="head" value="{file}"></label><label style="flex:1">Footer<input data-k="foot" value="Page {n} of {total} · {date}"></label><label>Align<select data-k="hal"><option value="c">Centre</option><option value="l">Left</option><option value="r">Right</option></select></label><label>Size<input type="number" data-k="hsize" value="10" style="width:60px"></label>',
  annot: '<label>Page<input type="number" data-k="ap" value="1" min="1" style="width:60px"></label><label>X %<input type="number" data-k="ax" value="10" style="width:60px"></label><label>Y % (from top)<input type="number" data-k="ay" value="10" style="width:60px"></label><label style="flex:1">Note text<input data-k="at" value="Approved ✓"></label><label>Size<input type="number" data-k="as" value="16" style="width:60px"></label><label>Colour<input type="color" data-k="ac" value="#d10000"></label><label>Highlight W %<input type="number" data-k="aw" value="0" style="width:60px"></label><label>H %<input type="number" data-k="ah" value="0" style="width:60px"></label><label>Highlight<input type="color" data-k="ahc" value="#fde047"></label>',
  forms: '<label style="flex:1 1 100%">Field values (name = value) — filled in automatically when you drop a PDF<textarea data-k="fv" rows="6"></textarea></label><label class="chk"><input type="checkbox" data-k="flat"> Flatten after filling</label>',
  meta: '<label>Title<input data-k="title"></label><label>Author<input data-k="author"></label><label>Subject<input data-k="subject"></label><label style="flex:1">Keywords<input data-k="keywords"></label><label>Creator<input data-k="creator"></label>',
  lock: '<label>Open password<input type="password" data-k="upw" autocomplete="new-password"></label><label>Owner password<input type="password" data-k="opw" autocomplete="new-password"></label><label class="chk"><input type="checkbox" data-k="pprint" checked> Allow printing</label><label class="chk"><input type="checkbox" data-k="pcopy"> Allow copying</label><label class="chk"><input type="checkbox" data-k="pmod"> Allow editing</label><label class="chk"><input type="checkbox" data-k="pann" checked> Allow comments</label>',
  unlock: '<label>Password<input type="password" data-k="pw" autocomplete="off"></label>',
};
const OPS = {
  merge: ['Organize', 'Merge PDFs', 'Combine several PDFs in the order you add them.', '', true],
  interleave: ['Organize', 'Interleave two PDFs', 'Alternate pages from two files — perfect for front/back duplex scans.', 'revB', true],
  split: ['Organize', 'Split into single pages', 'Every page becomes its own PDF (ZIP).', ''],
  splitN: ['Organize', 'Split every N pages', 'Cut the document into chunks of N pages.', 'every'],
  splitRanges: ['Organize', 'Split by ranges', 'One PDF per range, e.g. chapters.', 'ranges'],
  extract: ['Organize', 'Extract pages', 'Keep only the pages you list.', 'range'],
  remove: ['Organize', 'Delete pages', 'Remove the pages you list.', 'range'],
  reorder: ['Organize', 'Reorder pages', 'Put pages in a new order.', 'order'],
  reverse: ['Organize', 'Reverse page order', 'Last page first.', ''],
  rotate: ['Organize', 'Rotate pages', 'Rotate selected pages.', 'range,angle'],
  duplicate: ['Organize', 'Duplicate pages', 'Repeat selected pages in place.', 'range,copies'],
  blank: ['Organize', 'Insert blank pages', 'Add empty pages anywhere.', 'after'],
  crop: ['Edit', 'Crop margins', 'Trim margins (mm) from selected pages.', 'range,crop'],
  resize: ['Edit', 'Resize pages', 'Fit every page onto A4, Letter, A3…', 'size,fit'],
  nup: ['Edit', 'N-up (pages per sheet)', 'Print 2, 4, 6 or 9 pages on one sheet.', 'nup,size'],
  watermark: ['Edit', 'Text watermark', 'Diagonal, centred, tiled or footer text. Any language.', 'wm'],
  wimage: ['Edit', 'Image / logo watermark', 'Stamp a PNG/JPG logo on every page.', 'wimg'],
  numbers: ['Edit', 'Page numbers', 'Six positions, custom format and start number.', 'numbers'],
  headerFooter: ['Edit', 'Header & footer', 'Tokens: {n} {total} {date} {file}.', 'hf'],
  annotate: ['Edit', 'Add note / highlight', 'Put a text note and a highlight box on a page.', 'annot'],
  fillForm: ['Edit', 'Fill form fields', 'Fill interactive form fields and optionally flatten.', 'forms'],
  flatten: ['Edit', 'Flatten forms', 'Turn form fields into plain page content.', ''],
  meta: ['Edit', 'Edit metadata', 'Title, author, subject, keywords, creator.', 'meta'],
  stripMeta: ['Edit', 'Remove metadata', 'Clear title, author, keywords and dates for privacy.', ''],
  img2pdf: ['Convert', 'Images → PDF', 'JPG/PNG pages in the order you add them.', 'pagesize', true, 'image/png,image/jpeg'],
  pdf2img: ['Convert', 'PDF → JPG / PNG / WebP', 'Export pages as images at any DPI.', 'range,dpi,imgfmt'],
  pdf2text: ['Convert', 'PDF → Text', 'Extract the text layer to a .txt file.', ''],
  ocr: ['Convert', 'OCR (scanned → searchable)', 'Recognise text in scanned pages; makes a searchable PDF. English, Bangla & more.', 'range,ocr'],
  html2pdf: ['Convert', 'HTML → PDF', 'Paste HTML (tables, headings, Bangla text) and get paged A4.', 'html,landscape', false, '.html,.htm,text/html'],
  excel2pdf: ['Convert', 'Excel / CSV → PDF', 'First sheet of an .xlsx or a .csv rendered as a paged table.', 'landscape', false, '.xlsx,.csv,text/csv'],
  text2pdf: ['Convert', 'Text → PDF', 'Plain text to a clean paged PDF, any language.', 'text,landscape', false, '.txt,text/plain'],
  compare: ['Convert', 'Compare two PDFs', 'Side-by-side visual diff with changed areas highlighted + text changes.', '', true],
  compress: ['Optimize', 'Compress', 'Re-draws pages as JPG — much smaller, text no longer selectable.', 'dpi,quality'],
  grayscale: ['Optimize', 'Convert to grayscale', 'Black & white version for printing.', 'dpi,quality'],
  lock: ['Security', 'Lock with password', 'AES-256 encryption with print/copy/edit permissions.', 'lock'],
  unlock: ['Security', 'Unlock (remove password)', 'Remove the password from a PDF you can open.', 'unlock'],
  info: ['Security', 'PDF info', 'Pages, sizes, metadata, encryption, form fields.', ''],
};
const GROUPS = ['Organize', 'Edit', 'Convert', 'Optimize', 'Security'];

export function mount(root) {
  root.innerHTML = `<div class="card row"><label style="flex:1">Search tools<input class="q" placeholder="merge, ocr, lock, watermark…"></label><label style="flex:2">Operation (${Object.keys(OPS).length})<select class="op">${GROUPS.map((g) => `<optgroup label="${g}">${Object.entries(OPS).filter(([, o]) => o[0] === g).map(([k, o]) => `<option value="${k}">${o[1]}</option>`).join('')}</optgroup>`).join('')}</select></label></div>
   <div class="card"><div class="desc small muted" style="margin-bottom:8px"></div><div class="dz"></div><div class="files small muted" style="margin-top:6px"></div></div><div class="card row ctrls"></div>
   <div class="card row" style="align-items:center"><button data-a="run">▶ Run</button><div class="progress" style="flex:1"><div></div></div><span class="st small muted"></span></div><div class="card out small" style="display:none;white-space:pre-wrap;max-height:420px;overflow:auto"></div>`;
  const $ = (s) => U.$(s, root); let files = []; let wImg = null; const opSel = $('.op'); const st = $('.st'); const bar = $('.progress div'); const outEl = $('.out');
  const ui = () => { const [, , desc, f, multi, acc] = OPS[opSel.value]; files = []; wImg = null; outEl.style.display = 'none'; $('.desc').textContent = desc; $('.files').textContent = ''; const dz = $('.dz'); dz.innerHTML = '';
    dz.append(U.drop({ multiple: !!multi, accept: acc || 'application/pdf', label: multi ? 'Drop files (in order)' : 'Drop a file', onFiles: async (fs) => { files = multi ? [...files, ...fs] : fs; $('.files').textContent = files.map((x, i) => `${i + 1}. ${x.name}`).join('   '); await onDrop(); } }));
    $('.ctrls').innerHTML = f ? f.split(',').map((k) => F[k]).join('') : '<span class="muted small">No settings needed.</span>'; const wi = U.$('.wimgIn', root); if (wi) wi.onchange = async (e) => { wImg = e.target.files[0]; }; st.textContent = ''; bar.style.width = '0'; };
  async function onDrop() {
    const op = opSel.value; const f = files[0]; if (!f) return;
    if (op === 'fillForm') { try { const d = await load(f); const fields = d.getForm().getFields(); const ta = U.$('[data-k="fv"]', root); ta.value = fields.map((x) => { let v = ''; try { v = x.getText ? x.getText() || '' : x.isChecked ? (x.isChecked() ? 'true' : 'false') : x.getSelected ? (x.getSelected() || []).join('|') : ''; } catch { /* */ } return `${x.getName()} = ${v}`; }).join('\n'); st.textContent = `${fields.length} form fields found`; } catch (e) { st.textContent = e.message; } }
    if (op === 'html2pdf' && /\.html?$/i.test(f.name)) U.$('[data-k="html"]', root).value = await f.text();
    if (op === 'text2pdf' && /\.txt$/i.test(f.name)) U.$('[data-k="text"]', root).value = await f.text();
  }
  opSel.onchange = ui; ui();
  $('.q').addEventListener('input', (e) => { const q = e.target.value.toLowerCase(); const hit = Object.entries(OPS).find(([k, o]) => (k + o[1] + o[2]).toLowerCase().includes(q)); if (hit && q) { opSel.value = hit[0]; ui(); } });
  const P = (m, p) => { st.textContent = m; if (p != null) bar.style.width = `${p * 100}%`; };
  const nm = (s) => `${U.base(files[0]?.name || 'document')}${s}`;

  U.$('[data-a="run"]', root).onclick = async (e) => {
    const op = opSel.value; const v = U.vals(root); const needs = !['html2pdf', 'text2pdf'].includes(op); if (needs && !files.length) { U.toast('Add a file first'); return; }
    if (OPS[op][4] && ['interleave', 'compare'].includes(op) && files.length < 2) { U.toast('Add two PDFs'); return; }
    e.target.disabled = true; P('Working…', 0.05); const outs = []; const out = (name, b) => outs.push({ name, blob: b });
    try {
      const f = files[0];
      if (op === 'merge') { const d = await PDFDocument.create(); for (const x of files) { const s = await load(x); (await d.copyPages(s, s.getPageIndices())).forEach((p) => d.addPage(p)); } out('merged.pdf', await blob(d)); }
      if (op === 'interleave') { const a = await load(files[0]); const b = await load(files[1]); const d = await PDFDocument.create(); const ai = a.getPageIndices(); let bi = b.getPageIndices(); if (v.revB) bi = bi.reverse(); const pa = await d.copyPages(a, ai); const pb = await d.copyPages(b, bi); for (let i = 0; i < Math.max(pa.length, pb.length); i += 1) { if (pa[i]) d.addPage(pa[i]); if (pb[i]) d.addPage(pb[i]); } out('interleaved.pdf', await blob(d)); }
      if (op === 'split' || op === 'splitN' || op === 'splitRanges') { const s = await load(f); const n = s.getPageCount(); let groups = []; if (op === 'split') groups = s.getPageIndices().map((i) => [i]); if (op === 'splitN') { const k = Math.max(1, +v.every); for (let i = 0; i < n; i += k) groups.push([...Array(Math.min(k, n - i)).keys()].map((j) => i + j)); } if (op === 'splitRanges') groups = String(v.ranges).split(';').map((r) => parse(r, n)).filter((g) => g.length);
        for (const [gi, g] of groups.entries()) { const d = await PDFDocument.create(); (await d.copyPages(s, g)).forEach((p) => d.addPage(p)); out(nm(`_part${String(gi + 1).padStart(2, '0')}_p${g[0] + 1}-${g[g.length - 1] + 1}.pdf`), await blob(d)); P(`Part ${gi + 1}/${groups.length}`, (gi + 1) / groups.length); } }
      if (['extract', 'reorder', 'duplicate', 'reverse'].includes(op)) { const s = await load(f); const n = s.getPageCount(); let idx = op === 'reorder' ? parse(v.order, n) : op === 'reverse' ? s.getPageIndices().reverse() : parse(v.range, n); if (op === 'duplicate') { const set = new Set(idx); idx = []; for (let i = 0; i < n; i += 1) { idx.push(i); if (set.has(i)) for (let c = 0; c < +v.copies; c += 1) idx.push(i); } } if (!idx.length) throw new Error('Page numbers are not valid'); const d = await PDFDocument.create(); (await d.copyPages(s, idx)).forEach((p) => d.addPage(p)); out(nm(`_${op}.pdf`), await blob(d)); }
      if (op === 'remove') { const d = await load(f); parse(v.range, d.getPageCount()).sort((a, b) => b - a).forEach((i) => d.removePage(i)); out(nm('_removed.pdf'), await blob(d)); }
      if (op === 'rotate') { const d = await load(f); const ps = d.getPages(); parse(v.range, ps.length).forEach((i) => ps[i].setRotation(degrees((ps[i].getRotation().angle + +v.angle) % 360))); out(nm('_rotated.pdf'), await blob(d)); }
      if (op === 'blank') { const d = await load(f); const ref = d.getPage(Math.max(0, Math.min(d.getPageCount() - 1, (+v.after || 1) - 1))).getSize(); for (let i = 0; i < Math.max(1, +v.count); i += 1) d.insertPage(Math.min(+v.after || 0, d.getPageCount()), [ref.width, ref.height]); out(nm('_blank.pdf'), await blob(d)); }
      if (op === 'crop') { const d = await load(f); const ps = d.getPages(); parse(v.range, ps.length).forEach((i) => { const p = ps[i]; const { x, y, width, height } = p.getMediaBox(); const box = [x + mm(+v.cl), y + mm(+v.cb), width - mm(+v.cl) - mm(+v.cr), height - mm(+v.ct) - mm(+v.cb)]; p.setMediaBox(...box); p.setCropBox(...box); }); out(nm('_cropped.pdf'), await blob(d)); }
      if (op === 'resize' || op === 'nup') { const s = await load(f); const d = await PDFDocument.create(); const emb = await embedSafe(d, s); let [W, H] = SIZES[v.psize]; const n = op === 'nup' ? +v.nup : 1; const grid = { 1: [1, 1], 2: [2, 1], 4: [2, 2], 6: [3, 2], 9: [3, 3] }[n];
        const land = v.orient === 'landscape' || (v.orient === 'auto' && (op === 'nup' ? n === 2 || n === 6 : emb[0] && emb[0].width > emb[0].height)); if (land) [W, H] = [H, W];
        for (let i = 0; i < emb.length; i += n) { const page = d.addPage([W, H]); for (let j = 0; j < n && i + j < emb.length; j += 1) { const e2 = emb[i + j]; const cw = W / grid[0]; const chh = H / grid[1]; const cx = (j % grid[0]) * cw; const cy = H - (Math.floor(j / grid[0]) + 1) * chh; const pad = op === 'nup' ? 10 : 0; const k = (v.fit === 'fill' && op === 'resize' ? Math.max : Math.min)((cw - pad * 2) / e2.width, (chh - pad * 2) / e2.height); if (!e2.blank) page.drawPage(e2, { x: cx + (cw - e2.width * k) / 2, y: cy + (chh - e2.height * k) / 2, width: e2.width * k, height: e2.height * k }); } }
        out(nm(op === 'nup' ? `_${n}up.pdf` : `_${v.psize}.pdf`), await blob(d)); }
      if (op === 'watermark') { const d = await load(f); const size = +v.wsize; const tw = await textWidth(d, v.wtext, size);
        for (const p of d.getPages()) { const { width: w, height: h } = p.getSize(); const o = { size, color: v.wcol, opacity: +v.wop };
          if (v.wpos === 'diag') await drawText(d, p, v.wtext, { ...o, x: w / 2 - tw * 0.35, y: h / 2 - tw * 0.35, rotate: 45 });
          if (v.wpos === 'center') await drawText(d, p, v.wtext, { ...o, x: w / 2 - tw / 2, y: h / 2 });
          if (v.wpos === 'bottom') await drawText(d, p, v.wtext, { ...o, size: size / 3, x: w / 2 - tw / 6, y: 24 });
          if (v.wpos === 'tile') for (let yy = 40; yy < h; yy += size * 3) for (let xx = -tw; xx < w; xx += tw + size * 2) await drawText(d, p, v.wtext, { ...o, size: size * 0.6, x: xx + ((yy / (size * 3)) % 2) * tw / 2, y: yy, rotate: 30 }); }
        out(nm('_watermarked.pdf'), await blob(d)); }
      if (op === 'wimage') { if (!wImg) throw new Error('Choose a watermark image'); const d = await load(f); const bytes = await wImg.arrayBuffer(); const im = /png/i.test(wImg.type) ? await d.embedPng(bytes) : await d.embedJpg(bytes);
        d.getPages().forEach((p) => { const { width: w, height: h } = p.getSize(); const iw = w * (+v.wis / 100); const ih = iw * im.height / im.width; const pos = { center: [(w - iw) / 2, (h - ih) / 2], br: [w - iw - 24, 24], bl: [24, 24], tr: [w - iw - 24, h - ih - 24] }[v.wip];
          if (v.wip === 'tile') { for (let yy = 0; yy < h; yy += ih * 1.6) for (let xx = 0; xx < w; xx += iw * 1.6) p.drawImage(im, { x: xx, y: yy, width: iw, height: ih, opacity: +v.wio }); } else p.drawImage(im, { x: pos[0], y: pos[1], width: iw, height: ih, opacity: +v.wio }); });
        out(nm('_logo.pdf'), await blob(d)); }
      if (op === 'numbers' || op === 'headerFooter') { const d = await load(f); const ps = d.getPages(); const total = ps.length; const date = new Date().toLocaleDateString();
        for (const [i, p] of ps.entries()) { if (op === 'numbers' && v.nskip && i === 0) continue; const { width: w, height: h } = p.getSize(); const tok = (s) => String(s).replace(/\{n\}/g, i + (op === 'numbers' ? +v.nstart : 1)).replace(/\{total\}/g, total).replace(/\{date\}/g, date).replace(/\{file\}/g, U.base(f.name));
          const put = async (txt, top, al, size) => { if (!txt) return; const tw = await textWidth(d, txt, size); const x = al === 'l' ? 36 : al === 'r' ? w - tw - 36 : (w - tw) / 2; await drawText(d, p, txt, { x, y: top ? h - 28 : 20, size, color: '#333333' }); };
          if (op === 'numbers') await put(tok(v.nfmt), v.npos[0] === 't', { c: 'c', r: 'r', l: 'l' }[v.npos[1]], +v.nsize); else { await put(tok(v.head), true, v.hal, +v.hsize); await put(tok(v.foot), false, v.hal, +v.hsize); } }
        out(nm(op === 'numbers' ? '_numbered.pdf' : '_header_footer.pdf'), await blob(d)); }
      if (op === 'annotate') { const d = await load(f); const p = d.getPage(Math.max(0, Math.min(d.getPageCount() - 1, +v.ap - 1))); const { width: w, height: h } = p.getSize(); const x = (w * +v.ax) / 100; const y = h - (h * +v.ay) / 100;
        if (+v.aw > 0 && +v.ah > 0) p.drawRectangle({ x, y: y - (h * +v.ah) / 100, width: (w * +v.aw) / 100, height: (h * +v.ah) / 100, color: hexRgb(v.ahc), opacity: 0.4 });
        if (v.at) await drawText(d, p, v.at, { x: x + 4, y: y - +v.as, size: +v.as, color: v.ac }); out(nm('_annotated.pdf'), await blob(d)); }
      if (op === 'fillForm' || op === 'flatten') { const d = await load(f); const form = d.getForm(); if (op === 'fillForm') { String(v.fv).split('\n').forEach((ln) => { const i = ln.indexOf('='); if (i < 0) return; const k = ln.slice(0, i).trim(); const val = ln.slice(i + 1).trim(); try { const fl = form.getField(k); if (fl.setText) fl.setText(val); else if (fl.check) { if (/^(true|yes|1|on|x)$/i.test(val)) fl.check(); else fl.uncheck(); } else if (fl.select) fl.select(val.split('|').length > 1 && fl.getOptions ? val.split('|') : val); } catch { /* unknown field */ } }); }
        if (op === 'flatten' || v.flat) form.flatten(); out(nm(op === 'flatten' ? '_flattened.pdf' : '_filled.pdf'), await blob(d)); }
      if (op === 'meta') { const d = await load(f); if (v.title) d.setTitle(v.title); if (v.author) d.setAuthor(v.author); if (v.subject) d.setSubject(v.subject); if (v.keywords) d.setKeywords(v.keywords.split(',').map((s) => s.trim())); if (v.creator) d.setCreator(v.creator); d.setProducer('CSV Tree PDF Tools'); out(nm('_meta.pdf'), await blob(d)); }
      if (op === 'stripMeta') { const d = await load(f, undefined); ['setTitle', 'setAuthor', 'setSubject', 'setCreator', 'setProducer'].forEach((m) => d[m]('')); d.setKeywords([]); const epoch = new Date(0); d.setCreationDate(epoch); d.setModificationDate(epoch); out(nm('_clean.pdf'), new Blob([await d.save({ updateFieldAppearances: false })], { type: 'application/pdf' })); }
      if (op === 'img2pdf') { const d = await PDFDocument.create(); const m = +v.margin || 0; for (const x of files) { const b = await x.arrayBuffer(); const im = /png/i.test(x.type) ? await d.embedPng(b) : await d.embedJpg(b); let [W, H] = v.ps === 'fit' ? [im.width + 2 * m, im.height + 2 * m] : SIZES[v.ps]; if (v.ps !== 'fit' && im.width > im.height) [W, H] = [H, W]; const k = Math.min((W - 2 * m) / im.width, (H - 2 * m) / im.height); d.addPage([W, H]).drawImage(im, { x: (W - im.width * k) / 2, y: (H - im.height * k) / 2, width: im.width * k, height: im.height * k }); } out('images.pdf', await blob(d)); }
      if (op === 'pdf2img') { const s = await load(f); const ex = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' }[v.imgfmt]; const r = await render(f, parse(v.range, s.getPageCount()), (+v.dpi || 150) / 72, (m) => P(m)); for (const x of r) out(nm(`_p${x.i + 1}.${ex}`), await U.canvasBlob(x.c, v.imgfmt, 0.92)); }
      if (op === 'pdf2text') { const pages = await textOf(f); const txt = pages.map((t, i) => `----- Page ${i + 1} -----\n${t}`).join('\n\n'); outEl.style.display = 'block'; outEl.textContent = txt.slice(0, 20000); out(nm('.txt'), new Blob([txt], { type: 'text/plain' })); }
      if (op === 'ocr') { const s = await load(f); const idx = parse(v.range, s.getPageCount()); P('Loading OCR engine (first time downloads the language data)…', 0.05); const T = await import('tesseract.js'); const worker = await T.createWorker(v.lang, 1, { logger: (m) => { if (m.status && m.progress != null) P(`${m.status} ${Math.round(m.progress * 100)}%`); } });
        const doc = await PDFDocument.create(); let txt = ''; try { const pages = await render(f, idx, 2.2, (m) => P(m)); for (const [k, pg] of pages.entries()) { P(`Recognising page ${pg.i + 1} (${k + 1}/${pages.length})…`, (k + 0.5) / pages.length); const r = await worker.recognize(pg.c, {}, { text: true, pdf: v.ocrOut !== 'txt' }); txt += `----- Page ${pg.i + 1} -----\n${r.data.text}\n\n`; if (r.data.pdf) { const pd = await PDFDocument.load(new Uint8Array(r.data.pdf)); (await doc.copyPages(pd, pd.getPageIndices())).forEach((p) => doc.addPage(p)); } } } finally { await worker.terminate(); }
        outEl.style.display = 'block'; outEl.textContent = txt.slice(0, 20000); if (v.ocrOut !== 'pdf') out(nm('_ocr.txt'), new Blob([txt], { type: 'text/plain' })); if (v.ocrOut !== 'txt' && doc.getPageCount()) out(nm('_searchable.pdf'), await blob(doc)); }
      if (op === 'html2pdf' || op === 'text2pdf' || op === 'excel2pdf') { let html = '';
        if (op === 'html2pdf') html = v.html; if (op === 'text2pdf') html = `<div style="white-space:pre-wrap;font-size:${+v.fsize}px">${U.esc(v.text)}</div>`;
        if (op === 'excel2pdf') { let rows; if (/\.csv$/i.test(f.name)) { const t = await f.text(); rows = t.replace(/\r/g, '').split('\n').filter((l) => l.trim()).map((l) => { const out2 = []; let cell = ''; let q = false; for (let i = 0; i < l.length; i += 1) { const ch = l[i]; if (q) { if (ch === '"' && l[i + 1] === '"') { cell += '"'; i += 1; } else if (ch === '"') q = false; else cell += ch; } else if (ch === '"') q = true; else if (ch === ',' || ch === ';') { out2.push(cell); cell = ''; } else cell += ch; } out2.push(cell); return out2; }); } else { const { readSheet } = await import('read-excel-file/browser'); const res = await readSheet(f); rows = Array.isArray(res) ? res : (res.data || res.rows || []); }
          html = `<h3>${U.esc(U.base(f.name))}</h3><table>${rows.map((r, i) => `<tr>${r.map((c) => `<${i ? 'td' : 'th'}>${U.esc(c instanceof Date ? c.toLocaleDateString() : c ?? '')}</${i ? 'td' : 'th'}>`).join('')}</tr>`).join('')}</table>`; }
        P('Laying out pages…', 0.3); const pages = await htmlToCanvases(html, { landscape: !!v.land, margin: +v.hm || 48 }); const d = await canvasesToPDF(pages, 0.92); out(`${op === 'html2pdf' ? 'html' : op === 'text2pdf' ? 'text' : U.base(f.name)}.pdf`, await blob(d)); }
      if (op === 'compare') { const [a, b] = files; P('Rendering both files…', 0.1); const ra = await render(a, null, 1.3); const rb = await render(b, null, 1.3); const n = Math.max(ra.length, rb.length); const outC = []; const summary = []; const ta = await textOf(a); const tb = await textOf(b);
        for (let i = 0; i < n; i += 1) { const A = ra[i]?.c; const Bc = rb[i]?.c; const W = Math.max(A?.width || 0, Bc?.width || 0); const H = Math.max(A?.height || 0, Bc?.height || 0); const c = U.canvas(W * 3 + 40, H + 60); const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.fillStyle = '#111'; x.font = 'bold 22px sans-serif'; x.fillText(`Page ${i + 1}: ${a.name}`, 10, 30); x.fillText(b.name, W + 30, 30); x.fillText('Differences', W * 2 + 50, 30);
          if (A) x.drawImage(A, 0, 50); if (Bc) x.drawImage(Bc, W + 20, 50); let changed = 0;
          if (A && Bc) { const da = A.getContext('2d').getImageData(0, 0, W, H).data; const db = Bc.getContext('2d').getImageData(0, 0, W, H).data; const dc = U.canvas(W, H); const dx = dc.getContext('2d'); const id = dx.createImageData(W, H); for (let p = 0; p < da.length; p += 4) { const diff = Math.abs(da[p] - db[p]) + Math.abs(da[p + 1] - db[p + 1]) + Math.abs(da[p + 2] - db[p + 2]); const g = (da[p] + da[p + 1] + da[p + 2]) / 3; if (diff > 60) { id.data[p] = 255; id.data[p + 1] = 0; id.data[p + 2] = 60; id.data[p + 3] = 255; changed += 1; } else { id.data[p] = id.data[p + 1] = id.data[p + 2] = 255 - (255 - g) * 0.25; id.data[p + 3] = 255; } } dx.putImageData(id, 0, 0); x.drawImage(dc, W * 2 + 40, 50); }
          const pct = A && Bc ? (changed / (W * H)) * 100 : 100; const la = new Set((ta[i] || '').split('\n').map((s) => s.trim()).filter(Boolean)); const lb = new Set((tb[i] || '').split('\n').map((s) => s.trim()).filter(Boolean)); const added = [...lb].filter((l) => !la.has(l)); const removed = [...la].filter((l) => !lb.has(l));
          summary.push(`Page ${i + 1}: ${!A ? 'only in second file' : !Bc ? 'only in first file' : pct < 0.01 ? 'identical' : `${pct.toFixed(2)}% pixels changed`}${added.length ? `\n  + ${added.slice(0, 8).join('\n  + ')}` : ''}${removed.length ? `\n  − ${removed.slice(0, 8).join('\n  − ')}` : ''}`); outC.push({ c, w: c.width * 0.75 / 1.3, h: c.height * 0.75 / 1.3 }); P(`Compared page ${i + 1}/${n}`, (i + 1) / n); }
        outEl.style.display = 'block'; outEl.textContent = summary.join('\n'); out('comparison.pdf', await blob(await canvasesToPDF(outC, 0.85))); out('comparison.txt', new Blob([summary.join('\n')], { type: 'text/plain' })); }
      if (op === 'compress' || op === 'grayscale') { const r = await render(f, null, (+v.dpi || 110) / 72, (m) => P(m)); if (op === 'grayscale') r.forEach(({ c }) => { const x = c.getContext('2d'); const id = x.getImageData(0, 0, c.width, c.height); for (let p = 0; p < id.data.length; p += 4) { const g = id.data[p] * 0.299 + id.data[p + 1] * 0.587 + id.data[p + 2] * 0.114; id.data[p] = id.data[p + 1] = id.data[p + 2] = g; } x.putImageData(id, 0, 0); }); const d = await canvasesToPDF(r, +v.quality || 0.7); const b2 = await blob(d); P(`${(f.size / 1024).toFixed(0)} KB → ${(b2.size / 1024).toFixed(0)} KB`); out(nm(op === 'compress' ? '_compressed.pdf' : '_grayscale.pdf'), b2); }
      if (op === 'lock' || op === 'unlock') { const C = await import('@cantoo/pdf-lib'); if (op === 'lock') { if (!v.upw && !v.opw) throw new Error('Enter at least one password'); const d = await C.PDFDocument.load(await f.arrayBuffer()); d.encrypt({ userPassword: v.upw || '', ownerPassword: v.opw || v.upw, permissions: { printing: v.pprint ? 'highResolution' : false, copying: !!v.pcopy, modifying: !!v.pmod, annotating: !!v.pann, fillingForms: !!v.pann, contentAccessibility: true, documentAssembly: !!v.pmod } }); out(nm('_locked.pdf'), new Blob([await d.save()], { type: 'application/pdf' })); }
        else { const d = await C.PDFDocument.load(await f.arrayBuffer(), { password: v.pw }); const clean = await C.PDFDocument.create(); (await clean.copyPages(d, d.getPageIndices())).forEach((p) => clean.addPage(p)); out(nm('_unlocked.pdf'), new Blob([await clean.save()], { type: 'application/pdf' })); } }
      if (op === 'info') { const d = await load(f); let fields = 0; try { fields = d.getForm().getFields().length; } catch { /* */ } outEl.style.display = 'block';
        outEl.textContent = `${f.name}\nPages: ${d.getPageCount()} · Size: ${(f.size / 1024).toFixed(1)} KB · Encrypted: ${d.isEncrypted ? 'yes' : 'no'} · Form fields: ${fields}\nTitle: ${d.getTitle() || '-'}\nAuthor: ${d.getAuthor() || '-'}\nSubject: ${d.getSubject() || '-'}\nKeywords: ${d.getKeywords() || '-'}\nCreator: ${d.getCreator() || '-'} · Producer: ${d.getProducer() || '-'}\nCreated: ${d.getCreationDate() || '-'} · Modified: ${d.getModificationDate() || '-'}\n\n${d.getPages().slice(0, 200).map((p, i) => { const s = p.getSize(); return `Page ${i + 1}: ${s.width.toFixed(0)}×${s.height.toFixed(0)} pt (${(s.width / 72 * 25.4).toFixed(0)}×${(s.height / 72 * 25.4).toFixed(0)} mm)${p.getRotation().angle ? ` · rotated ${p.getRotation().angle}°` : ''}`; }).join('\n')}`; }
      if (outs.length === 1) U.download(outs[0].blob, outs[0].name); else if (outs.length > 1) await U.zip(outs, nm(`_${op}.zip`));
      P(`Done ✓${outs.length ? ` (${outs.length} file${outs.length > 1 ? 's' : ''})` : ''}`, 1);
    } catch (err) { st.innerHTML = `<span class="bad">${U.esc(/password/i.test(err.message) ? 'Wrong or missing password.' : err.message)}</span>`; }
    e.target.disabled = false;
  };
}
