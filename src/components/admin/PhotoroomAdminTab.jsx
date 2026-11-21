// Admin control for the "CSV Tree - Photoroom" browser extension.
//
// Full remote control from the site:
//   * Licenses — issue / edit / revoke keys, set plan + expiry, top up
//     or subtract credits. Live-checked by the extension via
//     /api/activate, /api/validate, /api/credits/deduct.
//   * Settings — buy URLs, expiry-warning days, hide-promo flag served
//     to every install via /api/extension/settings.
//   * Updates — remote kill switch (enabled), updateAvailable flag and
//     version info via /api/extension/update.
//   * Products — photoroom_products is read by /api/products, but
//     there is currently no admin UI to manage the catalog (see G-9).
//
// All writes go to Firestore (photoroom_licenses, photoroom_config,
// photoroom_products). firestore.rules keeps them admin-only; the Vercel
// functions read them through the Admin SDK.

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Copy,
  KeyRound,
  Loader2,
  Plus,
  RefreshCw,
  Save,
  Trash2,
  Sparkles,
  BarChart3,
  ShieldCheck,
  Link2,
  ExternalLink,
  Coins,
  ShieldOff,
  Zap,
} from 'lucide-react';
import {
  listPhotoroomLicenses,
  savePhotoroomLicense,
  deletePhotoroomLicense,
  getPhotoroomConfig,
  savePhotoroomConfig,
  makeLicenseKey,
} from '../../services/photoroomAdminService';
import { getAppSettings, updateAppSettings, listAllUsers } from '../../services/userService';
import { isPremium } from '../../services/userService';
import { useToast } from '../../contexts/ToastContext';
import ConfirmDialog from './ConfirmDialog';
import ReportBanner from '../reports/ReportBanner';
import { ADMIN_THEMES, ADMIN_DISABLED_BTN } from './adminTheme';
import AdminSectionHeader from './AdminSectionHeader';

function Field({ label, children, hint }) {
  return (
    <label className="block">
      <span className="block text-[10px] font-bold uppercase tracking-wider text-[#64748B] dark:text-gray-400 mb-1">{label}</span>
      {children}
      {hint && <span className="block text-[10px] text-[#64748B] dark:text-gray-400 mt-0.5">{hint}</span>}
    </label>
  );
}

const inputCls = 'w-full px-3 py-1.5 rounded-[12px] bg-white dark:bg-[#0F1F16] border border-[#E6EBE8] dark:border-[#1E3327] text-sm text-[#0B1F14] dark:text-gray-100 placeholder:text-[#94A3B8] focus:outline-none focus:border-[#86EFAC] focus:ring-2 focus:ring-[rgba(34,197,94,0.12)] transition-colors';
const btnGhost = `inline-flex items-center gap-1 px-3 py-1.5 rounded-[12px] border border-[#E6EBE8] dark:border-[#1E3327] bg-white dark:bg-[#101F17] text-[11px] font-bold text-[#0B1F14] dark:text-gray-100 hover:bg-[#F8FAF8] dark:hover:bg-[#0F1F16] ${ADMIN_DISABLED_BTN} transition-colors`;
const btnGreen = `inline-flex items-center gap-1 px-3 py-1.5 rounded-[12px] bg-[linear-gradient(135deg,#052E22_0%,#0B5C3A_48%,#22C55E_125%)] text-white text-[11px] font-bold uppercase tracking-wide shadow-sm ${ADMIN_DISABLED_BTN} transition-colors`;
const btnRed = `inline-flex items-center gap-1 px-3 py-1.5 rounded-[12px] border border-red-200 dark:border-red-900/50 text-red-600 dark:text-red-300 bg-white dark:bg-[#101F17] text-[11px] font-bold hover:bg-red-50 dark:hover:bg-red-900/20 ${ADMIN_DISABLED_BTN} transition-colors`;

const emptyLicense = (key) => ({
  key,
  status: 'active',
  plan: 'pro',
  issuedTo: '',
  expiresOn: new Date(Date.now() + 30 * 86400000).toISOString().slice(0, 10),
  creditsTotal: 50,
  creditsRemaining: 50,
  usedCredits: 0,
  creditPerImage: 1,
  deviceId: '',
});

