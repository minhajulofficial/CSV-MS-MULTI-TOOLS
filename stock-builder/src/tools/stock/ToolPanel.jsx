// Full-screen workspace for a Stock Image Builder generator.
//
//   ┌────header: icon + title + subtitle────────────────────────┐
//   │
//   ├────────── big canvas preview ────────────┬── settings ────┤
//   │  (actions live above the canvas)         │  (fixed,       │
//   │                                          │   scrollable)  │
//   └──────────────────────────────────────────┴────────────────┘
//
// Actions (Generate / Auto / Auto-Save / Download) come from the shared
// engine, so every tool gets identical, working controls.
//
// <ToolPanel engine={...} icon={} title={} subtitle={} accent={}>
//   ...control JSX, rendered in the right-hand settings column...
// </ToolPanel>

import React from 'react';
import { createPortal } from 'react-dom';
import { Wand2, Play, Square, Download, Loader2 } from 'lucide-react';

export function Section({ icon: Icon, title, children, className }) {
  return (
    <div className={`pb-4 mb-4 border-b border-gray-100 dark:border-gray-800 last:border-0 last:mb-0 last:pb-0 ${className || ''}`}>
      <div className="flex items-center gap-1.5 text-[10px] font-bold text-green-500 uppercase tracking-[0.15em] mb-3">
        {Icon && <Icon size={11} />}
        <span>{title}</span>
      </div>
      <div className="space-y-2.5">{children}</div>
    </div>
  );
}

export function Toggle({ checked, onChange, label, disabled }) {
  return (
    <button
      type="button"
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className="w-full flex items-center justify-between gap-2 py-0.5 text-left disabled:opacity-40"
    >
      <span className="text-xs text-gray-600 dark:text-gray-300">{label}</span>
      <span className={`relative inline-flex h-5 w-9 shrink-0 items-center rounded-full transition-colors ${checked ? 'bg-green-500' : 'bg-gray-300 dark:bg-gray-700'}`}>
        <span className={`inline-block h-4 w-4 transform rounded-full bg-white shadow transition-transform ${checked ? 'translate-x-4' : 'translate-x-0.5'}`} />
      </span>
    </button>
  );
}

export function ColorField({ label, value, onChange, disabled }) {
  return (
    <label className="flex items-center justify-between gap-2">
      <span className="text-xs text-gray-600 dark:text-gray-300">{label}</span>
      <input
        type="color"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        disabled={disabled}
        className="h-7 w-10 shrink-0 cursor-pointer rounded border border-gray-200 dark:border-gray-700 bg-transparent p-0.5 disabled:opacity-40"
      />
    </label>
  );
}

export function NumberField({ label, value, onChange, min, max, step }) {
  return (
    <label className="flex items-center justify-between gap-2">
      <span className="text-xs text-gray-600 dark:text-gray-300">{label}</span>
      <input
        type="number"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="w-24 rounded-lg bg-gray-50 dark:bg-gray-800/60 border border-gray-200 dark:border-gray-700 px-2 py-1.5 text-xs text-gray-800 dark:text-gray-200 focus:outline-none focus:border-green-500 disabled:opacity-40 disabled:cursor-not-allowed"
      />
    </label>
  );
}

export function SelectField({ label, value, onChange, options, className }) {
  return (
    <label className="flex items-center justify-between gap-2">
      <span className="text-xs text-gray-600 dark:text-gray-300">{label}</span>
      <select
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className={`w-28 shrink-0 rounded-lg bg-gray-50 dark:bg-gray-800/60 border border-gray-200 dark:border-gray-700 px-2 py-1.5 text-xs text-gray-800 dark:text-gray-200 focus:outline-none focus:border-green-500 disabled:opacity-40 ${className || ''}`}
      >
        {options.map((o) => (
          <option key={o} value={o}>{o}</option>
        ))}
      </select>
    </label>
  );
}

export function RangeField({ label, value, onChange, min, max, step }) {
  return (
    <label className="flex flex-col gap-1.5">
      <span className="text-xs text-gray-600 dark:text-gray-300 flex items-center justify-between">
        {label}
        <span className="tabular-nums text-gray-400 dark:text-gray-500">{value}</span>
      </span>
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="w-full accent-green-500"
      />
    </label>
  );
}

