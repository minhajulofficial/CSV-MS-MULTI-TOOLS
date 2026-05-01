import React from 'react';
import { Wand2, ImageIcon, X, Menu } from 'lucide-react';
import AdBanner from './AdBanner';

function Slider({ label, value, onChange, min, max }) {
  return (
    <div className="mb-5">
      <div className="flex items-center justify-between mb-2">
        <span className="text-sm text-slate-400">{label}</span>
        <span className="text-sm font-semibold text-blue-400 bg-blue-500/10 px-2.5 py-0.5 rounded-md">
          {value}
        </span>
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

function Toggle({ label, checked, onChange }) {
  return (
    <div className="flex items-center justify-between py-3">
      <span className="text-sm text-slate-300">{label}</span>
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
      {/* Mobile overlay */}
      {isOpen && (
        <div
          className="fixed inset-0 bg-black/60 z-40 lg:hidden"
          onClick={onClose}
        />
      )}

      {/* Sidebar */}
      <aside
        className={`fixed top-0 left-0 h-full w-[280px] bg-dark-800 border-r border-slate-800/50 z-50 flex flex-col overflow-y-auto transition-transform duration-300 lg:translate-x-0 ${
          isOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        {/* Mobile close button */}
        <div className="flex items-center justify-end p-4 lg:hidden">
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg hover:bg-slate-700/50 text-slate-400 transition-colors"
          >
            <X size={20} />
          </button>
        </div>

        {/* Mode Selection */}
        <div className="px-5 pt-6 pb-4">
          <h3 className="text-xs font-semibold text-slate-500 uppercase tracking-wider mb-4">
            Mode Selection
          </h3>
          <div className="flex gap-2">
            <button
              onClick={() => setOptions((o) => ({ ...o, mode: 'metadata' }))}
              className={`flex-1 flex items-center justify-center gap-2 py-2.5 px-3 rounded-xl text-sm font-medium transition-all duration-200 ${
                options.mode === 'metadata'
                  ? 'bg-blue-500/15 text-blue-400 border border-blue-500/30 glow-blue'
                  : 'bg-slate-800/50 text-slate-400 border border-slate-700/50 hover:bg-slate-700/50 hover:text-slate-300'
              }`}
            >
              <Wand2 size={16} />
              Metadata
            </button>
            <button
              onClick={() => setOptions((o) => ({ ...o, mode: 'img2prompt' }))}
              className={`flex-1 flex items-center justify-center gap-2 py-2.5 px-3 rounded-xl text-sm font-medium transition-all duration-200 ${
                options.mode === 'img2prompt'
                  ? 'bg-blue-500/15 text-blue-400 border border-blue-500/30 glow-blue'
                  : 'bg-slate-800/50 text-slate-400 border border-slate-700/50 hover:bg-slate-700/50 hover:text-slate-300'
              }`}
            >
              <ImageIcon size={16} />
              Image to Prompt
            </button>
          </div>
        </div>

        {/* Divider */}
        <div className="mx-5 border-t border-slate-700/50" />

        {/* Metadata Customization */}
        <div className="px-5 pt-5 pb-2">
          <h3 className="text-xs font-semibold text-slate-500 uppercase tracking-wider mb-5">
            Metadata Customization
          </h3>
          <Slider label="Min Title Words" value={options.titleMin} onChange={(v) => setOptions((o) => ({ ...o, titleMin: v }))} min={1} max={20} />
          <Slider label="Max Title Words" value={options.titleMax} onChange={(v) => setOptions((o) => ({ ...o, titleMax: v }))} min={5} max={50} />
          <Slider label="Min Keywords" value={options.kwMin} onChange={(v) => setOptions((o) => ({ ...o, kwMin: v }))} min={5} max={60} />
          <Slider label="Max Keywords" value={options.kwMax} onChange={(v) => setOptions((o) => ({ ...o, kwMax: v }))} min={10} max={80} />
          <Slider label="Min Description Words" value={options.descMin} onChange={(v) => setOptions((o) => ({ ...o, descMin: v }))} min={5} max={50} />
          <Slider label="Max Description Words" value={options.descMax} onChange={(v) => setOptions((o) => ({ ...o, descMax: v }))} min={10} max={80} />
        </div>

        {/* Divider */}
        <div className="mx-5 border-t border-slate-700/50" />

        {/* Settings */}
        <div className="px-5 pt-4 pb-6">
          <h3 className="text-xs font-semibold text-slate-500 uppercase tracking-wider mb-2">
            Settings
          </h3>
          <Toggle label="Single Word Keywords" checked={options.singleWordKw} onChange={(v) => setOptions((o) => ({ ...o, singleWordKw: v }))} />
          <Toggle label="Silhouette" checked={options.silhouette} onChange={(v) => setOptions((o) => ({ ...o, silhouette: v }))} />
          <Toggle
            label="Custom Prompt"
            checked={options._customPromptEnabled}
            onChange={(v) => setOptions((o) => ({ ...o, _customPromptEnabled: v, customPrompt: v ? o.customPrompt : '' }))}
          />

          {options._customPromptEnabled && (
            <div className="mt-2 mb-3">
              <textarea
                value={options.customPrompt}
                onChange={(e) => setOptions((o) => ({ ...o, customPrompt: e.target.value }))}
                placeholder="Enter your custom prompt here..."
                className="w-full h-24 bg-slate-800/80 border border-slate-700/50 rounded-xl px-4 py-3 text-sm text-slate-300 placeholder-slate-600 resize-none focus:outline-none focus:border-blue-500/50 focus:ring-1 focus:ring-blue-500/20 transition-all"
              />
            </div>
          )}

          <Toggle label="Transparent Background" checked={options.transparent} onChange={(v) => setOptions((o) => ({ ...o, transparent: v }))} />
        </div>

        {/* Sidebar Ad */}
        <div className="px-5 pb-5 mt-auto">
          <AdBanner variant="sidebar" adSlot="sidebar-bottom" />
        </div>
      </aside>
    </>
  );
}

export function SidebarToggle({ onClick }) {
  return (
    <button
      onClick={onClick}
      className="lg:hidden fixed top-5 left-4 z-50 p-2 rounded-lg bg-dark-800 border border-slate-700/50 text-slate-400 hover:text-slate-200 transition-colors"
    >
      <Menu size={20} />
    </button>
  );
}
