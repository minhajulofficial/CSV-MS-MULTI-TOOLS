import React, { useCallback, useEffect, useState } from 'react';
import {
  Search, Download, Eye, RefreshCw, X, ExternalLink, TrendingUp,
  User, Tag, Calendar, Ruler, FolderOpen, Sparkles, ChevronDown,
  Copy, BarChart3, Filter,
} from 'lucide-react';
import Topbar from '../components/Topbar';
import ToolNav from '../components/ToolNav';
import AdSlot from '../components/AdSlot';
import Footer from '../components/Footer';
import SiteMeta from '../components/SiteMeta';
import PageLoader from '../components/PageLoader';
import { useAuth } from '../contexts/AuthContext';
import { useToast } from '../contexts/ToastContext';
import { useToolGate } from '../hooks/useToolGate';
import ToolGateBanner from '../components/ToolGateBanner';
import { getToolSeo } from '../data/toolSeo';
import { searchAdobeTracker, formatCount, timeAgo } from '../services/adobeTrackerService';

const PAGE_SIZE = 20;
const TYPES = [
  { id: 'all', label: 'All' },
  { id: 'photo', label: 'Photos' },
  { id: 'vector', label: 'Vectors' },
  { id: 'illustration', label: 'Illustrations' },
  { id: 'video', label: 'Videos' },
];
const SORTS = [
  { id: 'downloads', label: 'Most downloaded' },
  { id: 'newest', label: 'Newest' },
  { id: 'relevance', label: 'Relevant' },
];

async function copyText(text, label, toast) {
  try {
    await navigator.clipboard.writeText(text);
    toast.success(`${label} copied!`);
  } catch {
    try {
      const ta = document.createElement('textarea');
      ta.value = text;
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      document.body.removeChild(ta);
      toast.success(`${label} copied!`);
    } catch {
      toast.error('Copy failed.');
    }
  }
}

