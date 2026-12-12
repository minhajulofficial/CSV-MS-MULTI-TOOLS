// Icon Builder Pro — stock-ready icon sets (single, grid, titled set,
// style-variant sheets) from the original CSV Tree icon library, plus
// AI-drawn icons for any theme. Rendering, bundle mode, history, live
// preview and Adobe Stock metadata come from the shared EngineTool panel.

import React, { useState } from 'react';
import { Star, Wand2, Loader2, Sparkles, Trash2 } from 'lucide-react';
import Topbar from '../components/Topbar';
import AdSlot from '../components/AdSlot';
import ToolNav from '../components/ToolNav';
import Footer from '../components/Footer';
import SiteMeta from '../components/SiteMeta';
import { getToolSeo } from '../data/toolSeo';
import { useToast } from '../contexts/ToastContext';
import { useToolGate } from '../hooks/useToolGate';
import ToolGateBanner, { CreditCostBadge } from '../components/ToolGateBanner';
import { runVisionAi, withLongGeneration, extractBalancedJsonObject } from '../services/aiApi';
import EngineTool from '../tools/stock/EngineTool';
import { buildIcons, ICON_LAYOUTS, ICON_LOOKS, ICON_THEME_OPTIONS, ICON_COUNTS, sanitizeAiIcons, AI_ICON_PROMPT } from '../tools/icons/iconEngine';
import { ICONS } from '../tools/icons/iconLibrary';

const TOOL_KEY = 'iconBuilder';

async function drawWithAi(topic, n, onFallback) {
  const out = await withLongGeneration(() => runVisionAi(AI_ICON_PROMPT(topic, n), null, 'image/png', {
    maxTokens: 12000,
    textMode: true,
    geminiModels: ['gemini-3.8-flash'],
    providers: ['gemini', 'anthropic', 'openai'],
    providersMessage: 'AI icons need a Gemini, Claude (Anthropic) or OpenAI key. Add one in API settings.',
    onFallback,
  }));
  const text = (out && out.text) || '';
  let data = null;
  try { data = JSON.parse(extractBalancedJsonObject(text) || text); } catch { data = null; }
  return sanitizeAiIcons(data && data.icons);
}

