import React from 'react';
import {
  Wrench, Sparkles, Coins, Crown, Save, Loader2, RefreshCw, ImageMinus, LayoutGrid, Palette, Hash, FileSymlink, Lock, Upload, Infinity as InfinityIcon, Wand2, SquareStack, Star, ArrowUp, ArrowDown, BadgeCheck, Grid3x3, Dices, Eraser, TrendingUp, FileImage,
  Key, Plus, Trash2, Check, Users, Eye, Copy,
} from 'lucide-react';
import { TOOL_META, DEFAULT_TOOLS, TOOLS_WITH_UPLOAD_LIMIT, sortedToolKeys } from '../../services/userService';
import ExtensionCreditPolicyCard from './ExtensionCreditPolicyCard';
import { getSiteKeyPool, saveSiteKeyPool, testTrackerKey, listUserKeys, countUserSearches, maskKey, newPoolKey } from '../../services/adobeTrackerAdmin';

const ICONS = {
  generator:  Sparkles,
  bgRemover:  ImageMinus,
  converter:  FileSymlink,
  bento:      LayoutGrid,
  palette:    Palette,
  ascii:      Hash,
  stockBuilder: SquareStack,
  promptGenerator: Wand2,
  aiLabelRemover: BadgeCheck,
  ditherStudio: Grid3x3,
  halftoneStudio: Dices,
  flowAiPro: Crown,
  adobeTracker: TrendingUp,
  photoroomAi: Eraser,
  epsToJpg: FileImage,
};

const ACCESS_TONES = {
  free:     'bg-green-50  text-green-700  border-green-200  dark:bg-green-900/20  dark:text-green-300  dark:border-green-800/60',
  premium:  'bg-amber-50  text-amber-700  border-amber-200  dark:bg-amber-900/20  dark:text-amber-300  dark:border-amber-800/60',
  disabled: 'bg-gray-100  text-gray-600   border-gray-200   dark:bg-gray-900/40   dark:text-gray-400    dark:border-gray-800',
};

/**
 * Admin tab — controls per-tool gating and the daily/monthly credit
 * reset policy. All values are kept in `settingsDraft` so the page's
 * existing "Save settings" button persists them in one shot.
 */
