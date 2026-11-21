import React from 'react';
import { TrendingUp, Key, Plus, Trash2, Check, Users, Eye, Copy, Loader2, Save } from 'lucide-react';
import { ADMIN_THEMES, ADMIN_DISABLED_BTN } from './adminTheme';
import AdminSectionHeader from './AdminSectionHeader';
import { getSiteKeyPool, saveSiteKeyPool, testTrackerKey, listUserKeys, countUserSearches, maskKey, newPoolKey } from '../../services/adobeTrackerAdmin';

const theme = ADMIN_THEMES.tracker;

/**
 * Admin tab — Adobe Tracker, moved out of Tools (round 10 phase 2).
 * Three cards, moved verbatim from ToolsConfigTab: the limits editor
 * (settingsDraft.adTracker, saved by the page Save button below), the
 * site API key pool and the user-submitted keys list (both save
 * immediately via their own services). The `adobeTracker` ROW in the
 * Tool gating list stays in Tools — that is the tool config row, not
 * tracker content.
 */
export default function AdobeTrackerTab({ settingsDraft, setSettingsDraft, onSave, saving }) {
  return (
    <div className="space-y-5">
      <AdobeTrackerLimitsCard settingsDraft={settingsDraft} setSettingsDraft={setSettingsDraft} />
      <SiteKeyPoolCard />
      <UserKeysCard />
      <button
        onClick={onSave}
        disabled={saving}
        className={`inline-flex items-center gap-1.5 px-5 py-2.5 rounded-[12px] ${theme.primaryBtn} text-xs font-bold uppercase tracking-wider transition-all ${ADMIN_DISABLED_BTN}`}
      >
        {saving ? <Loader2 size={12} className="animate-spin" /> : <Save size={12} />}
        Save settings
      </button>
    </div>
  );
}

// Adobe Tracker daily quotas + bring-your-own-key system. Values live
// on settings.adTracker and are enforced server-side in
// /api/adobe-tracker (dailySearches -1 = unlimited).
const AD_TRACKER_FALLBACK = {
  freeEnabled: true,
  freeDailySearches: 5,
  freeResultsPerSearch: 20,
  proDailySearches: -1,
  proResultsPerSearch: 50,
  byoEnabled: true,
  apiPanelEnabled: true,
  byoFree: false,
  byoPro: true,
  contributorFree: true,
  contributorPro: true,
  apiSource: 'auto',
  byoTitle: 'Daily limit reached',
  byoMessage: 'You have used all free searches for today. Add your own Apify API key to keep researching with your own quota — it stays private to your account.',
  byoGuide: '1. Go to console.apify.com and create a free account.\n2. Open Settings → Integrations and copy your Personal API token (free $5 credits every month).\n3. Paste the token below and save. Your key is stored only on your own account and used solely for your tracker searches.',
};

function numOr(v, fallback, min, max) {
  const n = parseInt(v, 10);
  if (!Number.isFinite(n)) return fallback;
  return Math.min(max, Math.max(min, n));
}

