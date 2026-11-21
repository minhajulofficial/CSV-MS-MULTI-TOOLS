import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  BarChart3,
  RefreshCw,
  Loader2,
  Users as UsersIcon,
  AlertTriangle,
  Trash2,
  ChevronRight,
  Search,
  X,
} from 'lucide-react';
import {
  listUsageLogs,
  aggregateUsage,
  utcMidnightDaysAgo,
  clearAllUsageLogs,
  MAX_LOGS_PER_QUERY,
} from '../../services/usageService';
import KpiGrid from '../reports/KpiGrid';
import TrendChart from '../reports/TrendChart';
import BreakdownTable from '../reports/BreakdownTable';
import RecentActivityTable from '../reports/RecentActivityTable';
import ReportBanner from '../reports/ReportBanner';
import QueryErrorBanner from '../reports/QueryErrorBanner';
import ExportCsvButton from '../reports/ExportCsvButton';
import { ADMIN_THEMES, ADMIN_DISABLED_BTN } from './adminTheme';
import AdminSectionHeader from './AdminSectionHeader';

const theme = ADMIN_THEMES.overview;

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
  const [userQ, setUserQ] = useState('');
  const [drill, setDrill] = useState(null); // { uid, email } | null

  const win = useMemo(
    () => WINDOWS.find((w) => w.id === windowId) || WINDOWS[1],
    [windowId]
  );

  const fetchLogs = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const since = win.daysBack === null ? undefined : utcMidnightDaysAgo(win.daysBack);
      const { rows: r, hitLimit: hit, error: err } = await listUsageLogs({ since });
      setRows(r);
      setHitLimit(hit);
      setError(err);
      setFetchedAt(new Date());
    } catch (e) {
      setError({ code: e?.code || 'unknown', message: e?.message || String(e) });
    }
    setLoading(false);
  }, [win]);

  useEffect(() => {
    fetchLogs();
  }, [fetchLogs]);

  const agg = useMemo(() => aggregateUsage(rows), [rows]);
  const successRate = (agg.totals.success + agg.totals.fail) > 0
    ? Math.round((agg.totals.success / (agg.totals.success + agg.totals.fail)) * 100)
    : 0;

  const since = useMemo(
    () => (win.daysBack === null ? undefined : utcMidnightDaysAgo(win.daysBack)),
    [win]
  );

  const needle = userQ.trim().toLowerCase();
  const visibleUsers = useMemo(
    () =>
      agg.byUser.filter(([uid, b]) => {
        if (!needle) return true;
        return `${uid} ${b.email || ''}`.toLowerCase().includes(needle);
      }),
    [agg.byUser, needle]
  );

  return (
    <div className="space-y-4">
      <Header
        windowId={windowId}
        setWindowId={setWindowId}
        loading={loading}
        onRefresh={fetchLogs}
        onReset={() => setResetOpen(true)}
        fetchedAt={fetchedAt}
        userQ={userQ}
        setUserQ={setUserQ}
        rows={rows}
      />

      {hitLimit && (
        <ReportBanner tone="warn" icon={<AlertTriangle size={14} />}>
          Showing the latest {MAX_LOGS_PER_QUERY.toLocaleString()} rows for this window. Pick a narrower window to see the full picture.
        </ReportBanner>
      )}
      <QueryErrorBanner error={error} />
      {!loading && !error && rows.length === 0 && (
        <ReportBanner tone="info" icon={<BarChart3 size={14} />}>
          No usage rows in this window yet. New generations will start showing up here automatically.
        </ReportBanner>
      )}

      {!loading && !error && rows.length > 0 && (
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
            <TopUsersTable
              rows={visibleUsers}
              totalNeurons={agg.totals.neurons}
              onSelect={(uid, email) => setDrill({ uid, email })}
              searchActive={needle !== ''}
            />
          </div>

          <RecentActivityTable rows={rows} showEmail title="Recent activity" />
        </>
      )}

      {resetOpen && (
        <ResetModal onClose={() => setResetOpen(false)} onDone={() => fetchLogs()} />
      )}

      {drill && (
        <UserDrillDownModal
          uid={drill.uid}
          email={drill.email}
          since={since}
          onClose={() => setDrill(null)}
        />
      )}
    </div>
  );
}

