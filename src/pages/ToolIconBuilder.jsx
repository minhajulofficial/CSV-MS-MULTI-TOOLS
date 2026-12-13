// Icon Builder Pro v2 — a dedicated icon-set studio.
// Left: 48 categories (library + AI). Centre: pick icons, live preview.
// Right: layout, look, colours, sizing, export (sheet SVG/EPS/PNG/JPG,
// ZIP of single icons with Adobe Stock CSV). Every "New set" is a new
// random set with compound badge icons; AI draws new icons per category
// and keeps them in the browser as the user's own library.

import React, { useEffect, useMemo, useRef, useState, useCallback } from 'react';
import JSZip from 'jszip';
import {
  Star, Wand2, Loader2, Sparkles, Search, Shuffle, Download, Check, LayoutGrid, Palette, Ruler,
  Image as ImageIcon, FileArchive, Tags, Copy, ShieldCheck, Type, Trash2,
} from 'lucide-react';
import Topbar from '../components/Topbar';
import AdSlot from '../components/AdSlot';
import ToolNav from '../components/ToolNav';
import Footer from '../components/Footer';
import SiteMeta from '../components/SiteMeta';
import { getToolSeo } from '../data/toolSeo';
import { useToast } from '../contexts/ToastContext';
import { useToolGate } from '../hooks/useToolGate';
import ToolGateBanner, { CreditCostBadge } from '../components/ToolGateBanner';
import { runVisionAi, withLongGeneration, extractBalancedJsonObject } from '../services/aiApi';
import { svgToEps } from '../services/magicLayerSvg';
import { expandStrokes } from '../tools/icons/strokeExpand';
import { downloadBlob } from '../tools/stock/utils';
import { paintSvg } from '../tools/stock/stockPalettes';
import { generateUnique, hashStr, usageOf, addUsage, freshSeed } from '../tools/uniqueGen';
import { metaFor, metaCsv } from '../tools/stock/stockMeta';
import {
  ALL_ICONS, CATEGORIES, LAYOUTS, LOOKS, COLOR_PRESETS, renderSheet, renderSingleSvg, placeIcon,
  randomPick, sanitizeAiIcons, AI_ICON_PROMPT,
} from '../tools/icons/iconEngine';