export default function ToolIconBuilder() {
  const toast = useToast();
  const gate = useToolGate(TOOL_KEY);
  const [topic, setTopic] = useState('');
  const [aiCount, setAiCount] = useState('16');
  const [busy, setBusy] = useState('');
  const [aiIcons, setAiIcons] = useState(null);
  const [version, setVersion] = useState(0);

  const runAi = async () => {
    const t = topic.trim();
    if (!t || busy) return;
    const pre = gate.preflight();
    if (!pre.allowed) { toast.error(pre.reason === 'out-of-credits' ? 'Out of credits.' : 'Sign in to draw icons with AI.'); return; }
    setBusy('AI is drawing your icons…');
    try {
      const icons = await drawWithAi(t, parseInt(aiCount, 10) || 16, (f) => { if (f && f.to) setBusy(`Switched AI provider (${f.to})…`); });
      if (icons.length < 3) throw new Error('The AI did not return usable icons. Try again or rephrase the theme.');
      setAiIcons(icons);
      setVersion((v) => v + 1);
      try { await gate.charge({ mode: 'ai' }); } catch (e) { toast.warn(`Icons ready, but the credit charge failed: ${e.message}`); }
      toast.success(`${icons.length} new icons drawn for "${t}".`);
    } catch (e) {
      toast.error(e.message || 'AI drawing failed.');
    } finally {
      setBusy('');
    }
  };

  const themes = aiIcons ? ['ai', ...ICON_THEME_OPTIONS] : ICON_THEME_OPTIONS;

  return (
    <div className="min-h-screen flex flex-col bg-gray-50 dark:bg-[#0a1a0f] text-gray-900 dark:text-gray-100 transition-colors">
      <SiteMeta {...(getToolSeo(TOOL_KEY) || {})} />
      <ToolNav />
      <Topbar hideSidebarToggle withToolNav onToggleSidebar={() => {}} />
      <main className="flex-1 pt-[56px] lg:pl-[var(--toolnav-w,220px)]">
        <AdSlot slotId="tools-top" />
        <div className="max-w-[1280px] mx-auto px-4 py-6">
          <header className="flex items-start gap-4 mb-5">
            <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-amber-400 to-orange-600 text-white flex items-center justify-center shadow-lg shadow-orange-500/30 shrink-0">
              <Star size={22} />
            </div>
            <div className="flex-1 min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h1 className="text-2xl md:text-3xl font-extrabold tracking-tight">Icon Builder <span className="text-orange-500">Pro</span></h1>
                <span className="text-[10px] font-bold uppercase tracking-wider text-emerald-700 dark:text-emerald-300 bg-emerald-100 dark:bg-emerald-500/15 rounded-full px-2.5 py-1">Library free</span>
                <span className="text-[10px] font-bold uppercase tracking-wider text-orange-700 dark:text-orange-300 bg-orange-100 dark:bg-orange-500/15 rounded-full px-2.5 py-1">SVG · EPS · PNG · JPG</span>
              </div>
              <p className="text-sm text-gray-500 dark:text-gray-400 mt-1 max-w-3xl leading-relaxed">
                Stock-ready icon sets: grids, titled sets, style-variant sheets and single icons in line, solid, duotone, flat, gradient and circle styles.
                {` ${ICONS.length}`} original icons in 13 themes plus compound badges, so every Generate is a new set. Need a new theme? Let AI draw it.
              </p>
            </div>
          </header>

          <ToolGateBanner gate={gate} toolLabel="Icon Builder Pro" onSignIn={() => { window.location.href = '/login'; }} />

          <section className="rounded-2xl border border-orange-200 dark:border-orange-900/50 bg-white dark:bg-gray-900 p-3 md:p-4 mb-5">
            <div className="flex flex-wrap items-center gap-2">
              <Sparkles size={15} className="text-orange-500" />
              <span className="text-xs font-bold">AI icons</span>
              <CreditCostBadge cost={gate.cost} />
              <input
                value={topic}
                onChange={(e) => setTopic(e.target.value)}
                onKeyDown={(e) => { if (e.key === 'Enter') runAi(); }}
                maxLength={60}
                placeholder="Theme, e.g. solar energy, coffee shop, cyber security"
                className="flex-1 min-w-[200px] rounded-xl bg-gray-50 dark:bg-gray-800/60 border border-gray-200 dark:border-gray-700 px-3 py-2 text-xs focus:outline-none focus:border-orange-500"
              />
              <select value={aiCount} onChange={(e) => setAiCount(e.target.value)} className="rounded-xl bg-gray-50 dark:bg-gray-800/60 border border-gray-200 dark:border-gray-700 px-2 py-2 text-xs">
                {['12', '16', '24'].map((n) => <option key={n} value={n}>{n} icons</option>)}
              </select>
              <button type="button" disabled={!topic.trim() || !!busy || !gate.allowed} onClick={runAi} className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-orange-500 to-rose-500 px-4 py-2 text-xs font-bold text-white disabled:opacity-50">
                {busy ? <Loader2 size={13} className="animate-spin" /> : <Wand2 size={13} />} {busy ? 'Drawing…' : 'Draw with AI'}
              </button>
              {aiIcons && (
                <button type="button" onClick={() => { setAiIcons(null); setVersion((v) => v + 1); }} className="inline-flex items-center gap-1 rounded-xl border border-gray-200 dark:border-gray-700 px-3 py-2 text-xs font-bold">
                  <Trash2 size={12} /> Clear AI set
                </button>
              )}
            </div>
            <p className="text-[10px] text-gray-500 dark:text-gray-400 mt-2">
              {busy || (aiIcons
                ? `${aiIcons.length} AI icons loaded — theme "ai" is selected below. They render in every look and layout, and are new each time you draw.`
                : `${gate.cost ? `${gate.cost} credit per AI set. ` : ''}The built-in library is free. AI results vary — check each icon before you upload.`)}
            </p>
          </section>

          <EngineTool
            key={version}
            build={buildIcons}
            styles={ICON_LAYOUTS}
            icon={Star}
            title="Icon set"
            subtitle="Pick a layout, look and theme — Generate makes a new set every time"
            accent="from-amber-400 to-orange-600"
            fileStem="icon_set"
            transparentOption
            fixed={{ aiIcons }}
            extra={[
              { key: 'look', label: 'Look', options: ICON_LOOKS, initial: 'random' },
              { key: 'theme', label: 'Theme', options: themes, initial: aiIcons ? 'ai' : 'mixed' },
              { key: 'count', label: 'Icons', options: ICON_COUNTS, initial: '25' },
              { key: 'labels', label: 'Labels', options: ['on', 'off'], initial: 'on' },
            ]}
          />
        </div>
        <AdSlot slotId="tools-bottom" />
      </main>
      <Footer />
    </div>
  );
}
