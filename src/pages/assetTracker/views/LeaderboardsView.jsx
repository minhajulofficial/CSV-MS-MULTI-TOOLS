// Asset Tracker - Leaderboards. Ranking boards for the observed dataset.
// Timeframe pills map to the closest real window we hold (7D / 30D /
// all-time); Today/90D are clearly flagged as approximations so we never
// imply data we don't have.
import React, { useMemo, useState } from 'react';
import { Trophy, TrendingUp, ArrowUpDown, Info } from 'lucide-react';
import useAssetTracker from '../useAssetTracker';
import { statusFor } from '../../../services/assetTracker';
import { IntelCard, ProvenanceTag, MomentumBadge, EmptyState, NoteBanner } from '../../marketIntel/IntelUi';

const TIMEFRAMES = [
  { key: 'today', label: 'Today' },
  { key: '7d', label: '7D' },
  { key: '30d', label: '30D' },
  { key: '90d', label: '90D' },
  { key: 'all', label: 'All time' },
];

function primaryMetric(tf, a) {
  const p = statusFor(a);
  if (tf === 'today') return { v: p.d7, win: 'last-7-day downloads (closest window to today)' };
  if (tf === '7d') return { v: p.d7, win: 'last 7 days' };
  if (tf === '30d') return { v: p.d30, win: 'last 30 days' };
  if (tf === '90d') return { v: p.d30, win: 'last 30 days (90-day window not tracked)' };
  return { v: p.downloads, win: 'all time' };
}

export default function LeaderboardsView({ onOpen }) {
  const tracker = useAssetTracker();
  const [tf, setTf] = useState('7d');
  const [sort, setSort] = useState('default');

  const note =
    tf === 'today'
      ? 'No intraday data is collected — the Today board ranks by last-7-day downloads as the closest real window.'
      : tf === '90d'
      ? '90-day data is not tracked on sample/import rows — this board ranks by the closest window we hold (30 days).'
      : null;

  const boards = useMemo(() => {
    const list = tracker.assets.map((a) => primaryMetric(tf, a).v !== 0 ? { a, m: primaryMetric(tf, a) } : null).filter(Boolean);
    if (!list.length) return { rows: [], metricLabel: '' };
    const arr = [...list];
    const sorter = (key) => (x, y) => y[key] - x[key];
    if (sort === 'downloads') arr.sort(sorter('downloads'));
    else if (sort === 'growth') arr.sort(sorter('growth'));
    else if (sort === 'velocity') arr.sort(sorter('velocity'));
    else arr.sort((x, y) => y.m.v - x.m.v);
    const metricLabel = arr[0]?.m.win || '';
    return { rows: arr, metricLabel };
  }, [tracker.assets, tf, sort]);

  return (
    <div className="space-y-4">
      <IntelCard
        title="Leaderboards"
        subtitle={'Ranked by ' + boards.metricLabel}
        action={<ProvenanceTag source="computed" />}
      >
        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex items-center gap-1 p-1 rounded-lg bg-gray-100 dark:bg-gray-900 border border-gray-200 dark:border-gray-800 text-[11px] font-bold">
            {TIMEFRAMES.map((t) => (
              <button
                key={t.key}
                onClick={() => setTf(t.key)}
                className={`px-2.5 py-1 rounded-md transition-colors ${tf === t.key ? 'bg-white dark:bg-gray-800 text-green-600 shadow-sm' : 'text-gray-500 dark:text-gray-400'}`}
              >
                {t.label}
              </button>
            ))}
          </div>
          <select
            value={sort}
            onChange={(e) => setSort(e.target.value)}
            className="px-2.5 py-1.5 rounded-lg bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 text-[11px] font-bold text-gray-600 dark:text-gray-300 focus:outline-none"
          >
            <option value="default">Rank by {TIMEFRAMES.find((t) => t.key === tf)?.label} metric</option>
            <option value="downloads">Sort: Downloads</option>
            <option value="growth">Sort: Growth</option>
            <option value="velocity">Sort: Velocity</option>
          </select>
        </div>

        {note && (
          <div className="mt-2.5 rounded-lg border border-amber-200/70 dark:border-amber-900/40 bg-amber-50/60 dark:bg-amber-900/10 px-3 py-2 text-[10px] text-amber-800 dark:text-amber-300 flex gap-1.5">
            <Info size={12} className="shrink-0 mt-0.5" /> {note}
          </div>
        )}

        {boards.rows.length === 0 ? (
          <EmptyState icon={<Trophy size={20} />} title="No ranked assets for this window" note="Import your portfolio CSV to populate the boards." />
        ) : (
          <div className="mt-3 space-y-1.5">
            {boards.rows.slice(0, 12).map(({ a, m }, i) => {
              const p = statusFor(a);
              const medal = i === 0 ? '🥇' : i === 1 ? '🥈' : i === 2 ? '🥉' : null;
              return (
                <button
                  key={a.id}
                  onClick={() => onOpen && onOpen(a)}
                  className="w-full flex items-center gap-3 rounded-xl border border-gray-100 dark:border-gray-800 hover:border-green-400/60 bg-white dark:bg-gray-900 px-3 py-2 text-left transition-colors group"
                >
                  <span className="w-7 shrink-0 text-center text-[11px] font-extrabold text-gray-400">
                    {medal || i + 1}
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="text-[11px] font-extrabold truncate group-hover:text-green-600 dark:group-hover:text-green-400 transition-colors">{a.title}</p>
                    <p className="text-[9px] text-gray-400 truncate">{a.contributor} · {a.category}</p>
                  </div>
                  <div className="shrink-0 text-right">
                    <p className="text-[11px] font-extrabold tabular-nums">{m.v.toLocaleString()}</p>
                    <p className="text-[9px] text-gray-400">{m.win}</p>
                  </div>
                  <div className="shrink-0 w-24 text-right">
                    <p className="text-[10px] font-extrabold tabular-nums text-green-600 dark:text-green-400">
                      {p.growth >= 0 ? '+' : ''}{p.growth}
                    </p>
                    <p className="flex items-center justify-end gap-1"><TrendingUp size={9} className="text-gray-300 dark:text-gray-600" /> {p.velocity}%</p>
                  </div>
                  <MomentumBadge m={a.trend} />
                </button>
              );
            })}
          </div>
        )}

        <p className="mt-3 flex items-center gap-1 text-[9px] text-gray-400 dark:text-gray-600">
          <ArrowUpDown size={10} /> Ranks come from the labelled dataset only — sample rows stay sample, your imports
          are observed. We do not fetch or fabricate live marketplace counts.
        </p>
      </IntelCard>
    </div>
  );
}