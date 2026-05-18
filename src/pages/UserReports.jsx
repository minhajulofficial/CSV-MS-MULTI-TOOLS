// Per-user usage reports. Mirrors the structure of the admin Reports
// tab but scoped to `currentUser.uid` — Firestore rules enforce the
// scope server-side, so even a tampered client cannot read another
// user's logs.

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  BarChart3,
  RefreshCw,
  Loader2,
  CheckCircle2,
  XCircle,
  Coins,
  Cpu,
  Activity,
  AlertTriangle,
  ArrowLeft,
} from 'lucide-react';
import PageLayout from '../components/PageLayout';
import SiteMeta from '../components/SiteMeta';
import { useAuth } from '../contexts/AuthContext';
import {
  listUsageLogs,
  aggregateUsage,
  utcMidnightDaysAgo,
  MAX_LOGS_PER_QUERY,
} from '../services/usageService';

const WINDOWS = [
  { id: 'today',  label: 'Today',        daysBack: 0 },
  { id: 'last7',  label: 'Last 7 days',  daysBack: 7 },
  { id: 'last30', label: 'Last 30 days', daysBack: 30 },
  { id: 'last90', label: 'Last 90 days', daysBack: 90 },
  { id: 'all',    label: 'All time',     daysBack: null },
];

export default function UserReports() {
  const { currentUser, loading: authLoading } = useAuth();
  const [windowId, setWindowId] = useState('last30');
  const [loading, setLoading] = useState(false);
  const [rows, setRows] = useState([]);
  const [hitLimit, setHitLimit] = useState(false);
  const [fetchedAt, setFetchedAt] = useState(null);
  const [error, setError] = useState(null);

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
      const { rows: r, hitLimit: hit } = await listUsageLogs({
        since,
        uid: currentUser.uid,
      });
      setRows(r);
      setHitLimit(hit);
      setFetchedAt(new Date());
    } catch (e) {
      setError(e?.message || 'Failed to load your usage history.');
    }
    setLoading(false);
  }, [win, currentUser]);

  useEffect(() => {
    fetchLogs();
  }, [fetchLogs]);

  const agg = useMemo(() => aggregateUsage(rows), [rows]);
  const successRate = agg.totals.count > 0
    ? Math.round((agg.totals.success / (agg.totals.success + agg.totals.fail)) * 100)
    : 0;

  if (authLoading) {
    return (
      <PageLayout>
        <SiteMeta title="My reports" />
        <div className="flex items-center justify-center py-20">
          <Loader2 size={24} className="text-green-500 animate-spin" />
        </div>
      </PageLayout>
    );
  }

  if (!currentUser) {
    return (
      <PageLayout>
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
    <PageLayout maxWidth="max-w-6xl" backTo="/" backLabel="Back to Dashboard">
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
        {hitLimit && (
          <Banner tone="warn" icon={<AlertTriangle size={14} />}>
            Showing the latest {MAX_LOGS_PER_QUERY.toLocaleString()} rows for this window. Pick a narrower window to see the full picture.
          </Banner>
        )}
        {error && (
          <Banner tone="error" icon={<AlertTriangle size={14} />}>
            {error}
          </Banner>
        )}
        {!loading && rows.length === 0 && !error && (
          <Banner tone="info" icon={<BarChart3 size={14} />}>
            No generations recorded yet for this window. Try one of the tools and check back.
          </Banner>
        )}

        <KpiRow totals={agg.totals} successRate={successRate} />
        <DailyTrend byDay={agg.byDay} />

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
          <RecentTable rows={rows} />
        </div>

        <p className="text-[10px] text-gray-400 dark:text-gray-500 flex items-center gap-1 justify-center">
          <ArrowLeft size={10} />
          Only you and the site admin can see this data.
        </p>
      </div>
    </PageLayout>
  );
}

function KpiRow({ totals, successRate }) {
  const items = [
    { label: 'Generations',  value: totals.count.toLocaleString(),    icon: <Activity size={14} />,     tone: 'indigo' },
    { label: 'Success',      value: totals.success.toLocaleString(),  icon: <CheckCircle2 size={14} />, tone: 'green'  },
    { label: 'Failed',       value: totals.fail.toLocaleString(),     icon: <XCircle size={14} />,      tone: 'red'    },
    { label: 'Success rate', value: `${successRate}%`,                icon: <BarChart3 size={14} />,    tone: 'purple' },
    { label: 'Credits spent',value: totals.credits.toLocaleString(),  icon: <Coins size={14} />,        tone: 'amber'  },
    { label: 'AI neurons',   value: totals.neurons.toLocaleString(),  icon: <Cpu size={14} />,          tone: 'blue'   },
  ];
  return (
    <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-2">
      {items.map((it) => <Kpi key={it.label} {...it} />)}
    </div>
  );
}

