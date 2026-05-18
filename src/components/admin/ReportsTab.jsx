import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  BarChart3,
  RefreshCw,
  Loader2,
  CheckCircle2,
  XCircle,
  Coins,
  Cpu,
  Users as UsersIcon,
  Activity,
  AlertTriangle,
  Trash2,
} from 'lucide-react';
import {
  listUsageLogs,
  aggregateUsage,
  utcMidnightDaysAgo,
  clearAllUsageLogs,
  MAX_LOGS_PER_QUERY,
} from '../../services/usageService';

// Time-window presets the admin can flip between. `daysBack` of null
// means all-time (no `since` filter). All bounds are UTC-midnight
// aligned so "Today" / "Last 7 days" stay deterministic regardless of
// the admin's local timezone.
const WINDOWS = [
  { id: 'today',     label: 'Today',         daysBack: 0 },
  { id: 'last7',     label: 'Last 7 days',   daysBack: 7 },
  { id: 'last30',    label: 'Last 30 days',  daysBack: 30 },
  { id: 'last90',    label: 'Last 90 days',  daysBack: 90 },
  { id: 'all',       label: 'All time',      daysBack: null },
];

export default function ReportsTab() {
  const [windowId, setWindowId] = useState('last7');
  const [loading, setLoading] = useState(false);
  const [rows, setRows] = useState([]);
  const [hitLimit, setHitLimit] = useState(false);
  const [fetchedAt, setFetchedAt] = useState(null);
  const [error, setError] = useState(null);
  const [resetOpen, setResetOpen] = useState(false);

  const win = useMemo(
    () => WINDOWS.find((w) => w.id === windowId) || WINDOWS[1],
    [windowId]
  );

  const fetchLogs = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const since = win.daysBack === null ? undefined : utcMidnightDaysAgo(win.daysBack);
      const { rows: r, hitLimit: hit } = await listUsageLogs({ since });
      setRows(r);
      setHitLimit(hit);
      setFetchedAt(new Date());
    } catch (e) {
      setError(e?.message || 'Failed to load usage logs.');
    }
    setLoading(false);
  }, [win]);

  useEffect(() => {
    fetchLogs();
  }, [fetchLogs]);

  const agg = useMemo(() => aggregateUsage(rows), [rows]);
  const successRate = agg.totals.count > 0
    ? Math.round((agg.totals.success / (agg.totals.success + agg.totals.fail)) * 100)
    : 0;

  return (
    <div className="space-y-4">
      <Header
        windowId={windowId}
        setWindowId={setWindowId}
        loading={loading}
        onRefresh={fetchLogs}
        onReset={() => setResetOpen(true)}
        fetchedAt={fetchedAt}
      />

      {hitLimit && (
        <Banner tone="warn" icon={<AlertTriangle size={14} />}>
          Showing the latest {MAX_LOGS_PER_QUERY.toLocaleString()} rows for this window. Pick a narrower window to see the full picture.
        </Banner>
      )}
      {error && (
        <Banner tone="error" icon={<AlertTriangle size={14} />}>
          {error} — make sure firestore.rules permits admin read on <code>usage_logs</code> and that the rules are deployed.
        </Banner>
      )}
      {!loading && rows.length === 0 && !error && (
        <Banner tone="info" icon={<BarChart3 size={14} />}>
          No usage rows in this window yet. New generations will start showing up here automatically.
        </Banner>
      )}

      <KpiRow totals={agg.totals} successRate={successRate} />

      <DailyTrend byDay={agg.byDay} />

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
        <BreakdownTable
          title="By provider"
          colKey="Provider"
          rows={agg.byProvider}
          totalNeurons={agg.totals.neurons}
        />
        <BreakdownTable
          title="By model"
          colKey="Model"
          rows={agg.byModel}
          totalNeurons={agg.totals.neurons}
        />
        <BreakdownTable
          title="By tool"
          colKey="Tool"
          rows={agg.byTool}
          totalNeurons={agg.totals.neurons}
        />
        <TopUsersTable rows={agg.byUser} totalNeurons={agg.totals.neurons} />
      </div>

      {resetOpen && (
        <ResetModal
          onClose={() => setResetOpen(false)}
          onDone={() => fetchLogs()}
        />
      )}
    </div>
  );
}

