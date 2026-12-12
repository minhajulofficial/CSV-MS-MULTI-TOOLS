// Stock Image Builder — an in-browser hub that bundles the procedural image
// generators previously shipped as separate Chrome extensions. Everything
// runs locally on a <canvas>; no upload, no signup, no API keys.
//
// INTERNAL since 2026-11-24 (all-in-one round): the page used to bounce
// non-admin users to a separate external site; that redirect is gone —
// everyone sees this internal page now. The external subdomain stays live
// as a fallback and is NOT retired by this change.
//
// ADMIN-CONTROLLED SUB-TOOLS (2026-11-27): which sub-tools show, in what
// order, and under what name is admin-controlled from Admin → Tools →
// Stock Builder sub-tools (`settings.tools.stockBuilder.subTools`).
// Non-admins see only enabled sub-tools; the admin still sees disabled
// ones muted with an "Off" badge. A settings doc without subTools behaves
// exactly like the hardcoded defaults, and a settings-load failure can
// never blank the hub — the resolvers in userService fall back to
// defaults. Sub-tool ids, component files and routes are never renamed.

import React, { useState, useMemo, useEffect, useRef } from 'react';
import {
  Layers, Flame, Heart, Zap, Newspaper,
  Image as ImageIcon, Tags, Scissors, Grid3x3, Tv,
  Badge, Star, Wand2, Sparkles, Pencil, Palette, Brush, Lightbulb, SquareStack, Sun, Blend, Waves, LayoutGrid,
  Search, X, ShieldCheck, FileType2, Cpu,
} from 'lucide-react';
import Topbar from '../components/Topbar';
import AdSlot from '../components/AdSlot';
import ToolNav from '../components/ToolNav';
import Footer from '../components/Footer';
import SiteMeta from '../components/SiteMeta';
import { getToolSeo } from '../data/toolSeo';
import { useSiteSettings } from '../contexts/SettingsContext';
import { useAuth } from '../contexts/AuthContext';
import {
  isAdmin,
  getVisibleStockBuilderSubTools,
  resolveStockBuilderActive,
  STOCK_BUILDER_GROUPS,
} from '../services/userService';

import NeonBackground from '../tools/stock/NeonBackground';
import NeonClassic from '../tools/stock/NeonClassic';
import OrbitPoster from '../tools/stock/OrbitPoster';
import LightFlareClassic from '../tools/stock/LightFlareClassic';
import HeartPattern from '../tools/stock/HeartPattern';
import StarPattern from '../tools/stock/StarPattern';
import StickyNote from '../tools/stock/StickyNote';
import AbstractPoster from '../tools/stock/AbstractPoster';
import DarkArt from '../tools/stock/DarkArt';
import StageFX from '../tools/stock/StageFX';
import AbstractFrameCutout from '../tools/stock/AbstractFrameCutout';
import CutoutLetter from '../tools/stock/CutoutLetter';
import PaperSpeechBubble from '../tools/stock/PaperSpeechBubble';
import SeamlessPattern from '../tools/stock/SeamlessPattern';
import MeshGradient from '../tools/stock/MeshGradient';
import SeasonalPack from '../tools/stock/SeasonalPack';
import LowPoly from '../tools/stock/LowPoly';
import LineArt from '../tools/stock/LineArt';
import PaperCut from '../tools/stock/PaperCut';
import Sunburst from '../tools/stock/Sunburst';
import ShapesSet from '../tools/stock/ShapesSet';
import BrushGrunge from '../tools/stock/BrushGrunge';
import FluidWaves from '../tools/stock/FluidWaves';
import TextBadge from '../tools/stock/TextBadge';
import TornPaperSticker from '../tools/stock/TornPaperSticker';
import Y2KHalftone from '../tools/stock/Y2KHalftone';
import StageSpotlight from '../tools/stock/StageSpotlight';
import LightFlare from '../tools/stock/LightFlare';