function Kpi({ label, value, icon, tone }) {
  const toneClasses = {
    indigo: 'from-indigo-400 to-indigo-600',
    green: 'from-green-400 to-emerald-600',
    red: 'from-red-400 to-rose-600',
    purple: 'from-purple-400 to-violet-600',
    amber: 'from-amber-400 to-orange-600',
    blue: 'from-sky-400 to-blue-600',
  };
  return (
    <div className="rounded-xl bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 p-3">
      <div className="flex items-center gap-2 text-[10px] uppercase tracking-wider text-gray-500 dark:text-gray-400 font-bold">
        <span className={`w-5 h-5 rounded-md text-white bg-gradient-to-br ${toneClasses[tone]} flex items-center justify-center`}>
          {icon}
        </span>
        {label}
      </div>
      <div className="mt-1 text-lg font-extrabold tabular-nums text-gray-900 dark:text-white">
        {value}
      </div>
    </div>
  );
}

function DailyTrend({ byDay }) {
  if (!byDay.length) return null;
  const last30 = byDay.slice(-30);
  const max = Math.max(1, ...last30.map(([, b]) => b.neurons));
  return (
    <div className="rounded-xl bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 p-3">
      <div className="flex items-center justify-between mb-3">
        <h3 className="text-xs font-bold uppercase tracking-wider text-gray-500 dark:text-gray-400">
          Daily neurons (last {last30.length} {last30.length === 1 ? 'day' : 'days'})
        </h3>
        <span className="text-[10px] text-gray-400 dark:text-gray-500 tabular-nums">
          peak {max.toLocaleString()}
        </span>
      </div>
      <div className="flex items-end gap-1 h-32">
        {last30.map(([day, b]) => {
          const h = Math.max(2, Math.round((b.neurons / max) * 100));
          return (
            <div
              key={day}
              className="flex-1 group relative"
              title={`${day} — ${b.neurons.toLocaleString()} neurons, ${b.count.toLocaleString()} gens, ${b.fail} fail`}
            >
              <div
                className="w-full bg-gradient-to-t from-indigo-500 to-purple-500 rounded-t-sm transition-opacity group-hover:opacity-80"
                style={{ height: `${h}%` }}
              />
              <div className="hidden group-hover:block absolute bottom-full left-1/2 -translate-x-1/2 mb-1 px-2 py-1 rounded-md bg-gray-900 text-white text-[10px] whitespace-nowrap shadow-lg z-10">
                <strong>{day}</strong> · {b.neurons.toLocaleString()} neurons · {b.count} gens
              </div>
            </div>
          );
        })}
      </div>
      <div className="flex items-center justify-between mt-2 text-[10px] text-gray-400 dark:text-gray-500 tabular-nums">
        <span>{last30[0]?.[0]}</span>
        <span>{last30[last30.length - 1]?.[0]}</span>
      </div>
    </div>
  );
}

