import React from 'react';
import { TrendingUp, Key, Plus, Trash2, Check, Users, Loader2, Save, ShieldCheck, ShieldOff, RefreshCw } from 'lucide-react';
import { ADMIN_THEMES, ADMIN_DISABLED_BTN } from './adminTheme';
import AdminSectionHeader from './AdminSectionHeader';
import {
  getVaultPool,
  addVaultKey,
  updateVaultKey,
  deleteVaultKey,
  testVaultKey,
  testAllVaultKeys,
  backfillTrackerKeys,
  listUserKeys,
  newPoolKey,
} from '../../services/adobeTrackerAdmin';

const theme = ADMIN_THEMES.tracker;

/**
 * Admin tab — Adobe Tracker, moved out of Tools (round 10 phase 2).
 * Three cards: the limits editor (settingsDraft.adTracker, saved by
 * the page Save button below), the site API key vault and the
 * user-submitted keys list. The `adobeTracker` ROW in the Tool gating
 * list stays in Tools — that is the tool config row, not tracker content.
 *
 * Vault (tracker parity with the AI pool vault): pool keys live
 * AES-encrypted in `trackerPoolKeys` and are managed only through
 * POST /api/adobe-tracker. The client never sees a key value — rows
 * render the server-masked value, test results persist server-side
 * (verifiedAt / lastError), and disable/revive is a status change.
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
  // V7 contribution + plan-based key policy (server defaults mirror).
  contributionEnabled: true,
  contributionBonusCredits: 50,
  contributionDailyCap: 10,
  freeKeyMode: 'own',
  proVaultFallback: true,
  vaultParkHours: 6,
  vaultDisableAfterAuthFailures: 3,
  vaultMaxKeysPerSearch: 3,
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
  // Live-check fix: the cap field used to be a plain controlled input
  // whose value reached the draft ONLY through React's onChange, plus a
  // blur re-parse of the DOM value. A value set without a processed
  // input event (automation fill, autofill) never reached the draft, so
  // a fill-then-save batch persisted the STALE draft — and the field
  // reverted to that stale value on the next render, which is exactly
  // the live "type 7, click Load list, field becomes 0" (the draft held
  // a stale 0 from an earlier bad save). The blur re-parse could not
  // rescue it: it reads the DOM at a moment when React may already have
  // restored the old value, and it races the Save click (the save can
  // read the pre-blur draft). The field now keeps its own editing text
  // while focused: every valid keystroke patches the draft immediately,
  // an empty or invalid edit never patches anything, and blur simply
  // ends editing — it never re-reads the DOM. The save therefore always
  // writes the displayed value, and a refresh can never clobber an
  // unsaved edit with a reset 0. (null = not editing, show the draft.)
  const [capText, setCapText] = React.useState(null);
  function patch(p) {
    // Functional updater: every patch applies to the LATEST draft, so two
    // edits issued from the same render (rapid successive keystrokes, or
    // one field's edit + another's before React re-renders) can no longer
    // overwrite each other and silently drop the first edit. The old
    // object form closed over the render-time `settingsDraft`/`cfg`, so
    // the second patch of a burst rewrote the first one's value.
    setSettingsDraft((prev) => {
      const prevCfg = { ...AD_TRACKER_FALLBACK, ...((prev && prev.adTracker) || {}) };
      return { ...prev, adTracker: { ...prevCfg, ...p } };
    });
  }
  const inputCls = `w-24 px-2.5 py-1.5 bg-white dark:bg-[#0F1F16] border border-[#E6EBE8] dark:border-[#1E3327] rounded-[12px] text-sm tabular-nums text-[#0B1F14] dark:text-gray-100 placeholder-[#94A3B8] focus:outline-none ${theme.focus}`;
  const textCls = `w-full px-3 py-2 bg-white dark:bg-[#0F1F16] border border-[#E6EBE8] dark:border-[#1E3327] rounded-[12px] text-sm text-[#0B1F14] dark:text-gray-100 placeholder-[#94A3B8] focus:outline-none ${theme.focus}`;
  return (
    <div className={`${theme.card} p-5`}>
      <AdminSectionHeader theme={theme} icon={TrendingUp} title="Adobe Tracker limits" />
      <p className="text-xs text-[#64748B] dark:text-gray-400 mb-4">
        Who may search, how many searches per day and how many results each search returns — enforced
        server-side. Daily searches <strong>-1</strong> means unlimited. After the quota runs out, users
        are asked for their own Apify key (if enabled below). Key serving is per plan: free users use
        their own key only, Pro users fall back to the site pool when their key cannot serve.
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
            <span className="block mb-1 font-semibold">Free plan — which key serves searches</span>
            <select value={cfg.freeKeyMode === 'vault' ? 'vault' : 'own'} onChange={(e) => patch({ freeKeyMode: e.target.value })}
              className={textCls}>
              <option value="own">Own key only (never the site pool)</option>
              <option value="vault">Site pool allowed</option>
            </select>
          </label>
          <label className="flex items-center gap-2 text-xs font-bold text-[#0B1F14] dark:text-gray-100 cursor-pointer">
            <input type="checkbox" checked={cfg.apiPanelEnabled !== false} onChange={(e) => patch({ apiPanelEnabled: e.target.checked })} className="accent-[#22C55E]" />
            In-tool API manager visible
          </label>
        </div>
        <div className="grid md:grid-cols-2 gap-3">
          <label className="flex items-center gap-2 text-xs font-bold text-[#0B1F14] dark:text-gray-100 cursor-pointer">
            <input type="checkbox" checked={cfg.proVaultFallback !== false} onChange={(e) => patch({ proVaultFallback: e.target.checked })} className="accent-[#22C55E]" />
            Pro: fall back to the site pool when the own key cannot serve
          </label>
          <label className="flex items-center gap-2 text-xs font-bold text-[#0B1F14] dark:text-gray-100 cursor-pointer">
            <input type="checkbox" checked={cfg.contributionEnabled !== false} onChange={(e) => patch({ contributionEnabled: e.target.checked })} className="accent-[#22C55E]" />
            Key sharing on (user keys join the site pool)
          </label>
        </div>
        <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-3">
          <label className="block text-xs text-[#0B1F14] dark:text-gray-200">
            <span className="block mb-1 font-semibold">Sharing bonus (credits, once per user)</span>
            <input type="number" min={0} max={1000} value={cfg.contributionBonusCredits} onChange={(e) => patch({ contributionBonusCredits: numOr(e.target.value, 50, 0, 1000) })} className={textCls} />
          </label>
          <label className="block text-xs text-[#0B1F14] dark:text-gray-200">
            <span className="block mb-1 font-semibold">Daily cap per shared key</span>
            <input type="number" min={0} max={1000} value={capText ?? String(cfg.contributionDailyCap)} onFocus={() => setCapText(String(cfg.contributionDailyCap))} onChange={(e) => { const raw = e.target.value; setCapText(raw); const n = parseInt(raw, 10); if (Number.isFinite(n)) patch({ contributionDailyCap: Math.min(1000, Math.max(0, n)) }); }} onBlur={() => setCapText(null)} className={textCls} />
          </label>
          <label className="block text-xs text-[#0B1F14] dark:text-gray-200">
            <span className="block mb-1 font-semibold">Vault park (hours, on auth failure)</span>
            <input type="number" min={1} max={168} value={cfg.vaultParkHours} onChange={(e) => patch({ vaultParkHours: numOr(e.target.value, 6, 1, 168) })} className={textCls} />
          </label>
          <label className="block text-xs text-[#0B1F14] dark:text-gray-200">
            <span className="block mb-1 font-semibold">Disable after N auth failures</span>
            <input type="number" min={1} max={10} value={cfg.vaultDisableAfterAuthFailures} onChange={(e) => patch({ vaultDisableAfterAuthFailures: numOr(e.target.value, 3, 1, 10) })} className={textCls} />
          </label>
          <label className="block text-xs text-[#0B1F14] dark:text-gray-200">
            <span className="block mb-1 font-semibold">Max keys tried per search</span>
            <input type="number" min={1} max={10} value={cfg.vaultMaxKeysPerSearch} onChange={(e) => patch({ vaultMaxKeysPerSearch: numOr(e.target.value, 3, 1, 10) })} className={textCls} />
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
          <label className="block text-xs text-[#0B1F14] dark:text-gray-200">
            <span className="block mb-1 font-semibold">Tutorial / beginner guide</span>
            <textarea value={cfg.byoGuide} onChange={(e) => patch({ byoGuide: e.target.value })} rows={4} className={`${textCls} resize-y`} />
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

function timeAgo(ts) {
  const n = Number(ts) || 0;
  if (!n) return '';
  const s = Math.max(0, Math.floor((Date.now() - n) / 1000));
  if (s < 60) return `${s}s ago`;
  if (s < 3600) return `${Math.floor(s / 60)}m ago`;
  if (s < 86400) return `${Math.floor(s / 3600)}h ago`;
  return `${Math.floor(s / 86400)}d ago`;
}

function cooldownLeft(until) {
  const ms = Number(until) - Date.now();
  if (ms <= 0) return '';
  const m = Math.ceil(ms / 60000);
  if (m < 60) return `${m}m left`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h}h ${m % 60}m left`;
  return `${Math.floor(h / 24)}d left`;
}

function statusBadge(row) {
  if (row.status === 'disabled') {
    return { text: 'Disabled', cls: 'bg-[#FEE2E2] dark:bg-red-900/20 text-[#DC2626] dark:text-red-300' };
  }
  const left = cooldownLeft(row.cooldownUntil);
  if (left) {
    return { text: row.status === 'unhealthy' ? `Parked · ${left}` : `Cooling · ${left}`, cls: 'bg-[#FEF3C7] dark:bg-amber-900/20 text-[#B45309] dark:text-amber-300' };
  }
  if (row.status === 'unhealthy' || row.status === 'cooling') {
    return { text: 'Cooling', cls: 'bg-[#FEF3C7] dark:bg-amber-900/20 text-[#B45309] dark:text-amber-300' };
  }
  return { text: 'Healthy', cls: 'bg-[#DCFCE7] dark:bg-green-900/20 text-[#15803D] dark:text-green-400' };
}

// Site API key vault (trackerPoolKeys, AES-encrypted — same vault shape
// as the AI provider pool). Requests pick the least-recently-used
// healthy key; a dead key is parked (6h on auth failure, disabled after
// the 3rd) and the next one serves. The client never sees a key value —
// rows render the server-masked value only. Test results persist
// server-side, so they survive a reload.
function SiteKeyPoolCard() {
  const [pool, setPool] = React.useState(null);
  const [err, setErr] = React.useState('');
  const [testing, setTesting] = React.useState('');
  const [testingAll, setTestingAll] = React.useState(false);
  const [testResult, setTestResult] = React.useState({});
  const [busy, setBusy] = React.useState('');
  const [newKey, setNewKey] = React.useState(newPoolKey());
  const [adding, setAdding] = React.useState(false);
  const [addErr, setAddErr] = React.useState('');
  const [backfilling, setBackfilling] = React.useState(false);
  const [backfillResult, setBackfillResult] = React.useState(null);
  const labelTimers = React.useRef({});

  const load = React.useCallback(async () => {
    setErr('');
    try {
      setPool(await getVaultPool());
    } catch (e) {
      setErr(e.message || 'Could not load pool.');
    }
  }, []);

  React.useEffect(() => {
    let alive = true;
    load().catch(() => { if (alive) setErr('Could not load pool.'); });
    return () => { alive = false; };
  }, [load]);

  React.useEffect(() => () => {
    Object.values(labelTimers.current).forEach((t) => clearTimeout(t));
  }, []);

  async function saveLabel(id, label) {
    try {
      await updateVaultKey(id, { label });
    } catch (e) {
      setErr(e.message || 'Label save failed.');
    }
  }

  function onLabelChange(id, label) {
    setPool((p) => (p ? { ...p, keys: p.keys.map((k) => (k.id === id ? { ...k, label } : k)) } : p));
    if (labelTimers.current[id]) clearTimeout(labelTimers.current[id]);
    // Debounced save-on-change (800ms) so edits are never lost by
    // navigating away before blur.
    labelTimers.current[id] = setTimeout(() => saveLabel(id, label), 800);
  }

  function onLabelBlur(id, label) {
    if (labelTimers.current[id]) {
      clearTimeout(labelTimers.current[id]);
      delete labelTimers.current[id];
    }
    saveLabel(id, label);
  }

  async function test(id) {
    setTesting(id);
    setTestResult((p) => ({ ...p, [id]: null }));
    try {
      const r = await testVaultKey(id);
      setTestResult((p) => ({ ...p, [id]: r.ok ? { ok: true, label: `${r.username || 'key'}${r.planId ? ` · ${r.planId}` : ''}` } : { ok: false, label: 'Invalid key' } }));
      load();
    } catch (e) {
      setTestResult((p) => ({ ...p, [id]: { ok: false, label: e.message || 'Failed' } }));
    } finally {
      setTesting('');
    }
  }

  async function testAll() {
    setTestingAll(true);
    try {
      const r = await testAllVaultKeys();
      const m = {};
      (r.results || []).forEach((x) => {
        m[x.id] = x.ok ? { ok: true, label: `${x.username || 'key'}${x.planId ? ` · ${x.planId}` : ''}` } : { ok: false, label: 'Invalid key' };
      });
      setTestResult(m);
      load();
    } catch (e) {
      setErr(e.message || 'Test-all failed.');
    } finally {
      setTestingAll(false);
    }
  }

  // V7 §17: copy every saved BYO key into the vault (each re-probed
  // live first). Idempotent — keys already pooled count as "already".
  async function backfill() {
    setBackfilling(true);
    setBackfillResult(null);
    try {
      const r = await backfillTrackerKeys();
      setBackfillResult(r);
      load();
    } catch (e) {
      setErr(e.message || 'Backfill failed.');
    } finally {
      setBackfilling(false);
    }
  }

  async function toggleActive(row) {
    setBusy(row.id);
    try {
      await updateVaultKey(row.id, { status: row.status === 'disabled' ? 'active' : 'disabled' });
      load();
    } catch (e) {
      setErr(e.message || 'Update failed.');
    } finally {
      setBusy('');
    }
  }

  async function remove(id) {
    setBusy(id);
    try {
      await deleteVaultKey(id);
      load();
    } catch (e) {
      setErr(e.message || 'Delete failed.');
    } finally {
      setBusy('');
    }
  }

  async function add() {
    if (!newKey.key.trim()) {
      setAddErr('Paste a key first.');
      return;
    }
    setAdding(true);
    setAddErr('');
    try {
      await addVaultKey(newKey.label.trim(), newKey.key.trim());
      setNewKey(newPoolKey());
      load();
    } catch (e) {
      setAddErr(e.message || 'Add failed.');
    } finally {
      setAdding(false);
    }
  }

  const keys = (pool && pool.keys) || [];
  const today = (pool && pool.today) || { totalRequests: 0, totalSuccess: 0, totalFail: 0, totalNoKey: 0 };
  const healthy = keys.filter((k) => k.status !== 'disabled' && !cooldownLeft(k.cooldownUntil)).length;

  return (
    <div className={`${theme.card} p-5`}>
      <AdminSectionHeader theme={theme} icon={Key} title="Adobe Tracker — site API pool (vault)" />
      <p className="text-xs text-[#64748B] dark:text-gray-400 mb-4">
        Keys are stored AES-encrypted in the <code>trackerPoolKeys</code> vault (same shape as the AI
        provider pool) and verified live before they are saved — invalid keys are rejected. Requests
        pick the least-recently-used healthy key; a dead key is parked on an auth failure
        and disabled after repeated failures (both tunable in the limits card above). Key values are never shown — only the masked form.
      </p>
      {err && <p className="text-[11px] text-[#DC2626] dark:text-red-300 bg-[#FEE2E2] dark:bg-red-900/20 border border-[#FECACA] dark:border-red-900/40 rounded-lg px-2.5 py-1.5 mb-3">{err}</p>}
      {pool && !pool.vaultAvailable && (
        <p className="text-[11px] text-[#B45309] dark:text-amber-300 bg-[#FEF3C7] dark:bg-amber-900/20 border border-[#FDE68A] dark:border-amber-900/40 rounded-lg px-2.5 py-1.5 mb-3">
          Vault encryption is not configured on the server (POOL_KEY_SECRET missing) — the legacy
          plaintext pool is being served. Set the secret in Vercel to enable the vault.
        </p>
      )}
      {pool && pool.vaultReadError && (
        <p className="text-[11px] text-[#DC2626] dark:text-red-300 bg-[#FEE2E2] dark:bg-red-900/20 border border-[#FECACA] dark:border-red-900/40 rounded-lg px-2.5 py-1.5 mb-3">
          The vault could not be read just now — the empty list below means the read failed, not
          that the pool is empty. Check the Vercel function logs and reload.
        </p>
      )}
      {pool && pool.legacyRemaining > 0 && (
        <p className="text-[11px] text-[#B45309] dark:text-amber-300 bg-[#FEF3C7] dark:bg-amber-900/20 border border-[#FDE68A] dark:border-amber-900/40 rounded-lg px-2.5 py-1.5 mb-3">
          {pool.legacyRemaining} legacy plaintext key(s) could not be migrated into the vault yet —
          they are still served. Check the server logs and reload.
        </p>
      )}
      {pool === null ? (
        <p className="text-xs text-[#64748B] dark:text-gray-400 py-4 text-center">Loading pool…</p>
      ) : (
        <div className="space-y-2">
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-[#64748B] dark:text-gray-400 px-1">
            <span><strong className="text-[#0B1F14] dark:text-gray-100">{healthy}/{keys.length}</strong> healthy</span>
            <span>Today: <strong className="text-[#0B1F14] dark:text-gray-100">{today.totalRequests}</strong> requests</span>
            <span><strong className="text-[#15803D] dark:text-green-400">{today.totalSuccess}</strong> success</span>
            <span><strong className="text-[#DC2626] dark:text-red-400">{today.totalFail}</strong> failed</span>
            <span><strong className="text-[#B45309] dark:text-amber-300">{today.totalNoKey}</strong> no-key</span>
            <span className="ml-auto flex items-center gap-1.5">
              <SmallBtn onClick={backfill} disabled={backfilling}>
                {backfilling ? <Loader2 size={11} className="animate-spin" /> : <Users size={11} />} Backfill user keys
              </SmallBtn>
              <SmallBtn onClick={testAll} disabled={testingAll || keys.length === 0}>
                {testingAll ? <Loader2 size={11} className="animate-spin" /> : <RefreshCw size={11} />} Test all
              </SmallBtn>
            </span>
          </div>
          {backfillResult && (
            <p className="text-[11px] text-[#15803D] dark:text-green-400 px-1">
              Backfilled {backfillResult.usersScanned || 0} users: {backfillResult.added || 0} added, {backfillResult.already || 0} already in the pool, {backfillResult.invalid || 0} invalid{backfillResult.bonusGranted ? `, +${backfillResult.bonusGranted} credits granted` : ''}.
            </p>
          )}
          {keys.map((k) => {
            const tr = testResult[k.id];
            const badge = statusBadge(k);
            return (
              <div key={k.id} className={`${theme.inner} p-2.5`}>
                <div className="flex flex-wrap items-center gap-2">
                  <input
                    type="text"
                    value={k.label}
                    onChange={(e) => onLabelChange(k.id, e.target.value)}
                    onBlur={() => onLabelBlur(k.id, k.label)}
                    placeholder="Label (e.g. Main)"
                    className={`w-28 px-2 py-1.5 bg-white dark:bg-[#0F1F16] border border-[#E6EBE8] dark:border-[#1E3327] rounded-[12px] text-xs text-[#0B1F14] dark:text-gray-100 placeholder-[#94A3B8] focus:outline-none ${theme.focus}`}
                  />
                  <code className="font-mono text-[11px] text-[#A7F3C7] bg-[#052E22] dark:bg-black px-1.5 py-0.5 rounded">{k.masked}</code>
                  <span className={`text-[10px] font-bold px-1.5 py-0.5 rounded-full ${badge.cls}`}>{badge.text}</span>
                  {k.contributed && <span className="text-[10px] font-bold px-1.5 py-0.5 rounded-full bg-[#DBEAFE] dark:bg-blue-900/20 text-[#1D4ED8] dark:text-blue-300">Contributed</span>}
                  {k.ownerEmail && <span className="text-[10px] text-[#64748B] dark:text-gray-400 truncate max-w-[180px]">{k.ownerEmail}</span>}
                  {k.contributed && <span className="text-[10px] text-[#64748B] dark:text-gray-400">today {k.usesToday || 0}/{pool.contributionCap ?? 10}</span>}
                  <span className="text-[10px] text-[#64748B] dark:text-gray-400">
                    {k.uses ? `${k.uses} uses · ${k.successes} ok · ${k.failures} fail` : 'never used'}
                    {k.verifiedAt ? ` · verified ${timeAgo(k.verifiedAt)}` : ' · not verified'}
                  </span>
                  <span className="ml-auto flex items-center gap-1.5">
                    <SmallBtn onClick={() => test(k.id)} disabled={testing === k.id}>
                      {testing === k.id ? <Loader2 size={11} className="animate-spin" /> : <Check size={11} />} Test
                    </SmallBtn>
                    <SmallBtn onClick={() => toggleActive(k)} disabled={busy === k.id}>
                      {k.status === 'disabled' ? <ShieldCheck size={11} /> : <ShieldOff size={11} />} {k.status === 'disabled' ? 'Revive' : 'Disable'}
                    </SmallBtn>
                    <SmallBtn onClick={() => remove(k.id)} disabled={busy === k.id} tone="danger"><Trash2 size={11} /></SmallBtn>
                  </span>
                </div>
                {tr && (
                  <p className={`text-[11px] mt-1.5 font-semibold ${tr.ok ? 'text-[#15803D] dark:text-green-400' : 'text-[#DC2626] dark:text-red-400'}`}>
                    {tr.ok ? `✓ Connected — ${tr.label}` : `✗ ${tr.label}`}
                  </p>
                )}
                {k.lastError && !tr && (
                  <p className="text-[11px] mt-1.5 text-[#DC2626] dark:text-red-400">{k.lastError}</p>
                )}
              </div>
            );
          })}
          {keys.length === 0 && (
            <p className="text-xs text-[#64748B] dark:text-gray-400 py-3 text-center">No pool keys yet — add one below.</p>
          )}
          <div className={`${theme.inner} p-2.5`}>
            <div className="flex flex-wrap items-center gap-2">
              <input
                type="text"
                value={newKey.label}
                onChange={(e) => setNewKey({ ...newKey, label: e.target.value })}
                placeholder="Label (e.g. Main)"
                autoComplete="off"
                className={`w-28 px-2 py-1.5 bg-white dark:bg-[#0F1F16] border border-[#E6EBE8] dark:border-[#1E3327] rounded-[12px] text-xs text-[#0B1F14] dark:text-gray-100 placeholder-[#94A3B8] focus:outline-none ${theme.focus}`}
              />
              <input
                type="password"
                value={newKey.key}
                onChange={(e) => setNewKey({ ...newKey, key: e.target.value })}
                placeholder="Paste Apify key…"
                autoComplete="new-password"
                className={`flex-1 min-w-[140px] px-2 py-1.5 bg-white dark:bg-[#0F1F16] border border-[#E6EBE8] dark:border-[#1E3327] rounded-[12px] text-xs font-mono text-[#0B1F14] dark:text-gray-100 placeholder-[#94A3B8] focus:outline-none ${theme.focus}`}
              />
              <SmallBtn onClick={add} disabled={adding} tone="primary">
                {adding ? <Loader2 size={11} className="animate-spin" /> : <Plus size={11} />} Add key
              </SmallBtn>
            </div>
            <p className="text-[11px] text-[#64748B] dark:text-gray-400 mt-1.5">
              The key is verified live against Apify before it is saved — an invalid key is rejected.
            </p>
            {addErr && <p className="text-[11px] text-[#DC2626] dark:text-red-400 mt-1.5">{addErr}</p>}
          </div>
        </div>
      )}
    </div>
  );
}

// Users who saved their own tracker key (oversight list). Key values
// are never shown — not even masked — an admin never needs a user's
// Apify token. Search counts come from the running total on the user
// doc (kept by the server), not a subcollection scan.
function UserKeysCard() {
  const [rows, setRows] = React.useState(null);
  const [err, setErr] = React.useState('');
  const [loading, setLoading] = React.useState(false);

  async function load() {
    setLoading(true);
    setErr('');
    try {
      setRows(await listUserKeys(50));
    } catch (e) {
      setErr(e.message || 'Could not load list.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className={`${theme.card} p-5`}>
      <AdminSectionHeader theme={theme} icon={Users} title="User-submitted API keys" />
      <p className="text-xs text-[#64748B] dark:text-gray-400 mb-4">
        Every key users add inside the tracker is stored encrypted on their own account and listed
        here for oversight — email, plan, added date and all-time search count. Key values are never
        shown to admins.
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
                  <span className="font-semibold text-[#0B1F14] dark:text-gray-100 truncate max-w-[220px]">{r.email || r.uid.slice(0, 8)}</span>
                  {r.name && <span className="text-[#64748B] dark:text-gray-400 truncate max-w-[140px]">{r.name}</span>}
                  <span className="text-[10px] font-bold uppercase px-1.5 py-0.5 rounded-full bg-[#DCFCE7] dark:bg-green-900/20 text-[#15803D] dark:text-green-400">{r.plan}</span>
                  <span className="ml-auto text-[10px] text-[#64748B] dark:text-gray-400">
                    {`${r.searches} searches · `}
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
