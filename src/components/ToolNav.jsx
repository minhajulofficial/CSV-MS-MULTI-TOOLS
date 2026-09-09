// Left rail navigation for the dashboard + all tool pages.
//
// Renders a fixed left sidebar with the active tool list, identical
// to the Topbar dropdown but always visible. Keeps gating in mind:
// disabled tools are hidden from non-admins, premium and login-locked
// tools render a small lock badge.

import React, { Fragment, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Link, useLocation } from 'react-router-dom';
import {
  Sparkles, ImageMinus, ZoomIn, Scissors, FileSymlink, LayoutGrid,
  Palette, Hash, Lock, Crown, Menu, X, Calendar,
  Puzzle, PanelLeftClose, PanelLeftOpen, SquareStack,
  Wand2, Star, ChevronRight, ChevronDown, Link2, BadgeCheck, Grid3x3, Dices, BookOpen, ExternalLink, BarChart3, Eraser,
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { useSiteSettings } from '../contexts/SettingsContext';
import { useToolNav } from '../contexts/ToolNavContext';
import PopoverBackdrop from './popups/PopoverBackdrop';
import ToolGuidePopup from './popups/ToolGuidePopup';
import { isAdmin, DEFAULT_TOOLS, getToolOrder, getUpscalerLink, getStockBuilderLink, getAnalyzerLink } from '../services/userService';

const NAV_ITEMS = [
  { key: 'flowAiPro', to: '/tools/flow-ai-pro', label: 'Flow AI Pro',  Icon: Crown },
  { key: 'generator',  to: '/tools/generator', label: 'Generator',      Icon: Sparkles    },
  { key: 'vectorizer', to: '/tools/vectorizer',  label: 'Vectorizer',         Icon: Scissors    },
  { key: 'bgRemover',  to: '/tools/bg-remover',  label: 'BG Remover',         Icon: ImageMinus  },
  { key: 'stockBuilder', to: '/tools/stock-builder', label: 'Stock Builder', Icon: SquareStack },
  { key: 'promptGenerator', to: '/tools/prompt-generator', label: 'Prompt Generator', Icon: Wand2, children: [
    { key: 'promptGeneratorManual', to: '/tools/prompt-generator', label: 'Manual Engine', Icon: Wand2 },
    { key: 'promptGeneratorAuto', to: '/tools/prompt-generator/auto', label: 'Auto Engine', Icon: Sparkles },
  ] },
  { key: 'photoroomAi', to: '/tools/photoroom-ai', label: 'PhotoRoom AI', Icon: Eraser },
];

// Tools listed under the "More tools" section instead of the main Menu rail.
// Kept as a list so it's trivial to move tools into / out of the secondary
// section later.
const MORE_TOOLS = [];

// Tools inside the "Others Tools" popup (opens from the Menu rail, below
// Stock Builder — like csvnest's "All tools" flyout). These live ONLY in
// the popup and nowhere else in the sidebar.
const OTHERS_TOOLS = [
  { key: 'converter', to: '/tools/converter', label: 'File Converter', Icon: FileSymlink },
  { key: 'palette',   to: '/tools/palette',   label: 'Color Palette',  Icon: Palette     },
  { key: 'ascii',     to: '/tools/ascii',     label: 'ASCII Vision',   Icon: Hash        },
  { key: 'bento',     to: '/tools/bento',     label: 'Bento Builder',  Icon: LayoutGrid  },
  { key: 'usefulLinks', to: '/tools/useful-links', label: 'Useful Links', Icon: Link2 },
  { key: 'aiLabelRemover', to: '/tools/ai-label-remover', label: 'AI Label Remover', Icon: BadgeCheck },
  { key: 'ditherStudio', to: '/tools/dither-studio', label: 'Dither Studio', Icon: Grid3x3 },
  { key: 'halftoneStudio', to: '/tools/halftone-studio', label: 'Halftone Studio', Icon: Dices },
  { key: 'microstockAnalyzer', to: '/tools/analyzer', label: 'TAS Tracker', Icon: BarChart3 },
];

// Secondary section entries that bypass the tool-gating config — they
// always show up under "More" regardless of the admin tool toggles.
// Used for non-tool sections like the public Extensions catalog.
const MORE_STATIC = [
  { key: 'extensions', to: '/extensions', label: 'Extensions', Icon: Puzzle },
];

export default function ToolNav() {
  const [open, setOpen] = useState(false);
  const [othersOpen, setOthersOpen] = useState(false);
  const [othersPos, setOthersPos] = useState(null);
  const [guideOpen, setGuideOpen] = useState(false);
  const othersBtnRef = useRef(null);
  const location = useLocation();
  const { currentUser } = useAuth();
  const { settings } = useSiteSettings();
  const { collapsed, toggle: toggleCollapsed } = useToolNav();

  const admin = isAdmin(currentUser);
  const tools = settings?.tools || {};

  function withCfg(list) {
    return list.map((it) => {
      const cfg = { ...DEFAULT_TOOLS[it.key], ...(tools[it.key] || {}) };
      return { ...it, cfg, order: getToolOrder(settings, it.key) };
    })
      .sort((a, b) => (a.order !== b.order ? a.order - b.order : 0))
      // Hide disabled tools from non-admins; admin always sees everything
      // so they can test gating in production.
      .filter((it) => admin || (it.cfg.enabled !== false && it.cfg.accessLevel !== 'disabled'));
  }

  const items = withCfg(NAV_ITEMS);
  const moreTools = withCfg(MORE_TOOLS);
  // Stock Builder external: main site sudhu link — replace internal position (order preserved via Tools gating order)
  const stockBuilderLink = getStockBuilderLink(settings);
  if (stockBuilderLink.active) {
    const idx = items.findIndex((it) => it.key === 'stockBuilder');
    if (idx !== -1) {
      const cfg = tools['stockBuilder'] || {};
      if (admin || (cfg.enabled !== false && cfg.accessLevel !== 'disabled')) {
        items[idx] = { key: 'stockBuilder', external: true, to: stockBuilderLink.url, label: stockBuilderLink.label, Icon: SquareStack, cfg, order: getToolOrder(settings, 'stockBuilder') };
      }
    }
  }
  // TAS Tracker external
  const analyzerLink = getAnalyzerLink(settings);
  if (analyzerLink.active) {
    const idx = items.findIndex((it) => it.key === 'microstockAnalyzer');
    if (idx !== -1) {
      const cfg = tools['microstockAnalyzer'] || {};
      if (admin || (cfg.enabled !== false && cfg.accessLevel !== 'disabled')) {
        items[idx] = { key: 'microstockAnalyzer', external: true, to: analyzerLink.url, label: analyzerLink.label, Icon: BarChart3, cfg, order: getToolOrder(settings, 'microstockAnalyzer') };
      }
    }
  }
  const upscaler = getUpscalerLink(settings);
  if (upscaler.active) {
    // Position by admin order (header.upscaler.order) — sorted among items instead of fixed after BG Remover
    const upOrder = Number(settings?.header?.upscaler?.order);
    const entry = { key: 'upscaler', external: true, to: upscaler.url, label: upscaler.label, Icon: ZoomIn, order: Number.isFinite(upOrder) ? upOrder : 35 };
    let idx = items.findIndex((it) => (it.order ?? 999) > entry.order);
    if (idx === -1) idx = items.length;
    items.splice(idx, 0, entry);
  }

  function close() { setOpen(false); closeOthers(); }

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
      {/* Mobile hamburger */}
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="lg:hidden fixed top-[14px] left-3 z-50 p-1.5 rounded-lg text-gray-500 hover:text-gray-700 dark:text-gray-400 dark:hover:text-gray-200 bg-white dark:bg-gray-900 shadow-sm border border-gray-100 dark:border-gray-800 transition-colors"
        aria-label="Toggle navigation"
      >
        {open ? <X size={18} /> : <Menu size={18} />}
      </button>

      {/* Mobile overlay */}
      {open && (
        <div className="lg:hidden fixed inset-0 bg-black/40 z-40" onClick={close} />
      )}

      <aside
        className={`fixed top-0 left-0 h-screen w-[220px] lg:w-[var(--toolnav-w,220px)] bg-white dark:bg-gray-900 border-r border-gray-100 dark:border-gray-800 z-40 flex flex-col transition-[width,transform] duration-300 ${
          open ? 'translate-x-0' : '-translate-x-full'
        } lg:translate-x-0`}
      >
        {/* Brand + close (mobile) + collapse (desktop). Mobile always
            shows the full brand because the drawer is full-width when
            open. Desktop hides the wordmark when collapsed and centers
            the sparkle icon. */}
        <div className={`h-[56px] flex items-center border-b border-gray-100 dark:border-gray-800 shrink-0 ${
          collapsed ? 'lg:justify-center lg:px-2 justify-between px-4' : 'justify-between px-4'
        }`}>
          <Link
            to="/"
            onClick={close}
            className="flex items-center gap-2 group"
            title={collapsed ? 'CSV Tree' : undefined}
          >
            <div className="w-8 h-8 rounded-xl bg-gradient-to-br from-green-400 to-emerald-600 text-white flex items-center justify-center shadow-md group-hover:shadow-lg transition-shadow">
              <Sparkles size={16} />
            </div>
            <span className={`text-sm font-extrabold tracking-tight ${collapsed ? 'lg:hidden' : ''}`}>CSV Tree</span>
          </Link>
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={toggleCollapsed}
              className={`hidden lg:flex p-1.5 rounded-lg text-gray-400 hover:text-gray-600 dark:text-gray-500 dark:hover:text-gray-300 hover:bg-gray-50 dark:hover:bg-gray-800/60 transition-colors ${
                collapsed ? 'lg:absolute lg:right-1.5' : ''
              }`}
              title={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
              aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
              aria-expanded={!collapsed}
            >
              {collapsed ? <PanelLeftOpen size={14} /> : <PanelLeftClose size={14} />}
            </button>
            <button onClick={close} className="lg:hidden p-1 rounded text-gray-400 hover:text-gray-600 dark:hover:text-gray-200 transition-colors">
              <X size={16} />
            </button>
          </div>
        </div>

        <nav className="flex-1 overflow-y-auto py-3">
          <p className={`px-4 mb-2 text-[10px] font-bold uppercase tracking-[0.2em] text-gray-400 dark:text-gray-500 ${collapsed ? 'lg:hidden' : ''}`}>Menu</p>
          {collapsed && <div className="hidden lg:block h-px bg-gray-100 dark:bg-gray-800 mx-2 my-1" />}
          <ul className={`space-y-1 stagger-children ${collapsed ? 'lg:px-1.5 px-2' : 'px-2'}`}>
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
                          ? 'bg-green-500 text-white shadow-sm'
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
            {moreTools.map((it) => (
              <ToolLink
                key={it.key}
                item={it}
                location={location}
                admin={admin}
                currentUser={currentUser}
                onNavigate={close}
                collapsed={collapsed}
              />
            ))}
            {/* Tools Guide — always visible, opens the all-tools reference
                popup regardless of the admin tool toggles. */}
            <li>
              <button
                type="button"
                onClick={() => setGuideOpen(true)}
                title={collapsed ? 'Tools Guide' : undefined}
                aria-label="Tools Guide"
                className={`flex items-center gap-2.5 py-2 rounded-lg text-xs font-semibold transition-all duration-200 ${
                  collapsed ? 'lg:justify-center lg:px-1.5 px-3' : 'px-3'
                } text-gray-600 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-gray-800/70 hover:text-gray-900 dark:hover:text-white`}
              >
                <span className="w-7 h-7 rounded-lg flex items-center justify-center shrink-0 bg-gray-100 dark:bg-gray-800 text-gray-500 dark:text-gray-400">
                  <BookOpen size={13} />
                </span>
                <span className={`flex-1 truncate ${collapsed ? 'lg:hidden' : ''}`}>Tools Guide</span>
              </button>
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
                        ? 'bg-green-500 text-white shadow-sm'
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
            className="fixed z-50 w-[272px] rounded-xl bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-700 shadow-xl max-h-[calc(100vh-16px)] overflow-y-auto"
            style={{ top: othersPos.top, left: othersPos.left }}
            role="menu"
            aria-label="Others Tools"
          >
            <div className="px-3 py-2 text-[9px] font-bold uppercase tracking-[0.2em] text-gray-400 dark:text-gray-500 border-b border-gray-100 dark:border-gray-800">
              Others Tools
            </div>
            <div className="grid grid-cols-2 gap-1 p-2">
              {OTHERS_TOOLS.map(({ key, to, label, Icon }) => {
                const isActive = location.pathname === to
                  || (to !== '/' && location.pathname.startsWith(to));
                return (
                  <Link
                    key={key}
                    to={to}
                    onClick={closeOthers}
                    role="menuitem"
                    className={`flex flex-col items-center gap-1.5 px-2 py-3 rounded-lg text-center transition-colors ${
                      isActive
                        ? 'bg-green-50 dark:bg-green-900/20 text-green-600 dark:text-green-400'
                        : 'text-gray-600 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-gray-800/70 hover:text-gray-900 dark:hover:text-white'
                    }`}
                  >
                    <span className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${
                      isActive
                        ? 'bg-green-100 dark:bg-green-900/30 text-green-600 dark:text-green-400'
                        : 'bg-gray-100 dark:bg-gray-800 text-gray-500 dark:text-gray-400'
                    }`}>
                      <Icon size={14} />
                    </span>
                    <span className="text-[10px] font-bold leading-tight">{label}</span>
                  </Link>
                );
              })}
            </div>
          </div>
        </>,
        document.body
      )}

      {guideOpen && (
        <ToolGuidePopup onClose={() => setGuideOpen(false)} />
      )}
    </>
  );
}

// Single tool link row used by both the main "Menu" rail and the
// secondary "More" section. Keeps badge / lock / cost rendering
// identical no matter where the tool lives.
function ToolLink({ item, location, admin, currentUser, onNavigate, collapsed }) {
  const { key, to, label, Icon, cfg, external, children } = item;
  const [expanded, setExpanded] = useState(false);
  const access = cfg?.accessLevel || 'free';
  const cost = Number(cfg?.cost) || 0;
  const requireLogin = cfg?.requireLogin !== false;
  const locked = !external && !admin && requireLogin && !currentUser;
  const isActive = !external && (location.pathname === to
    || (to !== '/' && location.pathname.startsWith(to)));
  const hasChildren = children && children.length > 0;
  const isParentActive = hasChildren && children.some((c) => location.pathname === c.to || location.pathname.startsWith(c.to));

  if (hasChildren) {
    return (
      <li key={key}>
        <div className="flex items-center">
          <button
            type="button"
            onClick={() => setExpanded(!expanded)}
            className={`flex-1 group flex items-center gap-2.5 py-2 rounded-lg text-xs font-semibold transition-all duration-200 ${
              collapsed ? 'lg:justify-center lg:px-1.5 px-3' : 'px-3'
            } ${
              isParentActive
                ? 'bg-green-500 text-white shadow-sm'
                : 'text-gray-600 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-gray-800/70 hover:text-gray-900 dark:hover:text-white'
            }`}
          >
            <span className={`w-7 h-7 rounded-lg flex items-center justify-center shrink-0 ${
              isParentActive
                ? 'bg-white/20 text-white'
                : 'bg-gray-100 dark:bg-gray-800 text-gray-500 dark:text-gray-400 group-hover:text-gray-900 dark:group-hover:text-white'
            }`}>
              <Icon size={13} />
            </span>
            <span className={`flex-1 truncate text-left ${collapsed ? 'lg:hidden' : ''}`}>{label}</span>
            {!collapsed && (
              <ChevronDown size={11} className={`transition-transform ${expanded ? 'rotate-180' : ''}`} />
            )}
          </button>
        </div>
        {expanded && !collapsed && (
          <ul className="ml-6 mt-0.5 space-y-0.5">
            {children.map((child) => {
              const childActive = location.pathname === child.to || location.pathname.startsWith(child.to);
              return (
                <li key={child.key}>
                  <Link
                    to={child.to}
                    onClick={onNavigate}
                    className={`flex items-center gap-2 py-1.5 px-3 rounded-lg text-[11px] font-semibold transition-colors ${
                      childActive
                        ? 'bg-green-100 dark:bg-green-900/30 text-green-700 dark:text-green-300'
                        : 'text-gray-500 dark:text-gray-400 hover:bg-gray-50 dark:hover:bg-gray-800/50 hover:text-gray-700 dark:hover:text-gray-200'
                    }`}
                  >
                    <child.Icon size={11} />
                    <span>{child.label}</span>
                  </Link>
                </li>
              );
            })}
          </ul>
        )}
      </li>
    );
  }

  const linkCls = `group flex items-center gap-2.5 py-2 rounded-lg text-xs font-semibold transition-all duration-200 ${
    collapsed ? 'lg:justify-center lg:px-1.5 px-3' : 'px-3'
  } ${
    isActive
      ? 'bg-green-500 text-white shadow-sm'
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