function Header({ windowId, setWindowId, loading, onRefresh, onReset, fetchedAt }) {
  return (
    <div className="flex items-center justify-between gap-2 flex-wrap">
      <div className="flex items-center gap-2">
        <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-indigo-400 to-purple-600 text-white flex items-center justify-center">
          <BarChart3 size={16} />
        </div>
        <div>
          <h2 className="text-sm font-extrabold tracking-tight">Reports</h2>
          <p className="text-[11px] text-gray-500 dark:text-gray-400">
            Credits, neurons, and provider mix. Admin can reset history.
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
          onClick={onRefresh}
          disabled={loading}
          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-bold text-gray-700 dark:text-gray-200 bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 hover:bg-gray-50 dark:hover:bg-gray-700 disabled:opacity-50 transition-colors"
        >
          {loading ? <Loader2 size={11} className="animate-spin" /> : <RefreshCw size={11} />}
          {loading ? 'Loading…' : 'Refresh'}
        </button>
        <button
          type="button"
          onClick={onReset}
          disabled={loading}
          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-bold text-red-600 dark:text-red-300 bg-white dark:bg-gray-800 border border-red-200 dark:border-red-900/50 hover:bg-red-50 dark:hover:bg-red-900/20 disabled:opacity-50 transition-colors"
          title="Permanently delete every usage_logs row"
        >
          <Trash2 size={11} />
          Reset history
        </button>
        {fetchedAt && !loading && (
          <span className="text-[10px] text-gray-400 dark:text-gray-500">
            Updated {fetchedAt.toLocaleTimeString()}
          </span>
        )}
      </div>
    </div>
  );
}

