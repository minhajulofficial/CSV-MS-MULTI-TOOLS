import React, { useState } from 'react';
import { ChevronDown, Info, Sparkles, ImageIcon, X, Menu } from 'lucide-react';
import AdSlot from './AdSlot';

function Section({ title, icon, defaultOpen = true, children }) {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <div>
      <button onClick={() => setOpen(!open)}
        className="w-full flex items-center justify-between px-4 py-3 text-[10px] font-bold text-green-500 uppercase tracking-[0.15em] hover:text-green-600 transition-colors">
        <span className="flex items-center gap-1.5">{icon}{title}</span>
        <ChevronDown size={12} className={`transition-transform duration-200 ${open ? '' : '-rotate-90'}`} />
      </button>
      {open && <div className="px-4 pb-3">{children}</div>}
    </div>
  );
}

function Slider({ label, value, onChange, min, max }) {
  return (
    <div className="mb-3">
      <div className="flex items-center justify-between mb-1">
        <span className="text-[10px] font-bold text-gray-500 dark:text-gray-400 uppercase tracking-wider flex items-center gap-1">
          {label} <Info size={9} className="text-gray-300 dark:text-gray-600" />
        </span>
        <span className="text-[11px] font-bold text-gray-900 dark:text-white">{value}</span>
      </div>
      <input type="range" min={min} max={max} value={value} onChange={(e) => onChange(Number(e.target.value))} className="w-full" />
    </div>
  );
}

function Toggle({ label, checked, onChange }) {
  return (
    <div className="flex items-center justify-between py-2">
      <span className="text-[10px] font-bold text-gray-600 dark:text-gray-400 uppercase tracking-wider flex items-center gap-1">
        {label} <Info size={9} className="text-gray-300 dark:text-gray-600" />
      </span>
      <button onClick={() => onChange(!checked)} className={`w-9 h-5 rounded-full flex items-center transition-colors ${checked ? 'bg-green-500 justify-end' : 'bg-gray-200 dark:bg-gray-700 justify-start'}`}>
        <div className="w-4 h-4 rounded-full bg-white shadow-sm mx-0.5" />
      </button>
    </div>
  );
}

export default function Sidebar({ mode, setMode, settings, updateSetting, collapsed, onToggle }) {
  return (
    <>
      {/* Mobile overlay */}
      {!collapsed && (
        <div className="lg:hidden fixed inset-0 bg-black/30 z-40" onClick={onToggle} />
      )}

      {/* Mobile toggle */}
      <button onClick={onToggle}
        className="lg:hidden fixed top-[14px] left-3 z-50 p-1.5 rounded-lg text-gray-500 hover:text-gray-700 dark:text-gray-400 dark:hover:text-gray-200 bg-white dark:bg-gray-900 shadow transition-colors">
        {collapsed ? <Menu size={18} /> : <X size={18} />}
      </button>

      <aside className={`fixed top-[56px] left-0 h-[calc(100vh-56px)] w-[200px] bg-white dark:bg-gray-900 border-r border-gray-100 dark:border-gray-800 z-40 overflow-y-auto transition-transform duration-300 ${collapsed ? '-translate-x-full' : 'translate-x-0'}`}>
        <Section title="AI Workflow" icon={<Sparkles size={11} />}>
          <button onClick={() => setMode('metadata')}
            className={`w-full text-left px-3 py-2.5 rounded-lg mb-1.5 transition-all ${mode === 'metadata' ? 'bg-green-500 text-white' : 'text-gray-600 dark:text-gray-400 hover:bg-gray-50 dark:hover:bg-gray-800'}`}>
            <div className="flex items-center gap-2">
              <Sparkles size={14} />
              <div>
                <p className="text-xs font-bold uppercase tracking-wider">{mode === 'metadata' ? 'Metadata Vision' : 'Metadata Vision'}</p>
                <p className={`text-[9px] ${mode === 'metadata' ? 'text-green-100' : 'text-gray-400 dark:text-gray-500'}`}>Stock SEO Extraction</p>
              </div>
            </div>
          </button>
          <button onClick={() => setMode('img2prompt')}
            className={`w-full text-left px-3 py-2.5 rounded-lg transition-all ${mode === 'img2prompt' ? 'bg-green-500 text-white' : 'text-gray-600 dark:text-gray-400 hover:bg-gray-50 dark:hover:bg-gray-800'}`}>
            <div className="flex items-center gap-2">
              <ImageIcon size={14} />
              <div>
                <p className="text-xs font-bold uppercase tracking-wider">Prompt Reverse</p>
                <p className={`text-[9px] ${mode === 'img2prompt' ? 'text-green-100' : 'text-gray-400 dark:text-gray-500'}`}>Creative Engineering</p>
              </div>
            </div>
          </button>
        </Section>

        {mode === 'metadata' && (
          <Section title="Metadata Customization" icon={null}>
            <Slider label="Min Title Words" value={settings.titleMin} onChange={(v) => updateSetting('titleMin', v)} min={3} max={15} />
            <Slider label="Max Title Words" value={settings.titleMax} onChange={(v) => updateSetting('titleMax', v)} min={10} max={30} />
            <Slider label="Min Keywords" value={settings.kwMin} onChange={(v) => updateSetting('kwMin', v)} min={5} max={49} />
            <Slider label="Max Keywords" value={settings.kwMax} onChange={(v) => updateSetting('kwMax', v)} min={10} max={50} />
            <Slider label="Min Description Words" value={settings.descMin} onChange={(v) => updateSetting('descMin', v)} min={5} max={30} />
            <Slider label="Max Description Words" value={settings.descMax} onChange={(v) => updateSetting('descMax', v)} min={15} max={50} />
          </Section>
        )}

        <Section title="Settings" icon={null}>
          <Toggle label="Single Word Keywords" checked={settings.singleWordKw} onChange={(v) => updateSetting('singleWordKw', v)} />
          <Toggle label="Silhouette" checked={settings.silhouette} onChange={(v) => updateSetting('silhouette', v)} />
          <Toggle label="Custom Prompt" checked={settings.useCustomPrompt} onChange={(v) => updateSetting('useCustomPrompt', v)} />
          <Toggle label="Transparent Background" checked={settings.transparent} onChange={(v) => updateSetting('transparent', v)} />
          <Toggle label="Prohibited Words" checked={settings.prohibitedWords} onChange={(v) => updateSetting('prohibitedWords', v)} />
          {settings.useCustomPrompt && (
            <textarea
              value={settings.customPrompt || ''}
              onChange={(e) => updateSetting('customPrompt', e.target.value)}
              placeholder="Enter custom instructions..."
              className="w-full mt-2 px-3 py-2 bg-gray-50 dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-lg text-xs text-gray-900 dark:text-white placeholder-gray-400 focus:outline-none focus:border-green-500 resize-none h-20 transition-all"
            />
          )}
        </Section>

        <div className="px-4 pb-6">
          <AdSlot slotId="sidebar-bottom" variant="sidebar" />
        </div>
      </aside>
    </>
  );
}
