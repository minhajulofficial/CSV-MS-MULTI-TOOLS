import React, { useState } from 'react';
import {
  Scissors, Layers, BookOpen, Menu, X, Sparkles, ImageMinus, ZoomIn,
  Wand2, Crown, Eraser, SquareStack, Puzzle,
} from 'lucide-react';

const MAIN = 'https://csvtree.pro.bd';

const RELATED = [
  { key: 'upscaler', label: 'Image Upscaler', Icon: ZoomIn, href: `${MAIN}/tools/upscaler` },
  { key: 'bgRemover', label: 'BG Remover', Icon: ImageMinus, href: `${MAIN}/tools/bg-remover` },
  { key: 'promptGenerator', label: 'Prompt Generator', Icon: Wand2, href: `${MAIN}/tools/prompt-generator` },
  { key: 'generator', label: 'Generator', Icon: Sparkles, href: `${MAIN}/tools/generator` },
  { key: 'flowAiPro', label: 'Flow AI Pro', Icon: Crown, href: `${MAIN}/tools/flow-ai-pro` },
  { key: 'photoroomAi', label: 'PhotoRoom AI', Icon: Eraser, href: `${MAIN}/tools/photoroom-ai` },
  { key: 'stockBuilder', label: 'Stock Builder', Icon: SquareStack, href: `${MAIN}/tools/stock-builder` },
  { key: 'guide', label: 'Tools Guide', Icon: BookOpen, href: `${MAIN}/guide` },
  { key: 'extensions', label: 'Extensions', Icon: Puzzle, href: `${MAIN}/extensions` },
];

function segBtn(label, active, onClick, small) {
  return (
    <button
      key={label}
      type="button"
      onClick={onClick}
      className={`${small ? 'px-2 py-1.5 text-[10px]' : 'px-2 py-2 text-[11px]'} rounded-lg font-bold transition-colors ${
        active ? 'bg-green-600 text-white' : 'bg-gray-100 dark:bg-gray-800 text-gray-500 dark:text-gray-400'
      }`}
    >
      {label}
    </button>
  );
}