function BreakdownTable({ title, colKey, rows, totalNeurons }) {
  return (
    <div className="rounded-xl bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 overflow-hidden">
      <div className="px-3 py-2 border-b border-gray-100 dark:border-gray-700">
        <h3 className="text-xs font-bold uppercase tracking-wider text-gray-500 dark:text-gray-400">
          {title}
        </h3>
      </div>
      {rows.length === 0 ? (
        <p className="text-[11px] text-gray-400 dark:text-gray-500 italic p-3">No data.</p>
      ) : (
        <table className="w-full text-[11px]">
          <thead>
            <tr className="text-[10px] uppercase tracking-wider text-gray-500 dark:text-gray-400 bg-gray-50/60 dark:bg-gray-900/40">
              <th className="px-3 py-1.5 text-left font-bold">{colKey}</th>
              <th className="px-2 py-1.5 text-right font-bold">Gens</th>
              <th className="px-2 py-1.5 text-right font-bold">Fail</th>
              <th className="px-2 py-1.5 text-right font-bold">Credits</th>
              <th className="px-2 py-1.5 text-right font-bold">Neurons</th>
              <th className="px-3 py-1.5 text-right font-bold">Share</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-100 dark:divide-gray-700">
            {rows.slice(0, 12).map(([key, b]) => {
              const share = totalNeurons > 0 ? Math.round((b.neurons / totalNeurons) * 100) : 0;
              return (
                <tr key={key}>
                  <td className="px-3 py-1.5 font-mono text-gray-700 dark:text-gray-300 truncate max-w-[160px]" title={key}>
                    {key}
                  </td>
                  <td className="px-2 py-1.5 text-right tabular-nums text-gray-700 dark:text-gray-300">{b.count.toLocaleString()}</td>
                  <td className={`px-2 py-1.5 text-right tabular-nums ${b.fail > 0 ? 'text-red-500' : 'text-gray-400'}`}>{b.fail}</td>
                  <td className="px-2 py-1.5 text-right tabular-nums text-gray-700 dark:text-gray-300">{b.credits.toLocaleString()}</td>
                  <td className="px-2 py-1.5 text-right tabular-nums font-bold text-gray-900 dark:text-white">{b.neurons.toLocaleString()}</td>
                  <td className="px-3 py-1.5 text-right tabular-nums text-gray-500 dark:text-gray-400">{share}%</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      )}
    </div>
  );
}

function RecentTable({ rows }) {
  const recent = (rows || []).slice(0, 20);
  function fmtTime(row) {
    const ts = row?.createdAt;
    if (!ts) return row?.day || '';
    const d = typeof ts?.toDate === 'function' ? ts.toDate() : new Date(ts);
    if (Number.isNaN(d.getTime())) return row?.day || '';
    return d.toLocaleString();
  }
  return (
    <div className="rounded-xl bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 overflow-hidden">
      <div className="px-3 py-2 border-b border-gray-100 dark:border-gray-700">
        <h3 className="text-xs font-bold uppercase tracking-wider text-gray-500 dark:text-gray-400">
          Recent activity
        </h3>
      </div>
      {recent.length === 0 ? (
        <p className="text-[11px] text-gray-400 dark:text-gray-500 italic p-3">No recent runs.</p>
      ) : (
        <table className="w-full text-[11px]">
          <thead>
            <tr className="text-[10px] uppercase tracking-wider text-gray-500 dark:text-gray-400 bg-gray-50/60 dark:bg-gray-900/40">
              <th className="px-3 py-1.5 text-left font-bold">When</th>
              <th className="px-2 py-1.5 text-left font-bold">Tool</th>
              <th className="px-2 py-1.5 text-left font-bold">Model</th>
              <th className="px-2 py-1.5 text-right font-bold">Credits</th>
              <th className="px-2 py-1.5 text-right font-bold">Neurons</th>
              <th className="px-2 py-1.5 text-center font-bold">Status</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-100 dark:divide-gray-700">
            {recent.map((row) => (
              <tr key={row.id}>
                <td className="px-3 py-1.5 tabular-nums text-gray-700 dark:text-gray-300 whitespace-nowrap">
                  {fmtTime(row)}
                </td>
                <td className="px-2 py-1.5 font-mono text-gray-700 dark:text-gray-300">{row.tool || '—'}</td>
                <td className="px-2 py-1.5 font-mono text-gray-700 dark:text-gray-300 truncate max-w-[140px]" title={row.model || ''}>
                  {row.model || '—'}
                </td>
                <td className="px-2 py-1.5 text-right tabular-nums text-gray-700 dark:text-gray-300">{(Number(row.credits) || 0).toLocaleString()}</td>
                <td className="px-2 py-1.5 text-right tabular-nums font-bold text-gray-900 dark:text-white">{(Number(row.neurons) || 0).toLocaleString()}</td>
                <td className="px-2 py-1.5 text-center">
                  {row.status === 'fail' ? (
                    <span className="inline-flex items-center gap-1 text-red-500" title={row.errorReason || ''}>
                      <XCircle size={11} />
                    </span>
                  ) : (
                    <CheckCircle2 size={11} className="inline text-emerald-500" />
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  );
}

function Banner({ tone, icon, children }) {
  const toneClasses = {
    info:  'bg-blue-50 border-blue-200 text-blue-700 dark:bg-blue-900/20 dark:border-blue-900/40 dark:text-blue-300',
    warn:  'bg-amber-50 border-amber-200 text-amber-700 dark:bg-amber-900/20 dark:border-amber-900/40 dark:text-amber-300',
    error: 'bg-red-50 border-red-200 text-red-700 dark:bg-red-900/20 dark:border-red-900/40 dark:text-red-300',
  };
  return (
    <div className={`rounded-lg border px-3 py-2 text-[11px] flex items-start gap-1.5 ${toneClasses[tone] || toneClasses.info}`}>
      <span className="shrink-0 mt-0.5">{icon}</span>
      <span>{children}</span>
    </div>
  );
}