function AdobeTrackerLimitsCard({ settingsDraft, setSettingsDraft }) {
  const cfg = { ...AD_TRACKER_FALLBACK, ...(settingsDraft.adTracker || {}) };
  function patch(p) {
    setSettingsDraft({ ...settingsDraft, adTracker: { ...cfg, ...p } });
  }
  const inputCls = `w-24 px-2.5 py-1.5 bg-white dark:bg-[#0F1F16] border border-[#E6EBE8] dark:border-[#1E3327] rounded-[12px] text-sm tabular-nums text-[#0B1F14] dark:text-gray-100 placeholder-[#94A3B8] focus:outline-none ${theme.focus}`;
  const textCls = `w-full px-3 py-2 bg-white dark:bg-[#0F1F16] border border-[#E6EBE8] dark:border-[#1E3327] rounded-[12px] text-sm text-[#0B1F14] dark:text-gray-100 placeholder-[#94A3B8] focus:outline-none ${theme.focus}`;
  return (
    <div className={`${theme.card} p-5`}>
      <AdminSectionHeader theme={theme} icon={TrendingUp} title="Adobe Tracker limits" />
      <p className="text-xs text-[#64748B] dark:text-gray-400 mb-4">
        Who may search, how many searches per day and how many results each search returns — enforced
        server-side. Daily searches <strong>-1</strong> means unlimited. After the quota runs out, users
        are asked for their own Apify key (if enabled below).
      </p>
      <div className="grid md:grid-cols-2 gap-4">
        <div className={`${theme.inner} p-3 space-y-2.5`}>
          <p className="text-xs font-bold font-display text-[#0B1F14] dark:text-gray-100">Free plan</p>
          <label className="flex items-center gap-2 text-xs text-[#0B1F14] dark:text-gray-200 cursor-pointer">
            <input type="checkbox" checked={cfg.freeEnabled !== false} onChange={(e) => patch({ freeEnabled: e.target.checked })} className="accent-[#22C55E]" />
            Free users can use the tracker
          </label>
          <div className="flex items-center gap-2 text-xs text-[#0B1F14] dark:text-gray-200">
            <span className="flex-1">Daily searches</span>
            <input type="number" min={-1} value={cfg.freeDailySearches} onChange={(e) => patch({ freeDailySearches: numOr(e.target.value, 5, -1, 10000) })} className={inputCls} />
          </div>
          <div className="flex items-center gap-2 text-xs text-[#0B1F14] dark:text-gray-200">
            <span className="flex-1">Results per search</span>
            <input type="number" min={1} max={50} value={cfg.freeResultsPerSearch} onChange={(e) => patch({ freeResultsPerSearch: numOr(e.target.value, 20, 1, 50) })} className={inputCls} />
          </div>
        </div>
        <div className={`${theme.inner} p-3 space-y-2.5`}>
          <p className="text-xs font-bold font-display text-[#0B1F14] dark:text-gray-100">Paid plans</p>
          <div className="flex items-center gap-2 text-xs text-[#0B1F14] dark:text-gray-200">
            <span className="flex-1">Daily searches (-1 = unlimited)</span>
            <input type="number" min={-1} value={cfg.proDailySearches} onChange={(e) => patch({ proDailySearches: numOr(e.target.value, -1, -1, 10000) })} className={inputCls} />
          </div>
          <div className="flex items-center gap-2 text-xs text-[#0B1F14] dark:text-gray-200">
            <span className="flex-1">Results per search</span>
            <input type="number" min={1} max={50} value={cfg.proResultsPerSearch} onChange={(e) => patch({ proResultsPerSearch: numOr(e.target.value, 50, 1, 50) })} className={inputCls} />
          </div>
        </div>
      </div>
      <div className={`mt-4 ${theme.inner} p-3 space-y-2.5`}>
        <div className="grid md:grid-cols-2 gap-3">
          <label className="block text-xs text-[#0B1F14] dark:text-gray-200">
            <span className="block mb-1 font-semibold">Which key serves searches</span>
            <select value={['admin', 'user'].includes(cfg.apiSource) ? cfg.apiSource : 'auto'} onChange={(e) => patch({ apiSource: e.target.value })}
              className={textCls}>
              <option value="auto">Auto — site quota first, own key after</option>
              <option value="admin">Site keys only (ignore user keys)</option>
              <option value="user">Own key only (required)</option>
            </select>
          </label>
          <label className="flex items-center gap-2 text-xs font-bold text-[#0B1F14] dark:text-gray-100 cursor-pointer">
            <input type="checkbox" checked={cfg.apiPanelEnabled !== false} onChange={(e) => patch({ apiPanelEnabled: e.target.checked })} className="accent-[#22C55E]" />
            In-tool API manager visible
          </label>
        </div>
        <div className="grid md:grid-cols-2 gap-3">
          <div className={`${theme.card} p-2.5 space-y-1.5`}>
            <p className="text-[11px] font-bold font-display text-[#0B1F14] dark:text-gray-100">Free plan</p>
            <label className="flex items-center gap-2 text-[11px] text-[#0B1F14] dark:text-gray-200 cursor-pointer">
              <input type="checkbox" checked={cfg.byoFree === true} onChange={(e) => patch({ byoFree: e.target.checked })} className="accent-[#22C55E]" />
              Own-key system (popup + panel)
            </label>
            <label className="flex items-center gap-2 text-[11px] text-[#0B1F14] dark:text-gray-200 cursor-pointer">
              <input type="checkbox" checked={cfg.contributorFree !== false} onChange={(e) => patch({ contributorFree: e.target.checked })} className="accent-[#22C55E]" />
              Contributor search allowed
            </label>
          </div>
          <div className={`${theme.card} p-2.5 space-y-1.5`}>
            <p className="text-[11px] font-bold font-display text-[#0B1F14] dark:text-gray-100">Paid plans</p>
            <label className="flex items-center gap-2 text-[11px] text-[#0B1F14] dark:text-gray-200 cursor-pointer">
              <input type="checkbox" checked={cfg.byoPro !== false} onChange={(e) => patch({ byoPro: e.target.checked })} className="accent-[#22C55E]" />
              Own-key system (popup + panel)
            </label>
            <label className="flex items-center gap-2 text-[11px] text-[#0B1F14] dark:text-gray-200 cursor-pointer">
              <input type="checkbox" checked={cfg.contributorPro !== false} onChange={(e) => patch({ contributorPro: e.target.checked })} className="accent-[#22C55E]" />
              Contributor search allowed
            </label>
          </div>
        </div>
        <label className="flex items-center gap-2 text-xs font-bold text-[#0B1F14] dark:text-gray-100 cursor-pointer">
          <input type="checkbox" checked={cfg.byoEnabled !== false} onChange={(e) => patch({ byoEnabled: e.target.checked })} className="accent-[#22C55E]" />
          Quota popup enabled (master switch for the add-key popup)
        </label>
        <div className="grid md:grid-cols-2 gap-3">
          <label className="block text-xs text-[#0B1F14] dark:text-gray-200">
            <span className="block mb-1 font-semibold">Popup title</span>
            <input type="text" value={cfg.byoTitle} onChange={(e) => patch({ byoTitle: e.target.value })} className={textCls} />
          </label>
          <label className="block text-xs text-[#0B1F14] dark:text-gray-200">
            <span className="block mb-1 font-semibold">Popup message</span>
            <textarea value={cfg.byoMessage} onChange={(e) => patch({ byoMessage: e.target.value })} rows={3} className={`${textCls} resize-y`} />
          </label>
        </div>
        <label className="block text-xs text-[#0B1F14] dark:text-gray-200">
          <span className="block mb-1 font-semibold">Guide button URL (optional — hidden when empty)</span>
          <input type="text" value={cfg.byoGuideUrl || ''} onChange={(e) => patch({ byoGuideUrl: e.target.value })} placeholder="https://…" className={textCls} />
        </label>
      </div>
    </div>
  );
}

