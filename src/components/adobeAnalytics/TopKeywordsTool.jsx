// Most-Downloaded Keywords — a curated, research-backed keyword universe for
// Adobe Stock across ALL file types. Built from Ubersuggest keyword research
// on stock.adobe.com (est. visits / volume / difficulty) plus a hand-picked
// set of proven high-download PNG topics. Live download stats are pulled on
// demand through /api/adobe-search (keyless) so every number stays real.

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  ListOrdered,
  Loader2,
  RefreshCw,
  Search as SearchIcon,
  TrendingUp,
  BarChart3,
  ExternalLink,
  Download,
  Eye,
} from 'lucide-react';
import ADOBE_TOP_KEYWORDS from '../../data/adobeTopKeywords';
import { FilterSelects } from './adobeFilters';
import { useToast } from '../../contexts/ToastContext';

const MAX_SCAN = 40;
const fmt = (n) => (n || 0).toLocaleString();

export default function TopKeywordsTool() {
  const toast = useToast();
  const navigate = useNavigate();

  const [q, setQ] = useState('');
  const [sort, setSort] = useState('curated');
  const [type, setType] = useState('all');
  const [ai, setAi] = useState('all');
  const [scanning, setScanning] = useState(false);
  const [scanned, setScanned] = useState({}); // norm keyword -> {dl, total, asset}
  const [scannedAt, setScannedAt] = useState(null);
  const [copied, setCopied] = useState(null);
  const [expanded, setExpanded] = useState({});

  const filtered = useMemo(() => {
    const needle = q.trim().toLowerCase();
    const list = ADOBE_TOP_KEYWORDS.filter((k) => {
      if (needle && !k.k.toLowerCase().includes(needle)) return false;
      return true;
    });
    const live = (k) => scanned[k.k.toLowerCase()];
    const dl = (k) => live(k)?.dl || 0;
    list.sort((a, b) => {
      if (sort === 'visits') return (b.ev || 0) - (a.ev || 0);
      if (sort === 'volume') return (b.v || 0) - (a.v || 0);
      if (sort === 'downloads') return dl(b) - dl(a);
      // curated: hand-picks first, then est. visits
      if (!!a.pkg !== !!b.pkg) return a.pkg ? -1 : 1;
      return (b.ev || 0) - (a.ev || 0);
    });
    return list;
  }, [q, sort, scanned]);

  const scan = useCallback(async () => {
    if (scanning) return;
    const targets = filtered.slice(0, MAX_SCAN);
    if (!targets.length) return;
    setScanning(true);
    const next = {};
    try {
      for (const t of targets) {
        try {
          const params = new URLSearchParams({
            keyword: t.k,
            offset: '0',
            sort: 'downloads',
            type,
            ai,
          });
          const res = await fetch(`/api/adobe-search?${params}`);
          const data = await res.json();
          const assets = Array.isArray(data.data) ? data.data : [];
          const topAsset = assets[0] || null;
          next[t.k.toLowerCase()] = {
            dl: topAsset?.downloadCount ?? 0,
            total: data.total_count ?? assets.length,
            asset: topAsset,
          };
        } catch {
          // skip failed keyword, keep scanning the rest
        }
      }
      setScanned((prev) => ({ ...prev, ...next }));
      setScannedAt(new Date());
    } finally {
      setScanning(false);
    }
  }, [filtered, scanning, type, ai]);

  useEffect(() => {
    scan();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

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

  function analyze(kw) {
    navigate(`?tab=adobe&q=${encodeURIComponent(kw)}&searchType=keyword`);
  }

  function toggleRow(kw) {
    setExpanded((prev) => ({ ...prev, [kw]: !prev[kw] }));
  }

  const scannedCount = Object.keys(scanned).length;

  return (
    <section className="space-y-4">
      <div className="rounded-2xl bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 p-4">
        <div className="flex items-center gap-2 flex-wrap">
          <span className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-indigo-500/15 text-indigo-500">
            <ListOrdered size={16} />
          </span>
          <div>
            <p className="text-sm font-extrabold flex items-center gap-2">
              Most-Downloaded Keywords
              <span className="px-1.5 py-0.5 rounded-full bg-indigo-100 dark:bg-indigo-900/30 text-indigo-700 dark:text-indigo-300 text-[9px] font-bold uppercase tracking-wider">All Types</span>
            </p>
            <p className="text-[11px] text-gray-500 dark:text-gray-400">
              {ADOBE_TOP_KEYWORDS.length} research-backed keywords across every file type — from Ubersuggest data on stock.adobe.com plus hand-picked PNG topics. Live download counts via Adobe search, refreshed on demand.
            </p>
          </div>
          <button
            onClick={scan}
            disabled={scanning}
            className="ml-auto inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-indigo-500/10 dark:bg-indigo-500/15 text-indigo-600 dark:text-indigo-300 text-[11px] font-bold hover:bg-indigo-500/20 dark:hover:bg-indigo-500/25 disabled:opacity-50 transition-colors"
          >
            {scanning ? <Loader2 size={12} className="animate-spin" /> : <Download size={12} />} {scanning ? `Scanning…` : `Refresh live counts`}
          </button>
        </div>

        <div className="mt-3 border-t border-gray-100 dark:border-gray-800 pt-3 flex flex-wrap items-center gap-2 text-[11px]">
          <FilterSelects type={type} ai={ai} onType={setType} onAi={setAi} />
          <label className="text-[10px] font-bold uppercase tracking-wider text-gray-400 dark:text-gray-500 ml-1">Sort</label>
          <select
            value={sort}
            onChange={(e) => setSort(e.target.value)}
            className="rounded-xl bg-gray-50 dark:bg-gray-950 border border-gray-200 dark:border-gray-800 px-2.5 py-1.5 text-xs focus:outline-none focus:ring-2 focus:ring-green-500/40"
          >
            <option value="curated">Hand-picked first</option>
            <option value="visits">Est. visits</option>
            <option value="volume">Search volume</option>
            <option value="downloads">Live downloads</option>
          </select>
          <div className="relative flex-1 min-w-[180px]">
            <SearchIcon size={13} className="absolute top-1/2 left-3 -translate-y-1/2 text-gray-400" />
            <input
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Filter keywords…"
              className="w-full pl-8 pr-3 py-1.5 rounded-xl bg-gray-50 dark:bg-gray-950 border border-gray-200 dark:border-gray-800 text-xs focus:outline-none focus:ring-2 focus:ring-green-500/40"
            />
          </div>
        </div>

        {scannedAt && !scanning && (
          <p className="text-[10px] text-gray-400 dark:text-gray-500 mt-2">
            Live counts for {scannedCount} keyword{scannedCount === 1 ? '' : 's'} · checked {scannedAt.toLocaleTimeString()} · downloads = top asset's cumulative count for "{sort === 'downloads' ? 'this filter' : 'All Types / All AI'}".
          </p>
        )}
      </div>

      {filtered.length === 0 ? (
        <div className="rounded-2xl bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 p-10 text-center">
          <SearchIcon size={22} className="mx-auto text-gray-300 dark:text-gray-600" />
          <p className="text-xs text-gray-500 dark:text-gray-400 mt-3">No keywords match your filter.</p>
        </div>
      ) : (
        <div className="rounded-2xl bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 overflow-hidden">
          <div className="hidden md:grid grid-cols-12 gap-2 px-4 py-2 bg-gray-50/60 dark:bg-gray-900/40 text-[10px] uppercase tracking-wider text-gray-500 dark:text-gray-400 font-bold border-b border-gray-100 dark:border-gray-800">
            <span className="col-span-1">#</span>
            <span className="col-span-3">Keyword</span>
            <span className="col-span-2 text-right">Est. visits</span>
            <span className="col-span-1 text-right">Volume</span>
            <span className="col-span-2 text-right">Top download</span>
            <span className="col-span-1 text-right">Results</span>
            <span className="col-span-2 text-right"></span>
          </div>
          <ul className="divide-y divide-gray-100 dark:divide-gray-800">
            {filtered.map((k, idx) => {
              const key = k.k.toLowerCase();
              const live = scanned[key];
              const open = !!expanded[k.k];
              return (
                <li key={k.k}>
                  <div className="grid grid-cols-2 md:grid-cols-12 gap-2 px-4 py-2.5 items-center hover:bg-gray-50/50 dark:hover:bg-gray-800/30 transition-colors">
                    <span className="col-span-1 inline-flex h-5 w-5 items-center justify-center rounded-md bg-gray-100 dark:bg-gray-800 text-[10px] font-extrabold text-gray-500 dark:text-gray-400">
                      {idx + 1}
                    </span>
                    <div className="col-span-1 md:col-span-3 min-w-0">
                      <button
                        onClick={() => toggleRow(k.k)}
                        className="text-xs font-bold text-left hover:text-indigo-600 dark:hover:text-indigo-300 line-clamp-1"
                        title={k.k}
                      >
                        {k.k}
                      </button>
                      <div className="flex items-center gap-1 mt-0.5">
                        {k.pkg && (
                          <span className="px-1 py-0.5 rounded bg-indigo-100 dark:bg-indigo-900/40 text-indigo-700 dark:text-indigo-300 text-[8px] font-bold uppercase tracking-wider">Hand-picked</span>
                        )}
                        {k.d > 0 && (
                          <span className="inline-flex items-center gap-0.5 text-[9px] text-gray-400">
                            <TrendingUp size={9} /> diff {k.d}/100
                          </span>
                        )}
                      </div>
                    </div>
                    <span className="hidden md:block col-span-2 text-right text-[11px] text-gray-600 dark:text-gray-300">{k.ev ? fmt(k.ev) : '—'}</span>
                    <span className="hidden md:block col-span-1 text-right text-[11px] text-gray-600 dark:text-gray-300">{k.v ? fmt(k.v) : '—'}</span>
                    <div className="col-span-2 text-right">
                      {live ? (
                        <span className="inline-flex items-center gap-1 text-[11px] font-extrabold text-green-600 dark:text-green-400">
                          <Download size={10} /> {fmt(live.dl)}
                        </span>
                      ) : (
                        <span className="text-[10px] text-gray-300 dark:text-gray-600">—</span>
                      )}
                    </div>
                    <div className="hidden md:block col-span-1 text-right text-[11px] text-gray-500 dark:text-gray-400">
                      {live ? fmt(live.total) : '—'}
                    </div>
                    <div className="col-span-2 flex items-center justify-end gap-1">
                      <button
                        onClick={() => analyze(k.k)}
                        className="inline-flex items-center gap-1 px-2 py-1 rounded-md bg-gray-100 dark:bg-gray-800 text-[10px] font-bold text-gray-600 dark:text-gray-300 hover:bg-green-500 hover:text-white transition-colors"
                        title="Open full analysis in Adobe Analytics"
                      >
                        <BarChart3 size={10} /> Analyze
                      </button>
                      <button
                        onClick={() => copy(k.k, `kw-${k.k}`)}
                        className="inline-flex items-center gap-1 px-2 py-1 rounded-md bg-gray-100 dark:bg-gray-800 text-[10px] font-bold text-gray-600 dark:text-gray-300 hover:bg-green-500 hover:text-white transition-colors"
                        title="Copy keyword"
                      >
                        {copied === `kw-${k.k}` ? '✓' : 'Copy'}
                      </button>
                    </div>
                  </div>

                  {open && (
                    <div className="px-4 pb-3">
                      <div className="rounded-xl border border-gray-100 dark:border-gray-700 bg-gray-50/50 dark:bg-gray-800/40 p-3">
                        {live?.asset ? (
                          <div className="flex items-start gap-3">
                            {live.asset.thumbnailUrl && (
                              <img
                                src={live.asset.thumbnailUrl}
                                alt={live.asset.title}
                                loading="lazy"
                                className="w-20 h-16 rounded-lg object-cover border border-gray-200 dark:border-gray-700"
                              />
                            )}
                            <div className="min-w-0 flex-1">
                              <p className="text-[11px] font-bold line-clamp-2">{live.asset.title}</p>
                              <p className="text-[10px] text-gray-500 dark:text-gray-400 mt-1">
                                Top download · <strong className="text-green-600 dark:text-green-400">{fmt(live.dl)}</strong> downloads · {fmt(live.total)} total results
                                {live.asset.contentType ? ` · ${live.asset.contentType}` : ''}
                              </p>
                              <div className="flex flex-wrap gap-1 mt-2">
                                <button
                                  onClick={() => window.open(live.asset.assetUrl || `https://stock.adobe.com/${live.asset.assetId}`, '_blank', 'noopener,noreferrer')}
                                  className="inline-flex items-center gap-1 px-2 py-1 rounded-md bg-gray-100 dark:bg-gray-800 text-[10px] font-bold text-gray-600 dark:text-gray-300 hover:bg-green-500 hover:text-white transition-colors"
                                >
                                  <ExternalLink size={9} /> Open in Stock
                                </button>
                                <button
                                  onClick={() => analyze(k.k)}
                                  className="inline-flex items-center gap-1 px-2 py-1 rounded-md bg-gray-100 dark:bg-gray-800 text-[10px] font-bold text-gray-600 dark:text-gray-300 hover:bg-indigo-500 hover:text-white transition-colors"
                                >
                                  <BarChart3 size={9} /> Full analysis
                                </button>
                              </div>
                            </div>
                          </div>
                        ) : (
                          <div className="flex items-center gap-2 text-[11px] text-gray-500 dark:text-gray-400">
                            <Eye size={12} className="text-gray-300 dark:text-gray-600" />
                            No live scan yet for this keyword — hit Refresh live counts above, or run a full analysis.
                          </div>
                        )}
                      </div>
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
          {filtered.length > MAX_SCAN && (
            <div className="px-4 py-2.5 text-center">
              <button
                onClick={scan}
                disabled={scanning}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-gray-100 dark:bg-gray-800 text-[11px] font-bold text-gray-600 dark:text-gray-300 hover:bg-indigo-500 hover:text-white disabled:opacity-50 transition-colors"
              >
                {scanning ? <Loader2 size={12} className="animate-spin" /> : <RefreshCw size={12} />} Refresh live counts for the top {Math.min(MAX_SCAN, filtered.length)} visible
              </button>
            </div>
          )}
        </div>
      )}

      <p className="text-[10px] text-gray-400 dark:text-gray-500 text-center max-w-2xl mx-auto leading-relaxed">
        Keyword research: Ubersuggest rankings for stock.adobe.com (est. visits, volume, difficulty). Hand-picked set: proven high-download PNG topics (flags, food, business icons, seasonal, isolated people). Downloads are real cumulative Adobe counts from the live search API — not estimates.
      </p>
    </section>
  );
}