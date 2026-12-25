// Shared page shell for the Studio tools (Keyword Tool, Background Maker,
// Knit Studio, Creative Studio, 3D Studio, Animation Studio, Map Creator,
// Video Upscaler, Image to PSD, PDF Tools).
//
// Each tool lives in src/tools/studio/<name>.js as a plain-DOM module that
// exports mount(rootElement) and may return a cleanup function. The module
// is loaded lazily, so its heavy libraries (three.js, d3-geo, ag-psd…) only
// download when someone opens that tool. Everything runs in the browser.

import React, { useEffect, useRef, useState } from 'react';
import Topbar from './Topbar';
import AdSlot from './AdSlot';
import ToolNav from './ToolNav';
import Footer from './Footer';
import SiteMeta from './SiteMeta';
import { getToolSeo } from '../data/toolSeo';
import '../tools/studio/studio.css';

export default function StudioToolPage({ toolKey, title, description, Icon, load, note }) {
  const hostRef = useRef(null);
  const [error, setError] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cleanup = null;
    let cancelled = false;
    const host = hostRef.current;
    setLoading(true);
    setError(null);
    load()
      .then((mod) => {
        if (cancelled || !host) return;
        host.innerHTML = '';
        const ret = mod.mount(host);
        if (typeof ret === 'function') cleanup = ret;
        setLoading(false);
      })
      .catch((err) => {
        if (cancelled) return;
        setError(err?.message || 'Could not load this tool.');
        setLoading(false);
      });
    return () => {
      cancelled = true;
      try { if (cleanup) cleanup(); } catch { /* ignore */ }
      if (host) host.innerHTML = '';
    };
  }, [load]);

  return (
    <div className="min-h-screen flex flex-col bg-gray-50 dark:bg-[#0a1a0f] text-gray-900 dark:text-gray-100 transition-colors">
      <SiteMeta {...(getToolSeo(toolKey) || {})} />
      <ToolNav />
      <Topbar hideSidebarToggle withToolNav onToggleSidebar={() => {}} />
      <main className="flex-1 pt-[56px] lg:pl-[var(--toolnav-w,220px)]">
        <AdSlot slotId="tools-top" />
        <div className="max-w-[1280px] mx-auto px-3 md:px-5 py-6">
          <header className="flex items-start gap-4 mb-6">
            <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-emerald-400 to-teal-600 text-white flex items-center justify-center shadow-lg shrink-0">
              {Icon ? <Icon size={22} /> : null}
            </div>
            <div>
              <h1 className="text-2xl md:text-3xl font-bold">{title}</h1>
              <p className="text-xs text-gray-500 dark:text-gray-400 mt-1 max-w-3xl leading-relaxed">{description}</p>
              {note ? <p className="text-[11px] text-emerald-700 dark:text-emerald-300 mt-1">{note}</p> : null}
            </div>
          </header>
          {loading && <div className="text-sm text-gray-500 dark:text-gray-400 py-10 text-center">Loading tool…</div>}
          {error && <div className="text-sm text-red-600 dark:text-red-400 py-6">{error}</div>}
          <div className="sf" ref={hostRef} />
        </div>
        <AdSlot slotId="tools-bottom" />
        <Footer />
      </main>
    </div>
  );
}
