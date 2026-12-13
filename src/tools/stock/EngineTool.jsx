// Shared shell for the v2 SVG-engine generators (Mesh Gradient, Fluid
// Waves, Seamless Pattern). The engine builds a real SVG; the canvas
// preview is that SVG painted at full stock size (plus optional grain for
// raster formats). SVG/EPS downloads are the engine's own vector, so they
// open with named layers in Illustrator.

import React, { useRef, useState, useCallback, useMemo, useEffect } from 'react';
import { Palette, Ruler, Image as ImageIcon, Timer, SlidersHorizontal, Dices, Layers, Download, Loader2, Tags, History, Copy, Keyboard } from 'lucide-react';
import ToolPanel, { Section, Toggle, SelectField, RangeField, RatioSizeFields } from './ToolPanel';
import { useStockGenerator, RATIO_SIZES, resolveRatioSize, DEFAULT_W, DEFAULT_H, downloadBlob, downloadText } from './utils';
import { metaFor, metaCsv } from './stockMeta.js';
import { svgToEps as richSvgToEps } from '../../services/magicLayerSvg.js';
import { generateUnique, svgFingerprint, freshSeed } from '../uniqueGen';
import { PALETTE_OPTIONS, PALETTES, paintSvg, applyGrain, crumpleOver } from './stockPalettes.js';

