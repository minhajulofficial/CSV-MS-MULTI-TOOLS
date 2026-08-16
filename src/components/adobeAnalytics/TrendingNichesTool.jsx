// Trending Niches — which Adobe Stock niches are trending right now, and
// which images are actually selling in them (most-downloaded first).
//
// The niche list comes from the admin-verified Adobe trend themes / hot
// keywords (trendingNiches.js). Live stats (total results + top download
// count) and the most-downloaded images per niche come from /api/adobe-search
// (keyless, same source as the Adobe Analytics tool).

import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  TrendingUp,
  Loader2,
  Download,
  Sparkles,
  ArrowLeft,
  Check,
  Search as SearchIcon,
} from 'lucide-react';
import AssetCard from './AssetCard';
import { FilterSelects } from './adobeFilters';
import { getTrendingNiches } from '../../services/trendingNiches';
import { useToast } from '../../contexts/ToastContext';

const PAGE_SIZE = 100;

export default function TrendingNichesTool() {
  const toast = useToast();
  const [niches, setNiches] = useState([]);
  const [stats, setStats] = useState({});
  const [statsLoading, setStatsLoading] = useState(false);
  const [statsError, setStatsError] = useState(null);
  const [selected, setSelected] = useState(null); // niche name
  const [results, setResults] = useState(null);
  const [page, setPage] = useState(1);
  const [hasNext, setHasNext] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [copied, setCopied] = useState(null);
  const [type, setType] = useState('all');
  const [ai, setAi] = useState('all');
  const abortRef = useRef(null);

  const fetchStats = useCallback(async (list, t, a) => {
    setStatsLoading(true);
    setStatsError(null);
    const target = list.length > 12 ? list.slice(0, 12) : list;
    const resultsMap = {};
    try {
      const responses = await Promise.all(
        target.map(async (n) => {
          const params = new URLSearchParams({ keyword: n.name, offset: '0', sort: 'downloads', type: t, ai: a });
          const res = await fetch(`/api/adobe-search?${params}`);
          const data = await res.json();
          return { name: n.name, ok: res.ok && data.success, total: data.total_count ?? null, top: (data.data || [])[0] || null, error: data.error || null };
        })
      );
      for (const r of responses) {
        if (r.ok) resultsMap[r.name] = { total: r.total, top: r.top };
      }
      setStats(resultsMap);
      if (Object.keys(resultsMap).length < target.length) setStatsError('Some niches could not be refreshed.');
    } catch (e) {
      setStatsError(e.message || 'Failed to load niche stats.');
    } finally {
      setStatsLoading(false);
    }
  }, []);

  useEffect(() => {
    let live = true;
    getTrendingNiches()
      .then((list) => {
        if (!live) return;
        setNiches(list);
        fetchStats(list, type, ai);
      })
      .catch((e) => setStatsError(e.message || 'Failed to load niches.'));
    return () => { live = false; };
  }, [fetchStats, type, ai]);

  const run = useCallback(async (niche, pageNumber, t, a) => {
    if (abortRef.current) abortRef.current.abort();
    const ctrl = new AbortController();
    abortRef.current = ctrl;
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams({ keyword: niche, offset: String((pageNumber - 1) * PAGE_SIZE), sort: 'downloads', type: t, ai: a });
      const res = await fetch(`/api/adobe-search?${params}`, { signal: ctrl.signal });
      const data = await res.json();
      if (!res.ok || !data.success) throw new Error(data.error || `Request failed (${res.status})`);
      setResults(data.data || []);
      setPage(pageNumber);
      setHasNext((data.data || []).length >= PAGE_SIZE);
    } catch (e) {
      if (e.name === 'AbortError') return;
      setError(e.message || 'Failed to load niche assets.');
    } finally {
      setLoading(false);
    }
  }, []);

  // Refresh the opened niche's top-downloads when filters change.
  useEffect(() => {
    if (selected) {
      setResults(null);
      setPage(1);
      setHasNext(false);
      run(selected, 1, type, ai);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [type, ai]);

  function openNiche(n) {
    setSelected(n);
    setResults(null);
    setPage(1);
    setHasNext(false);
    run(n, 1, type, ai);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  function back() {
    setSelected(null);
    setResults(null);
  }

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

  // ----- Selected niche: most-downloaded images -----
  if (selected) {
    return (
      <section className="space-y-4">
        <div className="rounded-2xl bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 p-4">
          <div className="flex items-center gap-2 flex-wrap">
            <button
              onClick={back}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-gray-100 dark:bg-gray-800 text-[11px] font-bold text-gray-600 dark:text-gray-300 hover:bg-gray-200 dark:hover:bg-gray-700 transition-colors"
            >
              <ArrowLeft size={12} /> All niches
            </button>
            <span className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-green-500/10 text-green-500">
              <TrendingUp size={16} />
            </span>
            <div className="min-w-0">
              <p className="text-sm font-extrabold truncate">{selected}</p>
              <p className="text-[11px] text-gray-500 dark:text-gray-400">Most-downloaded images in this niche (live)</p>
            </div>
            {stats[selected]?.total != null && (
              <span className="ml-auto inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-emerald-50 dark:bg-emerald-900/20 border border-emerald-200 dark:border-emerald-800/40 text-emerald-700 dark:text-emerald-300 text-[11px] font-bold">
                <Download size={11} /> {stats[selected].total.toLocaleString()} assets in niche
              </span>
            )}
          </div>
          <div className="mt-3 border-t border-gray-100 dark:border-gray-800 pt-3">
            <FilterSelects type={type} ai={ai} onType={setType} onAi={setAi} />
          </div>
        </div>

        {error && (
          <div className="rounded-xl border border-red-200 bg-red-50 dark:bg-red-900/20 dark:border-red-900/40 text-red-700 dark:text-red-300 px-3 py-2 text-[11px]">{error}</div>
        )}

        {loading ? (
          <div className="flex flex-col items-center justify-center py-20 text-gray-400">
            <Loader2 size={26} className="animate-spin text-green-500" />
            <p className="text-xs mt-3">Loading top downloads for “{selected}”…</p>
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
                rank={idx + (page - 1) * PAGE_SIZE + 1}
              />
            ))}
          </div>
        ) : results && results.length === 0 ? (
          <div className="rounded-2xl bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 p-10 text-center">
            <SearchIcon size={22} className="mx-auto text-gray-300 dark:text-gray-600" />
            <p className="text-xs text-gray-500 dark:text-gray-400 mt-3">No assets found for “{selected}”.</p>
          </div>
        ) : null}

        {results && results.length > 0 && (
          <div className="flex items-center justify-between gap-2">
            <button
              onClick={() => run(selected, page - 1, type, ai)}
              disabled={page <= 1 || loading}
              className="inline-flex items-center gap-1 px-3 py-2 rounded-xl bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 text-[11px] font-bold text-gray-600 dark:text-gray-300 hover:border-green-400 disabled:opacity-40 transition-colors"
            >
              Prev
            </button>
            <span className="text-[11px] text-gray-500 dark:text-gray-400 font-bold">Page {page}</span>
            <button
              onClick={() => run(selected, page + 1, type, ai)}
              disabled={!hasNext || loading}
              className="inline-flex items-center gap-1 px-3 py-2 rounded-xl bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 text-[11px] font-bold text-gray-600 dark:text-gray-300 hover:border-green-400 disabled:opacity-40 transition-colors"
            >
              Next
            </button>
          </div>
        )}
      </section>
    );
  }

  // ----- Niche list with live stats -----
  return (
    <section className="space-y-4">
      <div className="rounded-2xl bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 p-4">
        <div className="flex items-center gap-2">
          <span className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-green-500/10 text-green-500">
            <TrendingUp size={16} />
          </span>
          <div>
            <p className="text-sm font-extrabold flex items-center gap-2">
              Trending Niches
              <span className="px-1.5 py-0.5 rounded-full bg-amber-100 dark:bg-amber-900/30 text-amber-700 dark:text-amber-300 text-[9px] font-bold uppercase tracking-wider">Live</span>
            </p>
            <p className="text-[11px] text-gray-500 dark:text-gray-400">
              Official Adobe trend themes — click a niche to see its most-downloaded images.
            </p>
          </div>
          {statsLoading && <Loader2 size={14} className="ml-auto animate-spin text-green-500" />}
          {statsError && !statsLoading && (
            <span className="ml-auto text-[10px] text-amber-600 dark:text-amber-400">{statsError}</span>
          )}
        </div>
        <div className="mt-3 border-t border-gray-100 dark:border-gray-800 pt-3">
          <FilterSelects type={type} ai={ai} onType={setType} onAi={setAi} />
        </div>
      </div>

      <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
        {niches.map((n) => {
          const s = stats[n.name];
          return (
            <button
              key={n.name}
              onClick={() => openNiche(n.name)}
              className="group rounded-2xl bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 overflow-hidden text-left hover:border-green-400/60 hover:shadow-sm transition-all"
            >
              <div className="relative aspect-[16/9] bg-gray-100 dark:bg-gray-950">
                {s?.top?.thumbnailUrl ? (
                  <img src={s.top.thumbnailUrl} alt={n.name} loading="lazy" className="w-full h-full object-cover group-hover:scale-[1.02] transition-transform" />
                ) : (
                  <div className="w-full h-full flex items-center justify-center text-gray-300 dark:text-gray-600">
                    <TrendingUp size={20} />
                  </div>
                )}
                <span className="absolute top-2 left-2 px-1.5 py-0.5 rounded bg-black/60 backdrop-blur text-white text-[9px] font-bold uppercase tracking-wider">Trending</span>
              </div>
              <div className="p-3">
                <p className="text-xs font-extrabold">{n.name}</p>
                {n.hint && <p className="text-[10px] text-gray-500 dark:text-gray-400 mt-0.5 line-clamp-2">{n.hint}</p>}
                <div className="flex flex-wrap items-center gap-1.5 mt-2 text-[10px]">
                  {s ? (
                    <>
                      <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-gray-100 dark:bg-gray-800 text-gray-600 dark:text-gray-300 font-bold">
                        <Sparkles size={9} /> {s.total != null ? s.total.toLocaleString() : '—'} results
                      </span>
                      {s.top?.downloadCount != null && (
                        <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-emerald-50 dark:bg-emerald-900/20 text-emerald-700 dark:text-emerald-300 font-bold">
                          <Download size={9} /> top {s.top.downloadCount.toLocaleString()} dl
                        </span>
                      )}
                    </>
                  ) : (
                    <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-gray-100 dark:bg-gray-800 text-gray-400 font-bold">
                      {statsLoading ? 'loading…' : 'no data'}
                    </span>
                  )}
                  <span className="ml-auto inline-flex items-center gap-1 text-[10px] font-bold text-green-600 dark:text-green-400 opacity-0 group-hover:opacity-100 transition-opacity">
                    <Check size={10} /> View top downloads
                  </span>
                </div>
              </div>
            </button>
          );
        })}
      </div>
    </section>
  );
}