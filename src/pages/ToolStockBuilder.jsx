// Stock Image Builder — an in-browser hub that bundles 18 procedural image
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

import React, { useState, useMemo } from 'react';
import {
  Layers, Flame, Heart, Zap, Star, Newspaper,
  Image as ImageIcon, Tags, Scissors, Grid3x3, Tv,
  Shapes, Badge, Wand2, Lightbulb, SquareStack, Sun, Compass, Wallpaper,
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
} from '../services/userService';

import NeonBackground from '../tools/stock/NeonBackground';
import StarPattern from '../tools/stock/StarPattern';
import HeartPattern from '../tools/stock/HeartPattern';
import StickyNote from '../tools/stock/StickyNote';
import AbstractPoster from '../tools/stock/AbstractPoster';
import DarkArt from '../tools/stock/DarkArt';
import StageFX from '../tools/stock/StageFX';
import AbstractFrameCutout from '../tools/stock/AbstractFrameCutout';
import CutoutLetter from '../tools/stock/CutoutLetter';
import PaperSpeechBubble from '../tools/stock/PaperSpeechBubble';
import PatternGenerator from '../tools/stock/PatternGenerator';
import TextBadge from '../tools/stock/TextBadge';
import TornPaperSticker from '../tools/stock/TornPaperSticker';
import Y2KHalftone from '../tools/stock/Y2KHalftone';
import StageSpotlight from '../tools/stock/StageSpotlight';
import LightFlare from '../tools/stock/LightFlare';
import OrbitPoster from '../tools/stock/OrbitPoster';
import BackgroundVariation from '../tools/stock/BackgroundVariation';

// Tab-strip glyphs, keyed by sub-tool id. Keys must match
// STOCK_BUILDER_SUBTOOLS ids in the same order (tests pin that) — the
// resolver in userService owns labels and order; this map owns icons only.
const SUBTOOL_ICONS = {
  neon: Zap,
  poster: Layers,
  dark: Flame,
  frame: Grid3x3,
  letter: Tags,
  bubble: Newspaper,
  paper: Scissors,
  pattern: Shapes,
  badge: Badge,
  star: Star,
  heart: Heart,
  sticky: SquareStack,
  stagefx: Tv,
  spotlight: Lightbulb,
  halftone: ImageIcon,
  lightflare: Sun,
  orbit: Compass,
  bgvar: Wallpaper,
};

function renderTool(id) {
  switch (id) {
    case 'neon': return <NeonBackground />;
    case 'poster': return <AbstractPoster />;
    case 'dark': return <DarkArt />;
    case 'frame': return <AbstractFrameCutout />;
    case 'letter': return <CutoutLetter />;
    case 'bubble': return <PaperSpeechBubble />;
    case 'paper': return <TornPaperSticker />;
    case 'pattern': return <PatternGenerator />;
    case 'badge': return <TextBadge />;
    case 'star': return <StarPattern />;
    case 'heart': return <HeartPattern />;
    case 'sticky': return <StickyNote />;
    case 'stagefx': return <StageFX />;
    case 'spotlight': return <StageSpotlight />;
    case 'halftone': return <Y2KHalftone />;
    case 'lightflare': return <LightFlare />;
    case 'orbit': return <OrbitPoster />;
    case 'bgvar': return <BackgroundVariation />;
    default: return <NeonBackground />;
  }
}

export default function ToolStockBuilder() {
  const { settings } = useSiteSettings();
  const auth = useAuth();
  const admin = isAdmin(auth?.currentUser);
  // Live settings (SettingsProvider keeps them subscribed); the
  // resolvers fall back to the 18-tool defaults when subTools is
  // missing or malformed, so the hub never blanks on bad settings.
  const visible = useMemo(
    () => getVisibleStockBuilderSubTools(settings, admin),
    [settings, admin],
  );
  const [active, setActive] = useState('neon');
  // Derived every render (not synced state): if the active tool is
  // disabled while the admin edits settings, the hub falls back to the
  // first visible tool instead of showing a dead tab.
  const activeId = resolveStockBuilderActive(visible, active);
  const meta = getToolSeo('stockBuilder') || {};

  return (
    <div className="min-h-screen flex flex-col bg-gray-50 dark:bg-[#0a1a0f] text-gray-900 dark:text-gray-100 transition-colors">
      <SiteMeta {...meta} />
      <ToolNav />
      <Topbar hideSidebarToggle withToolNav onToggleSidebar={() => {}} />

      <main className="flex-1 pt-[56px] lg:pl-[var(--toolnav-w,220px)]">
        <AdSlot slotId="tools-top" />
        <div className="max-w-[1200px] mx-auto px-3 md:px-5 py-6">
          <header className="flex items-start gap-4 mb-5">
            <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-green-400 to-emerald-600 text-white flex items-center justify-center shadow-lg shrink-0">
              <Wand2 size={22} />
            </div>
            <div>
              <h1 className="text-2xl md:text-3xl font-bold">Stock Image Builder</h1>
              <p className="text-xs text-gray-500 dark:text-gray-400 mt-1 max-w-2xl leading-relaxed">
                {visible.length} procedural image generators bundled into one workspace — canvases, gradients, posters, stickers, flares, patterns and background variations for your stock library. Everything runs locally in your browser.
              </p>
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
              <div className="flex gap-2 overflow-x-auto pb-2 mb-5 -mx-1 px-1">
                {visible.map(({ id, label, enabled }) => {
                  const Icon = SUBTOOL_ICONS[id] || Wand2;
                  return (
                    <button
                      key={id}
                      onClick={() => setActive(id)}
                      className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-[11px] font-bold whitespace-nowrap transition-colors border ${
                        activeId === id
                          ? 'bg-green-500 text-white border-green-500 shadow-sm'
                          : 'bg-white dark:bg-gray-900 text-gray-600 dark:text-gray-300 border-gray-200 dark:border-gray-700 hover:border-green-400'
                      } ${!enabled ? 'opacity-60' : ''}`}
                    >
                      <Icon size={13} /> {label}
                      {!enabled && (
                        <span className={`text-[9px] px-1.5 py-0.5 rounded font-bold uppercase tracking-wider ${
                          activeId === id
                            ? 'bg-white/25 text-white'
                            : 'bg-[#FEE2E2] dark:bg-red-900/30 text-[#B91C1C] dark:text-red-300'
                        }`}>
                          Off
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>

              <div key={activeId} className="animate-[fadeIn_0.15s_ease]">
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
