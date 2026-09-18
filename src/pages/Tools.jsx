// Public "All Tools" marketing page — shows the full creator-tool catalog.
// Visible only to logged-OUT visitors (route is wrapped in <PublicOnly>);
// members get their dashboard instead. Reads the same per-tool gating the
// admin edits (ordering, highlight, cost, login requirement) so the page
// always mirrors the live configuration.

import React from 'react';
import { Link } from 'react-router-dom';
import {
  Sparkles, ArrowRight, Lock, Coins, Star, ShieldCheck, Zap, Wrench, ImageMinus, ZoomIn, FileSymlink, LayoutGrid, Palette, Hash, SquareStack, Wand2, BadgeCheck, Grid3x3, Dices, ExternalLink, Crown, BarChart3,
} from 'lucide-react';
import Topbar from '../components/Topbar';
import AdSlot from '../components/AdSlot';
import Footer from '../components/Footer';
import SiteMeta from '../components/SiteMeta';
import { useSiteSettings } from '../contexts/SettingsContext';
import { DEFAULT_TOOLS, TOOL_META, sortedToolKeys, getUpscalerLink, getStockBuilderLink, getAnalyzerLink } from '../services/userService';

const ICONS = {
  generator: Sparkles,
  bgRemover: ImageMinus,
  converter: FileSymlink,
  bento: LayoutGrid,
  palette: Palette,
  ascii: Hash,
  stockBuilder: SquareStack,
  promptGenerator: Wand2,
  aiLabelRemover: BadgeCheck,
  ditherStudio: Grid3x3,
  halftoneStudio: Dices,
  flowAiPro: Crown,
  microstockAnalyzer: BarChart3,
};

export default function Tools() {
  const { settings } = useSiteSettings();

  const tools = { ...DEFAULT_TOOLS, ...(settings?.tools || {}) };
  const keys = sortedToolKeys(settings);
  const upscaler = getUpscalerLink(settings);
  const stockBuilderLink = getStockBuilderLink(settings);
  const analyzerLink = getAnalyzerLink(settings);

  return (
    <div className="min-h-screen flex flex-col bg-gray-50 dark:bg-[#0a1a0f] text-gray-900 dark:text-gray-100 transition-colors">
      <SiteMeta
        title="All Tools — Creator toolkit for microstock contributors | CSV Tree"
        description="Every CSV Tree tool in one place — AI metadata generator, background remover, file converter, color palette extractor, ASCII art, stock image builder, AI prompt generator, AI label remover, dither studio, halftone studio and more. Free in-browser tools."
        keywords={[
          'free microstock tools',
          'creator toolkit',
          'all ai tools',
          'background remover',
          'file converter',
          'color palette generator',
          'ascii art generator',
          'ai prompt generator',
          'halftone generator',
          'dithering tool',
          'eps to jpg converter',
        ]}
        jsonLd={{
          '@context': 'https://schema.org',
          '@type': 'ItemList',
          name: 'CSV Tree creator tools',
          itemListElement: [
            ['AI Metadata Generator', '/tools/generator'],
            ['Background Remover', '/tools/bg-remover'],
            ['File Converter', '/tools/converter'],
            ['Color Palette Extractor', '/tools/palette'],
            ['ASCII Vision', '/tools/ascii'],
            ['Bento Grid Builder', '/tools/bento'],
            ['Stock Image Builder', '/tools/stock-builder'],
            ['AI Prompt Generator', '/tools/prompt-generator'],
            ['AI Label Remover', '/tools/ai-label-remover'],
            ['Dither Studio', '/tools/dither-studio'],
            ['Halftone Studio', '/tools/halftone-studio'],
            ['AI EPS to JPG Converter', '/tools/eps-to-jpg'],
            ['PhotoRoom AI', '/tools/photoroom-ai'],
            ['Useful Links', '/tools/useful-links'],
          ].map(([name, path], i) => ({
            '@type': 'ListItem',
            position: i + 1,
            name,
            url: `https://csvtree.pro.bd${path}`,
          })),
        }}
      />
      <Topbar sidebarCollapsed onToggleSidebar={() => {}} hideSidebarToggle />

      <main className="flex-1 pt-[56px]">
        <AdSlot slotId="site-top" />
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
              <Link
                to="/signup"
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-green-500 hover:bg-green-600 text-white text-xs font-bold uppercase tracking-wider transition-all shadow-lg shadow-green-500/20"
              >
                <Sparkles size={12} /> Get started free
              </Link>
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
              if (key === 'stockBuilder' && stockBuilderLink.active) {
                return (
                  <a
                    key={key}
                    href={stockBuilderLink.url}
                    target="_blank"
                    rel="noopener noreferrer"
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
                        <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full bg-blue-100 dark:bg-blue-900/30 text-blue-700 dark:text-blue-400 text-[8px] font-bold uppercase tracking-wider">
                          <ExternalLink size={8} /> External
                        </span>
                      </div>
                    </div>
                    <h3 className="text-sm font-extrabold tracking-tight mb-1">{stockBuilderLink.label}</h3>
                    <p className="text-[11px] text-gray-500 dark:text-gray-400 leading-relaxed mb-4">{meta.tagline}</p>
                    <span className="text-[10px] font-bold text-blue-600 dark:text-blue-400">Open tool ↗</span>
                  </a>
                );
              }
              if (key === 'microstockAnalyzer' && analyzerLink.active) {
                return (
                  <a
                    key={key}
                    href={analyzerLink.url}
                    target="_blank"
                    rel="noopener noreferrer"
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
                          : 'bg-gradient-to-br from-blue-500 to-purple-600'
                      }`}>
                        <Icon size={16} />
                      </div>
                      <div className="flex items-center gap-1.5">
                        <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full bg-blue-100 dark:bg-blue-900/30 text-blue-700 dark:text-blue-400 text-[8px] font-bold uppercase tracking-wider">
                          <ExternalLink size={8} /> External
                        </span>
                      </div>
                    </div>
                    <h3 className="text-sm font-extrabold tracking-tight mb-1">{analyzerLink.label}</h3>
                    <p className="text-[11px] text-gray-500 dark:text-gray-400 leading-relaxed mb-4">{meta.tagline}</p>
                    <span className="text-[10px] font-bold text-blue-600 dark:text-blue-400">Open tool ↗</span>
                  </a>
                );
              }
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
            <Link
              to="/signup"
              className="inline-flex items-center gap-2 px-6 py-3 rounded-full bg-white text-green-700 text-xs font-bold uppercase tracking-wider transition-all hover:scale-[1.02] shadow-lg"
            >
              <Sparkles size={12} /> Create free account
            </Link>
          </div>
        </div>
        <AdSlot slotId="site-bottom" />
        <Footer />
      </main>
    </div>
  );
}
