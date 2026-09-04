// Public "All Tools" marketing page — shows the full creator-tool catalog.
// Visible only to logged-OUT visitors (route is wrapped in <PublicOnly>);
// members get their dashboard instead. Reads the same per-tool gating the
// admin edits (ordering, highlight, cost, login requirement) so the page
// always mirrors the live configuration.

import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Sparkles, ArrowRight, Lock, Coins, Star, ShieldCheck, Zap, Wrench, ImageMinus, ZoomIn, FileSymlink, LayoutGrid, Palette, Hash, Scissors, SquareStack, Wand2, BadgeCheck, Grid3x3, Dices, ExternalLink, Crown, ChevronDown, X,
} from 'lucide-react';
import Topbar from '../components/Topbar';
import Footer from '../components/Footer';
import SiteMeta from '../components/SiteMeta';
import AuthModal from '../components/AuthModal';
import { useSiteSettings } from '../contexts/SettingsContext';
import { DEFAULT_TOOLS, TOOL_META, sortedToolKeys, getUpscalerLink } from '../services/userService';

const ICONS = {
  generator: Sparkles,
  bgRemover: ImageMinus,
  converter: FileSymlink,
  bento: LayoutGrid,
  palette: Palette,
  ascii: Hash,
  vectorizer: Scissors,
  stockBuilder: SquareStack,
  promptGenerator: Wand2,
  aiLabelRemover: BadgeCheck,
  ditherStudio: Grid3x3,
  halftoneStudio: Dices,
  flowAiPro: Crown,
};

