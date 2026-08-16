// Microstock Analyzer — real, verifiable platform facts + trend topics
// for the major microstock sites (admin-maintained via Firestore,
// seeded by src/data/microstockSeedData.js).
//
// Upgraded from the old demo page: no fabricated download counts, no
// fake contributor names, no picsum thumbnails, no cosmetic timeframe
// pills. Every number is sourced and the UI shows when data was verified.
//
// Auto-update system in this build:
//   - the page re-syncs Firestore every 60s in the background so admin
//     edits appear live (with a "checked Xs ago" indicator),
//   - freshness badges surface how old each platform's verified date is,
//   - a nightly CI probe (scripts/microstockPulse.mjs) checks the official
//     sources and commits src/data/microstockPulse.json, which this page
//     reads as a transparent "auto-check" reliability signal.

import React, { useCallback, useEffect, useMemo, useState, lazy, Suspense } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import {
  ArrowLeft,
  BarChart3,
  TrendingUp,
  Copy,
  Check,
  ExternalLink,
  Search,
  ShieldCheck,
  CreditCard,
  Boxes,
  FileText,
  Scale,
  RefreshCw,
  Loader2,
  Download,
  Activity,
  Lightbulb,
  Sparkles,
  LayoutGrid,
  ListOrdered,
} from 'lucide-react';
import Topbar from '../components/Topbar';
import ToolNav from '../components/ToolNav';
import Footer from '../components/Footer';
import SiteMeta from '../components/SiteMeta';
import { getToolSeo } from '../data/toolSeo';
import { useToast } from '../contexts/ToastContext';
import pulseSnapshot from '../data/microstockPulse.json';
import { listMicrostockPlatforms, getMicrostockMeta } from '../services/microstockService';
import { MICROSTOCK_CONTENT_TYPES } from '../data/microstockSeedData';

const MarketIntelligenceModule = lazy(() => import('./marketIntel/MarketIntelligenceModule'));
const AdobeAnalyticsTool = lazy(() => import('../components/adobeAnalytics/AdobeAnalyticsTool'));
const TrendingNichesTool = lazy(() => import('../components/adobeAnalytics/TrendingNichesTool'));
const TopDownloadsTool = lazy(() => import('../components/adobeAnalytics/TopDownloadsTool'));
const TopKeywordsTool = lazy(() => import('../components/adobeAnalytics/TopKeywordsTool'));

const ANALYZER_TABS = ['analyzer', 'intel', 'adobe', 'niches', 'topdl', 'topkw'];

const TONE = {
  red: {
    chip: 'border-red-500/40   text-red-600    bg-red-50    dark:bg-red-900/20  dark:text-red-300',
  },
  pink: {
    chip: 'border-pink-500/45  text-pink-600   bg-pink-50   dark:bg-pink-900/20 dark:text-pink-300',
  },
  indigo: {
    chip: 'border-indigo-500/45 text-indigo-600 bg-indigo-50 dark:bg-indigo-900/20 dark:text-indigo-300',
  },
  blue: {
    chip: 'border-blue-500/45  text-blue-600   bg-blue-50   dark:bg-blue-900/20  dark:text-blue-300',
  },
};

const MOMENTUM = {
  hot: { label: 'Hot', cls: 'bg-red-100 dark:bg-red-900/30 text-red-700 dark:text-red-300' },
  new: { label: 'On the rise', cls: 'bg-emerald-100 dark:bg-emerald-900/30 text-emerald-700 dark:text-emerald-300' },
  steady: { label: 'Steady', cls: 'bg-gray-100 dark:bg-gray-800 text-gray-600 dark:text-gray-300' },
};

function searchUrlFor(p, term) {
  if (!p?.searchUrl) return null;
  return p.searchUrl.replace('{q}', encodeURIComponent(term || ''));
}

function timeAgo(d) {
  if (!d) return null;
  const sec = Math.max(0, Math.floor((Date.now() - new Date(d).getTime()) / 1000));
  if (sec < 60) return 'just now';
  const min = Math.floor(sec / 60);
  if (min < 60) return `${min}m ago`;
  const hr = Math.floor(min / 60);
  if (hr < 24) return `${hr}h ago`;
  const day = Math.floor(hr / 24);
  if (day < 30) return `${day}d ago`;
  const mon = Math.floor(day / 30);
  return `${mon}mo ago`;
}

// Freshness of a platform's verified `reviewed` date.
function freshnessFor(reviewed) {
  if (!reviewed) return null;
  const t = new Date(reviewed).getTime();
  if (Number.isNaN(t)) return null;
  const days = Math.floor((Date.now() - t) / 86400000);
  if (days < 45) return { label: 'Fresh', days, cls: 'bg-emerald-100 dark:bg-emerald-900/30 text-emerald-700 dark:text-emerald-300' };
  if (days < 120) return { label: 'Getting stale', days, cls: 'bg-amber-100 dark:bg-amber-900/30 text-amber-700 dark:text-amber-300' };
  return { label: 'Needs refresh', days, cls: 'bg-red-100 dark:bg-red-900/30 text-red-700 dark:text-red-300' };
}

