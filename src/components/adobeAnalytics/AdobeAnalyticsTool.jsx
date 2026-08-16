// Adobe Analytics — live Adobe Stock search & market analysis tool.
// Clone of the "Adobe Analytics" tool found on csvnest.com, powered by the
// same-origin /api/adobe-search proxy (keyless, no setup).
//
// Search Adobe Stock by keyword OR contributor ID, filter by asset type /
// sort / generative-AI, and inspect each asset's title, category, keywords,
// downloads, upload date and AI status. Click a contributor to drill into
// their portfolio.
//
// Deep-linkable: /tools/analyzer?tab=adobe&q=<keyword>&searchType=keyword
//                 /tools/analyzer?tab=adobe&q=<contributorId>&searchType=contributor

import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useLocation } from 'react-router-dom';
import {
  Search,
  Loader2,
  Lock,
  Sparkles,
  ShieldCheck,
  BarChart3,
  ChevronLeft,
  ChevronRight,
} from 'lucide-react';
import AssetCard from './AssetCard';
import { useToast } from '../../contexts/ToastContext';

const PAGE_SIZE = 100;

const SORT_OPTIONS = [
  { value: 'relevance', label: 'Relevance' },
  { value: 'newest', label: 'Newest' },
  { value: 'featured', label: 'Featured' },
  { value: 'downloads', label: 'Most Downloads' },
];

const TYPE_OPTIONS = [
  { value: 'all', label: 'All Asset Types' },
  { value: 'photo', label: 'Photos' },
  { value: 'illustration', label: 'Illustrations' },
  { value: 'vector', label: 'Vectors' },
  { value: 'video', label: 'Videos' },
  { value: '3d', label: '3D' },
  { value: 'template', label: 'Templates' },
];

const AI_OPTIONS = [
  { value: 'all', label: 'All Content (Include AI)' },
  { value: 'exclude', label: 'Exclude AI' },
  { value: 'only', label: 'Only AI' },
];

function parseDeepLink(search) {
  const sp = new URLSearchParams(search || '');
  const q = sp.get('q');
  const st = sp.get('searchType');
  return {
    q: q || '',
    mode: st === 'contributor' ? 'contributor' : st === 'keyword' ? 'keyword' : null,
  };
}