export function ActionBar({ engine, accent = 'from-green-400 to-emerald-600', busy }) {
  const g = engine;
  const btn = 'inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl text-xs font-bold uppercase tracking-wider shadow-md hover:opacity-90 transition-opacity disabled:opacity-40 disabled:cursor-not-allowed';
  return (
    <div className="flex flex-wrap items-center gap-2">
      <button
        onClick={() => { try { g.generate(); } catch {} }}
        disabled={busy}
        className={`${btn} bg-gradient-to-r ${accent} text-white`}
      >
        {busy ? <Loader2 size={14} className="animate-spin" /> : <Wand2 size={14} />} Generate
      </button>
      <button
        onClick={() => g.setAuto(!g.auto)}
        className={`${btn} border ${g.auto ? 'border-red-300 dark:border-red-800 text-red-500 bg-red-50 dark:bg-red-900/10' : 'border-gray-200 dark:border-gray-700 text-gray-700 dark:text-gray-300 bg-white dark:bg-gray-800 hover:bg-gray-50 dark:hover:bg-gray-700'}`}
      >
        {g.auto ? <Square size={13} /> : <Play size={13} />} Auto
      </button>
      <button
        onClick={() => g.setAutosave(!g.autosave)}
        className={`${btn} border ${g.autosave ? 'border-green-300 dark:border-green-800 text-green-600 bg-green-50 dark:bg-green-900/10' : 'border-gray-200 dark:border-gray-700 text-gray-700 dark:text-gray-300 bg-white dark:bg-gray-800 hover:bg-gray-50 dark:hover:bg-gray-700'}`}
      >
        <Download size={13} /> Auto-Save {g.autosave ? 'ON' : 'OFF'}
      </button>
      <button
        onClick={() => { try { g.download(); } catch {} }}
        className={`${btn} bg-gradient-to-r from-sky-500 to-blue-600 text-white`}
      >
        <Download size={14} /> Download
      </button>
      {g.status && <span className="text-[10px] text-gray-500 dark:text-gray-400 tabular-nums">{g.status}</span>}
    </div>
  );
}

