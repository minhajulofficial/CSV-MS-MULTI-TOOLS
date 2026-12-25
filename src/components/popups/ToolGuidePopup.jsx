// Tools Guide popup — a searchable, filterable reference to every tool on
// the site. Styled like a "What's New" changelog but listing live tools
// with descriptions, workflows and per-option explanations.

import React, { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  X, Search, ArrowRight, BookOpen,
  Sparkles, ImageMinus, FileSymlink, LayoutGrid,
  Palette, Hash, Wand2, BadgeCheck, Grid3x3, Dices,
  SquareStack, Link2,
  Aperture, Box, Clapperboard, FileStack, FileText, Film, Grid2x2, Layers, Map as MapIcon, Tags, Video as VideoIcon, Drama,
} from 'lucide-react';
import TOOL_GUIDE from '../../data/toolGuide';

const ICONS = {
  generator: Sparkles,
  bgRemover: ImageMinus,
  converter: FileSymlink,
  aiLabelRemover: BadgeCheck,
  stockBuilder: SquareStack,
  palette: Palette,
  ascii: Hash,
  bento: LayoutGrid,
  promptGenerator: Wand2,
  ditherStudio: Grid3x3,
  halftoneStudio: Dices,
  usefulLinks: Link2,
  keywordTool: Tags,
  backgroundMaker: Layers,
  knitStudio: Grid2x2,
  creativeStudio: Aperture,
  studio3d: Box,
  animationStudio: Clapperboard,
  mapCreator: MapIcon,
  videoUpscaler: Film,
  imageToPsd: FileStack,
  pdfTools: FileText,
  videoMaker: VideoIcon,
  cartoonStory: Drama,
};

const CATEGORY_COLORS = {
  'Metadata & AI': 'from-emerald-500 to-teal-500',
  'Image Editing': 'from-sky-500 to-blue-500',
  'Vector & Art': 'from-violet-500 to-purple-500',
  'Design': 'from-rose-500 to-pink-500',
  'Research & Links': 'from-amber-500 to-orange-500',
};

