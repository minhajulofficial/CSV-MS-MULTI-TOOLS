import React from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowLeft, Sparkles, ImageMinus, ZoomIn, LayoutGrid, Palette as PaletteIcon, Hash, Bell,
} from 'lucide-react';
import Topbar from '../components/Topbar';
import Footer from '../components/Footer';
import SiteMeta from '../components/SiteMeta';

// Single component drives /tools/<slug> coming-soon pages.
const TOOLS = {
  'bg-remover': {
    title: 'Background Remover',
    blurb: 'Remove backgrounds from your stock images in one click before generating metadata.',
    accent: 'from-pink-400 to-fuchsia-600',
    Icon: ImageMinus,
  },
  upscaler: {
    title: 'Image Upscaler',
    blurb: 'Upscale low-res images to 4K with AI super-resolution while keeping details sharp.',
    accent: 'from-blue-400 to-cyan-600',
    Icon: ZoomIn,
  },
  bento: {
    title: 'Bento Builder',
    blurb: 'Compose stunning bento grids from your stock library to feature your portfolio.',
    accent: 'from-amber-400 to-orange-600',
    Icon: LayoutGrid,
  },
  palette: {
    title: 'Color Palette',
    blurb: 'Extract on-brand color palettes from any reference image — perfect for collections.',
    accent: 'from-violet-400 to-purple-600',
    Icon: PaletteIcon,
  },
  ascii: {
    title: 'ASCII Vision',
    blurb: 'Turn images into ASCII art for retro-styled marketing assets and social posts.',
    accent: 'from-emerald-400 to-teal-600',
    Icon: Hash,
  },
};

export default function ComingSoon({ slug }) {
  const cfg = TOOLS[slug] || {
    title: 'Coming Soon',
    blurb: 'This tool is launching soon. Stay tuned!',
    accent: 'from-gray-400 to-gray-600',
    Icon: Sparkles,
  };
  const { Icon } = cfg;

  return (
    <div className="min-h-screen flex flex-col bg-gray-50 dark:bg-[#0a1a0f] text-gray-900 dark:text-gray-100 transition-colors">
      <SiteMeta title={cfg.title} />
      <Topbar hideSidebarToggle sidebarCollapsed onToggleSidebar={() => {}} />

      <main className="flex-1 pt-[56px] flex items-center justify-center">
        <div className="max-w-xl px-4 py-16 text-center">
          <Link to="/" className="inline-flex items-center gap-2 text-gray-500 hover:text-gray-700 dark:text-gray-400 dark:hover:text-gray-200 text-sm mb-8 transition-colors">
            <ArrowLeft size={16} /> Back to Generator
          </Link>

          <div className={`mx-auto w-16 h-16 rounded-2xl bg-gradient-to-br ${cfg.accent} text-white flex items-center justify-center mb-5 shadow-lg`}>
            <Icon size={28} />
          </div>

          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-amber-100 dark:bg-amber-900/30 text-amber-700 dark:text-amber-300 text-[10px] font-bold uppercase tracking-wider mb-3">
            <Bell size={10} /> Coming Soon
          </span>

          <h1 className="text-3xl md:text-4xl font-bold mb-3">{cfg.title}</h1>
          <p className="text-sm text-gray-500 dark:text-gray-400 leading-relaxed max-w-md mx-auto mb-7">{cfg.blurb}</p>

          <div className="inline-flex items-center gap-2">
            <Link
              to="/"
              className="px-5 py-2 rounded-xl bg-gray-900 dark:bg-white text-white dark:text-gray-900 text-xs font-bold uppercase tracking-wider hover:opacity-90 transition-opacity"
            >
              Use Generator
            </Link>
            <Link
              to="/events"
              className="px-5 py-2 rounded-xl border border-gray-200 dark:border-gray-700 text-gray-700 dark:text-gray-200 text-xs font-bold uppercase tracking-wider hover:bg-gray-50 dark:hover:bg-gray-800 transition-colors"
            >
              See Events
            </Link>
          </div>
        </div>
      </main>
      <Footer />
    </div>
  );
}
