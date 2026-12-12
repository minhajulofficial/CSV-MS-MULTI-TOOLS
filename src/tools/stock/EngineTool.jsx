// Shared shell for the v2 SVG-engine generators (Mesh Gradient, Fluid
// Waves, Seamless Pattern). The engine builds a real SVG; the canvas
// preview is that SVG painted at full stock size (plus optional grain for
// raster formats). SVG/EPS downloads are the engine's own vector, so they
// open with named layers in Illustrator.

import React, { useRef, useState, useCallback } from 'react';
import { Palette, Ruler, Image as ImageIcon, Timer, SlidersHorizontal, Dices } from 'lucide-react';
import ToolPanel, { Section, Toggle, SelectField, RangeField, RatioSizeFields } from './ToolPanel';
import { useStockGenerator, RATIO_SIZES, resolveRatioSize, DEFAULT_W, DEFAULT_H } from './utils';
import { PALETTE_OPTIONS, PALETTES, newSeed, paintSvg, applyGrain, crumpleOver } from './stockPalettes.js';

const label = (id) => (PALETTES[id] ? PALETTES[id].label : id);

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
  const seedRef = useRef(newSeed());
  const paintedRef = useRef(false);

  const handleRatioChange = (v) => {
    setRatio(v);
    if (RATIO_SIZES[v]) { setWidth(String(RATIO_SIZES[v][0])); setHeight(String(RATIO_SIZES[v][1])); }
  };

  const draw = useCallback((canvas) => {
    if (!canvas) return;
    const [w, h] = resolveRatioSize(ratio, width, height);
    if (!lockSeed) seedRef.current = newSeed();
    const out = build({ width: w, height: h, style, palette, background: bg, seed: seedRef.current, ...fixed, ...opts });
    lastRef.current = out;
    canvas.width = w;
    canvas.height = h;
    paintedRef.current = false;
    const transparent = bg === 'transparent';
    const seed = seedRef.current;
    paintSvg(canvas, out.svg, w, h)
      .then((ok) => (ok && out.paperSvg ? crumpleOver(canvas.getContext('2d'), out.paperSvg, w, h, seed, out.crumple || 1) : ok))
      .then((ok) => {
        if (!ok || canvas.width !== w || canvas.height !== h) return;
        if (!transparent) applyGrain(canvas.getContext('2d'), w, h, grain);
        paintedRef.current = true;
      });
    setInfo(`${out.info} · ${w}×${h} · ${((w * h) / 1e6).toFixed(1)}MP · seed ${seedRef.current}`);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [build, ratio, width, height, style, palette, bg, grain, opts, lockSeed]);

  const g = useStockGenerator({
    fileBase: () => `${fileStem}_${Date.now()}`,
    format: 'jpg',
    intervalMs: 4000,
    isReady: () => paintedRef.current,
    buildSvg: () => (lastRef.current ? lastRef.current.svg : ''),
    draw,
  });

  return (
    <ToolPanel engine={g} icon={icon} title={title} subtitle={subtitle} accent={accent}>
      {info && <p className="text-[10px] text-gray-500 dark:text-gray-400 pb-3 leading-relaxed">{info}</p>}

      <Section icon={SlidersHorizontal} title="Design">
        <SelectField label="Style" value={style} onChange={setStyle} options={['random', ...styles]} className="w-36" />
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
          <SelectField key={e.key} label={e.label} value={opts[e.key]} onChange={(v) => setOpts((o) => ({ ...o, [e.key]: v }))} options={e.options} className="w-36" />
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

      <Section icon={ImageIcon} title="Output">
        <SelectField label="Format" value={g.format} onChange={g.setFormat} options={['jpg', 'png', 'svg', 'eps']} />
      </Section>
    </ToolPanel>
  );
}
