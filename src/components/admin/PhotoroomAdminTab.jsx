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
//   * Products — the catalog shown inside the extension via /api/products.
//
// All writes go to Firestore (photoroom_licenses, photoroom_config,
// photoroom_products). firestore.rules keeps them admin-only; the Vercel
// functions read them through the Admin SDK.

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Check,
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
} from 'lucide-react';
import {
  listPhotoroomLicenses,
  savePhotoroomLicense,
  deletePhotoroomLicense,
  getPhotoroomConfig,
  savePhotoroomConfig,
  listPhotoroomProducts,
  savePhotoroomProduct,
  deletePhotoroomProduct,
  makeLicenseKey,
} from '../../services/photoroomAdminService';
import { useToast } from '../../contexts/ToastContext';
import ReportBanner from '../reports/ReportBanner';

function Field({ label, children, hint }) {
  return (
    <label className="block">
      <span className="block text-[10px] font-bold uppercase tracking-wider text-gray-500 dark:text-gray-400 mb-1">{label}</span>
      {children}
      {hint && <span className="block text-[10px] text-gray-400 dark:text-gray-500 mt-0.5">{hint}</span>}
    </label>
  );
}

const inputCls = 'w-full px-3 py-1.5 rounded-lg bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-700 text-sm focus:outline-none focus:border-green-500 transition-colors';
const btnGhost = 'inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 text-[11px] font-bold text-gray-700 dark:text-gray-200 hover:bg-gray-50 dark:hover:bg-gray-700 disabled:opacity-40 transition-colors';
const btnGreen = 'inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-green-500 hover:bg-green-600 text-white text-[11px] font-bold disabled:opacity-40 transition-colors';
const btnRed = 'inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-red-200 dark:border-red-900/50 text-red-600 dark:text-red-300 bg-white dark:bg-gray-800 text-[11px] font-bold hover:bg-red-50 dark:hover:bg-red-900/20 disabled:opacity-40 transition-colors';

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
  const toast = useToast();
  const [tab, setTab] = useState('overview');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState(null);

  const [licenses, setLicenses] = useState(null);
  const [selKey, setSelKey] = useState('');
  const [licDraft, setLicDraft] = useState(null);
  const [licDirty, setLicDirty] = useState(false);

  const [cfgDraft, setCfgDraft] = useState(null);
  const [cfgDirty, setCfgDirty] = useState(false);
  const [products, setProducts] = useState(null);
  const [prodDraft, setProdDraft] = useState(null);
  const [prodDirty, setProdDirty] = useState(false);
  const [prodIsNew, setProdIsNew] = useState(false);

  const refreshAll = useCallback(async () => {
    const [l, c, p] = await Promise.all([
      listPhotoroomLicenses().catch((e) => { setErr(e.message); return []; }),
      getPhotoroomConfig().catch(() => null),
      listPhotoroomProducts().catch((e) => { setErr(e.message); return []; }),
    ]);
    setLicenses(l);
    setProducts(p);
    setCfgDraft((prev) => {
      if (!c) return prev;
      return {
        settings: { ...c.settings },
        update: { ...c.update },
      };
    });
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
      toast?.show?.('License saved', { variant: 'success', duration: 1500 });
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
    if (!window.confirm(`Delete license ${selLicense.id}? The extension will stop working for it.`)) return;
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
      toast?.show?.('Extension settings saved', { variant: 'success', duration: 1500 });
      setCfgDirty(false);
      await refreshAll();
    } catch (e) {
      setErr(`Save failed: ${e?.message || String(e)}`);
    } finally {
      setBusy(false);
    }
  }

  function handleNewProduct() {
    setProdIsNew(true);
    setProdDraft({
      id: '',
      name: '',
      price: 5,
      currency: 'USD',
      credits: 25,
      description: '',
      active: true,
      order: (products || []).length + 1,
    });
    setProdDirty(true);
    setErr(null);
  }

  async function saveProduct() {
    if (!prodDraft || !prodDraft.id) {
      setErr('Product id is required (lowercase, e.g. credits-25).');
      return;
    }
    setBusy(true); setErr(null);
    try {
      await savePhotoroomProduct(prodDraft.id, {
        ...prodDraft,
        price: Number(prodDraft.price) || 0,
        credits: Number(prodDraft.credits) || 0,
        order: Number(prodDraft.order) || 0,
        active: !!prodDraft.active,
      });
      toast?.show?.('Product saved', { variant: 'success', duration: 1500 });
      setProdDirty(false);
      setProdIsNew(false);
      await refreshAll();
    } catch (e) {
      setErr(`Save failed: ${e?.message || String(e)}`);
    } finally {
      setBusy(false);
    }
  }

  async function deleteProduct() {
    if (!prodDraft?.id) return;
    if (!window.confirm(`Delete product "${prodDraft.id}"?`)) return;
    setBusy(true); setErr(null);
    try {
      await deletePhotoroomProduct(prodDraft.id);
      toast?.success?.('Product deleted');
      setProdDraft(null);
      await refreshAll();
    } catch (e) {
      setErr(`Delete failed: ${e?.message || String(e)}`);
    } finally {
      setBusy(false);
    }
  }

  function copy(text) {
    navigator.clipboard?.writeText(text).then(() => toast?.show?.('Copied', { variant: 'success', duration: 1200 }));
  }

  const navBtn = (id, label) => (
    <button
      key={id}
      onClick={() => setTab(id)}
      className={`px-3 py-1.5 rounded-lg text-[11px] font-bold transition-colors ${
        tab === id
          ? 'bg-green-500 text-white'
          : 'border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 text-gray-600 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-gray-700'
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

  const activeProducts = useMemo(
    () => (products || []).filter((p) => p.active).length,
    [products],
  );

  const overviewCards = [
    { label: 'Licenses issued', value: licStats.total, icon: <KeyRound size={14} />, tone: 'bg-green-100 dark:bg-green-900/30 text-green-600 dark:text-green-400', sub: `${licStats.active} active · ${licStats.revoked} revoked` },
    { label: 'Credits remaining', value: licStats.credits.toLocaleString(), icon: <Coins size={14} />, tone: 'bg-amber-100 dark:bg-amber-900/30 text-amber-600 dark:text-amber-400', sub: 'across all license keys' },
    { label: 'Active products', value: activeProducts, icon: <Sparkles size={14} />, tone: 'bg-purple-100 dark:bg-purple-900/30 text-purple-600 dark:text-purple-400', sub: `${(products || []).length} total in catalog` },
    { label: 'Extension', value: cfgDraft?.update?.enabled === false ? 'KILLED' : (cfgDraft?.update?.version || '1.0.6'), icon: cfgDraft?.update?.enabled === false ? <ShieldOff size={14} /> : <ShieldCheck size={14} />, tone: cfgDraft?.update?.enabled === false ? 'bg-red-100 dark:bg-red-900/30 text-red-600 dark:text-red-400' : 'bg-blue-100 dark:bg-blue-900/30 text-blue-600 dark:text-blue-400', sub: cfgDraft?.update?.enabled === false ? 'kill switch is ON' : 'running normally' },
  ];

  return (
    <div className="space-y-4">
      <div className="rounded-xl bg-white dark:bg-gray-800/50 border border-gray-200 dark:border-gray-700 p-5">
        <h2 className="text-base font-bold mb-1 flex items-center gap-2">
          <Sparkles size={14} className="text-green-500" /> Photoroom extension control
        </h2>
        <p className="text-xs text-gray-500 dark:text-gray-400">
          Full remote control of the &quot;CSV Tree - Photoroom&quot; extension. Licenses, credit
          balance, buy URLs, promo flags, update gating and the product catalog are all served to
          every install from here (via the Vercel <code className="font-mono">/api</code> functions).
        </p>
        <div className="flex flex-wrap items-center gap-2 mt-4">
          {navBtn('overview', 'Overview')}
          {navBtn('licenses', 'Licenses')}
          {navBtn('settings', 'Settings')}
          {navBtn('products', 'Products')}
          <button onClick={() => { setErr(null); refreshAll(); }} className={`ml-auto ${btnGhost}`}>
            <RefreshCw size={11} /> Refresh
          </button>
        </div>
      </div>

      {err && (
        <ReportBanner tone="error" icon={<AlertTriangle size={14} />}>
          {err}
        </ReportBanner>
      )}

      {tab === 'overview' && (
        <div className="space-y-4">
          <div className="rounded-xl bg-white dark:bg-gray-800/50 border border-gray-200 dark:border-gray-700 p-5">
            <div className="flex items-center gap-3 mb-4">
              <div className="w-11 h-11 rounded-xl bg-gradient-to-br from-green-400 to-emerald-600 text-white flex items-center justify-center shadow-md shrink-0">
                <Sparkles size={20} />
              </div>
              <div className="min-w-0">
                <h3 className="text-sm font-extrabold tracking-tight">CSV Tree - Photoroom</h3>
                <p className="text-[11px] text-gray-500 dark:text-gray-400">
                  v{cfgDraft?.update?.version || '1.0.6'} · photography · app.photoroom.com
                </p>
              </div>
            </div>

            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 stagger-children">
              {overviewCards.map((c) => (
                <div key={c.label} className="rounded-xl border border-gray-200 dark:border-gray-700 bg-gray-50 dark:bg-gray-900/40 p-4">
                  <div className="flex items-center gap-2 mb-2">
                    <div className={`p-1.5 rounded-lg ${c.tone}`}>{c.icon}</div>
                    <span className="text-[9px] font-bold uppercase tracking-wider text-gray-500 dark:text-gray-400">{c.label}</span>
                  </div>
                  <p className="text-2xl font-extrabold tracking-tight">{c.value}</p>
                  <p className="text-[10px] text-gray-400 dark:text-gray-500 mt-0.5">{c.sub}</p>
                </div>
              ))}
            </div>
          </div>

          <div className="grid lg:grid-cols-2 gap-4">
            <div className="rounded-xl bg-white dark:bg-gray-800/50 border border-gray-200 dark:border-gray-700 p-5">
              <h4 className="text-sm font-bold mb-1 flex items-center gap-1.5">
                <Link2 size={13} className="text-green-500" /> Buy links served to the extension
              </h4>
              <p className="text-[11px] text-gray-500 dark:text-gray-400 mb-3">
                Shown inside the side panel when a user runs out of credits or needs a license. Update these from
                the Settings tab.
              </p>
              <div className="space-y-2 text-xs">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-gray-600 dark:text-gray-300">License</span>
                  <a
                    href={cfgDraft?.settings?.buy_license_url || ''}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 text-green-600 dark:text-green-400 hover:underline font-mono text-[10px] truncate"
                  >
                    {cfgDraft?.settings?.buy_license_url || '—'} <ExternalLink size={9} />
                  </a>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-gray-600 dark:text-gray-300">Credits</span>
                  <a
                    href={cfgDraft?.settings?.buy_credit_url || ''}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 text-green-600 dark:text-green-400 hover:underline font-mono text-[10px] truncate"
                  >
                    {cfgDraft?.settings?.buy_credit_url || '—'} <ExternalLink size={9} />
                  </a>
                </div>
              </div>
            </div>

            <div className="rounded-xl bg-white dark:bg-gray-800/50 border border-gray-200 dark:border-gray-700 p-5">
              <h4 className="text-sm font-bold mb-1 flex items-center gap-1.5">
                <BarChart3 size={13} className="text-green-500" /> Quick actions
              </h4>
              <p className="text-[11px] text-gray-500 dark:text-gray-400 mb-3">
                Jump straight into the most common maintenance tasks.
              </p>
              <div className="grid grid-cols-2 gap-2">
                <button onClick={() => setTab('licenses')} className={`${btnGhost} justify-center !py-2`}>
                  <KeyRound size={11} /> Manage licenses
                </button>
                <button onClick={() => setTab('products')} className={`${btnGhost} justify-center !py-2`}>
                  <Sparkles size={11} /> Product catalog
                </button>
                <button onClick={() => setTab('settings')} className={`${btnGhost} justify-center !py-2`}>
                  <Save size={11} /> Buy URLs &amp; kill switch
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
          <div className="rounded-xl bg-white dark:bg-gray-800/50 border border-gray-200 dark:border-gray-700 p-4">
            <div className="flex items-center justify-between mb-3">
              <h3 className="text-sm font-bold flex items-center gap-1.5">
                <KeyRound size={13} className="text-green-500" /> License keys
              </h3>
              <button onClick={handleNewLicense} className={`${btnGreen} !px-2.5 !py-1`}>
                <Plus size={11} /> New
              </button>
            </div>
            <div className="max-h-[60vh] overflow-y-auto space-y-1 pr-1">
              {licenses === null ? (
                <div className="flex justify-center py-8 text-gray-400"><Loader2 size={16} className="animate-spin" /></div>
              ) : licenses.length === 0 ? (
                <p className="text-xs text-gray-400 py-6 text-center">No licenses yet — click &quot;New&quot;.</p>
              ) : (
                licenses.map((l) => (
                  <button
                    key={l.id}
                    onClick={() => selectLicense(l.id)}
                    className={`w-full text-left px-3 py-2 rounded-lg border text-xs transition-colors ${
                      selKey === l.id
                        ? 'border-green-500 bg-green-50 dark:bg-green-900/20'
                        : 'border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-900 hover:bg-gray-50 dark:hover:bg-gray-700'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono font-bold text-[11px]">{l.id}</span>
                      <span className={`px-1.5 py-0.5 rounded-full text-[9px] font-bold uppercase ${
                        l.status === 'active'
                          ? 'bg-green-100 dark:bg-green-900/40 text-green-700 dark:text-green-300'
                          : 'bg-red-100 dark:bg-red-900/40 text-red-700 dark:text-red-300'
                      }`}>
                        {l.status}
                      </span>
                    </div>
                    <div className="text-[10px] text-gray-500 dark:text-gray-400 mt-0.5">
                      {l.plan || '-'} · {(l.expiresOn || '').slice(0, 10) || 'no expiry'} · {Number(l.creditsRemaining) || 0} cr
                    </div>
                  </button>
                ))
              )}
            </div>
          </div>

          <div className="rounded-xl bg-white dark:bg-gray-800/50 border border-gray-200 dark:border-gray-700 p-5 space-y-4">
            {licDraft ? (
              <>
                <div className="flex items-center justify-between flex-wrap gap-2">
                  <h3 className="text-sm font-bold font-mono">{licDraft.key}</h3>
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

                <p className="text-[10px] text-gray-400 dark:text-gray-500 leading-relaxed">
                  Tip: to <b>top up</b> credits, raise &quot;Credits remaining&quot; and Save. Setting
                  status to <b>revoked</b> or choosing a past expiry instantly disables the key on its
                  next /api/validate or /api/credits/deduct call.
                </p>
              </>
            ) : (
              <div className="flex items-center justify-center py-16 text-gray-400 text-xs">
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
              <div className="rounded-xl bg-white dark:bg-gray-800/50 border border-gray-200 dark:border-gray-700 p-5 space-y-4">
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-bold">Global settings</h3>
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
                      className="h-4 w-4 rounded border-gray-300 text-green-500 focus:ring-green-500"
                    />
                    <span className="text-xs text-gray-600 dark:text-gray-300">Hide AI tools promo in the extension popup</span>
                  </label>
                </div>
              </div>

              <div className="rounded-xl bg-white dark:bg-gray-800/50 border border-gray-200 dark:border-gray-700 p-5 space-y-4">
                <h3 className="text-sm font-bold">Update gating &amp; kill switch</h3>
                <div className="grid sm:grid-cols-2 gap-4">
                  <label className="flex items-center gap-2 pt-5">
                    <input
                      type="checkbox"
                      checked={!!cfgDraft.update.enabled}
                      onChange={(e) => { setCfgDraft({ ...cfgDraft, update: { ...cfgDraft.update, enabled: e.target.checked } }); setCfgDirty(true); }}
                      className="h-4 w-4 rounded border-gray-300 text-green-500 focus:ring-green-500"
                    />
                    <span className="text-xs text-gray-600 dark:text-gray-300">
                      {cfgDraft.update.enabled ? 'Extension enabled' : 'KILL SWITCH ON — extension disabled'}
                    </span>
                  </label>
                  <label className="flex items-center gap-2 pt-5">
                    <input
                      type="checkbox"
                      checked={!!cfgDraft.update.updateAvailable}
                      onChange={(e) => { setCfgDraft({ ...cfgDraft, update: { ...cfgDraft.update, updateAvailable: e.target.checked } }); setCfgDirty(true); }}
                      className="h-4 w-4 rounded border-gray-300 text-green-500 focus:ring-green-500"
                    />
                    <span className="text-xs text-gray-600 dark:text-gray-300">Update available (prompt users)</span>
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
            <div className="flex items-center justify-center py-16 text-gray-400 text-xs">Loading…</div>
          )}
        </div>
      )}

      {tab === 'products' && (
        <div className="grid lg:grid-cols-[280px_1fr] gap-4">
          <div className="rounded-xl bg-white dark:bg-gray-800/50 border border-gray-200 dark:border-gray-700 p-4">
            <div className="flex items-center justify-between mb-3">
              <h3 className="text-sm font-bold">Products</h3>
              <button onClick={handleNewProduct} className={`${btnGreen} !px-2.5 !py-1`}>
                <Plus size={11} /> New
              </button>
            </div>
            <div className="max-h-[60vh] overflow-y-auto space-y-1 pr-1">
              {products === null ? (
                <div className="flex justify-center py-8 text-gray-400"><Loader2 size={16} className="animate-spin" /></div>
              ) : products.length === 0 ? (
                <p className="text-xs text-gray-400 py-6 text-center">No products yet.</p>
              ) : (
                products.map((p) => (
                  <button
                    key={p.id}
                    onClick={() => { setProdIsNew(false); setProdDraft({ ...p }); setProdDirty(false); setErr(null); }}
                    className={`w-full text-left px-3 py-2 rounded-lg border text-xs transition-colors ${
                      prodDraft?.id === p.id
                        ? 'border-green-500 bg-green-50 dark:bg-green-900/20'
                        : 'border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-900 hover:bg-gray-50 dark:hover:bg-gray-700'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-bold text-[11px]">{p.name || p.id}</span>
                      <span className="text-[10px] text-gray-500 dark:text-gray-400">{p.price} {p.currency || ''}</span>
                    </div>
                    <div className="text-[10px] text-gray-500 dark:text-gray-400 mt-0.5">
                      {p.id} · {p.credits} credits · {p.active ? 'active' : 'hidden'}
                    </div>
                  </button>
                ))
              )}
            </div>
          </div>

          <div className="rounded-xl bg-white dark:bg-gray-800/50 border border-gray-200 dark:border-gray-700 p-5 space-y-4">
            {prodDraft ? (
              <>
                <div className="flex items-center justify-between flex-wrap gap-2">
                  <h3 className="text-sm font-bold">{prodIsNew ? 'New product' : prodDraft.name || prodDraft.id}</h3>
                  <div className="flex items-center gap-2">
                    {!prodIsNew && (
                      <button onClick={deleteProduct} disabled={busy} className={btnRed}>
                        <Trash2 size={11} /> Delete
                      </button>
                    )}
                    <button onClick={saveProduct} disabled={busy || !prodDirty} className={btnGreen}>
                      {busy ? <Loader2 size={11} className="animate-spin" /> : <Check size={11} />} Save
                    </button>
                  </div>
                </div>
                <div className="grid sm:grid-cols-2 gap-4">
                  <Field label="ID (lowercase, e.g. credits-25)">
                    <input
                      value={prodDraft.id}
                      readOnly={!prodIsNew}
                      onChange={(e) => { setProdDraft({ ...prodDraft, id: e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, '-') }); setProdDirty(true); }}
                      className={`${inputCls} ${!prodIsNew ? 'opacity-60' : ''}`}
                    />
                  </Field>
                  <Field label="Name">
                    <input
                      value={prodDraft.name || ''}
                      onChange={(e) => { setProdDraft({ ...prodDraft, name: e.target.value }); setProdDirty(true); }}
                      className={inputCls}
                    />
                  </Field>
                  <Field label="Price">
                    <input
                      type="number"
                      min="0"
                      step="0.01"
                      value={prodDraft.price}
                      onChange={(e) => { setProdDraft({ ...prodDraft, price: e.target.value }); setProdDirty(true); }}
                      className={inputCls}
                    />
                  </Field>
                  <Field label="Currency">
                    <input
                      value={prodDraft.currency || 'USD'}
                      onChange={(e) => { setProdDraft({ ...prodDraft, currency: e.target.value }); setProdDirty(true); }}
                      className={inputCls}
                    />
                  </Field>
                  <Field label="Credits granted">
                    <input
                      type="number"
                      min="0"
                      value={prodDraft.credits}
                      onChange={(e) => { setProdDraft({ ...prodDraft, credits: e.target.value }); setProdDirty(true); }}
                      className={inputCls}
                    />
                  </Field>
                  <Field label="Sort order">
                    <input
                      type="number"
                      value={prodDraft.order}
                      onChange={(e) => { setProdDraft({ ...prodDraft, order: e.target.value }); setProdDirty(true); }}
                      className={inputCls}
                    />
                  </Field>
                  <Field label="Description">
                    <textarea
                      value={prodDraft.description || ''}
                      onChange={(e) => { setProdDraft({ ...prodDraft, description: e.target.value }); setProdDirty(true); }}
                      className={`${inputCls} resize-y`}
                      rows={2}
                    />
                  </Field>
                  <label className="flex items-center gap-2 pt-5">
                    <input
                      type="checkbox"
                      checked={!!prodDraft.active}
                      onChange={(e) => { setProdDraft({ ...prodDraft, active: e.target.checked }); setProdDirty(true); }}
                      className="h-4 w-4 rounded border-gray-300 text-green-500 focus:ring-green-500"
                    />
                    <span className="text-xs text-gray-600 dark:text-gray-300">Active (shown in the extension)</span>
                  </label>
                </div>
              </>
            ) : (
              <div className="flex items-center justify-center py-16 text-gray-400 text-xs">
                Select a product on the left, or click &quot;New&quot; to add one.
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
