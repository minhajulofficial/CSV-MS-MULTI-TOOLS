// Weekly Top Downloads — the most-downloaded Adobe Stock assets right now,
// aggregated across the trending niches. Ranked #1..100, refreshed live from
// /api/adobe-search (keyless). UI mirrors the Adobe Analytics cards with
// prominent rank badges + download counts.

import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Trophy,
  Loader2,
  RefreshCw,
  Search as SearchIcon,
  TrendingUp,
} from 'lucide-react';
import AssetCard from './AssetCard';
import { FilterSelects } from './adobeFilters';
import { getTrendingNiches, AGGREGATE_NICHES } from '../../services/trendingNiches';
import { useToast } from '../../contexts/ToastContext';

const MAX_LIST = 100;

export default function TopDownloadsTool() {
  const toast = useToast();
  const [list, setList] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [updated, setUpdated] = useState(null);
  const [copied, setCopied] = useState(null);
  const [scannedNiches, setScannedNiches] = useState(0);
  const [type, setType] = useState('all');
  const [ai, setAi] = useState('all');
  const abortRef = useRef(null);

  const load = useCallback(async (t, a) => {
    if (abortRef.current) abortRef.current.abort();
    const ctrl = new AbortController();
    abortRef.current = ctrl;
    setLoading(true);
    setError(null);
    try {
      const niches = await getTrendingNiches();
      const targets = niches.slice(0, AGGREGATE_NICHES);
      setScannedNiches(targets.length);

      const responses = await Promise.all(
        targets.map(async (n) => {
          const params = new URLSearchParams({ keyword: n.name, offset: '0', sort: 'downloads', type: t, ai: a });
          const res = await fetch(`/api/adobe-search?${params}`, { signal: ctrl.signal });
          const data = await res.json();
          return (data.success && Array.isArray(data.data)) ? data.data : [];
        })
      );

      const seen = new Map();
      for (const batch of responses) {
        for (const a of batch) {
          if (!a || a.assetId == null) continue;
          if (!seen.has(a.assetId)) seen.set(a.assetId, a);
        }
      }
      const merged = Array.from(seen.values())
        .sort((a, b) => (b.downloadCount ?? 0) - (a.downloadCount ?? 0))
        .slice(0, MAX_LIST);
      setList(merged);
      setUpdated(new Date());
    } catch (e) {
      if (e.name === 'AbortError') return;
      setError(e.message || 'Failed to build the top-downloads list.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load(type, ai);
  }, [load, type, ai]);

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
      <div className="rounded-2xl bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 p-4">
        <div className="flex items-center gap-2 flex-wrap">
          <span className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-amber-500/15 text-amber-500">
            <Trophy size={16} />
          </span>
          <div>
            <p className="text-sm font-extrabold flex items-center gap-2">
              Weekly Top Downloads
              <span className="px-1.5 py-0.5 rounded-full bg-amber-100 dark:bg-amber-900/30 text-amber-700 dark:text-amber-300 text-[9px] font-bold uppercase tracking-wider">Live</span>
            </p>
            <p className="text-[11px] text-gray-500 dark:text-gray-400">
              The most-downloaded Adobe Stock assets across today's trending niches — refreshed live, ranked #1–{MAX_LIST}.
            </p>
          </div>
          <button
            onClick={() => load(type, ai)}
            disabled={loading}
            className="ml-auto inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-gray-100 dark:bg-gray-800 text-[11px] font-bold text-gray-600 dark:text-gray-300 hover:bg-gray-200 dark:hover:bg-gray-700 disabled:opacity-50 transition-colors"
          >
            {loading ? <Loader2 size={12} className="animate-spin" /> : <RefreshCw size={12} />} Refresh
          </button>
        </div>
        <div className="mt-3 border-t border-gray-100 dark:border-gray-800 pt-3">
          <FilterSelects type={type} ai={ai} onType={setType} onAi={setAi} />
        </div>
        {updated && !loading && (
          <p className="text-[10px] text-gray-400 dark:text-gray-500 mt-2">
            Scanned {scannedNiches} trending niches · updated {updated.toLocaleTimeString()} · downloads are cumulative Adobe counts, sorted live.
          </p>
        )}
      </div>

      {error && (
        <div className="rounded-xl border border-red-200 bg-red-50 dark:bg-red-900/20 dark:border-red-900/40 text-red-700 dark:text-red-300 px-3 py-2 text-[11px]">{error}</div>
      )}

      {loading ? (
        <div className="flex flex-col items-center justify-center py-20 text-gray-400">
          <Loader2 size={26} className="animate-spin text-amber-500" />
          <p className="text-xs mt-3">Scanning trending niches for top downloads…</p>
        </div>
      ) : list.length > 0 ? (
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {list.map((a, idx) => (
            <AssetCard
              key={a.assetId}
              asset={a}
              copied={copied}
              onCopy={copy}
              onOpen={openStock}
              contributorLink={contributorLink}
              rank={idx + 1}
            />
          ))}
        </div>
      ) : (
        <div className="rounded-2xl bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 p-10 text-center">
          <TrendingUp size={22} className="mx-auto text-gray-300 dark:text-gray-600" />
          <p className="text-xs text-gray-500 dark:text-gray-400 mt-3">
            <SearchIcon size={10} className="inline" /> No data yet — try refreshing.
          </p>
        </div>
      )}
    </section>
  );
}