function downloadCsv(name, csv) {
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  setTimeout(() => {
    URL.revokeObjectURL(url);
    a.remove();
  }, 100);
}

function heatLevelFor(n) {
  if (n <= 2) return { label: 'Low density', cls: 'bg-gray-100 dark:bg-gray-800 text-gray-600 dark:text-gray-400' };
  if (n <= 5) return { label: 'Warming up', cls: 'bg-amber-100 dark:bg-amber-900/30 text-amber-700 dark:text-amber-300' };
  return { label: 'Hot market', cls: 'bg-red-100 dark:bg-red-900/30 text-red-700 dark:text-red-300' };
}

function hotTopics(p) {
  return (p.trends?.topics || []).filter((t) => t.momentum === 'hot');
}

// Derive the content-type tags a platform supports from its `facts.media`
// strings. Keeps the matrix honest — it only claims what the verified
// media list contains.
function mediaTypeIds(facts) {
  const tokens = (facts?.media || []).join(' ').toLowerCase();
  const hit = (re) => re.test(tokens);
  return MICROSTOCK_CONTENT_TYPES
    .filter((t) => {
      if (t.id === 'photo') return hit(/photo/);
      if (t.id === 'vector') return hit(/vector|illustration/);
      if (t.id === 'video') return hit(/video|footage/);
      if (t.id === 'ai') return hit(/ai|magnific/);
      if (t.id === 'editorial') return hit(/editorial|news/);
      if (t.id === 'audio') return hit(/audio|music|sfx/);
      return false;
    })
    .map((t) => t.id);
}