function SmallBtn({ children, onClick, disabled, tone = 'default' }) {
  const tones = {
    default: 'border-[#E6EBE8] dark:border-[#1E3327] hover:border-[#86EFAC] hover:text-[#15803D] dark:hover:text-green-400 text-[#0B1F14] dark:text-gray-100',
    danger: 'border-[#E6EBE8] dark:border-[#1E3327] hover:border-[#DC2626] hover:text-[#DC2626] dark:hover:text-red-400 text-[#0B1F14] dark:text-gray-100',
    primary: 'bg-[linear-gradient(135deg,#052E22_0%,#0B5C3A_48%,#22C55E_125%)] hover:opacity-90 text-white border-transparent',
  };
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className={`px-2.5 py-1.5 rounded-[12px] border text-[11px] font-bold transition-all flex items-center gap-1 ${ADMIN_DISABLED_BTN} ${tones[tone] || tones.default}`}
    >
      {children}
    </button>
  );
}

// Site API key pool (app_config/adobe_tracker — admin-only doc, never in
// the public settings). Multiple keys with automatic failover: a dead
// key is skipped and the next one serves the request.
function SiteKeyPoolCard() {
  const [keys, setKeys] = React.useState(null);
  const [saving, setSaving] = React.useState(false);
  const [testing, setTesting] = React.useState('');
  const [testResult, setTestResult] = React.useState({});
  const [err, setErr] = React.useState('');

  React.useEffect(() => {
    let alive = true;
    getSiteKeyPool()
      .then((k) => { if (alive) setKeys(k); })
      .catch((e) => { if (alive) setErr(e.message || 'Could not load pool.'); });
    return () => { alive = false; };
  }, []);

  async function persist(next) {
    setSaving(true);
    setErr('');
    try {
      const saved = await saveSiteKeyPool(next);
      setKeys(saved);
    } catch (e) {
      setErr(e.message || 'Save failed.');
    } finally {
      setSaving(false);
    }
  }

  function update(id, patch) {
    persist((keys || []).map((k) => (k.id === id ? { ...k, ...patch } : k)));
  }

  function remove(id) {
    persist((keys || []).filter((k) => k.id !== id));
  }

  async function test(id, key) {
    setTesting(id);
    setTestResult((p) => ({ ...p, [id]: null }));
    try {
      const r = await testTrackerKey(key);
      setTestResult((p) => ({ ...p, [id]: r.valid ? { ok: true, label: `${r.username || 'key'}${r.planId ? ` · ${r.planId}` : ''}` } : { ok: false, label: 'Invalid' } }));
    } catch (e) {
      setTestResult((p) => ({ ...p, [id]: { ok: false, label: e.message || 'Failed' } }));
    } finally {
      setTesting('');
    }
  }

  return (
    <div className={`${theme.card} p-5`}>
      <AdminSectionHeader theme={theme} icon={Key} title="Adobe Tracker — site API pool" />
      <p className="text-xs text-[#64748B] dark:text-gray-400 mb-4">
        Add one or more tracker API keys. Requests rotate with automatic failover — a dead key is
        skipped. Keys live in the admin-only <code>app_config</code> doc, never in public settings.
        Saved immediately (no Save-settings click needed).
      </p>
      {err && <p className="text-[11px] text-[#DC2626] dark:text-red-300 bg-[#FEE2E2] dark:bg-red-900/20 border border-[#FECACA] dark:border-red-900/40 rounded-lg px-2.5 py-1.5 mb-3">{err}</p>}
      {keys === null ? (
        <p className="text-xs text-[#64748B] dark:text-gray-400 py-4 text-center">Loading pool…</p>
      ) : (
        <div className="space-y-2">
          {(keys || []).map((k) => {
            const tr = testResult[k.id];
            return (
              <div key={k.id} className={`${theme.inner} p-2.5`}>
                <div className="flex flex-wrap items-center gap-2">
                  <input
                    type="text"
                    value={k.label}
                    onChange={(e) => setKeys((keys || []).map((x) => (x.id === k.id ? { ...x, label: e.target.value } : x)))}
                    onBlur={() => persist(keys)}
                    placeholder="Label (e.g. Main)"
                    className={`w-28 px-2 py-1.5 bg-white dark:bg-[#0F1F16] border border-[#E6EBE8] dark:border-[#1E3327] rounded-[12px] text-xs text-[#0B1F14] dark:text-gray-100 placeholder-[#94A3B8] focus:outline-none ${theme.focus}`}
                  />
                  <input
                    type="password"
                    value={k.key}
                    onChange={(e) => setKeys((keys || []).map((x) => (x.id === k.id ? { ...x, key: e.target.value } : x)))}
                    onBlur={() => persist(keys)}
                    placeholder="Paste key…"
                    className={`flex-1 min-w-[140px] px-2 py-1.5 bg-white dark:bg-[#0F1F16] border border-[#E6EBE8] dark:border-[#1E3327] rounded-[12px] text-xs font-mono text-[#0B1F14] dark:text-gray-100 placeholder-[#94A3B8] focus:outline-none ${theme.focus}`}
                  />
                  <label className="flex items-center gap-1 text-[11px] text-[#0B1F14] dark:text-gray-200 cursor-pointer">
                    <input type="checkbox" checked={k.active !== false} onChange={(e) => update(k.id, { active: e.target.checked })} className="accent-[#22C55E]" />
                    Active
                  </label>
                  <SmallBtn onClick={() => test(k.id, k.key)} disabled={testing === k.id || !k.key}>
                    {testing === k.id ? <Loader2 size={11} className="animate-spin" /> : <Check size={11} />} Test
                  </SmallBtn>
                  <SmallBtn onClick={() => remove(k.id)} tone="danger"><Trash2 size={11} /></SmallBtn>
                </div>
                {tr && (
                  <p className={`text-[11px] mt-1.5 font-semibold ${tr.ok ? 'text-[#15803D] dark:text-green-400' : 'text-[#DC2626] dark:text-red-400'}`}>
                    {tr.ok ? `✓ Connected — ${tr.label}` : `✗ ${tr.label}`}
                  </p>
                )}
                {k.key && !tr && (
                  <p className="text-[10px] mt-1 font-mono text-[#A7F3C7] bg-[#052E22] dark:bg-black px-1.5 py-0.5 rounded inline-block">{maskKey(k.key)}</p>
                )}
              </div>
            );
          })}
          <SmallBtn onClick={() => setKeys([...(keys || []), newPoolKey()])}><Plus size={11} /> Add key</SmallBtn>
          {saving && <p className="text-[11px] text-[#64748B] dark:text-gray-400">Saving…</p>}
        </div>
      )}
    </div>
  );
}