// Card glyphs + one-line descriptions, keyed by sub-tool id. Keys must
// match STOCK_BUILDER_SUBTOOLS ids — the resolver in userService owns
// labels and order; this file owns icons and blurbs only.
const SUBTOOL_ICONS = {
  seasonal: Sparkles,
  lowpoly: Grid3x3,
  lineart: Pencil,
  papercut: Layers,
  sunburst: Sun,
  shapes: Palette,
  brush: Brush,
  mesh: Blend,
  waves: Waves,
  pattern: LayoutGrid,
  neon: Zap,
  neonfx: Sparkles,
  poster: Layers,
  orbit: Layers,
  dark: Flame,
  halftone: ImageIcon,
  lightflare: Sun,
  flarefx: Sun,
  stagefx: Tv,
  spotlight: Lightbulb,
  star: Star,
  heart: Heart,
  frame: Grid3x3,
  letter: Tags,
  bubble: Newspaper,
  paper: Scissors,
  sticky: SquareStack,
  badge: Badge,
};

const SUBTOOL_BLURBS = {
  seasonal: 'Holiday frames, banners & patterns',
  lowpoly: 'Triangles, hexagons & isometric cubes',
  lineart: 'Topographic, ridge lines & guilloche',
  papercut: 'Layered paper-cut landscapes',
  sunburst: 'Retro ray & sunburst backgrounds',
  shapes: 'Blob, boho & memphis shape sheets',
  brush: 'Brush strokes, splatter & grunge',
  mesh: 'Grainy mesh, aurora & glow gradients',
  waves: 'Layered waves, line art & ribbons',
  pattern: 'Repeat patterns that tile edge to edge',
  neon: 'Synthwave, neon shapes & frames',
  neonfx: 'Tunnels, laser rain, energy rings',
  poster: 'Retro curves, waves & bauhaus',
  orbit: 'Orbit & planet abstract posters',
  dark: 'Tech circuit board backgrounds',
  halftone: 'Y2K halftone shape sheets',
  lightflare: 'Lens flares, starbursts & flare sets',
  flarefx: 'Bokeh, god rays, comet & eclipse flares',
  stagefx: 'Concert rigs, beam walls & lasers',
  spotlight: 'Spotlight beam cones & beam sets',
  star: 'Seamless star & sparkle patterns',
  heart: 'Seamless heart patterns',
  frame: 'Wavy, memphis & blob frames',
  letter: 'Ransom-note cut-out lettering',
  bubble: 'Crumpled-paper & comic bubble sets',
  paper: 'Ripped edges, torn strips & notes',
  sticky: 'Curled sticky notes, pins & tape',
  badge: 'Sale badges, seals & ribbon sets',
};

const NEW_IDS = new Set(['seasonal', 'lowpoly', 'lineart', 'papercut', 'sunburst', 'shapes', 'brush']);
const LS_KEY = 'csvtree-stock-builder-active';
const FAV_KEY = 'csvtree-stock-builder-favs';

// Stock buyers shop 1–3 months ahead of a holiday, so the hub nudges
// contributors about events coming up in the next ~100 days.
const EVENTS = [
  ['Christmas', '2026-12-25'], ['New Year', '2027-01-01'], ["Valentine's Day", '2027-02-14'],
  ['Eid al-Fitr', '2027-03-10'], ['Easter', '2027-03-28'], ['Eid al-Adha', '2027-05-17'],
  ['Halloween', '2027-10-31'], ['Diwali', '2027-10-29'], ['Christmas', '2027-12-25'], ['New Year', '2028-01-01'],
];
function upcomingEvents(now = new Date()) {
  return EVENTS.map(([name, d]) => ({ name, days: Math.ceil((new Date(`${d}T00:00:00`) - now) / 86400000) }))
    .filter((e) => e.days >= 0 && e.days <= 100)
    .sort((a, b) => a.days - b.days)
    .slice(0, 3);
}

function loadFavs() {
  try { const v = JSON.parse(window.localStorage.getItem(FAV_KEY) || '[]'); return Array.isArray(v) ? v : []; } catch { return []; }
}