export default function ToolsConfigTab({ settingsDraft, setSettingsDraft, onSave, saving, filter = 'all' }) {
  const tools = { ...DEFAULT_TOOLS, ...(settingsDraft.tools || {}) };
  const [previewAsUser, setPreviewAsUser] = React.useState(false);
  // Admin-controlled display order — the rail / dropdown / marketing pages
  // all read `sortedToolKeys`. Render the rows in this order and number
  // them so "move up / move down" is intuitive.
  const sortedKeys = sortedToolKeys(settingsDraft);
  const byFilter = sortedKeys.filter((k) => {
    const c = { ...DEFAULT_TOOLS[k], ...tools[k] };
    if (filter === 'active') return c.enabled !== false && c.accessLevel !== 'disabled';
    if (filter === 'inactive') return c.enabled === false || c.accessLevel === 'disabled';
    return true;
  });
  const visibleKeys = previewAsUser ? byFilter.filter((k) => {
    const c = { ...DEFAULT_TOOLS[k], ...tools[k] };
    return c.enabled !== false && c.accessLevel !== 'disabled';
  }) : byFilter;

  function patchTool(key, patch) {
    setSettingsDraft({
      ...settingsDraft,
      tools: { ...tools, [key]: { ...tools[key], ...patch } },
    });
  }

  // Swap the explicit `order` values of two adjacent tools. Tools that
  // still use a default get an explicit value written so the swap sticks.
  function swapOrder(a, b) {
    const cur = { ...DEFAULT_TOOLS, ...(settingsDraft.tools || {}) };
    const orderOf = (k) => (Number.isFinite(Number(cur[k]?.order)) ? Number(cur[k]?.order) : sortedToolKeys(settingsDraft).indexOf(k));
    const oa = orderOf(a);
    const ob = orderOf(b);
    setSettingsDraft({
      ...settingsDraft,
      tools: {
        ...(settingsDraft.tools || {}),
        [a]: { ...cur[a], order: ob },
        [b]: { ...cur[b], order: oa },
      },
    });
  }

  return (
    <div className="space-y-5">
      <AdobeTrackerLimitsCard settingsDraft={settingsDraft} setSettingsDraft={setSettingsDraft} />
      <SiteKeyPoolCard />
      <UserKeysCard />
      <div className="rounded-xl bg-white dark:bg-gray-800/50 border border-gray-200 dark:border-gray-700 p-5">
        <h2 className="text-base font-bold mb-1 flex items-center gap-2">
          <Wrench size={14} className="text-green-500" /> Tool gating
        </h2>
        <p className="text-xs text-gray-500 dark:text-gray-400 mb-4">
          Decide who gets each tool, how many credits a successful run costs, <em>where</em> it appears in the
          site navigation and whether it&apos;s highlighted as featured. Use <em>Position</em> (or the ▲ / ▼ arrows)
          to control which tools sit on top and which sink to the bottom — every menu reads this ordering. Changes
          apply live the moment you hit <em>Save settings</em>. Every tool requires login by default — flip the{' '}
          <em>Login</em> chip to <em>Public</em> if you want a tool reachable without signing in. Disabling a tool
          hides it from the Tools dropdown for everyone except the admin (you).
        </p>

        <div className="flex items-center gap-2 mb-4">
          <button onClick={() => setPreviewAsUser(!previewAsUser)} className={`px-3 py-1.5 rounded-lg text-xs font-bold uppercase tracking-wider border transition-colors ${previewAsUser ? 'bg-purple-500 text-white border-purple-500' : 'bg-white dark:bg-gray-800 text-gray-500 border-gray-200 dark:border-gray-700 hover:border-purple-400'}`}>
            {previewAsUser ? 'Preview: User view' : 'Preview: Admin view'}
          </button>
          <span className="text-[11px] text-gray-400">
            {previewAsUser
              ? `${visibleKeys.length} tools visible to users (disabled hidden)`
              : filter === 'all'
                ? `${sortedKeys.length} tools total (admin sees all)`
                : `${visibleKeys.length} of ${sortedKeys.length} tools (${filter})`}
          </span>
        </div>

        <div className="grid gap-3">
          {visibleKeys.map((key) => {
            const cfg = { ...DEFAULT_TOOLS[key], ...tools[key] };
            const Icon = ICONS[key] || Wrench;
            const meta = TOOL_META[key] || { label: key };
            const access = cfg.accessLevel || 'free';
            const cost = Number(cfg.cost) || 0;
            const enabled = cfg.enabled !== false;
            const requireLogin = cfg.requireLogin !== false;
            const featured = !!cfg.featured;
            const rank = sortedKeys.indexOf(key) + 1;
            const supportsUploadLimit = TOOLS_WITH_UPLOAD_LIMIT.includes(key);
            // 0 / blank / unset → unlimited. Keep the raw value so the input
            // can show empty when admin clears it.
            const uploadLimitRaw =
              cfg.uploadLimit === undefined || cfg.uploadLimit === null
                ? ''
                : cfg.uploadLimit;
            const uploadLimitUnlimited =
              uploadLimitRaw === '' || Number(uploadLimitRaw) <= 0;
            return (
              <div
                key={key}
                className="rounded-lg border border-gray-200 dark:border-gray-700 bg-gray-50 dark:bg-gray-900/40 p-3 grid grid-cols-[auto_1fr] sm:grid-cols-[auto_1fr_auto_auto] gap-3 items-center"
              >
                <div className="w-9 h-9 rounded-lg bg-gradient-to-br from-green-500 to-emerald-600 text-white flex items-center justify-center shadow-md shrink-0">
                  <Icon size={15} />
                </div>
                <div className="min-w-0">
                  <p className="text-sm font-bold flex items-center gap-1.5 flex-wrap">
                    {meta.label}
                    <span className={`text-[9px] px-1.5 py-0.5 rounded border font-bold uppercase tracking-wider ${ACCESS_TONES[access] || ACCESS_TONES.free}`}>
                      {access}
                    </span>
                    {requireLogin && (
                      <span className="text-[9px] px-1.5 py-0.5 rounded bg-blue-100 dark:bg-blue-900/30 text-blue-700 dark:text-blue-300 font-bold uppercase tracking-wider inline-flex items-center gap-0.5">
                        <Lock size={9} /> login
                      </span>
                    )}
                    {!enabled && (
                      <span className="text-[9px] px-1.5 py-0.5 rounded bg-red-100 dark:bg-red-900/30 text-red-700 dark:text-red-300 font-bold uppercase tracking-wider">
                        off
                      </span>
                    )}
                  </p>
                  <p className="text-[11px] text-gray-500 dark:text-gray-400 truncate">{meta.route}</p>
                </div>

                <div className="col-span-2 sm:col-span-1 flex items-center gap-1">
                  {['free', 'premium', 'disabled'].map((opt) => (
                    <button
                      key={opt}
                      type="button"
                      onClick={() => patchTool(key, { accessLevel: opt })}
                      className={`px-2.5 py-1.5 rounded-md text-[10px] font-bold uppercase tracking-wider transition-all border ${
                        access === opt
                          ? ACCESS_TONES[opt]
                          : 'bg-white dark:bg-gray-900 text-gray-500 dark:text-gray-400 border-gray-200 dark:border-gray-700 hover:border-green-400'
                      }`}
                    >
                      {opt}
                    </button>
                  ))}
                </div>

                <div className="col-span-2 sm:col-span-1 flex items-center gap-2 flex-wrap">
                  <label className="text-[10px] font-bold uppercase tracking-wider text-gray-500 dark:text-gray-400 flex items-center gap-1">
                    <Coins size={10} /> Cost
                  </label>
                  <input
                    type="number"
                    min={0}
                    step={1}
                    value={cost}
                    onChange={(e) => patchTool(key, { cost: Math.max(0, Number(e.target.value) || 0) })}
                    className="w-20 px-2 py-1.5 bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-700 rounded-md text-xs focus:outline-none focus:border-green-500 transition-all"
                  />
                  <button
                    type="button"
                    onClick={() => patchTool(key, { requireLogin: !requireLogin })}
                    title={requireLogin ? 'Login required (click to make tool public)' : 'Tool is public (click to require login)'}
                    className={`px-2 py-1 rounded-md text-[9px] font-bold uppercase tracking-wider border transition-all inline-flex items-center gap-1 ${
                      requireLogin
                        ? 'bg-blue-50 text-blue-700 border-blue-200 dark:bg-blue-900/20 dark:text-blue-300 dark:border-blue-800/60'
                        : 'bg-white text-gray-500 border-gray-200 dark:bg-gray-900 dark:text-gray-400 dark:border-gray-700'
                    }`}
                  >
                    <Lock size={9} /> {requireLogin ? 'login' : 'public'}
                  </button>
                  <button
                    type="button"
                    onClick={() => patchTool(key, { enabled: !enabled })}
                    title={enabled ? 'Turn tool off (hides it from non-admin users)' : 'Turn tool back on'}
                    className={`w-10 h-5 rounded-full flex items-center transition-colors ${enabled ? 'bg-green-500 justify-end' : 'bg-gray-300 dark:bg-gray-700 justify-start'}`}
                  >
                    <span className="block w-4 h-4 rounded-full bg-white shadow mx-0.5" />
                  </button>
                </div>

                <div className="col-span-2 sm:col-span-4 flex items-center gap-2 flex-wrap pt-2 mt-1 border-t border-gray-200 dark:border-gray-700">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-gray-500 dark:text-gray-400 flex items-center gap-1">
                    <ArrowUp size={10} /> Position
                  </span>
                  <button
                    type="button"
                    onClick={() => rank > 1 && swapOrder(key, sortedKeys[rank - 2])}
                    disabled={rank <= 1}
                    title="Move up in menus"
                    className="p-1.5 rounded-md border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-900 text-gray-500 dark:text-gray-400 hover:text-green-600 hover:border-green-400 disabled:opacity-30 disabled:cursor-not-allowed transition-colors"
                  >
                    <ArrowUp size={11} />
                  </button>
                  <button
                    type="button"
                    onClick={() => rank < sortedKeys.length && swapOrder(key, sortedKeys[rank])}
                    disabled={rank >= sortedKeys.length}
                    title="Move down in menus"
                    className="p-1.5 rounded-md border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-900 text-gray-500 dark:text-gray-400 hover:text-green-600 hover:border-green-400 disabled:opacity-30 disabled:cursor-not-allowed transition-colors"
                  >
                    <ArrowDown size={11} />
                  </button>
                  <input
                    type="number"
                    min={0}
                    step={1}
                    value={Number.isFinite(Number(cfg.order)) ? cfg.order : ''}
                    placeholder="auto"
                    title="Sort position — lower appears higher in menus"
                    onChange={(e) => {
                      const v = e.target.value;
                      if (v === '') {
                        patchTool(key, { order: undefined });
                        return;
                      }
                      patchTool(key, { order: Math.max(0, Math.floor(Number(v) || 0)) });
                    }}
                    className="w-16 px-2 py-1.5 bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-700 rounded-md text-xs focus:outline-none focus:border-green-500 transition-all"
                  />
                  <span className="text-[10px] text-gray-400 dark:text-gray-500">
                    #{rank} in menus
                  </span>
                  <span className="mx-1 h-4 w-px bg-gray-200 dark:bg-gray-700" />
                  <button
                    type="button"
                    onClick={() => patchTool(key, { featured: !featured })}
                    title={featured ? 'Remove highlight' : 'Highlight this tool as featured'}
                    className={`inline-flex items-center gap-1 px-2 py-1 rounded-md text-[9px] font-bold uppercase tracking-wider border transition-all ${
                      featured
                        ? 'bg-amber-50 text-amber-700 border-amber-300 dark:bg-amber-900/20 dark:text-amber-300 dark:border-amber-800/60'
                        : 'bg-white text-gray-500 border-gray-200 dark:bg-gray-900 dark:text-gray-400 dark:border-gray-700 hover:border-amber-400'
                    }`}
                  >
                    <Star size={9} className={featured ? 'fill-current' : ''} /> Highlight
                  </button>
                  <span className="mx-1 h-4 w-px bg-gray-200 dark:bg-gray-700" />
                  <label className="text-[10px] font-bold uppercase tracking-wider text-gray-500 dark:text-gray-400 flex items-center gap-1">
                    Section
                  </label>
                  <select
                    value={cfg.section || 'others'}
                    onChange={(e) => patchTool(key, { section: e.target.value })}
                    className="px-2 py-1.5 bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-700 rounded-md text-[10px] font-bold uppercase tracking-wider focus:outline-none focus:border-green-500 transition-all"
                  >
                    <option value="main">Main Menu</option>
                    <option value="others">Others Tools</option>
                  </select>
                </div>

                {supportsUploadLimit && (
                  <div className="col-span-2 sm:col-span-4 flex items-center gap-2 flex-wrap pt-2 mt-1 border-t border-gray-200 dark:border-gray-700">
                    <label className="text-[10px] font-bold uppercase tracking-wider text-gray-500 dark:text-gray-400 flex items-center gap-1">
                      <Upload size={10} /> Upload limit
                    </label>
                    <input
                      type="number"
                      min={0}
                      step={1}
                      placeholder="0"
                      value={uploadLimitRaw}
                      onChange={(e) => {
                        const v = e.target.value;
                        if (v === '') {
                          patchTool(key, { uploadLimit: 0 });
                          return;
                        }
                        const n = Math.max(0, Math.floor(Number(v) || 0));
                        patchTool(key, { uploadLimit: n });
                      }}
                      className="w-24 px-2 py-1.5 bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-700 rounded-md text-xs focus:outline-none focus:border-green-500 transition-all"
                    />
                    <button
                      type="button"
                      onClick={() => patchTool(key, { uploadLimit: 0 })}
                      title="Set to unlimited (no cap on queue size)"
                      className={`px-2 py-1 rounded-md text-[9px] font-bold uppercase tracking-wider border transition-all inline-flex items-center gap-1 ${
                        uploadLimitUnlimited
                          ? 'bg-purple-50 text-purple-700 border-purple-200 dark:bg-purple-900/20 dark:text-purple-300 dark:border-purple-800/60'
                          : 'bg-white text-gray-500 border-gray-200 dark:bg-gray-900 dark:text-gray-400 dark:border-gray-700 hover:border-purple-400'
                      }`}
                    >
                      <InfinityIcon size={10} /> Unlimited
                    </button>
                    <span className="text-[10px] text-gray-400 dark:text-gray-500 leading-tight">
                      {uploadLimitUnlimited
                        ? 'No cap — users can queue as many files as they want.'
                        : `Users can queue up to ${uploadLimitRaw} files per batch in this tool.`}
                    </span>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>

      <div className="rounded-xl bg-white dark:bg-gray-800/50 border border-gray-200 dark:border-gray-700 p-5">
        <h2 className="text-base font-bold mb-1 flex items-center gap-2">
          <RefreshCw size={14} className="text-green-500" /> Credit auto-reset
        </h2>
        <p className="text-xs text-gray-500 dark:text-gray-400 mb-4">
          Credit reset is now configured <strong>per plan</strong> in the Pricing tiers tab.
          Each plan has its own reset amount, strategy, and expiry settings. Edit any plan card to configure:
        </p>
        <ul className="text-xs text-gray-500 dark:text-gray-400 mb-3 space-y-1 ml-4 list-disc">
          <li><strong>Credit reset amount</strong> — how many credits to reset monthly</li>
          <li><strong>Reset strategy</strong> — set to amount or add to balance</li>
          <li><strong>Expiry days</strong> — 0 = never expires, 30 = expires after 30 days</li>
          <li><strong>Renewal required</strong> — show renew button after expiry</li>
        </ul>
      </div>

      {/* Remote credit policy for the Chrome extension. Lives at
         settings/extension in Firestore and is consumed by the SW via
         onSnapshot. Public read / admin write — see
         src/services/extensionConfigService.js.

         Lives in Tools & Credits because it controls how the extension
         charges the same credit balance these tools spend. */}
      <ExtensionCreditPolicyCard />

      <button
        onClick={onSave}
        disabled={saving}
        className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-xl bg-green-500 hover:bg-green-600 text-white text-xs font-bold uppercase tracking-wider transition-all disabled:opacity-40"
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
  const inputCls = 'w-24 px-2.5 py-1.5 bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-700 rounded-lg text-sm focus:outline-none focus:border-green-500';
  const textCls = 'w-full px-3 py-2 bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-700 rounded-lg text-sm focus:outline-none focus:border-green-500';
  return (
    <div className="rounded-xl bg-white dark:bg-gray-800/50 border border-gray-200 dark:border-gray-700 p-5">
      <h2 className="text-base font-bold mb-1 flex items-center gap-2">
        <TrendingUp size={14} className="text-green-500" /> Adobe Tracker limits
      </h2>
      <p className="text-xs text-gray-500 dark:text-gray-400 mb-4">
        Who may search, how many searches per day and how many results each search returns — enforced
        server-side. Daily searches <strong>-1</strong> means unlimited. After the quota runs out, users
        are asked for their own Apify key (if enabled below).
      </p>
      <div className="grid md:grid-cols-2 gap-4">
        <div className="p-3 rounded-lg bg-gray-50 dark:bg-gray-900 border border-gray-200 dark:border-gray-700 space-y-2.5">
          <p className="text-xs font-bold text-gray-700 dark:text-gray-300">Free plan</p>
          <label className="flex items-center gap-2 text-xs text-gray-600 dark:text-gray-300 cursor-pointer">
            <input type="checkbox" checked={cfg.freeEnabled !== false} onChange={(e) => patch({ freeEnabled: e.target.checked })} className="accent-green-500" />
            Free users can use the tracker
          </label>
          <div className="flex items-center gap-2 text-xs text-gray-600 dark:text-gray-300">
            <span className="flex-1">Daily searches</span>
            <input type="number" min={-1} value={cfg.freeDailySearches} onChange={(e) => patch({ freeDailySearches: numOr(e.target.value, 5, -1, 10000) })} className={inputCls} />
          </div>
          <div className="flex items-center gap-2 text-xs text-gray-600 dark:text-gray-300">
            <span className="flex-1">Results per search</span>
            <input type="number" min={1} max={50} value={cfg.freeResultsPerSearch} onChange={(e) => patch({ freeResultsPerSearch: numOr(e.target.value, 20, 1, 50) })} className={inputCls} />
          </div>
        </div>
        <div className="p-3 rounded-lg bg-gray-50 dark:bg-gray-900 border border-gray-200 dark:border-gray-700 space-y-2.5">
          <p className="text-xs font-bold text-gray-700 dark:text-gray-300">Paid plans</p>
          <div className="flex items-center gap-2 text-xs text-gray-600 dark:text-gray-300">
            <span className="flex-1">Daily searches (-1 = unlimited)</span>
            <input type="number" min={-1} value={cfg.proDailySearches} onChange={(e) => patch({ proDailySearches: numOr(e.target.value, -1, -1, 10000) })} className={inputCls} />
          </div>
          <div className="flex items-center gap-2 text-xs text-gray-600 dark:text-gray-300">
            <span className="flex-1">Results per search</span>
            <input type="number" min={1} max={50} value={cfg.proResultsPerSearch} onChange={(e) => patch({ proResultsPerSearch: numOr(e.target.value, 50, 1, 50) })} className={inputCls} />
          </div>
        </div>
      </div>
      <div className="mt-4 p-3 rounded-lg bg-gray-50 dark:bg-gray-900 border border-gray-200 dark:border-gray-700 space-y-2.5">
        <div className="grid md:grid-cols-2 gap-3">
          <label className="block text-xs text-gray-600 dark:text-gray-300">
            <span className="block mb-1 font-semibold">Which key serves searches</span>
            <select value={['admin', 'user'].includes(cfg.apiSource) ? cfg.apiSource : 'auto'} onChange={(e) => patch({ apiSource: e.target.value })}
              className="w-full px-3 py-2 bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-700 rounded-lg text-sm focus:outline-none focus:border-green-500">
              <option value="auto">Auto — site quota first, own key after</option>
              <option value="admin">Site keys only (ignore user keys)</option>
              <option value="user">Own key only (required)</option>
            </select>
          </label>
          <label className="flex items-center gap-2 text-xs font-bold text-gray-700 dark:text-gray-300 cursor-pointer">
            <input type="checkbox" checked={cfg.apiPanelEnabled !== false} onChange={(e) => patch({ apiPanelEnabled: e.target.checked })} className="accent-green-500" />
            In-tool API manager visible
          </label>
        </div>
        <div className="grid md:grid-cols-2 gap-3">
          <div className="p-2.5 rounded-lg bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-700 space-y-1.5">
            <p className="text-[11px] font-bold text-gray-700 dark:text-gray-300">Free plan</p>
            <label className="flex items-center gap-2 text-[11px] text-gray-600 dark:text-gray-300 cursor-pointer">
              <input type="checkbox" checked={cfg.byoFree === true} onChange={(e) => patch({ byoFree: e.target.checked })} className="accent-green-500" />
              Own-key system (popup + panel)
            </label>
            <label className="flex items-center gap-2 text-[11px] text-gray-600 dark:text-gray-300 cursor-pointer">
              <input type="checkbox" checked={cfg.contributorFree !== false} onChange={(e) => patch({ contributorFree: e.target.checked })} className="accent-green-500" />
              Contributor search allowed
            </label>
          </div>
          <div className="p-2.5 rounded-lg bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-700 space-y-1.5">
            <p className="text-[11px] font-bold text-gray-700 dark:text-gray-300">Paid plans</p>
            <label className="flex items-center gap-2 text-[11px] text-gray-600 dark:text-gray-300 cursor-pointer">
              <input type="checkbox" checked={cfg.byoPro !== false} onChange={(e) => patch({ byoPro: e.target.checked })} className="accent-green-500" />
              Own-key system (popup + panel)
            </label>
            <label className="flex items-center gap-2 text-[11px] text-gray-600 dark:text-gray-300 cursor-pointer">
              <input type="checkbox" checked={cfg.contributorPro !== false} onChange={(e) => patch({ contributorPro: e.target.checked })} className="accent-green-500" />
              Contributor search allowed
            </label>
          </div>
        </div>
        <label className="flex items-center gap-2 text-xs font-bold text-gray-700 dark:text-gray-300 cursor-pointer">
          <input type="checkbox" checked={cfg.byoEnabled !== false} onChange={(e) => patch({ byoEnabled: e.target.checked })} className="accent-green-500" />
          Quota popup enabled (master switch for the add-key popup)
        </label>
        <div className="grid md:grid-cols-2 gap-3">
          <label className="block text-xs text-gray-600 dark:text-gray-300">
            <span className="block mb-1 font-semibold">Popup title</span>
            <input type="text" value={cfg.byoTitle} onChange={(e) => patch({ byoTitle: e.target.value })} className={textCls} />
          </label>
          <label className="block text-xs text-gray-600 dark:text-gray-300">
            <span className="block mb-1 font-semibold">Popup message</span>
            <textarea value={cfg.byoMessage} onChange={(e) => patch({ byoMessage: e.target.value })} rows={3} className={`${textCls} resize-y`} />
          </label>
        </div>
        <label className="block text-xs text-gray-600 dark:text-gray-300">
          <span className="block mb-1 font-semibold">Guide button URL (optional — hidden when empty)</span>
          <input type="text" value={cfg.byoGuideUrl || ''} onChange={(e) => patch({ byoGuideUrl: e.target.value })} placeholder="https://…" className={textCls} />
        </label>
      </div>
    </div>
  );
}

function SmallBtn({ children, onClick, disabled, tone = 'default' }) {
  const tones = {
    default: 'border-gray-200 dark:border-gray-700 hover:border-green-500 hover:text-green-500',
    danger: 'border-gray-200 dark:border-gray-700 hover:border-red-500 hover:text-red-500',
    primary: 'bg-green-500 hover:bg-green-600 text-white border-green-500',
  };
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className={`px-2.5 py-1.5 rounded-lg border text-[11px] font-bold transition-all flex items-center gap-1 disabled:opacity-40 ${tones[tone] || tones.default}`}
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
    <div className="rounded-xl bg-white dark:bg-gray-800/50 border border-gray-200 dark:border-gray-700 p-5">
      <h2 className="text-base font-bold mb-1 flex items-center gap-2">
        <Key size={14} className="text-green-500" /> Adobe Tracker — site API pool
      </h2>
      <p className="text-xs text-gray-500 dark:text-gray-400 mb-4">
        Add one or more tracker API keys. Requests rotate with automatic failover — a dead key is
        skipped. Keys live in the admin-only <code>app_config</code> doc, never in public settings.
        Saved immediately (no Save-settings click needed).
      </p>
      {err && <p className="text-[11px] text-red-500 bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-900/40 rounded-lg px-2.5 py-1.5 mb-3">{err}</p>}
      {keys === null ? (
        <p className="text-xs text-gray-400 py-4 text-center">Loading pool…</p>
      ) : (
        <div className="space-y-2">
          {(keys || []).map((k) => {
            const tr = testResult[k.id];
            return (
              <div key={k.id} className="p-2.5 rounded-lg bg-gray-50 dark:bg-gray-900 border border-gray-200 dark:border-gray-700">
                <div className="flex flex-wrap items-center gap-2">
                  <input
                    type="text"
                    value={k.label}
                    onChange={(e) => setKeys((keys || []).map((x) => (x.id === k.id ? { ...x, label: e.target.value } : x)))}
                    onBlur={() => persist(keys)}
                    placeholder="Label (e.g. Main)"
                    className="w-28 px-2 py-1.5 bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-lg text-xs focus:outline-none focus:border-green-500"
                  />
                  <input
                    type="password"
                    value={k.key}
                    onChange={(e) => setKeys((keys || []).map((x) => (x.id === k.id ? { ...x, key: e.target.value } : x)))}
                    onBlur={() => persist(keys)}
                    placeholder="Paste key…"
                    className="flex-1 min-w-[140px] px-2 py-1.5 bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-lg text-xs font-mono focus:outline-none focus:border-green-500"
                  />
                  <label className="flex items-center gap-1 text-[11px] text-gray-600 dark:text-gray-300 cursor-pointer">
                    <input type="checkbox" checked={k.active !== false} onChange={(e) => update(k.id, { active: e.target.checked })} className="accent-green-500" />
                    Active
                  </label>
                  <SmallBtn onClick={() => test(k.id, k.key)} disabled={testing === k.id || !k.key}>
                    {testing === k.id ? <Loader2 size={11} className="animate-spin" /> : <Check size={11} />} Test
                  </SmallBtn>
                  <SmallBtn onClick={() => remove(k.id)} tone="danger"><Trash2 size={11} /></SmallBtn>
                </div>
                {tr && (
                  <p className={`text-[11px] mt-1.5 font-semibold ${tr.ok ? 'text-green-600 dark:text-green-400' : 'text-red-500'}`}>
                    {tr.ok ? `✓ Connected — ${tr.label}` : `✗ ${tr.label}`}
                  </p>
                )}
                {k.key && !tr && (
                  <p className="text-[10px] text-gray-400 mt-1 font-mono">{maskKey(k.key)}</p>
                )}
              </div>
            );
          })}
          <SmallBtn onClick={() => setKeys([...(keys || []), newPoolKey()])}><Plus size={11} /> Add key</SmallBtn>
          {saving && <p className="text-[11px] text-gray-400">Saving…</p>}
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
    <div className="rounded-xl bg-white dark:bg-gray-800/50 border border-gray-200 dark:border-gray-700 p-5">
      <h2 className="text-base font-bold mb-1 flex items-center gap-2">
        <Users size={14} className="text-green-500" /> User-submitted API keys
      </h2>
      <p className="text-xs text-gray-500 dark:text-gray-400 mb-4">
        Every key users add inside the tracker is stored on their own account and listed here for
        oversight — email, key, added date and all-time search count.
      </p>
      {!rows && (
        <SmallBtn onClick={load} disabled={loading}>
          {loading ? <Loader2 size={11} className="animate-spin" /> : <Users size={11} />} {loading ? 'Loading…' : 'Load list'}
        </SmallBtn>
      )}
      {err && <p className="text-[11px] text-red-500 mt-2">{err}</p>}
      {rows && (
        <>
          <p className="text-[11px] text-gray-400 mb-2">{rows.length} user(s) with a saved key. <button onClick={load} className="text-green-600 dark:text-green-400 font-bold hover:underline">Reload</button></p>
          {rows.length === 0 ? (
            <p className="text-xs text-gray-400 py-3 text-center">No user keys yet.</p>
          ) : (
            <div className="space-y-1.5 max-h-72 overflow-y-auto">
              {rows.map((r) => (
                <div key={r.uid} className="flex flex-wrap items-center gap-2 px-2.5 py-2 rounded-lg bg-gray-50 dark:bg-gray-900 border border-gray-200 dark:border-gray-700 text-xs">
                  <span className="font-semibold text-gray-700 dark:text-gray-200 truncate max-w-[180px]">{r.email || r.uid.slice(0, 8)}</span>
                  <code className="font-mono text-[11px] text-gray-500 dark:text-gray-400">
                    {revealed[r.uid] ? r.key : maskKey(r.key)}
                  </code>
                  <button onClick={() => setRevealed((p) => ({ ...p, [r.uid]: !p[r.uid] }))} className="p-1 rounded text-gray-400 hover:text-green-500" title="Reveal / hide">
                    <Eye size={12} />
                  </button>
                  <button onClick={() => copy(r.key)} className="p-1 rounded text-gray-400 hover:text-green-500" title="Copy">
                    <Copy size={12} />
                  </button>
                  <span className="ml-auto text-[10px] text-gray-400">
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
