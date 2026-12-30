// Left rail navigation for the dashboard + all tool pages.
//
// 2026-12 redesign: no more "Others Tools" pop-out box. Every tool sits
// in a collapsible group (Main Tools, AI Tools, Design Studio, Convert &
// Clean, Research, More Tools) that the admin assigns per tool, in the
// admin's order. A search box filters all tools. Collapsed (icons-only)
// mode shows every tool icon with thin group dividers. Gating badges:
// crown = premium, lock = sign-in, "Ncr" = credit cost.
// ALL_TOOLS_MAP stays exported: TopbarSearch imports it.

import React, { useEffect, useMemo, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import {
  Sparkles, ImageMinus, ZoomIn, FileSymlink, LayoutGrid,
  Palette, Hash, Home, Lock, Crown, X, Calendar,
  Puzzle, SquareStack, Search, ChevronDown, Shapes,
  Wand2, Star, Link2, BadgeCheck, Grid3x3, Dices, BookOpen, ExternalLink, TrendingUp, FileImage, PenTool,
  Aperture, Box, Clapperboard, FileStack, FileText, Film, Grid2x2, Layers, Map as MapIcon, Tags, Video as VideoIcon, Drama, ImagePlus,
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { useSiteSettings } from '../contexts/SettingsContext';
import { useToolNav } from '../contexts/ToolNavContext';
import { isAdmin, DEFAULT_TOOLS, TOOL_KEYS, getToolOrder, getToolSection, NAV_GROUPS } from '../services/userService';
import { RedeemSidebarRow } from './TrialRedeemEntries';

// Master list of all tools with route + icon. The group comes from the
// admin settings (getToolSection) at render time, not from here.
export const ALL_TOOLS_MAP = {
  flowAiPro:       { to: '/tools/flow-ai-pro',      label: 'Flow AI Pro',       Icon: Crown },
  generator:       { to: '/tools/generator',          label: 'Generator',         Icon: Sparkles },
  bgRemover:       { to: '/tools/bg-remover',         label: 'BG Remover',        Icon: ImageMinus },
  upscaler:        { to: '/tools/upscaler',           label: 'Image Upscaler',    Icon: ZoomIn },
  stockBuilder:    { to: '/tools/stock-builder',      label: 'Stock Builder',     Icon: SquareStack },
  promptGenerator: { to: '/tools/prompt-generator',   label: 'Prompt Generator',  Icon: Wand2 },
  converter:       { to: '/tools/converter',          label: 'File Converter',    Icon: FileSymlink },
  palette:         { to: '/tools/palette',            label: 'Color Palette',     Icon: Palette },
  ascii:           { to: '/tools/ascii',              label: 'ASCII Vision',      Icon: Hash },
  bento:           { to: '/tools/bento',              label: 'Bento Builder',     Icon: LayoutGrid },
  usefulLinks:     { to: '/tools/useful-links',       label: 'Useful Links',      Icon: Link2 },
  aiLabelRemover:  { to: '/tools/ai-label-remover',   label: 'AI Label Remover',  Icon: BadgeCheck },
  ditherStudio:    { to: '/tools/dither-studio',      label: 'Dither Studio',     Icon: Grid3x3 },
  halftoneStudio:  { to: '/tools/halftone-studio',    label: 'Halftone Studio',   Icon: Dices },
  adobeTracker:    { to: '/tools/adobe-tracker',      label: 'Adobe Tracker',     Icon: TrendingUp },
  epsToJpg:        { to: '/tools/eps-to-jpg',         label: 'AI/EPS to JPG',     Icon: FileImage },
  svgVectorizer:   { to: '/tools/svg-vectorizer',     label: 'Magic Layer Pro',   Icon: PenTool },
  iconBuilder:     { to: '/tools/icon-builder',       label: 'Icon Builder Pro',  Icon: Star },
  vectorizerPro:   { to: '/tools/vectorizer-pro',     label: 'Vectorizer Pro',    Icon: Shapes },
  keywordTool: { to: '/tools/keyword-tool', label: 'Keyword Tool', Icon: Tags },
  backgroundMaker: { to: '/tools/background-maker', label: 'Background Maker', Icon: Layers },
  knitStudio: { to: '/tools/knit-studio', label: 'Knit Pattern Studio', Icon: Grid2x2 },
  creativeStudio: { to: '/tools/creative-studio', label: 'Creative Studio', Icon: Aperture },
  studio3d: { to: '/tools/3d-studio', label: '3D Studio', Icon: Box },
  animationStudio: { to: '/tools/animation-studio', label: 'Animation Studio', Icon: Clapperboard },
  mapCreator: { to: '/tools/map-creator', label: 'Map Creator', Icon: MapIcon },
  videoUpscaler: { to: '/tools/video-upscaler', label: 'Video Upscaler', Icon: Film },
  imageToPsd: { to: '/tools/image-to-psd', label: 'Image to PSD', Icon: FileStack },
  cartoonStory: { to: '/tools/cartoon-story', label: 'Cartoon Story Maker', Icon: Drama },
  videoMaker: { to: '/tools/video-maker', label: 'Video Maker', Icon: VideoIcon },
  businessAdImage: { to: '/tools/business-ad-image', label: 'Business Ads Image', Icon: ImagePlus },
  pdfTools: { to: '/tools/pdf-tools', label: 'PDF Tools', Icon: FileText },
};

const RESOURCES = [
  { key: 'guide', to: '/guide', label: 'Tools Guide', Icon: BookOpen },
  { key: 'extensions', to: '/extensions', label: 'Extensions', Icon: Puzzle },
  { key: 'events', to: '/events', label: 'Events', Icon: Calendar },
];

const OPEN_KEY = 'csvtree_nav_groups_v1';
const readOpen = () => { try { return JSON.parse(localStorage.getItem(OPEN_KEY) || '{}') || {}; } catch { return {}; } };
const isActivePath = (pathname, to) => pathname === to || (to !== '/' && pathname.startsWith(to));

export default function ToolNav() {
  const location = useLocation();
  const { currentUser, userDoc } = useAuth();
  const { settings } = useSiteSettings();
  const { collapsed, navOpen, setNavOpen } = useToolNav();
  const [query, setQuery] = useState('');
  const [open, setOpen] = useState(readOpen);

  const admin = isAdmin(currentUser);
  const paid = !!(userDoc?.plan && userDoc.plan !== 'free');
  // All visible tools in admin order (ties keep registry order).
  const allTools = useMemo(() => Object.entries(ALL_TOOLS_MAP).map(([key, base]) => {
    const cfg = { ...DEFAULT_TOOLS[key], ...(settings?.tools?.[key] || {}) };
    const idx = TOOL_KEYS.indexOf(key);
    return { key, ...base, cfg, order: getToolOrder(settings, key), idx: idx < 0 ? 999 : idx, group: getToolSection(settings, key) };
  })
    .filter((it) => admin || (it.cfg.enabled !== false && it.cfg.accessLevel !== 'disabled'))
    .sort((a, b) => (a.order - b.order) || (a.idx - b.idx)), [settings, admin]);

  const groups = useMemo(() => NAV_GROUPS
    .map((g) => ({ ...g, items: allTools.filter((t) => t.group === g.id) }))
    .filter((g) => g.items.length), [allTools]);

  const activeGroup = (groups.find((g) => g.items.some((t) => isActivePath(location.pathname, t.to))) || {}).id;
  // Default: Main open, the group holding the current tool open, the
  // rest closed until the visitor opens them (remembered per browser).
  const isOpen = (id) => (open[id] !== undefined ? open[id] : id === 'main' || id === activeGroup);
  useEffect(() => {
    if (activeGroup && open[activeGroup] === false) setOpen((o) => ({ ...o, [activeGroup]: true }));
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeGroup]);
  const toggle = (id) => setOpen((o) => {
    const next = { ...o, [id]: !isOpen(id) };
    try { localStorage.setItem(OPEN_KEY, JSON.stringify(next)); } catch { /* storage off */ }
    return next;
  });

  const q = query.trim().toLowerCase();
  const matches = q ? allTools.filter((t) => t.label.toLowerCase().includes(q) || t.key.toLowerCase().includes(q)) : [];
  const close = () => setNavOpen(false);
  const rowProps = { location, admin, paid, currentUser, onNavigate: close, collapsed };

  return (
    <>
      {navOpen && <div className="lg:hidden fixed left-0 right-0 top-[56px] bottom-0 bg-black/40 backdrop-blur-[1px] z-40" onClick={close} />}

      <aside
        className={`fixed top-[56px] left-0 h-[calc(100vh-56px)] w-[240px] lg:w-[var(--toolnav-w,220px)] bg-white/95 dark:bg-gray-950/95 backdrop-blur border-r border-gray-100 dark:border-gray-800/80 z-40 flex flex-col transition-[width,transform] duration-300 ${navOpen ? 'translate-x-0' : '-translate-x-full'} lg:translate-x-0`}
        aria-label="Tools navigation"
      >
        <div className="lg:hidden h-12 flex items-center justify-between px-4 border-b border-gray-100 dark:border-gray-800 shrink-0">
          <span className="text-[10px] font-bold uppercase tracking-[0.2em] text-gray-400">Menu</span>
          <button onClick={close} className="p-1 rounded text-gray-400 hover:text-gray-700 dark:hover:text-gray-200" aria-label="Close navigation"><X size={16} /></button>
        </div>

        {/* Search */}
        <div className={`px-3 pt-3 pb-1 shrink-0 ${collapsed ? 'lg:hidden' : ''}`}>
          <label className="relative block">
            <Search size={13} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-gray-400 pointer-events-none" />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={(e) => { if (e.key === 'Escape') setQuery(''); }}
              placeholder="Search tools…"
              aria-label="Search tools"
              className="w-full h-8 pl-8 pr-7 rounded-lg bg-gray-50 dark:bg-gray-900 border border-gray-200/80 dark:border-gray-800 text-xs text-gray-800 dark:text-gray-100 placeholder-gray-400 focus:outline-none focus:border-th-primary focus:ring-2 focus:ring-th-soft"
            />
            {query && <button type="button" onClick={() => setQuery('')} className="absolute right-2 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600" aria-label="Clear search"><X size={12} /></button>}
          </label>
        </div>

        <nav className="flex-1 overflow-y-auto py-2 overscroll-contain">
          <ul className={`space-y-0.5 ${collapsed ? 'lg:px-1.5 px-2' : 'px-2'}`}>
            <NavRow item={{ key: 'home', to: '/', label: 'Home', Icon: Home }} active={location.pathname === '/' || location.pathname === '/welcome'} plain {...rowProps} />
          </ul>

          {q ? (
            <div className="mt-2 px-2">
              <p className="px-2 mb-1 text-[10px] font-bold uppercase tracking-[0.16em] text-gray-400">{matches.length ? `${matches.length} found` : 'No tools found'}</p>
              <ul className="space-y-0.5">{matches.map((it) => <NavRow key={it.key} item={it} {...rowProps} />)}</ul>
            </div>
          ) : groups.map((g) => {
            const on = isOpen(g.id);
            return (
              <div key={g.id} className="mt-2">
                {collapsed && <div className="hidden lg:block h-px bg-gray-100 dark:bg-gray-800 mx-2.5 my-2" />}
                <button
                  type="button"
                  onClick={() => toggle(g.id)}
                  aria-expanded={on}
                  className={`group w-full flex items-center gap-2 px-4 py-1.5 text-[10px] font-bold uppercase tracking-[0.16em] text-gray-400 hover:text-gray-700 dark:hover:text-gray-200 transition-colors ${collapsed ? 'lg:hidden' : ''}`}
                >
                  <span className="flex-1 text-left">{g.label}</span>
                  <span className="text-[9px] font-semibold tabular-nums text-gray-300 dark:text-gray-600 group-hover:text-gray-400">{g.items.length}</span>
                  <ChevronDown size={12} className={`transition-transform duration-200 ${on ? '' : '-rotate-90'}`} />
                </button>
                <div className={`grid transition-[grid-template-rows] duration-200 ${on ? 'grid-rows-[1fr]' : 'grid-rows-[0fr]'} ${collapsed ? 'lg:grid-rows-[1fr]' : ''}`}>
                  <ul className={`overflow-hidden space-y-0.5 ${collapsed ? 'lg:px-1.5 px-2' : 'px-2'}`}>
                    {g.items.map((it) => <NavRow key={it.key} item={it} {...rowProps} />)}
                  </ul>
                </div>
              </div>
            );
          })}

          <div className="mt-3">
            {collapsed && <div className="hidden lg:block h-px bg-gray-100 dark:bg-gray-800 mx-2.5 my-2" />}
            <p className={`px-4 py-1.5 text-[10px] font-bold uppercase tracking-[0.16em] text-gray-400 ${collapsed ? 'lg:hidden' : ''}`}>Resources</p>
            <ul className={`space-y-0.5 ${collapsed ? 'lg:px-1.5 px-2' : 'px-2'}`}>
              {RESOURCES.map((r) => <NavRow key={r.key} item={r} plain {...rowProps} />)}
              {/* Redeem-code entry: signed-in non-admins only (self-
                  gating on the real admin role, incl. regular Admins);
                  opens the redeem modal. Admins see no change. */}
              <RedeemSidebarRow collapsed={collapsed} onNavigate={close} />
            </ul>
          </div>
        </nav>

        {!paid && !admin && (
          <div className={`mx-3 mb-3 p-3 rounded-xl bg-gradient-to-br from-amber-50 to-orange-50 dark:from-amber-900/20 dark:to-orange-900/10 border border-amber-200/70 dark:border-amber-800/40 ${collapsed ? 'lg:hidden' : ''}`}>
            <p className="flex items-center gap-1.5 text-[11px] font-bold text-amber-800 dark:text-amber-200"><Crown size={12} /> Unlock every tool</p>
            <p className="mt-0.5 text-[10px] leading-snug text-amber-700/80 dark:text-amber-200/70">Premium tools, more credits and priority AI.</p>
            <Link to="/pricing" onClick={close} className="mt-2 inline-flex items-center justify-center w-full h-7 rounded-lg bg-amber-500 hover:bg-amber-600 text-white text-[10px] font-bold uppercase tracking-wider transition-colors">See plans</Link>
          </div>
        )}
        <div className={`px-3 py-2.5 border-t border-gray-100 dark:border-gray-800 text-[10px] text-gray-400 text-center ${collapsed ? 'lg:hidden' : ''}`}>csvtree.pro.bd</div>
      </aside>
    </>
  );
}

// One rail row. `plain` rows (Home, resources) carry no gating badges.
function NavRow({ item, location, admin, paid, currentUser, onNavigate, collapsed, plain, active }) {
  const { key, to, label, Icon, cfg, external } = item;
  const isActive = active !== undefined ? active : !external && isActivePath(location.pathname, to);
  const access = cfg?.accessLevel || 'free';
  const cost = Number(cfg?.cost) || 0;
  const locked = !plain && !external && !admin && cfg?.requireLogin !== false && !currentUser;
  const premiumLock = !plain && access === 'premium' && !admin && !paid;
  const cls = `group relative flex items-center gap-2.5 py-1.5 rounded-lg text-[12px] font-semibold transition-all duration-150 ${collapsed ? 'lg:justify-center lg:px-1.5 px-2.5' : 'px-2.5'} ${
    isActive ? 'bg-th-soft text-th-primary-dark dark:bg-gray-900 dark:text-white' : 'text-gray-600 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-gray-900 hover:text-gray-900 dark:hover:text-white'
  }`;
  const inner = (
    <>
      {isActive && <span className="absolute left-0 top-1.5 bottom-1.5 w-[3px] rounded-r bg-th-primary" aria-hidden="true" />}
      <span className={`w-7 h-7 rounded-lg flex items-center justify-center shrink-0 transition-colors ${
        isActive ? 'bg-th-primary text-white shadow-sm' : 'bg-gray-100 dark:bg-gray-800/80 text-gray-500 dark:text-gray-400 group-hover:text-gray-900 dark:group-hover:text-white'
      }`}>
        <Icon size={13} />
      </span>
      <span className={`flex-1 truncate ${collapsed ? 'lg:hidden' : ''}`}>{label}</span>
      {external && <ExternalLink size={11} className={collapsed ? 'lg:hidden' : ''} />}
      {!plain && cfg?.featured && !premiumLock && <Star size={10} className={`text-amber-500 fill-amber-400/40 ${collapsed ? 'lg:hidden' : ''}`} aria-label="Featured" />}
      {!plain && access === 'premium' && (
        <span className={`inline-flex items-center gap-0.5 text-[8px] font-bold uppercase tracking-wider px-1 py-0.5 rounded bg-amber-100 dark:bg-amber-900/30 text-amber-700 dark:text-amber-300 ${collapsed ? 'lg:hidden' : ''}`} aria-label="Premium">
          <Crown size={9} />{premiumLock ? 'Pro' : ''}
        </span>
      )}
      {locked && access !== 'premium' && <Lock size={11} className={`text-gray-400 ${collapsed ? 'lg:hidden' : ''}`} aria-label="Sign-in required" />}
      {!plain && !locked && cost > 0 && access !== 'premium' && (
        <span className={`text-[9px] font-bold px-1.5 py-0.5 rounded bg-green-100 dark:bg-green-900/30 text-green-700 dark:text-green-300 ${collapsed ? 'lg:hidden' : ''}`}>{cost}cr</span>
      )}
      {collapsed && access === 'premium' && !plain && <Crown size={8} className="hidden lg:block absolute top-0.5 right-0.5 text-amber-500" />}
    </>
  );
  return (
    <li key={key}>
      {external
        ? <a href={to} target="_blank" rel="noopener noreferrer" className={cls} title={collapsed ? label : undefined} aria-label={label}>{inner}</a>
        : <Link to={to} onClick={onNavigate} className={cls} title={collapsed ? label : undefined} aria-label={label} aria-current={isActive ? 'page' : undefined}>{inner}</Link>}
    </li>
  );
}
