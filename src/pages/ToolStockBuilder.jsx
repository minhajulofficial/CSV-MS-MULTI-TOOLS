// Stock Image Builder — an in-browser hub that bundles 15 procedural image
// generators previously shipped as separate Chrome extensions. Everything
// runs locally on a <canvas>; no upload, no signup, no API keys.

import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowLeft, Layers, Flame, Heart, Zap, Star, Newspaper,
  Image as ImageIcon, Tags, Scissors, Grid3x3, Tv,
  Shapes, Badge, Wand2, Lightbulb, SquareStack, Sun,
} from 'lucide-react';
import Topbar from '../components/Topbar';
import ToolNav from '../components/ToolNav';
import Footer from '../components/Footer';
import SiteMeta from '../components/SiteMeta';
import { getToolSeo } from '../data/toolSeo';
import { useSiteSettings } from '../contexts/SettingsContext';
import { useAuth } from '../contexts/AuthContext';
import { isAdmin, getStockBuilderLink } from '../services/userService';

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
import LightFXPro from '../tools/stock/LightFXPro';

const TOOLS = [
  { id: 'neon',     label: 'Neon Background', Icon: Zap },
  { id: 'poster',   label: 'Abstract Poster', Icon: Layers },
  { id: 'dark',     label: 'Dark Art',        Icon: Flame },
  { id: 'frame',    label: 'Frame Cutout',    Icon: Grid3x3 },
  { id: 'letter',   label: 'Cutout Letter',   Icon: Tags },
  { id: 'bubble',   label: 'Speech Bubble',   Icon: Newspaper },
  { id: 'paper',    label: 'Paper Sticker',   Icon: Scissors },
  { id: 'pattern',  label: 'Pattern',         Icon: Shapes },
  { id: 'badge',    label: 'Text Badge',      Icon: Badge },
  { id: 'star',     label: 'Star Pattern',    Icon: Star },
  { id: 'heart',    label: 'Heart Pattern',   Icon: Heart },
  { id: 'sticky',   label: 'Sticky Note',     Icon: SquareStack },
  { id: 'stagefx',  label: 'Stage FX',        Icon: Tv },
  { id: 'spotlight',label: 'Spotlight',        Icon: Lightbulb },
  { id: 'halftone', label: 'Y2K Halftone',    Icon: ImageIcon },
  { id: 'lightfx',  label: 'Light FX',        Icon: Sun },
];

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
    case 'lightfx': return <LightFXPro />;
    default: return <NeonBackground />;
  }
}

export default function ToolStockBuilder() {
  const [active, setActive] = useState('neon');
  const meta = getToolSeo('stockBuilder') || {};
  const { settings } = useSiteSettings();
  const { currentUser } = useAuth();
  const admin = isAdmin(currentUser);
  const external = getStockBuilderLink(settings);

  if (external.active && !admin) {
    if (typeof window !== 'undefined') window.location.replace(external.url);
    return (
      <div className="min-h-screen flex flex-col bg-gray-50 dark:bg-[#0a1a0f]">
        <ToolNav />
        <Topbar hideSidebarToggle withToolNav onToggleSidebar={() => {}} />
        <main className="flex-1 pt-[56px] lg:pl-[var(--toolnav-w,220px)] flex items-center justify-center p-8">
          <div className="max-w-md w-full rounded-2xl bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 p-8 text-center">
            <h2 className="text-xl font-bold mb-2">Opening Stock Builder…</h2>
            <p className="text-sm text-gray-500 mb-4">Separate site e niye jawa hocche. Admin control main site thekei.</p>
            <a href={external.url} className="inline-flex px-6 py-2.5 rounded-xl bg-green-600 text-white text-sm font-bold">Open {external.label}</a>
          </div>
        </main>
      </div>
    );
  }

  return (
    <div className="min-h-screen flex flex-col bg-gray-50 dark:bg-[#0a1a0f] text-gray-900 dark:text-gray-100 transition-colors">
      <SiteMeta {...meta} />
      <ToolNav />
      <Topbar hideSidebarToggle withToolNav onToggleSidebar={() => {}} />

      <main className="flex-1 pt-[56px] lg:pl-[var(--toolnav-w,220px)]">
        <div className="max-w-[1200px] mx-auto px-3 md:px-5 py-6">
          <Link to="/tools/generator" className="inline-flex items-center gap-2 text-gray-500 hover:text-gray-700 dark:text-gray-400 dark:hover:text-gray-200 text-xs mb-4 transition-colors">
            <ArrowLeft size={14} /> Back to Generator
          </Link>

          <header className="flex items-start gap-4 mb-5">
            <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-green-400 to-emerald-600 text-white flex items-center justify-center shadow-lg shrink-0">
              <Wand2 size={22} />
            </div>
            <div>
              <h1 className="text-2xl md:text-3xl font-bold">Stock Image Builder</h1>
              <p className="text-xs text-gray-500 dark:text-gray-400 mt-1 max-w-2xl leading-relaxed">
                Sixteen procedural image generators bundled into one workspace — canvases, gradients, posters, stickers, flares and patterns for your stock library. Everything runs locally in your browser.
              </p>
            </div>
          </header>

          <div className="flex gap-2 overflow-x-auto pb-2 mb-5 -mx-1 px-1">
            {TOOLS.map(({ id, label, Icon }) => (
              <button
                key={id}
                onClick={() => setActive(id)}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-[11px] font-bold whitespace-nowrap transition-colors border ${
                  active === id
                    ? 'bg-green-500 text-white border-green-500 shadow-sm'
                    : 'bg-white dark:bg-gray-900 text-gray-600 dark:text-gray-300 border-gray-200 dark:border-gray-700 hover:border-green-400'
                }`}
              >
                <Icon size={13} /> {label}
              </button>
            ))}
          </div>

          <div key={active} className="animate-[fadeIn_0.15s_ease]">
            {renderTool(active)}
          </div>
        </div>
        <Footer />
      </main>
    </div>
  );
}