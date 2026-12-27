import React from 'react';
import {
  Wrench, Sparkles, Coins, Crown, Save, Loader2, RefreshCw, ImageMinus, LayoutGrid, Palette, Hash, FileSymlink, FileText, Lock, Upload, Infinity as InfinityIcon, Wand2, SquareStack, Star, ArrowUp, ArrowDown, BadgeCheck, Grid3x3, Dices, TrendingUp, FileImage, PenTool, Blend, Waves,
  Layers, Flame, Heart, Zap, Newspaper, Tags, Scissors, Shapes, Badge, Tv, Lightbulb, Image as ImageIcon, Sun, ChevronDown,
  Aperture, Box, Clapperboard, FileStack, Film, Grid2x2, Map as MapIcon, Video as VideoIcon, Drama,
} from 'lucide-react';
import { TOOL_META, DEFAULT_TOOLS, TOOL_KEYS, TOOLS_WITH_UPLOAD_LIMIT, sortedToolKeys, getToolSection, getToolOrder, NAV_GROUPS, STOCK_BUILDER_SUBTOOLS, getStockBuilderSubTools } from '../../services/userService';
import { useToast } from '../../contexts/ToastContext';
import { listNavOthersTools, saveNavOthersTool, deleteNavOthersTool, seedDefaultOthersTools, planNavOthersSync } from '../../services/navOthersToolsService';
import NavOthersToolsTab from './NavOthersToolsTab';
import { ADMIN_THEMES, ADMIN_DISABLED_BTN } from './adminTheme';
import AdminSectionHeader from './AdminSectionHeader';

const theme = ADMIN_THEMES.ai;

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
  epsToJpg: FileImage,
  svgVectorizer: PenTool,
  iconBuilder: Star,
  vectorizerPro: Shapes,
  keywordTool: Tags,
  backgroundMaker: Layers,
  knitStudio: Grid2x2,
  creativeStudio: Aperture,
  studio3d: Box,
  animationStudio: Clapperboard,
  mapCreator: MapIcon,
  videoUpscaler: Film,
  imageToPsd: FileStack,
  pdfTools: FileText,
  videoMaker: VideoIcon,
  cartoonStory: Drama,
};

// Icons for the Stock Builder sub-tools (same glyphs as the hub's tab
// strip, so the admin list and the hub agree at a glance). Keys must
// match STOCK_BUILDER_SUBTOOLS ids — tests pin that.
const SUBTOOL_ICONS = {
  seasonal: Sparkles,
  lowpoly: Grid3x3,
  lineart: PenTool,
  papercut: Layers,
  sunburst: Sun,
  shapes: Shapes,
  brush: PenTool,
  mesh: Blend,
  texture: Layers,
  patternpro: Grid3x3,
  elements: Sparkles,
  templates: LayoutGrid,
  scenes: ImageIcon,
  waves: Waves,
  neon: Zap,
  neonfx: Sparkles,
  orbit: Layers,
  flarefx: Sun,
  poster: Layers,
  dark: Flame,
  frame: Grid3x3,
  letter: Tags,
  bubble: Newspaper,
  paper: Scissors,
  pattern: Shapes,
  badge: Badge,
  star: Star,
  heart: Heart,
  sticky: SquareStack,
  stagefx: Tv,
  spotlight: Lightbulb,
  halftone: ImageIcon,
  lightflare: Sun,
};

const ACCESS_TONES = {
  free:     'bg-[#F0FDF4]  text-[#15803D]  border-[#BBF7D0]  dark:bg-green-900/20  dark:text-green-300  dark:border-green-800/60',
  premium:  'bg-[#FFFBEB]  text-[#B45309]  border-[#FDE68A]  dark:bg-amber-900/20  dark:text-amber-300  dark:border-amber-800/60',
  disabled: 'bg-[#F1F5F2]  text-[#64748B]   border-[#E6EBE8]   dark:bg-white/5   dark:text-gray-400    dark:border-[#1E3327]',
};

/**
 * Admin tab — controls per-tool gating and the daily/monthly credit
 * reset policy. All values are kept in `settingsDraft` so the page's
 * existing "Save settings" button persists them in one shot.
 */