function Header({
  windowId,
  setWindowId,
  loading,
  onRefresh,
  onReset,
  fetchedAt,
  userQ,
  setUserQ,
  rows,
}) {
  return (
    <div className="flex flex-col gap-3">
      <AdminSectionHeader
        theme={theme}
        icon={BarChart3}
        title="Reports"
        tagline="Credits, neurons, and provider mix. Admin can reset history."
        actions={(
          <>
            <div className="relative">
              <Search size={12} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-[#94A3B8] dark:text-gray-500" />
              <input
                type="text"
                value={userQ}
                onChange={(e) => setUserQ(e.target.value)}
                placeholder="Find user by email or UID…"
                className={`pl-7 pr-7 py-1.5 rounded-[12px] text-[11px] bg-white dark:bg-[#0F1F16] border border-[#E6EBE8] dark:border-[#1E3327] text-[#0B1F14] dark:text-gray-100 placeholder-[#94A3B8] dark:placeholder-gray-500 focus:outline-none focus:ring-2 ${theme.focus} w-48`}
              />
              {userQ && (
                <button
                  type="button"
                  onClick={() => setUserQ('')}
                  className="absolute right-2 top-1/2 -translate-y-1/2 text-[#94A3B8] hover:text-[#0B1F14] dark:hover:text-gray-200"
                  aria-label="Clear search"
                >
                  <X size={11} />
                </button>
              )}
            </div>
            <ExportCsvButton rows={rows} filename="usage-logs.csv" />
          </>
        )}
      />

      <div className="flex items-center justify-between gap-2 flex-wrap">
        <div className="inline-flex rounded-full bg-white dark:bg-[#101F17] border border-[#E6EBE8] dark:border-[#1E3327] p-0.5">
          {WINDOWS.map((w) => (
            <button
              key={w.id}
              type="button"
              onClick={() => setWindowId(w.id)}
              className={`px-2.5 py-1 rounded-full text-[11px] font-bold transition-colors ${
                windowId === w.id
                  ? theme.pillActive
                  : theme.pillIdle
              }`}
            >
              {w.label}
            </button>
          ))}
        </div>
        <div className="flex items-center gap-2 flex-wrap">
          <button
            type="button"
            onClick={onRefresh}
            disabled={loading}
            className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-[12px] text-[11px] font-bold text-[#0B1F14] dark:text-gray-100 bg-white dark:bg-[#101F17] ${theme.secondaryBtn} ${ADMIN_DISABLED_BTN} transition-colors`}
          >
            {loading ? <Loader2 size={11} className="animate-spin" /> : <RefreshCw size={11} />}
            {loading ? 'Loading…' : 'Refresh'}
          </button>
          <button
            type="button"
            onClick={onReset}
            disabled={loading}
            className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-[12px] text-[11px] font-bold text-[#DC2626] dark:text-red-300 bg-white dark:bg-[#101F17] border border-[#FECACA] dark:border-red-900/50 hover:bg-[#FEE2E2] dark:hover:bg-red-900/20 ${ADMIN_DISABLED_BTN} transition-colors`}
            title="Permanently delete every usage_logs row"
          >
            <Trash2 size={11} />
            Reset history
          </button>
          {fetchedAt && !loading && (
            <span className="text-[10px] text-[#64748B] dark:text-gray-400">
              Updated {fetchedAt.toLocaleTimeString()}
            </span>
          )}
        </div>
      </div>
    </div>
  );
}

// Per-user drill-down modal. Re-queries the logs filtered to one user
// (uid ASC + createdAt DESC composite index) and shows that user's own
// KPI cards, trend, and raw runs.
function UserDrillDownModal({ uid, email, since, onClose }) {
  const [loading, setLoading] = useState(true);
  const [rows, setRows] = useState([]);
  const [hitLimit, setHitLimit] = useState(false);
  const [err, setErr] = useState(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      setLoading(true);
      setErr(null);
      const { rows: r, hitLimit: hit, error } = await listUsageLogs({ uid, since });
      if (cancelled) return;
      setRows(r);
      setHitLimit(hit);
      setErr(error);
      setLoading(false);
    })();
    return () => {
      cancelled = true;
    };
  }, [uid, since]);

  const agg = useMemo(() => aggregateUsage(rows), [rows]);
  const successRate = (agg.totals.success + agg.totals.fail) > 0
    ? Math.round((agg.totals.success / (agg.totals.success + agg.totals.fail)) * 100)
    : 0;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/40 overflow-y-auto">
      <div className={`w-full max-w-4xl my-4 ${theme.cardStrong} shadow-xl`}>
        <div className="p-4 border-b border-[#E6EBE8] dark:border-[#1E3327] flex items-start gap-2">
          <div className={`w-9 h-9 rounded-xl ${theme.iconChip} flex items-center justify-center shrink-0`}>
            <UsersIcon size={16} />
          </div>
          <div className="flex-1 min-w-0">
            <h3 className="text-sm font-extrabold tracking-tight font-display text-[#0B1F14] dark:text-gray-100">User usage</h3>
            <p className="text-[11px] text-[#64748B] dark:text-gray-400 mt-0.5 truncate">
              {email || '(no email)'}
            </p>
            <p className="text-[10px] font-mono text-[#A7F3C7] bg-[#052E22] dark:bg-black rounded px-1.5 py-0.5 truncate inline-block max-w-full">{uid}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className={`shrink-0 px-3 py-1.5 rounded-[12px] text-[11px] font-bold text-[#0B1F14] dark:text-gray-100 bg-white dark:bg-[#101F17] ${theme.secondaryBtn} transition-colors`}
          >
            Close
          </button>
        </div>

        <div className="p-4 space-y-3 max-h-[70vh] overflow-y-auto">
          {loading && (
            <div className="flex items-center justify-center py-10">
              <Loader2 size={20} className={`${theme.accentText} animate-spin`} />
            </div>
          )}

          {!loading && (
            <>
              {hitLimit && (
                <ReportBanner tone="warn" icon={<AlertTriangle size={14} />}>
                  Showing the latest {MAX_LOGS_PER_QUERY.toLocaleString()} rows for this user.
                </ReportBanner>
              )}
              <QueryErrorBanner error={err} />
              {!err && rows.length === 0 && (
                <ReportBanner tone="info" icon={<BarChart3 size={14} />}>
                  No usage rows for this user in the selected window.
                </ReportBanner>
              )}

              {!err && rows.length > 0 && (
                <>
                  <KpiGrid totals={agg.totals} successRate={successRate} />
                  {agg.byDay.length > 0 && (
                    <TrendChart title="Daily neurons" buckets={agg.byDay} maxBars={30} />
                  )}
                  <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
                    <BreakdownTable
                      title="By tool"
                      colKey="Tool"
                      rows={agg.byTool}
                      totalNeurons={agg.totals.neurons}
                    />
                    <BreakdownTable
                      title="By provider"
                      colKey="Provider"
                      rows={agg.byProvider}
                      totalNeurons={agg.totals.neurons}
                    />
                  </div>
                  <RecentActivityTable rows={rows} title="Recent activity" />
                  <ExportCsvButton rows={rows} filename={`usage-${uid}.csv`} />
                </>
              )}
            </>
          )}
        </div>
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
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/40">
      <div className={`w-full max-w-md ${theme.cardStrong} shadow-xl`}>
        <div className="p-4 border-b border-[#E6EBE8] dark:border-[#1E3327] flex items-start gap-2">
          <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-red-500 to-rose-600 text-white flex items-center justify-center shrink-0">
            <Trash2 size={16} />
          </div>
          <div className="flex-1">
            <h3 className="text-sm font-extrabold tracking-tight font-display text-[#0B1F14] dark:text-gray-100">Reset usage history</h3>
            <p className="text-[11px] text-[#64748B] dark:text-gray-400 mt-0.5">
              Permanently deletes every row in <code className="font-mono bg-[#052E22] text-[#A7F3C7] px-1 rounded text-[10px]">usage_logs</code>. KPI cards and the per-user history view drop to zero. This cannot be undone.
            </p>
          </div>
        </div>

        <div className="p-4 space-y-3">
          <label className="block">
            <span className="text-[11px] font-bold uppercase tracking-wider text-[#64748B] dark:text-gray-400">
              Type <span className="font-mono text-[#DC2626] dark:text-red-300">RESET</span> to confirm
            </span>
            <input
              type="text"
              value={confirmText}
              onChange={(e) => setConfirmText(e.target.value)}
              disabled={busy}
              placeholder="RESET"
              className="mt-1 w-full px-3 py-1.5 rounded-[12px] border border-[#E6EBE8] dark:border-[#1E3327] bg-white dark:bg-[#0F1F16] text-[#0B1F14] dark:text-gray-100 text-sm font-mono uppercase tracking-wider placeholder-[#94A3B8] focus:outline-none focus:ring-2 focus:ring-red-400"
            />
          </label>

          {busy && (
            <ReportBanner tone="warn" icon={<Loader2 size={14} className="animate-spin" />}>
              Deleting… {progress.toLocaleString()} rows removed so far.
            </ReportBanner>
          )}
          {err && (
            <ReportBanner tone="error" icon={<AlertTriangle size={14} />}>
              {err}
            </ReportBanner>
          )}
        </div>

        <div className="p-3 border-t border-[#E6EBE8] dark:border-[#1E3327] flex items-center justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            disabled={busy}
            className={`px-3 py-1.5 rounded-[12px] text-[11px] font-bold text-[#0B1F14] dark:text-gray-100 bg-white dark:bg-[#101F17] ${theme.secondaryBtn} ${ADMIN_DISABLED_BTN} transition-colors`}
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={handleConfirm}
            disabled={!armed || busy}
            className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-[12px] text-[11px] font-bold text-white bg-red-600 hover:bg-red-700 ${ADMIN_DISABLED_BTN} transition-colors`}
          >
            {busy ? <Loader2 size={11} className="animate-spin" /> : <Trash2 size={11} />}
            {busy ? 'Resetting…' : 'Delete everything'}
          </button>
        </div>
      </div>
    </div>
  );
}

function TopUsersTable({ rows, totalNeurons, onSelect, searchActive }) {
  return (
    <div className={`${theme.card} overflow-hidden`}>
      <div className="px-3 py-2 border-b border-[#E6EBE8] dark:border-[#1E3327] flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <UsersIcon size={12} className="text-[#64748B] dark:text-gray-400" />
          <h3 className="text-xs font-bold uppercase tracking-wider text-[#64748B] dark:text-gray-400">
            Top users by neurons
          </h3>
        </div>
        {searchActive && (
          <span className="text-[10px] text-[#15803D] dark:text-green-400 font-bold">filtered</span>
        )}
      </div>
      {rows.length === 0 ? (
        <p className="text-[11px] text-[#64748B] dark:text-gray-400 italic p-3">
          {searchActive ? 'No users match the search.' : 'No data.'}
        </p>
      ) : (
        <table className="w-full text-[11px]">
          <thead>
            <tr className="text-[10px] uppercase tracking-wider text-[#94A3B8] dark:text-gray-400 bg-[#F8FAF8] dark:bg-[#0F1F16]">
              <th className="px-3 py-1.5 text-left font-bold">User</th>
              <th className="px-2 py-1.5 text-right font-bold">Gens</th>
              <th className="px-2 py-1.5 text-right font-bold">Fail</th>
              <th className="px-2 py-1.5 text-right font-bold">Credits</th>
              <th className="px-2 py-1.5 text-right font-bold">Neurons</th>
              <th className="px-2 py-1.5 text-right font-bold">Share</th>
              <th className="px-3 py-1.5 text-right font-bold"></th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#E6EBE8] dark:divide-[#1E3327]">
            {rows.slice(0, 15).map(([uid, b]) => {
              const share = totalNeurons > 0 ? Math.round((b.neurons / totalNeurons) * 100) : 0;
              return (
                <tr
                  key={uid}
                  onClick={() => onSelect?.(uid, b.email)}
                  className="cursor-pointer hover:bg-[#F8FDF9] dark:hover:bg-white/5 transition-colors"
                  title="View this user's usage"
                >
                  <td className="px-3 py-1.5 truncate max-w-[200px] text-[#0B1F14] dark:text-gray-100">
                    <div className="font-mono text-[10px] truncate">{b.email || '(no email)'}</div>
                    <div className="font-mono text-[9px] text-[#64748B] dark:text-gray-400 truncate">{uid}</div>
                  </td>
                  <td className="px-2 py-1.5 text-right tabular-nums text-[#0B1F14] dark:text-gray-100">{b.count.toLocaleString()}</td>
                  <td className={`px-2 py-1.5 text-right tabular-nums ${b.fail > 0 ? 'text-[#DC2626] dark:text-red-400' : 'text-[#64748B] dark:text-gray-400'}`}>{b.fail}</td>
                  <td className="px-2 py-1.5 text-right tabular-nums text-[#0B1F14] dark:text-gray-100">{b.credits.toLocaleString()}</td>
                  <td className="px-2 py-1.5 text-right tabular-nums font-bold font-display text-[#0B1F14] dark:text-gray-100">{b.neurons.toLocaleString()}</td>
                  <td className="px-2 py-1.5 text-right tabular-nums text-[#64748B] dark:text-gray-400">{share}%</td>
                  <td className="px-3 py-1.5 text-right">
                    <ChevronRight size={12} className="inline text-[#94A3B8] dark:text-gray-500" />
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      )}
    </div>
  );
}
