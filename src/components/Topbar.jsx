import React, { useState, useMemo } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  Bell, Code2, Settings, Moon, Sun, LogOut, Shield, History,
  PanelLeftClose, PanelLeft, RefreshCw, CircleDot, Coins, CreditCard, DollarSign,
  Code, BookOpen, Sparkles, ImageMinus, ZoomIn, LayoutGrid, Palette, Hash, Calendar,   ChevronDown, FileSymlink, Scissors, SquareStack, Wand2, Star, Link2, BadgeCheck, Grid3x3, Dices, ExternalLink, Puzzle, Eraser, Crown, BarChart3, Menu, X, Search, PenTool, Shapes,
  Aperture, Box, Clapperboard, FileStack, FileText, Film, Grid2x2, Layers, Map as MapIcon, Tags, Video as VideoIcon, Drama,
} from 'lucide-react';
import { Discord as DiscordIcon } from './icons/SocialIcons';
import { useAuth } from '../contexts/AuthContext';
import { useTheme } from '../contexts/ThemeContext';
import { useSiteSettings } from '../contexts/SettingsContext';
import { useToolNav } from '../contexts/ToolNavContext';
import { getToolOrder } from '../services/userService';
import { subscribeNavOthersTools } from '../services/navOthersToolsService';
import { ALL_TOOLS_MAP } from './ToolNav';
import SiteBrand from './SiteBrand';
import NotificationPopup, { useUnreadNotifications } from './popups/NotificationPopup';
import DeveloperBioPopup from './popups/DeveloperBioPopup';
import TutorialModal from './popups/TutorialModal';
import PopoverBackdrop from './popups/PopoverBackdrop';
import { TrialNavButton, TrialClaimModal } from './TrialRedeemEntries';

