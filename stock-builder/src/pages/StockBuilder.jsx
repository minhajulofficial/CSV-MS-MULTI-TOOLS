// Stock Image Builder — an in-browser hub that bundles 15 procedural image
// generators previously shipped as separate Chrome extensions. Everything
// runs locally on a <canvas>; no upload, no signup, no API keys.

import React, { useState } from 'react';
import {
  ArrowLeft, Layers, Flame, Heart, Zap, Star, Newspaper,
  Image as ImageIcon, Tags, Scissors, Grid3x3, Tv,
  Shapes, Badge, Wand2, Lightbulb, SquareStack, Sun,
  ChevronDown, Search, Menu, X,
} from 'lucide-react';
import Topbar from '../components/Topbar.jsx';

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

export default function ToolStockBuilder({ user, settings }) {
  const [active, setActive] = useState('neon');
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [allToolsOpen, setAllToolsOpen] = useState(false);
  const [search, setSearch] = useState('');

  const filteredTools = TOOLS.filter((t) => !search || t.label.toLowerCase().includes(search.toLowerCase()));
  const ActiveTool = TOOLS.find((t) => t.id === active) || TOOLS[0];

  return (
    <div className="min-h-screen flex flex-col bg-gray-50 dark:bg-[#0a1a0f] text-gray-900 dark:text-gray-100 transition-colors">
      <Topbar user={user} />

      <div className="flex flex-1">
        {/* Mobile hamburger */}
        <button onClick={() => setSidebarOpen((v) => !v)} className="lg:hidden fixed top-[56px] left-3 z-30 p-2 rounded-lg bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 shadow-sm">
          {sidebarOpen ? <X size={16} /> : <Menu size={16} />}
        </button>

        {/* Left sidebar - full height, tool options */}
        <aside className={`fixed top-14 left-0 h-[calc(100vh-56px)] w-[340px] bg-white dark:bg-gray-900 border-r border-gray-200 dark:border-gray-800 z-30 flex flex-col transition-transform duration-200 ${sidebarOpen ? 'translate-x-0' : '-translate-x-full'} lg:translate-x-0`}>
          <div className="p-3 border-b border-gray-100 dark:border-gray-800">
            <div className="relative">
              <button onClick={() => setAllToolsOpen((v) => !v)} className="w-full flex items-center justify-between px-3 py-2.5 bg-gray-50 dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-xl text-sm font-bold hover:border-green-500 transition-colors">
                <span className="flex items-center gap-2"><Layers size={14} className="text-green-500" /> {ActiveTool.label}</span>
                <ChevronDown size={14} className={`transition-transform ${allToolsOpen ? 'rotate-180' : ''}`} />
              </button>
              {allToolsOpen && (
                <div className="absolute top-full left-0 right-0 mt-2 bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-xl shadow-xl z-10 max-h-[50vh] overflow-hidden flex flex-col">
                  <div className="p-2 border-b border-gray-100 dark:border-gray-700">
                    <div className="relative">
                      <Search size={12} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-gray-400" />
                      <input type="text" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search 16 tools..." className="w-full pl-7 pr-3 py-1.5 bg-gray-50 dark:bg-gray-900 border border-gray-200 dark:border-gray-700 rounded-lg text-xs focus:outline-none focus:border-green-500" />
                    </div>
                  </div>
                  <div className="overflow-y-auto p-2 space-y-1">
                    {filteredTools.map(({ id, label, Icon }) => (
                      <button key={id} onClick={() => { setActive(id); setAllToolsOpen(false); setSidebarOpen(false); }} className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-sm text-left hover:bg-gray-50 dark:hover:bg-gray-700/50 ${active === id ? 'bg-green-50 dark:bg-green-900/20 text-green-600 dark:text-green-400' : 'text-gray-700 dark:text-gray-300'}`}>
                        <span className={`w-7 h-7 rounded-lg flex items-center justify-center shrink-0 ${active === id ? 'bg-green-500 text-white' : 'bg-gray-100 dark:bg-gray-700 text-gray-500'}`}><Icon size={12} /></span>
                        <span className="truncate font-medium">{label}</span>
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>

          <div className="flex-1 overflow-y-auto p-4">
            <div className="flex items-center gap-2 mb-4 text-[10px] font-bold uppercase tracking-[0.15em] text-green-500">
              <ActiveTool.Icon size={11} />
              <span>{ActiveTool.label} Options</span>
            </div>
            <div className="space-y-4">
              {/* Render active tool's controls here - ToolPanel will be split */}
              <div id="stock-tool-controls">
                {/* This will be populated by the active tool's ToolPanel children via portal or direct render */}
                {/* For now, render the tool but hide its preview, only show controls */}
                <div className="text-xs text-gray-500">Controls for {ActiveTool.label} will appear here. Use the preview on the right.</div>
              </div>
            </div>
          </div>

          <div className="p-3 border-t border-gray-100 dark:border-gray-800">
            <a href="https://csvtree.pro.bd" className="flex items-center justify-center gap-2 w-full px-3 py-2 rounded-xl bg-green-600 hover:bg-green-700 text-white text-xs font-bold">
              <ArrowLeft size={12} /> Back to CSV Tree
            </a>
          </div>
        </aside>

        {sidebarOpen && <div className="lg:hidden fixed inset-0 bg-black/40 z-20 top-14" onClick={() => setSidebarOpen(false)} />}

        <main className="flex-1 lg:ml-[340px] min-w-0">
          <div className="max-w-[1400px] mx-auto px-3 md:px-5 py-6">
            <div key={active} className="animate-[fadeIn_0.15s_ease]">
              {renderTool(active)}
            </div>
          </div>
          <footer className="mt-12 border-t border-gray-200 dark:border-gray-800 py-6 text-center text-xs text-gray-500">
            Stock Image Builder · Powered by <a href="https://csvtree.pro.bd" className="text-green-600 hover:underline">CSV Tree</a> · Same database & auth as main site
          </footer>
        </main>
      </div>
    </div>
  );
}