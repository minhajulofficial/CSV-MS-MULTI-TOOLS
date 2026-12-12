// Left rail navigation for the dashboard + all tool pages.
//
// Renders a fixed left sidebar with the active tool list, identical
// to the Topbar dropdown but always visible. Keeps gating in mind:
// disabled tools are hidden from non-admins, premium and login-locked
// tools render a small lock badge.

// DESIGN RESTORE (2026-11-30): the full-site redesign (289052ff) turned
// this rail into a dark shell (bg-th-shell) in BOTH light and dark mode.
// The user asked for the old design back, so this file is the pre-redesign
// rail again — light bg (white / gray-900), gray text, gray hovers and
// gray icon chips — with TWO deliberate deviations, both flagged:
//   1. Active items use bg-th-primary (the approved emerald theme accent,
//      #10B981 by default) instead of the old bg-green-500 (#22c55e), so
//      the site keeps ONE accent colour and theme presets still recolour
//      the active item. Everything else about the active state is old.
//   2. The Home link (added by the redesign — the old rail had no way back
//      to the homepage) is KEPT, styled in the old design.
// ALL_TOOLS_MAP stays exported: TopbarSearch imports it (redesign search).

import React, { Fragment, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Link, useLocation } from 'react-router-dom';
import {
  Sparkles, ImageMinus, ZoomIn, FileSymlink, LayoutGrid,
  Palette, Hash, Home, Lock, Crown, X, Calendar,
  Puzzle, SquareStack,
  Wand2, Star, ChevronRight, Link2, BadgeCheck, Grid3x3, Dices, BookOpen, ExternalLink, TrendingUp, FileImage, PenTool,
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { useSiteSettings } from '../contexts/SettingsContext';
import { useToolNav } from '../contexts/ToolNavContext';
import PopoverBackdrop from './popups/PopoverBackdrop';
import { isAdmin, DEFAULT_TOOLS, getToolOrder, getToolSection } from '../services/userService';

// Master list of all tools with route + icon. Section is determined by
// admin settings (getToolSection) at render time, not hardcoded here.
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
  adobeTracker:       { to: '/tools/adobe-tracker',   label: 'Adobe Tracker',     Icon: TrendingUp },
  epsToJpg:        { to: '/tools/eps-to-jpg',         label: 'AI/EPS to JPG',     Icon: FileImage },
  svgVectorizer:   { to: '/tools/svg-vectorizer',      label: 'Magic Layer Pro',   Icon: PenTool },
  iconBuilder:     { to: '/tools/icon-builder',        label: 'Icon Builder Pro',  Icon: Star },
};

// Secondary section entries that bypass the tool-gating config — they
// always show up under "More" regardless of the admin tool toggles.
// Used for non-tool sections like the public Extensions catalog.
const MORE_STATIC = [
  { key: 'extensions', to: '/extensions', label: 'Extensions', Icon: Puzzle },
];