function renderTool(id) {
  switch (id) {
    case 'seasonal': return <SeasonalPack />;
    case 'lowpoly': return <LowPoly />;
    case 'lineart': return <LineArt />;
    case 'papercut': return <PaperCut />;
    case 'sunburst': return <Sunburst />;
    case 'shapes': return <ShapesSet />;
    case 'brush': return <BrushGrunge />;
    case 'mesh': return <MeshGradient />;
    case 'waves': return <FluidWaves />;
    case 'pattern': return <SeamlessPattern />;
    case 'neon': return <NeonBackground />;
    case 'neonfx': return <NeonClassic />;
    case 'orbit': return <OrbitPoster />;
    case 'flarefx': return <LightFlareClassic />;
    case 'poster': return <AbstractPoster />;
    case 'dark': return <DarkArt />;
    case 'frame': return <AbstractFrameCutout />;
    case 'letter': return <CutoutLetter />;
    case 'bubble': return <PaperSpeechBubble />;
    case 'paper': return <TornPaperSticker />;
    case 'badge': return <TextBadge />;
    case 'star': return <StarPattern />;
    case 'heart': return <HeartPattern />;
    case 'sticky': return <StickyNote />;
    case 'stagefx': return <StageFX />;
    case 'spotlight': return <StageSpotlight />;
    case 'halftone': return <Y2KHalftone />;
    case 'lightflare': return <LightFlare />;
    default: return <MeshGradient />;
  }
}

function initialActive() {
  try {
    const h = (window.location.hash || '').replace('#', '');
    if (h && SUBTOOL_ICONS[h]) return h;
    const saved = window.localStorage.getItem(LS_KEY);
    if (saved && SUBTOOL_ICONS[saved]) return saved;
  } catch { /* storage blocked */ }
  return 'mesh';
}

