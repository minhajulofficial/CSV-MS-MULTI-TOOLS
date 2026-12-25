import React, { useEffect, useMemo, useState, useRef } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  BookOpen, Search, ArrowRight, Play, ExternalLink,
  Sparkles, ImageMinus, FileSymlink, LayoutGrid,
  Palette, Hash, Wand2, BadgeCheck, Grid3x3, Dices,
  SquareStack, Link2, Puzzle, Crown, TrendingUp,
  Globe, Languages,
  Aperture, Box, Clapperboard, FileStack, FileText, Film, Grid2x2, Layers, Map as MapIcon, Tags, Video as VideoIcon, Drama,
} from 'lucide-react';
import Topbar from '../components/Topbar';
import AdSlot from '../components/AdSlot';
import ToolNav from '../components/ToolNav';
import Footer from '../components/Footer';
import SiteMeta from '../components/SiteMeta';
import { subscribeToolGuides, ytEmbedUrl } from '../services/toolGuideService';
import TOOL_GUIDE_SEED from '../data/toolGuide';

const ICONS = {
  generator: Sparkles, bgRemover: ImageMinus,
  converter: FileSymlink, aiLabelRemover: BadgeCheck, stockBuilder: SquareStack,
  palette: Palette, ascii: Hash, bento: LayoutGrid, promptGenerator: Wand2,
  ditherStudio: Grid3x3, halftoneStudio: Dices, usefulLinks: Link2,
  flowAiPro: Crown, adobeTracker: TrendingUp,
  keywordTool: Tags, backgroundMaker: Layers, knitStudio: Grid2x2, creativeStudio: Aperture, studio3d: Box, animationStudio: Clapperboard, mapCreator: MapIcon, videoUpscaler: Film, imageToPsd: FileStack, pdfTools: FileText, videoMaker: VideoIcon, cartoonStory: Drama,
  extensions: Puzzle,
};

const CATEGORY_COLORS = {
  'Metadata & AI': 'from-emerald-500 to-teal-500',
  'Image Editing': 'from-sky-500 to-blue-500',
  'Vector & Art': 'from-violet-500 to-purple-500',
  'Design': 'from-rose-500 to-pink-500',
  'Research & Links': 'from-amber-500 to-orange-500',
  'General': 'from-gray-500 to-gray-600',
};

const LANG_KEY = 'csvtree_guide_lang';

function normalize(list) {
  if (list && list.length) return list.map((t) => ({
    key: t.key || t.id,
    id: t.id || t.key,
    category: t.category || 'General',
    icon: t.icon || t.key || 'Sparkles',
    color: t.color || CATEGORY_COLORS[t.category] || 'from-emerald-500 to-teal-500',
    order: Number(t.order) || 0,
    route: t.route || `/tools/${t.key || t.id}`,
    access: t.access || 'free',
    en: t.en || { name: t.name || t.key, tagline: t.tagline || '', what: t.what || '', how: t.how || [], options: t.options || [] },
    bn: t.bn || null,
    videoUrlEn: t.videoUrlEn || '',
    videoUrlBn: t.videoUrlBn || '',
  }));
  // fallback to static seed (EN only)
  return TOOL_GUIDE_SEED.map((t, i) => ({
    key: t.key, id: t.key, category: t.category, icon: t.key, color: CATEGORY_COLORS[t.category] || 'from-emerald-500 to-teal-500',
    order: i, route: t.route, access: 'free',
    en: { name: t.name, tagline: t.tagline, what: t.what, how: t.how, options: t.options },
    bn: null, videoUrlEn: '', videoUrlBn: '',
  }));
}

