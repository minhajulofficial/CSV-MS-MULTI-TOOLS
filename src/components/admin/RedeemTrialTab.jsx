import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Gift,
  Sparkles,
  Loader2,
  Copy,
  Download,
  Eye,
  Trash2,
  Ban,
  Check,
  History,
  Shield,
  Clock,
  RefreshCw,
} from 'lucide-react';
import { useToast } from '../../contexts/ToastContext';
import { updateAppSettings, DEFAULT_SETTINGS } from '../../services/userService';
import { adminCodes, trialConfigFromSettings } from '../../services/redeemTrial';
import { sortedPriceEntries } from '../../utils/pricing';
import AdminSectionHeader from './AdminSectionHeader';
import ConfirmDialog from './ConfirmDialog';
import { ADMIN_DISABLED_BTN } from './adminTheme';

// Redeem & Trial admin tab (Users & Money). Trial settings live in
// settings/app.trial (public-read safe, no secrets). Redeem codes are
// managed ONLY through the server op=admin-codes: codes are stored
// hashed + AES-encrypted, clients never read the collection. Role
// rules (server-enforced, mirrored here for UX): create / reveal /
// enable / disable / delete = Super Admin only; list / audit /
// trial-reset = any Admin (view-only for codes).
export default function RedeemTrialTab({ theme, settingsDraft, onSettingsPatch, superAdmin, users = [] }) {
  const toast = useToast();
  const planEntries = useMemo(
    () => sortedPriceEntries(settingsDraft?.prices || {}, DEFAULT_SETTINGS.prices),
    [settingsDraft?.prices],
  );
  const planName = useCallback(
    (planId) => settingsDraft?.prices?.[planId]?.name || planId,
    [settingsDraft?.prices],
  );

  // ── Trial settings form ──────────────────────────────────────────────
  const [trialForm, setTrialForm] = useState(() => trialConfigFromSettings(settingsDraft));
  const [savingTrial, setSavingTrial] = useState(false);
  // Re-seed the form when settings reload (e.g. after a save elsewhere)
  // but not on every keystroke: settingsDraft identity changes only on
  // load/save in AdminPanel.
  useEffect(() => {
    setTrialForm(trialConfigFromSettings(settingsDraft));
  }, [settingsDraft]);

  const trialPlanDef = settingsDraft?.prices?.[trialForm.planId];
  const trialPlanResets = trialPlanDef?.creditResetEnabled === true
    && Number(trialPlanDef?.creditResetAmount) > 0;

  async function handleSaveTrial() {
    if (savingTrial) return;
    const trial = {
      enabled: trialForm.enabled === true,
      days: Math.min(365, Math.max(1, Math.floor(Number(trialForm.days)) || 3)),
      credits: Math.min(100000, Math.max(0, Math.floor(Number(trialForm.credits)) || 0)),
      planId: trialForm.planId || 'pro',
      claimWindowDays: Math.min(3650, Math.max(0, Math.floor(Number(trialForm.claimWindowDays)) || 0)),
    };
    setSavingTrial(true);
    try {
      await updateAppSettings({ trial });
      if (onSettingsPatch) onSettingsPatch({ trial });
      setTrialForm(trial);
      toast.success(trial.enabled ? 'Trial settings saved — trial is ON.' : 'Trial settings saved — trial is OFF.');
    } catch {
      toast.error('Failed to save trial settings.');
    }
    setSavingTrial(false);
  }

  // ── Trial stats from the already-loaded users list ──────────────────
  const nowMs = Date.now();
  const onTrialUsers = users.filter((u) => {
    if (u.planSource !== 'trial' || !u.plan || u.plan === 'free') return false;
    const ends = u.planExpiresAt ? new Date(u.planExpiresAt).getTime() : null;
    return ends == null || ends > nowMs;
  });
  const claimedCount = users.filter((u) => u.trialClaimedAt).length;

  // ── Codes ────────────────────────────────────────────────────────────
  const [codes, setCodes] = useState(null);
  const [codesLoading, setCodesLoading] = useState(true);
  const [codesError, setCodesError] = useState('');
  const [revealed, setRevealed] = useState({});
  const [auditByCode, setAuditByCode] = useState({});
  const [recentUses, setRecentUses] = useState(null);
  const [busyId, setBusyId] = useState('');
  const [pendingDelete, setPendingDelete] = useState(null);
  const [createdCodes, setCreatedCodes] = useState(null);

  const [createForm, setCreateForm] = useState({
    planId: 'pro',
    days: 30,
    credits: 5000,
    maxUses: 1,
    count: 1,
    expiresAt: '',
    note: '',
  });
  const [creating, setCreating] = useState(false);

  const refreshCodes = useCallback(async () => {
    setCodesLoading(true);
    try {
      const [list, audit] = await Promise.all([
        adminCodes('list'),
        adminCodes('audit').catch(() => ({ uses: [] })),
      ]);
      setCodes(list.codes || []);
      setRecentUses(audit.uses || []);
      setCodesError('');
    } catch (err) {
      setCodesError(err?.message || 'Could not load redeem codes.');
    }
    setCodesLoading(false);
  }, []);

  useEffect(() => {
    refreshCodes();
  }, [refreshCodes]);

  async function handleCreate() {
    if (creating) return;
    setCreating(true);
    try {
      const result = await adminCodes('create', {
        planId: createForm.planId,
        days: Number(createForm.days),
        credits: Number(createForm.credits),
        maxUses: Number(createForm.maxUses),
        count: Number(createForm.count),
        expiresAt: createForm.expiresAt ? new Date(`${createForm.expiresAt}T23:59:59`).toISOString() : null,
        note: createForm.note,
      });
      setCreatedCodes(result);
      toast.success(`${result.codes.length} code${result.codes.length !== 1 ? 's' : ''} created.`);
      await refreshCodes();
    } catch (err) {
      toast.error(err?.message || 'Could not create codes.');
    }
    setCreating(false);
  }

  async function handleReveal(row) {
    if (revealed[row.id]) return;
    setBusyId(row.id);
    try {
      const result = await adminCodes('reveal', { id: row.id });
      setRevealed((prev) => ({ ...prev, [row.id]: result.code }));
    } catch (err) {
      toast.error(err?.message || 'Could not reveal that code.');
    }
    setBusyId('');
  }

  async function handleToggleEnabled(row) {
    setBusyId(row.id);
    try {
      await adminCodes('set-enabled', { id: row.id, enabled: !row.enabled });
      toast.success(row.enabled ? 'Code disabled.' : 'Code enabled.');
      await refreshCodes();
    } catch (err) {
      toast.error(err?.message || 'Could not update that code.');
    }
    setBusyId('');
  }

  async function handleDelete() {
    if (!pendingDelete) return;
    const row = pendingDelete;
    setPendingDelete(null);
    setBusyId(row.id);
    try {
      await adminCodes('delete', { id: row.id });
      toast.success('Code deleted. Its redemption history is kept.');
      await refreshCodes();
    } catch (err) {
      toast.error(err?.message || 'Could not delete that code.');
    }
    setBusyId('');
  }

  async function handleAudit(row) {
    if (auditByCode[row.id]) {
      setAuditByCode((prev) => ({ ...prev, [row.id]: null }));
      return;
    }
    setBusyId(row.id);
    try {
      const result = await adminCodes('audit', { id: row.id });
      setAuditByCode((prev) => ({ ...prev, [row.id]: result.uses || [] }));
    } catch (err) {
      toast.error(err?.message || 'Could not load redemption history.');
    }
    setBusyId('');
  }

  function copyText(text, label) {
    if (navigator.clipboard?.writeText) {
      navigator.clipboard.writeText(text)
        .then(() => toast.success(`${label} copied.`))
        .catch(() => toast.error('Copy failed — select and copy manually.'));
    } else {
      toast.error('Clipboard unavailable — select and copy manually.');
    }
  }

  function downloadCsv(filename, rows) {
    const csv = rows
      .map((row) => row.map((cell) => `"${String(cell ?? '').replace(/"/g, '""')}"`).join(','))
      .join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
  }

  const inputCls = `w-full px-3 py-2 text-sm ${theme.input}`;
  const labelCls = 'block text-[11px] font-bold uppercase tracking-wider text-[#64748B] dark:text-gray-400 mb-1';
  const statusBadge = (status) => {
    const map = {
      active: 'bg-green-100 dark:bg-green-900/30 text-green-700 dark:text-green-300',
      disabled: 'bg-gray-100 dark:bg-gray-800 text-gray-500 dark:text-gray-400',
      expired: 'bg-red-100 dark:bg-red-900/30 text-red-600 dark:text-red-400',
      exhausted: 'bg-amber-100 dark:bg-amber-900/30 text-amber-700 dark:text-amber-300',
    };
    return `px-2 py-0.5 rounded-full text-[9px] font-bold uppercase tracking-wider ${map[status] || map.disabled}`;
  };

  return (
    <div className="space-y-4">
      <AdminSectionHeader
        theme={theme}
        icon={Gift}
        title="Redeem & Trial"
        tagline="Free-trial settings and redeem codes. Codes are stored encrypted — only the Super Admin can create, reveal or delete them."
      />

      {/* ── Trial settings ─────────────────────────────────────────── */}
      <div className={`${theme.card} p-5`}>
        <h3 className="text-sm font-bold text-[#0B1F14] dark:text-white inline-flex items-center gap-2">
          <Sparkles size={15} className={theme.accentText} /> Free trial
        </h3>
        <p className="text-xs text-[#64748B] dark:text-gray-400 mt-1">
          A signed-in free user claims the trial once from Pricing / Credits. Changes affect future claims only;
          running trials keep their end date. When the trial ends the account returns to Free with 0 credits.
        </p>
        <div className="grid sm:grid-cols-2 lg:grid-cols-5 gap-3 mt-4">
          <div>
            <span className={labelCls}>Trial</span>
            <button
              type="button"
              onClick={() => setTrialForm((f) => ({ ...f, enabled: !f.enabled }))}
              className={`w-full px-3 py-2 rounded-[12px] text-xs font-bold uppercase tracking-wider border transition-colors ${
                trialForm.enabled
                  ? 'bg-green-500 border-green-500 text-white'
                  : 'bg-white dark:bg-[#0F1F16] border-[#E6EBE8] dark:border-[#1E3327] text-[#64748B] dark:text-gray-400'
              }`}
            >
              {trialForm.enabled ? 'ON' : 'OFF'}
            </button>
          </div>
          <div>
            <label className={labelCls} htmlFor="trial-days">Days</label>
            <input
              id="trial-days"
              type="number"
              min={1}
              max={365}
              value={trialForm.days}
              onChange={(e) => setTrialForm((f) => ({ ...f, days: e.target.value }))}
              className={inputCls}
            />
          </div>
          <div>
            <label className={labelCls} htmlFor="trial-credits">Credits</label>
            <input
              id="trial-credits"
              type="number"
              min={0}
              max={100000}
              value={trialForm.credits}
              onChange={(e) => setTrialForm((f) => ({ ...f, credits: e.target.value }))}
              className={inputCls}
            />
          </div>
          <div>
            <label className={labelCls} htmlFor="trial-plan">Plan granted</label>
            <select
              id="trial-plan"
              value={trialForm.planId}
              onChange={(e) => setTrialForm((f) => ({ ...f, planId: e.target.value }))}
              className={inputCls}
            >
              {planEntries.map(([id, plan]) => (
                <option key={id} value={id}>{plan.name}</option>
              ))}
            </select>
          </div>
          <div>
            <label className={labelCls} htmlFor="trial-window">Claim window (days, 0 = any)</label>
            <input
              id="trial-window"
              type="number"
              min={0}
              max={3650}
              value={trialForm.claimWindowDays}
              onChange={(e) => setTrialForm((f) => ({ ...f, claimWindowDays: e.target.value }))}
              className={inputCls}
            />
          </div>
        </div>
        {trialPlanResets && (
          <p className="text-[11px] text-amber-700 dark:text-amber-300 mt-3">
            Note: {planName(trialForm.planId)} is a monthly-reset plan. Credit reset is suppressed during the
            trial, so the trial balance stays as granted until the trial ends.
          </p>
        )}
        <div className="flex items-center gap-3 mt-4 flex-wrap">
          <button
            type="button"
            onClick={handleSaveTrial}
            disabled={savingTrial}
            className={`inline-flex items-center gap-1.5 px-5 py-2.5 ${theme.primaryBtn} ${ADMIN_DISABLED_BTN}`}
          >
            {savingTrial ? <Loader2 size={13} className="animate-spin" /> : <Check size={13} />}
            Save trial settings
          </button>
          <span className="text-xs text-[#64748B] dark:text-gray-400 inline-flex items-center gap-1">
            <Clock size={12} /> {onTrialUsers.length} on trial now · {claimedCount} claimed in total
          </span>
        </div>
        {onTrialUsers.length > 0 && (
          <div className={`mt-4 p-3 ${theme.inner}`}>
            <p className="text-[11px] font-bold uppercase tracking-wider text-[#64748B] dark:text-gray-400 mb-2">Currently on trial</p>
            <ul className="space-y-1">
              {onTrialUsers.slice(0, 20).map((u) => (
                <li key={u.id} className="text-xs text-[#0B1F14] dark:text-gray-100 flex justify-between gap-3 flex-wrap">
                  <span className="truncate">{u.email || u.displayName || u.id}</span>
                  <span className="text-[#64748B] dark:text-gray-400">
                    {planName(u.plan)} · ends {u.planExpiresAt ? new Date(u.planExpiresAt).toLocaleDateString() : '—'}
                  </span>
                </li>
              ))}
            </ul>
            {onTrialUsers.length > 20 && (
              <p className="text-[11px] text-[#64748B] dark:text-gray-400 mt-1">…and {onTrialUsers.length - 20} more (see Users tab).</p>
            )}
          </div>
        )}
      </div>

      {/* ── Create codes ───────────────────────────────────────────── */}
      <div className={`${theme.card} p-5`}>
        <h3 className="text-sm font-bold text-[#0B1F14] dark:text-white inline-flex items-center gap-2">
          <Gift size={15} className={theme.accentText} /> Create redeem codes
        </h3>
        {!superAdmin ? (
          <p className="text-xs text-[#64748B] dark:text-gray-400 mt-2 inline-flex items-center gap-1.5">
            <Shield size={13} /> Only the Super Admin can create or manage codes. You can view the list and redemption history below.
          </p>
        ) : (
          <>
            <p className="text-xs text-[#64748B] dark:text-gray-400 mt-1">
              Each code grants the chosen plan for the chosen days and adds the credits on top of the balance.
              Max uses 1 = single-use code; higher = shared promo code (still once per user).
            </p>
            <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3 mt-4">
              <div>
                <label className={labelCls} htmlFor="code-plan">Plan</label>
                <select
                  id="code-plan"
                  value={createForm.planId}
                  onChange={(e) => setCreateForm((f) => ({ ...f, planId: e.target.value }))}
                  className={inputCls}
                >
                  {planEntries.map(([id, plan]) => (
                    <option key={id} value={id}>{plan.name}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className={labelCls} htmlFor="code-days">Days granted</label>
                <input id="code-days" type="number" min={1} max={3650} value={createForm.days}
                  onChange={(e) => setCreateForm((f) => ({ ...f, days: e.target.value }))} className={inputCls} />
              </div>
              <div>
                <label className={labelCls} htmlFor="code-credits">Credits added</label>
                <input id="code-credits" type="number" min={0} max={1000000} value={createForm.credits}
                  onChange={(e) => setCreateForm((f) => ({ ...f, credits: e.target.value }))} className={inputCls} />
              </div>
              <div>
                <label className={labelCls} htmlFor="code-maxuses">Max uses per code</label>
                <input id="code-maxuses" type="number" min={1} max={100000} value={createForm.maxUses}
                  onChange={(e) => setCreateForm((f) => ({ ...f, maxUses: e.target.value }))} className={inputCls} />
              </div>
              <div>
                <label className={labelCls} htmlFor="code-count">How many codes (max 500)</label>
                <input id="code-count" type="number" min={1} max={500} value={createForm.count}
                  onChange={(e) => setCreateForm((f) => ({ ...f, count: e.target.value }))} className={inputCls} />
              </div>
              <div>
                <label className={labelCls} htmlFor="code-expiry">Code expiry (optional)</label>
                <input id="code-expiry" type="date" value={createForm.expiresAt}
                  onChange={(e) => setCreateForm((f) => ({ ...f, expiresAt: e.target.value }))} className={inputCls} />
              </div>
              <div className="sm:col-span-2">
                <label className={labelCls} htmlFor="code-note">Note (e.g. student batch)</label>
                <input id="code-note" type="text" maxLength={200} value={createForm.note}
                  onChange={(e) => setCreateForm((f) => ({ ...f, note: e.target.value }))} className={inputCls} />
              </div>
            </div>
            <button
              type="button"
              onClick={handleCreate}
              disabled={creating}
              className={`mt-4 inline-flex items-center gap-1.5 px-5 py-2.5 ${theme.primaryBtn} ${ADMIN_DISABLED_BTN}`}
            >
              {creating ? <Loader2 size={13} className="animate-spin" /> : <Gift size={13} />}
              Create codes
            </button>

            {createdCodes && (
              <div className={`mt-4 p-4 ${theme.inner}`}>
                <div className="flex items-center justify-between gap-3 flex-wrap">
                  <p className="text-xs font-bold text-[#0B1F14] dark:text-white">
                    {createdCodes.codes.length} code{createdCodes.codes.length !== 1 ? 's' : ''} created — {planName(createdCodes.planId)}, {createdCodes.days} days, {Number(createdCodes.credits).toLocaleString()} credits
                  </p>
                  <div className="flex gap-2">
                    <button type="button" onClick={() => copyText(createdCodes.codes.join('\n'), 'Codes')}
                      className={`inline-flex items-center gap-1 px-3 py-1.5 ${theme.secondaryBtn}`}>
                      <Copy size={12} /> Copy all
                    </button>
                    <button
                      type="button"
                      onClick={() => downloadCsv('redeem-codes.csv', [
                        ['code', 'plan', 'days', 'credits', 'maxUses', 'expiresAt'],
                        ...createdCodes.codes.map((c) => [c, createdCodes.planId, createdCodes.days, createdCodes.credits, createdCodes.maxUses, createdCodes.expiresAt || '']),
                      ])}
                      className={`inline-flex items-center gap-1 px-3 py-1.5 ${theme.secondaryBtn}`}
                    >
                      <Download size={12} /> CSV
                    </button>
                  </div>
                </div>
                <div className={`mt-3 p-3 max-h-48 overflow-y-auto text-xs ${theme.codebox}`}>
                  {createdCodes.codes.map((c) => (
                    <div key={c}>{c}</div>
                  ))}
                </div>
                <p className="text-[11px] text-[#64748B] dark:text-gray-400 mt-2">
                  Codes are stored encrypted — you can reveal any code again from the list below.
                </p>
              </div>
            )}
          </>
        )}
      </div>

      {/* ── Codes list ─────────────────────────────────────────────── */}
      <div className={`${theme.card} p-5`}>
        <div className="flex items-center justify-between gap-3 flex-wrap">
          <h3 className="text-sm font-bold text-[#0B1F14] dark:text-white">Codes</h3>
          <button type="button" onClick={refreshCodes} disabled={codesLoading}
            className={`inline-flex items-center gap-1 px-3 py-1.5 ${theme.secondaryBtn} ${ADMIN_DISABLED_BTN}`}>
            <RefreshCw size={12} className={codesLoading ? 'animate-spin' : ''} /> Refresh
          </button>
        </div>
        {codesError && <p className="text-xs text-red-500 mt-3">{codesError}</p>}
        {codesLoading && !codes ? (
          <div className="flex justify-center py-10">
            <Loader2 size={22} className={`${theme.accentText} animate-spin`} />
          </div>
        ) : !codes || codes.length === 0 ? (
          <p className="text-xs text-[#64748B] dark:text-gray-400 mt-3">No redeem codes yet.</p>
        ) : (
          <div className="mt-3 space-y-2">
            {codes.map((row) => (
              <div key={row.id} className={`p-3 ${theme.inner}`}>
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="font-mono text-xs font-bold text-[#0B1F14] dark:text-white">
                    {revealed[row.id] || `CSV-••••-••••-${row.hint}`}
                  </span>
                  <span className={statusBadge(row.status)}>{row.status}</span>
                  <span className="text-[11px] text-[#64748B] dark:text-gray-400">
                    {planName(row.planId)} · {row.days}d · {Number(row.credits).toLocaleString()} cr · used {row.usedCount}/{row.maxUses}
                    {row.expiresAt ? ` · code expires ${new Date(row.expiresAt).toLocaleDateString()}` : ''}
                    {row.note ? ` · ${row.note}` : ''}
                  </span>
                  <span className="ml-auto flex items-center gap-1">
                    {superAdmin && !revealed[row.id] && (
                      <button type="button" title="Reveal code" disabled={busyId === row.id}
                        onClick={() => handleReveal(row)}
                        className="p-1.5 rounded-lg text-[#64748B] dark:text-gray-400 hover:bg-white/60 dark:hover:bg-white/5">
                        <Eye size={14} />
                      </button>
                    )}
                    {revealed[row.id] && (
                      <button type="button" title="Copy code"
                        onClick={() => copyText(revealed[row.id], 'Code')}
                        className="p-1.5 rounded-lg text-[#64748B] dark:text-gray-400 hover:bg-white/60 dark:hover:bg-white/5">
                        <Copy size={14} />
                      </button>
                    )}
                    <button type="button" title="Who redeemed" disabled={busyId === row.id}
                      onClick={() => handleAudit(row)}
                      className="p-1.5 rounded-lg text-[#64748B] dark:text-gray-400 hover:bg-white/60 dark:hover:bg-white/5">
                      <History size={14} />
                    </button>
                    {superAdmin && (
                      <button type="button" title={row.enabled ? 'Disable code' : 'Enable code'} disabled={busyId === row.id}
                        onClick={() => handleToggleEnabled(row)}
                        className={`p-1.5 rounded-lg hover:bg-white/60 dark:hover:bg-white/5 ${row.enabled ? 'text-[#64748B] dark:text-gray-400' : theme.accentText}`}>
                        {row.enabled ? <Ban size={14} /> : <Check size={14} />}
                      </button>
                    )}
                    {superAdmin && (
                      <button type="button" title="Delete code" disabled={busyId === row.id}
                        onClick={() => setPendingDelete(row)}
                        className="p-1.5 rounded-lg text-[#64748B] dark:text-gray-400 hover:text-red-500 hover:bg-white/60 dark:hover:bg-white/5">
                        <Trash2 size={14} />
                      </button>
                    )}
                  </span>
                </div>
                <p className="text-[10px] text-[#94A3B8] dark:text-gray-500 mt-1">
                  Created by {row.createdBy || '—'}{row.createdAt ? ` · ${new Date(row.createdAt).toLocaleString()}` : ''}
                  {row.batchId ? ` · ${row.batchId}` : ''}
                </p>
                {auditByCode[row.id] && (
                  <div className="mt-2 pt-2 border-t border-[#E6EBE8] dark:border-[#1E3327]">
                    {auditByCode[row.id].length === 0 ? (
                      <p className="text-[11px] text-[#64748B] dark:text-gray-400">Not redeemed yet.</p>
                    ) : (
                      <ul className="space-y-1">
                        {auditByCode[row.id].map((use) => (
                          <li key={use.id} className="text-[11px] text-[#0B1F14] dark:text-gray-100 flex justify-between gap-3 flex-wrap">
                            <span className="truncate">{use.email || use.uid}</span>
                            <span className="text-[#64748B] dark:text-gray-400">
                              {use.action} · {use.days}d · {Number(use.credits).toLocaleString()} cr · {use.redeemedAt ? new Date(use.redeemedAt).toLocaleString() : ''}
                            </span>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </div>

      {/* ── Recent redemptions ─────────────────────────────────────── */}
      <div className={`${theme.card} p-5`}>
        <div className="flex items-center justify-between gap-3 flex-wrap">
          <h3 className="text-sm font-bold text-[#0B1F14] dark:text-white inline-flex items-center gap-2">
            <History size={15} className={theme.accentText} /> Recent redemptions
          </h3>
          {recentUses && recentUses.length > 0 && (
            <button
              type="button"
              onClick={() => downloadCsv('redeem-audit.csv', [
                ['redeemedAt', 'email', 'uid', 'codeHint', 'plan', 'days', 'credits', 'action'],
                ...recentUses.map((u) => [u.redeemedAt || '', u.email, u.uid, u.codeHint, u.planId, u.days, u.credits, u.action]),
              ])}
              className={`inline-flex items-center gap-1 px-3 py-1.5 ${theme.secondaryBtn}`}
            >
              <Download size={12} /> Export CSV
            </button>
          )}
        </div>
        {!recentUses || recentUses.length === 0 ? (
          <p className="text-xs text-[#64748B] dark:text-gray-400 mt-3">No redemptions yet.</p>
        ) : (
          <ul className="mt-3 space-y-1.5">
            {recentUses.slice(0, 30).map((use) => (
              <li key={use.id} className="text-xs text-[#0B1F14] dark:text-gray-100 flex justify-between gap-3 flex-wrap">
                <span className="truncate">
                  {use.email || use.uid}
                  <span className="text-[#64748B] dark:text-gray-400"> · ••••{use.codeHint} · {planName(use.planId)} {use.days}d · {Number(use.credits).toLocaleString()} cr</span>
                </span>
                <span className="text-[#64748B] dark:text-gray-400">
                  {use.redeemedAt ? new Date(use.redeemedAt).toLocaleString() : ''}
                </span>
              </li>
            ))}
          </ul>
        )}
      </div>

      <ConfirmDialog
        open={pendingDelete !== null}
        title="Delete this code?"
        message={pendingDelete
          ? `Code ••••${pendingDelete.hint} (${planName(pendingDelete.planId)}, ${pendingDelete.days} days) will stop working immediately. Redemption history is kept.`
          : ''}
        danger
        confirmLabel="Delete code"
        onConfirm={handleDelete}
        onCancel={() => setPendingDelete(null)}
      />
    </div>
  );
}
