// Stock Image Builder Pro — reserved workspace for advanced procedural
// generators. New Pro tools are added here over time; each one plugs into
// the shared engine (useStockGenerator) so Generate / Auto / Auto-Save /
// Download work identically to the base Stock Image Builder.

import React from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, Sparkles } from 'lucide-react';
import Topbar from '../components/Topbar';
import ToolNav from '../components/ToolNav';
import Footer from '../components/Footer';
import SiteMeta from '../components/SiteMeta';
import { getToolSeo } from '../data/toolSeo';
import LightFXPro from '../tools/stock/LightFXPro';

export default function ToolStockBuilderPro() {
  const meta = getToolSeo('stockBuilderPro') || {};

  return (
    <div className="min-h-screen flex flex-col bg-gray-50 dark:bg-[#0a1a0f] text-gray-900 dark:text-gray-100 transition-colors">
      <SiteMeta {...meta} />
      <ToolNav />
      <Topbar hideSidebarToggle withToolNav onToggleSidebar={() => {}} />

      <main className="flex-1 pt-[56px] lg:pl-[var(--toolnav-w,220px)]">
        <div className="max-w-[1200px] mx-auto px-3 md:px-5 py-6">
          <Link to="/" className="inline-flex items-center gap-2 text-gray-500 hover:text-gray-700 dark:text-gray-400 dark:hover:text-gray-200 text-xs mb-4 transition-colors">
            <ArrowLeft size={14} /> Back to Generator
          </Link>

          <header className="flex items-start gap-4 mb-6">
            <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-emerald-500 to-teal-700 text-white flex items-center justify-center shadow-lg shrink-0">
              <Sparkles size={22} />
            </div>
            <div>
              <h1 className="text-2xl md:text-3xl font-bold">Stock Image Builder Pro</h1>
              <p className="text-xs text-gray-500 dark:text-gray-400 mt-1 max-w-2xl leading-relaxed">
                Procedural generators for high-resolution, transparent and true-vector exports.
              </p>
            </div>
          </header>

          <LightFXPro />
        </div>
        <Footer />
      </main>
    </div>
  );
}