export default function Topbar({
  sidebarCollapsed,
  onToggleSidebar,
  hideSidebarToggle = false,
  withToolNav = false,
  // Homepage upgrade: translucent glass header (demo). Opt-in per page so
  // every other surface keeps the solid header; nav/auth/theme behaviour
  // is identical either way.
  glass = false,
}) {
  const { currentUser, userDoc, loading: authLoading, logout, isAdminUser } = useAuth();
  const { isDark, toggleTheme } = useTheme();
  const { settings } = useSiteSettings();
  // Tool-rail controls (only used when `withToolNav`). The header itself
  // renders identically on every page — logo always present.
  const { collapsed: navCollapsed, toggle: toggleNav, navOpen, setNavOpen } = useToolNav();
  const [profileOpen, setProfileOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [devOpen, setDevOpen] = useState(false);
  const [tutOpen, setTutOpen] = useState(false);
  const [trialModalOpen, setTrialModalOpen] = useState(false);
  const { unread } = useUnreadNotifications();

  const admin = !!isAdminUser;
  const credits = userDoc?.credits ?? 0;
  // While the user doc is still loading, plan/credits are unknown —
  // rendering 'free'/0 here used to flash a wrong FREE badge that then
  // flipped to PRO when the doc arrived. Show a neutral placeholder
  // instead (same rule as the tool gate's `loading` state).
  const docLoading = !!authLoading || (!!currentUser && !userDoc);
  const planLabel = docLoading ? null : (userDoc?.plan || 'free');
  const header = settings?.header || {};
  const dev = settings?.developer || {};
  const tut = settings?.tutorial || {};

  async function handleLogout() {
    setProfileOpen(false);
    await logout();
  }

  return (
    <>
      <header className={`fixed top-0 left-0 right-0 h-[56px] z-30 flex items-center justify-between px-4 border-b ${glass
        ? 'bg-white/80 dark:bg-gray-900/80 backdrop-blur-md border-gray-100/70 dark:border-gray-800/70'
        : 'bg-white dark:bg-gray-900 border-gray-100 dark:border-gray-800'}`}>
        <div className="flex items-center gap-2">
          {withToolNav && (
            <button
              type="button"
              onClick={() => setNavOpen(!navOpen)}
              className="lg:hidden p-1.5 rounded-lg text-gray-500 hover:text-gray-700 dark:text-gray-400 dark:hover:text-gray-200 transition-colors"
              title={navOpen ? 'Close navigation' : 'Open navigation'}
              aria-label={navOpen ? 'Close navigation' : 'Open navigation'}
              aria-expanded={navOpen}
            >
              {navOpen ? <X size={18} /> : <Menu size={18} />}
            </button>
          )}
          <SiteBrand />
          {withToolNav && (
            <button
              type="button"
              onClick={toggleNav}
              className="hidden lg:flex p-1.5 rounded-lg text-gray-400 hover:text-gray-600 dark:hover:text-gray-300 transition-colors"
              title={navCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
              aria-label={navCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
              aria-expanded={!navCollapsed}
            >
              {navCollapsed ? <PanelLeft size={16} /> : <PanelLeftClose size={16} />}
            </button>
          )}
          {currentUser && !hideSidebarToggle && (
            <button onClick={onToggleSidebar} className="hidden lg:flex p-1.5 rounded-lg text-gray-400 hover:text-gray-600 dark:hover:text-gray-300 transition-colors" title="Toggle sidebar">
              {sidebarCollapsed ? <PanelLeft size={16} /> : <PanelLeftClose size={16} />}
            </button>
          )}
          {currentUser && (
            <button className="hidden lg:flex p-1.5 rounded-lg text-gray-400 hover:text-gray-600 dark:hover:text-gray-300 transition-colors" title="Refresh" onClick={() => window.location.reload()}>
              <RefreshCw size={14} />
            </button>
          )}
        </div>

        <nav className="hidden md:flex items-center gap-4 ml-6">
          {header.showGeneratorLink !== false && (
            (() => {
              const genUrl = header.generatorUrl || '/tools/generator';
              const linkCls = 'text-xs font-semibold text-gray-500 dark:text-gray-400 hover:text-th-primary uppercase tracking-wider transition-colors flex items-center gap-1';
              return genUrl.startsWith('/')
                ? <Link key="generator" to={genUrl} className={linkCls}><Sparkles size={11} /> Generator</Link>
                : <a key="generator" href={genUrl} target="_blank" rel="noopener noreferrer" className={linkCls}><Sparkles size={11} /> Generator</a>;
            })()
          )}
          {header.showToolsDropdown !== false && <ToolsDropdown />}
          {header.showEventsLink !== false && (
            (() => {
              const evUrl = header.eventsUrl || '/events';
              const linkCls = 'text-xs font-semibold text-gray-500 dark:text-gray-400 hover:text-th-primary uppercase tracking-wider transition-colors flex items-center gap-1';
              return evUrl.startsWith('/')
                ? <Link key="events" to={evUrl} className={linkCls}><Calendar size={11} /> Events</Link>
                : <a key="events" href={evUrl} target="_blank" rel="noopener noreferrer" className={linkCls}><Calendar size={11} /> Events</a>;
            })()
          )}
          {header.showPricingLink !== false && (
            (() => {
              const prUrl = header.pricingUrl || '/pricing';
              const linkCls = 'text-xs font-semibold text-gray-500 dark:text-gray-400 hover:text-th-primary uppercase tracking-wider transition-colors';
              return prUrl.startsWith('/')
                ? <Link key="pricing" to={prUrl} className={linkCls}>Pricing</Link>
                : <a key="pricing" href={prUrl} target="_blank" rel="noopener noreferrer" className={linkCls}>Pricing</a>;
            })()
          )}
          {/* Free-trial entry: self-gating, renders only for signed-in
              users the server reports as trial-eligible (new users);
              claimed / ever-Pro / admin / signed-out see nothing. */}
          <TrialNavButton variant="nav" />
          {header.showDiscordLink !== false && header.discordUrl && (
            <a
              href={header.discordUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="text-xs font-semibold text-gray-500 dark:text-gray-400 hover:text-indigo-500 uppercase tracking-wider transition-colors flex items-center gap-1"
            >
              <DiscordIcon size={12} /> Discord
            </a>
          )}
          {Array.isArray(header.navLinks) && header.navLinks
            .filter((l) => l && l.enabled !== false && String(l.label || '').trim() && String(l.href || '').trim())
            .map((l) => {
              const href = String(l.href).trim();
              const linkCls = 'text-xs font-semibold text-gray-500 dark:text-gray-400 hover:text-th-primary uppercase tracking-wider transition-colors';
              return href.startsWith('/')
                ? <Link key={l.id || href} to={href} className={linkCls}>{l.label}</Link>
                : <a key={l.id || href} href={href} target="_blank" rel="noopener noreferrer" className={linkCls}>{l.label}</a>;
            })}
        </nav>

        <div className="flex items-center gap-1.5">
          <TopbarSearch admin={admin} tools={settings?.tools || {}} />
          {currentUser && (
            <>
              {header.showCreditsBadge !== false && (
                <Link to="/credits" title={docLoading ? 'Loading credits…' : `${credits} credits`}
                  className="hidden sm:flex items-center gap-1.5 px-2.5 py-1.5 rounded-full bg-th-soft text-th-primary hover:opacity-80 transition-colors">
                  <Coins size={13} />
                  <span className="text-xs font-bold">{docLoading ? '…' : credits}</span>
                </Link>
              )}

              {/* Notifications */}
              {header.showNotifications !== false && (
                <div className="relative">
                  <button
                    onClick={() => { setNotifOpen((v) => !v); setDevOpen(false); }}
                    className={`relative p-2 rounded-lg transition-colors ${notifOpen ? 'bg-th-soft text-th-primary' : 'text-gray-400 hover:text-gray-600 dark:hover:text-gray-300'}`}
                    title="Notifications"
                  >
                    <Bell size={16} />
                    {unread > 0 && (
                      <span className="absolute top-1 right-1 min-w-[14px] h-[14px] px-1 rounded-full bg-red-500 text-white text-[9px] font-bold flex items-center justify-center">
                        {unread > 9 ? '9+' : unread}
                      </span>
                    )}
                  </button>
                  {notifOpen && <NotificationPopup onClose={() => setNotifOpen(false)} />}
                </div>
              )}

              {/* Developer bio */}
              {header.showDeveloperBio !== false && dev?.enabled !== false && (
                <div className="relative">
                  <button
                    onClick={() => { setDevOpen((v) => !v); setNotifOpen(false); }}
                    className={`p-2 rounded-lg transition-colors ${devOpen ? 'bg-th-soft text-th-primary' : 'text-gray-400 hover:text-gray-600 dark:hover:text-gray-300'}`}
                    title="Meet the developer"
                  >
                    <Code size={16} />
                  </button>
                  {devOpen && <DeveloperBioPopup onClose={() => setDevOpen(false)} />}
                </div>
              )}

              {/* Tutorial */}
              {header.showTutorial !== false && tut?.enabled !== false && (
                <button
                  onClick={() => setTutOpen(true)}
                  className="p-2 rounded-lg text-gray-400 hover:text-gray-600 dark:hover:text-gray-300 transition-colors"
                  title="Tutorial"
                >
                  <BookOpen size={16} />
                </button>
              )}

              {/* Source code (admin-editable) */}
              {header.showSourceIcon !== false && header.sourceUrl && (
                <a
                  href={header.sourceUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="p-2 rounded-lg text-gray-400 hover:text-gray-600 dark:hover:text-gray-300 transition-colors hidden sm:inline-flex"
                  title={header.sourceLabel || 'Source code'}
                >
                  <Code2 size={16} />
                </a>
              )}

              {/* Status indicator (admin-editable) */}
              {header.showStatusIcon !== false && (
                <span
                  className="p-2 rounded-lg text-th-primary hidden md:inline-flex"
                  title={header.statusLabel || 'All systems healthy'}
                >
                  <CircleDot size={16} />
                </span>
              )}

            </>
          )}
          {header.showThemeToggle !== false && (
            <button onClick={toggleTheme} className="p-2 rounded-lg text-gray-400 hover:text-gray-600 dark:hover:text-gray-300 transition-colors" title="Toggle theme">
              {isDark ? <Sun size={16} /> : <Moon size={16} />}
            </button>
          )}

          {currentUser ? (
            <div className="relative ml-1">
              <button onClick={() => setProfileOpen(!profileOpen)}
                className="w-8 h-8 rounded-full bg-th-primary flex items-center justify-center cursor-pointer hover:opacity-90 transition-all">
                {currentUser.photoURL ? (
                  <img src={currentUser.photoURL} alt="" className="w-8 h-8 rounded-full object-cover" />
                ) : (
                  <span className="text-[10px] font-bold text-white">
                    {(currentUser.displayName || currentUser.email || 'U').charAt(0).toUpperCase()}
                  </span>
                )}
              </button>
              {profileOpen && (
                <>
                  <PopoverBackdrop onClose={() => setProfileOpen(false)} />
                  <div className="absolute right-0 top-full mt-2 w-56 rounded-xl shadow-2xl bg-white dark:bg-gray-900 border border-gray-100 dark:border-gray-800 py-1 z-50">
                    <div className="px-4 py-3 border-b border-gray-100 dark:border-gray-800">
                      <p className="text-sm font-semibold text-gray-900 dark:text-white truncate">{currentUser.displayName || 'User'}</p>
                      <p className="text-xs text-gray-500 truncate">{currentUser.email}</p>
                      <div className="flex items-center gap-1.5 mt-1.5">
                        {admin && <span className="text-[9px] px-1.5 py-0.5 rounded bg-th-soft text-th-primary font-bold uppercase">Admin</span>}
                        <span className={`text-[9px] px-1.5 py-0.5 rounded font-bold uppercase ${
                          docLoading || planLabel === 'free' ? 'bg-gray-100 dark:bg-gray-800 text-gray-600 dark:text-gray-300'
                          : 'bg-th-soft text-th-primary'
                        }`}>
                          {docLoading ? '…' : (<>
                            {planLabel}
                            {planLabel !== 'free' && userDoc.planExpiresAt && (
                              <span className="ml-1 normal-case font-normal">
                                · expires {new Date(userDoc.planExpiresAt).toLocaleDateString()}
                              </span>
                            )}
                            {planLabel !== 'free' && !userDoc.planExpiresAt && (
                              <span className="ml-1 normal-case font-normal">· no expiry</span>
                            )}
                          </>)}
                        </span>
                        <span className="text-[9px] px-1.5 py-0.5 rounded bg-yellow-100 dark:bg-yellow-900/30 text-yellow-600 dark:text-yellow-400 font-bold uppercase flex items-center gap-1"><Coins size={9}/> {docLoading ? '…' : credits}</span>
                      </div>
                    </div>
                    {/* Same eligible-only trial entry for small screens,
                        where the top nav links are hidden. */}
                    <TrialNavButton variant="menu" onOpen={() => { setProfileOpen(false); setTrialModalOpen(true); }} />
                    <Link to="/credits" onClick={() => setProfileOpen(false)} className="flex items-center gap-2 px-4 py-2 text-sm text-gray-600 dark:text-gray-400 hover:bg-gray-50 dark:hover:bg-gray-800 transition-colors">
                      <CreditCard size={13} /> Credits
                    </Link>
                    <Link to="/reports" onClick={() => setProfileOpen(false)} className="flex items-center gap-2 px-4 py-2 text-sm text-gray-600 dark:text-gray-400 hover:bg-gray-50 dark:hover:bg-gray-800 transition-colors">
                      <History size={13} /> My reports
                    </Link>
                    <Link to="/pricing" onClick={() => setProfileOpen(false)} className="flex items-center gap-2 px-4 py-2 text-sm text-gray-600 dark:text-gray-400 hover:bg-gray-50 dark:hover:bg-gray-800 transition-colors">
                      <DollarSign size={13} /> Pricing
                    </Link>
                    <Link to="/dashboard/subscription" onClick={() => setProfileOpen(false)} className="flex items-center gap-2 px-4 py-2 text-sm text-gray-600 dark:text-gray-400 hover:bg-gray-50 dark:hover:bg-gray-800 transition-colors">
                      <DollarSign size={13} /> Subscription
                    </Link>
                    <Link to="/api" onClick={() => setProfileOpen(false)} className="flex items-center gap-2 px-4 py-2 text-sm text-gray-600 dark:text-gray-400 hover:bg-gray-50 dark:hover:bg-gray-800 transition-colors">
                      <Settings size={13} /> API Hub
                    </Link>
                    <Link to="/history" onClick={() => setProfileOpen(false)} className="flex items-center gap-2 px-4 py-2 text-sm text-gray-600 dark:text-gray-400 hover:bg-gray-50 dark:hover:bg-gray-800 transition-colors">
                      <History size={13} /> History
                    </Link>
                    {admin && (
                      <Link to="/admin" onClick={() => setProfileOpen(false)} className="flex items-center gap-2 px-4 py-2 text-sm text-th-primary hover:bg-gray-50 dark:hover:bg-gray-800 transition-colors">
                        <Shield size={13} /> Admin Panel
                      </Link>
                    )}
                    <div className="border-t border-gray-100 dark:border-gray-800 mt-1">
                      <button onClick={handleLogout} className="w-full flex items-center gap-2 px-4 py-2 text-sm text-red-500 hover:bg-gray-50 dark:hover:bg-gray-800 transition-colors">
                        <LogOut size={13} /> Sign Out
                      </button>
                    </div>
                  </div>
                </>
              )}
            </div>
          ) : (
            <Link to="/login"
              className="ml-2 px-4 py-2 rounded-full text-sm font-bold text-white bg-th-primary hover:opacity-90 uppercase tracking-wider transition-all">
              Sign In
            </Link>
          )}
        </div>
      </header>

      {tutOpen && <TutorialModal onClose={() => setTutOpen(false)} />}
      {/* Claim modal for the profile-menu trial entry (the button
          unmounts when the menu closes, so it cannot host this). */}
      {trialModalOpen && (
        <TrialClaimModal
          onClose={() => setTrialModalOpen(false)}
          onClaimError={() => setTrialModalOpen(false)}
        />
      )}
    </>
  );
}

// Topbar search (redesign round 1): filters the tool list (ToolNav's
// ALL_TOOLS_MAP, so search and the sidebar can never disagree on routes)
// plus key pages, and navigates on select. Client-side only; disabled
// tools stay hidden from non-admins, same rule as the nav. No new
// dependency, no server call.
const SEARCH_PAGES = [
  { key: 'generator', to: '/tools/generator', label: 'Metadata Generator' },
  { key: 'tools', to: '/tools', label: 'All Tools' },
  { key: 'pricing', to: '/pricing', label: 'Pricing' },
  { key: 'admin', to: '/admin', label: 'Admin Panel' },
  { key: 'api', to: '/api', label: 'API Hub' },
  { key: 'history', to: '/history', label: 'History' },
];

function TopbarSearch({ admin, tools }) {
  const navigate = useNavigate();
  const [query, setQuery] = useState('');
  const [open, setOpen] = useState(false);

  const results = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (q.length < 2) return [];
    const toolResults = Object.entries(ALL_TOOLS_MAP)
      .filter(([key, t]) => {
        const cfg = tools?.[key] || {};
        if (!admin && (cfg.enabled === false || cfg.accessLevel === 'disabled')) return false;
        return t.label.toLowerCase().includes(q);
      })
      .map(([key, t]) => ({ key, to: t.to, label: t.label }));
    const pageResults = SEARCH_PAGES.filter(
      (p) => p.label.toLowerCase().includes(q) && (p.key !== 'admin' || admin),
    );
    return [...toolResults, ...pageResults].slice(0, 8);
  }, [query, admin, tools]);

  function go(to) {
    setQuery('');
    setOpen(false);
    navigate(to);
  }

  return (
    <div className="hidden lg:block relative">
      <div className="flex items-center gap-2 px-3 py-1.5 rounded-full bg-gray-100 dark:bg-gray-800 focus-within:ring-2 focus-within:ring-[var(--th-ring)] transition-shadow">
        <Search size={14} className="text-gray-400 shrink-0" />
        <input
          value={query}
          onChange={(e) => { setQuery(e.target.value); setOpen(true); }}
          onFocus={() => setOpen(true)}
          onKeyDown={(e) => {
            if (e.key === 'Escape') { setQuery(''); setOpen(false); }
            if (e.key === 'Enter' && results.length > 0) go(results[0].to);
          }}
          placeholder="Search tools…"
          aria-label="Search tools"
          className="w-44 xl:w-56 bg-transparent text-xs text-gray-900 dark:text-white placeholder-gray-400 focus:outline-none"
        />
        {query && (
          <button type="button" onClick={() => setQuery('')} className="text-gray-400 hover:text-gray-600 dark:hover:text-gray-200" aria-label="Clear search">
            <X size={12} />
          </button>
        )}
      </div>
      {open && query.trim().length >= 2 && (
        <>
          <PopoverBackdrop onClose={() => setOpen(false)} />
          <div className="absolute left-0 top-full mt-2 w-72 rounded-xl bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-700 shadow-lg overflow-hidden z-50">
            {results.length === 0 ? (
              <p className="px-3 py-3 text-xs text-gray-500 dark:text-gray-400">No tools match “{query.trim()}”.</p>
            ) : (
              results.map((r) => (
                <button key={r.key} type="button" onClick={() => go(r.to)}
                  className="w-full text-left px-3 py-2 text-xs font-semibold text-gray-600 dark:text-gray-300 hover:bg-th-soft hover:text-th-primary transition-colors">
                  {r.label}
                </button>
              ))
            )}
          </div>
        </>
      )}
    </div>
  );
}

function ToolsDropdown() {
  const [open, setOpen] = useState(false);
  const [navOthers, setNavOthers] = useState(null);
  React.useEffect(() => {
    const unsub = subscribeNavOthersTools((list) => {
      if (list && list.length) {
        const ICON_MAP = { Aperture, Box, Clapperboard, FileStack, FileText, Film, Grid2x2, Layers, Map: MapIcon, Video: VideoIcon, Drama, Tags, Shapes, PenTool, Star, FileSymlink, Palette, Hash, LayoutGrid, Link2, BadgeCheck, Grid3x3, Dices, Sparkles, Scissors, ImageMinus, SquareStack, Wand2, Puzzle, Eraser, Crown, BarChart3 };
        const mapped = list.filter((t) => t.enabled !== false).sort((a,b) => (a.order||0)-(b.order||0)).map((t) => ({
          key: t.key || t.id, to: t.to, label: t.label, Icon: ICON_MAP[t.icon] || FileSymlink,
        }));
        setNavOthers(mapped);
      } else {
        setNavOthers(null);
      }
    });
    return unsub;
  }, []);
  const { settings } = useSiteSettings();
  const { isAdminUser } = useAuth();
  const admin = !!isAdminUser;
  const tools = settings?.tools || {};

  const items = [
    { key: 'bgRemover',  to: '/tools/bg-remover', label: 'BG Remover',       Icon: ImageMinus  },
    { key: 'upscaler',   to: '/tools/upscaler',   label: 'Image Upscaler',   Icon: ZoomIn     },
    { key: 'stockBuilder', to: '/tools/stock-builder', label: 'Stock Image Builder', Icon: SquareStack },
    { key: 'promptGenerator', to: '/tools/prompt-generator', label: 'AI Prompt Generator', Icon: Wand2 },
  ]
    .map((it) => ({ ...it, cfg: { ...tools[it.key] || {} }, order: getToolOrder(settings, it.key) }))
    .sort((a, b) => (a.order !== b.order ? a.order - b.order : 0))
    // Hide disabled tools from non-admins; admin always sees everything
    // so they can test gating in production.
    .filter((it) => admin || (it.cfg.enabled !== false && it.cfg.accessLevel !== 'disabled'));

  // NOTE (round 10 phase 2): the old secondary group mapped over a
  // literal empty array, so its divider and the Tools Guide link inside
  // it never rendered. Removed as dead code — the sidebar's live "More"
  // section (Extensions link) lives in ToolNav's MORE_STATIC, not here.
  // Tools that live only inside the "Others Tools" flyout — mirrors the
  // sidebar popup. Falls back to hardcoded when Firestore not yet seeded.
  const OTHERS_FALLBACK = [
    { key: 'converter',  to: '/tools/converter',  label: 'File Converter',   Icon: FileSymlink },
    { key: 'palette',    to: '/tools/palette',    label: 'Color Palette',    Icon: Palette     },
    { key: 'ascii',      to: '/tools/ascii',      label: 'ASCII Vision',     Icon: Hash        },
    { key: 'bento',      to: '/tools/bento',      label: 'Bento Builder',    Icon: LayoutGrid  },
    { key: 'usefulLinks', to: '/tools/useful-links', label: 'Useful Links',  Icon: Link2       },
    { key: 'aiLabelRemover', to: '/tools/ai-label-remover', label: 'AI Label Remover', Icon: BadgeCheck },
    { key: 'ditherStudio', to: '/tools/dither-studio', label: 'Dither Studio', Icon: Grid3x3 },
    { key: 'halftoneStudio', to: '/tools/halftone-studio', label: 'Halftone Studio', Icon: Dices },
    { key: 'svgVectorizer', to: '/tools/svg-vectorizer', label: 'Magic Layer Pro', Icon: PenTool },
    { key: 'iconBuilder', to: '/tools/icon-builder', label: 'Icon Builder Pro', Icon: Star },
    { key: 'vectorizerPro', to: '/tools/vectorizer-pro', label: 'Vectorizer Pro', Icon: Shapes },
  ];
  const othersSource = navOthers || OTHERS_FALLBACK;
  const othersItems = othersSource
    .map((it) => ({ ...it, cfg: { ...tools[it.key] || {} }, order: getToolOrder(settings, it.key) }))
    .filter((it) => admin || (it.cfg.enabled !== false && it.cfg.accessLevel !== 'disabled'));

  return (
    <div className="relative" onMouseLeave={() => setOpen(false)}>
      <button
        onClick={() => setOpen((v) => !v)}
        onMouseEnter={() => setOpen(true)}
        className="text-xs font-semibold text-gray-500 dark:text-gray-400 hover:text-th-primary uppercase tracking-wider transition-colors flex items-center gap-1"
      >
        Tools <ChevronDown size={11} />
      </button>
      {open && (
        <div className="absolute left-0 top-full pt-2 w-64 z-50">
          <div className="rounded-xl bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-700 shadow-lg max-h-[calc(100vh-88px)] overflow-y-auto">
            {items.map(renderRow)}
            {othersItems.length > 0 && (
              <>
                <div className="mt-1 mb-1 flex items-center gap-2 px-3 pt-2 border-t border-gray-100 dark:border-gray-800">
                  <span className="text-[9px] font-bold uppercase tracking-[0.2em] text-gray-400 dark:text-gray-500">Others Tools</span>
                  <span className="flex-1 h-px bg-gray-100 dark:bg-gray-800" />
                </div>
                <div className="px-1 pb-1 space-y-0.5">
                  {othersItems.map(renderRow)}
                </div>
              </>
            )}
            {items.length === 0 && othersItems.length === 0 && (
              <div className="px-3 py-3 text-[11px] text-gray-500 dark:text-gray-400 text-center">
                Tools temporarily off.
              </div>
            )}
          </div>
        </div>
      )}

    </div>
  );

  function renderRow({ to, label, Icon, cfg, external }) {
    const access = (cfg?.accessLevel) || 'free';
    const cost = Number(cfg?.cost) || 0;
    const badge = external
      ? { text: 'Open', cls: 'bg-blue-100 dark:bg-blue-900/30 text-blue-700 dark:text-blue-300' }
      : access === 'premium'
        ? { text: 'Premium', cls: 'bg-amber-100 dark:bg-amber-900/30 text-amber-700 dark:text-amber-300' }
        : cost > 0
          ? { text: `${cost} cr`, cls: 'bg-th-soft text-th-primary' }
          : { text: 'Free', cls: 'bg-th-soft text-th-primary' };
    const cls = "flex items-center justify-between gap-2 px-3 py-2 text-xs text-gray-600 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-gray-800 transition-colors";
    const inner = (
      <>
        <span className="flex items-center gap-2">
          <Icon size={12} />
          {label}
          {external && <ExternalLink size={10} className="text-gray-400 dark:text-gray-500" aria-label="Opens in new tab" />}
          {cfg?.featured && <Star size={9} className="text-amber-500 fill-current" aria-label="Featured" />}
        </span>
        <span className={`text-[9px] px-1.5 py-0.5 rounded font-bold uppercase tracking-wider ${badge.cls}`}>
          {badge.text}
        </span>
      </>
    );
    return external
      ? <a key={to} href={to} target="_blank" rel="noopener noreferrer" className={cls}>{inner}</a>
      : <Link key={to} to={to} onClick={() => setOpen(false)} className={cls}>{inner}</Link>;
  }

}
