// Left rail navigation for the dashboard + all tool pages.
//
// Renders a fixed left sidebar with the active tool list, identical
// to the Topbar dropdown but always visible. Keeps gating in mind:
// disabled tools are hidden from non-admins, premium and login-locked
// tools render a small lock badge.

import React, { useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import {
  Sparkles, ImageMinus, ZoomIn, Scissors, FileSymlink, LayoutGrid,
  Palette, Hash, BarChart3, Lock, Crown, Menu, X, Coins, Calendar,
  Moon, Sun, Puzzle, LineChart, PanelLeftClose, PanelLeftOpen, SquareStack,
  Wand2, Star, Droplets,
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { useTheme } from '../contexts/ThemeContext';
import { useSiteSettings } from '../contexts/SettingsContext';
import { useToolNav } from '../contexts/ToolNavContext';
import { isAdmin, DEFAULT_TOOLS, getToolOrder } from '../services/userService';

const NAV_ITEMS = [
  { key: 'generator',  to: '/',                  label: 'Generator',          Icon: Sparkles    },
  { key: 'vectorizer', to: '/tools/vectorizer',  label: 'Vectorizer',         Icon: Scissors    },
  { key: 'colorVectorizer', to: '/tools/color-vectorizer', label: 'Color Vectorizer', Icon: Droplets },
  { key: 'bgRemover',  to: '/tools/bg-remover',  label: 'BG Remover',         Icon: ImageMinus  },
  { key: 'upscaler',   to: '/tools/upscaler',    label: 'Image Upscaler',     Icon: ZoomIn      },
  { key: 'converter',  to: '/tools/converter',   label: 'File Converter',     Icon: FileSymlink },
  { key: 'bento',      to: '/tools/bento',       label: 'Bento Builder',      Icon: LayoutGrid  },
  { key: 'palette',    to: '/tools/palette',     label: 'Color Palette',      Icon: Palette     },
  { key: 'ascii',      to: '/tools/ascii',       label: 'ASCII Vision',       Icon: Hash        },
  { key: 'stockBuilder', to: '/tools/stock-builder', label: 'Stock Builder', Icon: SquareStack },
  { key: 'promptGenerator', to: '/tools/prompt-generator', label: 'Prompt Generator', Icon: Wand2 },
];

// Tools listed under the "More" section instead of the main Menu rail.
// Currently only Microstock Analyzer — kept as a list so it's trivial to
// move other tools into / out of the secondary section later.
const MORE_TOOLS = [
  { key: 'analyzer', to: '/tools/analyzer', label: 'Microstock Analyzer', Icon: BarChart3 },
];

// Secondary section entries that bypass the tool-gating config — they
// always show up under "More" regardless of the admin tool toggles.
// Used for non-tool sections like the public Extensions catalog.
const MORE_STATIC = [
  { key: 'extensions', to: '/extensions', label: 'Extensions', Icon: Puzzle },
];

export default function ToolNav() {
  const [open, setOpen] = useState(false);
  const location = useLocation();
  const { currentUser, userDoc } = useAuth();
  const { isDark, toggleTheme } = useTheme();
  const { settings } = useSiteSettings();
  const { collapsed, toggle: toggleCollapsed } = useToolNav();

  const admin = isAdmin(currentUser);
  const tools = settings?.tools || {};
  const credits = userDoc?.credits ?? 0;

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

  function close() { setOpen(false); }

  return (
    <>
      {/* Mobile hamburger */}
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="lg:hidden fixed top-[14px] left-3 z-50 p-1.5 rounded-lg text-gray-500 hover:text-gray-700 dark:text-gray-400 dark:hover:text-gray-200 bg-white/95 dark:bg-gray-900/95 shadow-sm border border-gray-100 dark:border-gray-800 backdrop-blur transition-colors"
        aria-label="Toggle navigation"
      >
        {open ? <X size={18} /> : <Menu size={18} />}
      </button>

      {/* Mobile overlay */}
      {open && (
        <div className="lg:hidden fixed inset-0 bg-black/40 z-40 backdrop-blur-sm" onClick={close} />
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
          </ul>

          <p className={`mt-5 px-4 mb-2 text-[10px] font-bold uppercase tracking-[0.2em] text-gray-400 dark:text-gray-500 ${collapsed ? 'lg:hidden' : ''}`}>More</p>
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
            {currentUser && (
              <li>
                <Link
                  to="/credits"
                  onClick={close}
                  title={collapsed ? `Credits (${credits})` : undefined}
                  aria-label="Credits"
                  className={`flex items-center gap-2.5 py-2 rounded-lg text-xs font-semibold text-gray-600 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-gray-800/70 transition-colors ${
                    collapsed ? 'lg:justify-center lg:px-1.5 px-3' : 'px-3'
                  }`}
                >
                  <span className="w-7 h-7 rounded-lg flex items-center justify-center shrink-0 bg-green-100 dark:bg-green-900/30 text-green-600 dark:text-green-400">
                    <Coins size={13} />
                  </span>
                  <span className={`flex-1 ${collapsed ? 'lg:hidden' : ''}`}>Credits</span>
                  <span className={`text-[10px] tabular-nums font-bold text-green-600 dark:text-green-400 ${collapsed ? 'lg:hidden' : ''}`}>{credits}</span>
                </Link>
              </li>
            )}
            {currentUser && (
              <li>
                <Link
                  to="/reports"
                  onClick={close}
                  title={collapsed ? 'My reports' : undefined}
                  aria-label="My reports"
                  className={`flex items-center gap-2.5 py-2 rounded-lg text-xs font-semibold transition-all duration-200 ${
                    collapsed ? 'lg:justify-center lg:px-1.5 px-3' : 'px-3'
                  } ${
                    location.pathname === '/reports'
                      ? 'bg-green-500 text-white shadow-sm'
                      : 'text-gray-600 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-gray-800/70 hover:text-gray-900 dark:hover:text-white'
                  }`}
                >
                  <span className={`w-7 h-7 rounded-lg flex items-center justify-center shrink-0 ${
                    location.pathname === '/reports'
                      ? 'bg-white/20 text-white'
                      : 'bg-indigo-100 dark:bg-indigo-900/30 text-indigo-600 dark:text-indigo-400'
                  }`}>
                    <LineChart size={13} />
                  </span>
                  <span className={`flex-1 ${collapsed ? 'lg:hidden' : ''}`}>My reports</span>
                </Link>
              </li>
            )}
            {/* Theme toggle. Mirrors the Sun/Moon button in the topbar but
                lives here too so it's discoverable in the More menu — same
                ThemeContext, so flipping either one updates everything. */}
            <li>
              <button
                type="button"
                onClick={toggleTheme}
                aria-pressed={isDark}
                aria-label={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
                title={collapsed ? (isDark ? 'Light mode' : 'Dark mode') : undefined}
                className={`w-full flex items-center gap-2.5 py-2 rounded-lg text-xs font-semibold text-gray-600 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-gray-800/70 transition-colors ${
                  collapsed ? 'lg:justify-center lg:px-1.5 px-3' : 'px-3'
                }`}
              >
                <span className={`w-7 h-7 rounded-lg flex items-center justify-center shrink-0 ${
                  isDark
                    ? 'bg-amber-100 dark:bg-amber-900/30 text-amber-600 dark:text-amber-400'
                    : 'bg-indigo-100 dark:bg-indigo-900/30 text-indigo-600 dark:text-indigo-400'
                }`}>
                  {isDark ? <Sun size={13} /> : <Moon size={13} />}
                </span>
                <span className={`flex-1 text-left ${collapsed ? 'lg:hidden' : ''}`}>{isDark ? 'Light mode' : 'Dark mode'}</span>
                <span className={`relative inline-flex h-4 w-7 shrink-0 items-center rounded-full transition-colors ${collapsed ? 'lg:hidden' : ''} ${
                  isDark ? 'bg-green-500' : 'bg-gray-300 dark:bg-gray-700'
                }`}>
                  <span className={`inline-block h-3 w-3 transform rounded-full bg-white shadow transition-transform ${
                    isDark ? 'translate-x-3.5' : 'translate-x-0.5'
                  }`} />
                </span>
              </button>
            </li>
          </ul>
        </nav>

        <div className={`px-3 py-3 border-t border-gray-100 dark:border-gray-800 text-[10px] text-gray-400 dark:text-gray-500 text-center ${
          collapsed ? 'lg:hidden' : ''
        }`}>
          csvtree.pro.bd
        </div>
      </aside>
    </>
  );
}

// Single tool link row used by both the main "Menu" rail and the
// secondary "More" section. Keeps badge / lock / cost rendering
// identical no matter where the tool lives.
function ToolLink({ item, location, admin, currentUser, onNavigate, collapsed }) {
  const { key, to, label, Icon, cfg } = item;
  const access = cfg.accessLevel || 'free';
  const cost = Number(cfg.cost) || 0;
  const requireLogin = cfg.requireLogin !== false;
  const locked = !admin && requireLogin && !currentUser;
  const isActive = location.pathname === to
    || (to !== '/' && location.pathname.startsWith(to));
  return (
    <li key={key}>
      <Link
        to={to}
        onClick={onNavigate}
        title={collapsed ? label : undefined}
        aria-label={label}
        className={`group flex items-center gap-2.5 py-2 rounded-lg text-xs font-semibold transition-all duration-200 ${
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
            : 'bg-gray-100 dark:bg-gray-800 text-gray-500 dark:text-gray-400 group-hover:text-gray-900 dark:group-hover:text-white'
        }`}>
          <Icon size={13} />
        </span>
        <span className={`flex-1 truncate ${collapsed ? 'lg:hidden' : ''}`}>{label}</span>
        {cfg.featured && (
          <Star size={11} className={`${isActive ? 'text-white/90' : 'text-amber-500'} ${collapsed ? 'lg:hidden' : ''}`} aria-label="Featured" />
        )}
        {access === 'premium' && (
          <Crown size={11} className={`${isActive ? 'text-white' : 'text-amber-500'} ${collapsed ? 'lg:hidden' : ''}`} aria-label="Premium" />
        )}
        {locked && (
          <Lock size={11} className={`${isActive ? 'text-white/80' : 'text-gray-400'} ${collapsed ? 'lg:hidden' : ''}`} aria-label="Sign-in required" />
        )}
        {!locked && cost > 0 && access !== 'premium' && (
          <span className={`text-[9px] font-bold px-1.5 py-0.5 rounded ${collapsed ? 'lg:hidden' : ''} ${
            isActive
              ? 'bg-white/20 text-white'
              : 'bg-green-100 dark:bg-green-900/30 text-green-700 dark:text-green-300'
          }`}>
            {cost}cr
          </span>
        )}
      </Link>
    </li>
  );
}