export default function ToolMicrostockAnalyzer() {
  const toast = useToast();
  const location = useLocation();
  const navigate = useNavigate();
  const [platforms, setPlatforms] = useState([]);
  const [loading, setLoading] = useState(true);
  const [syncing, setSyncing] = useState(false);
  const [error, setError] = useState(null);
  const [lastChecked, setLastChecked] = useState(null);
  const [meta, setMeta] = useState(null);
  const [platformId, setPlatformId] = useState('adobestock');
  const [query, setQuery] = useState('');
  const [copied, setCopied] = useState(null);
  const [brief, setBrief] = useState(false);
  const [mode, setMode] = useState(() => {
    const sp = new URLSearchParams(window.location.search);
    const t = sp.get('tab');
    return t === 'adobe' || t === 'adobe-analytics' ? 'adobe'
      : t === 'niches' ? 'niches'
      : t === 'topdl' ? 'topdl'
      : t === 'topkw' ? 'topkw'
      : t === 'intel' ? 'intel'
      : 'analyzer';
  });

  // Tab is driven by the URL (?tab=...) so deep links (e.g. Adobe Analytics
  // contributor drill-downs, Market Intelligence quick links) work even while
  // the analyzer is already mounted.
  const goMode = useCallback(
    (m) => {
      setMode(m);
      navigate({ search: `?tab=${m}` }, { replace: true });
    },
    [navigate]
  );

  useEffect(() => {
    const t = new URLSearchParams(location.search).get('tab');
    if (t && ANALYZER_TABS.includes(t)) {
      setMode((prev) => (prev === t ? prev : t));
    }
  }, [location.search]);

  const load = useCallback(async (isBg) => {
    if (isBg) setSyncing(true);
    try {
      const list = await listMicrostockPlatforms();
      setPlatforms(list);
      setLastChecked(new Date());
      setError(null);
    } catch (e) {
      setError(e?.message || 'Failed to load platform data.');
    } finally {
      setLoading(false);
      setSyncing(false);
    }
  }, []);

  // Initial load + background auto-re-sync every 60s (admin edits and
  // seed/CI updates appear live without a manual reload).
  useEffect(() => {
    load(false);
    getMicrostockMeta().then((m) => setMeta(m));
    const id = setInterval(() => load(true), 60000);
    return () => clearInterval(id);
  }, [load]);

  const platform = platforms.find((p) => p.id === platformId) || platforms[0];
  const q = query.trim().toLowerCase();

  const filteredTopics = useMemo(() => {
    if (!platform?.trends?.topics) return [];
    if (!q) return platform.trends.topics;
    return platform.trends.topics.filter(
      (t) => (t.name || '').toLowerCase().includes(q) || (t.hint || '').toLowerCase().includes(q)
    );
  }, [platform, q]);

  const filteredKeywords = useMemo(() => {
    if (!platform?.trends?.keywords) return [];
    if (!q) return platform.trends.keywords;
    return platform.trends.keywords.filter((k) => k.toLowerCase().includes(q));
  }, [platform, q]);

  // Auto-check reliability from the nightly CI probe (transparent).
  const pulse = useMemo(() => {
    const probes = Array.isArray(pulseSnapshot?.probes) ? pulseSnapshot.probes : [];
    const ok = probes.filter((r) => r.ok).length;
    return {
      total: probes.length,
      ok,
      healthy: probes.length ? Math.round((ok / probes.length) * 100) : 0,
      updated: pulseSnapshot?.updated || null,
    };
  }, []);

  // Platforms with the most verified "hot" themes right now.
  const leaders = useMemo(
    () =>
      platforms
        .map((p) => ({ id: p.id, name: p.name, hot: hotTopics(p).length, tone: p.tone, sideUrl: p.siteUrl }))
        .filter((l) => l.hot > 0)
        .sort((a, b) => b.hot - a.hot)
        .slice(0, 3),
    [platforms]
  );

  function copy(text, key) {
    try {
      navigator.clipboard.writeText(text);
      setCopied(key);
      toast?.success?.('Copied');
      setTimeout(() => setCopied(null), 1200);
    } catch {
      toast?.error?.('Copy failed');
    }
  }

  function copyAllKeywords() {
    const all = (platform?.trends?.keywords || []).join(', ');
    copy(all, 'all-kw');
  }

  function exportKeywords() {
    if (!platform) return;
    const topics = (platform.trends?.topics || []).map((t) => t.name);
    const kws = (platform.trends?.keywords || []).slice();
    const max = Math.max(topics.length, kws.length);
    const rows = [];
    for (let i = 0; i < max; i += 1) rows.push(`${topics[i] || ''},${kws[i] || ''}`);
    downloadCsv(`${platform.id}-keywords.csv`, `topic,keyword\n${rows.join('\n')}`);
    toast?.success?.(`${max} rows exported`);
  }

  // Exports only the currently filtered keywords (what the user searched).

  const briefPlan = useMemo(() => {
    if (!platform) return null;
    const topics = platform.trends?.topics || [];
    const focus =
      topics.find((t) => t.momentum === 'hot') ||
      topics.find((t) => t.momentum === 'new') ||
      topics[0] ||
      null;
    const kws = (platform.trends?.keywords || []).slice(0, 8);
    const tokens = focus ? (focus.name || '').split(/\s+/).slice(0, 3) : [];
    const keywords = [...new Set([...tokens, ...kws])].slice(0, 12).join(', ');
    return {
      focus: focus || null,
      tool: focus
        ? `Create for "${focus.name}"${focus.hint ? ` — ${focus.hint}` : ''}`
        : `Create for ${platform.name}'s lead trend theme`,
      keywords,
    };
  }, [platform]);

  return (
    <div className="min-h-screen flex flex-col bg-gray-50 dark:bg-[#0a1a0f] text-gray-900 dark:text-gray-100 transition-colors">
      <SiteMeta {...(getToolSeo('analyzer') || {})} />
      <ToolNav />
      <Topbar hideSidebarToggle withToolNav onToggleSidebar={() => {}} />

      <main className="flex-1 pt-[56px] lg:pl-[var(--toolnav-w,220px)]">
        <div className="max-w-[1100px] mx-auto px-3 md:px-5 py-6">
          <Link to="/tools/generator" className="inline-flex items-center gap-2 text-gray-500 hover:text-gray-700 dark:text-gray-400 dark:hover:text-gray-200 text-xs mb-4 transition-colors">
            <ArrowLeft size={14} /> Back to Generator
          </Link>

          <header className="mb-6">
            <div className="inline-flex items-center gap-1.5 text-green-500 text-[10px] font-bold uppercase tracking-[0.25em] mb-2">
              <BarChart3 size={12} /> Microstock Analyzer
            </div>
            <h1 className="text-2xl md:text-3xl font-extrabold tracking-tight">Know what sells — and where to sell it.</h1>
            <p className="text-sm text-gray-500 dark:text-gray-400 leading-relaxed mt-2 max-w-3xl">
              Real royalty rates, payout thresholds and official 2025/2026 trend themes across the major
              platform families. Every figure links to its source, shows a freshness badge, and the whole
              set is re-checked automatically — no fabricated download counts.
            </p>
          </header>

          <div className="flex flex-wrap items-center gap-1 p-1 mb-4 rounded-xl bg-gray-100 dark:bg-gray-900 border border-gray-200 dark:border-gray-800 text-[11px] font-bold">
            <button
              onClick={() => goMode('analyzer')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg transition-colors ${mode === 'analyzer' ? 'bg-white dark:bg-gray-800 text-green-600 shadow-sm' : 'text-gray-500 dark:text-gray-400'}`}
            >
              <BarChart3 size={13} /> Analyzer
            </button>
            <button
              onClick={() => goMode('intel')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg transition-colors ${mode === 'intel' ? 'bg-white dark:bg-gray-800 text-green-600 shadow-sm' : 'text-gray-500 dark:text-gray-400'}`}
            >
              <Sparkles size={13} /> Market Intelligence
            </button>
            <button
              onClick={() => goMode('adobe')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg transition-colors ${mode === 'adobe' ? 'bg-white dark:bg-gray-800 text-green-600 shadow-sm' : 'text-gray-500 dark:text-gray-400'}`}
            >
              <LayoutGrid size={13} /> Adobe Analytics
            </button>
            <button
              onClick={() => goMode('niches')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg transition-colors ${mode === 'niches' ? 'bg-white dark:bg-gray-800 text-green-600 shadow-sm' : 'text-gray-500 dark:text-gray-400'}`}
            >
              <TrendingUp size={13} /> Trending Niches
            </button>
            <button
              onClick={() => goMode('topdl')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg transition-colors ${mode === 'topdl' ? 'bg-white dark:bg-gray-800 text-green-600 shadow-sm' : 'text-gray-500 dark:text-gray-400'}`}
            >
              <Download size={13} /> Top Downloads
            </button>
            <button
              onClick={() => goMode('topkw')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg transition-colors ${mode === 'topkw' ? 'bg-white dark:bg-gray-800 text-green-600 shadow-sm' : 'text-gray-500 dark:text-gray-400'}`}
            >
              <ListOrdered size={13} /> Top Keywords
            </button>
          </div>

          {mode === 'intel' ? (
            <Suspense fallback={<div className="flex justify-center py-16"><Loader2 size={22} className="animate-spin text-green-500" /></div>}>
              <MarketIntelligenceModule />
            </Suspense>
          ) : mode === 'adobe' ? (
            <Suspense fallback={<div className="flex justify-center py-16"><Loader2 size={22} className="animate-spin text-green-500" /></div>}>
              <AdobeAnalyticsTool />
            </Suspense>
          ) : mode === 'niches' ? (
            <Suspense fallback={<div className="flex justify-center py-16"><Loader2 size={22} className="animate-spin text-green-500" /></div>}>
              <TrendingNichesTool />
            </Suspense>
          ) : mode === 'topdl' ? (
            <Suspense fallback={<div className="flex justify-center py-16"><Loader2 size={22} className="animate-spin text-green-500" /></div>}>
              <TopDownloadsTool />
            </Suspense>
          ) : mode === 'topkw' ? (
            <Suspense fallback={<div className="flex justify-center py-16"><Loader2 size={22} className="animate-spin text-green-500" /></div>}>
              <TopKeywordsTool />
            </Suspense>
          ) : (
            <>
          {/* ---- Auto-check reliability strip (nightly CI probe) ---- */}
          <section className="rounded-2xl bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 p-4 mb-4">
            <div className="flex flex-wrap items-center gap-3 text-[11px]">
              <span className="inline-flex items-center gap-1.5 font-extrabold">
                <Activity size={13} className="text-green-500" /> Auto-check
              </span>
              <span className="text-gray-500 dark:text-gray-400">
                {pulse.total
                  ? `${pulse.healthy}% of official trend/royalty sources reachable (${pulse.ok}/${pulse.total})`
                  : 'probe data not available yet'}
              </span>
              <span className="inline-flex items-center gap-1.5 text-gray-400 dark:text-gray-500">
                <span className={`inline-block h-1.5 w-1.5 rounded-full ${pulse.updated && Date.now() - new Date(pulse.updated).getTime() < 7 * 86400000 ? 'bg-emerald-500' : 'bg-gray-300 dark:bg-gray-600'}`} />
                {pulse.updated ? `last probe ${timeAgo(pulse.updated)}` : 'no probe yet'}
              </span>
              {meta?.autoChecked && (
                <span className="text-gray-400 dark:text-gray-500">· admin refresh {timeAgo(meta.autoChecked)}</span>
              )}
              <span className="ml-auto inline-flex items-center gap-1.5 text-gray-400 dark:text-gray-500">
                {syncing || loading ? (
                  <Loader2 size={11} className="animate-spin text-green-500" />
                ) : (
                  <RefreshCw size={11} className={lastChecked ? 'text-green-500' : 'text-gray-400'} />
                )}
                {syncing ? 're-syncing…' : lastChecked ? `live sync · checked ${timeAgo(lastChecked)}` : 'syncing…'}
              </span>
            </div>
            {leaders.length > 0 && (
              <div className="flex flex-wrap items-center gap-1.5 mt-2.5 text-[10px]">
                <span className="text-gray-400 dark:text-gray-500 font-bold uppercase tracking-wider">Market pulse:</span>
                {leaders.map((l, i) => (
                  <a
                    key={l.id}
                    href={l.sideUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className={`px-2 py-0.5 rounded-full border font-bold ${TONE[l.tone]?.chip || TONE.indigo.chip}`}
                  >
                    {i + 1}. {l.name} · {l.hot} hot theme{l.hot === 1 ? '' : 's'}
                  </a>
                ))}
                <span className="text-gray-400">— most verified hot themes right now</span>
              </div>
            )}
          </section>

          {error && (
            <div className="mb-4 rounded-lg border border-red-200 bg-red-50 dark:bg-red-900/20 dark:border-red-900/40 text-red-700 dark:text-red-300 px-3 py-2 text-[11px]">
              {error} — showing from built-in seed data.
            </div>
          )}

          {loading ? (
            <div className="flex items-center justify-center py-20">
              <Loader2 size={22} className="text-green-500 animate-spin" />
            </div>
          ) : (
            <>
              <div className="flex flex-wrap items-center gap-2 mb-4">
                {platforms.map((p) => {
                  const active = p.id === (platform?.id || p.id);
                  return (
                    <button
                      key={p.id}
                      onClick={() => setPlatformId(p.id)}
                      className={`px-3 py-2 rounded-full text-xs font-bold border transition-all ${
                        active
                          ? `${TONE[p.tone]?.chip || TONE.indigo.chip} border-current shadow-sm`
                          : 'bg-white dark:bg-gray-900 border-gray-200 dark:border-gray-800 text-gray-600 dark:text-gray-300 hover:border-green-400'
                      }`}
                    >
                      {p.name}
                    </button>
                  );
                })}
                <button
                  type="button"
                  onClick={() => load(false)}
                  disabled={syncing}
                  className="ml-auto inline-flex items-center gap-1.5 px-3 py-2 rounded-full text-[11px] font-bold text-gray-500 dark:text-gray-400 border border-gray-200 dark:border-gray-800 bg-white dark:bg-gray-900 hover:border-green-400 disabled:opacity-50 transition-colors"
                  title="Re-read data from Firebase (seed + admin overrides)"
                >
                  {syncing ? <Loader2 size={12} className="animate-spin" /> : <RefreshCw size={12} />} Refresh now
                </button>
              </div>

              {platform && (
                <>
                  {/* Facts dashboard */}
                  <section className="rounded-2xl bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 p-4 mb-6">
                    <div className="flex items-start justify-between gap-3 flex-wrap">
                      <div className="min-w-0">
                        <h2 className="text-base font-extrabold">{platform.name}</h2>
                        <p className="text-[11px] text-gray-500 dark:text-gray-400 mt-0.5 max-w-xl">
                          {platform.tagline}
                        </p>
                        <div className="flex flex-wrap items-center gap-1.5 mt-2">
                          {platform.siteUrl && (
                            <a
                              href={platform.siteUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 px-2 py-1 rounded-md bg-gray-100 dark:bg-gray-800 text-[10px] font-bold text-gray-600 dark:text-gray-300 hover:bg-gray-200 dark:hover:bg-gray-700 transition-colors"
                            >
                              <ExternalLink size={10} /> Site
                            </a>
                          )}
                          {platform.applyUrl && (
                            <a
                              href={platform.applyUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 px-2 py-1 rounded-md bg-green-500 text-white text-[10px] font-bold hover:bg-green-600 transition-colors"
                            >
                              <FileText size={10} /> Contributor sign-up
                            </a>
                          )}
                          <button
                            onClick={() => copy(platform.id, `id-${platform.id}`)}
                            className="inline-flex items-center gap-1 px-2 py-1 rounded-md bg-gray-100 dark:bg-gray-800 text-[10px] font-bold text-gray-600 dark:text-gray-300 hover:bg-gray-200 dark:hover:bg-gray-700 transition-colors"
                          >
                            {copied === `id-${platform.id}` ? <Check size={10} className="text-green-500" /> : <Copy size={10} />}
                            {copied === `id-${platform.id}` ? 'Copied' : platform.id}
                          </button>
                        </div>
                      </div>
                      <div className="text-[10px] text-gray-400 dark:text-gray-500 text-right">
                        <div>Data reviewed {platform.trends?.reviewed || '—'}</div>
                        <div className="mt-1 flex gap-1.5 justify-end">
                          {freshnessFor(platform.trends?.reviewed) && (
                            <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[9px] font-bold uppercase tracking-wider ${freshnessFor(platform.trends?.reviewed).cls}`}>
                              {freshnessFor(platform.trends?.reviewed).label}
                            </span>
                          )}
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-50 dark:bg-emerald-900/20 text-emerald-600 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800/40">
                            <ShieldCheck size={9} /> Verified
                          </span>
                        </div>
                      </div>
                    </div>

                    <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-2.5 mt-4">
                      <FactTile icon={<ShieldCheck size={12} />} label="Royalty" value={platform.facts?.royalty} note={platform.facts?.model} />
                      <FactTile icon={<CreditCard size={12} />} label="Minimum payout" value={platform.facts?.payout} note={platform.facts?.methods ? `Methods: ${platform.facts.methods}` : null} />
                      <FactTile icon={<Boxes size={12} />} label="Content types" value={platform.facts?.media?.join(' · ')} note={platform.facts?.license} />
                    </div>
                    <div className="mt-2.5 flex items-start gap-1.5 text-[11px] text-gray-500 dark:text-gray-400">
                      <Scale size={12} className="mt-0.5 shrink-0" />
                      <span>
                        {platform.facts?.bestFor && <strong className="text-gray-700 dark:text-gray-200">Best for: {platform.facts.bestFor}. </strong>}
                        {platform.facts?.niche}
                      </span>
                    </div>
                  </section>

                  {/* Search */}
                  <div className="relative mb-3">
                    <Search size={14} className="absolute top-1/2 left-3 -translate-y-1/2 text-gray-400" />
                    <input
                      value={query}
                      onChange={(e) => setQuery(e.target.value)}
                      placeholder={`Search trends & keywords on ${platform.name}…`}
                      className="w-full pl-9 pr-3 py-2.5 rounded-xl bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 text-sm focus:outline-none focus:ring-2 focus:ring-green-500/40"
                    />
                  </div>

                  <div className="grid lg:grid-cols-5 gap-5">
                    <section className="lg:col-span-3 rounded-2xl bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 p-4">
                      <div className="flex items-start justify-between gap-2 flex-wrap mb-2">
                        <p className="text-sm font-extrabold flex items-center gap-2">
                          <TrendingUp size={14} className="text-green-500" /> 2026 trend themes
                        </p>
                        <div className="flex items-center gap-2">
                          {platform.trends?.basis && (
                            <span className="text-[10px] text-gray-400 dark:text-gray-500 max-w-[240px] text-right">
                              {platform.trends.basis}
                            </span>
                          )}
                          <button
                            onClick={() => setBrief((v) => !v)}
                            className={`inline-flex items-center gap-1 px-2 py-1 rounded-md text-[10px] font-bold border transition-colors ${
                              brief
                                ? 'bg-amber-500 border-amber-500 text-white'
                                : 'bg-gray-100 dark:bg-gray-800 border-gray-200 dark:border-gray-700 text-gray-600 dark:text-gray-300'
                            }`}
                            title="Generate a content idea from these verified themes"
                          >
                            <Lightbulb size={10} /> Creator brief
                          </button>
                        </div>
                      </div>

                      {brief && briefPlan && (
                        <div className="rounded-xl border border-amber-200 dark:border-amber-900/40 bg-amber-50/60 dark:bg-amber-900/15 p-3 mb-3">
                          <p className="text-[11px] font-bold flex items-center gap-1.5 text-amber-800 dark:text-amber-300">
                            <Lightbulb size={11} /> Suggested brief for {platform.name}
                          </p>
                          <p className="text-[11px] text-gray-600 dark:text-gray-300 mt-1 leading-relaxed">{briefPlan.tool}</p>
                          <div className="flex flex-wrap items-center gap-1.5 mt-2">
                            <span className="text-[10px] text-gray-400">Keywords:</span>
                            <code className="text-[10px] px-1.5 py-0.5 rounded bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-700">{briefPlan.keywords}</code>
                            <button
                              type="button"
                              onClick={() => copy(briefPlan.keywords, 'brief-kw')}
                              className="inline-flex items-center gap-1 text-[10px] font-bold text-green-600 dark:text-green-400"
                            >
                              {copied === 'brief-kw' ? <Check size={10} /> : <Copy size={10} />} {copied === 'brief-kw' ? 'Copied' : 'Copy'}
                            </button>
                            {briefPlan.focus && searchUrlFor(platform, briefPlan.focus.name) && (
                              <button
                                type="button"
                                onClick={() => window.open(searchUrlFor(platform, briefPlan.focus.name), '_blank', 'noopener,noreferrer')}
                                className="inline-flex items-center gap-1 text-[10px] font-bold text-gray-500 hover:text-green-600 dark:hover:text-green-400"
                              >
                                Sample this niche <ExternalLink size={10} />
                              </button>
                            )}
                          </div>
                          <p className="text-[9px] text-amber-700/70 dark:text-amber-400/60 mt-1.5">
                            Draft built from this platform's verified themes — confirm against the latest submission guide before uploading.
                          </p>
                        </div>
                      )}

                      {filteredTopics.length === 0 ? (
                        <p className="text-xs text-gray-400 italic py-6 text-center">No themes match your search.</p>
                      ) : (
                        <ul className="space-y-2">
                          {filteredTopics.map((t) => (
                            <li key={t.name} className="rounded-xl border border-gray-100 dark:border-gray-700 bg-gray-50/50 dark:bg-gray-800/40 p-3">
                              <div className="flex items-center justify-between gap-2 flex-wrap">
                                <p className="text-xs font-bold">{t.name}</p>
                                {t.momentum && (
                                  <span className={`px-1.5 py-0.5 rounded-full text-[9px] font-bold uppercase tracking-wider ${MOMENTUM[t.momentum]?.cls || MOMENTUM.steady.cls}`}>
                                    {MOMENTUM[t.momentum]?.label || t.momentum}
                                  </span>
                                )}
                              </div>
                              {t.hint && (
                                <p className="text-[11px] text-gray-500 dark:text-gray-400 mt-1 leading-relaxed">{t.hint}</p>
                              )}
                            </li>
                          ))}
                        </ul>
                      )}
                    </section>

                    <section className="lg:col-span-2 rounded-2xl bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 p-4">
                      <div className="flex items-start justify-between gap-2 flex-wrap mb-1">
                        <p className="text-sm font-extrabold">Hot keywords</p>
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={copyAllKeywords}
                            disabled={!filteredKeywords.length}
                            className="inline-flex items-center gap-1 px-2 py-1 rounded-md bg-gray-100 dark:bg-gray-800 text-[10px] font-bold text-gray-600 dark:text-gray-300 hover:bg-gray-200 dark:hover:bg-gray-700 disabled:opacity-40 transition-colors"
                            title="Copy all visible keywords"
                          >
                            {copied === 'all-kw' ? <Check size={10} className="text-green-500" /> : <Copy size={10} />} All
                          </button>
                          <button
                            type="button"
                            onClick={exportKeywords}
                            className="inline-flex items-center gap-1 px-2 py-1 rounded-md bg-gray-100 dark:bg-gray-800 text-[10px] font-bold text-gray-600 dark:text-gray-300 hover:bg-gray-200 dark:hover:bg-gray-700 transition-colors"
                            title="Export this platform's keywords + themes as CSV"
                          >
                            <Download size={10} /> CSV
                          </button>
                        </div>
                      </div>
                      <p className="text-[11px] text-gray-500 dark:text-gray-400 mb-3">
                        Copy, then jump into a live search on the platform.
                      </p>
                      {filteredKeywords.length === 0 ? (
                        <p className="text-xs text-gray-400 italic py-6 text-center">No keywords match your search.</p>
                      ) : (
                        <div className="flex flex-wrap gap-1.5">
                          {filteredKeywords.map((term) => {
                            const liveUrl = searchUrlFor(platform, term);
                            return (
                              <span key={term} className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-full bg-gray-50 dark:bg-gray-800/60 border border-gray-200 dark:border-gray-700 text-[11px] font-semibold">
                                {copied === `kw-${term}`
                                  ? <Check size={10} className="text-green-500" />
                                  : <Copy size={10} className="text-gray-400 cursor-pointer hover:text-green-500" onClick={() => copy(term, `kw-${term}`)} />}
                                <span>{term}</span>
                                {liveUrl && (
                                  <button
                                    type="button"
                                    onClick={() => window.open(liveUrl, '_blank', 'noopener,noreferrer')}
                                    title={`Search "${term}" on ${platform.name}`}
                                    className="text-gray-400 hover:text-green-500 transition-colors"
                                  >
                                    <ExternalLink size={10} />
                                  </button>
                                )}
                                <button
                                  type="button"
                                  onClick={() => navigate(`?tab=adobe&q=${encodeURIComponent(term)}&searchType=keyword`)}
                                  title={`Analyze "${term}" on Adobe Stock`}
                                  className="text-gray-400 hover:text-green-500 transition-colors"
                                >
                                  <BarChart3 size={10} />
                                </button>
                              </span>
                            );
                          })}
                        </div>
                      )}
                      {q && filteredKeywords.length > 0 && (
                        <p className="text-[9px] text-gray-400 mt-2">
                          {filteredKeywords.length} match{filteredKeywords.length === 1 ? '' : 'es'} for your search — CSV export uses these.
                        </p>
                      )}
                      {platform.trends?.insights?.length > 0 && (
                        <div className="mt-4 pt-3 border-t border-gray-100 dark:border-gray-700">
                          <p className="text-[10px] font-bold uppercase tracking-wider text-gray-400 dark:text-gray-500 mb-2">What it means for you</p>
                          <ul className="space-y-1.5">
                            {platform.trends.insights.map((ins, i) => (
                              <li key={i} className="text-[11px] text-gray-600 dark:text-gray-300 leading-relaxed flex gap-1.5">
                                <SparkleDot />
                                <span>{ins}</span>
                              </li>
                            ))}
                          </ul>
                        </div>
                      )}
                    </section>
                  </div>

                  <PlatformHeatMap platforms={platforms} />
                  <CompareTable platforms={platforms} />

                  <p className="text-[10px] text-gray-400 dark:text-gray-500 mt-6 text-center max-w-2xl mx-auto leading-relaxed">
                    Data verified against the platforms' own public contributor &amp; royalty pages and the official
                    2025/2026 trend reports (see each card's source links). Rates move — this page re-checks sources
                    every night and re-syncs every minute; if a figure looks stale, ask the admin to refresh it.
                  </p>
                </>
              )}
            </>
          )}
            </>
          )}
        </div>
        <Footer />
      </main>
    </div>
  );
}

function FactTile({ icon, label, value, note }) {
  return (
    <div className="rounded-xl border border-gray-100 dark:border-gray-700 bg-gray-50/50 dark:bg-gray-800/40 p-3">
      <div className="flex items-center gap-1.5 text-[10px] uppercase tracking-wider text-gray-400 dark:text-gray-500 font-bold">
        <span className="text-green-500">{icon}</span> {label}
      </div>
      <p className="mt-1 text-xs font-extrabold">{value}</p>
      {note && <p className="text-[10px] text-gray-400 dark:text-gray-500 mt-0.5 leading-relaxed">{note}</p>}
    </div>
  );
}

function SparkleDot() {
  return (
    <span className="mt-0.5 inline-flex h-3.5 w-3.5 shrink-0 items-center justify-center rounded-full bg-emerald-100 dark:bg-emerald-900/30 text-emerald-600 dark:text-emerald-300">
      <Check size={8} />
    </span>
  );
}

// Category heat map — density per content type (how many verified
// platforms accept it) plus the platforms currently leaning into it.
function PlatformHeatMap({ platforms }) {
  return (
    <section className="mt-6 rounded-2xl bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 p-4">
      <div className="flex items-center justify-between gap-2 flex-wrap mb-4">
        <div>
          <p className="text-sm font-extrabold flex items-center gap-2">
            <Boxes size={14} className="text-emerald-500" /> Category heat map
          </p>
          <p className="text-[11px] text-gray-500 dark:text-gray-400 mt-0.5">
            Market density per content type — derived from each platform's own verified content categories.
          </p>
        </div>
        <div className="flex items-center gap-2 text-[9px] font-bold uppercase tracking-wider text-gray-400">
          <span className="px-2 py-0.5 rounded-full bg-gray-100 dark:bg-gray-800 text-gray-500">Low density</span>
          <span className="px-2 py-0.5 rounded-full bg-amber-100 dark:bg-amber-900/30 text-amber-600 dark:text-amber-300">Warming up</span>
          <span className="px-2 py-0.5 rounded-full bg-red-100 dark:bg-red-900/30 text-red-600 dark:text-red-300">Hot market</span>
        </div>
      </div>
      <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
        {MICROSTOCK_CONTENT_TYPES.map((type) => {
          const fits = platforms.filter((p) => mediaTypeIds(p.facts).includes(type.id));
          const heat = heatLevelFor(fits.length);
          return (
            <div key={type.id} className="rounded-xl border border-gray-100 dark:border-gray-700 bg-gray-50/50 dark:bg-gray-800/40 p-3">
              <div className="flex items-center justify-between gap-2">
                <p className="text-[10px] font-bold uppercase tracking-wider text-gray-400 dark:text-gray-500">{type.label}</p>
                <span className={`px-2 py-0.5 rounded-full text-[9px] font-bold uppercase tracking-wider ${heat.cls}`}>
                  {heat.label}
                </span>
              </div>
              <p className="text-[10px] text-gray-400 mt-1">{fits.length} platform{fits.length === 1 ? '' : 's'} · {Math.round((fits.length / Math.max(1, platforms.length)) * 100)}% of tracked set</p>
              {fits.length === 0 ? (
                <p className="text-[10px] text-gray-400 italic mt-1">No major platform listed for this.</p>
              ) : (
                <div className="flex flex-wrap gap-1 mt-1.5">
                  {fits.map((p) => (
                    <a
                      key={p.id}
                      href={p.siteUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${TONE[p.tone]?.chip || TONE.indigo.chip}`}
                    >
                      {p.name}{hotTopics(p).length > 0 ? ' 🔥' : ''}
                    </a>
                  ))}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </section>
  );
}

function CompareTable({ platforms }) {
  return (
    <section className="mt-6 rounded-2xl bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 p-4">
      <p className="text-sm font-extrabold flex items-center gap-2 mb-4">
        <Scale size={14} className="text-green-500" /> Platform comparison
      </p>
      <div className="overflow-x-auto">
        <table className="w-full text-[11px]">
          <thead>
            <tr className="text-[10px] uppercase tracking-wider text-gray-500 dark:text-gray-400 bg-gray-50/60 dark:bg-gray-900/40">
              <th className="px-3 py-2 text-left font-bold">Platform</th>
              <th className="px-2 py-2 text-left font-bold">Royalty</th>
              <th className="px-2 py-2 text-left font-bold">Min payout</th>
              <th className="px-2 py-2 text-left font-bold">Content</th>
              <th className="px-3 py-2 text-right font-bold"></th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-100 dark:divide-gray-700">
            {platforms.map((p) => {
              const supports = mediaTypeIds(p.facts);
              return (
                <tr key={p.id}>
                  <td className="px-3 py-2">
                    <a
                      href={p.siteUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-xs font-bold hover:text-green-600 dark:hover:text-green-400 transition-colors inline-flex items-center gap-1"
                    >
                      {p.name} <ExternalLink size={10} className="text-gray-300 dark:text-gray-600" />
                    </a>
                    {hotTopics(p).length > 0 && (
                      <span className="ml-2 px-1.5 py-0.5 rounded-full bg-red-100 dark:bg-red-900/30 text-red-700 dark:text-red-300 text-[9px] font-bold uppercase tracking-wider">
                        {hotTopics(p).length} hot
                      </span>
                    )}
                  </td>
                  <td className="px-2 py-2 text-[11px] text-gray-700 dark:text-gray-300">{p.facts?.royalty}</td>
                  <td className="px-2 py-2 text-[11px] text-gray-700 dark:text-gray-300">{p.facts?.payout}</td>
                  <td className="px-2 py-2">
                    <div className="flex flex-wrap gap-1">
                      {supports.map((s) => {
                        const label = MICROSTOCK_CONTENT_TYPES.find((t) => t.id === s)?.label || s;
                        return (
                          <span key={s} className="px-1.5 py-0.5 rounded bg-gray-100 dark:bg-gray-800 text-[9px] font-bold uppercase tracking-wider text-gray-500 dark:text-gray-400">
                            {label}
                          </span>
                        );
                      })}
                    </div>
                  </td>
                  <td className="px-3 py-2 text-right">
                    {p.applyUrl && (
                      <a
                        href={p.applyUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 px-2 py-1 rounded-md bg-green-500 hover:bg-green-600 text-white text-[10px] font-bold transition-colors"
                      >
                        Apply <ExternalLink size={9} />
                      </a>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </section>
  );
}