// Users who saved their own tracker key (oversight list).
function UserKeysCard() {
  const [rows, setRows] = React.useState(null);
  const [err, setErr] = React.useState('');
  const [loading, setLoading] = React.useState(false);
  const [counts, setCounts] = React.useState({});
  const [revealed, setRevealed] = React.useState({});

  async function load() {
    setLoading(true);
    setErr('');
    try {
      const list = await listUserKeys(50);
      setRows(list);
      const c = {};
      await Promise.all(list.map(async (r) => {
        try {
          c[r.uid] = await countUserSearches(r.uid);
        } catch {
          c[r.uid] = null;
        }
      }));
      setCounts(c);
    } catch (e) {
      setErr(e.message || 'Could not load list.');
    } finally {
      setLoading(false);
    }
  }

  function copy(text) {
    try {
      navigator.clipboard.writeText(text);
    } catch {
      /* ignore */
    }
  }

  return (
    <div className={`${theme.card} p-5`}>
      <AdminSectionHeader theme={theme} icon={Users} title="User-submitted API keys" />
      <p className="text-xs text-[#64748B] dark:text-gray-400 mb-4">
        Every key users add inside the tracker is stored on their own account and listed here for
        oversight — email, key, added date and all-time search count.
      </p>
      {!rows && (
        <SmallBtn onClick={load} disabled={loading}>
          {loading ? <Loader2 size={11} className="animate-spin" /> : <Users size={11} />} {loading ? 'Loading…' : 'Load list'}
        </SmallBtn>
      )}
      {err && <p className="text-[11px] text-[#DC2626] dark:text-red-400 mt-2">{err}</p>}
      {rows && (
        <>
          <p className="text-[11px] text-[#64748B] dark:text-gray-400 mb-2">{rows.length} user(s) with a saved key. <button onClick={load} className={`${theme.accentText} font-bold hover:underline`}>Reload</button></p>
          {rows.length === 0 ? (
            <p className="text-xs text-[#64748B] dark:text-gray-400 py-3 text-center">No user keys yet.</p>
          ) : (
            <div className="space-y-1.5 max-h-72 overflow-y-auto">
              {rows.map((r) => (
                <div key={r.uid} className={`${theme.inner} flex flex-wrap items-center gap-2 px-2.5 py-2 text-xs`}>
                  <span className="font-semibold text-[#0B1F14] dark:text-gray-100 truncate max-w-[180px]">{r.email || r.uid.slice(0, 8)}</span>
                  <code className="font-mono text-[11px] text-[#A7F3C7] bg-[#052E22] dark:bg-black px-1.5 py-0.5 rounded">
                    {revealed[r.uid] ? r.key : maskKey(r.key)}
                  </code>
                  <button onClick={() => setRevealed((p) => ({ ...p, [r.uid]: !p[r.uid] }))} className="p-1 rounded text-[#94A3B8] hover:text-[#15803D] dark:hover:text-green-400" title="Reveal / hide">
                    <Eye size={12} />
                  </button>
                  <button onClick={() => copy(r.key)} className="p-1 rounded text-[#94A3B8] hover:text-[#15803D] dark:hover:text-green-400" title="Copy">
                    <Copy size={12} />
                  </button>
                  <span className="ml-auto text-[10px] text-[#64748B] dark:text-gray-400">
                    {counts[r.uid] == null ? '' : `${counts[r.uid]} searches · `}
                    {r.addedAt ? new Date(r.addedAt.seconds ? r.addedAt.seconds * 1000 : r.addedAt).toLocaleDateString() : ''}
                  </span>
                </div>
              ))}
            </div>
          )}
        </>
      )}
    </div>
  );
}