export default function Guide() {
  const [searchParams, setSearchParams] = useSearchParams();
  const [guides, setGuides] = useState(null);
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState('All');
  const [lang, setLang] = useState(() => {
    try { return localStorage.getItem(LANG_KEY) === 'bn' ? 'bn' : 'en'; } catch { return 'en'; }
  });
  const sectionRefs = useRef({});

  useEffect(() => {
    try { localStorage.setItem(LANG_KEY, lang); } catch {}
    if (lang === 'bn') setSearchParams((p) => { const n = new URLSearchParams(p); n.set('lang', 'bn'); return n; }, { replace: true });
    else setSearchParams((p) => { const n = new URLSearchParams(p); n.delete('lang'); return n; }, { replace: true });
  }, [lang, setSearchParams]);

  useEffect(() => {
    const p = searchParams.get('lang');
    if (p === 'bn' && lang !== 'bn') setLang('bn');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []); // once

  useEffect(() => {
    const unsub = subscribeToolGuides((list) => setGuides(normalize(list)));
    return unsub;
  }, []);

  const data = useMemo(() => guides ? normalize(guides) : normalize(null), [guides]);

  const categories = useMemo(() => ['All', ...Array.from(new Set(data.map((t) => t.category)))], [data]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return data.filter((t) => {
      if (category !== 'All' && t.category !== category) return false;
      if (!q) return true;
      const loc = lang === 'bn' && t.bn ? t.bn : t.en;
      return (loc.name || '').toLowerCase().includes(q)
        || (loc.tagline || '').toLowerCase().includes(q)
        || (loc.what || '').toLowerCase().includes(q)
        || (loc.options || []).some((o) => (o.label || '').toLowerCase().includes(q) || (o.desc || '').toLowerCase().includes(q));
    }).sort((a, b) => (a.order - b.order));
  }, [data, query, category, lang]);

  function scrollTo(key) {
    const el = sectionRefs.current[key];
    if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  const toolParam = searchParams.get('tool');
  useEffect(() => {
    if (toolParam && sectionRefs.current[toolParam]) {
      setTimeout(() => scrollTo(toolParam), 300);
    }
  }, [toolParam, guides]);

  return (
    <div className="min-h-screen flex flex-col bg-gray-50 dark:bg-[#0a1a0f] text-gray-900 dark:text-gray-100">
      <SiteMeta title="Tools Guide — Every tool explained | CSV Tree" description="Every CSV Tree tool — what it does, how to use it, options explained, and video tutorials. Bilingual EN/BN." keywords={['how to generate metadata', 'microstock tutorial', 'background remover guide', 'ai prompt tutorial']} />
      <ToolNav />
      <Topbar hideSidebarToggle withToolNav />

      <main className="flex-1 pt-[56px] lg:pl-[var(--toolnav-w,220px)]">
        <AdSlot slotId="tools-top" />
        {/* Hero */}
        <div className="bg-gradient-to-br from-emerald-600 via-green-600 to-teal-600 text-white">
          <div className="max-w-6xl mx-auto px-4 md:px-6 py-8 md:py-10">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
              <div className="flex items-center gap-3">
                <span className="w-11 h-11 rounded-2xl bg-white/20 backdrop-blur flex items-center justify-center shadow-sm">
                  <BookOpen size={20} />
                </span>
                <div>
                  <h1 className="text-2xl md:text-3xl font-extrabold tracking-tight">
                    {lang === 'bn' ? 'টুলস গাইড' : 'Tools Guide'}
                  </h1>
                  <p className="text-[11px] md:text-xs text-emerald-100/90 mt-0.5 max-w-xl">
                    {lang === 'bn'
                      ? 'প্রতিটি টুল কী করে, কীভাবে ব্যবহার করবেন, প্রতিটি অপশন কী — ভিডিও সহ।'
                      : 'Every tool — what it does, how to use it, and what each option means, with video tutorials.'}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <div className="flex items-center rounded-full bg-white/15 backdrop-blur p-1 text-[11px] font-bold">
                  <button type="button" onClick={() => setLang('en')} className={`px-3 py-1 rounded-full transition-colors ${lang === 'en' ? 'bg-white text-emerald-700 shadow-sm' : 'text-white/90 hover:text-white'}`}>EN</button>
                  <button type="button" onClick={() => setLang('bn')} className={`px-3 py-1 rounded-full transition-colors ${lang === 'bn' ? 'bg-white text-emerald-700 shadow-sm' : 'text-white/90 hover:text-white'}`}>BN</button>
                </div>
                <span className="hidden sm:inline-flex items-center gap-1 text-[10px] text-white/70">
                  <Languages size={12} /> {filtered.length} / {data.length} tools
                </span>
              </div>
            </div>

            <div className="mt-5 flex flex-col sm:flex-row gap-2.5">
              <div className="relative flex-1">
                <Search size={14} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-emerald-900/50" />
                <input
                  type="text"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder={lang === 'bn' ? 'টুল, অপশন বা কীওয়ার্ড খুঁজুন…' : 'Search tools, options, keywords…'}
                  className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-white text-sm font-semibold text-gray-800 placeholder:text-gray-400 outline-none shadow-sm"
                />
              </div>
              <div className="flex items-center gap-1.5 overflow-x-auto scrollbar-none py-1">
                {categories.map((c) => (
                  <button
                    key={c}
                    type="button"
                    onClick={() => setCategory(c)}
                    className={`px-3 py-1.5 rounded-full text-[11px] font-bold whitespace-nowrap transition-colors ${category === c ? 'bg-white text-emerald-700 shadow-sm' : 'bg-white/20 text-white hover:bg-white/30 backdrop-blur'}`}
                  >
                    {c}
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>

        <div className="max-w-6xl mx-auto px-4 md:px-6 py-6 flex flex-col lg:flex-row gap-6">
          {/* Left sticky nav */}
          <aside className="hidden lg:block w-56 shrink-0">
            <div className="sticky top-[72px] rounded-2xl bg-white dark:bg-gray-900 border border-gray-100 dark:border-gray-800 shadow-sm overflow-hidden">
              <div className="px-3 py-2.5 border-b border-gray-100 dark:border-gray-800 flex items-center justify-between">
                <span className="text-[10px] font-bold uppercase tracking-[0.18em] text-gray-400">{lang === 'bn' ? 'টুলস' : 'Tools'}</span>
                <span className="text-[10px] font-bold text-gray-400">{filtered.length}</span>
              </div>
              <nav className="max-h-[calc(100vh-140px)] overflow-y-auto p-1.5 space-y-0.5">
                {filtered.map((t) => {
                  const loc = lang === 'bn' && t.bn ? t.bn : t.en;
                  const Icon = ICONS[t.icon] || ICONS[t.key] || Sparkles;
                  return (
                    <button
                      key={t.key}
                      type="button"
                      onClick={() => scrollTo(t.key)}
                      className="w-full flex items-center gap-2 px-2.5 py-2 rounded-xl text-left hover:bg-gray-50 dark:hover:bg-gray-800/60 transition-colors"
                    >
                      <span className={`w-7 h-7 rounded-lg bg-gradient-to-br ${t.color} text-white flex items-center justify-center shrink-0 shadow-sm`}>
                        <Icon size={12} />
                      </span>
                      <span className="flex-1 min-w-0">
                        <span className="block text-[11px] font-bold text-gray-900 dark:text-white truncate">{loc.name || t.key}</span>
                        <span className="block text-[9px] text-gray-400 truncate">{t.category}</span>
                      </span>
                    </button>
                  );
                })}
              </nav>
            </div>
          </aside>

          {/* Content */}
          <div className="flex-1 min-w-0 space-y-5">
            {filtered.length === 0 && (
              <div className="rounded-2xl bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-700 p-10 text-center">
                <p className="text-sm font-bold text-gray-700 dark:text-gray-200">{lang === 'bn' ? 'কোনো টুল পাওয়া যায়নি' : 'No tools found'}</p>
                <p className="text-xs text-gray-500 mt-1">{lang === 'bn' ? 'অন্য কীওয়ার্ড বা ক্যাটাগরি চেষ্টা করুন।' : 'Try a different search or category.'}</p>
              </div>
            )}

            {filtered.map((t) => {
              const loc = lang === 'bn' && t.bn ? t.bn : t.en;
              const Icon = ICONS[t.icon] || ICONS[t.key] || Sparkles;
              const videoRaw = lang === 'bn' && t.videoUrlBn ? t.videoUrlBn : t.videoUrlEn || t.videoUrlEn;
              const embed = ytEmbedUrl(videoRaw);
              return (
                <section
                  key={t.key}
                  id={`guide-${t.key}`}
                  ref={(el) => { if (el) sectionRefs.current[t.key] = el; }}
                  className="scroll-mt-[72px] rounded-2xl bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-700 shadow-sm overflow-hidden"
                >
                  {/* Tool header */}
                  <div className={`bg-gradient-to-r ${t.color} p-5 md:p-6 text-white`}>
                    <div className="flex items-start gap-3">
                      <span className="w-10 h-10 rounded-xl bg-white/20 backdrop-blur flex items-center justify-center shrink-0">
                        <Icon size={18} />
                      </span>
                      <div className="flex-1 min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <h2 className="text-lg md:text-xl font-extrabold tracking-tight">{loc.name || t.key}</h2>
                          <span className="px-2 py-0.5 rounded-full bg-white/20 backdrop-blur text-[9px] font-bold uppercase tracking-wider">{t.category}</span>
                          {t.access !== 'free' && (
                            <span className="px-2 py-0.5 rounded-full bg-white text-emerald-700 text-[9px] font-bold uppercase">
                              {t.access === 'premium' ? 'Premium' : t.access}
                            </span>
                          )}
                        </div>
                        <p className="text-sm text-white/90 mt-1 leading-relaxed max-w-2xl">{loc.tagline}</p>
                      </div>
                      <Link to={t.route} className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white text-emerald-700 text-xs font-bold hover:bg-emerald-50 transition-colors shrink-0">
                        {lang === 'bn' ? 'ওপেন' : 'Open'} <ExternalLink size={12} />
                      </Link>
                    </div>
                  </div>

                  <div className="p-5 md:p-6 space-y-6">
                    <section>
                      <h4 className="text-[10px] font-bold uppercase tracking-[0.18em] text-emerald-600 dark:text-emerald-400 mb-2 flex items-center gap-1.5">
                        <Globe size={12} /> {lang === 'bn' ? 'এটি কী করে' : 'What it does'}
                      </h4>
                      <p className="text-sm text-gray-600 dark:text-gray-300 leading-relaxed">{loc.what || '—'}</p>
                    </section>

                    <section>
                      <h4 className="text-[10px] font-bold uppercase tracking-[0.18em] text-emerald-600 dark:text-emerald-400 mb-2 flex items-center gap-1.5">
                        <Play size={12} /> {lang === 'bn' ? 'কীভাবে ব্যবহার করবেন' : 'How to use it'}
                      </h4>
                      <ol className="space-y-2.5">
                        {(loc.how || []).map((step, i) => (
                          <li key={i} className="flex items-start gap-3">
                            <span className="mt-0.5 w-6 h-6 rounded-full bg-emerald-100 dark:bg-emerald-900/30 text-emerald-700 dark:text-emerald-400 text-[11px] font-bold flex items-center justify-center shrink-0">
                              {i + 1}
                            </span>
                            <span className="text-sm text-gray-600 dark:text-gray-300 leading-relaxed">{step}</span>
                          </li>
                        ))}
                        {(!loc.how || loc.how.length === 0) && (
                          <li className="text-xs text-gray-400">—</li>
                        )}
                      </ol>
                    </section>

                    <section>
                      <h4 className="text-[10px] font-bold uppercase tracking-[0.18em] text-emerald-600 dark:text-emerald-400 mb-2">
                        {lang === 'bn' ? 'অপশনগুলোর ব্যাখ্যা' : 'Options explained'}
                      </h4>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        {(loc.options || []).map((o) => (
                          <div key={o.label} className="rounded-xl bg-gray-50 dark:bg-gray-800/60 px-3 py-2.5 border border-gray-100 dark:border-gray-800">
                            <p className="text-xs font-bold text-gray-900 dark:text-white">{o.label}</p>
                            <p className="text-[11px] text-gray-500 dark:text-gray-400 leading-relaxed mt-0.5">{o.desc}</p>
                          </div>
                        ))}
                        {(!loc.options || loc.options.length === 0) && (
                          <p className="text-xs text-gray-400">—</p>
                        )}
                      </div>
                    </section>

                    {embed ? (
                      <section>
                        <h4 className="text-[10px] font-bold uppercase tracking-[0.18em] text-emerald-600 dark:text-emerald-400 mb-2 flex items-center gap-1.5">
                          <Play size={12} /> {lang === 'bn' ? 'ভিডিও টিউটোরিয়াল' : 'Video tutorial'}
                        </h4>
                        <div className="rounded-xl overflow-hidden border border-gray-200 dark:border-gray-700 bg-black aspect-video">
                          <iframe
                            src={embed}
                            title={`${loc.name} tutorial`}
                            className="w-full h-full"
                            allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                            allowFullScreen
                            loading="lazy"
                          />
                        </div>
                      </section>
                    ) : (
                      <section className="rounded-xl border border-dashed border-gray-200 dark:border-gray-700 bg-gray-50 dark:bg-gray-800/30 p-4 text-center">
                        <p className="text-xs text-gray-500 dark:text-gray-400">
                          {lang === 'bn' ? 'ভিডিও টিউটোরিয়াল শীঘ্রই আসছে।' : 'Video tutorial coming soon.'}
                        </p>
                        <Link to={t.route} className="mt-2 inline-flex items-center gap-1.5 text-xs font-bold text-emerald-600 dark:text-emerald-400 hover:underline">
                          {lang === 'bn' ? 'টুল ওপেন করুন' : 'Open tool'} <ArrowRight size={12} />
                        </Link>
                      </section>
                    )}

                    <div className="pt-2 flex items-center gap-2">
                      <Link to={t.route} className="inline-flex items-center gap-1.5 text-xs font-bold text-emerald-600 dark:text-emerald-400 hover:underline">
                        {lang === 'bn' ? 'টুল ওপেন করুন' : 'Open tool'} <ArrowRight size={12} />
                      </Link>
                      <span className="text-gray-300 dark:text-gray-600">·</span>
                      <span className="text-[11px] text-gray-400">{t.route}</span>
                    </div>
                  </div>
                </section>
              );
            })}
          </div>
        </div>

        <AdSlot slotId="tools-bottom" />
        <Footer />
      </main>
    </div>
  );
}
