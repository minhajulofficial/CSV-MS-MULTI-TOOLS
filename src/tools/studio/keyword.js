import { U } from './core';
import ADOBE_TOP_KEYWORDS from '../../data/adobeTopKeywords';
/* eslint-disable no-mixed-operators, no-loop-func, no-sequences, no-unused-expressions */

// ───────────────────────────────────────────────────────────────────────────
// Keyword Tool — competitor analyser, live extractor & density analyser,
// built-in Adobe Stock keyword explorer, smart negative-keyword filter and a
// 50-tag set builder with Top-10 priority sorting and agency CSV export.
// Fully offline.
// ───────────────────────────────────────────────────────────────────────────
const VOL = new Map(ADOBE_TOP_KEYWORDS.map((x) => [x.k.toLowerCase(), x.v || 0]));
const STOP = new Set('a an the and or of to in on at by for with from as is are was were be been it its this that these those into over under up down out off about above below near very more most some any each other such than too can will just your you our we they their there here what when where which who how why not no yes also via using use used new old one two three'.split(' '));
const SPAM = new Set('best amazing awesome beautiful nice cool great perfect high quality hd 4k 8k free download image images photo photos picture pictures stock royalty-free royalty generated ai-generated wallpaper hq premium top trending viral'.split(' '));
const norm = (s) => s.toLowerCase().replace(/[^\p{L}\p{N}\s\-&']/gu, ' ').replace(/\s+/g, ' ').trim();

export function mount(root) {
  let set = U.store.get('kwSet', []);
  root.innerHTML = `
  <div class="grid2">
   <div class="card col"><h3>📊 Competitor analyser</h3>
    <div class="small muted">Paste the keywords of top-selling assets — one asset per line, comma separated (copy them from the top 10–20 Adobe Stock / Freepik results for your term).</div>
    <textarea data-k="comp" style="min-height:150px" placeholder="sunset, beach, ocean, summer...&#10;beach, palm, tropical, summer..."></textarea>
    <div class="row"><label>Show<select data-k="sortC"><option value="freq">Most used</option><option value="pos">Earliest position</option><option value="vol">Search volume</option><option value="az">A–Z</option></select></label><label>Min %<input type="number" data-k="minPct" value="0" min="0" max="100" style="width:64px"></label><label class="chk"><input type="checkbox" data-k="phr"> Phrases only</label><button data-a="an">Analyse</button><button class="sec" data-a="addTopC">+ Add top to set</button></div>
    <div class="res" style="max-height:360px;overflow:auto"></div></div>
   <div class="card col"><h3>✍ Live extractor</h3>
    <div class="small muted">Paste a title, description or any text — keywords and 2-word phrases are extracted and ranked live.</div>
    <textarea data-k="src" style="min-height:110px" placeholder="Smiling young woman working on laptop in a bright modern office with copy space"></textarea>
    <div class="ex small" style="max-height:220px;overflow:auto"></div>
    <h3 style="margin-top:6px">🔎 Adobe Stock keyword explorer</h3>
    <div class="row"><label style="flex:1">Search ${ADOBE_TOP_KEYWORDS.length.toLocaleString()} built-in keywords<input data-k="q" placeholder="christmas, ramadan, business…"></label><label>Min volume<input type="number" data-k="minV" value="0" style="width:80px"></label></div>
    <div class="exp small" style="max-height:200px;overflow:auto"></div></div>
  </div>
  <div class="card col"><h3>🏷 Tag set builder <span class="small muted set-count"></span></h3>
    <div class="small muted">Click any keyword above to add it here. Adobe Stock weights the first 10 keywords most — use “Priority sort”, then drag the order with ▲▼.</div>
    <div class="row"><label class="chk"><input type="checkbox" data-k="negTM" checked> Remove trademarks</label><label class="chk"><input type="checkbox" data-k="negSpam" checked> Remove spam / filler</label><label class="chk"><input type="checkbox" data-k="negStop" checked> Remove stop words</label><label style="flex:1">My negative words<input data-k="neg" placeholder="comma separated"></label><label>Max tags<input type="number" data-k="max" value="49" min="5" max="50" style="width:64px"></label></div>
    <div class="row"><button data-a="prio">⚡ Priority sort</button><button class="sec" data-a="clean">Apply filters</button><button class="sec" data-a="copy">Copy tags</button><button class="sec" data-a="copyTop">Copy top 10</button><button class="sec small" data-a="clearSet">Clear</button></div>
    <div class="tags row" style="gap:6px"></div>
    <div class="row" style="margin-top:8px"><label style="flex:1">File name<input data-k="fname" value="image_001.jpg"></label><label style="flex:2">Title<input data-k="title" placeholder="Title for the CSV row"></label><button class="sec" data-csv="adobe">Adobe CSV</button><button class="sec" data-csv="ss">Shutterstock CSV</button><button class="sec" data-csv="fp">Freepik CSV</button><button class="sec" data-a="txt">TXT</button></div></div>`;
  const V = () => U.vals(root); const A = (a) => U.$(`[data-a="${a}"]`, root);
  const save = () => U.store.set('kwSet', set);
  const chip = (k, extra = '') => `<button class="sec small" style="margin:2px" data-kw="${U.esc(k)}" title="${VOL.get(k) ? `Volume ${VOL.get(k).toLocaleString()}` : ''}">${U.esc(k)}${extra}</button>`;
  const addKw = (k) => { k = norm(k); if (!k || set.includes(k)) return; set.push(k); save(); drawSet(); };
  root.addEventListener('click', (e) => { const k = e.target.closest('[data-kw]')?.dataset.kw; if (k && !e.target.closest('.tags')) { addKw(k); U.toast(`Added "${k}"`); } });

  // competitor analysis
  let rows = [];
  A('an').onclick = () => {
    const lines = V().comp.split('\n').map((l) => l.split(/[,;]/).map((s) => norm(s)).filter(Boolean)).filter((l) => l.length); if (!lines.length) { U.toast('Paste some keywords first'); return; }
    const freq = {}; const pos = {}; lines.forEach((l) => [...new Set(l)].forEach((k, i) => { freq[k] = (freq[k] || 0) + 1; pos[k] = (pos[k] || 0) + i; }));
    rows = Object.keys(freq).map((k) => ({ k, n: freq[k], pct: (100 * freq[k]) / lines.length, avg: pos[k] / freq[k], vol: VOL.get(k) || 0 })); drawComp(lines.length);
  };
  const drawComp = (nAssets) => { const v = V(); let r = rows.filter((x) => x.pct >= +v.minPct && (!v.phr || x.k.includes(' '))); const sorts = { freq: (a, b) => b.n - a.n || a.avg - b.avg, pos: (a, b) => a.avg - b.avg, vol: (a, b) => b.vol - a.vol, az: (a, b) => a.k.localeCompare(b.k) }; r.sort(sorts[v.sortC]);
    U.$('.res', root).innerHTML = `<div class="small muted">${nAssets || ''} assets · ${rows.length} unique · showing ${r.length}</div><table><tr><th>#</th><th>Keyword</th><th>Assets</th><th>Density</th><th>Avg pos</th><th>Volume</th></tr>${r.slice(0, 250).map((x, i) => `<tr><td>${i + 1}</td><td>${chip(x.k)}${U.findTM(x.k).length ? ' <span class="bad">TM</span>' : ''}</td><td>${x.n}</td><td><div class="progress" style="width:70px"><div style="width:${x.pct}%"></div></div>${x.pct.toFixed(0)}%</td><td>${(x.avg + 1).toFixed(1)}</td><td>${x.vol ? x.vol.toLocaleString() : '–'}</td></tr>`).join('')}</table>`; };
  ['sortC', 'minPct', 'phr'].forEach((k) => U.$(`[data-k="${k}"]`, root).addEventListener('input', () => rows.length && drawComp()));
  A('addTopC').onclick = () => { if (!rows.length) { U.toast('Analyse first'); return; } rows.slice().sort((a, b) => b.n - a.n || a.avg - b.avg).slice(0, 30).forEach((x) => addKw(x.k)); };

  // live extractor
  const extract = U.debounce(() => { const txt = norm(V().src); if (!txt) { U.$('.ex', root).innerHTML = ''; return; } const w = txt.split(' ').filter((x) => x.length > 1 && !STOP.has(x)); const cnt = {}; w.forEach((x) => { cnt[x] = (cnt[x] || 0) + 1; }); const words = txt.split(' '); for (let i = 0; i < words.length - 1; i += 1) { if (STOP.has(words[i]) || STOP.has(words[i + 1])) continue; const bg = `${words[i]} ${words[i + 1]}`; cnt[bg] = (cnt[bg] || 0) + (VOL.get(bg) ? 2 : 0.5); }
    const total = w.length || 1; const list = Object.entries(cnt).map(([k, n]) => ({ k, n, d: (n / total) * 100, vol: VOL.get(k) || 0 })).filter((x) => x.n >= 1 || x.vol).sort((a, b) => b.vol - a.vol || b.n - a.n);
    U.$('.ex', root).innerHTML = `<div class="muted" style="margin-bottom:4px">${total} words · ${list.length} candidates (click to add) <button class="sec small" data-a2="addAllEx">+ Add all</button></div>${list.slice(0, 80).map((x) => chip(x.k, ` · ${x.d.toFixed(0)}%${x.vol ? ' ★' : ''}`)).join('')}`;
    U.$('[data-a2="addAllEx"]', root).onclick = () => list.slice(0, 40).forEach((x) => addKw(x.k)); }, 250);
  U.$('[data-k="src"]', root).addEventListener('input', extract);

  // explorer
  const exp = U.$('.exp', root);
  const search = U.debounce(() => { const v = V(); const q = norm(v.q); if (!q) { exp.innerHTML = ''; return; } const hits = ADOBE_TOP_KEYWORDS.filter((x) => x.k.includes(q) && (x.v || 0) >= +v.minV).sort((a, b) => (b.v || 0) - (a.v || 0)).slice(0, 150); exp.innerHTML = hits.length ? hits.map((x) => chip(x.k, x.v ? ` · ${x.v.toLocaleString()}` : '')).join('') : '<span class="muted">No matches</span>'; }, 200);
  ['q', 'minV'].forEach((k) => U.$(`[data-k="${k}"]`, root).addEventListener('input', search));

  // tag set
  const negSet = () => { const v = V(); return new Set(v.neg.split(',').map((s) => norm(s)).filter(Boolean)); };
  const isBad = (k) => { const v = V(); if (v.negTM && U.findTM(k).length) return 'TM'; if (v.negSpam && k.split(' ').some((w) => SPAM.has(w))) return 'spam'; if (v.negStop && STOP.has(k)) return 'stop'; if (negSet().has(k)) return 'yours'; return ''; };
  function drawSet() { const max = +V().max || 49; U.$('.set-count', root).textContent = `${set.length} / ${max}`; U.$('.tags', root).innerHTML = set.map((k, i) => { const bad = isBad(k); return `<span class="pill" style="display:inline-flex;align-items:center;gap:4px;padding:4px 8px;${i < 10 ? 'border-color:var(--sf-acc);' : ''}${i >= max ? 'opacity:.4;' : ''}">${i < 10 ? `<b>${i + 1}</b>` : ''}${U.esc(k)}${bad ? ` <span class="bad">${bad}</span>` : ''}<button class="sec small" data-mv="${i}:-1" style="padding:0 5px">▲</button><button class="sec small" data-mv="${i}:1" style="padding:0 5px">▼</button><button class="sec small" data-del="${i}" style="padding:0 5px">✕</button></span>`; }).join('') || '<span class="muted small">Empty — click keywords above.</span>'; }
  U.$('.tags', root).addEventListener('click', (e) => { const d = e.target.dataset; if (d.del != null) { set.splice(+d.del, 1); } if (d.mv) { const [i, dir] = d.mv.split(':').map(Number); const j = i + dir; if (j >= 0 && j < set.length) [set[i], set[j]] = [set[j], set[i]]; } save(); drawSet(); });
  A('clean').onclick = () => { set = set.filter((k) => !isBad(k)); save(); drawSet(); };
  A('prio').onclick = () => { const compN = Object.fromEntries(rows.map((x) => [x.k, x.pct])); const srcTxt = norm(V().src); const score = (k) => (compN[k] || 0) * 1.2 + Math.log10((VOL.get(k) || 0) + 1) * 12 + (srcTxt.includes(k) ? 25 : 0) + (k.includes(' ') ? 4 : 0) - (isBad(k) ? 100 : 0); set.sort((a, b) => score(b) - score(a)); save(); drawSet(); U.toast('Sorted: strongest commercial keywords first'); };
  const final = () => set.filter((k) => !isBad(k)).slice(0, +V().max || 49);
  A('copy').onclick = () => U.copy(final().join(', ')); A('copyTop').onclick = () => U.copy(final().slice(0, 10).join(', '));
  A('clearSet').onclick = () => { set = []; save(); drawSet(); };
  A('txt').onclick = () => U.text(final().join(', '), 'keywords.txt');
  U.$$('[data-csv]', root).forEach((b) => { b.onclick = () => { const v = V(); const k = final(); const t = v.title || k.slice(0, 6).join(' '); const kind = b.dataset.csv;
    if (kind === 'adobe') U.text(U.csv([['Filename', 'Title', 'Keywords', 'Category', 'Releases'], [v.fname, t, k.join(', '), '', '']]), 'adobe_keywords.csv', 'text/csv');
    if (kind === 'ss') U.text(U.csv([['Filename', 'Description', 'Keywords', 'Categories', 'Editorial', 'Mature content', 'illustration'], [v.fname, t, k.join(','), '', 'no', 'no', 'no']]), 'shutterstock_keywords.csv', 'text/csv');
    if (kind === 'fp') U.text(U.csv([['Filename', 'Title', 'Keywords', 'Prompt', 'Model'], [v.fname, t, k.join(','), '', '']], ';'), 'freepik_keywords.csv', 'text/csv'); }; });
  ['negTM', 'negSpam', 'negStop', 'neg', 'max'].forEach((k) => U.$(`[data-k="${k}"]`, root).addEventListener('input', drawSet));
  drawSet();
}