export default function ToolsConfigTab({ settingsDraft, setSettingsDraft, onSave, saving, filter = 'all' }) {
  const tools = { ...DEFAULT_TOOLS, ...(settingsDraft.tools || {}) };
  const [previewAsUser, setPreviewAsUser] = React.useState(false);
  // Stock Builder sub-tools section: collapsed by default so the Tools
  // page stays tidy; the header shows the on/off counts at a glance.
  const [stockSubOpen, setStockSubOpen] = React.useState(false);
  // Resolved sub-tool list (admin order, defaults for anything missing)
  // and the raw saved map (the rename inputs show the raw value so
  // clearing a field leaves it empty — the resolver falls back to the
  // default label on read). Preview-as-user hides disabled sub-tools,
  // exactly like the top-level list hides disabled tools.
  const subResolved = getStockBuilderSubTools(settingsDraft);
  const subVisible = previewAsUser ? subResolved.filter((t) => t.enabled) : subResolved;
  const rawSubTools = (() => {
    const sb = tools.stockBuilder || {};
    const raw = sb.subTools;
    return raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {};
  })();
  const subOnCount = subResolved.filter((t) => t.enabled).length;
  const subOffCount = subResolved.length - subOnCount;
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
    if (patch && patch.order !== undefined) dirtyOrderRef.current.add(key);
    setSettingsDraft({
      ...settingsDraft,
      tools: { ...tools, [key]: { ...tools[key], ...patch } },
    });
  }

  // Icon names for the header dropdown's Others box (Topbar maps these
  // strings to lucide icons). Needed when the sync below creates a
  // navOthersTools doc for a tool moved into the Others box.
  const ICON_NAMES = {
    generator: 'Sparkles', bgRemover: 'ImageMinus', converter: 'FileSymlink',
    bento: 'LayoutGrid', palette: 'Palette', ascii: 'Hash',
    stockBuilder: 'SquareStack', promptGenerator: 'Wand2',
    aiLabelRemover: 'BadgeCheck', ditherStudio: 'Grid3x3',
    halftoneStudio: 'Dices', flowAiPro: 'Crown', adobeTracker: 'TrendingUp',
    epsToJpg: 'FileImage', vectorizerPro: 'Shapes', iconBuilder: 'Star', svgVectorizer: 'PenTool',
    keywordTool: 'Tags', backgroundMaker: 'Layers', knitStudio: 'Grid2x2', creativeStudio: 'Aperture', studio3d: 'Box', animationStudio: 'Clapperboard', mapCreator: 'Map', videoUpscaler: 'Film', imageToPsd: 'FileStack', pdfTools: 'FileText', videoMaker: 'Video', cartoonStory: 'Drama',
  };

  // Order values the admin changed in this draft. Only these keys get
  // an order write into the navOthersTools doc on Save — an unrelated
  // save must never silently reorder the header box (doc order and
  // settings order live on different scales).
  const dirtyOrderRef = React.useRef(new Set());
  const toast = useToast();
  const [syncing, setSyncing] = React.useState(false);

  // Reconcile the header dropdown's Others box (Firestore
  // navOthersTools collection, or Topbar's OTHERS_FALLBACK when the
  // collection is empty) with the placement just saved in
  // settings.tools. The sidebar rail already reads getToolSection, so
  // after this both surfaces agree. Membership is reconciled on every
  // save (idempotent); order only for keys reordered in this draft.
  async function syncNavOthersPlacement() {
    const sections = {};
    const orders = {};
    for (const key of TOOL_KEYS) {
      // Header Others box: every non-Main group counts as 'others'.
      sections[key] = getToolSection(settingsDraft, key) === 'main' ? 'main' : 'others';
      orders[key] = getToolOrder(settingsDraft, key);
    }
    const docs = await listNavOthersTools();
    const docByKey = {};
    for (const d of docs) docByKey[d.key || d.id] = { order: Number(d.order) || 0 };
    const plan = planNavOthersSync({
      sections, orders, docByKey,
      dirtyOrderKeys: [...dirtyOrderRef.current],
    });
    if (plan.seedFirst) await seedDefaultOthersTools();
    for (const key of plan.remove) await deleteNavOthersTool(key);
    for (const { key, order } of plan.create) {
      const meta = TOOL_META[key] || { label: key, route: `/tools/${key}` };
      const cfg = { ...DEFAULT_TOOLS[key], ...tools[key] };
      await saveNavOthersTool(key, {
        key, label: meta.label, to: meta.route,
        icon: ICON_NAMES[key] || 'FileSymlink', order,
        enabled: cfg.enabled !== false,
      });
    }
    for (const { key, order } of plan.updateOrder) {
      await saveNavOthersTool(key, { key, order });
    }
    dirtyOrderRef.current = new Set();
  }

  // Save first, sync second (PLAN14 fix 4): `onSave` writes settings and
  // fires the "Settings saved." toast, so it must run BEFORE the
  // placement sync (a chain of sequential Firestore writes that took
  // seconds and delayed the toast). `onSave` never throws
  // (`doSaveSettings` catches internally), so the sync still runs.
  async function handleSave() {
    setSyncing(true);
    try {
      await onSave();
      try {
        await syncNavOthersPlacement();
      } catch (e) {
        toast.error(e?.message || 'Others-box placement sync failed — settings were still saved. Save again to retry.');
      }
    } finally {
      setSyncing(false);
    }
  }

  // Move a tool one step up/down. The whole list is renumbered 10, 20,
  // 30… in the new order so every tool has a unique explicit order —
  // swapping two raw values did nothing when tools shared a number or
  // when one still used its default, which is why rows wouldn't move.
  function swapOrder(a, b) {
    const keys = sortedToolKeys(settingsDraft).slice();
    const ia = keys.indexOf(a), ib = keys.indexOf(b);
    if (ia < 0 || ib < 0) return;
    keys[ia] = b; keys[ib] = a;
    const cur = settingsDraft.tools || {};
    const next = { ...cur };
    keys.forEach((k, i) => {
      const order = (i + 1) * 10;
      if (Number(cur[k]?.order) !== order) dirtyOrderRef.current.add(k);
      next[k] = { ...(cur[k] || {}), order };
    });
    setSettingsDraft({ ...settingsDraft, tools: next });
  }

  // Stock Builder sub-tool edits. They ride the same draft / "Save
  // settings" flow as every other tool: patchTool merges into
  // tools.stockBuilder, so enabled / requireLogin / order / section are
  // preserved and nothing is saved until the admin hits Save.
  function patchSubTool(id, patch) {
    const subTools = { ...(rawSubTools || {}) };
    subTools[id] = { ...subTools[id], ...patch };
    patchTool('stockBuilder', { subTools });
  }

  // Swap the explicit `order` values of two adjacent sub-tools. One
  // setSettingsDraft call (like swapOrder) so the two writes cannot
  // clobber each other through the stale `tools` closure.
  function swapSubToolOrder(a, b) {
    const resolved = getStockBuilderSubTools(settingsDraft);
    const orderOf = (id) => {
      const found = resolved.find((t) => t.id === id);
      return found ? found.order : 0;
    };
    const oa = orderOf(a);
    const ob = orderOf(b);
    const subTools = { ...(rawSubTools || {}) };
    subTools[a] = { ...subTools[a], order: ob };
    subTools[b] = { ...subTools[b], order: oa };
    patchTool('stockBuilder', { subTools });
  }

  return (
    <div className="space-y-5">
      <div className={`flex items-center gap-2 px-4 py-2.5 rounded-xl ${theme.hero} font-mono text-xs`}>
        <span className="flex gap-1.5 shrink-0">
          <span className="w-2.5 h-2.5 rounded-full bg-red-400/80" />
          <span className="w-2.5 h-2.5 rounded-full bg-amber-400/80" />
          <span className="w-2.5 h-2.5 rounded-full bg-green-400/80" />
        </span>
        <span className="truncate">csvtree.pro.bd/tools — console</span>
        <span className="ml-auto shrink-0 text-[#C7DDD0]">{sortedKeys.length} tools</span>
      </div>
      <div className={`${theme.card} p-5`}>
        <AdminSectionHeader theme={theme} icon={Wrench} title="Tool gating" />
        <p className="text-xs text-[#64748B] dark:text-gray-400 mb-4">
          Decide who gets each tool, how many credits a successful run costs, <em>where</em> it appears in the
          site navigation and whether it&apos;s highlighted as featured. <em>Group</em> puts the tool in a sidebar group (Main Tools, AI Tools, Design Studio, Convert &amp; Clean, Research, More Tools);
          any group other than Main also lists it in the header&apos;s Others box on Save. Use <em>Position</em> (or the ▲ / ▼ arrows)
          to control which tools sit on top and which sink to the bottom — every menu reads this ordering. Changes
          apply live the moment you hit <em>Save settings</em>. Every tool requires login by default — flip the{' '}
          <em>Login</em> chip to <em>Public</em> if you want a tool reachable without signing in. Disabling a tool
          hides it from the Tools dropdown for everyone except the admin (you).
        </p>

        <div className="flex items-center gap-2 mb-4">
          <button onClick={() => setPreviewAsUser(!previewAsUser)} className={`px-3 py-1.5 rounded-[12px] text-xs font-bold uppercase tracking-wider border transition-colors ${previewAsUser ? 'bg-[#6D28D9] text-white border-[#6D28D9]' : 'bg-white dark:bg-[#101F17] text-[#64748B] dark:text-gray-400 border-[#E6EBE8] dark:border-[#1E3327] hover:border-[#86EFAC]'}`}>
            {previewAsUser ? 'Preview: User view' : 'Preview: Admin view'}
          </button>
          <span className="text-[11px] text-[#64748B] dark:text-gray-400">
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
            // "File ext" dropdown on the generator results header. Default
            // ON (DEFAULT_TOOLS.generator) — only an explicit false hides it.
            const fileExtDropdownEnabled = cfg.fileExtDropdownEnabled !== false;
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
                className={`${theme.inner} p-3 grid grid-cols-[auto_1fr] sm:grid-cols-[auto_1fr_auto_auto] gap-3 items-center`}
              >
                <div className="w-9 h-9 rounded-[12px] bg-gradient-to-br from-[#CCFBF1] to-[#99F6E4] text-[#0F766E] dark:from-teal-900/40 dark:to-teal-800/40 dark:text-teal-300 flex items-center justify-center shadow-sm shrink-0">
                  <Icon size={15} />
                </div>
                <div className="min-w-0">
                  <p className="text-sm font-bold font-display text-[#0B1F14] dark:text-gray-100 flex items-center gap-1.5 flex-wrap">
                    {meta.label}
                    <span className={`text-[9px] px-1.5 py-0.5 rounded border font-bold uppercase tracking-wider ${ACCESS_TONES[access] || ACCESS_TONES.free}`}>
                      {access}
                    </span>
                    {requireLogin && (
                      <span className="text-[9px] px-1.5 py-0.5 rounded bg-[#DBEAFE] dark:bg-blue-900/30 text-[#1D4ED8] dark:text-blue-300 font-bold uppercase tracking-wider inline-flex items-center gap-0.5">
                        <Lock size={9} /> login
                      </span>
                    )}
                    {!enabled && (
                      <span className="text-[9px] px-1.5 py-0.5 rounded bg-[#FEE2E2] dark:bg-red-900/30 text-[#B91C1C] dark:text-red-300 font-bold uppercase tracking-wider">
                        off
                      </span>
                    )}
                  </p>
                  <p className="text-[11px] font-mono text-[#64748B] dark:text-gray-400 bg-[#F1F5F2] dark:bg-white/5 px-1.5 py-0.5 rounded-md truncate inline-block">{meta.route}</p>
                </div>

                <div className="col-span-2 sm:col-span-1 flex items-center gap-1">
                  {['free', 'premium', 'disabled'].map((opt) => (
                    <button
                      key={opt}
                      type="button"
                      onClick={() => patchTool(key, { accessLevel: opt })}
                      className={`px-2.5 py-1.5 rounded-[12px] text-[10px] font-bold uppercase tracking-wider transition-all border ${
                        access === opt
                          ? ACCESS_TONES[opt]
                          : 'bg-white dark:bg-[#0F1F16] text-[#64748B] dark:text-gray-400 border-[#E6EBE8] dark:border-[#1E3327] hover:border-[#86EFAC]'
                      }`}
                    >
                      {opt}
                    </button>
                  ))}
                </div>

                <div className="col-span-2 sm:col-span-1 flex items-center gap-2 flex-wrap">
                  <label className="text-[10px] font-bold uppercase tracking-wider text-[#64748B] dark:text-gray-400 flex items-center gap-1">
                    <Coins size={10} /> Cost
                  </label>
                  <input
                    type="number"
                    min={0}
                    step={1}
                    value={cost}
                    onChange={(e) => patchTool(key, { cost: Math.max(0, Number(e.target.value) || 0) })}
                    className={`w-20 px-2 py-1.5 bg-white dark:bg-[#0F1F16] border border-[#E6EBE8] dark:border-[#1E3327] rounded-[12px] text-xs tabular-nums text-[#0B1F14] dark:text-gray-100 placeholder-[#94A3B8] focus:outline-none ${theme.focus} transition-all`}
                  />
                  <button
                    type="button"
                    onClick={() => patchTool(key, { requireLogin: !requireLogin })}
                    title={requireLogin ? 'Login required (click to make tool public)' : 'Tool is public (click to require login)'}
                    className={`px-2 py-1 rounded-md text-[9px] font-bold uppercase tracking-wider border transition-all inline-flex items-center gap-1 ${
                      requireLogin
                        ? 'bg-[#DBEAFE] text-[#1D4ED8] border-[#BFDBFE] dark:bg-blue-900/20 dark:text-blue-300 dark:border-blue-800/60'
                        : 'bg-white text-[#64748B] border-[#E6EBE8] dark:bg-[#0F1F16] dark:text-gray-400 dark:border-[#1E3327]'
                    }`}
                  >
                    <Lock size={9} /> {requireLogin ? 'login' : 'public'}
                  </button>
                  <button
                    type="button"
                    onClick={() => patchTool(key, { enabled: !enabled })}
                    title={enabled ? 'Turn tool off (hides it from non-admin users)' : 'Turn tool back on'}
                    className={`w-10 h-5 rounded-full flex items-center transition-colors ${enabled ? `${theme.toggleOn} justify-end` : 'bg-[#DDE6DF] dark:bg-gray-700 justify-start'}`}
                  >
                    <span className="block w-4 h-4 rounded-full bg-white shadow mx-0.5" />
                  </button>
                </div>

                <div className="col-span-2 sm:col-span-4 flex items-center gap-2 flex-wrap pt-2 mt-1 border-t border-[#E6EBE8] dark:border-[#1E3327]">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-[#64748B] dark:text-gray-400 flex items-center gap-1">
                    <ArrowUp size={10} /> Position
                  </span>
                  <button
                    type="button"
                    onClick={() => rank > 1 && swapOrder(key, sortedKeys[rank - 2])}
                    disabled={rank <= 1}
                    title="Move up in menus"
                    className={`p-1.5 rounded-md border border-[#E6EBE8] dark:border-[#1E3327] bg-white dark:bg-[#0F1F16] text-[#64748B] dark:text-gray-400 hover:text-[#15803D] hover:border-[#86EFAC] ${ADMIN_DISABLED_BTN} transition-colors`}
                  >
                    <ArrowUp size={11} />
                  </button>
                  <button
                    type="button"
                    onClick={() => rank < sortedKeys.length && swapOrder(key, sortedKeys[rank])}
                    disabled={rank >= sortedKeys.length}
                    title="Move down in menus"
                    className={`p-1.5 rounded-md border border-[#E6EBE8] dark:border-[#1E3327] bg-white dark:bg-[#0F1F16] text-[#64748B] dark:text-gray-400 hover:text-[#15803D] hover:border-[#86EFAC] ${ADMIN_DISABLED_BTN} transition-colors`}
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
                    className={`w-16 px-2 py-1.5 bg-white dark:bg-[#0F1F16] border border-[#E6EBE8] dark:border-[#1E3327] rounded-[12px] text-xs tabular-nums text-[#0B1F14] dark:text-gray-100 placeholder-[#94A3B8] focus:outline-none ${theme.focus} transition-all`}
                  />
                  <span className="text-[10px] text-[#64748B] dark:text-gray-400">
                    #{rank} in menus
                  </span>
                  <span className="mx-1 h-4 w-px bg-[#E6EBE8] dark:bg-[#1E3327]" />
                  <button
                    type="button"
                    onClick={() => patchTool(key, { featured: !featured })}
                    title={featured ? 'Remove highlight' : 'Highlight this tool as featured'}
                    className={`inline-flex items-center gap-1 px-2 py-1 rounded-md text-[9px] font-bold uppercase tracking-wider border transition-all ${
                      featured
                        ? 'bg-[#FFFBEB] text-[#B45309] border-[#FDE68A] dark:bg-amber-900/20 dark:text-amber-300 dark:border-amber-800/60'
                        : 'bg-white text-[#64748B] border-[#E6EBE8] dark:bg-[#0F1F16] dark:text-gray-400 dark:border-[#1E3327] hover:border-[#FDE68A]'
                    }`}
                  >
                    <Star size={9} className={featured ? 'fill-current' : ''} /> Highlight
                  </button>
                  <span className="mx-1 h-4 w-px bg-[#E6EBE8] dark:bg-[#1E3327]" />
                  <label className="text-[10px] font-bold uppercase tracking-wider text-[#64748B] dark:text-gray-400 flex items-center gap-1">
                    Group
                  </label>
                  <select
                    value={getToolSection(settingsDraft, key)}
                    onChange={(e) => patchTool(key, { section: e.target.value })}
                    className={`px-2 py-1.5 bg-white dark:bg-[#0F1F16] border border-[#E6EBE8] dark:border-[#1E3327] rounded-[12px] text-[10px] font-bold uppercase tracking-wider text-[#0B1F14] dark:text-gray-100 focus:outline-none ${theme.focus} transition-all`}
                  >
                    {NAV_GROUPS.map((g) => <option key={g.id} value={g.id}>{g.label}</option>)}
                  </select>
                </div>

                {key === 'stockBuilder' && (
                  <div className="col-span-2 sm:col-span-4 pt-2 mt-1 border-t border-[#E6EBE8] dark:border-[#1E3327]">
                    <button
                      type="button"
                      onClick={() => setStockSubOpen(!stockSubOpen)}
                      aria-expanded={stockSubOpen}
                      title={stockSubOpen ? 'Hide the sub-tools' : 'Show the sub-tools — turn each on/off, rename it, or move it'}
                      className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-[#64748B] dark:text-gray-400 hover:text-[#15803D] transition-colors"
                    >
                      <SquareStack size={10} /> Stock Builder sub-tools
                      <span className="normal-case font-mono tracking-normal">
                        {subOnCount} on · {subOffCount} off
                      </span>
                      <ChevronDown size={11} className={`transition-transform ${stockSubOpen ? 'rotate-180' : ''}`} />
                    </button>
                    {stockSubOpen && (
                      <div className="grid gap-2 mt-2">
                        {subVisible.length === 0 && (
                          <p className="text-[11px] text-[#64748B] dark:text-gray-400">
                            No sub-tools visible to users — every sub-tool is turned off.
                          </p>
                        )}
                        {subVisible.map((sub, subRank) => {
                          const SubIcon = SUBTOOL_ICONS[sub.id] || Wrench;
                          const rawLabel = rawSubTools[sub.id]?.label;
                          const defaultLabel = (STOCK_BUILDER_SUBTOOLS.find((d) => d.id === sub.id) || {}).label || sub.label;
                          return (
                            <div
                              key={sub.id}
                              className="flex items-center gap-2 flex-wrap p-2 rounded-[12px] bg-white dark:bg-[#0F1F16] border border-[#E6EBE8] dark:border-[#1E3327]"
                            >
                              <div className="w-7 h-7 rounded-[10px] bg-gradient-to-br from-[#CCFBF1] to-[#99F6E4] text-[#0F766E] dark:from-teal-900/40 dark:to-teal-800/40 dark:text-teal-300 flex items-center justify-center shrink-0">
                                <SubIcon size={12} />
                              </div>
                              <input
                                type="text"
                                value={typeof rawLabel === 'string' ? rawLabel : ''}
                                placeholder={defaultLabel}
                                title={`Display name for ${sub.id} — shown in the Stock Builder tab strip. Leave blank for the default (“${defaultLabel}”).`}
                                onChange={(e) => patchSubTool(sub.id, { label: e.target.value })}
                                className={`min-w-[140px] flex-1 px-2 py-1.5 bg-white dark:bg-[#0F1F16] border border-[#E6EBE8] dark:border-[#1E3327] rounded-[12px] text-xs font-bold text-[#0B1F14] dark:text-gray-100 placeholder-[#94A3B8] focus:outline-none ${theme.focus} transition-all`}
                              />
                              <span className="text-[10px] font-mono text-[#94A3B8] dark:text-gray-500">{sub.id}</span>
                              {!sub.enabled && (
                                <span className="text-[9px] px-1.5 py-0.5 rounded bg-[#FEE2E2] dark:bg-red-900/30 text-[#B91C1C] dark:text-red-300 font-bold uppercase tracking-wider">
                                  off
                                </span>
                              )}
                              <span className="text-[10px] text-[#64748B] dark:text-gray-400">#{subRank + 1}</span>
                              <button
                                type="button"
                                onClick={() => subRank > 0 && swapSubToolOrder(sub.id, subVisible[subRank - 1].id)}
                                disabled={subRank <= 0}
                                title="Move up in the Stock Builder tab strip"
                                className={`p-1.5 rounded-md border border-[#E6EBE8] dark:border-[#1E3327] bg-white dark:bg-[#0F1F16] text-[#64748B] dark:text-gray-400 hover:text-[#15803D] hover:border-[#86EFAC] ${ADMIN_DISABLED_BTN} transition-colors`}
                              >
                                <ArrowUp size={11} />
                              </button>
                              <button
                                type="button"
                                onClick={() => subRank < subVisible.length - 1 && swapSubToolOrder(sub.id, subVisible[subRank + 1].id)}
                                disabled={subRank >= subVisible.length - 1}
                                title="Move down in the Stock Builder tab strip"
                                className={`p-1.5 rounded-md border border-[#E6EBE8] dark:border-[#1E3327] bg-white dark:bg-[#0F1F16] text-[#64748B] dark:text-gray-400 hover:text-[#15803D] hover:border-[#86EFAC] ${ADMIN_DISABLED_BTN} transition-colors`}
                              >
                                <ArrowDown size={11} />
                              </button>
                              <button
                                type="button"
                                onClick={() => patchSubTool(sub.id, { enabled: !sub.enabled })}
                                title={sub.enabled ? 'Turn this sub-tool off (hidden from non-admin users)' : 'Turn this sub-tool back on'}
                                className={`w-10 h-5 rounded-full flex items-center transition-colors ${sub.enabled ? `${theme.toggleOn} justify-end` : 'bg-[#DDE6DF] dark:bg-gray-700 justify-start'}`}
                              >
                                <span className="block w-4 h-4 rounded-full bg-white shadow mx-0.5" />
                              </button>
                            </div>
                          );
                        })}
                        <p className="text-[10px] text-[#64748B] dark:text-gray-400 leading-tight">
                          Turning a sub-tool off hides it from the Stock Builder tab strip for everyone except the admin (you still see it marked “off”). Renames change only the tab-strip label — tool ids, files and routes never change. Changes apply live the moment you hit <em>Save settings</em>.
                        </p>
                      </div>
                    )}
                  </div>
                )}

                {supportsUploadLimit && (
                  <div className="col-span-2 sm:col-span-4 flex items-center gap-2 flex-wrap pt-2 mt-1 border-t border-[#E6EBE8] dark:border-[#1E3327]">
                    <label className="text-[10px] font-bold uppercase tracking-wider text-[#64748B] dark:text-gray-400 flex items-center gap-1">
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
                      className={`w-24 px-2 py-1.5 bg-white dark:bg-[#0F1F16] border border-[#E6EBE8] dark:border-[#1E3327] rounded-[12px] text-xs tabular-nums text-[#0B1F14] dark:text-gray-100 placeholder-[#94A3B8] focus:outline-none ${theme.focus} transition-all`}
                    />
                    <button
                      type="button"
                      onClick={() => patchTool(key, { uploadLimit: 0 })}
                      title="Set to unlimited (no cap on queue size)"
                      className={`px-2 py-1 rounded-md text-[9px] font-bold uppercase tracking-wider border transition-all inline-flex items-center gap-1 ${
                        uploadLimitUnlimited
                          ? 'bg-[#EDE9FE] text-[#6D28D9] border-[#DDD6FE] dark:bg-purple-900/20 dark:text-purple-300 dark:border-purple-800/60'
                          : 'bg-white text-[#64748B] border-[#E6EBE8] dark:bg-[#0F1F16] dark:text-gray-400 dark:border-[#1E3327] hover:border-[#DDD6FE]'
                      }`}
                    >
                      <InfinityIcon size={10} /> Unlimited
                    </button>
                    <span className="text-[10px] text-[#64748B] dark:text-gray-400 leading-tight">
                      {uploadLimitUnlimited
                        ? 'No cap — users can queue as many files as they want.'
                        : `Users can queue up to ${uploadLimitRaw} files per batch in this tool.`}
                    </span>
                  </div>
                )}

                {key === 'generator' && (
                  <div className="col-span-2 sm:col-span-4 flex items-center gap-2 flex-wrap pt-2 mt-1 border-t border-[#E6EBE8] dark:border-[#1E3327]">
                    <label className="text-[10px] font-bold uppercase tracking-wider text-[#64748B] dark:text-gray-400 flex items-center gap-1">
                      <FileText size={10} /> File ext dropdown
                    </label>
                    <button
                      type="button"
                      onClick={() => patchTool(key, { fileExtDropdownEnabled: !fileExtDropdownEnabled })}
                      title={fileExtDropdownEnabled ? 'Hide the File ext dropdown from the generator results header' : 'Show the File ext dropdown in the generator results header'}
                      className={`w-10 h-5 rounded-full flex items-center transition-colors ${fileExtDropdownEnabled ? `${theme.toggleOn} justify-end` : 'bg-[#DDE6DF] dark:bg-gray-700 justify-start'}`}
                    >
                      <span className="block w-4 h-4 rounded-full bg-white shadow mx-0.5" />
                    </button>
                    <span className="text-[10px] text-[#64748B] dark:text-gray-400 leading-tight">
                      {fileExtDropdownEnabled
                        ? 'Shows the "File ext" dropdown in the generator results header (renames exported filenames in the CSV).'
                        : 'Hidden — the generator results header shows no File ext dropdown.'}
                    </span>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* Others-box entries that are NOT registry tools (custom links the
          admin added by hand). Registry tools are placed from the Tool
          gating list above — their header-box docs are synced on Save. */}
      <div className={`${theme.card} p-5`}>
        <NavOthersToolsTab />
      </div>

      <div className={`${theme.card} p-5`}>
        <AdminSectionHeader theme={theme} icon={RefreshCw} title="Credit auto-reset" />
        <p className="text-xs text-[#64748B] dark:text-gray-400 mb-4">
          Credit reset is now configured <strong>per plan</strong> in the Pricing tiers tab.
          Each plan has its own reset amount, strategy, and expiry settings. Edit any plan card to configure:
        </p>
        <ul className="text-xs text-[#64748B] dark:text-gray-400 mb-3 space-y-1 ml-4 list-disc">
          <li><strong>Credit reset amount</strong> — how many credits to reset monthly</li>
          <li><strong>Reset strategy</strong> — set to amount or add to balance</li>
          <li><strong>Expiry days</strong> — 0 = never expires, 30 = expires after 30 days</li>
          <li><strong>Renewal required</strong> — show renew button after expiry</li>
        </ul>
      </div>


      <button
        onClick={handleSave}
        disabled={saving || syncing}
        className={`inline-flex items-center gap-1.5 px-5 py-2.5 rounded-[12px] ${theme.primaryBtn} text-xs font-bold uppercase tracking-wider transition-all ${ADMIN_DISABLED_BTN}`}
      >
        {saving || syncing ? <Loader2 size={12} className="animate-spin" /> : <Save size={12} />}
        Save settings
      </button>
    </div>
  );
}
