import React from 'react';
import {
  Wrench, Sparkles, Coins, Crown, Save, Loader2, RefreshCw, ImageMinus, LayoutGrid, Palette, Hash, FileSymlink, Lock, Upload, Infinity as InfinityIcon, Wand2, SquareStack, Star, ArrowUp, ArrowDown, BadgeCheck, Grid3x3, Dices, Eraser, TrendingUp, FileImage,
} from 'lucide-react';
import { TOOL_META, DEFAULT_TOOLS, TOOLS_WITH_UPLOAD_LIMIT, sortedToolKeys } from '../../services/userService';
import ExtensionCreditPolicyCard from './ExtensionCreditPolicyCard';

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
            {previewAsUser ? `${visibleKeys.length} tools visible to users (disabled hidden)` : `${sortedKeys.length} tools total (admin sees all)`}
          </span>
        </div>

        <div className="grid gap-3">
          {(previewAsUser ? visibleKeys : sortedKeys).map((key) => {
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
          Credit reset is now configured <strong>per plan</strong> in the Pricing tiers editor above.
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
        <label className="flex items-center gap-2 text-xs font-bold text-gray-700 dark:text-gray-300 cursor-pointer">
          <input type="checkbox" checked={cfg.byoEnabled !== false} onChange={(e) => patch({ byoEnabled: e.target.checked })} className="accent-green-500" />
          Allow users to add their own Apify API key after quota runs out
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
          <span className="block mb-1 font-semibold">Step-by-step guide (shown in the popup)</span>
          <textarea value={cfg.byoGuide} onChange={(e) => patch({ byoGuide: e.target.value })} rows={4} className={`${textCls} resize-y`} />
        </label>
      </div>
    </div>
  );
}
