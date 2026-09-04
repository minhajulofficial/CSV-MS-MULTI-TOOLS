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

  return (
    <div className="min-h-screen flex flex-col bg-gray-50 dark:bg-[#0a1a0f] text-gray-900 dark:text-gray-100 transition-colors">
      <Topbar user={user} />

      <div className="flex flex-1">
        {/* Mobile hamburger */}
        <button onClick={() => setSidebarOpen((v) => !v)} className="lg:hidden fixed top-[56px] left-3 z-30 p-2 rounded-lg bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 shadow-sm">
          {sidebarOpen ? <X size={16} /> : <Menu size={16} />}
        </button>

        {/* Left sidebar - full height */}
        <aside className={`fixed top-14 left-0 h-[calc(100vh-56px)] w-[300px] bg-white dark:bg-gray-900 border-r border-gray-200 dark:border-gray-800 z-30 flex flex-col transition-transform duration-200 ${sidebarOpen ? 'translate-x-0' : '-translate-x-full'} lg:translate-x-0`}>
          <div className="p-3 border-b border-gray-100 dark:border-gray-800">
            <div className="relative">
              <button onClick={() => setAllToolsOpen((v) => !v)} className="w-full flex items-center justify-between px-3 py-2.5 bg-gray-50 dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-xl text-sm font-bold hover:border-green-500 transition-colors">
                <span className="flex items-center gap-2"><Layers size={14} className="text-green-500" /> All Tools ({TOOLS.length})</span>
                <ChevronDown size={14} className={`transition-transform ${allToolsOpen ? 'rotate-180' : ''}`} />
              </button>
              {allToolsOpen && (
                <div className="absolute top-full left-0 right-0 mt-2 bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-xl shadow-xl z-10 max-h-[50vh] overflow-hidden flex flex-col">
                  <div className="p-2 border-b border-gray-100 dark:border-gray-700">
                    <div className="relative">
                      <Search size={12} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-gray-400" />
                      <input type="text" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search tools..." className="w-full pl-7 pr-3 py-1.5 bg-gray-50 dark:bg-gray-900 border border-gray-200 dark:border-gray-700 rounded-lg text-xs focus:outline-none focus:border-green-500" />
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

          <div className="flex-1 overflow-y-auto p-3 space-y-1">
            {TOOLS.map(({ id, label, Icon }) => (
              <button
                key={id}
                onClick={() => setActive(id)}
                className={`w-full flex items-center gap-2.5 px-3 py-2.5 rounded-xl text-sm font-bold transition-colors text-left ${active === id ? 'bg-green-500 text-white shadow-sm' : 'hover:bg-gray-50 dark:hover:bg-gray-800 text-gray-700 dark:text-gray-300 border border-transparent hover:border-gray-200 dark:hover:border-gray-700'}`}
              >
                <span className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${active === id ? 'bg-white/20 text-white' : 'bg-gray-100 dark:bg-gray-800 text-gray-500'}`}>
                  <Icon size={14} />
                </span>
                <span className="truncate">{label}</span>
              </button>
            ))}
          </div>

          <div className="p-3 border-t border-gray-100 dark:border-gray-800">
            <a href="https://csvtree.pro.bd" className="flex items-center justify-center gap-2 w-full px-3 py-2 rounded-xl bg-green-600 hover:bg-green-700 text-white text-xs font-bold">
              <ArrowLeft size={12} /> Back to CSV Tree
            </a>
          </div>
        </aside>

        {sidebarOpen && <div className="lg:hidden fixed inset-0 bg-black/40 z-20 top-14" onClick={() => setSidebarOpen(false)} />}

        <main className="flex-1 lg:ml-[300px]">
          <div className="max-w-[1200px] mx-auto px-3 md:px-5 py-6">
            <header className="flex items-start gap-4 mb-5">
              <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-green-400 to-emerald-600 text-white flex items-center justify-center shadow-lg shrink-0">
                <Wand2 size={22} />
              </div>
              <div>
                <h1 className="text-2xl md:text-3xl font-bold">Stock Image Builder</h1>
                <p className="text-xs text-gray-500 dark:text-gray-400 mt-1 max-w-2xl leading-relaxed">
                  Sixteen procedural image generators — canvases, gradients, posters, stickers, flares and patterns. Everything runs locally in your browser. Controlled from main site admin.
                </p>
              </div>
            </header>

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