export default function AdobeAnalyticsTool({ isLocked = false, openPremiumUpgrade }) {
  const toast = useToast();
  const location = useLocation();
  const [query, setQuery] = useState('');
  const [searchMode, setSearchMode] = useState('keyword');
  const [sort, setSort] = useState('relevance');
  const [type, setType] = useState('all');
  const [ai, setAi] = useState('all');
  const [results, setResults] = useState(null);
  const [total, setTotal] = useState(null);
  const [aiCount, setAiCount] = useState(null);
  const [nonAiCount, setNonAiCount] = useState(null);
  const [page, setPage] = useState(1);
  const [hasNext, setHasNext] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [copied, setCopied] = useState(null);
  const [deepLink, setDeepLink] = useState(() => parseDeepLink(location.search));
  const lastDeepRef = useRef(null);
  const abortRef = useRef(null);

  // Keep deep-link (q / searchType) in sync with the URL so the Analyzer's
  // "Top downloads" buttons (and contributor drill-downs) work while mounted.
  useEffect(() => {
    const dl = parseDeepLink(location.search);
    setDeepLink(dl);
    if (isLocked) return;
    if (!dl.q) return;
    const key = `${dl.mode || 'keyword'}:${dl.q.trim()}`;
    if (lastDeepRef.current === key) return;
    lastDeepRef.current = key;
    setQuery(dl.q);
    if (dl.mode) setSearchMode(dl.mode);
    run(1, dl.q, dl.mode || 'keyword');
  }, [location.search, isLocked, run]);

  const run = useCallback(
    async (pageNumber, q = query, mode = searchMode) => {
      if (isLocked) return;
      const trimmed = (q || '').trim();
      if (!trimmed) return;
      if (abortRef.current) abortRef.current.abort();
      const ctrl = new AbortController();
      abortRef.current = ctrl;
      setLoading(true);
      setError(null);
      try {
        const qp = mode === 'contributor' ? 'creator_id' : 'keyword';
        const params = new URLSearchParams({
          [qp]: trimmed,
          offset: String((pageNumber - 1) * PAGE_SIZE),
          sort,
          type,
          ai,
        });
        const res = await fetch(`/api/adobe-search?${params}`, { signal: ctrl.signal });
        const data = await res.json();
        if (!res.ok || !data.success) throw new Error(data.error || `Request failed (${res.status})`);
        setResults(data.data || []);
        setTotal(data.total_count);
        setAiCount(data.ai_count);
        setNonAiCount(data.non_ai_count);
        setPage(pageNumber);
        setHasNext((data.data || []).length >= PAGE_SIZE);
      } catch (e) {
        if (e.name === 'AbortError') return;
        setError(e.message || 'Search failed.');
      } finally {
        setLoading(false);
      }
    },
    [sort, type, ai, isLocked]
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

  function openStock(asset) {
    const url = asset.assetUrl || `https://stock.adobe.com/${asset.assetId}`;
    window.open(url, '_blank', 'noopener,noreferrer');
  }

  function contributorLink(creatorId) {
    return `/tools/analyzer?tab=adobe&q=${encodeURIComponent(String(creatorId))}&searchType=contributor`;
  }

  return (
    <section className="space-y-4">
      {/* Header + search form */}
      <div className="rounded-2xl bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 p-4">
        <div className="flex items-center gap-2 mb-4">
          <span className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-green-500/10 text-green-500">
            <BarChart3 size={16} />
          </span>
          <div>
            <p className="text-sm font-extrabold flex items-center gap-2">
              Adobe Analytics
              <span className="px-1.5 py-0.5 rounded-full bg-amber-100 dark:bg-amber-900/30 text-amber-700 dark:text-amber-300 text-[9px] font-bold uppercase tracking-wider">
                Live
              </span>
            </p>
            <p className="text-[11px] text-gray-500 dark:text-gray-400">
              Search real Adobe Stock assets, compare downloads &amp; spot AI-generated content.
            </p>
          </div>
        </div>

        {/* Mode tabs */}
        <div className="inline-flex items-center gap-1 p-1 mb-3 rounded-xl bg-gray-100 dark:bg-gray-900 border border-gray-200 dark:border-gray-800 text-[11px] font-bold">
          <button
            onClick={() => { setSearchMode('keyword'); setResults(null); }}
            className={`px-3 py-1.5 rounded-lg transition-colors ${searchMode === 'keyword' ? 'bg-white dark:bg-gray-800 text-green-600 shadow-sm' : 'text-gray-500 dark:text-gray-400'}`}
          >
            Keyword
          </button>
          <button
            onClick={() => { setSearchMode('contributor'); setResults(null); }}
            className={`px-3 py-1.5 rounded-lg transition-colors ${searchMode === 'contributor' ? 'bg-white dark:bg-gray-800 text-green-600 shadow-sm' : 'text-gray-500 dark:text-gray-400'}`}
          >
            Contributor ID
          </button>
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (isLocked) { openPremiumUpgrade?.(); return; }
            run(1, query, searchMode);
          }}
          className="space-y-3"
        >
          <div className="relative">
            <Search size={16} className="absolute top-1/2 left-4 -translate-y-1/2 text-gray-400" />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={searchMode === 'contributor' ? 'Enter Contributor ID (e.g., 211949297)…' : 'Search for vectors, photos, illustrations…'}
              className="w-full pl-11 pr-12 py-3 rounded-xl bg-gray-50 dark:bg-gray-950 border border-gray-200 dark:border-gray-800 text-sm focus:outline-none focus:ring-2 focus:ring-green-500/40"
            />
            <button
              type="submit"
              disabled={loading || (!query.trim() && !isLocked)}
              className="absolute right-1.5 top-1/2 -translate-y-1/2 inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-green-500 hover:bg-green-600 disabled:opacity-50 text-white text-xs font-bold transition-colors"
            >
              {loading ? <Loader2 size={13} className="animate-spin" /> : isLocked ? <Lock size={13} /> : <Search size={13} />}
              {isLocked ? 'Unlock Access' : 'Analyze'}
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <label className="text-[10px] font-bold uppercase tracking-wider text-gray-400 dark:text-gray-500">Sort</label>
            <select
              value={sort}
              onChange={(e) => setSort(e.target.value)}
              className="rounded-xl bg-gray-50 dark:bg-gray-950 border border-gray-200 dark:border-gray-800 px-2.5 py-1.5 text-xs focus:outline-none focus:ring-2 focus:ring-green-500/40"
            >
              {SORT_OPTIONS.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
            </select>

            <label className="text-[10px] font-bold uppercase tracking-wider text-gray-400 dark:text-gray-500">Type</label>
            <select
              value={type}
              onChange={(e) => setType(e.target.value)}
              className="rounded-xl bg-gray-50 dark:bg-gray-950 border border-gray-200 dark:border-gray-800 px-2.5 py-1.5 text-xs focus:outline-none focus:ring-2 focus:ring-green-500/40"
            >
              {TYPE_OPTIONS.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
            </select>

            <label className="text-[10px] font-bold uppercase tracking-wider text-gray-400 dark:text-gray-500">Generative AI</label>
            <select
              value={ai}
              onChange={(e) => setAi(e.target.value)}
              className="rounded-xl bg-gray-50 dark:bg-gray-950 border border-gray-200 dark:border-gray-800 px-2.5 py-1.5 text-xs focus:outline-none focus:ring-2 focus:ring-green-500/40"
            >
              {AI_OPTIONS.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
            </select>
          </div>
        </form>
      </div>

      {error && (
        <div className="rounded-xl border border-red-200 bg-red-50 dark:bg-red-900/20 dark:border-red-900/40 text-red-700 dark:text-red-300 px-3 py-2 text-[11px]">
          {error}
        </div>
      )}

      {/* Result summary */}
      {!loading && results && (
        <div className="flex flex-wrap items-center gap-2 text-[11px]">
          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 font-bold text-gray-700 dark:text-gray-200">
            {total !== null ? total.toLocaleString() : results.length} assets
          </span>
          {aiCount !== null && (
            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-purple-50 dark:bg-purple-900/20 border border-purple-200 dark:border-purple-800/40 text-purple-700 dark:text-purple-300 font-bold">
              <Sparkles size={11} /> {aiCount.toLocaleString()} AI
            </span>
          )}
          {nonAiCount !== null && (
            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-emerald-50 dark:bg-emerald-900/20 border border-emerald-200 dark:border-emerald-800/40 text-emerald-700 dark:text-emerald-300 font-bold">
              <ShieldCheck size={11} /> {nonAiCount.toLocaleString()} non-AI
            </span>
          )}
        </div>
      )}

      {/* Results grid */}
      {loading ? (
        <div className="flex flex-col items-center justify-center py-20 text-gray-400">
          <Loader2 size={26} className="animate-spin text-green-500" />
          <p className="text-xs mt-3">Searching Adobe Stock…</p>
        </div>
      ) : results && results.length > 0 ? (
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {results.map((a, idx) => (
            <AssetCard
              key={a.assetId ?? idx}
              asset={a}
              copied={copied}
              onCopy={copy}
              onOpen={openStock}
              contributorLink={contributorLink}
            />
          ))}
        </div>
      ) : results && results.length === 0 ? (
        <div className="rounded-2xl bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 p-10 text-center">
          <BarChart3 size={22} className="mx-auto text-gray-300 dark:text-gray-600" />
          <p className="text-xs text-gray-500 dark:text-gray-400 mt-3">
            {query.trim() ? `Couldn't find any assets matching "${query.trim()}" — try a different keyword.` : 'No results yet — run an analysis above.'}
          </p>
        </div>
      ) : (
        <div className="rounded-2xl bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 p-10 text-center">
          <BarChart3 size={22} className="mx-auto text-gray-300 dark:text-gray-600" />
          <p className="text-xs text-gray-500 dark:text-gray-400 mt-3">
            Search a keyword or contributor ID to analyze real Adobe Stock assets.
          </p>
        </div>
      )}

      {/* Pagination */}
      {results && results.length > 0 && (
        <div className="flex items-center justify-between gap-2">
          <button
            onClick={() => run(page - 1, query, searchMode)}
            disabled={page <= 1 || loading}
            className="inline-flex items-center gap-1 px-3 py-2 rounded-xl bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 text-[11px] font-bold text-gray-600 dark:text-gray-300 hover:border-green-400 disabled:opacity-40 transition-colors"
          >
            <ChevronLeft size={12} /> Prev
          </button>
          <span className="text-[11px] text-gray-500 dark:text-gray-400 font-bold">Page {page}</span>
          <button
            onClick={() => run(page + 1, query, searchMode)}
            disabled={!hasNext || loading}
            className="inline-flex items-center gap-1 px-3 py-2 rounded-xl bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 text-[11px] font-bold text-gray-600 dark:text-gray-300 hover:border-green-400 disabled:opacity-40 transition-colors"
          >
            Next <ChevronRight size={12} />
          </button>
        </div>
      )}
    </section>
  );
}