const TOOL_KEY = 'iconBuilder';
const AI_KEY = 'csvtree-icon-ai-v1';
// Every raster export is at least 4MP (microstock minimum).
const SINGLE_PX = 2000; // 2000×2000 = 4MP single icons
const SIZES = [['wide', 'Wide 3:1', 6000, 2000], ['landscape', '3:2', 4800, 3200], ['hd', '16:9', 5200, 2925], ['square', '1:1', 4000, 4000]];
const COUNTS = [6, 9, 12, 16, 20, 24, 30, 36, 48];
const svgUrl = (svg) => `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function loadAi() { try { const v = JSON.parse(window.localStorage.getItem(AI_KEY) || '{}'); return v && typeof v === 'object' ? v : {}; } catch { return {}; } }
function saveAi(v) { try { window.localStorage.setItem(AI_KEY, JSON.stringify(v)); } catch { /* storage full */ } }

async function drawWithAi(topic, n, onFallback) {
  const out = await withLongGeneration(() => runVisionAi(AI_ICON_PROMPT(topic, n), null, 'image/png', {
    maxTokens: 14000, textMode: true, geminiModels: ['gemini-3.8-flash'], providers: ['gemini', 'anthropic', 'openai'],
    providersMessage: 'AI icons need a Gemini, Claude (Anthropic) or OpenAI key. Add one in API settings.', onFallback,
  }));
  const text = (out && out.text) || '';
  try { return JSON.parse(extractBalancedJsonObject(text) || text).icons || []; } catch { return []; }
}

const Chip = ({ on, children, ...p }) => (
  <button type="button" {...p} className={`rounded-lg border px-2 py-1.5 text-[11px] font-bold transition-colors ${on ? 'border-orange-500 bg-orange-50 text-orange-700 dark:bg-orange-500/15 dark:text-orange-300' : 'border-gray-200 dark:border-gray-700 hover:border-orange-400'}`}>{children}</button>
);
const Panel = ({ icon: I, title, children, right }) => (
  <section className="border-b border-gray-100 dark:border-gray-800 px-4 py-3">
    <div className="mb-2 flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-gray-500"><I size={12} /> {title}<span className="ml-auto normal-case tracking-normal">{right}</span></div>
    {children}
  </section>
);

export default function ToolIconBuilder() {
  const toast = useToast();
  const gate = useToolGate(TOOL_KEY);
  const [aiLib, setAiLib] = useState(loadAi);
  const [cat, setCat] = useState('social');
  const [catQuery, setCatQuery] = useState('');
  const [iconQuery, setIconQuery] = useState('');
  const [selection, setSelection] = useState([]);
  const [layout, setLayout] = useState('hero');
  const [look, setLook] = useState('twotone');
  const [colors, setColors] = useState({ primary: '#14366B', secondary: '#2E90EA', bg: '#FFFFFF' });
  const [transparent, setTransparent] = useState(false);
  const [sw, setSw] = useState(1.6);
  const [cap, setCap] = useState('round');
  const [labels, setLabels] = useState(true);
  const [stockSafe, setStockSafe] = useState(false);
  // Expand strokes → filled outlines in SVG/EPS (Illustrator "Expand").
  const [expand, setExpand] = useState(() => { try { return localStorage.getItem('csvtree-icon-expand') !== '0'; } catch { return true; } });
  const toggleExpand = (v) => { setExpand(v); try { localStorage.setItem('csvtree-icon-expand', v ? '1' : '0'); } catch { /* storage off */ } };
  const vec = (svg) => (expand ? expandStrokes(svg) : svg);
  const [title, setTitle] = useState('');
  const [heroId, setHeroId] = useState('');
  const [count, setCount] = useState(24);
  const [size, setSize] = useState('wide');
  const [busy, setBusy] = useState('');
  const [aiCount, setAiCount] = useState(16);
  const [copied, setCopied] = useState('');
  const seedRef = useRef(freshSeed());

  const catMeta = CATEGORIES.find((c) => c[0] === cat) || CATEGORIES[0];
  const aiIcons = useMemo(() => (aiLib[cat] || []).map((ic) => ({ ...ic, theme: cat, id: `${cat}:ai:${ic.name}`, ai: true })), [aiLib, cat]);
  const pool = useMemo(() => [...ALL_ICONS.filter((i) => i.theme === cat), ...aiIcons], [cat, aiIcons]);
  const counts = useMemo(() => {
    const m = {};
    ALL_ICONS.forEach((i) => { m[i.theme] = (m[i.theme] || 0) + 1; });
    Object.keys(aiLib).forEach((k) => { m[k] = (m[k] || 0) + (aiLib[k] || []).length; });
    return m;
  }, [aiLib]);

  // Every New set is a combination this browser has never generated for
  // this layout + look + colours; rarely used icons are picked first.
  const newSet = useCallback((p = pool) => {
    const n = layout === 'single' ? 1 : layout === 'variants' ? Math.min(count, 8) : count;
    const src = p.length ? p : ALL_ICONS;
    const u = generateUnique(
      `icons:${layout}`,
      (seed) => randomPick(src, n, seed, src.length >= n ? 0.25 : 0.45, (ic) => 1 / (1 + usageOf(ic.id))),
      (picked) => hashStr([look, colors.primary, colors.secondary, ...picked.map((i) => i.id).sort()].join('|')),
    );
    seedRef.current = u.seed;
    const picked = u.result;
    addUsage(picked.map((i) => i.id));
    if (!u.fresh) toast.info('Every combination of these icons is used up for this style — switch the look, colours, category or draw new icons with AI for fresh sets.');
    setSelection(picked);
    setHeroId(picked[0] ? picked[0].id : '');
  }, [pool, count, layout, look, colors, toast]);

  // New category → new set and default title.
  useEffect(() => {
    setTitle(catMeta[1].replace(/ &.*$/, ''));
    newSet(pool);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cat]);

  const [W, H] = useMemo(() => {
    const s = SIZES.find((x) => x[0] === size) || SIZES[0];
    return layout === 'single' ? [4000, 4000] : [s[2], s[3]];
  }, [size, layout]);
  const heroIcon = selection.find((i) => i.id === heroId) || selection[0] || null;
  const sheetOpts = useMemo(() => ({
    width: W, height: H, icons: layout === 'single' ? selection.slice(0, 1) : selection, layout, look,
    primary: colors.primary, secondary: colors.secondary, bg: colors.bg, sw, cap, transparent,
    labels: labels && !stockSafe, title: stockSafe ? '' : title, heroIcon: stockSafe ? null : heroIcon,
  }), [W, H, selection, layout, look, colors, sw, cap, transparent, labels, stockSafe, title, heroIcon]);
  const sheet = useMemo(() => renderSheet(sheetOpts), [sheetOpts]);
  const meta = useMemo(() => metaFor('icon_set', { style: layout, look: (LOOKS.find((l) => l[0] === look) || [])[1], theme: catMeta[1], names: selection.map((s) => s.name) }), [layout, look, catMeta, selection]);
  const fileBase = `${cat}_icons_${seedRef.current}`;

  const toggle = (ic) => setSelection((s) => (s.some((x) => x.id === ic.id) ? s.filter((x) => x.id !== ic.id) : [...s, ic]));

  // Space = new set (not while typing).
  useEffect(() => {
    const onKey = (e) => {
      if (/INPUT|TEXTAREA|SELECT/.test((e.target && e.target.tagName) || '')) return;
      if (e.code === 'Space') { e.preventDefault(); newSet(); }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [newSet]);

  const exportSheet = async (fmt) => {
    if (!selection.length || busy) return;
    setBusy(`Exporting ${fmt.toUpperCase()}…`);
    try {
      if (fmt === 'svg') downloadBlob(new Blob([vec(sheet)], { type: 'image/svg+xml;charset=utf-8' }), `${fileBase}.svg`);
      else if (fmt === 'eps') downloadBlob(new Blob([await svgToEps(vec(sheet), fileBase)], { type: 'application/postscript' }), `${fileBase}.eps`);
      else {
        const cv = document.createElement('canvas');
        cv.width = W; cv.height = H;
        const svg = fmt === 'jpg' && transparent ? renderSheet({ ...sheetOpts, transparent: false }) : sheet;
        await paintSvg(cv, svg, W, H);
        const blob = await new Promise((r) => cv.toBlob(r, fmt === 'png' ? 'image/png' : 'image/jpeg', 0.93));
        if (blob) downloadBlob(blob, `${fileBase}.${fmt}`);
      }
    } catch (e) { toast.error(`Export failed: ${e.message}`); }
    setBusy('');
  };

  const exportZip = async () => {
    if (!selection.length || busy) return;
    setBusy('Building ZIP…');
    try {
      const zip = new JSZip();
      const C = { primary: colors.primary, secondary: colors.secondary, knock: transparent ? '#FFFFFF' : colors.bg, sw, cap };
      const rows = [];
      for (let i = 0; i < selection.length; i++) {
        const ic = selection[i];
        const name = `${String(i + 1).padStart(2, '0')}_${ic.name.replace(/\s+/g, '-')}`;
        const svg = renderSingleSvg(ic, look, C, SINGLE_PX, transparent, colors.bg);
        zip.file(`svg/${name}.svg`, vec(svg));
        const cv = document.createElement('canvas');
        cv.width = cv.height = SINGLE_PX;
        await paintSvg(cv, svg, SINGLE_PX, SINGLE_PX);
        const png = await new Promise((r) => cv.toBlob(r, 'image/png'));
        if (png) zip.file(`png/${name}.png`, png);
        const m = metaFor('icon_set', { style: 'single', look: (LOOKS.find((l) => l[0] === look) || [])[1], theme: catMeta[1], names: [ic.name] });
        rows.push({ filename: `${name}.svg`, ...m });
        if (i % 6 === 5) { setBusy(`Building ZIP… ${i + 1}/${selection.length}`); await sleep(0); }
      }
      zip.file('metadata.csv', metaCsv(rows));
      zip.file('sheet.svg', vec(sheet));
      downloadBlob(await zip.generateAsync({ type: 'blob' }), `${fileBase}_single_icons.zip`);
    } catch (e) { toast.error(`ZIP failed: ${e.message}`); }
    setBusy('');
  };

  const runAi = async () => {
    if (busy) return;
    const pre = gate.preflight();
    if (!pre.allowed) { toast.error(pre.reason === 'out-of-credits' ? 'Out of credits.' : 'Sign in to draw icons with AI.'); return; }
    setBusy(`AI is drawing ${aiCount} ${catMeta[1]} icons…`);
    try {
      const raw = await drawWithAi(`${catMeta[1]} (${catMeta[2]})`, aiCount, (f) => { if (f && f.to) setBusy(`Switched AI provider (${f.to})…`); });
      const icons = sanitizeAiIcons(raw, cat).filter((ic) => !pool.some((p) => p.name === ic.name));
      if (icons.length < 3) throw new Error('The AI did not return usable icons. Try again.');
      const next = { ...aiLib, [cat]: [...(aiLib[cat] || []), ...icons.map(({ name, els }) => ({ name, els }))] };
      setAiLib(next); saveAi(next);
      setSelection((s) => [...icons.map((ic) => ({ ...ic, theme: cat })), ...s].slice(0, Math.max(count, icons.length)));
      try { await gate.charge({ mode: 'ai' }); } catch (e) { toast.warn(`Icons ready, but the credit charge failed: ${e.message}`); }
      toast.success(`${icons.length} new ${catMeta[1]} icons added to your library.`);
    } catch (e) { toast.error(e.message || 'AI drawing failed.'); }
    setBusy('');
  };

  const clearAi = () => { const next = { ...aiLib }; delete next[cat]; setAiLib(next); saveAi(next); };
  const copy = (t, k) => { try { navigator.clipboard.writeText(t); setCopied(k); setTimeout(() => setCopied(''), 1500); } catch { /* blocked */ } };

  const cats = CATEGORIES.filter((c) => !catQuery || `${c[1]} ${c[2]}`.toLowerCase().includes(catQuery.toLowerCase()));
  const shown = pool.filter((i) => !iconQuery || i.name.includes(iconQuery.toLowerCase()));
  const thumbC = { primary: colors.primary, secondary: colors.secondary, knock: '#FFFFFF', sw, cap, gid: 'tg' };
  const thumb = (ic, l = look) => svgUrl(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><defs><linearGradient id="tg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${colors.secondary}"/><stop offset="1" stop-color="${colors.primary}"/></linearGradient></defs>${placeIcon(ic, l, 0, 0, 24, thumbC)}</svg>`);
  const sample = pool[0] || ALL_ICONS[0];

  return (
    <div className="min-h-screen flex flex-col bg-gray-50 dark:bg-[#0a1a0f] text-gray-900 dark:text-gray-100 transition-colors">
      <SiteMeta {...(getToolSeo(TOOL_KEY) || {})} />
      <ToolNav />
      <Topbar hideSidebarToggle withToolNav onToggleSidebar={() => {}} />
      <main className="flex-1 pt-[56px] lg:pl-[var(--toolnav-w,220px)]">
        <AdSlot slotId="tools-top" />
        <div className="max-w-[1500px] mx-auto px-3 py-4">
          <header className="flex flex-wrap items-center gap-3 mb-3">
            <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-amber-400 to-orange-600 text-white flex items-center justify-center shadow-lg shadow-orange-500/30"><Star size={20} /></div>
            <div className="min-w-0">
              <h1 className="text-xl md:text-2xl font-extrabold tracking-tight">Icon Builder <span className="text-orange-500">Pro</span></h1>
              <p className="text-xs text-gray-500 dark:text-gray-400">{CATEGORIES.length} categories · {ALL_ICONS.length} original icons + AI · 10 styles · hero sets, grids, variants, singles · SVG / EPS / PNG / JPG / ZIP</p>
            </div>
            <div className="ml-auto flex items-center gap-2">
              <button type="button" onClick={() => newSet()} className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-orange-500 to-rose-500 px-4 py-2 text-xs font-bold text-white shadow"><Shuffle size={14} /> New set <span className="opacity-70 font-normal">(Space)</span></button>
            </div>
          </header>
          <ToolGateBanner gate={gate} toolLabel="Icon Builder Pro" onSignIn={() => { window.location.href = '/login'; }} />

          <div className="grid gap-3 lg:grid-cols-[220px_minmax(0,1fr)_300px]">
            {/* Categories */}
            <aside className="rounded-2xl border border-gray-200 dark:border-gray-800 bg-white dark:bg-gray-900 lg:sticky lg:top-[64px] lg:max-h-[calc(100vh-80px)] flex flex-col overflow-hidden">
              <div className="p-2 border-b border-gray-100 dark:border-gray-800 relative">
                <Search size={12} className="absolute left-4 top-1/2 -translate-y-1/2 text-gray-400" />
                <input value={catQuery} onChange={(e) => setCatQuery(e.target.value)} placeholder="Search categories" className="w-full rounded-lg bg-gray-50 dark:bg-gray-800 border border-gray-200 dark:border-gray-700 pl-7 pr-2 py-1.5 text-xs focus:outline-none focus:border-orange-500" />
              </div>
              <div className="overflow-y-auto p-1.5 max-h-56 lg:max-h-none">
                {cats.map(([id, label, , aiOnly]) => (
                  <button key={id} type="button" onClick={() => setCat(id)} className={`w-full flex items-center gap-2 rounded-lg px-2 py-1.5 text-left text-[12px] ${cat === id ? 'bg-orange-500 text-white font-bold' : 'hover:bg-gray-100 dark:hover:bg-gray-800'}`}>
                    <span className="truncate">{label}</span>
                    <span className={`ml-auto text-[10px] ${cat === id ? 'text-white/80' : 'text-gray-400'}`}>{counts[id] || (aiOnly ? 'AI' : 0)}</span>
                  </button>
                ))}
              </div>
            </aside>

            {/* Picker + preview */}
            <div className="min-w-0 space-y-3">
              <section className="rounded-2xl border border-gray-200 dark:border-gray-800 bg-white dark:bg-gray-900 p-3">
                <div className="flex flex-wrap items-center gap-2 mb-2">
                  <h2 className="text-sm font-bold">{catMeta[1]}</h2>
                  <span className="text-[11px] text-gray-500">{pool.length} icons · {selection.length} in set · click to add or remove</span>
                  <div className="relative ml-auto">
                    <Search size={11} className="absolute left-2 top-1/2 -translate-y-1/2 text-gray-400" />
                    <input value={iconQuery} onChange={(e) => setIconQuery(e.target.value)} placeholder="Find icon" className="w-32 rounded-lg bg-gray-50 dark:bg-gray-800 border border-gray-200 dark:border-gray-700 pl-6 pr-2 py-1 text-[11px] focus:outline-none focus:border-orange-500" />
                  </div>
                  <Chip onClick={() => setSelection(pool.slice(0, 60))}>All</Chip>
                  <Chip onClick={() => setSelection([])}>Clear</Chip>
                </div>
                <div className="grid grid-cols-[repeat(auto-fill,minmax(64px,1fr))] gap-1.5 max-h-[210px] overflow-y-auto pr-1">
                  {shown.map((ic) => {
                    const on = selection.some((x) => x.id === ic.id);
                    return (
                      <button key={ic.id} type="button" onClick={() => toggle(ic)} title={ic.name} className={`relative rounded-lg border p-1.5 ${on ? 'border-orange-500 bg-orange-50 dark:bg-orange-500/10' : 'border-gray-200 dark:border-gray-700 hover:border-orange-300'}`}>
                        <img src={thumb(ic)} alt={ic.name} className="mx-auto h-8 w-8" />
                        <span className="block truncate pt-1 text-center text-[9px] text-gray-500">{ic.name}</span>
                        {on && <Check size={11} className="absolute right-1 top-1 text-orange-500" />}
                        {ic.ai && <span className="absolute left-1 top-1 rounded bg-violet-500 px-1 text-[7px] font-bold text-white">AI</span>}
                      </button>
                    );
                  })}
                  {!shown.length && <p className="col-span-full py-6 text-center text-xs text-gray-500">No icons here yet — draw {catMeta[1]} icons with AI below.</p>}
                </div>
                <div className="mt-2 flex flex-wrap items-center gap-2 rounded-xl bg-violet-50 dark:bg-violet-500/10 px-2.5 py-2">
                  <Sparkles size={13} className="text-violet-500" />
                  <span className="text-[11px] font-bold">Draw new {catMeta[1]} icons with AI</span>
                  <CreditCostBadge cost={gate.cost} />
                  <select value={aiCount} onChange={(e) => setAiCount(Number(e.target.value))} className="rounded-lg border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-900 px-1.5 py-1 text-[11px]">{[12, 16, 24].map((n) => <option key={n} value={n}>{n} icons</option>)}</select>
                  <button type="button" disabled={!!busy || !gate.allowed} onClick={runAi} className="inline-flex items-center gap-1 rounded-lg bg-violet-600 px-3 py-1.5 text-[11px] font-bold text-white disabled:opacity-50">{busy.startsWith('AI') || busy.startsWith('Switched') ? <Loader2 size={12} className="animate-spin" /> : <Wand2 size={12} />} Draw</button>
                  {aiIcons.length > 0 && <button type="button" onClick={clearAi} className="inline-flex items-center gap-1 text-[10px] text-gray-500 hover:text-red-500"><Trash2 size={11} /> Remove {aiIcons.length} AI icons</button>}
                  <span className="w-full text-[10px] text-gray-500">AI icons are saved in this browser as your own library and are new every time. Check each one before upload.</span>
                </div>
              </section>

              <section className="rounded-2xl border border-gray-200 dark:border-gray-800 bg-white dark:bg-gray-900 p-3">
                <div className="flex flex-wrap items-center gap-2 mb-2 text-[11px] text-gray-500">
                  <span className="font-bold text-gray-800 dark:text-gray-100">Preview</span>
                  <span>{W}×{H}px · {((W * H) / 1e6).toFixed(1)}MP · {selection.length} icons</span>
                  {busy && <span className="inline-flex items-center gap-1 text-orange-600"><Loader2 size={11} className="animate-spin" />{busy}</span>}
                </div>
                <div className="rounded-xl border border-gray-100 dark:border-gray-800 overflow-hidden" style={{ background: transparent ? 'repeating-conic-gradient(#e5e7eb 0% 25%, #fff 0% 50%) 50% / 20px 20px' : undefined }}>
                  {selection.length
                    ? <img src={svgUrl(sheet)} alt="Icon set preview" className="block w-full" />
                    : <p className="py-16 text-center text-sm text-gray-500">Pick icons above or press New set.</p>}
                </div>
              </section>
            </div>

            {/* Settings + export */}
            <aside className="rounded-2xl border border-gray-200 dark:border-gray-800 bg-white dark:bg-gray-900 lg:sticky lg:top-[64px] lg:max-h-[calc(100vh-80px)] overflow-y-auto">
              <Panel icon={LayoutGrid} title="Layout">
                <div className="grid grid-cols-2 gap-1.5">
                  {LAYOUTS.map(([id, label, hint]) => <Chip key={id} on={layout === id} title={hint} onClick={() => setLayout(id)}>{label}</Chip>)}
                </div>
                {layout !== 'single' && (
                  <label className="mt-2 flex items-center justify-between text-xs">Icons per set
                    <select value={count} onChange={(e) => setCount(Number(e.target.value))} className="rounded-lg border border-gray-200 dark:border-gray-700 bg-gray-50 dark:bg-gray-800 px-2 py-1 text-xs">{COUNTS.map((n) => <option key={n} value={n}>{n}</option>)}</select>
                  </label>
                )}
              </Panel>
              <Panel icon={Star} title="Style">
                <div className="grid grid-cols-5 gap-1">
                  {LOOKS.map(([id, label]) => (
                    <button key={id} type="button" title={label} onClick={() => setLook(id)} className={`rounded-lg border p-1 ${look === id ? 'border-orange-500 ring-1 ring-orange-500/40' : 'border-gray-200 dark:border-gray-700'}`}>
                      <img src={thumb(sample, id)} alt="" className="mx-auto h-7 w-7" />
                      <span className="block truncate text-[8px] text-gray-500">{label}</span>
                    </button>
                  ))}
                </div>
                <label className="mt-2 flex items-center justify-between text-xs">Stroke <input type="range" min="1" max="2.4" step="0.1" value={sw} onChange={(e) => setSw(Number(e.target.value))} className="w-32 accent-orange-500" /></label>
                <div className="mt-1 flex gap-1.5">{['round', 'square'].map((c) => <Chip key={c} on={cap === c} onClick={() => setCap(c)}>{c} corners</Chip>)}</div>
              </Panel>
              <Panel icon={Palette} title="Colours">
                <div className="grid grid-cols-3 gap-1">
                  {COLOR_PRESETS.map(([name, p, s]) => (
                    <button key={name} type="button" title={name} onClick={() => setColors((c) => ({ ...c, primary: p, secondary: s }))} className={`flex items-center gap-1 rounded-lg border px-1.5 py-1 text-[9px] ${colors.primary === p && colors.secondary === s ? 'border-orange-500' : 'border-gray-200 dark:border-gray-700'}`}>
                      <span className="h-3.5 w-3.5 rounded-full" style={{ background: p }} /><span className="h-3.5 w-3.5 rounded-full -ml-1.5 ring-1 ring-white" style={{ background: s }} /><span className="truncate">{name}</span>
                    </button>
                  ))}
                </div>
                <div className="mt-2 grid grid-cols-3 gap-1.5 text-[10px]">
                  {[['primary', 'Main'], ['secondary', 'Accent'], ['bg', 'Background']].map(([k, l]) => (
                    <label key={k} className="flex flex-col items-center gap-0.5">{l}<input type="color" value={colors[k]} onChange={(e) => setColors((c) => ({ ...c, [k]: e.target.value }))} className="h-7 w-full cursor-pointer rounded border border-gray-200 dark:border-gray-700" /></label>
                  ))}
                </div>
                <label className="mt-2 flex items-center gap-2 text-xs"><input type="checkbox" checked={transparent} onChange={(e) => setTransparent(e.target.checked)} className="accent-orange-500" /> Transparent background (PNG/SVG)</label>
              </Panel>
              <Panel icon={Type} title="Text">
                <label className="flex items-center gap-2 text-xs"><input type="checkbox" checked={stockSafe} onChange={(e) => setStockSafe(e.target.checked)} className="accent-orange-500" /> <ShieldCheck size={12} className="text-emerald-500" /> Stock-safe (no title or labels)</label>
                {!stockSafe && (
                  <>
                    <label className="mt-2 flex items-center gap-2 text-xs"><input type="checkbox" checked={labels} onChange={(e) => setLabels(e.target.checked)} className="accent-orange-500" /> Labels under icons</label>
                    {layout === 'hero' && (
                      <>
                        <input value={title} onChange={(e) => setTitle(e.target.value)} maxLength={24} placeholder="Set title" className="mt-2 w-full rounded-lg border border-gray-200 dark:border-gray-700 bg-gray-50 dark:bg-gray-800 px-2 py-1.5 text-xs" />
                        <select value={heroIcon ? heroIcon.id : ''} onChange={(e) => setHeroId(e.target.value)} className="mt-1.5 w-full rounded-lg border border-gray-200 dark:border-gray-700 bg-gray-50 dark:bg-gray-800 px-2 py-1.5 text-xs">
                          {selection.map((s) => <option key={s.id} value={s.id}>Hero icon: {s.name}</option>)}
                        </select>
                      </>
                    )}
                  </>
                )}
                <p className="mt-1.5 text-[9px] text-gray-400">Adobe Stock asks for no titles or descriptive text on icon sheets — use Stock-safe for uploads, labels for your own previews.</p>
              </Panel>
              <Panel icon={Ruler} title="Size">
                <div className="grid grid-cols-4 gap-1">{SIZES.map(([id, l]) => <Chip key={id} on={size === id} onClick={() => setSize(id)}>{l}</Chip>)}</div>
              </Panel>
              <Panel icon={Download} title="Export">
                <label className="mb-2 flex items-center gap-2 text-xs" title="Converts every stroke into a filled outline in SVG, EPS and ZIP files — like Illustrator Object › Expand. Microstock prefers expanded icons."><input type="checkbox" checked={expand} onChange={(e) => toggleExpand(e.target.checked)} className="accent-orange-500" /> Expand strokes (outline) in SVG/EPS</label>
                <div className="grid grid-cols-4 gap-1">
                  {['svg', 'eps', 'png', 'jpg'].map((f) => <button key={f} type="button" disabled={!!busy || !selection.length} onClick={() => exportSheet(f)} className="rounded-lg bg-gray-900 dark:bg-white dark:text-gray-900 py-2 text-[11px] font-bold uppercase text-white disabled:opacity-40">{f}</button>)}
                </div>
                <button type="button" disabled={!!busy || !selection.length} onClick={exportZip} className="mt-1.5 w-full inline-flex items-center justify-center gap-1.5 rounded-lg bg-gradient-to-r from-sky-500 to-blue-600 py-2 text-[11px] font-bold text-white disabled:opacity-40"><FileArchive size={13} /> Single icons ZIP (SVG + PNG 2000px · 4MP + CSV)</button>
              </Panel>
              <Panel icon={Tags} title="Title & keywords">
                <p className="text-[11px] font-semibold leading-snug">{meta.title}</p>
                <p className="mt-1 text-[10px] leading-relaxed text-gray-500 line-clamp-3">{meta.keywords.join(', ')}</p>
                <div className="mt-1.5 grid grid-cols-2 gap-1">
                  <button type="button" onClick={() => copy(meta.title, 't')} className="inline-flex items-center justify-center gap-1 rounded-lg border border-gray-200 dark:border-gray-700 py-1.5 text-[10px] font-bold"><Copy size={11} />{copied === 't' ? 'Copied' : 'Title'}</button>
                  <button type="button" onClick={() => copy(meta.keywords.join(', '), 'k')} className="inline-flex items-center justify-center gap-1 rounded-lg border border-gray-200 dark:border-gray-700 py-1.5 text-[10px] font-bold"><Copy size={11} />{copied === 'k' ? 'Copied' : `${meta.keywords.length} tags`}</button>
                </div>
              </Panel>
              <p className="px-4 py-3 text-[10px] text-gray-400 flex items-center gap-1"><ImageIcon size={11} /> Built-in icons are free; AI sets use credits.</p>
            </aside>
          </div>
        </div>
        <AdSlot slotId="tools-bottom" />
      </main>
      <Footer />
    </div>
  );
}
