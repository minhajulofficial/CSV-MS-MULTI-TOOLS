import React, { useState } from 'react';
import { Wand2, ImageIcon, X, Menu, ChevronDown, Settings, Info } from 'lucide-react';
import { AdBannerSidebar } from './AdBanner';

function Section({ title, icon: Icon, defaultOpen = true, children }) {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <div>
      <button
        onClick={() => setOpen(!open)}
        className="w-full flex items-center justify-between px-5 py-3 text-xs font-semibold text-slate-400 uppercase tracking-wider hover:text-slate-300 transition-colors"
      >
        <span className="flex items-center gap-2">
          {Icon && <Icon size={13} />}
          {title}
        </span>
        <ChevronDown size={14} className={`transition-transform duration-200 ${open ? '' : '-rotate-90'}`} />
      </button>
      {open && <div className="px-5 pb-4">{children}</div>}
    </div>
  );
}

function Slider({ label, value, onChange, min, max }) {
  return (
    <div className="mb-4">
      <div className="flex items-center justify-between mb-1.5">
        <span className="text-xs text-slate-400 flex items-center gap-1">
          {label}
          <Info size={10} className="text-slate-600" />
        </span>
        <span className="text-xs font-semibold text-cyan-400">{value}</span>
      </div>
      <input
        type="range"
        min={min}
        max={max}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
        className="w-full"
      />
    </div>
  );
}

function Toggle({ label, checked, onChange, info }) {
  return (
    <div className="flex items-center justify-between py-2.5">
      <span className="text-xs font-semibold text-slate-300 uppercase tracking-wide flex items-center gap-1">
        {label}
        {info && <Info size={10} className="text-slate-600" />}
      </span>
      <div
        className={`toggle-switch ${checked ? 'active' : ''}`}
        onClick={() => onChange(!checked)}
        role="button"
        tabIndex={0}
        aria-label={label}
      />
    </div>
  );
}

export default function Sidebar({ isOpen, onClose, options, setOptions }) {
  return (
    <>
      {isOpen && (
        <div className="fixed inset-0 bg-black/60 z-40 lg:hidden" onClick={onClose} />
      )}

      <aside
        className={`fixed top-0 left-0 h-full w-[210px] bg-dark-800 border-r border-dark-600/30 z-50 flex flex-col overflow-y-auto transition-transform duration-300 lg:translate-x-0 ${
          isOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        {/* Mobile close */}
        <div className="flex items-center justify-end p-3 lg:hidden">
          <button onClick={onClose} className="p-1 rounded-lg hover:bg-dark-700 text-slate-400 transition-colors">
            <X size={18} />
          </button>
        </div>

        {/* Mode Selection */}
        <Section title="Mode Selection" defaultOpen={true}>
          <div className="flex gap-2">
            <button
              onClick={() => setOptions((o) => ({ ...o, mode: 'metadata' }))}
              className={`flex-1 flex items-center justify-center gap-1.5 py-2 px-2 rounded-lg text-xs font-medium transition-all ${
                options.mode === 'metadata'
                  ? 'bg-cyan-500/15 text-cyan-400 border border-cyan-500/30'
                  : 'bg-dark-700/50 text-slate-400 border border-dark-600/30 hover:text-slate-300'
              }`}
            >
              <Wand2 size={13} />
              Metadata
            </button>
            <button
              onClick={() => setOptions((o) => ({ ...o, mode: 'img2prompt' }))}
              className={`flex-1 flex items-center justify-center gap-1.5 py-2 px-2 rounded-lg text-xs font-medium transition-all ${
                options.mode === 'img2prompt'
                  ? 'bg-cyan-500/15 text-cyan-400 border border-cyan-500/30'
                  : 'bg-dark-700/50 text-slate-400 border border-dark-600/30 hover:text-slate-300'
              }`}
            >
              <ImageIcon size={13} />
              Image to Prompt
            </button>
          </div>
        </Section>

        <div className="mx-5 border-t border-dark-600/30" />

        {/* Metadata Customization */}
        <Section title="Metadata Customization" defaultOpen={true}>
          <Slider label="Min Title Words" value={options.titleMin} onChange={(v) => setOptions((o) => ({ ...o, titleMin: v }))} min={1} max={20} />
          <Slider label="Max Title Words" value={options.titleMax} onChange={(v) => setOptions((o) => ({ ...o, titleMax: v }))} min={5} max={50} />
          <Slider label="Min Keywords" value={options.kwMin} onChange={(v) => setOptions((o) => ({ ...o, kwMin: v }))} min={5} max={60} />
          <Slider label="Max Keywords" value={options.kwMax} onChange={(v) => setOptions((o) => ({ ...o, kwMax: v }))} min={10} max={80} />
          <Slider label="Min Description Words" value={options.descMin} onChange={(v) => setOptions((o) => ({ ...o, descMin: v }))} min={5} max={50} />
          <Slider label="Max Description Words" value={options.descMax} onChange={(v) => setOptions((o) => ({ ...o, descMax: v }))} min={10} max={80} />
        </Section>

        <div className="mx-5 border-t border-dark-600/30" />

        {/* Settings */}
        <Section title="Settings" icon={Settings} defaultOpen={true}>
          <Toggle label="Single Word Keywords" checked={options.singleWordKw} onChange={(v) => setOptions((o) => ({ ...o, singleWordKw: v }))} info />
          <Toggle label="Silhouette" checked={options.silhouette} onChange={(v) => setOptions((o) => ({ ...o, silhouette: v }))} info />
          <Toggle label="Custom Prompt" checked={options._customPromptEnabled} onChange={(v) => setOptions((o) => ({ ...o, _customPromptEnabled: v, customPrompt: v ? o.customPrompt : '' }))} info />

          {options._customPromptEnabled && (
            <textarea
              value={options.customPrompt}
              onChange={(e) => setOptions((o) => ({ ...o, customPrompt: e.target.value }))}
              placeholder="Enter your custom prompt..."
              className="w-full h-20 mt-1 bg-dark-700/80 border border-dark-600/30 rounded-lg px-3 py-2 text-xs text-slate-300 placeholder-slate-600 resize-none focus:outline-none focus:border-cyan-500/40 transition-all"
            />
          )}

          <Toggle label="Transparent Background" checked={options.transparent} onChange={(v) => setOptions((o) => ({ ...o, transparent: v }))} info />
          <Toggle label="Prohibited Words" checked={options.prohibitedWords || false} onChange={(v) => setOptions((o) => ({ ...o, prohibitedWords: v }))} info />
        </Section>

        <div className="mx-5 border-t border-dark-600/30" />

        <AdBannerSidebar />
      </aside>
    </>
  );
}

export function SidebarToggle({ onClick }) {
  return (
    <button
      onClick={onClick}
      className="lg:hidden fixed top-4 left-3 z-50 p-1.5 rounded-lg bg-dark-800 border border-dark-600/30 text-slate-400 hover:text-slate-200 transition-colors"
    >
      <Menu size={18} />
    </button>
  );
}
