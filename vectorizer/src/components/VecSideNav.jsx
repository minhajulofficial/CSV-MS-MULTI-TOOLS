import React, { useState } from 'react';
import { Scissors, Layers, BookOpen, Menu, X, Sparkles } from 'lucide-react';

export default function VecSideNav({ mode, setMode, bulkCount, onGuide }) {
  const [open, setOpen] = useState(false);

  const items = [
    { key: 'single', label: 'Single Image', Icon: Scissors },
    { key: 'bulk', label: 'Bulk Queue', Icon: Layers, badge: bulkCount > 0 ? bulkCount : null },
  ];

  function pick(key) {
    setMode(key);
    setOpen(false);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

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
            {items.map((it) => (
              <li key={it.key}>
                <button
                  type="button"
                  onClick={() => pick(it.key)}
                  className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-xs font-semibold transition-colors ${
                    mode === it.key
                      ? 'bg-green-500 text-white shadow-sm'
                      : 'text-gray-600 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-gray-800/70'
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
          <p className="px-4 mt-4 mb-2 text-[10px] font-bold uppercase tracking-[0.2em] text-gray-400">Help</p>
          <ul className="space-y-1 px-2">
            <li>
              <button
                type="button"
                onClick={() => { setOpen(false); onGuide && onGuide(); }}
                className="w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-xs font-semibold text-gray-600 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-gray-800/70 transition-colors"
              >
                <span className="w-7 h-7 rounded-lg flex items-center justify-center shrink-0 bg-gray-100 dark:bg-gray-800 text-gray-500 dark:text-gray-400">
                  <BookOpen size={13} />
                </span>
                <span className="flex-1 truncate text-left">How it works</span>
              </button>
            </li>
          </ul>
        </nav>

        <div className="px-3 py-3 border-t border-gray-100 dark:border-gray-800 text-[10px] text-gray-400 text-center">
          1 credit per image
        </div>
      </aside>
    </>
  );
}
