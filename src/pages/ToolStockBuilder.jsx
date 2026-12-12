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

import React, { useState, useMemo, useEffect } from 'react';
import { Link } from 'react-router-dom';
import {
  Layers, Flame, Heart, Zap, Newspaper,
  Image as ImageIcon, Tags, Scissors, Grid3x3, Tv,
  Badge, Star, Wand2, Sparkles, Pencil, Palette, Brush, Lightbulb, SquareStack, Sun, Blend, Waves, LayoutGrid,
  Search, X, Menu, CalendarDays, ArrowUpRight, ChevronDown,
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
import TextureStudio from '../tools/stock/TextureStudio';
import PatternStudio from '../tools/stock/PatternStudio';
import ElementsStudio from '../tools/stock/ElementsStudio';
import TemplateStudio from '../tools/stock/TemplateStudio';
import SceneIllustration from '../tools/stock/SceneIllustration';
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

// Engines, only for the small live thumbnails in the studio rail.
import { buildMeshGradient } from '../tools/stock/meshGradientEngine';
import { buildTexture } from '../tools/stock/textureEngine';
import { buildPatternStudio } from '../tools/stock/patternStudioEngine';
import { buildElements } from '../tools/stock/elementsStudioEngine';
import { buildTemplate } from '../tools/stock/templateStudioEngine';
import { buildScene } from '../tools/stock/sceneEngine';
import { buildWaves } from '../tools/stock/waveEngine';
import { buildSeamlessPattern } from '../tools/stock/seamlessPatternEngine';
import { buildLowPoly, buildLineArt, buildPaperCut, buildSunburst, buildShapesSet } from '../tools/stock/moreEngines';
import { buildBrush } from '../tools/stock/seasonBrushEngine';
import { buildOccasion } from '../tools/stock/occasionEngine';
import { buildNeon } from '../tools/stock/neonEngine';
import { buildSticky, buildPoster } from '../tools/stock/stickyPosterEngine';
import { buildLight } from '../tools/stock/lightEngine';
import { buildY2K } from '../tools/stock/y2kHalftoneEngine';
import { buildFrame } from '../tools/stock/frameEngine';
import { buildCircuit, buildLetters } from '../tools/stock/circuitLetterEngine';
import { buildBubbles } from '../tools/stock/bubbleEngine';
import { buildTornPaper } from '../tools/stock/tornPaperEngine';
import { buildBadges } from '../tools/stock/badgeEngine';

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
  texture: Layers,
  patternpro: Grid3x3,
  elements: Sparkles,
  templates: LayoutGrid,
  scenes: ImageIcon,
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
  seasonal: '80+ occasions — cards, posts, banners',
  lowpoly: 'Triangles, hexagons & isometric cubes',
  lineart: 'Topographic, ridge lines & guilloche',
  papercut: 'Layered paper-cut landscapes',
  sunburst: 'Retro ray & sunburst backgrounds',
  shapes: 'Blob, boho & memphis shape sheets',
  brush: 'Brush strokes, splatter & grunge',
  mesh: 'Grainy mesh, aurora & glow gradients',
  texture: 'Marble, watercolor, bokeh, terrazzo +8',
  patternpro: 'Floral, gingham, aztec, leopard +8',
  elements: 'Frames, dividers, ribbons, labels',
  templates: 'Calendar, certificate, flyer +5',
  scenes: 'Flat landscapes, day to night',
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

const NEW_IDS = new Set(['seasonal', 'texture', 'patternpro', 'elements', 'templates', 'scenes']);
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

// Small fixed-seed previews for the rail (computed once per page load).
const THUMB = {
  seasonal: (a) => buildOccasion({ ...a, style: 'post', occasion: 'auto' }),
  mesh: (a) => buildMeshGradient({ ...a, style: 'mesh', palette: 'sunset' }),
  texture: (a) => buildTexture({ ...a, style: 'marble', palette: 'random' }),
  patternpro: (a) => buildPatternStudio({ ...a, style: 'floral', palette: 'petal' }),
  elements: (a) => buildElements({ ...a, style: 'floral frame', palette: 'petal' }),
  templates: (a) => buildTemplate({ ...a, style: 'certificate', palette: 'earthy' }),
  scenes: (a) => buildScene({ ...a, style: 'mountains', time: 'sunset' }),
  waves: (a) => buildWaves({ ...a, style: 'layered', palette: 'ocean' }),
  lowpoly: (a) => buildLowPoly({ ...a, style: 'triangles', palette: 'blueHour', scale: 'large' }),
  lineart: (a) => buildLineArt({ ...a, style: 'topographic', palette: 'earthy' }),
  papercut: (a) => buildPaperCut({ ...a, style: 'hills', palette: 'peach' }),
  sunburst: (a) => buildSunburst({ ...a, style: 'retro badge', palette: 'kidult' }),
  poster: (a) => buildPoster({ ...a, style: 'retro curves', palette: 'sunset' }),
  dark: (a) => buildCircuit({ ...a, style: 'dark glow', density: 'low' }),
  neon: (a) => buildNeon({ ...a, style: 'synthwave' }),
  lightflare: (a) => buildLight({ ...a, mode: 'flare', style: 'lens flare', tint: 'gold' }),
  stagefx: (a) => buildLight({ ...a, mode: 'stage', style: 'concert rig', tint: 'blue' }),
  spotlight: (a) => buildLight({ ...a, mode: 'spot', style: 'beam row', tint: 'white' }),
  pattern: (a) => buildSeamlessPattern({ ...a, style: 'memphis', palette: 'kidult', scale: 'large' }),
  star: (a) => buildSeamlessPattern({ ...a, style: 'star grid', palette: 'blueHour', scale: 'large' }),
  heart: (a) => buildSeamlessPattern({ ...a, style: 'retro hearts', palette: 'petal', scale: 'large' }),
  paper: (a) => buildTornPaper({ ...a, style: 'torn notes', palette: 'earthy' }),
  sticky: (a) => buildSticky({ ...a, style: 'note grid' }),
  bubble: (a) => buildBubbles({ ...a, look: 'comic', layout: 'set of 6', palette: 'kidult' }),
  letter: (a) => buildLetters({ ...a, style: 'word', text: 'ABC' }),
  frame: (a) => buildFrame({ ...a, style: 'wavy cutout', palette: 'lavender' }),
  badge: (a) => buildBadges({ ...a, layout: 'set of 6', palette: 'sunset' }),
  shapes: (a) => buildShapesSet({ ...a, style: 'boho shapes' }),
  brush: (a) => buildBrush({ ...a, style: 'ink splatter', ink: 'colour' }),
  halftone: (a) => buildY2K({ ...a, layout: 'sheet 12', look: 'black & white' }),
};
function makeThumbs() {
  const t = {};
  Object.entries(THUMB).forEach(([id, fn]) => {
    try { t[id] = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(fn({ width: 300, height: 200, seed: 11 }).svg)}`; } catch { /* icon fallback */ }
  });
  return t;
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
    case 'texture': return <TextureStudio />;
    case 'patternpro': return <PatternStudio />;
    case 'elements': return <ElementsStudio />;
    case 'templates': return <TemplateStudio />;
    case 'scenes': return <SceneIllustration />;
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
  const [railOpen, setRailOpen] = useState(false); // mobile drawer
  const [closed, setClosed] = useState({}); // collapsed rail sections
  const thumbs = useMemo(makeThumbs, []);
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

  const q = query.trim().toLowerCase();
  const match = (t) => !q || `${t.label} ${SUBTOOL_BLURBS[t.id] || ''}`.toLowerCase().includes(q);
  const sections = [
    ...(favs.length ? [{ id: 'favs', label: 'Favourites', ids: favs }] : []),
    ...STOCK_BUILDER_GROUPS,
  ].map((g) => ({ ...g, tools: g.ids.map((id) => visible.find((t) => t.id === id)).filter(Boolean).filter(match) }))
    .filter((g) => g.tools.length);
  // Tools the admin added that no group lists still show, under "More".
  const grouped = new Set(STOCK_BUILDER_GROUPS.flatMap((g) => g.ids));
  const extra = visible.filter((t) => !grouped.has(t.id) && match(t));
  if (extra.length) sections.push({ id: 'more', label: 'More', tools: extra });
  const current = visible.find((t) => t.id === activeId);
  const open = (id) => { setActive(id); setRailOpen(false); window.scrollTo({ top: 0, behavior: 'smooth' }); };

  const rail = (
    <nav className="flex h-full flex-col">
      <div className="p-2.5 border-b border-gray-100 dark:border-gray-800">
        <div className="relative">
          <Search size={13} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-gray-400" />
          <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder={`Search ${visible.length} generators`} className="w-full rounded-lg bg-gray-50 dark:bg-gray-800 border border-gray-200 dark:border-gray-700 pl-8 pr-7 py-2 text-xs focus:outline-none focus:border-green-500" />
          {query && <button type="button" onClick={() => setQuery('')} className="absolute right-2 top-1/2 -translate-y-1/2 text-gray-400" aria-label="Clear search"><X size={12} /></button>}
        </div>
      </div>
      <div className="flex-1 overflow-y-auto px-2 py-2">
        {sections.map((g) => (
          <div key={g.id} className="mb-1.5">
            <button type="button" onClick={() => setClosed((c) => ({ ...c, [g.id]: !c[g.id] }))} className="flex w-full items-center gap-1 px-1.5 py-1 text-[10px] font-bold uppercase tracking-wider text-gray-400 hover:text-gray-600">
              {g.label}<span className="font-normal normal-case">· {g.tools.length}</span>
              <ChevronDown size={12} className={`ml-auto transition-transform ${closed[g.id] && !q ? '-rotate-90' : ''}`} />
            </button>
            {(!closed[g.id] || q) && g.tools.map(({ id, label, enabled }) => {
              const Icon = SUBTOOL_ICONS[id] || Wand2;
              const on = activeId === id;
              return (
                <div key={`${g.id}-${id}`} className={`group relative flex items-center gap-2 rounded-xl p-1.5 cursor-pointer ${on ? 'bg-green-500/10 ring-1 ring-green-500/50' : 'hover:bg-gray-100 dark:hover:bg-gray-800'} ${enabled === false ? 'opacity-50' : ''}`} onClick={() => open(id)} role="button" tabIndex={0} onKeyDown={(e) => { if (e.key === 'Enter') open(id); }}>
                  {thumbs[id]
                    ? <img src={thumbs[id]} alt="" loading="lazy" className="h-9 w-14 shrink-0 rounded-md object-cover border border-black/5" />
                    : <span className="flex h-9 w-14 shrink-0 items-center justify-center rounded-md bg-gray-100 dark:bg-gray-800 text-gray-500"><Icon size={15} /></span>}
                  <span className="min-w-0 flex-1">
                    <span className={`block truncate text-[12px] font-semibold ${on ? 'text-green-700 dark:text-green-300' : ''}`}>{label}</span>
                    <span className="block truncate text-[10px] text-gray-500">{SUBTOOL_BLURBS[id]}</span>
                  </span>
                  {NEW_IDS.has(id) && <span className="rounded-full bg-amber-400 px-1.5 text-[8px] font-bold uppercase text-amber-950">New</span>}
                  {enabled === false && <span className="rounded bg-red-100 px-1 text-[8px] font-bold uppercase text-red-700">Off</span>}
                  <button type="button" onClick={(e) => { e.stopPropagation(); toggleFav(id); }} aria-label="Favourite" className={`text-[13px] leading-none ${favs.includes(id) ? 'text-amber-400' : 'text-gray-300 opacity-0 group-hover:opacity-100'}`}>★</button>
                </div>
              );
            })}
          </div>
        ))}
        {!sections.length && <p className="px-2 py-6 text-center text-xs text-gray-500">No generator matches “{query}”.</p>}
        <Link to="/tools/icon-builder" className="mt-1 flex items-center gap-2 rounded-xl border border-dashed border-orange-300 dark:border-orange-900 p-2 text-[12px] font-semibold text-orange-600 hover:bg-orange-50 dark:hover:bg-orange-500/10">
          <Star size={14} /> Icon Builder Pro <ArrowUpRight size={12} className="ml-auto" />
        </Link>
      </div>
      {events.length > 0 && (
        <div className="border-t border-gray-100 dark:border-gray-800 p-2.5">
          <div className="mb-1 flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider text-gray-400"><CalendarDays size={11} /> Upload soon</div>
          {events.map((e) => (
            <button key={e.name + e.days} type="button" onClick={() => open('seasonal')} className="flex w-full items-center justify-between rounded-lg px-1.5 py-1 text-[11px] hover:bg-gray-100 dark:hover:bg-gray-800">
              <span className="truncate">{e.name}</span>
              <span className={`text-[10px] font-bold ${e.days < 21 ? 'text-red-500' : 'text-amber-600'}`}>{e.days}d</span>
            </button>
          ))}
        </div>
      )}
    </nav>
  );

  return (
    <div className="min-h-screen flex flex-col bg-gray-50 dark:bg-[#0a1a0f] text-gray-900 dark:text-gray-100 transition-colors">
      <SiteMeta {...meta} />
      <ToolNav />
      <Topbar hideSidebarToggle withToolNav onToggleSidebar={() => {}} />

      <main className="flex-1 pt-[56px] lg:pl-[var(--toolnav-w,220px)]">
        <AdSlot slotId="tools-top" />
        <div className="mx-auto max-w-[1600px] px-2 md:px-3 py-3">
          {visible.length === 0 ? (
            <div className="rounded-2xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-900 px-5 py-10 text-center">
              <p className="text-sm font-bold">All Stock Builder tools are currently turned off.</p>
              <p className="text-xs text-gray-500 dark:text-gray-400 mt-1">Check back soon — the admin can switch them back on any time.</p>
            </div>
          ) : (
            <div className="grid gap-3 lg:grid-cols-[264px_minmax(0,1fr)]">
              <aside className="hidden lg:block rounded-2xl border border-gray-200 dark:border-gray-800 bg-white dark:bg-gray-900 sticky top-[64px] h-[calc(100vh-76px)] overflow-hidden">
                <div className="flex items-center gap-2 border-b border-gray-100 dark:border-gray-800 px-3 py-2.5">
                  <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-gradient-to-br from-green-400 to-emerald-600 text-white"><Wand2 size={14} /></span>
                  <div className="leading-tight"><p className="text-[13px] font-extrabold">Stock Image Builder</p><p className="text-[10px] text-gray-500">Studio · 15MP+ · JPG PNG SVG EPS</p></div>
                </div>
                <div className="h-[calc(100%-49px)]">{rail}</div>
              </aside>

              <div className="min-w-0">
                <h1 className="sr-only">Stock Image Builder — {visible.length} stock image generators</h1>
                {/* Mobile: compact bar + drawer */}
                <div className="lg:hidden mb-2 flex items-center gap-2 rounded-xl border border-gray-200 dark:border-gray-800 bg-white dark:bg-gray-900 px-2.5 py-2">
                  <button type="button" onClick={() => setRailOpen(true)} className="inline-flex items-center gap-1.5 rounded-lg bg-green-500 px-3 py-1.5 text-xs font-bold text-white"><Menu size={14} /> Tools</button>
                  <span className="truncate text-sm font-bold">{current ? current.label : ''}</span>
                </div>
                {railOpen && (
                  <div className="fixed inset-0 z-50 lg:hidden">
                    <button type="button" aria-label="Close" className="absolute inset-0 bg-black/40" onClick={() => setRailOpen(false)} />
                    <div className="absolute left-0 top-0 h-full w-[86%] max-w-[320px] bg-white dark:bg-gray-900 shadow-xl">{rail}</div>
                  </div>
                )}
                <div key={activeId} className="animate-[fadeIn_0.15s_ease]">
                  {renderTool(activeId)}
                </div>
              </div>
            </div>
          )}
        </div>
        <AdSlot slotId="tools-bottom" />
        <Footer />
      </main>
    </div>
  );
}
