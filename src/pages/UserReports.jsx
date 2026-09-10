// Per-user usage reports. Mirrors the structure of the admin Reports
// tab but scoped to `currentUser.uid` — Firestore rules enforce the
// scope server-side, so even a tampered client cannot read another
// user's logs.
//
// Upgraded: query errors (e.g. a missing composite index) are surfaced
// with a fix link instead of silently showing "no data"; adds CSV
// export, a search + status filter that re-aggregates KPIs, monthly
// trend alongside the daily chart, and visible error reasons.

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  BarChart3,
  RefreshCw,
  Loader2,
  AlertTriangle,
  ArrowLeft,
  Search,
  X,
} from 'lucide-react';
import PageLayout from '../components/PageLayout';
import SiteMeta from '../components/SiteMeta';
import { useAuth } from '../contexts/AuthContext';
import {
  listUsageLogs,
  aggregateUsage,
  utcMidnightDaysAgo,
  filterUsageRows,
  MAX_LOGS_PER_QUERY,
} from '../services/usageService';
import KpiGrid from '../components/reports/KpiGrid';
import TrendChart from '../components/reports/TrendChart';
import BreakdownTable from '../components/reports/BreakdownTable';
import RecentActivityTable from '../components/reports/RecentActivityTable';
import ReportBanner from '../components/reports/ReportBanner';
import QueryErrorBanner from '../components/reports/QueryErrorBanner';
import ExportCsvButton from '../components/reports/ExportCsvButton';

const WINDOWS = [
  { id: 'today',  label: 'Today',        daysBack: 0 },
  { id: 'last7',  label: 'Last 7 days',  daysBack: 7 },
  { id: 'last30', label: 'Last 30 days', daysBack: 30 },
  { id: 'last90', label: 'Last 90 days', daysBack: 90 },
  { id: 'all',    label: 'All time',     daysBack: null },
];

const STATUS_FILTERS = [
  { id: 'all',     label: 'All' },
  { id: 'success', label: 'Success' },
  { id: 'fail',    label: 'Failed' },
];