export default function ToolNav() {
  const [othersOpen, setOthersOpen] = useState(false);
  const [othersPos, setOthersPos] = useState(null);
  const othersBtnRef = useRef(null);
  const location = useLocation();

  const { currentUser } = useAuth();
  const { settings } = useSiteSettings();
  // Mobile drawer state lives in context so the header hamburger can
  // toggle it. The header itself stays identical on every page.
  const { collapsed, navOpen, setNavOpen } = useToolNav();

  const admin = isAdmin(currentUser);
  const tools = settings?.tools || {};

  // Build master list from ALL_TOOLS_MAP with admin config
  const allTools = Object.entries(ALL_TOOLS_MAP).map(([key, base]) => {
    const cfg = { ...DEFAULT_TOOLS[key], ...(tools[key] || {}) };
    return { key, ...base, cfg, order: getToolOrder(settings, key), section: getToolSection(settings, key) };
  })
    .sort((a, b) => (a.order !== b.order ? a.order - b.order : 0))
    .filter((it) => admin || (it.cfg.enabled !== false && it.cfg.accessLevel !== 'disabled'));

  // Split by admin's section setting
  const items = allTools.filter((it) => it.section === 'main');
  const othersItems = allTools.filter((it) => it.section === 'others' && it.key !== 'adobeTracker');

  function close() { setNavOpen(false); closeOthers(); }

  function toggleOthers() {
    const el = othersBtnRef.current;
    if (el) {
      const r = el.getBoundingClientRect();
      const vw = typeof window !== 'undefined' ? window.innerWidth : 1000;
      const vh = typeof window !== 'undefined' ? window.innerHeight : 800;
      // Popup is ~272px wide; keep it inside the viewport horizontally.
      const left = Math.min(r.left + r.width + 10, vw - 280);
      // Clamp vertically so the bottom row of tools never falls below the
      // viewport edge when the trigger sits low in the sidebar.
      const POPUP_MAX_H = 360;
      const top = Math.min(r.top, Math.max(8, vh - POPUP_MAX_H - 8));
      setOthersPos({ top, left });
    }
    setOthersOpen((v) => !v);
  }

  function closeOthers() {
    setOthersOpen(false);
    setOthersPos(null);
  }

  return (
    <>
      {/* Mobile overlay — covers everything below the fixed header */}
      {navOpen && (
        <div className="lg:hidden fixed left-0 right-0 top-[56px] bottom-0 bg-black/40 z-40" onClick={close} />
      )}

      <aside
        className={`fixed top-[56px] left-0 h-[calc(100vh-56px)] w-[220px] lg:w-[var(--toolnav-w,220px)] bg-white dark:bg-gray-900 border-r border-gray-100 dark:border-gray-800 z-40 flex flex-col transition-[width,transform] duration-300 ${
          navOpen ? 'translate-x-0' : '-translate-x-full'
        } lg:translate-x-0`}
      >
        {/* Mobile-only drawer head (desktop collapse lives in the header).
            The brand mark lives in the header on every page, so the rail
            never renders a second, mismatched logo. */}
        <div className="lg:hidden h-12 flex items-center justify-between px-4 border-b border-gray-100 dark:border-gray-800 shrink-0">
          <span className="text-[10px] font-bold uppercase tracking-[0.2em] text-gray-400 dark:text-gray-500">Menu</span>
          <button onClick={close} className="p-1 rounded text-gray-400 hover:text-gray-600 dark:hover:text-gray-200 transition-colors" aria-label="Close navigation">
            <X size={16} />
          </button>
        </div>

        <nav className="flex-1 overflow-y-auto py-3">
          <p className={`px-4 mb-2 text-[10px] font-bold uppercase tracking-[0.2em] text-gray-400 dark:text-gray-500 ${collapsed ? 'lg:hidden' : ''}`}>Menu</p>
          {collapsed && <div className="hidden lg:block h-px bg-gray-100 dark:bg-gray-800 mx-2 my-1" />}
          <ul className={`space-y-1 stagger-children ${collapsed ? 'lg:px-1.5 px-2' : 'px-2'}`}>
            {/* Home — kept from the redesign: the old rail had no way
                back to the homepage from tool pages. Styled in the old
                design (light rail, gray text, gray chip). */}
            <li>
              <Link
                to="/"
                onClick={close}
                title={collapsed ? 'Home' : undefined}
                aria-label="Home"
                className={`flex items-center gap-2.5 py-2 rounded-lg text-xs font-semibold transition-all duration-200 ${
                  collapsed ? 'lg:justify-center lg:px-1.5 px-3' : 'px-3'
                } ${
                  location.pathname === '/' || location.pathname === '/welcome'
                    ? 'bg-th-primary text-white shadow-sm'
                    : 'text-gray-600 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-gray-800/70 hover:text-gray-900 dark:hover:text-white'
                }`}
              >
                <span className={`w-7 h-7 rounded-lg flex items-center justify-center shrink-0 ${
                  location.pathname === '/' || location.pathname === '/welcome'
                    ? 'bg-white/20 text-white'
                    : 'bg-gray-100 dark:bg-gray-800 text-gray-500 dark:text-gray-400'
                }`}>
                  <Home size={13} />
                </span>
                <span className={`flex-1 truncate ${collapsed ? 'lg:hidden' : ''}`}>Home</span>
              </Link>
            </li>

            {items.map((it) => (
              <Fragment key={it.key}>
                <ToolLink
                  item={it}
                  location={location}
                  admin={admin}
                  currentUser={currentUser}
                  onNavigate={close}
                  collapsed={collapsed}
                />
                {it.key === 'stockBuilder' && (
                  <li>
                    <button
                      type="button"
                      ref={othersBtnRef}
                      onClick={toggleOthers}
                      aria-expanded={othersOpen}
                      title={collapsed ? 'Others Tools' : undefined}
                      aria-label="Others Tools"
                      className={`flex items-center gap-2.5 py-2 rounded-lg text-xs font-semibold transition-all duration-200 ${
                        collapsed ? 'lg:justify-center lg:px-1.5 px-3' : 'px-3'
                      } ${
                        othersOpen
                          ? 'bg-th-primary text-white shadow-sm'
                          : 'text-gray-600 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-gray-800/70 hover:text-gray-900 dark:hover:text-white'
                      }`}
                    >
                      <span className={`w-7 h-7 rounded-lg flex items-center justify-center shrink-0 ${
                        othersOpen
                          ? 'bg-white/20 text-white'
                          : 'bg-gray-100 dark:bg-gray-800 text-gray-500 dark:text-gray-400'
                      }`}>
                        <LayoutGrid size={13} />
                      </span>
                      <span className={`flex-1 truncate ${collapsed ? 'lg:hidden' : ''}`}>Others Tools</span>
                      <ChevronRight size={12} className={`transition-transform duration-200 ${collapsed ? 'lg:hidden' : ''} ${othersOpen ? 'rotate-90' : ''}`} />
                    </button>
                  </li>
                )}
              </Fragment>
            ))}
          </ul>

          <p className={`mt-5 px-4 mb-2 text-[10px] font-bold uppercase tracking-[0.2em] text-gray-400 dark:text-gray-500 ${collapsed ? 'lg:hidden' : ''}`}>More tools</p>
          {collapsed && <div className="hidden lg:block h-px bg-gray-100 dark:bg-gray-800 mx-2 my-1" />}
          <ul className={`space-y-1 ${collapsed ? 'lg:px-1.5 px-2' : 'px-2'}`}>
            {/* Adobe Tracker lives pinned here (above Tools Guide) instead
                of the Others flyout — unless the admin moved it to the
                main rail via section setting. */}
            {(() => {
              if (getToolSection(settings, 'adobeTracker') === 'main') return null;
              const cfg = { ...DEFAULT_TOOLS.adobeTracker, ...(tools?.adobeTracker || {}) };
              if (!admin && (cfg.enabled === false || cfg.accessLevel === 'disabled')) return null;
              return (
                <li>
                  <ToolLink
                    item={{ key: 'adobeTracker', to: '/tools/adobe-tracker', label: 'Adobe Tracker', Icon: TrendingUp, cfg }}
                    location={location}
                    admin={admin}
                    currentUser={currentUser}
                    onNavigate={close}
                    collapsed={collapsed}
                  />
                </li>
              );
            })()}
            <li>
              <Link
                to="/guide"
                onClick={close}
                title={collapsed ? 'Tools Guide' : undefined}
                aria-label="Tools Guide"
                className={`flex items-center gap-2.5 py-2 rounded-lg text-xs font-semibold transition-all duration-200 ${
                  collapsed ? 'lg:justify-center lg:px-1.5 px-3' : 'px-3'
                } ${location.pathname.startsWith('/guide') ? 'bg-th-primary text-white shadow-sm' : 'text-gray-600 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-gray-800/70 hover:text-gray-900 dark:hover:text-white'}`}
              >
                <span className={`w-7 h-7 rounded-lg flex items-center justify-center shrink-0 ${location.pathname.startsWith('/guide') ? 'bg-white/20 text-white' : 'bg-gray-100 dark:bg-gray-800 text-gray-500 dark:text-gray-400'}`}>
                  <BookOpen size={13} />
                </span>
                <span className={`flex-1 truncate ${collapsed ? 'lg:hidden' : ''}`}>Tools Guide</span>
              </Link>
            </li>
            {MORE_STATIC.map(({ key, to, label, Icon }) => {
              const isActive = location.pathname === to
                || (to !== '/' && location.pathname.startsWith(to));
              return (
                <li key={key}>
                  <Link
                    to={to}
                    onClick={close}
                    title={collapsed ? label : undefined}
                    aria-label={label}
                    className={`flex items-center gap-2.5 py-2 rounded-lg text-xs font-semibold transition-all duration-200 ${
                      collapsed ? 'lg:justify-center lg:px-1.5 px-3' : 'px-3'
                    } ${
                      isActive
                        ? 'bg-th-primary text-white shadow-sm'
                        : 'text-gray-600 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-gray-800/70 hover:text-gray-900 dark:hover:text-white'
                    }`}
                  >
                    <span className={`w-7 h-7 rounded-lg flex items-center justify-center shrink-0 ${
                      isActive
                        ? 'bg-white/20 text-white'
                        : 'bg-gray-100 dark:bg-gray-800 text-gray-500 dark:text-gray-400'
                    }`}>
                      <Icon size={13} />
                    </span>
                    <span className={`flex-1 truncate ${collapsed ? 'lg:hidden' : ''}`}>{label}</span>
                  </Link>
                </li>
              );
            })}
            <li>
              <Link
                to="/events"
                onClick={close}
                title={collapsed ? 'Events' : undefined}
                aria-label="Events"
                className={`flex items-center gap-2.5 py-2 rounded-lg text-xs font-semibold text-gray-600 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-gray-800/70 transition-colors ${
                  collapsed ? 'lg:justify-center lg:px-1.5 px-3' : 'px-3'
                }`}
              >
                <span className="w-7 h-7 rounded-lg flex items-center justify-center shrink-0 bg-gray-100 dark:bg-gray-800 text-gray-500 dark:text-gray-400">
                  <Calendar size={13} />
                </span>
                <span className={collapsed ? 'lg:hidden' : ''}>Events</span>
              </Link>
            </li>
          </ul>
        </nav>

        <div className={`px-3 py-3 border-t border-gray-100 dark:border-gray-800 text-[10px] text-gray-400 dark:text-gray-500 text-center ${
          collapsed ? 'lg:hidden' : ''
        }`}>
          csvtree.pro.bd
        </div>
      </aside>

      {/* Others Tools flyout — grid popup listing the secondary tools.
          Anchored to the sidebar trigger and rendered through a portal so
          it floats above the page content. */}
      {othersOpen && othersPos && createPortal(
        <>
          <PopoverBackdrop onClose={closeOthers} />
          <div
            className="fixed z-50 w-[320px] rounded-2xl bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-700 shadow-2xl max-h-[calc(100vh-16px)] overflow-y-auto"
            style={{ top: othersPos.top, left: othersPos.left }}
            role="menu"
            aria-label="All Tools Collection"
          >
            <div className="px-4 pt-4 pb-2 border-b border-gray-100 dark:border-gray-800">
              <p className="text-sm font-bold text-gray-900 dark:text-white">All Tools Collection</p>
              <p className="text-[11px] text-gray-400 mt-0.5">Select a tool to start creating</p>
            </div>
            <div className="p-2 grid grid-cols-2 gap-1">
              {othersItems.map(({ key, to, label, Icon, cfg }) => {
                  const isActive = location.pathname === to || (to !== '/' && location.pathname.startsWith(to));
                  const access = cfg?.accessLevel || 'free';
                  return (
                    <Link
                      key={key}
                      to={to}
                      onClick={closeOthers}
                      role="menuitem"
                      className={`flex items-center gap-2 px-2.5 py-2 rounded-xl text-[11px] font-semibold transition-colors ${
                        isActive
                          ? 'bg-green-50 dark:bg-green-900/20 text-green-600 dark:text-green-400'
                          : 'text-gray-600 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-gray-800/70 hover:text-gray-900 dark:hover:text-white'
                      }`}
                    >
                      <span className={`w-7 h-7 rounded-lg flex items-center justify-center shrink-0 ${
                        isActive
                          ? 'bg-green-100 dark:bg-green-900/30 text-green-600 dark:text-green-400'
                          : 'bg-gray-100 dark:bg-gray-800 text-gray-500 dark:text-gray-400'
                      }`}>
                        <Icon size={13} />
                      </span>
                      <span className="flex-1 text-left leading-tight truncate">{label}</span>
                      {access === 'premium' && <Crown size={10} className="text-amber-500 shrink-0" />}
                    </Link>
                  );
                })}
            </div>
          </div>
        </>,
        document.body
      )}

    </>
  );
}