const label = (id) => (PALETTES[id] ? PALETTES[id].label : id);
const svgUrl = (svg) => `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// Paint one engine result at full size: SVG, then paper crumple, then grain.
async function renderOut(canvas, out, w, h, seed, grain, transparent) {
  canvas.width = w;
  canvas.height = h;
  let ok = await paintSvg(canvas, out.svg, w, h);
  if (ok && out.paperSvg) ok = await crumpleOver(canvas.getContext('2d'), out.paperSvg, w, h, seed, out.crumple || 1);
  if (!ok || canvas.width !== w || canvas.height !== h) return false;
  if (!transparent) applyGrain(canvas.getContext('2d'), w, h, grain);
  return true;
}

export default function EngineTool({
  build, // (opts) => { svg, info }
  styles,
  icon,
  title,
  subtitle,
  accent,
  fileStem,
  extra = [], // [{ key, label, options, initial }]
  grain: grainDefault = 0, // >0 shows a grain slider
  transparentOption = false,
  hidePalette = false, // engines with their own colour sets (neon, light, sticky)
  fixed = {}, // extra args always passed to build()
  forceSize = null, // (style, opts) => [w, h] | null — fixed artboards per style
}) {
  const [ratio, setRatio] = useState('landscape');
  const [width, setWidth] = useState(DEFAULT_W);
  const [height, setHeight] = useState(DEFAULT_H);
  const [style, setStyle] = useState('random');
  const [palette, setPalette] = useState('random');
  const [grain, setGrain] = useState(grainDefault);
  const [bg, setBg] = useState('palette');
  const [lockSeed, setLockSeed] = useState(false);
  const [opts, setOpts] = useState(() => Object.fromEntries(extra.map((e) => [e.key, e.initial])));
  const [info, setInfo] = useState('');
  const lastRef = useRef(null);
  const seedRef = useRef(freshSeed());
  const paintedRef = useRef(false);
  const keepSeedRef = useRef(false); // live option changes keep the layout
  const restoreRef = useRef(null); // seed to restore from history
  const nameRef = useRef(`${fileStem}_${Date.now()}`);
  const [meta, setMeta] = useState(null);
  const [history, setHistory] = useState([]); // [{ seed, style, palette, opts, bg, thumb }]
  const [copied, setCopied] = useState('');

  const handleRatioChange = (v) => {
    setRatio(v);
    if (RATIO_SIZES[v]) { setWidth(String(RATIO_SIZES[v][0])); setHeight(String(RATIO_SIZES[v][1])); }
  };

  const [mode, setMode] = useState('single');
  const [bundleCount, setBundleCount] = useState(4);
  const [bundle, setBundle] = useState([]); // [{ out, seed, thumb }]
  const [bundleBusy, setBundleBusy] = useState('');

  const args = useCallback((w, h, seed) => ({ width: w, height: h, style, palette, background: bg, seed, ...fixed, ...opts }),
  // eslint-disable-next-line react-hooks/exhaustive-deps
  [style, palette, bg, opts]);

  const draw = useCallback((canvas) => {
    if (!canvas) return;
    const [w, h] = (forceSize && forceSize(style, opts)) || resolveRatioSize(ratio, width, height);
    // A brand-new image (not a restore / locked seed / live option tweak)
    // must never repeat anything this browser generated before.
    const ns = `stock:${fileStem}`;
    let out = null, repeatWarn = false;
    if (restoreRef.current) { seedRef.current = restoreRef.current; restoreRef.current = null; }
    else if (!lockSeed && !keepSeedRef.current) {
      const u = generateUnique(ns, (s) => build(args(w, h, s)), (o) => svgFingerprint(o.svg));
      seedRef.current = u.seed;
      out = u.result;
      repeatWarn = !u.fresh;
    }
    keepSeedRef.current = false;
    const seed = seedRef.current;
    if (!out) out = build(args(w, h, seed));
    lastRef.current = out;
    nameRef.current = `${fileStem}_${seed}`;
    setMeta(metaFor(fileStem, out, { ...opts, background: bg }));
    const tw = 240, th = Math.round((240 * h) / w);
    const snap = { seed, style, palette, opts, bg, thumb: svgUrl(build(args(tw, th, seed)).svg) };
    setHistory((hs) => [snap, ...hs.filter((x) => !(x.seed === seed && x.style === style && x.palette === palette))].slice(0, 12));
    paintedRef.current = false;
    renderOut(canvas, out, w, h, seed, grain, bg === 'transparent').then((ok) => { if (ok) paintedRef.current = true; });
    setInfo(repeatWarn
      ? `No new variations left for these exact options — change style, palette or another option for fresh images · seed ${seed}`
      : `${out.info} · ${w}×${h} · ${((w * h) / 1e6).toFixed(1)}MP · seed ${seed} · new`);
    if (mode === 'bundle') {
      // The preview is variation 1; the rest get fresh seeds.
      const items = [{ out, seed }];
      for (let i = 1; i < bundleCount; i++) {
        const u = generateUnique(ns, (s) => build(args(w, h, s)), (o) => svgFingerprint(o.svg));
        items.push({ out: u.result, seed: u.seed });
      }
      setBundle(items.map((it) => ({ ...it, thumb: svgUrl(build(args(360, Math.round((360 * h) / w), it.seed)).svg) })));
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [build, args, ratio, width, height, grain, bg, lockSeed, mode, bundleCount]);

  const downloadBundle = async (fmt) => {
    if (!bundle.length || bundleBusy) return;
    const [w, h] = (forceSize && forceSize(style, opts)) || resolveRatioSize(ratio, width, height);
    const off = document.createElement('canvas');
    const stamp = Date.now();
    const csvRows = [];
    for (let i = 0; i < bundle.length; i++) {
      setBundleBusy(`Saving ${i + 1}/${bundle.length}…`);
      const { out, seed } = bundle[i];
      const name = `${fileStem}_${stamp}_${String(i + 1).padStart(2, '0')}`;
      const m = metaFor(fileStem, out, { ...opts, background: bg });
      csvRows.push({ filename: `${name}.${fmt === 'png' ? 'png' : fmt === 'svg' ? 'svg' : fmt === 'eps' ? 'eps' : 'jpg'}`, ...m });
      try {
        if (fmt === 'svg') downloadBlob(new Blob([out.svg], { type: 'image/svg+xml;charset=utf-8' }), `${name}.svg`);
        else if (fmt === 'eps') downloadBlob(new Blob([await richSvgToEps(out.svg, name)], { type: 'application/postscript' }), `${name}.eps`);
        else {
          await renderOut(off, out, w, h, seed, grain, bg === 'transparent');
          const type = fmt === 'png' ? 'image/png' : 'image/jpeg';
          const blob = await new Promise((r) => off.toBlob(r, type, 0.92));
          if (blob) downloadBlob(blob, `${name}.${fmt === 'png' ? 'png' : 'jpg'}`);
        }
      } catch { /* skip this one, keep going */ }
      await sleep(350);
    }
    downloadText(metaCsv(csvRows), `${fileStem}_${stamp}_metadata.csv`, 'text/csv;charset=utf-8');
    setBundleBusy('');
  };

  // Style picker thumbnails: each style drawn once, small, fixed seed.
  const thumbs = useMemo(() => {
    const t = {};
    styles.forEach((s) => {
      try { t[s] = svgUrl(build({ width: 300, height: 200, style: s, palette: 'random', background: 'palette', seed: 7, ...fixed, ...Object.fromEntries(extra.filter((x) => x.type !== 'text').map((x) => [x.key, x.initial])) }).svg); } catch { t[s] = ''; }
    });
    return t;
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [build, styles]);

  const g = useStockGenerator({
    fileBase: () => nameRef.current,
    format: 'jpg',
    intervalMs: 4000,
    isReady: () => paintedRef.current,
    buildSvg: () => (lastRef.current ? lastRef.current.svg : ''),
    draw,
  });

  // Live preview: re-render (same layout) shortly after any option change.
  const firstRef = useRef(true);
  useEffect(() => {
    if (firstRef.current) { firstRef.current = false; return undefined; }
    const t = setTimeout(() => { keepSeedRef.current = true; g.generate(); }, 450);
    return () => clearTimeout(t);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [style, palette, opts, bg, grain, ratio, width, height]);

  // Keyboard: Space = generate, D = download (not while typing).
  useEffect(() => {
    const onKey = (ev) => {
      const tag = (ev.target && ev.target.tagName) || '';
      if (/INPUT|TEXTAREA|SELECT/.test(tag) || ev.ctrlKey || ev.metaKey || ev.altKey) return;
      if (ev.code === 'Space') { ev.preventDefault(); g.generate(); }
      else if (ev.key === 'd' || ev.key === 'D') g.download();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [g]);

  const restore = (hItem) => {
    restoreRef.current = hItem.seed;
    setStyle(hItem.style); setPalette(hItem.palette); setOpts(hItem.opts); setBg(hItem.bg);
    // If nothing changed the live effect will not fire, so render directly.
    setTimeout(() => { if (restoreRef.current) g.generate(); }, 500);
  };

  const copy = (text, what) => {
    try { navigator.clipboard.writeText(text); setCopied(what); setTimeout(() => setCopied(''), 1500); } catch { /* clipboard blocked */ }
  };

  return (
    <ToolPanel engine={g} icon={icon} title={title} subtitle={subtitle} accent={accent}>
      {info && <p className="text-[10px] text-gray-500 dark:text-gray-400 pb-3 leading-relaxed">{info}</p>}

      <Section icon={SlidersHorizontal} title="Design">
        <div className="grid grid-cols-3 gap-1.5">
          {['random', ...styles].map((s) => (
            <button
              key={s}
              type="button"
              onClick={() => setStyle(s)}
              title={s}
              className={`rounded-lg border p-0.5 text-left transition-colors ${style === s ? 'border-green-500 ring-1 ring-green-500/50' : 'border-gray-200 dark:border-gray-700 hover:border-green-400'}`}
            >
              {s === 'random'
                ? <span className="flex aspect-[3/2] items-center justify-center rounded-md bg-gradient-to-br from-green-400 to-emerald-600 text-white"><Dices size={16} /></span>
                : <img src={thumbs[s]} alt="" className="block aspect-[3/2] w-full rounded-md object-cover" loading="lazy" />}
              <span className="block truncate px-0.5 pt-0.5 text-[9px] font-semibold capitalize text-gray-600 dark:text-gray-300">{s === 'random' ? 'Random mix' : s}</span>
            </button>
          ))}
        </div>
        {extra.map((e) => (e.type === 'text' ? (
          <label key={e.key} className="flex flex-col gap-1">
            <span className="text-xs text-gray-600 dark:text-gray-300">{e.label}</span>
            <input
              value={opts[e.key]}
              maxLength={e.maxLength || 40}
              placeholder={e.placeholder}
              onChange={(ev) => { const v = ev.target.value; setOpts((o) => ({ ...o, [e.key]: v })); }}
              className="w-full rounded-lg bg-gray-50 dark:bg-gray-800/60 border border-gray-200 dark:border-gray-700 px-2 py-1.5 text-xs text-gray-800 dark:text-gray-200 focus:outline-none focus:border-green-500"
            />
          </label>
        ) : (
          e.optionLabels ? (
            <label key={e.key} className="flex flex-col gap-1">
              <span className="text-xs text-gray-600 dark:text-gray-300">{e.label}</span>
              <select value={opts[e.key]} onChange={(ev) => { const v = ev.target.value; setOpts((o) => ({ ...o, [e.key]: v })); }} className="w-full rounded-lg bg-gray-50 dark:bg-gray-800/60 border border-gray-200 dark:border-gray-700 px-2 py-1.5 text-xs text-gray-800 dark:text-gray-200 focus:outline-none focus:border-green-500">
                {e.options.map((o) => <option key={o} value={o}>{e.optionLabels[o] || o}</option>)}
              </select>
            </label>
          ) : (
            <SelectField key={e.key} label={e.label} value={opts[e.key]} onChange={(v) => setOpts((o) => ({ ...o, [e.key]: v }))} options={e.options} className="w-36" />
          )
        )))}
        {grainDefault > 0 && <RangeField label="Grain (JPG/PNG)" value={grain} onChange={(v) => setGrain(Number(v))} min={0} max={40} step={1} />}
      </Section>

      {(!hidePalette || transparentOption) && <Section icon={Palette} title="Colour">
        {!hidePalette && <label className="flex items-center justify-between gap-2">
          <span className="text-xs text-gray-600 dark:text-gray-300">Palette</span>
          <select
            value={palette}
            onChange={(e) => setPalette(e.target.value)}
            className="w-36 shrink-0 rounded-lg bg-gray-50 dark:bg-gray-800/60 border border-gray-200 dark:border-gray-700 px-2 py-1.5 text-xs text-gray-800 dark:text-gray-200 focus:outline-none focus:border-green-500"
          >
            {PALETTE_OPTIONS.map((p) => <option key={p} value={p}>{p === 'random' ? 'Random (trend mix)' : label(p)}</option>)}
          </select>
        </label>}
        {!hidePalette && palette !== 'random' && (
          <div className="flex gap-1">
            {PALETTES[palette].colors.map((c) => <span key={c} className="h-5 flex-1 rounded border border-black/10" style={{ background: c }} />)}
          </div>
        )}
        {transparentOption && <SelectField label="Background" value={bg} onChange={setBg} options={hidePalette ? ['palette', 'transparent'] : ['palette', 'transparent']} />}
      </Section>}

      {meta && (
        <Section icon={Tags} title="Title & keywords">
          <p className="text-[11px] font-semibold text-gray-700 dark:text-gray-200 leading-snug">{meta.title}</p>
          <p className="text-[10px] text-gray-500 dark:text-gray-400 leading-relaxed line-clamp-3">{meta.keywords.join(', ')}</p>
          <div className="grid grid-cols-3 gap-1">
            <button type="button" onClick={() => copy(meta.title, 'title')} className="inline-flex items-center justify-center gap-1 rounded-lg border border-gray-200 dark:border-gray-700 py-1.5 text-[10px] font-bold"><Copy size={11} />{copied === 'title' ? 'Copied' : 'Title'}</button>
            <button type="button" onClick={() => copy(meta.keywords.join(', '), 'kw')} className="inline-flex items-center justify-center gap-1 rounded-lg border border-gray-200 dark:border-gray-700 py-1.5 text-[10px] font-bold"><Copy size={11} />{copied === 'kw' ? 'Copied' : `${meta.keywords.length} tags`}</button>
            <button type="button" onClick={() => downloadText(metaCsv([{ filename: `${nameRef.current}.${g.format}`, ...meta }]), `${nameRef.current}_metadata.csv`, 'text/csv;charset=utf-8')} className="inline-flex items-center justify-center gap-1 rounded-lg border border-gray-200 dark:border-gray-700 py-1.5 text-[10px] font-bold"><Download size={11} />CSV</button>
          </div>
          <p className="text-[9px] text-gray-400">Adobe Stock CSV format · file name matches your download · edit before upload</p>
        </Section>
      )}

      {history.length > 1 && (
        <Section icon={History} title="History">
          <div className="grid grid-cols-4 gap-1">
            {history.map((hItem) => (
              <button key={`${hItem.seed}-${hItem.style}-${hItem.palette}`} type="button" onClick={() => restore(hItem)} title="Bring this design back" className={`rounded border ${hItem.seed === seedRef.current ? 'border-green-500' : 'border-gray-200 dark:border-gray-700'} hover:border-green-400`}>
                <img src={hItem.thumb} alt="" className="block w-full rounded" />
              </button>
            ))}
          </div>
        </Section>
      )}

      <Section icon={Layers} title="Mode">
        <div className="grid grid-cols-2 gap-1 rounded-lg bg-gray-100 dark:bg-gray-800 p-1">
          {['single', 'bundle'].map((m) => (
            <button key={m} type="button" onClick={() => { setMode(m); if (m === 'single') setBundle([]); }} className={`rounded-md py-1.5 text-[11px] font-bold uppercase tracking-wider ${mode === m ? 'bg-white dark:bg-gray-900 text-green-600 shadow-sm' : 'text-gray-500'}`}>{m}</button>
          ))}
        </div>
        {mode === 'bundle' && (
          <>
            <SelectField label="Variations" value={bundleCount} onChange={(v) => setBundleCount(Math.max(2, Math.min(12, parseInt(v, 10) || 4)))} options={[2, 4, 6, 8, 12]} />
            <p className="text-[10px] text-gray-500 dark:text-gray-400">Press Generate to make {bundleCount} variations of the selected style, then save them all at once.</p>
            {bundle.length > 0 && (
              <>
                <div className="grid grid-cols-3 gap-1">
                  {bundle.map((b, i) => <img key={b.seed} src={b.thumb} alt={`Variation ${i + 1}`} className="block w-full rounded border border-gray-200 dark:border-gray-700" />)}
                </div>
                <button
                  type="button"
                  disabled={!!bundleBusy}
                  onClick={() => downloadBundle(g.format)}
                  className="w-full inline-flex items-center justify-center gap-1.5 rounded-xl bg-gradient-to-r from-sky-500 to-blue-600 py-2 text-[11px] font-bold uppercase tracking-wider text-white disabled:opacity-50"
                >
                  {bundleBusy ? <Loader2 size={13} className="animate-spin" /> : <Download size={13} />} {bundleBusy || `Download all ${bundle.length} (${g.format.toUpperCase()})`}
                </button>
              </>
            )}
          </>
        )}
      </Section>

      <Section icon={Ruler} title="Canvas Size">
        <RatioSizeFields ratio={ratio} onRatio={handleRatioChange} width={width} height={height} onWidth={setWidth} onHeight={setHeight} />
      </Section>

      <Section icon={Dices} title="Variation">
        <Toggle checked={lockSeed} onChange={setLockSeed} label="Lock layout (re-colour / resize same design)" />
      </Section>

      <Section icon={Timer} title="Auto Generate">
        <Toggle checked={g.auto} onChange={g.setAuto} label="Auto-generate loop" />
        <SelectField label="Speed (ms)" value={g.interval} onChange={(v) => g.setInterval(parseInt(v, 10) || 4000)} options={[2000, 4000, 8000]} />
      </Section>

      <p className="flex items-center gap-1 text-[9px] text-gray-400 pb-2"><Keyboard size={10} /> Space = generate · D = download · options update the preview live</p>

      <Section icon={ImageIcon} title="Output">
        <SelectField label="Format" value={g.format} onChange={g.setFormat} options={['jpg', 'png', 'svg', 'eps']} />
      </Section>
    </ToolPanel>
  );
}