export default function ToolPanel({
  engine,
  icon: Icon = Wand2,
  title,
  subtitle,
  accent = 'from-green-400 to-emerald-600',
  children,
  maxWidth = 'max-w-[1400px]',
  hidePreview = false,
  hideControls = false,
}) {
  // Stock-builder split: left sidebar (#stock-tool-controls) holds controls, main shows preview.
  // Use layout effect to avoid flash of old grid on first paint.
  const [isStockBuilder, setIsStockBuilder] = React.useState(() => typeof document !== 'undefined' && !!document.getElementById('stock-tool-controls'));
  React.useLayoutEffect(() => {
    setIsStockBuilder(!!document.getElementById('stock-tool-controls'));
  }, []);
  if (isStockBuilder) {
    const portalEl = typeof document !== 'undefined' ? document.getElementById('stock-tool-controls') : null;
    return (
      <div className={`${maxWidth} mx-auto`}>
        <div className="flex flex-wrap items-center gap-3 mb-4">
          <span className={`inline-flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br ${accent} text-white shadow-md`}>
            <Icon size={20} />
          </span>
          <div className="min-w-0 flex-1">
            <h2 className="text-base font-bold text-gray-800 dark:text-white leading-tight">{title}</h2>
            {subtitle && <p className="text-[11px] text-gray-500 dark:text-gray-400">{subtitle}</p>}
          </div>
        </div>
        {portalEl && createPortal(<div>{children}</div>, portalEl)}
        <div className="rounded-2xl border border-gray-200 dark:border-gray-800 bg-white dark:bg-gray-900 p-4 md:p-5">
          <div className="mb-4"><ActionBar engine={engine} accent={accent} /></div>
          <div className="rounded-xl overflow-hidden border border-gray-200 dark:border-gray-800 bg-gray-50 dark:bg-gray-800/40">
            <canvas ref={engine.canvasRef} style={{ width: '100%', height: 'auto', display: 'block', borderRadius: '0.75rem' }} />
          </div>
          <p className="mt-2 text-[10px] text-gray-400 dark:text-gray-500">
            Preview · {engine.format.toUpperCase()}
          </p>
        </div>
      </div>
    );
  }

  if (hidePreview && hideControls) return null;
  if (hidePreview) {
    return (
      <div className="bg-white dark:bg-gray-900 rounded-2xl border border-gray-200 dark:border-gray-800 p-4 md:p-5">
        <div className="flex items-center gap-2 mb-4">
          <span className={`inline-flex h-8 w-8 items-center justify-center rounded-xl bg-gradient-to-br ${accent} text-white shadow-md`}>
            <Icon size={16} />
          </span>
          <div>
            <h3 className="text-sm font-bold">{title}</h3>
            {subtitle && <p className="text-[11px] text-gray-500 dark:text-gray-400">{subtitle}</p>}
          </div>
        </div>
        <div>{children}</div>
      </div>
    );
  }
  if (hideControls) {
    return (
      <div className={`${maxWidth} mx-auto`}>
        <div className="flex flex-wrap items-center gap-3 mb-4">
          <span className={`inline-flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br ${accent} text-white shadow-md`}>
            <Icon size={20} />
          </span>
          <div className="min-w-0 flex-1">
            <h2 className="text-base font-bold text-gray-800 dark:text-white leading-tight">{title}</h2>
            {subtitle && <p className="text-[11px] text-gray-500 dark:text-gray-400">{subtitle}</p>}
          </div>
        </div>
        <div className="rounded-2xl border border-gray-200 dark:border-gray-800 bg-white dark:bg-gray-900 p-4 md:p-5">
          <div className="mb-4"><ActionBar engine={engine} accent={accent} /></div>
          <div className="rounded-xl overflow-hidden border border-gray-200 dark:border-gray-800 bg-gray-50 dark:bg-gray-800/40">
            <canvas ref={engine.canvasRef} style={{ width: '100%', height: 'auto', display: 'block', borderRadius: '0.75rem' }} />
          </div>
          <p className="mt-2 text-[10px] text-gray-400 dark:text-gray-500">
            Preview · {engine.format.toUpperCase()}
          </p>
        </div>
      </div>
    );
  }
  return (
    <div className={`${maxWidth} mx-auto`}>
      {/* Header */}
      <div className="flex flex-wrap items-center gap-3 mb-4">
        <span className={`inline-flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br ${accent} text-white shadow-md`}>
          <Icon size={20} />
        </span>
        <div className="min-w-0 flex-1">
          <h2 className="text-base font-bold text-gray-800 dark:text-white leading-tight">{title}</h2>
          {subtitle && <p className="text-[11px] text-gray-500 dark:text-gray-400">{subtitle}</p>}
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_330px] gap-5 items-start">
        {/* Preview pane */}
        <div className="min-w-0 rounded-2xl border border-gray-200 dark:border-gray-800 bg-white dark:bg-gray-900 p-4 md:p-5 lg:sticky lg:top-[72px]">
          <div className="mb-4"><ActionBar engine={engine} accent={accent} /></div>
          <div className="rounded-xl overflow-hidden border border-gray-200 dark:border-gray-800 bg-gray-50 dark:bg-gray-800/40">
            <canvas ref={engine.canvasRef} style={{ width: '100%', height: 'auto', display: 'block', borderRadius: '0.75rem' }} />
          </div>
          <p className="mt-2 text-[10px] text-gray-400 dark:text-gray-500">
            Preview · {engine.format.toUpperCase()}
          </p>
        </div>

        {/* Settings pane */}
        <aside className="bg-white dark:bg-gray-900 rounded-2xl border border-gray-200 dark:border-gray-800 p-4 md:p-5 lg:sticky lg:top-[72px] lg:max-h-[calc(100vh-120px)] lg:overflow-y-auto">
          {children}
        </aside>
      </div>
    </div>
  );
}