export default function Tools() {
  const { settings } = useSiteSettings();
  const [showAuth, setShowAuth] = useState(false);
  const [authMode, setAuthMode] = useState('signup');
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [allToolsOpen, setAllToolsOpen] = useState(false);
  const [filter, setFilter] = useState('all');

  const tools = { ...DEFAULT_TOOLS, ...(settings?.tools || {}) };
  const keys = sortedToolKeys(settings);
  const upscaler = getUpscalerLink(settings);
  const filteredKeys = filter === 'all' ? keys : keys.filter((k) => {
    const cfg = tools[k] || {};
    if (filter === 'free') return cfg.accessLevel !== 'premium' && cfg.accessLevel !== 'disabled' && cfg.enabled !== false;
    if (filter === 'premium') return cfg.accessLevel === 'premium';
    if (filter === 'featured') return !!cfg.featured;
    return true;
  });

  function openAuth(mode) {
    setAuthMode(mode || 'signup');
    setShowAuth(true);
  }

  return (
    <div className="min-h-screen flex flex-col bg-gray-50 dark:bg-[#0a1a0f] text-gray-900 dark:text-gray-100 transition-colors">
      <SiteMeta
        title="All Tools — Creator toolkit for microstock contributors | CSV Tree"
        description="Every CSV Tree tool in one place — metadata generator, image upscaler, background remover, bento builder, stock builder, AI prompt generator and more."
      />
      <Topbar sidebarCollapsed onToggleSidebar={() => setSidebarOpen((v) => !v)} hideSidebarToggle={false} />

      {/* Full-screen left sidebar */}
      <aside className={`fixed top-0 left-0 h-screen w-[320px] bg-white dark:bg-gray-900 border-r border-gray-200 dark:border-gray-800 z-40 flex flex-col transition-transform duration-300 ${sidebarOpen ? 'translate-x-0' : '-translate-x-full'} lg:translate-x-0`}>
        <div className="h-[56px] flex items-center justify-between px-4 border-b border-gray-100 dark:border-gray-800 shrink-0">
          <span className="text-sm font-extrabold">Tools</span>
          <button onClick={() => setSidebarOpen(false)} className="lg:hidden p-1.5 rounded-lg hover:bg-gray-100 dark:hover:bg-gray-800"><X size={16} /></button>
        </div>

        <div className="p-3 border-b border-gray-100 dark:border-gray-800">
          <div className="relative">
            <button onClick={() => setAllToolsOpen((v) => !v)} className="w-full flex items-center justify-between px-3 py-2.5 bg-gray-50 dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-xl text-sm font-bold hover:border-green-500 transition-colors">
              <span className="flex items-center gap-2"><Wrench size={14} className="text-green-500" /> All Tools</span>
              <ChevronDown size={14} className={`transition-transform ${allToolsOpen ? 'rotate-180' : ''}`} />
            </button>
            {allToolsOpen && (
              <div className="absolute top-full left-0 right-0 mt-2 bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-xl shadow-xl z-10 max-h-[60vh] overflow-y-auto">
                <div className="p-2 flex gap-1 flex-wrap">
                  {['all', 'free', 'premium', 'featured'].map((f) => (
                    <button key={f} onClick={() => setFilter(f)} className={`px-2.5 py-1 rounded-full text-[10px] font-bold uppercase tracking-wider ${filter === f ? 'bg-green-500 text-white' : 'bg-gray-100 dark:bg-gray-700 text-gray-600 dark:text-gray-300 hover:bg-gray-200'}`}>{f}</button>
                  ))}
                </div>
                <div className="p-2 space-y-1">
                  {filteredKeys.map((key) => {
                    const meta = TOOL_META[key] || { label: key };
                    const Icon = ICONS[key] || Wrench;
                    const cfg = tools[key] || {};
                    if (cfg.enabled === false) return null;
                    return (
                      <Link key={key} to={meta.route} onClick={() => setSidebarOpen(false)} className="flex items-center gap-2.5 px-3 py-2 rounded-lg hover:bg-gray-50 dark:hover:bg-gray-700/50 text-sm">
                        <span className="w-7 h-7 rounded-lg bg-gray-100 dark:bg-gray-700 flex items-center justify-center shrink-0"><Icon size={12} className="text-gray-600 dark:text-gray-300" /></span>
                        <span className="truncate font-medium">{meta.label}</span>
                        {cfg.featured && <Star size={10} className="text-amber-500 fill-current ml-auto" />}
                      </Link>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-3 space-y-1">
          {filteredKeys.map((key) => {
            const meta = TOOL_META[key] || { label: key, route: '/', tagline: '' };
            const Icon = ICONS[key] || Wrench;
            const cfg = tools[key] || {};
            if (cfg.enabled === false) return null;
            const premium = cfg.accessLevel === 'premium';
            return (
              <Link key={key} to={meta.route} onClick={() => setSidebarOpen(false)} className="flex items-center gap-2.5 px-3 py-2.5 rounded-xl hover:bg-gray-50 dark:hover:bg-gray-800 border border-transparent hover:border-gray-200 dark:hover:border-gray-700 transition-colors group">
                <span className="w-8 h-8 rounded-lg bg-gradient-to-br from-green-400 to-emerald-600 text-white flex items-center justify-center shadow-sm group-hover:shadow-md transition-shadow shrink-0">
                  <Icon size={13} />
                </span>
                <div className="flex-1 min-w-0">
                  <p className="text-xs font-bold truncate">{meta.label}</p>
                  <p className="text-[10px] text-gray-500 dark:text-gray-400 truncate">{meta.tagline?.slice(0, 40)}</p>
                </div>
                {premium && <Crown size={10} className="text-amber-500 shrink-0" />}
              </Link>
            );
          })}
          {upscaler.active && (
            <a href={upscaler.url} target="_blank" rel="noopener noreferrer" className="flex items-center gap-2.5 px-3 py-2.5 rounded-xl hover:bg-blue-50 dark:hover:bg-blue-900/20 border border-transparent hover:border-blue-200 dark:hover:border-blue-800 transition-colors">
              <span className="w-8 h-8 rounded-lg bg-gradient-to-br from-blue-400 to-cyan-600 text-white flex items-center justify-center shrink-0"><ZoomIn size={13} /></span>
              <div className="flex-1 min-w-0">
                <p className="text-xs font-bold">{upscaler.label}</p>
                <p className="text-[10px] text-gray-500">External</p>
              </div>
              <ExternalLink size={10} className="text-blue-500" />
            </a>
          )}
        </div>
      </aside>

      {sidebarOpen && <div className="lg:hidden fixed inset-0 bg-black/40 z-30" onClick={() => setSidebarOpen(false)} />}

      <main className="flex-1 pt-[56px] lg:pl-[320px]">
        <div className="max-w-6xl mx-auto px-4 pt-10 pb-16 w-full">
          {/* Hero */}
          <div className="text-center max-w-2xl mx-auto mb-10">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-green-100 dark:bg-green-900/30 text-green-700 dark:text-green-400 text-[10px] font-bold uppercase tracking-[0.3em] mb-4">
              <Zap size={10} /> Creator Toolkit
            </div>
            <h1 className="text-3xl md:text-4xl font-extrabold tracking-tight mb-3">
              Everything a microstock contributor needs
            </h1>
            <p className="text-sm md:text-base text-gray-500 dark:text-gray-400 leading-relaxed">
              Prepare, polish and publish faster — metadata, upscaling, background removal, stock
              composition and AI prompt generation, all in one workspace.
            </p>
            <div className="flex flex-wrap items-center justify-center gap-3 mt-6">
              <button
                onClick={() => openAuth('signup')}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-green-500 hover:bg-green-600 text-white text-xs font-bold uppercase tracking-wider transition-all shadow-lg shadow-green-500/20"
              >
                <Sparkles size={12} /> Get started free
              </button>
              <Link
                to="/pricing"
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full border border-gray-300 dark:border-gray-700 text-gray-600 dark:text-gray-300 hover:border-green-400 text-xs font-bold uppercase tracking-wider transition-all"
              >
                See pricing <ArrowRight size={11} />
              </Link>
            </div>
            <p className="inline-flex items-center gap-1 text-[10px] text-gray-400 dark:text-gray-500 mt-4">
              <ShieldCheck size={10} /> Free signup · credits included · no card needed
            </p>
          </div>

          {/* Tool grid */}
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {keys.map((key) => {
              const cfg = tools[key] || {};
              if (cfg.enabled === false) return null;
              const meta = TOOL_META[key] || { label: key, route: '/', tagline: '' };
              const Icon = ICONS[key] || Wrench;
              const cost = Number(cfg.cost) || 0;
              const featured = !!cfg.featured;
              const premium = cfg.accessLevel === 'premium';
              const requireLogin = cfg.requireLogin !== false;
              return (
                <Link
                  key={key}
                  to={meta.route}
                  className={`group relative rounded-2xl border p-5 bg-white dark:bg-gray-900/50 transition-all hover:-translate-y-0.5 hover:shadow-lg ${
                    featured
                      ? 'border-amber-300 dark:border-amber-700/60'
                      : 'border-gray-200 dark:border-gray-700/60 shadow-sm'
                  }`}
                >
                  <div className="flex items-start justify-between mb-3">
                    <div className={`w-10 h-10 rounded-xl flex items-center justify-center text-white shadow-md ${
                      featured
                        ? 'bg-gradient-to-br from-amber-400 to-orange-500'
                        : 'bg-gradient-to-br from-green-400 to-emerald-600'
                    }`}>
                      <Icon size={16} />
                    </div>
                    <div className="flex items-center gap-1.5">
                      {featured && (
                        <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full bg-amber-100 dark:bg-amber-900/30 text-amber-700 dark:text-amber-400 text-[8px] font-bold uppercase tracking-wider">
                          <Star size={8} className="fill-current" /> Featured
                        </span>
                      )}
                      {premium && (
                        <span className="px-1.5 py-0.5 rounded-full bg-purple-100 dark:bg-purple-900/30 text-purple-700 dark:text-purple-400 text-[8px] font-bold uppercase tracking-wider">
                          Premium
                        </span>
                      )}
                    </div>
                  </div>

                  <h3 className="text-sm font-extrabold tracking-tight mb-1">{meta.label}</h3>
                  <p className="text-[11px] text-gray-500 dark:text-gray-400 leading-relaxed mb-4">
                    {meta.tagline}
                  </p>

                  <div className="flex items-center gap-2">
                    {requireLogin ? (
                      <span className="inline-flex items-center gap-1 text-[10px] font-bold text-gray-400 dark:text-gray-500">
                        <Lock size={9} /> Sign in to run
                      </span>
                    ) : (
                      <span className="text-[10px] font-bold text-green-600 dark:text-green-400">Open tool</span>
                    )}
                    {cost > 0 && (
                      <span className="ml-auto inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-gray-100 dark:bg-gray-800 text-[9px] font-bold text-gray-600 dark:text-gray-300">
                        <Coins size={8} /> {cost}cr
                      </span>
                    )}
                  </div>
                </Link>
              );
            })}
          </div>

          {/* External upscaler link (admin managed) */}
          {upscaler.active && (
            <a
              href={upscaler.url}
              target="_blank"
              rel="noopener noreferrer"
              className="group relative rounded-2xl border border-blue-500/40 bg-white dark:bg-gray-900/50 p-5 mt-4 transition-all hover:-translate-y-0.5 hover:shadow-lg"
            >
              <div className="flex items-start justify-between mb-3">
                <div className="w-10 h-10 rounded-xl flex items-center justify-center text-white shadow-md bg-gradient-to-br from-blue-400 to-cyan-600">
                  <ZoomIn size={16} />
                </div>
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-blue-100 dark:bg-blue-900/30 text-blue-700 dark:text-blue-400 text-[8px] font-bold uppercase tracking-wider">
                  <ExternalLink size={8} /> External
                </span>
              </div>
              <h3 className="text-sm font-extrabold tracking-tight mb-1">{upscaler.label}</h3>
              <p className="text-[11px] text-gray-500 dark:text-gray-400 leading-relaxed mb-4">
                Upscale photos 2×–8× with AI — opens in a new tab.
              </p>
              <span className="text-[10px] font-bold text-blue-600 dark:text-blue-400">Open tool</span>
            </a>
          )}

          {/* CTA strip */}
          <div className="mt-12 rounded-2xl bg-gradient-to-br from-green-500 to-emerald-700 text-white p-8 text-center">
            <h2 className="text-xl font-extrabold tracking-tight mb-2">Ready to work faster?</h2>
            <p className="text-xs text-green-100 max-w-lg mx-auto mb-5">
              Join thousands of contributors using CSV Tree to prepare and publish microstock content.
            </p>
            <button
              onClick={() => openAuth('signup')}
              className="inline-flex items-center gap-2 px-6 py-3 rounded-full bg-white text-green-700 text-xs font-bold uppercase tracking-wider transition-all hover:scale-[1.02] shadow-lg"
            >
              <Sparkles size={12} /> Create free account
            </button>
          </div>
        </div>
        <Footer />
      </main>

      {showAuth && <AuthModal onClose={() => setShowAuth(false)} initialMode={authMode} />}
    </div>
  );
}