export default function ToolGuidePopup({ onClose }) {
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState('All');
  const [expanded, setExpanded] = useState({});

  const categories = useMemo(
    () => ['All', ...Array.from(new Set(TOOL_GUIDE.map((t) => t.category)))],
    [],
  );

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return TOOL_GUIDE.filter((t) => {
      if (category !== 'All' && t.category !== category) return false;
      if (!q) return true;
      return t.name.toLowerCase().includes(q)
        || t.tagline.toLowerCase().includes(q)
        || t.what.toLowerCase().includes(q)
        || t.options.some((o) => o.label.toLowerCase().includes(q) || o.desc.toLowerCase().includes(q));
    });
  }, [query, category]);

  function toggle(key) {
    setExpanded((prev) => ({ ...prev, [key]: !prev[key] }));
  }

  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center p-3 sm:p-6">
      <div className="absolute inset-0 bg-black/50 backdrop-blur-sm" onClick={onClose} />
      <div className="relative w-full max-w-3xl max-h-[calc(100vh-2rem)] rounded-2xl bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-700 shadow-2xl flex flex-col overflow-hidden">
        {/* Header */}
        <div className="px-5 py-4 border-b border-gray-100 dark:border-gray-800 flex items-center gap-3 shrink-0 bg-gradient-to-r from-emerald-50 via-transparent to-transparent dark:from-emerald-900/10">
          <span className="w-10 h-10 rounded-xl bg-green-500 text-white flex items-center justify-center shadow-md shrink-0">
            <BookOpen size={18} />
          </span>
          <div className="flex-1 min-w-0">
            <h2 className="text-base font-bold text-gray-900 dark:text-white">Tools Guide</h2>
            <p className="text-[11px] text-gray-500 dark:text-gray-400">Every tool — what it does, how to use it, and what each option means.</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-gray-400 hover:text-gray-700 dark:hover:text-gray-200 hover:bg-gray-100 dark:hover:bg-gray-800 transition-colors shrink-0"
            aria-label="Close"
          >
            <X size={16} />
          </button>
        </div>

        {/* Search + filters */}
        <div className="px-5 pt-4 pb-2 shrink-0 space-y-2.5">
          <div className="relative">
            <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search tools, options, keywords…"
              className="w-full pl-9 pr-3 py-2 rounded-xl border border-gray-200 dark:border-gray-700 bg-gray-50 dark:bg-gray-800 text-xs font-semibold text-gray-800 dark:text-gray-100 placeholder:text-gray-400 outline-none focus:border-green-500 focus:ring-2 focus:ring-green-500/20 transition-all"
            />
          </div>
          <div className="flex flex-wrap gap-1.5">
            {categories.map((c) => (
              <button
                key={c}
                type="button"
                onClick={() => setCategory(c)}
                className={`px-2.5 py-1 rounded-full text-[10px] font-bold transition-colors ${
                  category === c
                    ? 'bg-green-500 text-white shadow-sm'
                    : 'bg-gray-100 dark:bg-gray-800 text-gray-600 dark:text-gray-300 hover:bg-gray-200 dark:hover:bg-gray-700'
                }`}
              >
                {c}
              </button>
            ))}
          </div>
        </div>

        {/* Results */}
        <div className="flex-1 overflow-y-auto px-5 py-4 space-y-3">
          {filtered.length === 0 && (
            <div className="py-10 text-center">
              <p className="text-sm font-bold text-gray-700 dark:text-gray-200">No tools found</p>
              <p className="text-xs text-gray-500 dark:text-gray-400 mt-1">Try a different search or category.</p>
            </div>
          )}
          {filtered.map((t) => {
            const Icon = ICONS[t.key] || Sparkles;
            const color = CATEGORY_COLORS[t.category] || 'from-gray-500 to-gray-600';
            const isOpen = !!expanded[t.key];
            return (
              <div
                key={t.key}
                className="rounded-xl border border-gray-200 dark:border-gray-700 overflow-hidden bg-white dark:bg-gray-900 shadow-sm transition-shadow hover:shadow-md"
              >
                <button
                  type="button"
                  onClick={() => toggle(t.key)}
                  className="w-full flex items-center gap-3 px-4 py-3 text-left hover:bg-gray-50 dark:hover:bg-gray-800/60 transition-colors"
                >
                  <span className={`w-9 h-9 rounded-xl bg-gradient-to-br ${color} text-white flex items-center justify-center shrink-0 shadow-sm`}>
                    <Icon size={16} />
                  </span>
                  <span className="flex-1 min-w-0">
                    <span className="block text-[13px] font-bold text-gray-900 dark:text-white truncate">{t.name}</span>
                    <span className="block text-[10px] text-gray-500 dark:text-gray-400 truncate">{t.tagline}</span>
                  </span>
                  <span className={`shrink-0 px-2 py-0.5 rounded-full text-[9px] font-bold text-gray-500 dark:text-gray-400 bg-gray-100 dark:bg-gray-800`}>
                    {t.category}
                  </span>
                  <ArrowRight size={14} className={`shrink-0 text-gray-400 transition-transform duration-200 ${isOpen ? 'rotate-90' : ''}`} />
                </button>

                {isOpen && (
                  <div className="px-4 pb-4 border-t border-gray-100 dark:border-gray-800 pt-3 space-y-4">
                    {/* What it does */}
                    <section>
                      <h4 className="text-[9px] font-bold uppercase tracking-[0.18em] text-green-600 dark:text-green-400 mb-1.5">What it does</h4>
                      <p className="text-xs text-gray-600 dark:text-gray-300 leading-relaxed">{t.what}</p>
                    </section>

                    {/* How to use */}
                    <section>
                      <h4 className="text-[9px] font-bold uppercase tracking-[0.18em] text-green-600 dark:text-green-400 mb-1.5">How to use it</h4>
                      <ol className="space-y-1.5">
                        {t.how.map((step, i) => (
                          <li key={i} className="flex items-start gap-2 text-xs text-gray-600 dark:text-gray-300">
                            <span className="mt-0.5 w-4 h-4 rounded-full bg-green-100 dark:bg-green-900/30 text-green-700 dark:text-green-400 text-[9px] font-bold flex items-center justify-center shrink-0">
                              {i + 1}
                            </span>
                            <span className="leading-relaxed">{step}</span>
                          </li>
                        ))}
                      </ol>
                    </section>

                    {/* Options */}
                    <section>
                      <h4 className="text-[9px] font-bold uppercase tracking-[0.18em] text-green-600 dark:text-green-400 mb-1.5">
                        Options explained
                      </h4>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                        {t.options.map((o) => (
                          <div
                            key={o.label}
                            className="rounded-lg bg-gray-50 dark:bg-gray-800/60 px-2.5 py-2 border border-gray-100 dark:border-gray-800"
                          >
                            <p className="text-[11px] font-bold text-gray-900 dark:text-white">{o.label}</p>
                            <p className="text-[10px] text-gray-500 dark:text-gray-400 leading-relaxed mt-0.5">{o.desc}</p>
                          </div>
                        ))}
                      </div>
                    </section>

                    <div>
                      <Link
                        to={t.route}
                        onClick={onClose}
                        className="inline-flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-green-600 dark:text-green-400 hover:underline"
                      >
                        Open {t.name} <ArrowRight size={11} />
                      </Link>
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>

        {/* Footer */}
        <div className="px-5 py-2.5 border-t border-gray-100 dark:border-gray-800 bg-gray-50 dark:bg-gray-950/50 shrink-0 flex items-center justify-between">
          <p className="text-[10px] text-gray-500 dark:text-gray-400">
            {filtered.length} of {TOOL_GUIDE.length} tools
          </p>
          <p className="text-[10px] text-gray-500 dark:text-gray-400">
            Tip: click a tool to expand its guide
          </p>
        </div>
      </div>
    </div>
  );
}