export default function VecSideNav({
  mode, setMode, bulkCount, onGuide,
  opts, onOpts, customColors, setCustomColors,
}) {
  const [open, setOpen] = useState(false);

  function pick(key) {
    setMode(key);
    setOpen(false);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  const o = opts || {};
  const patch = (p) => onOpts && onOpts({ ...o, ...p });

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="lg:hidden fixed top-[14px] left-3 z-50 p-1.5 rounded-lg text-gray-500 bg-white dark:bg-gray-900 shadow-sm border border-gray-100 dark:border-gray-800"
        aria-label="Toggle navigation"
      >
        {open ? <X size={18} /> : <Menu size={18} />}
      </button>
      {open && <div className="lg:hidden fixed inset-0 bg-black/40 z-40" onClick={() => setOpen(false)} />}

      <aside className={`fixed top-0 left-0 h-screen w-[220px] bg-white dark:bg-gray-900 border-r border-gray-100 dark:border-gray-800 z-40 flex flex-col transition-transform duration-300 ${open ? 'translate-x-0' : '-translate-x-full'} lg:translate-x-0`}>
        <div className="h-[56px] flex items-center gap-2 px-4 border-b border-gray-100 dark:border-gray-800 shrink-0">
          <span className="w-8 h-8 rounded-xl bg-gradient-to-br from-green-400 to-emerald-600 text-white flex items-center justify-center shadow">
            <Sparkles size={16} />
          </span>
          <span className="text-sm font-extrabold tracking-tight">Vectorizer</span>
        </div>

        <nav className="flex-1 overflow-y-auto py-3">
          <p className="px-4 mb-2 text-[10px] font-bold uppercase tracking-[0.2em] text-gray-400">Tools</p>
          <ul className="space-y-1 px-2">
            {[
              { key: 'single', label: 'Single Image', Icon: Scissors },
              { key: 'bulk', label: 'Bulk Queue', Icon: Layers, badge: bulkCount > 0 ? bulkCount : null },
            ].map((it) => (
              <li key={it.key}>
                <button
                  type="button"
                  onClick={() => pick(it.key)}
                  className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-xs font-semibold transition-colors ${
                    mode === it.key ? 'bg-green-500 text-white shadow-sm' : 'text-gray-600 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-gray-800/70'
                  }`}
                >
                  <span className={`w-7 h-7 rounded-lg flex items-center justify-center shrink-0 ${mode === it.key ? 'bg-white/20 text-white' : 'bg-gray-100 dark:bg-gray-800 text-gray-500 dark:text-gray-400'}`}>
                    <it.Icon size={13} />
                  </span>
                  <span className="flex-1 truncate text-left">{it.label}</span>
                  {it.badge && (
                    <span className={`text-[10px] font-bold px-1.5 py-0.5 rounded-full ${mode === it.key ? 'bg-white/20 text-white' : 'bg-green-100 dark:bg-green-900/30 text-green-700 dark:text-green-300'}`}>
                      {it.badge}
                    </span>
                  )}
                </button>
              </li>
            ))}
          </ul>

          {/* Optimize */}
          <p className="px-4 mt-4 mb-2 text-[10px] font-bold uppercase tracking-[0.2em] text-gray-400">Optimize</p>
          <div className="px-3 space-y-3">
            <div>
              <p className="text-[10px] font-bold text-gray-500 dark:text-gray-400 mb-1.5">Trace mode</p>
              <div className="flex gap-1">
                {segBtn('Full Color', o.mode !== 'bw', () => patch({ mode: 'color' }))}
                {segBtn('B&W', o.mode === 'bw', () => patch({ mode: 'bw' }))}
              </div>
            </div>
            <div>
              <p className="text-[10px] font-bold text-gray-500 dark:text-gray-400 mb-1.5">Image type</p>
              <div className="grid grid-cols-4 gap-1">
                {[['auto', 'Auto'], ['photo', 'Photo'], ['artwork', 'Art'], ['sharp', 'Sharp']].map(([v, l]) => segBtn(l, (o.imageType || 'auto') === v, () => patch({ imageType: v }), true))}
              </div>
            </div>
            <div>
              <p className="text-[10px] font-bold text-gray-500 dark:text-gray-400 mb-1.5">Detail level</p>
              <div className="flex gap-1">
                {[['low', 'Low'], ['medium', 'Med'], ['high', 'High']].map(([v, l]) => segBtn(l, (o.detail || 'medium') === v, () => patch({ detail: v })))}
              </div>
            </div>
            <div>
              <p className="text-[10px] font-bold text-gray-500 dark:text-gray-400 mb-1.5">Palette · {o.paletteMode === 'custom' ? 'Custom' : `${o.mode === 'bw' ? 2 : o.colors || 16} auto`}</p>
              <div className="flex gap-1 mb-1.5">
                {segBtn('Auto', o.paletteMode !== 'custom', () => patch({ paletteMode: 'auto' }), true)}
                {segBtn('Custom', o.paletteMode === 'custom', () => patch({ paletteMode: 'custom' }), true)}
              </div>
              {o.paletteMode === 'custom' && o.mode !== 'bw' && (
                <input type="range" min={2} max={32} value={o.colors || 16} onChange={(e) => patch({ colors: Number(e.target.value) })} />
              )}
              {o.paletteMode === 'custom' && customColors && (
                <div className="flex flex-wrap gap-1 mt-1.5">
                  {customColors.map((hex, i) => (
                    <label key={i} className="relative w-7 h-7 rounded-md overflow-hidden border border-gray-300 dark:border-gray-600 cursor-pointer" style={{ background: hex }} title={hex}>
                      <input type="color" value={hex} onChange={(e) => setCustomColors((prev) => prev.map((c, j) => (j === i ? e.target.value : c)))} className="absolute inset-0 opacity-0 cursor-pointer" />
                    </label>
                  ))}
                </div>
              )}
            </div>
            <div>
              <p className="text-[10px] font-bold text-gray-500 dark:text-gray-400 mb-1.5">Denoise · {['Off', 'Soft', 'Strong'][o.denoise || 0]}</p>
              <div className="flex gap-1">
                {[0, 1, 2].map((v) => segBtn(['Off', 'Soft', 'Strong'][v], (o.denoise || 0) === v, () => patch({ denoise: v }), true))}
              </div>
            </div>
            <div className="flex gap-1">
              <button type="button" onClick={() => patch({ removeBg: !o.removeBg })} className={`flex-1 px-2 py-1.5 rounded-lg text-[10px] font-bold transition-colors ${o.removeBg ? 'bg-green-600 text-white' : 'bg-gray-100 dark:bg-gray-800 text-gray-500 dark:text-gray-400'}`}>
                BG Remove {o.removeBg ? 'ON' : 'OFF'}
              </button>
              <button type="button" onClick={() => patch({ showSeg: !o.showSeg })} className={`flex-1 px-2 py-1.5 rounded-lg text-[10px] font-bold transition-colors ${o.showSeg ? 'bg-green-600 text-white' : 'bg-gray-100 dark:bg-gray-800 text-gray-500 dark:text-gray-400'}`}>
                Segments {o.showSeg ? 'ON' : 'OFF'}
              </button>
            </div>
          </div>

          {/* Related */}
          <p className="px-4 mt-4 mb-2 text-[10px] font-bold uppercase tracking-[0.2em] text-gray-400">Related Tools</p>
          <ul className="space-y-0.5 px-2">
            {RELATED.map((it) => (
              <li key={it.key}>
                <a
                  href={it.href}
                  className="w-full flex items-center gap-2.5 px-3 py-1.5 rounded-lg text-xs font-semibold text-gray-600 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-gray-800/70 transition-colors"
                >
                  <span className="w-6 h-6 rounded-lg flex items-center justify-center shrink-0 bg-gray-100 dark:bg-gray-800 text-gray-500 dark:text-gray-400">
                    <it.Icon size={12} />
                  </span>
                  <span className="flex-1 truncate text-left">{it.label}</span>
                </a>
              </li>
            ))}
          </ul>

          <div className="px-2 mt-3">
            <button
              type="button"
              onClick={() => { setOpen(false); onGuide && onGuide(); }}
              className="w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-xs font-semibold text-gray-600 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-gray-800/70 transition-colors"
            >
              <span className="w-6 h-6 rounded-lg flex items-center justify-center shrink-0 bg-gray-100 dark:bg-gray-800 text-gray-500 dark:text-gray-400">
                <BookOpen size={12} />
              </span>
              <span className="flex-1 truncate text-left">How it works</span>
            </button>
          </div>
        </nav>

        <div className="px-3 py-3 border-t border-gray-100 dark:border-gray-800 text-[10px] text-gray-400 text-center">
          1 credit per image
        </div>
      </aside>
    </>
  );
}