export default function ToolAdobeTracker() {
  const { currentUser } = useAuth();
  const toast = useToast();
  const gate = useToolGate('adobeTracker');
  const meta = getToolSeo('adobeTracker') || {};

  const [mode, setMode] = useState('search'); // search | contributor
  const [input, setInput] = useState('');
  const [query, setQuery] = useState('');
  const [sort, setSort] = useState('downloads');
  const [type, setType] = useState('all');
  const [assets, setAssets] = useState([]);
  const [total, setTotal] = useState(0);
  const [resp, setResp] = useState({ cached: false, provider: '', approximate: false, updatedAt: 0, stats: null });
  const [loading, setLoading] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState('');
  const [selected, setSelected] = useState(null);

  // Deep-link compat: ?mode=&q= / ?creator=
  useEffect(() => {
    try {
      const p = new URLSearchParams(window.location.search);
      const m = p.get('mode');
      const q = p.get('q') || p.get('creator') || '';
      if (q) {
        if (m === 'contributor') setMode('contributor');
        setInput(q);
        runSearch(m === 'contributor' ? 'contributor' : 'search', q, 0, false, 'downloads', 'all');
      }
    } catch {
      /* ignore */
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const runSearch = useCallback(async (m, q, offset, refresh, s, t) => {
    const value = String(q || '').trim();
    if (!value) {
      toast.error(m === 'contributor' ? 'Enter a creator ID.' : 'Enter a keyword.');
      return;
    }
    if (!currentUser) {
      toast.error('Sign in to use Adobe Tracker.');
      return;
    }
    const first = offset === 0;
    if (first) {
      setLoading(true);
      setError('');
    } else {
      setLoadingMore(true);
    }
    try {
      const idToken = await currentUser.getIdToken();
      const data = await searchAdobeTracker({ mode: m, query: value, limit: PAGE_SIZE, offset, refresh, sort: s, type: t, idToken });
      setAssets((prev) => (first ? data.assets || [] : [...prev, ...(data.assets || [])]));
      setTotal(Number(data.total) || 0);
      setResp({ cached: !!data.cached, provider: data.provider || '', approximate: !!data.approximate, updatedAt: data.updatedAt || 0, stats: data.stats || null });
      setQuery(value);
      if (first && gate.charge) gate.charge({ mode: m, query: value }).catch(() => {});
      if (refresh) toast.success('Fresh data loaded.');
    } catch (e) {
      if (first) {
        setError(e.message || 'Tracker request failed.');
        setAssets([]);
      } else {
        toast.error(e.message || 'Could not load more.');
      }
    } finally {
      setLoading(false);
      setLoadingMore(false);
    }
  }, [currentUser, toast, gate]);

  function handleSubmit(e) {
    e.preventDefault();
    runSearch(mode, input, 0, false, sort, type);
  }

  function handleRefresh() {
    if (query) runSearch(mode, query, 0, true, sort, type);
  }

  function handleLoadMore() {
    if (query) runSearch(mode, query, assets.length, false, sort, type);
  }

  function handleSortChange(v) {
    setSort(v);
    if (query) runSearch(mode, query, 0, false, v, type);
  }

  function handleTypeChange(v) {
    setType(v);
    if (query) runSearch(mode, query, 0, false, sort, v);
  }

  const hasMore = query && !loading && assets.length > 0 && assets.length < total;
  const sumDownloads = assets.reduce((s, a) => s + (a.downloads || 0), 0);
  const stats = resp.stats || (assets.length > 0
    ? { totalAssets: total, totalDownloads: sumDownloads, avgDownloads: Math.round(sumDownloads / assets.length), exact: false }
    : null);
  const topAssets = mode === 'contributor' && assets.length > 0
    ? [...assets].sort((a, b) => (b.downloads || 0) - (a.downloads || 0)).slice(0, 5)
    : [];
  const chartAssets = [...assets].sort((a, b) => (b.downloads || 0) - (a.downloads || 0)).slice(0, 8);

  if (!gate.allowed) {
    return (
      <div className="min-h-screen flex flex-col bg-gray-50 dark:bg-[#0a1a0f] text-gray-900 dark:text-gray-100">
        <SiteMeta {...meta} />
        <ToolNav />
        <Topbar hideSidebarToggle withToolNav onToggleSidebar={() => {}} />
        <main className="flex-1 pt-[56px] lg:pl-[var(--toolnav-w,220px)]">
          <div className="max-w-[720px] mx-auto px-3 md:px-5 py-10">
            <ToolGateBanner gate={gate} toolLabel="Adobe Tracker" />
          </div>
        </main>
        <Footer />
      </div>
    );
  }

  return (
    <div className="min-h-screen flex flex-col bg-gray-50 dark:bg-[#0a1a0f] text-gray-900 dark:text-gray-100 transition-colors">
      <SiteMeta {...meta} />
      <ToolNav />
      <Topbar hideSidebarToggle withToolNav onToggleSidebar={() => {}} />

      <main className="flex-1 pt-[56px] lg:pl-[var(--toolnav-w,220px)]">
        <AdSlot slotId="tools-top" />
        <div className="max-w-6xl mx-auto px-3 md:px-5 py-6">
          {/* Header */}
          <div className="flex flex-wrap items-start justify-between gap-3 mb-5">
            <div>
              <h1 className="text-2xl md:text-3xl font-extrabold tracking-tight flex items-center gap-2">
                <TrendingUp size={24} className="text-green-500" /> Adobe Tracker
              </h1>
              <p className="text-sm text-gray-500 dark:text-gray-400 mt-1 max-w-2xl">
                Search any keyword or track any contributor — real per-asset download counts, views, categories and keywords.
              </p>
            </div>
            <div className="flex items-center gap-2">
              {resp.provider && (
                <span className="text-[9px] px-1.5 py-0.5 rounded bg-gray-100 dark:bg-gray-800 text-gray-500 dark:text-gray-400 font-bold uppercase tracking-wider">
                  {resp.provider}{resp.cached ? ' · cached' : ' · live'}
                </span>
              )}
              {query && (
                <button
                  onClick={handleRefresh}
                  disabled={loading}
                  className="p-2 rounded-lg border border-gray-200 dark:border-gray-700 text-gray-500 hover:text-green-500 hover:border-green-500 transition-all disabled:opacity-40"
                  title="Refresh (bypass cache)"
                >
                  <RefreshCw size={14} className={loading ? 'animate-spin' : ''} />
                </button>
              )}
            </div>
          </div>

          {/* Mode tabs */}
          <div className="inline-flex rounded-xl bg-gray-100 dark:bg-gray-800 p-1 mb-4">
            {[
              { id: 'search', label: 'Keyword' },
              { id: 'contributor', label: 'Contributor' },
            ].map((t) => (
              <button
                key={t.id}
                onClick={() => setMode(t.id)}
                className={`px-4 py-1.5 rounded-lg text-xs font-bold uppercase tracking-wider transition-all ${
                  mode === t.id ? 'bg-white dark:bg-gray-900 text-green-600 dark:text-green-400 shadow' : 'text-gray-500 dark:text-gray-400'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>

          {/* Search bar */}
          <form onSubmit={handleSubmit} className="flex gap-2">
            <div className="relative flex-1">
              <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
              <input
                value={input}
                onChange={(e) => setInput(e.target.value)}
                placeholder={mode === 'contributor' ? 'Creator ID (numeric, from the contributor profile URL)…' : 'Try "sunset landscape"…'}
                className="w-full pl-9 pr-3 py-2.5 rounded-xl bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-700 text-sm focus:outline-none focus:border-green-500 transition-all"
              />
            </div>
            <button
              type="submit"
              disabled={loading}
              className="px-5 py-2.5 rounded-xl bg-green-500 hover:bg-green-600 text-white text-xs font-bold uppercase tracking-wider transition-all disabled:opacity-40"
            >
              {loading ? 'Searching…' : 'Search'}
            </button>
          </form>

          {/* Filters */}
          <div className="flex flex-wrap items-center gap-2 mt-3 mb-2">
            <span className="inline-flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider text-gray-400 dark:text-gray-500">
              <Filter size={11} /> Type
            </span>
            <div className="flex flex-wrap gap-1.5">
              {TYPES.map((t) => (
                <button
                  key={t.id}
                  onClick={() => handleTypeChange(t.id)}
                  className={`px-2.5 py-1 rounded-full text-[11px] font-bold transition-all ${
                    type === t.id
                      ? 'bg-green-500 text-white shadow'
                      : 'bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-700 text-gray-500 dark:text-gray-400 hover:border-green-400'
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>
            <select
              value={sort}
              onChange={(e) => handleSortChange(e.target.value)}
              className="ml-auto px-2.5 py-1.5 rounded-lg bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-700 text-[11px] font-bold focus:outline-none focus:border-green-500"
              aria-label="Sort results"
            >
              {SORTS.map((s) => (
                <option key={s.id} value={s.id}>{s.label}</option>
              ))}
            </select>
          </div>
          {resp.updatedAt > 0 && (
            <p className="text-[10px] text-gray-400 dark:text-gray-500 mb-4 uppercase tracking-wider">
              Updated {timeAgo(resp.updatedAt)}{resp.approximate ? ' · approximate sample' : ''}
            </p>
          )}

          {/* States */}
          {loading && <PageLoader variant="inline" />}
          {!loading && error && (
            <div className="rounded-2xl border border-red-200 dark:border-red-900/40 bg-red-50 dark:bg-red-900/10 px-4 py-3 text-sm text-red-600 dark:text-red-400">
              {error}
            </div>
          )}

          {/* Stats overview */}
          {!loading && !error && stats && (
            <div className="grid grid-cols-3 gap-3 mb-4">
              <div className="rounded-2xl border border-gray-200 dark:border-gray-800 bg-white dark:bg-gray-900 p-4 text-center">
                <p className="text-xl font-extrabold tracking-tight">{formatCount(stats.totalAssets)}</p>
                <p className="text-[10px] font-bold uppercase tracking-wider text-gray-400 dark:text-gray-500 mt-0.5">
                  {mode === 'contributor' ? 'Assets tracked' : 'Results'}
                </p>
              </div>
              <div className="rounded-2xl border border-gray-200 dark:border-gray-800 bg-white dark:bg-gray-900 p-4 text-center">
                <p className="text-xl font-extrabold tracking-tight text-green-600 dark:text-green-400">{formatCount(stats.totalDownloads)}</p>
                <p className="text-[10px] font-bold uppercase tracking-wider text-gray-400 dark:text-gray-500 mt-0.5">Total downloads</p>
              </div>
              <div className="rounded-2xl border border-gray-200 dark:border-gray-800 bg-white dark:bg-gray-900 p-4 text-center">
                <p className="text-xl font-extrabold tracking-tight">{formatCount(stats.avgDownloads)}</p>
                <p className="text-[10px] font-bold uppercase tracking-wider text-gray-400 dark:text-gray-500 mt-0.5">Avg / asset</p>
              </div>
            </div>
          )}

          {/* Contributor profile */}
          {mode === 'contributor' && query && assets.length > 0 && (
            <div className="rounded-2xl border border-gray-200 dark:border-gray-800 bg-white dark:bg-gray-900 p-4 mb-4 flex items-center gap-3">
              <div className="w-12 h-12 rounded-full bg-gradient-to-br from-green-400 to-emerald-600 text-white flex items-center justify-center text-lg font-extrabold shrink-0">
                {(assets[0]?.creator || 'C').charAt(0).toUpperCase()}
              </div>
              <div className="min-w-0">
                <p className="text-sm font-extrabold truncate">{assets[0]?.creator || 'Contributor'}</p>
                <p className="text-[11px] text-gray-400 dark:text-gray-500">Creator ID: {query}{stats?.exact ? '' : ' · approximate'}</p>
              </div>
            </div>
          )}

          {/* Top chart */}
          {!loading && !error && chartAssets.length > 1 && chartAssets[0]?.downloads > 0 && (
            <div className="rounded-2xl border border-gray-200 dark:border-gray-800 bg-white dark:bg-gray-900 p-4 mb-4">
              <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-gray-400 dark:text-gray-500 mb-3 flex items-center gap-1.5">
                <BarChart3 size={12} className="text-green-500" /> Top downloads
              </p>
              <div className="space-y-1.5">
                {chartAssets.map((a) => (
                  <button key={a.id} onClick={() => setSelected(a)} className="w-full flex items-center gap-2 group text-left">
                    <span className="flex-1 truncate text-xs font-semibold text-gray-600 dark:text-gray-300 group-hover:text-green-600 dark:group-hover:text-green-400 transition-colors">{a.title}</span>
                    <span className="w-28 sm:w-48 h-2 rounded-full bg-gray-100 dark:bg-gray-800 overflow-hidden shrink-0">
                      <span className="block h-full rounded-full bg-gradient-to-r from-green-500 to-emerald-400" style={{ width: `${Math.max(4, ((a.downloads || 0) / (chartAssets[0].downloads || 1)) * 100)}%` }} />
                    </span>
                    <span className="text-[11px] font-bold w-12 text-right shrink-0">{formatCount(a.downloads)}</span>
                  </button>
                ))}
              </div>
            </div>
          )}

          {!loading && !error && query && assets.length === 0 && (
            <div className="text-center py-14 text-sm text-gray-500 dark:text-gray-400">
              No assets found. Try another keyword or creator ID.
            </div>
          )}
          {!loading && !error && !query && (
            <div className="text-center py-14 text-sm text-gray-500 dark:text-gray-400">
              <TrendingUp size={28} className="mx-auto mb-3 text-green-500" />
              Search a keyword to see what actually sells — or track a contributor portfolio by creator ID.
            </div>
          )}

          {/* Results grid */}
          {assets.length > 0 && (
            <>
              <p className="text-[11px] font-bold uppercase tracking-wider text-gray-400 dark:text-gray-500 mb-2">
                {formatCount(total)} results{mode === 'contributor' ? '' : ' · sorted by downloads'}
              </p>
              <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3">
                {assets.map((a) => (
                  <div
                    key={a.id}
                    onClick={() => setSelected(a)}
                    className="group cursor-pointer text-left rounded-2xl border border-gray-200 dark:border-gray-800 bg-white dark:bg-gray-900 overflow-hidden hover:border-green-400 hover:-translate-y-0.5 hover:shadow-lg transition-all"
                  >
                    <div className="relative aspect-[4/3] bg-gray-100 dark:bg-gray-800 overflow-hidden">
                      {a.thumbnail && (
                        <img src={a.thumbnail} alt={a.title} loading="lazy" className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300" />
                      )}
                      {a.mediaType && (
                        <span className="absolute left-1.5 top-1.5 px-1.5 py-0.5 rounded-md bg-black/55 text-white text-[9px] font-bold uppercase tracking-wider">
                          {a.mediaType}
                        </span>
                      )}
                      {a.isAI && (
                        <span className="absolute right-1.5 top-1.5 px-1.5 py-0.5 rounded-md bg-purple-600/90 text-white text-[9px] font-bold uppercase tracking-wider">
                          AI
                        </span>
                      )}
                    </div>
                    <div className="p-2.5">
                      <p className="text-xs font-bold leading-snug line-clamp-2 min-h-[2rem]">{a.title}</p>
                      {a.creator && <p className="text-[10px] text-gray-400 dark:text-gray-500 truncate mt-0.5">{a.creator}</p>}
                      <div className="flex items-center gap-2.5 mt-1.5 text-[11px] font-semibold text-gray-500 dark:text-gray-400">
                        <span className="flex items-center gap-1"><Download size={11} className="text-green-500" />{formatCount(a.downloads)}</span>
                        <span className="flex items-center gap-1"><Eye size={11} />{formatCount(a.views)}</span>
                        {a.keywords?.length > 0 && (
                          <button
                            onClick={(e) => { e.stopPropagation(); copyText(a.keywords.join(', '), 'Keywords', toast); }}
                            className="ml-auto p-1 rounded-md text-gray-400 hover:text-green-500 hover:bg-green-50 dark:hover:bg-green-900/20 transition-colors"
                            title="Copy keywords"
                          >
                            <Copy size={11} />
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
              {hasMore && (
                <div className="text-center mt-6">
                  <button
                    onClick={handleLoadMore}
                    disabled={loadingMore}
                    className="px-5 py-2.5 rounded-xl border border-gray-200 dark:border-gray-700 hover:border-green-500 hover:text-green-500 text-xs font-bold uppercase tracking-wider transition-all disabled:opacity-40 inline-flex items-center gap-1.5"
                  >
                    {loadingMore ? 'Loading…' : (<>Load more <ChevronDown size={12} /></>)}
                  </button>
                </div>
              )}
            </>
          )}

          <AdSlot slotId="tools-bottom" />
        </div>
        <Footer />
      </main>

      {/* Detail modal */}
      {selected && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div className="absolute inset-0 bg-black/50" onClick={() => setSelected(null)} />
          <div className="relative w-full max-w-2xl max-h-[90vh] overflow-y-auto rounded-2xl bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-700 shadow-2xl p-5">
            <button onClick={() => setSelected(null)} className="absolute top-3 right-3 p-1.5 rounded-lg text-gray-400 hover:text-gray-600 dark:hover:text-gray-200 hover:bg-gray-100 dark:hover:bg-gray-800 transition-colors" aria-label="Close">
              <X size={16} />
            </button>
            <h3 className="text-base font-extrabold pr-8 mb-3">{selected.title}</h3>
            <div className="grid sm:grid-cols-[200px_1fr] gap-4">
              <div className="rounded-xl overflow-hidden bg-gray-100 dark:bg-gray-800 aspect-square">
                {selected.thumbnail && <img src={selected.thumbnail} alt={selected.title} className="w-full h-full object-cover" />}
              </div>
              <div className="space-y-2 text-sm">
                <StatRow icon={Download} label="Downloads" value={formatCount(selected.downloads)} />
                <StatRow icon={Eye} label="Views" value={formatCount(selected.views)} />
                <StatRow icon={User} label="Creator" value={selected.creator || '—'} />
                <StatRow icon={FolderOpen} label="Category" value={selected.category || '—'} />
                <StatRow icon={Ruler} label="Dimensions" value={selected.width && selected.height ? `${selected.width} × ${selected.height}` : '—'} />
                <StatRow icon={Calendar} label="Created" value={selected.creationDate || '—'} />
                <StatRow icon={Sparkles} label="Generative AI" value={selected.isAI ? 'Yes' : 'No'} />
                <div className="flex flex-wrap gap-2 pt-1">
                  <a href={selected.detailsUrl} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-green-500 hover:bg-green-600 text-white text-[11px] font-bold uppercase tracking-wider transition-all">
                    View on Adobe Stock <ExternalLink size={12} />
                  </a>
                  <button onClick={() => copyText(selected.title, 'Title', toast)} className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl border border-gray-200 dark:border-gray-700 hover:border-green-500 hover:text-green-500 text-[11px] font-bold uppercase tracking-wider transition-all">
                    <Copy size={12} /> Title
                  </button>
                  {selected.keywords?.length > 0 && (
                    <button onClick={() => copyText(selected.keywords.join(', '), 'Keywords', toast)} className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl border border-gray-200 dark:border-gray-700 hover:border-green-500 hover:text-green-500 text-[11px] font-bold uppercase tracking-wider transition-all">
                      <Copy size={12} /> Keywords
                    </button>
                  )}
                </div>
              </div>
            </div>
            {selected.keywords?.length > 0 && (
              <div className="mt-4">
                <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-gray-400 dark:text-gray-500 mb-1.5 flex items-center gap-1"><Tag size={10} /> Keywords</p>
                <div className="flex flex-wrap gap-1.5">
                  {selected.keywords.map((k) => (
                    <span key={k} className="px-2 py-0.5 rounded-full bg-gray-100 dark:bg-gray-800 text-[11px] text-gray-600 dark:text-gray-300">{k}</span>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

function StatRow({ icon: Icon, label, value }) {
  return (
    <div className="flex items-center gap-2 text-sm">
      <Icon size={14} className="shrink-0 text-gray-400" />
      <span className="text-gray-500 dark:text-gray-400">{label}</span>
      <span className="ml-auto font-bold">{value}</span>
    </div>
  );
}
