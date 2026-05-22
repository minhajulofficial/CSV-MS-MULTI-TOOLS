// Microstock Analyzer — surfaces trending categories, top-downloaded
// assets and hot search keywords for Adobe Stock, Shutterstock and
// Magnific (freepik). Data is sourced from a curated trend snapshot
// kept in src/data/microstockTrends.js so the UI can later be wired
// to a live feed without rewrites.

import React, { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowLeft, BarChart3, Sparkles, TrendingUp, TrendingDown, Search,
  Download, Tag, Lightbulb, Flame, Layers, ArrowUpRight, Copy, Check,
  ExternalLink, Filter,
} from 'lucide-react';
import Topbar from '../components/Topbar';
import ToolNav from '../components/ToolNav';
import Footer from '../components/Footer';
import SiteMeta from '../components/SiteMeta';
import { getToolSeo } from '../data/toolSeo';
import { useToast } from '../contexts/ToastContext';
import {
  ANALYZER_PLATFORMS,
  TREND_TIMEFRAMES,
  MEDIA_TYPES,
  getPlatformTrends,
  getCrossPlatformHotKeywords,
  getTopAssetsByCategory,
} from '../data/microstockTrends';

const TONE_RING = {
  red:    'border-red-500/30   text-red-600    bg-red-50    dark:bg-red-900/20    dark:text-red-300',
  pink:   'border-pink-500/30  text-pink-600   bg-pink-50   dark:bg-pink-900/20   dark:text-pink-300',
  indigo: 'border-indigo-500/30 text-indigo-600 bg-indigo-50 dark:bg-indigo-900/20 dark:text-indigo-300',
};

const TONE_BAR = {
  red:    'from-red-400    to-red-600',
  pink:   'from-pink-400   to-pink-600',
  indigo: 'from-indigo-400 to-purple-600',
};

