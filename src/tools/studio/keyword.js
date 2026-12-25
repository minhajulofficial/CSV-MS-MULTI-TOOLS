import { U } from './core';
import ADOBE_TOP_KEYWORDS from '../../data/adobeTopKeywords';
/* eslint-disable no-mixed-operators, no-loop-func, no-sequences, no-unused-expressions */

// Keyword Tool: competitor keyword analyser, keyword cleaner and a search
// over the built-in Adobe Stock keyword list. Fully offline.
export function mount(root) {
  root.innerHTML = `
  <div class="grid2">
   <div class="card col"><h3>📊 Competitor keyword analyser</h3>
    <div class="small muted">Paste the keywords of top-selling assets — one asset per line, comma separated. Copy them from the top 10–20 results on Adobe Stock for your search term.</div>
    <textarea data-k="comp" style="min-height:180px" placeholder="sunset, beach, ocean, summer...&#10;beach, palm, tropical, summer..."></textarea>
    <div class="row"><label>Keep top<input type="number" data-k="top" value="49" min="5" max="50" style="width:80px"></label><button data-a="an">Analyse</button><button class="sec" data-a="cpTop">Copy top keywords</button></div>
    <div class="res" style="max-height:440px;overflow:auto"></div></div>
   <div class="card col"><h3>🧹 Keyword cleaner</h3>
    <textarea data-k="raw" style="min-height:140px" placeholder="Paste keywords or any text"></textarea>
    <div class="row">
     <label class="chk"><input type="checkbox" data-k="lower" checked> Lowercase</label>
     <label class="chk"><input type="checkbox" data-k="tm" checked> Remove trademarks</label>
     <label class="chk"><input type="checkbox" data-k="split"> Single words only</label>
     <label class="chk"><input type="checkbox" data-k="nonum" checked> Remove numbers</label>
     <label>Max<input type="number" data-k="max" value="50" style="width:70px"></label>
     <label>Sort<select data-k="sort"><option value="">As is</option><option value="az">A–Z</option><option value="len">Shortest first</option></select></label></div>
    <label>My banned words<input data-k="ban" placeholder="comma separated"></label>
    <div class="row"><button data-a="clean">Clean</button><button class="sec" data-a="cpClean">Copy</button><span class="cnt small muted"></span></div>
    <textarea class="out" style="min-height:110px" readonly></textarea>
    <h3 style="margin-top:8px">🔎 Adobe Stock keyword explorer</h3>
    <div class="row"><label style="flex:1">Search ${ADOBE_TOP_KEYWORDS.length.toLocaleString()} built-in keywords<input data-k="q" placeholder="e.g. christmas, ramadan, business"></label></div>
    <div class="exp small" style="max-height:260px;overflow:auto"></div></div>
  </div>`;
  const V = () => U.vals(root);
  const A = (a) => U.$(`[data-a="${a}"]`, root);
  let top = [];

  A('an').onclick = () => {
    const lines = V().comp.split('\n').map((l) => l.split(/[,;]/).map((s) => s.trim().toLowerCase()).filter(Boolean)).filter((l) => l.length);
    if (!lines.length) { U.toast('Paste some keywords first'); return; }
    const freq = {}; const pos = {};
    lines.forEach((l) => [...new Set(l)].forEach((k, i) => { freq[k] = (freq[k] || 0) + 1; pos[k] = (pos[k] || 0) + i; }));
    const rows = Object.keys(freq).map((k) => ({ k, n: freq[k], pct: 100 * freq[k] / lines.length, avg: pos[k] / freq[k] }))
      .sort((a, b) => b.n - a.n || a.avg - b.avg);
    top = rows.slice(0, V().top).map((r) => r.k);
    U.$('.res', root).innerHTML = `<div class="small muted">${lines.length} assets · ${rows.length} unique keywords</div><table><tr><th>#</th><th>Keyword</th><th>Assets</th><th>Density</th><th>Avg. position</th></tr>`
      + rows.slice(0, 200).map((r, i) => `<tr><td>${i + 1}</td><td>${U.esc(r.k)}${U.findTM(r.k).length ? ' <span class="bad">TM</span>' : ''}</td><td>${r.n}</td><td><div class="progress" style="width:80px"><div style="width:${r.pct}%"></div></div>${r.pct.toFixed(0)}%</td><td>${(r.avg + 1).toFixed(1)}</td></tr>`).join('') + '</table>';
  };
  A('cpTop').onclick = () => (top.length ? U.copy(top.filter((k) => !U.findTM(k).length).join(', ')) : U.toast('Analyse first'));

  A('clean').onclick = () => {
    const v = V();
    let list = v.raw.split(/[,;\n\t]+/).map((s) => s.trim()).filter(Boolean);
    if (v.split) list = list.flatMap((s) => s.split(/\s+/));
    const ban = v.ban.split(',').map((s) => s.trim().toLowerCase()).filter(Boolean);
    const seen = new Set();
    list = list.map((s) => (v.lower ? s.toLowerCase() : s)).map((s) => s.replace(/[^\p{L}\p{N} \-&']/gu, '').replace(/\s+/g, ' ').trim())
      .filter((s) => s && !(v.nonum && /^\d+$/.test(s)) && !(v.tm && U.findTM(s).length) && !ban.includes(s.toLowerCase()) && s.length > 1)
      .filter((s) => { const k = s.toLowerCase(); if (seen.has(k)) return false; seen.add(k); return true; });
    if (v.sort === 'az') list.sort();
    if (v.sort === 'len') list.sort((a, b) => a.length - b.length);
    list = list.slice(0, v.max || 50);
    U.$('.out', root).value = list.join(', ');
    U.$('.cnt', root).textContent = `${list.length} keywords`;
  };
  A('cpClean').onclick = () => U.copy(U.$('.out', root).value);

  const exp = U.$('.exp', root);
  const search = U.debounce(() => {
    const q = V().q.trim().toLowerCase();
    if (!q) { exp.innerHTML = ''; return; }
    const hits = ADOBE_TOP_KEYWORDS.filter((x) => x.k.includes(q)).sort((a, b) => (b.v || 0) - (a.v || 0)).slice(0, 120);
    exp.innerHTML = hits.length ? `<div class="muted" style="margin-bottom:6px">Click a keyword to add it to the cleaner.</div>` + hits.map((x) => `<button class="sec small" style="margin:2px" data-kw="${U.esc(x.k)}">${U.esc(x.k)}${x.v ? ` · ${x.v.toLocaleString()}` : ''}</button>`).join('') : '<span class="muted">No matches</span>';
  }, 200);
  U.$('[data-k="q"]', root).addEventListener('input', search);
  exp.addEventListener('click', (e) => {
    const k = e.target.dataset.kw; if (!k) return;
    const ta = U.$('[data-k="raw"]', root); ta.value = ta.value ? `${ta.value.replace(/[,\s]+$/, '')}, ${k}` : k;
    U.toast(`Added "${k}"`);
  });
}