export default function UserReports() {
  const { currentUser, loading: authLoading } = useAuth();
  const [windowId, setWindowId] = useState('last30');
  const [loading, setLoading] = useState(false);
  const [rows, setRows] = useState([]);
  const [hitLimit, setHitLimit] = useState(false);
  const [fetchedAt, setFetchedAt] = useState(null);
  const [error, setError] = useState(null);
  const [q, setQ] = useState('');
  const [status, setStatus] = useState('all');

  const win = useMemo(
    () => WINDOWS.find((w) => w.id === windowId) || WINDOWS[2],
    [windowId]
  );

  const fetchLogs = useCallback(async () => {
    if (!currentUser?.uid) return;
    setLoading(true);
    setError(null);
    try {
      const since = win.daysBack === null ? undefined : utcMidnightDaysAgo(win.daysBack);
      const { rows: r, hitLimit: hit, error: err } = await listUsageLogs({
        since,
        uid: currentUser.uid,
      });
      setRows(r);
      setHitLimit(hit);
      setError(err);
      setFetchedAt(new Date());
    } catch (e) {
      setError({ code: e?.code || 'unknown', message: e?.message || String(e) });
    }
    setLoading(false);
  }, [win, currentUser]);

  useEffect(() => {
    fetchLogs();
  }, [fetchLogs]);

  const filtered = useMemo(
    () => filterUsageRows(rows, q, status),
    [rows, q, status]
  );

  const agg = useMemo(() => aggregateUsage(filtered), [filtered]);
  const successRate = agg.totals.count > 0
    ? Math.round((agg.totals.success / (agg.totals.success + agg.totals.fail)) * 100)
    : 0;

  const hasRows = rows.length > 0;
  const hasFilter = q.trim() !== '' || status !== 'all';

  if (authLoading) {
    return (
      <PageLayout hideToolNav>
        <SiteMeta title="My reports" />
        <div className="flex items-center justify-center py-20">
          <Loader2 size={24} className="text-green-500 animate-spin" />
        </div>
      </PageLayout>
    );
  }

  if (!currentUser) {
    return (
      <PageLayout hideToolNav>
        <SiteMeta title="My reports" />
        <div className="text-center py-20">
          <BarChart3 size={40} className="mx-auto text-gray-300 dark:text-gray-700 mb-3" />
          <h1 className="text-xl font-bold mb-1">Sign in to see your usage</h1>
          <p className="text-xs text-gray-500 dark:text-gray-400 mb-6">
            Every image, video, prompt and metadata generation is logged here.
          </p>
          <Link to="/" className="inline-block px-5 py-2.5 rounded-xl bg-green-500 hover:bg-green-600 text-white text-xs font-bold uppercase tracking-wider transition-all">
            Back to Dashboard
          </Link>
        </div>
      </PageLayout>
    );
  }

  return (
    <PageLayout hideToolNav maxWidth="max-w-6xl" backTo="/" backLabel="Back to Dashboard">
      <SiteMeta title="My reports" />

      <div className="flex items-center justify-between gap-2 flex-wrap mb-4">
        <div className="flex items-center gap-2">
          <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-indigo-400 to-purple-600 text-white flex items-center justify-center">
            <BarChart3 size={16} />
          </div>
          <div>
            <h1 className="text-base font-extrabold tracking-tight">My reports</h1>
            <p className="text-[11px] text-gray-500 dark:text-gray-400">
              Credits + AI neurons used across every generation tool.
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2 flex-wrap">
          <div className="inline-flex rounded-lg bg-gray-100 dark:bg-gray-800 p-0.5">
            {WINDOWS.map((w) => (
              <button
                key={w.id}
                type="button"
                onClick={() => setWindowId(w.id)}
                className={`px-2.5 py-1 rounded-md text-[11px] font-bold transition-colors ${
                  windowId === w.id
                    ? 'bg-white dark:bg-gray-700 text-gray-900 dark:text-white shadow-sm'
                    : 'text-gray-500 dark:text-gray-400 hover:text-gray-900 dark:hover:text-white'
                }`}
              >
                {w.label}
              </button>
            ))}
          </div>
          <button
            type="button"
            onClick={fetchLogs}
            disabled={loading}
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-bold text-gray-700 dark:text-gray-200 bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 hover:bg-gray-50 dark:hover:bg-gray-700 disabled:opacity-50 transition-colors"
          >
            {loading ? <Loader2 size={11} className="animate-spin" /> : <RefreshCw size={11} />}
            {loading ? 'Loading…' : 'Refresh'}
          </button>
          {fetchedAt && !loading && (
            <span className="text-[10px] text-gray-400 dark:text-gray-500">
              Updated {fetchedAt.toLocaleTimeString()}
            </span>
          )}
        </div>
      </div>

      <div className="space-y-4">
        <div className="flex items-center gap-2 flex-wrap">
          <div className="relative flex-1 min-w-[200px] max-w-xs">
            <Search size={12} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-gray-400 dark:text-gray-500" />
            <input
              type="text"
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Search tool, model, provider…"
              className="w-full pl-7 pr-7 py-1.5 rounded-lg text-[11px] bg-gray-100 dark:bg-gray-800 border border-gray-200 dark:border-gray-700 text-gray-900 dark:text-white placeholder-gray-400 dark:placeholder-gray-500 focus:outline-none focus:ring-2 focus:ring-indigo-400"
            />
            {q && (
              <button
                type="button"
                onClick={() => setQ('')}
                className="absolute right-2 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600 dark:hover:text-gray-300"
                aria-label="Clear search"
              >
                <X size={11} />
              </button>
            )}
          </div>
          <div className="inline-flex rounded-lg bg-gray-100 dark:bg-gray-800 p-0.5">
            {STATUS_FILTERS.map((s) => (
              <button
                key={s.id}
                type="button"
                onClick={() => setStatus(s.id)}
                className={`px-2.5 py-1 rounded-md text-[11px] font-bold transition-colors ${
                  status === s.id
                    ? 'bg-white dark:bg-gray-700 text-gray-900 dark:text-white shadow-sm'
                    : 'text-gray-500 dark:text-gray-400 hover:text-gray-900 dark:hover:text-white'
                }`}
              >
                {s.label}
              </button>
            ))}
          </div>
          <ExportCsvButton rows={filtered} filename="my-usage-report.csv" />
        </div>

        {hitLimit && (
          <ReportBanner tone="warn" icon={<AlertTriangle size={14} />}>
            Showing the latest {MAX_LOGS_PER_QUERY.toLocaleString()} rows for this window. Pick a narrower window to see the full picture.
          </ReportBanner>
        )}
        <QueryErrorBanner error={error} />
        {!loading && !error && hasRows && filtered.length === 0 && (
          <ReportBanner tone="info" icon={<BarChart3 size={14} />}>
            Nothing matches your search in this window. Try a different term or clear the filters.
          </ReportBanner>
        )}
        {!loading && !error && !hasRows && (
          <ReportBanner tone="info" icon={<BarChart3 size={14} />}>
            No generations recorded yet for this window. Try one of the tools and check back.
          </ReportBanner>
        )}

        {!loading && !error && hasRows && (
          <>
            <KpiGrid totals={agg.totals} successRate={successRate} />
            {agg.byDay.length > 0 && (
              <TrendChart title="Daily neurons" buckets={agg.byDay} maxBars={30} />
            )}
            {agg.byMonth.length > 1 && (
              <TrendChart title="Monthly neurons" buckets={agg.byMonth} maxBars={12} />
            )}

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
              <BreakdownTable
                title="By tool"
                colKey="Tool"
                rows={agg.byTool}
                totalNeurons={agg.totals.neurons}
              />
              <BreakdownTable
                title="By model"
                colKey="Model"
                rows={agg.byModel}
                totalNeurons={agg.totals.neurons}
              />
              <BreakdownTable
                title="By provider"
                colKey="Provider"
                rows={agg.byProvider}
                totalNeurons={agg.totals.neurons}
              />
              <RecentActivityTable
                rows={filtered}
                title={hasFilter ? 'Matching activity' : 'Recent activity'}
              />
            </div>
          </>
        )}

        <p className="text-[10px] text-gray-400 dark:text-gray-500 flex items-center gap-1 justify-center">
          <ArrowLeft size={10} />
          Only you and the site admin can see this data.
        </p>
      </div>
    </PageLayout>
  );
}