// Single tool link row used by both the main "Menu" rail and the
// secondary "More" section. Keeps badge / lock / cost rendering
// identical no matter where the tool lives.
function ToolLink({ item, location, admin, currentUser, onNavigate, collapsed }) {
  const { key, to, label, Icon, cfg, external } = item;
  const access = cfg?.accessLevel || 'free';
  const cost = Number(cfg?.cost) || 0;
  const requireLogin = cfg?.requireLogin !== false;
  const locked = !external && !admin && requireLogin && !currentUser;
  const isActive = !external && (location.pathname === to
    || (to !== '/' && location.pathname.startsWith(to)));
  const linkCls = `group flex items-center gap-2.5 py-2 rounded-lg text-xs font-semibold transition-all duration-200 ${
    collapsed ? 'lg:justify-center lg:px-1.5 px-3' : 'px-3'
  } ${
    isActive
      ? 'bg-th-primary text-white shadow-sm'
      : 'text-gray-600 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-gray-800/70 hover:text-gray-900 dark:hover:text-white'
  }`;
  const inner = (
    <>
      <span className={`w-7 h-7 rounded-lg flex items-center justify-center shrink-0 ${
        isActive
          ? 'bg-white/20 text-white'
          : 'bg-gray-100 dark:bg-gray-800 text-gray-500 dark:text-gray-400 group-hover:text-gray-900 dark:group-hover:text-white'
      }`}>
        <Icon size={13} />
      </span>
      <span className={`flex-1 truncate ${collapsed ? 'lg:hidden' : ''}`}>{label}</span>
      {external && <ExternalLink size={11} className={collapsed ? 'lg:hidden' : ''} aria-label="Opens in new tab" />}
      {cfg?.featured && (
        <Star size={11} className={`${isActive ? 'text-white/90' : 'text-amber-500'} ${collapsed ? 'lg:hidden' : ''}`} aria-label="Featured" />
      )}
      {access === 'premium' && (
        <Crown size={11} className={`${isActive ? 'text-white' : 'text-amber-500'} ${collapsed ? 'lg:hidden' : ''}`} aria-label="Premium" />
      )}
      {locked && (
        <Lock size={11} className={`${isActive ? 'text-white/80' : 'text-gray-400'} ${collapsed ? 'lg:hidden' : ''}`} aria-label="Sign-in required" />
      )}
      {!locked && !external && cost > 0 && access !== 'premium' && (
        <span className={`text-[9px] font-bold px-1.5 py-0.5 rounded ${collapsed ? 'lg:hidden' : ''} ${
          isActive
            ? 'bg-white/20 text-white'
            : 'bg-green-100 dark:bg-green-900/30 text-green-700 dark:text-green-300'
        }`}>
          {cost}cr
        </span>
      )}
    </>
  );
  return (
    <li key={key}>
      {external ? (
        <a href={to} target="_blank" rel="noopener noreferrer" className={linkCls} title={collapsed ? label : undefined} aria-label={label}>
          {inner}
        </a>
      ) : (
        <Link to={to} onClick={onNavigate} className={linkCls} title={collapsed ? label : undefined} aria-label={label}>
          {inner}
        </Link>
      )}
    </li>
  );
}