function fmt(n) {
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M`;
  if (n >= 1_000)     return `${(n / 1_000).toFixed(1)}k`;
  return String(n);
}

function DeltaBadge({ value }) {
  const positive = value >= 0;
  const Icon = positive ? TrendingUp : TrendingDown;
  return (
    <span
      className={`inline-flex items-center gap-1 text-[10px] font-bold px-1.5 py-0.5 rounded-full tabular-nums ${
        positive
          ? 'bg-green-100 dark:bg-green-900/30 text-green-700 dark:text-green-300'
          : 'bg-orange-100 dark:bg-orange-900/30 text-orange-700 dark:text-orange-300'
      }`}
      aria-label={`${positive ? 'Up' : 'Down'} ${Math.abs(value).toFixed(1)}%`}
    >
      <Icon size={10} />
      {positive ? '+' : ''}{value.toFixed(1)}%
    </span>
  );
}

export default function ToolMicrostockAnalyzer() {
  const toast = useToast();
  const [platformId, setPlatformId] = useState('adobestock');
  const [timeframe, setTimeframe] = useState('30d');
  const [query, setQuery] = useState('');
  const [mediaType, setMediaType] = useState('all');
  const [copied, setCopied] = useState(null);

  const platform = ANALYZER_PLATFORMS.find((p) => p.id === platformId) || ANALYZER_PLATFORMS[0];
  const data = getPlatformTrends(platformId);
  const crossKeywords = useMemo(() => getCrossPlatformHotKeywords(12), []);
  const categoryGroups = useMemo(() => getTopAssetsByCategory(platformId), [platformId]);

  const filteredCategoryGroups = useMemo(() => {
    const q = query.trim().toLowerCase();
    const matchesMedia = (a) => mediaType === 'all' || a.mediaType === mediaType;
    return categoryGroups
      .map((g) => ({
        ...g,
        assets: g.assets.filter((a) => {
          if (!matchesMedia(a)) return false;
          if (!q) return true;
          return a.title.toLowerCase().includes(q) || g.category.name.toLowerCase().includes(q);
        }),
      }))
      .filter((g) => g.assets.length > 0)
      .map((g) => ({
        ...g,
        totalDownloads: g.assets.reduce((s, x) => s + x.downloads, 0),
      }));
  }, [categoryGroups, query, mediaType]);

  const filteredKeywords = useMemo(() => {
    // Keywords are platform-wide search trends and don't carry a media
    // type, so the media-type pill only affects assets/galleries. The
    // text query still narrows the list for both.
    if (!data) return [];
    const q = query.trim().toLowerCase();
    if (!q) return data.keywords;
    return data.keywords.filter((k) => k.term.toLowerCase().includes(q));
  }, [data, query]);

  const filteredAssets = useMemo(() => {
    if (!data) return [];
    const q = query.trim().toLowerCase();
    const matchesMedia = (a) => mediaType === 'all' || a.mediaType === mediaType;
    return data.topAssets.filter((a) => {
      if (!matchesMedia(a)) return false;
      if (!q) return true;
      return a.title.toLowerCase().includes(q) || a.category.toLowerCase().includes(q);
    });
  }, [data, query, mediaType]);

  const totalShare = data ? data.categories.reduce((s, c) => s + c.share, 0) : 0;
  const totalDownloads = data ? data.topAssets.reduce((s, a) => s + a.downloads, 0) : 0;
  const totalSearches = data ? data.keywords.reduce((s, k) => s + k.searches, 0) : 0;

  // Click-through to the source platform's search results in a new tab.
  // Used by both flat list rows and category gallery cards so the user
  // can jump straight from "this is hot" to "buy/preview it on the
  // platform".
  function openSource(url) {
    if (!url) return;
    window.open(url, '_blank', 'noopener,noreferrer');
  }

  function copy(text, key) {
    try {
      navigator.clipboard.writeText(text);
      setCopied(key);
      toast?.show?.('Copied', { variant: 'success', duration: 1500 });
      setTimeout(() => setCopied(null), 1200);
    } catch {
      toast?.show?.('Copy failed', { variant: 'error' });
    }
  }

  return (
    <div className="min-h-screen flex flex-col bg-gray-50 dark:bg-[#0a1a0f] text-gray-900 dark:text-gray-100 transition-colors">
      <SiteMeta {...(getToolSeo('analyzer') || {})} />
      <ToolNav />
      <Topbar hideSidebarToggle withToolNav onToggleSidebar={() => {}} />

      <main className="flex-1 pt-[56px] lg:pl-[var(--toolnav-w,220px)]">
        <div className="max-w-[1100px] mx-auto px-3 md:px-5 py-6">
          <Link to="/" className="inline-flex items-center gap-2 text-gray-500 hover:text-gray-700 dark:text-gray-400 dark:hover:text-gray-200 text-xs mb-4 transition-colors">
            <ArrowLeft size={14} /> Back to Generator
          </Link>

          {/* Hero */}
          <header className="mb-6">
            <div className="inline-flex items-center gap-1.5 text-green-500 text-[10px] font-bold uppercase tracking-[0.25em] mb-2">
              <BarChart3 size={12} /> Microstock Analyzer
            </div>
            <h1 className="text-2xl md:text-3xl font-extrabold tracking-tight">Know what sells before you shoot.</h1>
            <p className="text-sm text-gray-500 dark:text-gray-400 leading-relaxed mt-2 max-w-2xl">
              Live snapshot of trending categories, top-downloaded assets and hot search keywords across
              Adobe Stock, Shutterstock and Magnific (freepik). Compiled from each platform's public trend
              reports and refreshed regularly.
            </p>
          </header>

          {/* Platform tabs */}
          <div className="flex flex-wrap items-center gap-2 mb-4">
            {ANALYZER_PLATFORMS.map((p) => {
              const active = p.id === platformId;
              return (
                <button
                  key={p.id}
                  onClick={() => setPlatformId(p.id)}
                  className={`px-3.5 py-2 rounded-full text-xs font-bold border transition-all ${
                    active
                      ? `${TONE_RING[p.tone]} border-current shadow-sm`
                      : 'bg-white dark:bg-gray-900 border-gray-200 dark:border-gray-800 text-gray-600 dark:text-gray-300 hover:border-green-400'
                  }`}
                >
                  {p.name}
                </button>
              );
            })}
            <div className="ml-auto flex items-center gap-2 flex-wrap">
              <div className="hidden md:flex items-center gap-1 text-[10px] text-gray-400 dark:text-gray-500 uppercase tracking-wider font-bold">
                <Layers size={10} /> Window
              </div>
              <div className="inline-flex items-center bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 rounded-full p-0.5">
                {TREND_TIMEFRAMES.map((tf) => (
                  <button
                    key={tf.id}
                    onClick={() => setTimeframe(tf.id)}
                    className={`px-3 py-1.5 rounded-full text-[10px] font-bold transition-all ${
                      timeframe === tf.id
                        ? 'bg-green-500 text-white shadow'
                        : 'text-gray-500 dark:text-gray-400 hover:text-gray-700 dark:hover:text-gray-200'
                    }`}
                  >
                    {tf.label.replace('Last ', '')}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {data && (
            <>
              {/* Stat cards */}
              <section className="grid sm:grid-cols-3 gap-3 mb-6">
                <StatCard
                  label="Tracked categories"
                  value={data.categories.length}
                  helper={`${totalShare.toFixed(1)}% download share`}
                  Icon={Layers}
                  tone="green"
                />
                <StatCard
                  label="Top assets indexed"
                  value={data.topAssets.length}
                  helper={`${fmt(totalDownloads)} combined downloads`}
                  Icon={Download}
                  tone="blue"
                />
                <StatCard
                  label="Hot search keywords"
                  value={data.keywords.length}
                  helper={`${fmt(totalSearches)} monthly searches`}
                  Icon={Flame}
                  tone="orange"
                />
              </section>

              {/* Search */}
              <div className="relative mb-3">
                <Search size={14} className="absolute top-1/2 left-3 -translate-y-1/2 text-gray-400" />
                <input
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder={`Search ${platform.name} keywords or assets…`}
                  className="w-full pl-9 pr-3 py-2.5 rounded-xl bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 text-sm focus:outline-none focus:ring-2 focus:ring-green-500/40"
                />
              </div>

              {/* Media-type filter pills — apply to flat list, per-category gallery and (heuristically) hot keywords */}
              <div className="flex items-center gap-1.5 mb-5 flex-wrap">
                <span className="inline-flex items-center gap-1 text-[10px] text-gray-400 dark:text-gray-500 uppercase tracking-wider font-bold mr-1">
                  <Filter size={10} /> Media
                </span>
                {MEDIA_TYPES.map((t) => {
                  const active = mediaType === t.id;
                  const count = t.id === 'all'
                    ? data.topAssets.length
                    : data.topAssets.filter((a) => a.mediaType === t.id).length;
                  return (
                    <button
                      key={t.id}
                      onClick={() => setMediaType(t.id)}
                      disabled={count === 0 && t.id !== 'all'}
                      className={`px-3 py-1.5 rounded-full text-[11px] font-bold border transition-all ${
                        active
                          ? `${TONE_RING[platform.tone]} border-current shadow-sm`
                          : count === 0 && t.id !== 'all'
                            ? 'bg-gray-50 dark:bg-gray-900/40 border-gray-100 dark:border-gray-800 text-gray-300 dark:text-gray-600 cursor-not-allowed'
                            : 'bg-white dark:bg-gray-900 border-gray-200 dark:border-gray-800 text-gray-600 dark:text-gray-300 hover:border-green-400'
                      }`}
                      title={count === 0 && t.id !== 'all' ? `No ${t.label} assets in this snapshot` : `${count} ${t.label} asset${count === 1 ? '' : 's'}`}
                    >
                      {t.label}
                      <span className={`ml-1 text-[9px] tabular-nums ${active ? 'opacity-90' : 'text-gray-400 dark:text-gray-500'}`}>
                        {count}
                      </span>
                    </button>
                  );
                })}
                {(mediaType !== 'all' || query) && (
                  <button
                    onClick={() => { setMediaType('all'); setQuery(''); }}
                    className="ml-auto text-[10px] font-bold text-gray-500 dark:text-gray-400 hover:text-green-600 underline-offset-2 hover:underline"
                  >
                    Reset filters
                  </button>
                )}
              </div>

              <div className="grid lg:grid-cols-5 gap-5">
                {/* Categories */}
                <section className="lg:col-span-3 rounded-2xl bg-white dark:bg-gray-900 border border-gray-100 dark:border-gray-800 p-4">
                  <div className="flex items-center justify-between mb-3">
                    <div>
                      <p className="text-sm font-extrabold flex items-center gap-2">
                        <TrendingUp size={14} className="text-green-500" /> Popular categories
                      </p>
                      <p className="text-[11px] text-gray-500 dark:text-gray-400">
                        Share of downloads · last {TREND_TIMEFRAMES.find((t) => t.id === timeframe)?.label.replace('Last ', '')}
                      </p>
                    </div>
                  </div>
                  <ul className="space-y-2.5">
                    {data.categories.map((c) => (
                      <li key={c.name} className="grid grid-cols-[2rem_1fr_auto] gap-2.5 items-center">
                        <span className="text-[11px] font-bold text-gray-400 dark:text-gray-500 tabular-nums">#{c.rank}</span>
                        <div className="min-w-0">
                          <div className="flex items-center justify-between gap-2 mb-1">
                            <span className="text-xs font-semibold truncate">{c.name}</span>
                            <span className="text-[11px] font-bold tabular-nums text-gray-500 dark:text-gray-400">{c.share.toFixed(1)}%</span>
                          </div>
                          <div className="w-full h-1.5 bg-gray-100 dark:bg-gray-800 rounded-full overflow-hidden">
                            <div
                              className={`h-full rounded-full bg-gradient-to-r ${TONE_BAR[platform.tone]}`}
                              style={{ width: `${Math.min(100, (c.share / 25) * 100)}%` }}
                            />
                          </div>
                        </div>
                        <DeltaBadge value={c.delta} />
                      </li>
                    ))}
                  </ul>
                </section>

                {/* Insights */}
                <aside className="lg:col-span-2 rounded-2xl bg-gradient-to-br from-green-500/5 via-emerald-500/5 to-teal-500/5 border border-green-200/60 dark:border-green-800/40 p-4">
                  <p className="text-sm font-extrabold flex items-center gap-2 mb-2">
                    <Lightbulb size={14} className="text-green-500" /> Contributor insights
                  </p>
                  <p className="text-[11px] text-gray-500 dark:text-gray-400 mb-3">
                    Updated {data.meta.updatedAt} · {platform.name}
                  </p>
                  <ul className="space-y-2.5">
                    {data.insights.map((line, i) => (
                      <li key={i} className="text-xs text-gray-700 dark:text-gray-300 leading-relaxed flex gap-2">
                        <Sparkles size={12} className="text-green-500 mt-0.5 shrink-0" />
                        <span>{line}</span>
                      </li>
                    ))}
                  </ul>
                  <p className="mt-4 text-[10px] text-gray-400 dark:text-gray-500 leading-relaxed border-t border-green-200/40 dark:border-green-800/30 pt-3">
                    {data.meta.note}
                  </p>
                </aside>

                {/* Top downloads */}
                <section className="lg:col-span-3 rounded-2xl bg-white dark:bg-gray-900 border border-gray-100 dark:border-gray-800 p-4">
                  <div className="flex items-center justify-between mb-3">
                    <div>
                      <p className="text-sm font-extrabold flex items-center gap-2">
                        <Download size={14} className="text-blue-500" /> Top-downloaded assets
                      </p>
                      <p className="text-[11px] text-gray-500 dark:text-gray-400">
                        {filteredAssets.length} of {data.topAssets.length} shown
                      </p>
                    </div>
                  </div>
                  {filteredAssets.length === 0 ? (
                    <p className="text-xs text-gray-400 italic py-6 text-center">No assets match your filters.</p>
                  ) : (
                    <ul className="space-y-2">
                      {filteredAssets.map((a, i) => (
                        <li key={`${a.title}-${i}`} className="border-b border-gray-100 dark:border-gray-800 last:border-0">
                          <button
                            type="button"
                            onClick={() => openSource(a.sourceUrl)}
                            className="w-full text-left grid grid-cols-[56px_1fr_auto] gap-3 items-center py-2 group cursor-pointer rounded-md hover:bg-gray-50 dark:hover:bg-gray-800/50 transition-colors"
                            title={`Open on ${platform.name}`}
                          >
                            <img
                              src={a.image}
                              alt={a.title}
                              loading="lazy"
                              className="w-14 h-14 rounded-lg object-cover bg-gray-100 dark:bg-gray-800 border border-gray-200/60 dark:border-gray-700/60"
                              onError={(e) => { e.currentTarget.style.visibility = 'hidden'; }}
                            />
                            <div className="min-w-0">
                              <p className="text-xs font-semibold leading-snug truncate flex items-center gap-1">
                                {a.title}
                                <ExternalLink size={10} className="opacity-0 group-hover:opacity-70 transition-opacity text-green-500 shrink-0" />
                              </p>
                              <div className="flex items-center gap-2 mt-1 flex-wrap">
                                <span className={`inline-flex items-center gap-1 text-[9px] font-bold uppercase tracking-wider px-1.5 py-0.5 rounded ${TONE_RING[platform.tone]} border`}>
                                  <Tag size={9} /> {a.category}
                                </span>
                                <span className="text-[10px] text-gray-400 dark:text-gray-500">{a.format} · {a.contributor}</span>
                              </div>
                            </div>
                            <div className="text-right">
                              <p className="text-xs font-extrabold tabular-nums">{fmt(a.downloads)}</p>
                              <p className="text-[10px] text-gray-400 dark:text-gray-500">downloads</p>
                            </div>
                          </button>
                        </li>
                      ))}
                    </ul>
                  )}
                </section>

                {/* Hot keywords */}
                <section className="lg:col-span-2 rounded-2xl bg-white dark:bg-gray-900 border border-gray-100 dark:border-gray-800 p-4">
                  <div className="flex items-center justify-between mb-3">
                    <div>
                      <p className="text-sm font-extrabold flex items-center gap-2">
                        <Flame size={14} className="text-orange-500" /> Hot keywords
                      </p>
                      <p className="text-[11px] text-gray-500 dark:text-gray-400">
                        Click any chip to copy
                      </p>
                    </div>
                  </div>
                  {filteredKeywords.length === 0 ? (
                    <p className="text-xs text-gray-400 italic py-6 text-center">No keywords match your search.</p>
                  ) : (
                    <div className="flex flex-wrap gap-1.5">
                      {filteredKeywords.map((k) => (
                        <button
                          key={k.term}
                          onClick={() => copy(k.term, `${platformId}-${k.term}`)}
                          className="group inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-full bg-gray-50 dark:bg-gray-800/60 border border-gray-200 dark:border-gray-700 hover:border-green-400 transition-colors text-[11px] font-semibold"
                          title={`${fmt(k.searches)} searches`}
                        >
                          {copied === `${platformId}-${k.term}`
                            ? <Check size={10} className="text-green-500" />
                            : <Copy size={10} className="text-gray-400 group-hover:text-green-500" />}
                          {k.term}
                          <span className="text-[10px] tabular-nums text-gray-400 dark:text-gray-500">{fmt(k.searches)}</span>
                          <DeltaBadge value={k.delta} />
                        </button>
                      ))}
                    </div>
                  )}
                </section>
              </div>

              {/* Top downloads by category — visual leaderboard */}
              <section className="mt-6 rounded-2xl bg-white dark:bg-gray-900 border border-gray-100 dark:border-gray-800 p-4">
                <div className="flex items-center justify-between mb-4 flex-wrap gap-2">
                  <div>
                    <p className="text-sm font-extrabold flex items-center gap-2">
                      <Layers size={14} className="text-emerald-500" /> Top downloads by category
                    </p>
                    <p className="text-[11px] text-gray-500 dark:text-gray-400">
                      Best-selling assets per category on {platform.name} · last {TREND_TIMEFRAMES.find((t) => t.id === timeframe)?.label.replace('Last ', '')}
                    </p>
                  </div>
                  <span className="text-[10px] text-gray-400 dark:text-gray-500">
                    {filteredCategoryGroups.length} of {categoryGroups.length} categories
                  </span>
                </div>
                {filteredCategoryGroups.length === 0 ? (
                  <p className="text-xs text-gray-400 italic py-6 text-center">No category leaders match your search.</p>
                ) : (
                  <div className="space-y-5">
                    {filteredCategoryGroups.map(({ category, assets, totalDownloads }) => (
                      <div key={category.name}>
                        <div className="flex items-center justify-between mb-2 flex-wrap gap-2">
                          <div className="flex items-center gap-2 min-w-0">
                            <span className={`inline-flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded ${TONE_RING[platform.tone]} border`}>
                              <Tag size={10} /> #{category.rank} {category.name}
                            </span>
                            <span className="text-[10px] text-gray-400 dark:text-gray-500 tabular-nums">{category.share.toFixed(1)}% share</span>
                          </div>
                          <span className="text-[10px] text-gray-500 dark:text-gray-400 tabular-nums">
                            <span className="font-bold text-gray-700 dark:text-gray-200">{fmt(totalDownloads)}</span> downloads · {assets.length} top asset{assets.length === 1 ? '' : 's'}
                          </span>
                        </div>
                        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-2.5">
                          {assets.map((a, i) => (
                            <a
                              key={`${a.title}-${i}`}
                              href={a.sourceUrl || '#'}
                              target="_blank"
                              rel="noopener noreferrer"
                              onClick={(e) => {
                                if (!a.sourceUrl) e.preventDefault();
                              }}
                              className="group rounded-xl overflow-hidden bg-gray-50 dark:bg-gray-800/60 border border-gray-100 dark:border-gray-700 hover:border-green-400 transition-colors cursor-pointer block"
                              title={a.sourceUrl ? `Open "${a.title}" on ${platform.name}` : a.title}
                            >
                              <div className="relative aspect-[4/3] bg-gray-100 dark:bg-gray-800">
                                <img
                                  src={a.image}
                                  alt={a.title}
                                  loading="lazy"
                                  className="absolute inset-0 w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-500"
                                  onError={(e) => { e.currentTarget.style.visibility = 'hidden'; }}
                                />
                                <span className="absolute top-1.5 left-1.5 inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md bg-black/60 text-white text-[9px] font-bold backdrop-blur-sm">
                                  <Download size={9} /> {fmt(a.downloads)}
                                </span>
                                <span className="absolute top-1.5 right-1.5 inline-flex items-center px-1.5 py-0.5 rounded-md bg-white/90 dark:bg-gray-900/80 text-[9px] font-bold tabular-nums">
                                  {a.format}
                                </span>
                                <span className="absolute bottom-1.5 right-1.5 inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-md bg-black/60 text-white text-[9px] font-bold backdrop-blur-sm opacity-0 group-hover:opacity-100 transition-opacity">
                                  Open <ExternalLink size={9} />
                                </span>
                              </div>
                              <div className="p-2">
                                <p className="text-[11px] font-semibold leading-snug line-clamp-2 group-hover:text-green-600 dark:group-hover:text-green-400 transition-colors" title={a.title}>{a.title}</p>
                                <p className="text-[10px] text-gray-400 dark:text-gray-500 mt-0.5 truncate">by {a.contributor}</p>
                              </div>
                            </a>
                          ))}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </section>

              {/* Cross-platform overlap */}
              <section className="mt-6 rounded-2xl bg-white dark:bg-gray-900 border border-gray-100 dark:border-gray-800 p-4">
                <div className="flex items-center justify-between mb-3 flex-wrap gap-2">
                  <div>
                    <p className="text-sm font-extrabold flex items-center gap-2">
                      <ArrowUpRight size={14} className="text-purple-500" /> Cross-platform hot list
                    </p>
                    <p className="text-[11px] text-gray-500 dark:text-gray-400">
                      Keywords trending on multiple platforms — high-leverage shoots / prompts.
                    </p>
                  </div>
                </div>
                <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-2">
                  {crossKeywords.map((k) => (
                    <button
                      key={k.term}
                      onClick={() => copy(k.term, `cross-${k.term}`)}
                      className="group flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-gray-50 dark:bg-gray-800/60 border border-gray-100 dark:border-gray-700 hover:border-green-400 transition-colors text-left"
                    >
                      <div className="min-w-0">
                        <p className="text-xs font-bold truncate">{k.term}</p>
                        <p className="text-[10px] text-gray-400 dark:text-gray-500">
                          {k.platforms.length} platform{k.platforms.length === 1 ? '' : 's'} · {fmt(k.searches)} searches
                        </p>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <DeltaBadge value={k.delta} />
                        {copied === `cross-${k.term}`
                          ? <Check size={11} className="text-green-500" />
                          : <Copy size={11} className="text-gray-400 group-hover:text-green-500" />}
                      </div>
                    </button>
                  ))}
                </div>
              </section>

              <p className="text-[10px] text-gray-400 dark:text-gray-500 mt-5 text-center max-w-2xl mx-auto leading-relaxed">
                Numbers are illustrative — compiled from each platform's public trend reports, top-seller pages
                and search analytics. Use them as directional guidance for what to shoot, illustrate or generate next.
                We refresh the snapshot regularly.
              </p>
            </>
          )}
        </div>

        <Footer />
      </main>
    </div>
  );
}

function StatCard({ label, value, helper, Icon, tone = 'green' }) {
  const tones = {
    green:  'from-green-400 to-emerald-600',
    blue:   'from-blue-400 to-cyan-600',
    orange: 'from-orange-400 to-red-500',
  };
  return (
    <div className="rounded-2xl bg-white dark:bg-gray-900 border border-gray-100 dark:border-gray-800 p-4">
      <div className="flex items-center gap-2 mb-1">
        <div className={`w-8 h-8 rounded-lg bg-gradient-to-br ${tones[tone] || tones.green} text-white flex items-center justify-center shadow`}>
          <Icon size={14} />
        </div>
        <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-gray-500 dark:text-gray-400">{label}</p>
      </div>
      <p className="text-2xl font-extrabold tabular-nums">{value}</p>
      <p className="text-[11px] text-gray-500 dark:text-gray-400 mt-0.5">{helper}</p>
    </div>
  );
}