export default function ToolStockBuilder() {
  const { settings } = useSiteSettings();
  const auth = useAuth();
  const admin = isAdmin(auth?.currentUser);
  // Live settings (SettingsProvider keeps them subscribed); the
  // resolvers fall back to the default tool list when subTools is
  // missing or malformed, so the hub never blanks on bad settings.
  const visible = useMemo(
    () => getVisibleStockBuilderSubTools(settings, admin),
    [settings, admin],
  );
  const [active, setActive] = useState(initialActive);
  const [query, setQuery] = useState('');
  const [group, setGroup] = useState('all');
  const workRef = useRef(null);
  const [favs, setFavs] = useState(loadFavs);
  const toggleFav = (id) => setFavs((f) => {
    const next = f.includes(id) ? f.filter((x) => x !== id) : [...f, id];
    try { window.localStorage.setItem(FAV_KEY, JSON.stringify(next)); } catch { /* ignore */ }
    return next;
  });
  const events = useMemo(() => upcomingEvents(), []);
  // Derived every render (not synced state): if the active tool is
  // disabled while the admin edits settings, the hub falls back to the
  // first visible tool instead of showing a dead tab.
  const activeId = resolveStockBuilderActive(visible, active);
  const meta = getToolSeo('stockBuilder') || {};

  // Follow #id links on the same page (they don't remount the hub).
  useEffect(() => {
    const onHash = () => {
      const h = (window.location.hash || '').replace('#', '');
      if (h && SUBTOOL_ICONS[h]) setActive(h);
    };
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, []);

  useEffect(() => {
    if (!activeId) return;
    try {
      window.localStorage.setItem(LS_KEY, activeId);
      window.history.replaceState(null, '', `#${activeId}`);
    } catch { /* ignore */ }
  }, [activeId]);

  const groupOf = (id) => (STOCK_BUILDER_GROUPS.find((g) => g.ids.includes(id)) || STOCK_BUILDER_GROUPS[0]).id;
  const q = query.trim().toLowerCase();
  const shown = visible.filter((t) => {
    if (group === 'favs') return favs.includes(t.id);
    if (group !== 'all' && groupOf(t.id) !== group) return false;
    if (!q) return true;
    return `${t.label} ${SUBTOOL_BLURBS[t.id] || ''}`.toLowerCase().includes(q);
  });

  const open = (id) => {
    setActive(id);
    window.requestAnimationFrame(() => {
      if (workRef.current) workRef.current.scrollIntoView({ behavior: 'smooth', block: 'start' });
    });
  };

  return (
    <div className="min-h-screen flex flex-col bg-gray-50 dark:bg-[#0a1a0f] text-gray-900 dark:text-gray-100 transition-colors">
      <SiteMeta {...meta} />
      <ToolNav />
      <Topbar hideSidebarToggle withToolNav onToggleSidebar={() => {}} />

      <main className="flex-1 pt-[56px] lg:pl-[var(--toolnav-w,220px)]">
        <AdSlot slotId="tools-top" />
        <div className="max-w-[1200px] mx-auto px-3 md:px-5 py-6">
          <header className="flex flex-wrap items-start gap-4 mb-5">
            <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-green-400 to-emerald-600 text-white flex items-center justify-center shadow-lg shrink-0">
              <Wand2 size={22} />
            </div>
            <div className="flex-1 min-w-[240px]">
              <h1 className="text-2xl md:text-3xl font-bold">Stock Image Builder</h1>
              <p className="text-xs text-gray-500 dark:text-gray-400 mt-1 max-w-2xl leading-relaxed">
                {visible.length} design generators for microstock — trend backgrounds, seamless patterns, light effects, paper and sticker graphics. Every file is stock-ready size and runs locally in your browser.
              </p>
              <div className="flex flex-wrap gap-1.5 mt-3">
                {[
                  [ShieldCheck, '15MP+ stock-ready sizes'],
                  [FileType2, 'JPG · PNG · SVG · EPS'],
                  [Cpu, 'No upload, no API'],
                ].map(([I, t]) => (
                  <span key={t} className="inline-flex items-center gap-1 rounded-full border border-green-200 dark:border-green-900/60 bg-green-50 dark:bg-green-900/15 px-2.5 py-1 text-[10px] font-bold text-green-700 dark:text-green-300">
                    <I size={11} /> {t}
                  </span>
                ))}
              </div>
            </div>
          </header>

          {visible.length === 0 ? (
            <div className="rounded-2xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-900 px-5 py-10 text-center">
              <p className="text-sm font-bold">All Stock Builder tools are currently turned off.</p>
              <p className="text-xs text-gray-500 dark:text-gray-400 mt-1">
                Check back soon — the admin can switch them back on any time.
              </p>
            </div>
          ) : (
            <>
              {events.length > 0 && visible.some((t) => t.id === 'seasonal') && (
                <button
                  type="button"
                  onClick={() => open('seasonal')}
                  className="w-full mb-3 flex flex-wrap items-center gap-2 rounded-xl border border-amber-200 dark:border-amber-900/60 bg-amber-50 dark:bg-amber-900/15 px-3 py-2 text-left"
                >
                  <Sparkles size={14} className="text-amber-500" />
                  <span className="text-[11px] font-bold text-amber-800 dark:text-amber-300">Upload season:</span>
                  {events.map((e) => (
                    <span key={e.name + e.days} className={`text-[10px] font-bold rounded-full px-2 py-0.5 ${e.days < 21 ? 'bg-red-100 text-red-700 dark:bg-red-900/30 dark:text-red-300' : 'bg-white dark:bg-gray-900 text-amber-700 dark:text-amber-300'}`}>
                      {e.name} · {e.days === 0 ? 'today' : `${e.days} days`}{e.days < 21 ? ' (late)' : ''}
                    </span>
                  ))}
                  <span className="ml-auto text-[10px] font-bold text-amber-700 dark:text-amber-300">Open Seasonal Pack →</span>
                </button>
              )}

              <div className="rounded-2xl border border-gray-200 dark:border-gray-800 bg-white dark:bg-gray-900 p-3 md:p-4 mb-5">
                <div className="flex flex-wrap items-center gap-2 mb-3">
                  <div className="relative flex-1 min-w-[180px] max-w-xs">
                    <Search size={13} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-gray-400" />
                    <input
                      value={query}
                      onChange={(e) => setQuery(e.target.value)}
                      placeholder="Search generators…"
                      className="w-full rounded-xl bg-gray-50 dark:bg-gray-800/60 border border-gray-200 dark:border-gray-700 pl-8 pr-7 py-2 text-xs focus:outline-none focus:border-green-500"
                    />
                    {query && (
                      <button type="button" onClick={() => setQuery('')} className="absolute right-2 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600" aria-label="Clear search">
                        <X size={13} />
                      </button>
                    )}
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {[{ id: 'all', label: 'All' }, ...(favs.length ? [{ id: 'favs', label: `★ Favourites (${favs.length})` }] : []), ...STOCK_BUILDER_GROUPS].map((g) => (
                      <button
                        key={g.id}
                        type="button"
                        onClick={() => setGroup(g.id)}
                        className={`px-3 py-1.5 rounded-full text-[11px] font-bold border transition-colors ${
                          group === g.id
                            ? 'bg-green-500 text-white border-green-500'
                            : 'bg-white dark:bg-gray-900 text-gray-600 dark:text-gray-300 border-gray-200 dark:border-gray-700 hover:border-green-400'
                        }`}
                      >
                        {g.label}
                      </button>
                    ))}
                  </div>
                </div>

                {shown.length === 0 ? (
                  <p className="text-xs text-gray-500 dark:text-gray-400 py-4 text-center">No generator matches “{query}”.</p>
                ) : (
                  <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-6 gap-2">
                    {shown.map(({ id, label, enabled }) => {
                      const Icon = SUBTOOL_ICONS[id] || Wand2;
                      const on = activeId === id;
                      return (
                        <button
                          key={id}
                          type="button"
                          onClick={() => open(id)}
                          className={`relative text-left rounded-xl border p-2.5 transition-all ${
                            on
                              ? 'border-green-500 bg-green-50 dark:bg-green-900/20 shadow-sm ring-1 ring-green-500/40'
                              : 'border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-900 hover:border-green-400 hover:-translate-y-px'
                          } ${!enabled ? 'opacity-60' : ''}`}
                        >
                          <div className="flex items-center gap-2">
                            <span className={`w-7 h-7 rounded-lg flex items-center justify-center shrink-0 ${on ? 'bg-green-500 text-white' : 'bg-gray-100 dark:bg-gray-800 text-gray-600 dark:text-gray-300'}`}>
                              <Icon size={14} />
                            </span>
                            <span className="text-[11px] font-bold leading-tight">{label}</span>
                          </div>
                          <p className="mt-1.5 text-[10px] leading-snug text-gray-500 dark:text-gray-400 line-clamp-2">{SUBTOOL_BLURBS[id]}</p>
                          <span
                            role="button"
                            tabIndex={0}
                            title={favs.includes(id) ? 'Remove from favourites' : 'Add to favourites'}
                            onClick={(ev) => { ev.stopPropagation(); toggleFav(id); }}
                            onKeyDown={(ev) => { if (ev.key === 'Enter') { ev.stopPropagation(); toggleFav(id); } }}
                            className={`absolute bottom-1.5 right-1.5 text-[13px] leading-none ${favs.includes(id) ? 'text-amber-400' : 'text-gray-300 dark:text-gray-600 hover:text-amber-400'}`}
                          >★</span>
                          {NEW_IDS.has(id) && enabled && (
                            <span className="absolute top-1.5 right-1.5 text-[8px] px-1.5 py-0.5 rounded-full font-bold uppercase tracking-wider bg-amber-400 text-amber-950">New</span>
                          )}
                          {!enabled && (
                            <span className="absolute top-1.5 right-1.5 text-[9px] px-1.5 py-0.5 rounded font-bold uppercase tracking-wider bg-[#FEE2E2] dark:bg-red-900/30 text-[#B91C1C] dark:text-red-300">Off</span>
                          )}
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>

              <div className="sticky top-[56px] z-20 -mx-1 mb-3 px-1 py-1.5 bg-gray-50/90 dark:bg-gray-950/90 backdrop-blur border-b border-gray-200/70 dark:border-gray-800">
                <div className="flex gap-1 overflow-x-auto scrollbar-none">
                  {[...visible].sort((a, b) => (favs.includes(b.id) ? 1 : 0) - (favs.includes(a.id) ? 1 : 0)).map(({ id, label }) => {
                    const Icon = SUBTOOL_ICONS[id] || Wand2;
                    return (
                      <button key={id} type="button" onClick={() => setActive(id)} className={`shrink-0 inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[10px] font-bold border ${activeId === id ? 'bg-green-500 text-white border-green-500' : 'bg-white dark:bg-gray-900 border-gray-200 dark:border-gray-700 text-gray-600 dark:text-gray-300 hover:border-green-400'}`}>
                        <Icon size={11} />{favs.includes(id) ? '★ ' : ''}{label}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div ref={workRef} key={activeId} className="scroll-mt-[72px] animate-[fadeIn_0.15s_ease]">
                {renderTool(activeId)}
              </div>
            </>
          )}
        </div>
        <AdSlot slotId="tools-bottom" />
        <Footer />
      </main>
    </div>
  );
}