// Confirm + wipe modal. We keep this admin-side only — the Firestore
// rule on `usage_logs` rejects delete from anyone other than the
// admin email, so even if a user calls clearAllUsageLogs() from a
// modified client they'll hit `permission-denied` on the first
// batch commit.
function ResetModal({ onClose, onDone }) {
  const [confirmText, setConfirmText] = useState('');
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState(0);
  const [err, setErr] = useState(null);
  const armed = confirmText.trim().toUpperCase() === 'RESET';

  async function handleConfirm() {
    if (!armed || busy) return;
    setBusy(true);
    setErr(null);
    setProgress(0);
    try {
      const total = await clearAllUsageLogs({
        onProgress: (n) => setProgress(n),
      });
      setProgress(total);
      // Refresh the parent's data so the KPIs drop to 0 right away.
      onDone?.();
      onClose();
    } catch (e) {
      const code = e?.code || '';
      const msg = e?.message || String(e);
      if (code === 'permission-denied') {
        setErr(
          'Permission denied. Make sure you are signed in as the admin email and that the latest firestore.rules (with admin delete allowed on usage_logs) is deployed.'
        );
      } else {
        setErr(`Reset failed: ${msg}`);
      }
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/40 backdrop-blur-sm">
      <div className="w-full max-w-md rounded-2xl bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 shadow-xl">
        <div className="p-4 border-b border-gray-100 dark:border-gray-800 flex items-start gap-2">
          <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-red-500 to-rose-600 text-white flex items-center justify-center shrink-0">
            <Trash2 size={16} />
          </div>
          <div className="flex-1">
            <h3 className="text-sm font-extrabold tracking-tight">Reset usage history</h3>
            <p className="text-[11px] text-gray-500 dark:text-gray-400 mt-0.5">
              Permanently deletes every row in <code className="font-mono">usage_logs</code>. KPI cards and the per-user history view drop to zero. This cannot be undone.
            </p>
          </div>
        </div>

        <div className="p-4 space-y-3">
          <label className="block">
            <span className="text-[11px] font-bold uppercase tracking-wider text-gray-500 dark:text-gray-400">
              Type <span className="font-mono text-red-600 dark:text-red-300">RESET</span> to confirm
            </span>
            <input
              type="text"
              value={confirmText}
              onChange={(e) => setConfirmText(e.target.value)}
              disabled={busy}
              placeholder="RESET"
              className="mt-1 w-full px-3 py-1.5 rounded-lg border border-gray-300 dark:border-gray-700 bg-white dark:bg-gray-800 text-sm font-mono uppercase tracking-wider focus:outline-none focus:ring-2 focus:ring-red-400"
            />
          </label>

          {busy && (
            <Banner tone="warn" icon={<Loader2 size={14} className="animate-spin" />}>
              Deleting… {progress.toLocaleString()} rows removed so far.
            </Banner>
          )}
          {err && (
            <Banner tone="error" icon={<AlertTriangle size={14} />}>
              {err}
            </Banner>
          )}
        </div>

        <div className="p-3 border-t border-gray-100 dark:border-gray-800 flex items-center justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            disabled={busy}
            className="px-3 py-1.5 rounded-lg text-[11px] font-bold text-gray-700 dark:text-gray-200 bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 hover:bg-gray-50 dark:hover:bg-gray-700 disabled:opacity-50 transition-colors"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={handleConfirm}
            disabled={!armed || busy}
            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-[11px] font-bold text-white bg-red-600 hover:bg-red-700 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
          >
            {busy ? <Loader2 size={11} className="animate-spin" /> : <Trash2 size={11} />}
            {busy ? 'Resetting…' : 'Delete everything'}
          </button>
        </div>
      </div>
    </div>
  );
}

function KpiRow({ totals, successRate }) {
  const items = [
    { label: 'Generations',  value: totals.count.toLocaleString(),          icon: <Activity size={14} />,      tone: 'indigo' },
    { label: 'Success',      value: totals.success.toLocaleString(),        icon: <CheckCircle2 size={14} />,  tone: 'green' },
    { label: 'Failed',       value: totals.fail.toLocaleString(),           icon: <XCircle size={14} />,       tone: 'red' },
    { label: 'Success rate', value: `${successRate}%`,                      icon: <BarChart3 size={14} />,     tone: 'purple' },
    { label: 'Credits spent',value: totals.credits.toLocaleString(),        icon: <Coins size={14} />,         tone: 'amber' },
    { label: 'AI neurons',   value: totals.neurons.toLocaleString(),        icon: <Cpu size={14} />,           tone: 'blue' },
  ];
  return (
    <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-2">
      {items.map((it) => (
        <Kpi key={it.label} {...it} />
      ))}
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
  // Take the last 30 days for the chart (most-recent windows tend to
  // show fewer days; this caps the bar count even on All-time).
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

function TopUsersTable({ rows, totalNeurons }) {
  return (
    <div className="rounded-xl bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 overflow-hidden">
      <div className="px-3 py-2 border-b border-gray-100 dark:border-gray-700 flex items-center gap-2">
        <UsersIcon size={12} className="text-gray-500 dark:text-gray-400" />
        <h3 className="text-xs font-bold uppercase tracking-wider text-gray-500 dark:text-gray-400">
          Top users by neurons
        </h3>
      </div>
      {rows.length === 0 ? (
        <p className="text-[11px] text-gray-400 dark:text-gray-500 italic p-3">No data.</p>
      ) : (
        <table className="w-full text-[11px]">
          <thead>
            <tr className="text-[10px] uppercase tracking-wider text-gray-500 dark:text-gray-400 bg-gray-50/60 dark:bg-gray-900/40">
              <th className="px-3 py-1.5 text-left font-bold">User</th>
              <th className="px-2 py-1.5 text-right font-bold">Gens</th>
              <th className="px-2 py-1.5 text-right font-bold">Fail</th>
              <th className="px-2 py-1.5 text-right font-bold">Credits</th>
              <th className="px-2 py-1.5 text-right font-bold">Neurons</th>
              <th className="px-3 py-1.5 text-right font-bold">Share</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-100 dark:divide-gray-700">
            {rows.slice(0, 15).map(([uid, b]) => {
              const share = totalNeurons > 0 ? Math.round((b.neurons / totalNeurons) * 100) : 0;
              return (
                <tr key={uid}>
                  <td className="px-3 py-1.5 truncate max-w-[200px] text-gray-700 dark:text-gray-300" title={uid}>
                    <div className="font-mono text-[10px] truncate">{b.email || '(no email)'}</div>
                    <div className="font-mono text-[9px] text-gray-400 dark:text-gray-500 truncate">{uid}</div>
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