export default function PhotoroomAdminTab() {
  const THEME = ADMIN_THEMES.content;
  const toast = useToast();
  const [tab, setTab] = useState('overview');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState(null);

  const [licenses, setLicenses] = useState(null);
  const [selKey, setSelKey] = useState('');
  const [licDraft, setLicDraft] = useState(null);
  const [licDirty, setLicDirty] = useState(false);
  const [confirmRevoke, setConfirmRevoke] = useState(false);

  const [cfgDraft, setCfgDraft] = useState(null);
  const [cfgDirty, setCfgDirty] = useState(false);

  const [contentDraft, setContentDraft] = useState(null);
  const [contentDirty, setContentDirty] = useState(false);

  const refreshAll = useCallback(async () => {
    const [l, c] = await Promise.all([
      listPhotoroomLicenses().catch((e) => { setErr(e.message); return []; }),
      getPhotoroomConfig().catch(() => null),
    ]);
    setLicenses(l);
    setCfgDraft((prev) => {
      if (!c) return prev;
      return {
        settings: { ...c.settings },
        update: { ...c.update },
      };
    });
    try {
      const appSettings = await getAppSettings();
      const pr = appSettings?.photoroom || {};
      setContentDraft({
        description: pr.description || '',
        downloadUrl: pr.downloadUrl || '',
        videoUrl: pr.videoUrl || '',
        howto: Array.isArray(pr.howto) ? pr.howto : [],
        customHtml: pr.customHtml || '',
        defaultCredits: Number(pr.defaultCredits) || 500,
      });
    } catch { /* ignore */ }
  }, []);

  useEffect(() => { refreshAll(); }, [refreshAll]);

  const selLicense = useMemo(
    () => (licenses || []).find((l) => l.id === selKey) || null,
    [licenses, selKey]
  );

  function selectLicense(key) {
    setSelKey(key);
    const lic = (licenses || []).find((l) => l.id === key);
    if (lic) {
      setLicDraft({
        ...lic,
        expiresOn: String(lic.expiresOn || '').slice(0, 10),
      });
      setLicDirty(false);
      setErr(null);
    }
  }

  function handleNewLicense() {
    const key = makeLicenseKey();
    setSelKey(key);
    setLicDraft(emptyLicense(key));
    setLicDirty(true);
    setErr(null);
  }

  async function saveLicense() {
    if (!licDraft || !licDraft.key) return;
    setBusy(true); setErr(null);
    try {
      const expiresOn = licDraft.expiresOn
        ? new Date(`${licDraft.expiresOn}T23:59:59`).toISOString()
        : '';
      await savePhotoroomLicense(licDraft.key, {
        ...licDraft,
        expiresOn,
        creditsTotal: Math.max(0, Number(licDraft.creditsTotal) || 0),
        creditsRemaining: Math.max(0, Number(licDraft.creditsRemaining) || 0),
        usedCredits: Math.max(0, Number(licDraft.usedCredits) || 0),
        creditPerImage: Math.max(0, Number(licDraft.creditPerImage) || 0),
      });
      toast.success('License saved');
      setLicDirty(false);
      await refreshAll();
      selectLicense(selKey);
    } catch (e) {
      setErr(`Save failed: ${e?.message || String(e)}`);
    } finally {
      setBusy(false);
    }
  }

  async function revokeLicense() {
    if (!selLicense) return;
    setConfirmRevoke(true);
  }

  async function confirmRevokeLicense() {
    setConfirmRevoke(false);
    if (!selLicense) return;
    setBusy(true); setErr(null);
    try {
      await deletePhotoroomLicense(selLicense.id);
      toast?.success?.('License deleted');
      setSelKey('');
      setLicDraft(null);
      await refreshAll();
    } catch (e) {
      setErr(`Delete failed: ${e?.message || String(e)}`);
    } finally {
      setBusy(false);
    }
  }

  async function saveConfig() {
    if (!cfgDraft) return;
    setBusy(true); setErr(null);
    try {
      await savePhotoroomConfig('settings', {
        buy_license_url: (cfgDraft.settings.buy_license_url || '').trim(),
        buy_credit_url: (cfgDraft.settings.buy_credit_url || '').trim(),
        expiry_warning_days: Math.max(0, Number(cfgDraft.settings.expiry_warning_days) || 0),
        hide_ai_tools_promo: !!cfgDraft.settings.hide_ai_tools_promo,
      });
      await savePhotoroomConfig('update', {
        updateAvailable: !!cfgDraft.update.updateAvailable,
        enabled: !!cfgDraft.update.enabled,
        version: (cfgDraft.update.version || '').trim(),
        minVersion: (cfgDraft.update.minVersion || '').trim(),
      });
      toast.success('Extension settings saved');
      setCfgDirty(false);
      await refreshAll();
    } catch (e) {
      setErr(`Save failed: ${e?.message || String(e)}`);
    } finally {
      setBusy(false);
    }
  }

  async function saveContent() {
    setBusy(true); setErr(null);
    try {
      await updateAppSettings({ photoroom: contentDraft });
      toast.success('Tool page content saved');
      setContentDirty(false);
    } catch (e) {
      setErr(`Save failed: ${e?.message || String(e)}`);
    } finally {
      setBusy(false);
    }
  }

  async function batchAssignProUsers() {
    setBusy(true); setErr(null);
    try {
      const [allUsers, existingLicenses] = await Promise.all([
        listAllUsers().catch(() => []),
        listPhotoroomLicenses().catch(() => []),
      ]);
      const existingEmails = new Set(
        existingLicenses
          .filter((l) => l.status === 'active')
          .map((l) => (l.issuedTo || '').toLowerCase())
      );
      const proUsers = allUsers.filter((u) => isPremium(u) && !existingEmails.has((u.email || '').toLowerCase()));
      if (proUsers.length === 0) {
        toast.success('All pro users already have licenses');
        setBusy(false);
        return;
      }
      const appSettings = await getAppSettings().catch(() => ({}));
      const defaultCredits = Number(appSettings?.photoroom?.defaultCredits) || 500;
      let created = 0;
      for (const user of proUsers) {
        const key = makeLicenseKey();
        const now = new Date();
        const expires = new Date(now);
        expires.setMonth(expires.getMonth() + 1);
        await savePhotoroomLicense(key, {
          key,
          status: 'active',
          plan: user.plan || 'pro',
          issuedTo: user.email,
          expiresOn: expires.toISOString().slice(0, 10),
          creditsTotal: defaultCredits,
          creditsRemaining: defaultCredits,
          creditPerImage: 1,
          usedCredits: 0,
          createdAt: new Date().toISOString(),
        });
        created++;
      }
      toast.success(`Created ${created} license(s) for pro users`);
      await refreshAll();
    } catch (e) {
      setErr(`Batch assign failed: ${e?.message || String(e)}`);
    } finally {
      setBusy(false);
    }
  }

  function copy(text) {
    navigator.clipboard?.writeText(text).then(() => toast.success('Copied'));
  }

  const navBtn = (id, label) => (
    <button
      key={id}
      onClick={() => setTab(id)}
      className={`px-3 py-1.5 rounded-[12px] text-[11px] font-bold transition-colors ${
        tab === id
          ? THEME.pillActive
          : 'border border-[#E6EBE8] dark:border-[#1E3327] bg-white dark:bg-[#101F17] text-[#0B1F14] dark:text-gray-100 hover:bg-[#F8FAF8] dark:hover:bg-[#0F1F16]'
      }`}
    >
      {label}
    </button>
  );

  const licStats = useMemo(() => {
    return (licenses || []).reduce(
      (acc, l) => {
        acc.total += 1;
        if (l.status === 'active') acc.active += 1;
        else acc.revoked += 1;
        acc.credits += Number(l.creditsRemaining) || 0;
        return acc;
      },
      { total: 0, active: 0, revoked: 0, credits: 0 },
    );
  }, [licenses]);

  const overviewCards = [
    { label: 'Licenses issued', value: licStats.total, icon: <KeyRound size={14} />, tone: 'bg-green-100 dark:bg-green-900/30 text-green-600 dark:text-green-400', sub: `${licStats.active} active · ${licStats.revoked} revoked` },
    { label: 'Credits remaining', value: licStats.credits.toLocaleString(), icon: <Coins size={14} />, tone: 'bg-amber-100 dark:bg-amber-900/30 text-[#B45309] dark:text-amber-400', sub: 'across all license keys' },
    { label: 'Extension', value: cfgDraft?.update?.enabled === false ? 'KILLED' : (cfgDraft?.update?.version || '1.0.6'), icon: cfgDraft?.update?.enabled === false ? <ShieldOff size={14} /> : <ShieldCheck size={14} />, tone: cfgDraft?.update?.enabled === false ? 'bg-red-100 dark:bg-red-900/30 text-red-600 dark:text-red-400' : 'bg-blue-100 dark:bg-blue-900/30 text-blue-600 dark:text-blue-400', sub: cfgDraft?.update?.enabled === false ? 'kill switch is ON' : 'running normally' },
    { label: 'Tool page', value: contentDraft?.downloadUrl ? 'Set' : 'Default', icon: <Sparkles size={14} />, tone: 'bg-purple-100 dark:bg-purple-900/30 text-purple-600 dark:text-purple-400', sub: '/tools/photoroom-ai content' },
  ];

  return (
    <div className="space-y-4">
      <AdminSectionHeader
        theme={THEME}
        icon={Sparkles}
        title="Photoroom extension control"
        tagline="Full remote control of the &quot;CSV Tree - Photoroom&quot; extension. Licenses, credit balance, buy URLs, promo flags and update gating are all served to every install from here (via the Vercel /api functions)."
        actions={(
          <button onClick={() => { setErr(null); refreshAll(); }} className={btnGhost}>
            <RefreshCw size={11} /> Refresh
          </button>
        )}
      />
      <div className="flex flex-wrap items-center gap-2">
        {navBtn('overview', 'Overview')}
        {navBtn('licenses', 'Licenses')}
        {navBtn('settings', 'Settings')}
        {navBtn('content', 'Tool Page Content')}
      </div>

      {err && (
        <ReportBanner tone="error" icon={<AlertTriangle size={14} />}>
          {err}
        </ReportBanner>
      )}

      {tab === 'overview' && (
        <div className="space-y-4">
          <div className="rounded-[20px] bg-white dark:bg-[#101F17] border border-[#E6EBE8] dark:border-[#1E3327] p-5">
            <div className="flex items-center gap-3 mb-4">
              <div className="w-11 h-11 rounded-[20px] bg-gradient-to-br from-[#FFEDD5] to-[#FED7AA] text-[#C2410C] dark:from-[#431407] dark:to-[#7C2D12] dark:text-[#FDBA74] flex items-center justify-center shadow-sm shrink-0">
                <Sparkles size={20} />
              </div>
              <div className="min-w-0">
                <h3 className="text-sm font-display font-extrabold tracking-tight text-[#0B1F14] dark:text-gray-100">CSV Tree - Photoroom</h3>
                <p className="text-[11px] text-[#64748B] dark:text-gray-400">
                  v{cfgDraft?.update?.version || '1.0.6'} · photography · app.photoroom.com
                </p>
              </div>
            </div>

            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 stagger-children">
              {overviewCards.map((c) => (
                <div key={c.label} className="rounded-[20px] border border-[#E6EBE8] dark:border-[#1E3327] bg-[#F8FAF8] dark:bg-[#0F1F16] p-4">
                  <div className="flex items-center gap-2 mb-2">
                    <div className={`p-1.5 rounded-[12px] ${c.tone}`}>{c.icon}</div>
                    <span className="text-[9px] font-bold uppercase tracking-wider text-[#64748B] dark:text-gray-400">{c.label}</span>
                  </div>
                  <p className="text-2xl font-display font-extrabold tracking-tight text-[#0B1F14] dark:text-gray-100">{c.value}</p>
                  <p className="text-[10px] text-[#64748B] dark:text-gray-400 mt-0.5">{c.sub}</p>
                </div>
              ))}
            </div>
          </div>

          <div className="grid lg:grid-cols-2 gap-4">
            <div className="rounded-[20px] bg-white dark:bg-[#101F17] border border-[#E6EBE8] dark:border-[#1E3327] p-5">
              <h4 className="text-sm font-display font-bold text-[#0B1F14] dark:text-gray-100 mb-1 flex items-center gap-1.5">
                <Link2 size={13} className="text-[#B45309] dark:text-amber-400" /> Buy links served to the extension
              </h4>
              <p className="text-[11px] text-[#64748B] dark:text-gray-400 mb-3">
                Shown inside the side panel when a user runs out of credits or needs a license. Update these from
                the Settings tab.
              </p>
              <div className="space-y-2 text-xs">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[#0B1F14] dark:text-gray-100">License</span>
                  <a
                    href={cfgDraft?.settings?.buy_license_url || ''}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 text-[#B45309] dark:text-amber-400 hover:underline font-mono text-[10px] truncate"
                  >
                    {cfgDraft?.settings?.buy_license_url || '—'} <ExternalLink size={9} />
                  </a>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[#0B1F14] dark:text-gray-100">Credits</span>
                  <a
                    href={cfgDraft?.settings?.buy_credit_url || ''}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 text-[#B45309] dark:text-amber-400 hover:underline font-mono text-[10px] truncate"
                  >
                    {cfgDraft?.settings?.buy_credit_url || '—'} <ExternalLink size={9} />
                  </a>
                </div>
              </div>
            </div>

            <div className="rounded-[20px] bg-white dark:bg-[#101F17] border border-[#E6EBE8] dark:border-[#1E3327] p-5">
              <h4 className="text-sm font-display font-bold text-[#0B1F14] dark:text-gray-100 mb-1 flex items-center gap-1.5">
                <BarChart3 size={13} className="text-[#B45309] dark:text-amber-400" /> Quick actions
              </h4>
              <p className="text-[11px] text-[#64748B] dark:text-gray-400 mb-3">
                Jump straight into the most common maintenance tasks.
              </p>
              <div className="grid grid-cols-2 gap-2">
                <button onClick={() => setTab('licenses')} className={`${btnGhost} justify-center !py-2`}>
                  <KeyRound size={11} /> Manage licenses
                </button>
                <button onClick={() => setTab('content')} className={`${btnGhost} justify-center !py-2`}>
                  <Sparkles size={11} /> Tool page content
                </button>
                <button onClick={() => setTab('settings')} className={`${btnGhost} justify-center !py-2`}>
                  <Save size={11} /> Buy URLs &amp; kill switch
                </button>
                <button onClick={batchAssignProUsers} disabled={busy} className={`${btnGhost} justify-center !py-2`}>
                  {busy ? <Loader2 size={11} className="animate-spin" /> : <Zap size={11} />} Assign all pro users
                </button>
                <button onClick={() => { setErr(null); refreshAll(); }} className={`${btnGhost} justify-center !py-2`}>
                  <RefreshCw size={11} /> Refresh data
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {tab === 'licenses' && (
        <div className="grid lg:grid-cols-[280px_1fr] gap-4">
          <div className="rounded-[20px] bg-white dark:bg-[#101F17] border border-[#E6EBE8] dark:border-[#1E3327] p-4">
            <div className="flex items-center justify-between mb-3">
              <h3 className="text-sm font-display font-bold text-[#0B1F14] dark:text-gray-100 flex items-center gap-1.5">
                <KeyRound size={13} className="text-[#B45309] dark:text-amber-400" /> License keys
              </h3>
              <button onClick={handleNewLicense} className={`${btnGreen} !px-2.5 !py-1`}>
                <Plus size={11} /> New
              </button>
            </div>
            <div className="max-h-[60vh] overflow-y-auto space-y-1 pr-1">
              {licenses === null ? (
                <div className="flex justify-center py-8 text-[#64748B] dark:text-gray-400"><Loader2 size={16} className="animate-spin" /></div>
              ) : licenses.length === 0 ? (
                <p className="text-xs text-[#64748B] dark:text-gray-400 py-6 text-center">No licenses yet — click &quot;New&quot;.</p>
              ) : (
                licenses.map((l) => (
                  <button
                    key={l.id}
                    onClick={() => selectLicense(l.id)}
                    className={`w-full text-left px-3 py-2 rounded-[12px] border text-xs transition-colors ${
                      selKey === l.id
                        ? 'border-[#22C55E] bg-[#F0FDF4] dark:bg-green-900/20'
                        : 'border-[#E6EBE8] dark:border-[#1E3327] bg-white dark:bg-[#101F17] hover:bg-[#F8FAF8] dark:hover:bg-[#0F1F16]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono font-bold text-[11px] bg-[#052E22] dark:bg-black text-[#A7F3C7] rounded px-1.5 py-0.5">{l.id}</span>
                      <span className={`px-1.5 py-0.5 rounded-full text-[9px] font-bold uppercase ${
                        l.status === 'active'
                          ? 'bg-green-100 dark:bg-green-900/40 text-green-700 dark:text-green-300'
                          : 'bg-red-100 dark:bg-red-900/40 text-red-700 dark:text-red-300'
                      }`}>
                        {l.status}
                      </span>
                    </div>
                    <div className="text-[10px] text-[#64748B] dark:text-gray-400 mt-0.5">
                      {l.plan || '-'} · {(l.expiresOn || '').slice(0, 10) || 'no expiry'} · {Number(l.creditsRemaining) || 0} cr
                    </div>
                  </button>
                ))
              )}
            </div>
          </div>

          <div className="rounded-[20px] bg-white dark:bg-[#101F17] border border-[#E6EBE8] dark:border-[#1E3327] p-5 space-y-4">
            {licDraft ? (
              <>
                <div className="flex items-center justify-between flex-wrap gap-2">
                  <h3 className="text-sm font-mono bg-[#052E22] dark:bg-black text-[#A7F3C7] font-mono rounded-[14px] px-3 py-2">{licDraft.key}</h3>
                  <div className="flex items-center gap-2">
                    <button onClick={() => copy(licDraft.key)} className={btnGhost} title="Copy key">
                      <Copy size={11} /> Copy
                    </button>
                    <button onClick={revokeLicense} disabled={busy} className={btnRed} title="Delete the license">
                      <Trash2 size={11} /> Delete
                    </button>
                    <button onClick={saveLicense} disabled={busy || !licDirty} className={btnGreen}>
                      {busy ? <Loader2 size={11} className="animate-spin" /> : <Save size={11} />} Save
                    </button>
                  </div>
                </div>

                <div className="grid sm:grid-cols-2 gap-4">
                  <Field label="Status">
                    <select
                      value={licDraft.status}
                      onChange={(e) => { setLicDraft({ ...licDraft, status: e.target.value }); setLicDirty(true); }}
                      className={inputCls}
                    >
                      <option value="active">active</option>
                      <option value="revoked">revoked</option>
                    </select>
                  </Field>
                  <Field label="Plan">
                    <select
                      value={licDraft.plan}
                      onChange={(e) => { setLicDraft({ ...licDraft, plan: e.target.value }); setLicDirty(true); }}
                      className={inputCls}
                    >
                      <option value="free">free</option>
                      <option value="starter">starter</option>
                      <option value="pro">pro</option>
                      <option value="business">business</option>
                    </select>
                  </Field>
                  <Field label="Issued to (email / note)">
                    <input
                      value={licDraft.issuedTo || ''}
                      onChange={(e) => { setLicDraft({ ...licDraft, issuedTo: e.target.value }); setLicDirty(true); }}
                      className={inputCls}
                      placeholder="customer@example.com"
                    />
                  </Field>
                  <Field label="Expires on (YYYY-MM-DD)" hint="Leave empty for no expiry.">
                    <input
                      type="date"
                      value={licDraft.expiresOn || ''}
                      onChange={(e) => { setLicDraft({ ...licDraft, expiresOn: e.target.value }); setLicDirty(true); }}
                      className={inputCls}
                    />
                  </Field>
                  <Field label="Credits remaining">
                    <input
                      type="number"
                      min="0"
                      value={licDraft.creditsRemaining}
                      onChange={(e) => { setLicDraft({ ...licDraft, creditsRemaining: e.target.value }); setLicDirty(true); }}
                      className={inputCls}
                    />
                  </Field>
                  <Field label="Credits total (lifetime)">
                    <input
                      type="number"
                      min="0"
                      value={licDraft.creditsTotal}
                      onChange={(e) => { setLicDraft({ ...licDraft, creditsTotal: e.target.value }); setLicDirty(true); }}
                      className={inputCls}
                    />
                  </Field>
                  <Field label="Credits per image">
                    <input
                      type="number"
                      min="0"
                      step="0.1"
                      value={licDraft.creditPerImage}
                      onChange={(e) => { setLicDraft({ ...licDraft, creditPerImage: e.target.value }); setLicDirty(true); }}
                      className={inputCls}
                    />
                  </Field>
                  <Field label="Device id (auto — read only)">
                    <input value={licDraft.deviceId || ''} readOnly className={`${inputCls} opacity-60`} />
                  </Field>
                </div>

                <p className="text-[10px] text-[#64748B] dark:text-gray-400 leading-relaxed">
                  Tip: to <b>top up</b> credits, raise &quot;Credits remaining&quot; and Save. Setting
                  status to <b>revoked</b> or choosing a past expiry instantly disables the key on its
                  next /api/validate or /api/credits/deduct call.
                </p>
              </>
            ) : (
              <div className="flex items-center justify-center py-16 text-[#64748B] dark:text-gray-400 text-xs">
                Select a license on the left, or click &quot;New&quot; to issue a key.
              </div>
            )}
          </div>
        </div>
      )}

      {tab === 'settings' && (
        <div className="max-w-3xl space-y-4">
          {cfgDraft ? (
            <>
              <div className="rounded-[20px] bg-white dark:bg-[#101F17] border border-[#E6EBE8] dark:border-[#1E3327] p-5 space-y-4">
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-display font-bold text-[#0B1F14] dark:text-gray-100">Global settings</h3>
                  <button onClick={saveConfig} disabled={busy || !cfgDirty} className={btnGreen}>
                    {busy ? <Loader2 size={11} className="animate-spin" /> : <Save size={11} />} Save
                  </button>
                </div>
                <div className="grid sm:grid-cols-2 gap-4">
                  <Field label="Buy license URL">
                    <input
                      value={cfgDraft.settings.buy_license_url}
                      onChange={(e) => { setCfgDraft({ ...cfgDraft, settings: { ...cfgDraft.settings, buy_license_url: e.target.value } }); setCfgDirty(true); }}
                      className={inputCls}
                    />
                  </Field>
                  <Field label="Buy credits URL">
                    <input
                      value={cfgDraft.settings.buy_credit_url}
                      onChange={(e) => { setCfgDraft({ ...cfgDraft, settings: { ...cfgDraft.settings, buy_credit_url: e.target.value } }); setCfgDirty(true); }}
                      className={inputCls}
                    />
                  </Field>
                  <Field label="Expiry warning days">
                    <input
                      type="number"
                      min="0"
                      value={cfgDraft.settings.expiry_warning_days}
                      onChange={(e) => { setCfgDraft({ ...cfgDraft, settings: { ...cfgDraft.settings, expiry_warning_days: e.target.value } }); setCfgDirty(true); }}
                      className={inputCls}
                    />
                  </Field>
                  <label className="flex items-center gap-2 pt-5">
                    <input
                      type="checkbox"
                      checked={!!cfgDraft.settings.hide_ai_tools_promo}
                      onChange={(e) => { setCfgDraft({ ...cfgDraft, settings: { ...cfgDraft.settings, hide_ai_tools_promo: e.target.checked } }); setCfgDirty(true); }}
                      className="h-4 w-4 rounded border-[#DDE6DF] text-[#22C55E] focus:ring-[#86EFAC]"
                    />
                    <span className="text-xs text-[#0B1F14] dark:text-gray-100">Hide AI tools promo in the extension popup</span>
                  </label>
                </div>
              </div>

              <div className="rounded-[20px] bg-white dark:bg-[#101F17] border border-[#E6EBE8] dark:border-[#1E3327] p-5 space-y-4">
                <h3 className="text-sm font-display font-bold text-[#0B1F14] dark:text-gray-100">Update gating &amp; kill switch</h3>
                <div className="grid sm:grid-cols-2 gap-4">
                  <label className="flex items-center gap-2 pt-5">
                    <input
                      type="checkbox"
                      checked={!!cfgDraft.update.enabled}
                      onChange={(e) => { setCfgDraft({ ...cfgDraft, update: { ...cfgDraft.update, enabled: e.target.checked } }); setCfgDirty(true); }}
                      className="h-4 w-4 rounded border-[#DDE6DF] text-[#22C55E] focus:ring-[#86EFAC]"
                    />
                    <span className="text-xs text-[#0B1F14] dark:text-gray-100">
                      {cfgDraft.update.enabled ? 'Extension enabled' : 'KILL SWITCH ON — extension disabled'}
                    </span>
                  </label>
                  <label className="flex items-center gap-2 pt-5">
                    <input
                      type="checkbox"
                      checked={!!cfgDraft.update.updateAvailable}
                      onChange={(e) => { setCfgDraft({ ...cfgDraft, update: { ...cfgDraft.update, updateAvailable: e.target.checked } }); setCfgDirty(true); }}
                      className="h-4 w-4 rounded border-[#DDE6DF] text-[#22C55E] focus:ring-[#86EFAC]"
                    />
                    <span className="text-xs text-[#0B1F14] dark:text-gray-100">Update available (prompt users)</span>
                  </label>
                  <Field label="Latest version">
                    <input
                      value={cfgDraft.update.version || ''}
                      onChange={(e) => { setCfgDraft({ ...cfgDraft, update: { ...cfgDraft.update, version: e.target.value } }); setCfgDirty(true); }}
                      className={inputCls}
                      placeholder="1.0.6"
                    />
                  </Field>
                  <Field label="Minimum version">
                    <input
                      value={cfgDraft.update.minVersion || ''}
                      onChange={(e) => { setCfgDraft({ ...cfgDraft, update: { ...cfgDraft.update, minVersion: e.target.value } }); setCfgDirty(true); }}
                      className={inputCls}
                      placeholder="1.0.0"
                    />
                  </Field>
                </div>
              </div>
            </>
          ) : (
            <div className="flex items-center justify-center py-16 text-[#64748B] dark:text-gray-400 text-xs">Loading…</div>
          )}
        </div>
      )}

      {tab === 'content' && (
        <div className="max-w-3xl space-y-4">
          <div className="rounded-[20px] bg-white dark:bg-[#101F17] border border-[#E6EBE8] dark:border-[#1E3327] p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-display font-bold text-[#0B1F14] dark:text-gray-100">Tool Page Content</h3>
              <button onClick={saveContent} disabled={busy || !contentDirty} className={btnGreen}>
                {busy ? <Loader2 size={11} className="animate-spin" /> : <Save size={11} />} Save
              </button>
            </div>
            <p className="text-[11px] text-[#64748B] dark:text-gray-400">
              These settings control the <code className="font-mono bg-[#F0FDF4] dark:bg-[#0F1F16] text-[#15803D] dark:text-[#86EFAC] rounded px-1 py-0.5">/tools/photoroom-ai</code> page content. Changes apply live.
            </p>
            {contentDraft ? (
              <div className="space-y-4">
                <Field label="Description" hint="Shown in the hero section">
                  <textarea
                    value={contentDraft.description || ''}
                    onChange={(e) => { setContentDraft({ ...contentDraft, description: e.target.value }); setContentDirty(true); }}
                    className={`${inputCls} resize-y`}
                    rows={3}
                  />
                </Field>
                <Field label="Default credits for new pro licenses" hint="Credits given when auto-generating a license">
                  <input
                    type="number"
                    min="0"
                    value={contentDraft.defaultCredits ?? 500}
                    onChange={(e) => { setContentDraft({ ...contentDraft, defaultCredits: Math.max(0, Number(e.target.value) || 0) }); setContentDirty(true); }}
                    className={inputCls}
                  />
                </Field>
                <Field label="Download URL" hint="Chrome Web Store or custom link">
                  <input
                    value={contentDraft.downloadUrl || ''}
                    onChange={(e) => { setContentDraft({ ...contentDraft, downloadUrl: e.target.value }); setContentDirty(true); }}
                    className={inputCls}
                    placeholder="https://chromewebstore.google.com/..."
                  />
                </Field>
                <Field label="Video Embed URL" hint="YouTube or Vimeo embed URL (optional)">
                  <input
                    value={contentDraft.videoUrl || ''}
                    onChange={(e) => { setContentDraft({ ...contentDraft, videoUrl: e.target.value }); setContentDirty(true); }}
                    className={inputCls}
                    placeholder="https://www.youtube.com/embed/..."
                  />
                </Field>
                <div className="pt-2 border-t border-[#E6EBE8] dark:border-[#1E3327]">
                  <p className="text-[10px] font-bold uppercase tracking-wider text-[#64748B] dark:text-gray-400 mb-3">How to Use Steps</p>
                  {(contentDraft.howto || []).map((step, i) => (
                    <div key={i} className="grid grid-cols-[40px_1fr_1fr] gap-2 mb-2 items-start">
                      <span className="text-xs font-bold text-[#64748B] dark:text-gray-400 pt-2">#{step.step || i + 1}</span>
                      <input
                        value={step.title || ''}
                        onChange={(e) => {
                          const next = [...(contentDraft.howto || [])];
                          next[i] = { ...next[i], title: e.target.value };
                          setContentDraft({ ...contentDraft, howto: next });
                          setContentDirty(true);
                        }}
                        className={inputCls}
                        placeholder="Step title"
                      />
                      <input
                        value={step.desc || ''}
                        onChange={(e) => {
                          const next = [...(contentDraft.howto || [])];
                          next[i] = { ...next[i], desc: e.target.value };
                          setContentDraft({ ...contentDraft, howto: next });
                          setContentDirty(true);
                        }}
                        className={inputCls}
                        placeholder="Step description"
                      />
                    </div>
                  ))}
                  <button onClick={() => {
                    const next = [...(contentDraft.howto || []), { step: (contentDraft.howto?.length || 0) + 1, title: '', desc: '' }];
                    setContentDraft({ ...contentDraft, howto: next });
                    setContentDirty(true);
                  }} className={`${btnGhost} mt-1`}>
                    <Plus size={11} /> Add step
                  </button>
                </div>
                <div className="pt-2 border-t border-[#E6EBE8] dark:border-[#1E3327]">
                  <Field label="Custom HTML" hint="Additional content shown at the bottom of the tool page (optional)">
                    <textarea
                      value={contentDraft.customHtml || ''}
                      onChange={(e) => { setContentDraft({ ...contentDraft, customHtml: e.target.value }); setContentDirty(true); }}
                      className={`${inputCls} resize-y font-mono text-[11px]`}
                      rows={4}
                    />
                  </Field>
                </div>
              </div>
            ) : (
              <div className="flex items-center justify-center py-16 text-[#64748B] dark:text-gray-400 text-xs">Loading…</div>
            )}
          </div>
        </div>
      )}

      <ConfirmDialog
        open={confirmRevoke}
        title="Delete license?"
        message={selLicense ? `Delete license ${selLicense.id}? The extension will stop working for it.` : ''}
        confirmLabel="Delete"
        danger
        onConfirm={confirmRevokeLicense}
        onCancel={() => setConfirmRevoke(false)}
      />
    </div>
  );
}
