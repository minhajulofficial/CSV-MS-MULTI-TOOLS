import React, { useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import {
  Sparkles, Scissors, ImageMinus, FileSymlink, LayoutGrid,
  Palette, Hash, Wand2, BadgeCheck, Grid3x3, Dices,
  SquareStack, Link2, Puzzle, Crown, BarChart3, Eraser,
  Menu, X, BookOpen, PanelLeftClose, PanelLeftOpen,
} from 'lucide-react';
import { useToolNav } from '../contexts/ToolNavContext';

const MAIN = 'https://csvtree.pro.bd';

const MENU = [
  { key: 'vectorizer', to: '/', label: 'Vectorizer', Icon: Scissors, internal: true },
  { key: 'generator', to: `${MAIN}/tools/generator`, label: 'Generator', Icon: Sparkles },
  { key: 'promptGenerator', to: `${MAIN}/tools/prompt-generator`, label: 'Prompt Generator', Icon: Wand2 },
  { key: 'bgRemover', to: `${MAIN}/tools/bg-remover`, label: 'BG Remover', Icon: ImageMinus },
  { key: 'flowAiPro', to: `${MAIN}/tools/flow-ai-pro`, label: 'Flow AI Pro', Icon: Crown },
  { key: 'photoroomAi', to: `${MAIN}/tools/photoroom-ai`, label: 'PhotoRoom AI', Icon: Eraser },
  { key: 'stockBuilder', to: `${MAIN}/tools/stock-builder`, label: 'Stock Builder', Icon: SquareStack },
];

const OTHERS = [
  { key: 'converter', to: `${MAIN}/tools/converter`, label: 'File Converter', Icon: FileSymlink },
  { key: 'palette', to: `${MAIN}/tools/palette`, label: 'Color Palette', Icon: Palette },
  { key: 'ascii', to: `${MAIN}/tools/ascii`, label: 'ASCII Vision', Icon: Hash },
  { key: 'bento', to: `${MAIN}/tools/bento`, label: 'Bento Builder', Icon: LayoutGrid },
  { key: 'usefulLinks', to: `${MAIN}/tools/useful-links`, label: 'Useful Links', Icon: Link2 },
  { key: 'aiLabelRemover', to: `${MAIN}/tools/ai-label-remover`, label: 'AI Label Remover', Icon: BadgeCheck },
  { key: 'ditherStudio', to: `${MAIN}/tools/dither-studio`, label: 'Dither Studio', Icon: Grid3x3 },
  { key: 'halftoneStudio', to: `${MAIN}/tools/halftone-studio`, label: 'Halftone Studio', Icon: Dices },
  { key: 'analyzer', to: `${MAIN}/tools/analyzer`, label: 'TAS Tracker', Icon: BarChart3 },
];

export default function ToolNav() {
  const [open, setOpen] = useState(false);
  const location = useLocation();
  const { collapsed, toggle: toggleCollapsed } = useToolNav();

  function row(it) {
    const isActive = it.internal && location.pathname === it.to;
    const cls = `group flex items-center gap-2.5 py-2 rounded-lg text-xs font-semibold transition-all duration-200 ${
      collapsed ? 'lg:justify-center lg:px-1.5 px-3' : 'px-3'
    } ${isActive ? 'bg-green-500 text-white shadow-sm' : 'text-gray-600 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-gray-800/70 hover:text-gray-900 dark:hover:text-white'}`;
    const inner = (
      <>
        <span className={`w-7 h-7 rounded-lg flex items-center justify-center shrink-0 ${isActive ? 'bg-white/20 text-white' : 'bg-gray-100 dark:bg-gray-800 text-gray-500 dark:text-gray-400'}`}>
          <it.Icon size={13} />
        </span>
        <span className={`flex-1 truncate ${collapsed ? 'lg:hidden' : ''}`}>{it.label}</span>
      </>
    );
    return it.internal
      ? <Link key={it.key} to={it.to} onClick={() => setOpen(false)} className={cls}>{inner}</Link>
      : <a key={it.key} href={it.to} className={cls}>{inner}</a>;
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

      <aside className={`fixed top-0 left-0 h-screen w-[220px] lg:w-[var(--toolnav-w,220px)] bg-white dark:bg-gray-900 border-r border-gray-100 dark:border-gray-800 z-40 flex flex-col transition-[width,transform] duration-300 ${open ? 'translate-x-0' : '-translate-x-full'} lg:translate-x-0`}>
        <div className={`h-[56px] flex items-center border-b border-gray-100 dark:border-gray-800 shrink-0 ${collapsed ? 'lg:justify-center lg:px-2 justify-between px-4' : 'justify-between px-4'}`}>
          <Link to="/" onClick={() => setOpen(false)} className="flex items-center gap-2">
            <span className="w-8 h-8 rounded-xl bg-gradient-to-br from-green-400 to-emerald-600 text-white flex items-center justify-center shadow-md">
              <Sparkles size={16} />
            </span>
            <span className={`text-sm font-extrabold tracking-tight ${collapsed ? 'lg:hidden' : ''}`}>CSV Tree</span>
          </Link>
          <button type="button" onClick={toggleCollapsed} className="hidden lg:flex p-1.5 rounded-lg text-gray-400 hover:bg-gray-50 dark:hover:bg-gray-800/60 transition-colors" aria-label="Collapse sidebar">
            {collapsed ? <PanelLeftOpen size={14} /> : <PanelLeftClose size={14} />}
          </button>
        </div>

        <nav className="flex-1 overflow-y-auto py-3">
          <p className={`px-4 mb-2 text-[10px] font-bold uppercase tracking-[0.2em] text-gray-400 ${collapsed ? 'lg:hidden' : ''}`}>Menu</p>
          <ul className={`space-y-1 ${collapsed ? 'lg:px-1.5 px-2' : 'px-2'}`}>
            {MENU.map((it) => <li key={it.key}>{row(it)}</li>)}
            <li>
              <Link to="/guide" onClick={() => setOpen(false)} className={`flex items-center gap-2.5 py-2 rounded-lg text-xs font-semibold ${collapsed ? 'lg:justify-center lg:px-1.5 px-3' : 'px-3'} text-gray-600 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-gray-800/70`}>
                <span className="w-7 h-7 rounded-lg flex items-center justify-center shrink-0 bg-gray-100 dark:bg-gray-800 text-gray-500 dark:text-gray-400">
                  <BookOpen size={13} />
                </span>
                <span className={`flex-1 truncate ${collapsed ? 'lg:hidden' : ''}`}>Tools Guide</span>
              </Link>
            </li>
          </ul>
          <p className={`px-4 mt-4 mb-2 text-[10px] font-bold uppercase tracking-[0.2em] text-gray-400 ${collapsed ? 'lg:hidden' : ''}`}>Others Tools</p>
          <ul className={`space-y-1 ${collapsed ? 'lg:px-1.5 px-2' : 'px-2'}`}>
            {OTHERS.map((it) => <li key={it.key}>{row(it)}</li>)}
            <li>
              <a href={`${MAIN}/extensions`} className={`flex items-center gap-2.5 py-2 rounded-lg text-xs font-semibold ${collapsed ? 'lg:justify-center lg:px-1.5 px-3' : 'px-3'} text-gray-600 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-gray-800/70`}>
                <span className="w-7 h-7 rounded-lg flex items-center justify-center shrink-0 bg-gray-100 dark:bg-gray-800 text-gray-500 dark:text-gray-400">
                  <Puzzle size={13} />
                </span>
                <span className={`flex-1 truncate ${collapsed ? 'lg:hidden' : ''}`}>Extensions</span>
              </a>
            </li>
          </ul>
        </nav>

        <div className={`px-3 py-3 border-t border-gray-100 dark:border-gray-800 text-[10px] text-gray-400 text-center ${collapsed ? 'lg:hidden' : ''}`}>
          csvtree.pro.bd
        </div>
      </aside>
    </>
  );
}
