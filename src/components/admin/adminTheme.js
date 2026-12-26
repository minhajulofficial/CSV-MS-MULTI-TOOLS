// Admin Panel visual identities — round 10 design (demo-inspired).
//
// ONE green brand for everything primary: the demo brand gradient
// (linear-gradient(135deg,#052E22 0%,#0B5C3A 48%,#22C55E 125%)) drives
// primary buttons, the ACTIVE nav item, the hero band and active
// pills/chips in every group. Group identity now comes from the PASTEL
// TILE color + layout, not from clashing per-group dark themes —
// the round-9 indigo/emerald/slate/amber themes are gone. The dark
// green codebox style survives ONLY for keys/IDs/code.
//
// Every value is a COMPLETE literal Tailwind class string, written out
// in full in each theme entry: Tailwind's JIT scanner only generates
// classes it can see in source, so class names must never be built
// with template interpolation (building a class name from a variable
// would silently produce no CSS). This module lives in src/, so all of these
// literals are scanned.
//
// Rules:
// - Every surface carries a `dark:` variant (darkMode is 'class').
// - Semantic colors stay semantic: green = ok, red = error, amber =
//   warn. Group accents never recolor a status pill or a danger button.
// - Light-mode text: body `#0B1F14`, muted no lighter than `#64748B`.
//   `text-white` appears ONLY on the dark brand gradient / hero /
//   codebox surfaces — never on a light background.
// - Tokens are data only: no React, no Firebase, no behavior.

export const ADMIN_GROUP_KEYS = ['overview', 'money', 'ai', 'tracker', 'content', 'extensions', 'system'];

// Token keys every theme entry MUST provide (checked by tests).
export const THEME_TOKEN_KEYS = [
  'label',
  'tagline',
  'dot',
  'navActive',
  'navBar',
  'pageBg',
  'hero',
  'heroSub',
  'heroChip',
  'iconChip',
  'card',
  'cardStrong',
  'inner',
  'primaryBtn',
  'secondaryBtn',
  'pillActive',
  'pillIdle',
  'focus',
  'toggleOn',
  'accentText',
  'accentBorder',
  'headerTitle',
  'brandGrad',
  'tile',
  'codebox',
  'tableHead',
  'input',
  'statTop',
];

// Shared disabled treatment for admin buttons/inputs (PLAN14 fix 2).
// `disabled:opacity-*` fades text + background together — white text on a
// washed-out gradient reads pale mint on pale mint. A solid muted bg +
// muted text stays readable in both modes; `disabled:bg-none` kills the
// brand gradient image so the solid bg shows, and the `:disabled`
// variants outrank the plain `text-white` / `bg-*` classes. Every admin
// button/input that can be disabled uses this token instead of
// `disabled:opacity-*` (PlanMigrationCard.jsx is the one exception —
// OFF LIMITS for this round, its 3 sites keep `disabled:opacity-40`).
export const ADMIN_DISABLED_BTN = 'disabled:bg-none disabled:bg-[#E2E8F0] dark:disabled:bg-[#1E3327] disabled:text-[#64748B] dark:disabled:text-gray-400 disabled:shadow-none disabled:opacity-100 disabled:cursor-not-allowed';

export const ADMIN_THEMES = {

  // Overview — green pastel tile.
  overview: {
    label: 'Overview',
    tagline: 'Command center — the whole platform at a glance',
    dot: 'bg-[#22C55E]',
    navActive: 'bg-[linear-gradient(135deg,#052E22_0%,#0B5C3A_48%,#22C55E_125%)] text-white shadow-[0_8px_20px_rgba(6,78,59,0.25)]',
    navBar: 'bg-[#22C55E]',
    pageBg: 'bg-[#F4F7F5] dark:bg-[#07130D]',
    hero: 'bg-[linear-gradient(120deg,#052E22_0%,#0A4A33_55%,#116B45_100%)] text-white rounded-[22px]',
    heroSub: 'text-[#C7DDD0]',
    heroChip: 'bg-white/15 text-[#86EFAC]',
    iconChip: 'bg-gradient-to-br from-[#DCFCE7] to-[#BBF7D0] text-[#15803D] dark:from-[#14532D] dark:to-[#166534] dark:text-[#86EFAC]',
    card: 'rounded-[20px] bg-white dark:bg-[#101F17] border border-[#E6EBE8] dark:border-[#1E3327] shadow-sm',
    cardStrong: 'rounded-[20px] bg-white dark:bg-[#101F17] border border-[#E6EBE8] dark:border-[#1E3327] shadow-[0_1px_2px_rgba(11,31,20,0.04),0_12px_32px_rgba(11,31,20,0.06)]',
    inner: 'rounded-[14px] bg-[#F0FDF4] dark:bg-[#0F1F16] border border-[#E6EBE8] dark:border-[#1E3327]',
    primaryBtn: 'bg-[linear-gradient(135deg,#052E22_0%,#0B5C3A_48%,#22C55E_125%)] text-white uppercase text-[12.5px] font-bold tracking-wide rounded-[12px] hover:opacity-90 transition-opacity',
    secondaryBtn: 'border border-[#E6EBE8] dark:border-[#1E3327] bg-white dark:bg-[#101F17] text-[#0B1F14] dark:text-gray-100 hover:bg-[#F8FAF8] dark:hover:bg-[#0F1F16] uppercase text-[12.5px] font-bold tracking-wide rounded-[12px] transition-colors',
    pillActive: 'bg-[linear-gradient(135deg,#052E22_0%,#0B5C3A_48%,#22C55E_125%)] text-white shadow-[0_8px_20px_rgba(6,78,59,0.25)]',
    pillIdle: 'bg-white dark:bg-[#101F17] border border-[#E6EBE8] dark:border-[#1E3327] text-[#0B1F14] dark:text-gray-100 hover:bg-[#F8FAF8] dark:hover:bg-[#0F1F16]',
    focus: 'focus:border-[#86EFAC] focus:ring-4 focus:ring-green-500/20',
    toggleOn: 'bg-[#22C55E]',
    accentText: 'text-[#15803D] dark:text-[#4ADE80]',
    accentBorder: 'border-[#22C55E]',
    headerTitle: 'font-display text-2xl font-bold tracking-tight text-[#0B1F14] dark:text-white',
    brandGrad: 'bg-[linear-gradient(135deg,#052E22_0%,#0B5C3A_48%,#22C55E_125%)]',
    tile: 'bg-gradient-to-br from-[#DCFCE7] to-[#BBF7D0] text-[#15803D] dark:from-[#14532D] dark:to-[#166534] dark:text-[#86EFAC]',
    codebox: 'bg-[#052E22] dark:bg-black text-[#A7F3C7] font-mono rounded-[14px]',
    tableHead: 'bg-[#F8FAF8] dark:bg-[#0F1F16] text-[#94A3B8] dark:text-gray-500 uppercase text-[10.5px] tracking-wider',
    input: 'bg-white dark:bg-[#0F1F16] border border-[#E6EBE8] dark:border-[#1E3327] rounded-[12px] text-[#0B1F14] dark:text-gray-100 placeholder:text-[#94A3B8] focus:border-[#86EFAC] focus:ring-4 focus:ring-green-500/20',
    statTop: 'h-[3px] bg-gradient-to-r from-[#22C55E] to-transparent rounded-t-[20px]',
    // KPI icon chips, cycled in order (green, teal, amber, orange pastels).
    kpiChips: [
      'bg-gradient-to-br from-[#DCFCE7] to-[#BBF7D0] text-[#15803D] dark:from-[#14532D] dark:to-[#166534] dark:text-[#86EFAC]',
      'bg-gradient-to-br from-[#CCFBF1] to-[#99F6E4] text-[#0F766E] dark:from-[#134E4A] dark:to-[#115E59] dark:text-[#99F6E4]',
      'bg-gradient-to-br from-[#FEF3C7] to-[#FDE68A] text-[#B45309] dark:from-[#78350F] dark:to-[#92400E] dark:text-[#FDE68A]',
      'bg-gradient-to-br from-[#FFEDD5] to-[#FED7AA] text-[#C2410C] dark:from-[#7C2D12] dark:to-[#9A3412] dark:text-[#FED7AA]',
    ],
    num: 'tabular-nums font-display',
    mono: false,
  },
  // Users & Money — amber pastel tile.
  money: {
    label: 'Users & Money',
    tagline: 'Ledger — users, payments and pricing, down to the taka',
    dot: 'bg-[#D97706]',
    navActive: 'bg-[linear-gradient(135deg,#052E22_0%,#0B5C3A_48%,#22C55E_125%)] text-white shadow-[0_8px_20px_rgba(6,78,59,0.25)]',
    navBar: 'bg-[#D97706]',
    pageBg: 'bg-[#F4F7F5] dark:bg-[#07130D]',
    hero: 'bg-[linear-gradient(120deg,#052E22_0%,#0A4A33_55%,#116B45_100%)] text-white rounded-[22px]',
    heroSub: 'text-[#C7DDD0]',
    heroChip: 'bg-white/15 text-[#86EFAC]',
    iconChip: 'bg-gradient-to-br from-[#FEF3C7] to-[#FDE68A] text-[#B45309] dark:from-[#78350F] dark:to-[#92400E] dark:text-[#FDE68A]',
    card: 'rounded-[20px] bg-white dark:bg-[#101F17] border border-[#E6EBE8] dark:border-[#1E3327] shadow-sm',
    cardStrong: 'rounded-[20px] bg-white dark:bg-[#101F17] border border-[#E6EBE8] dark:border-[#1E3327] shadow-[0_1px_2px_rgba(11,31,20,0.04),0_12px_32px_rgba(11,31,20,0.06)]',
    inner: 'rounded-[14px] bg-[#F0FDF4] dark:bg-[#0F1F16] border border-[#E6EBE8] dark:border-[#1E3327]',
    primaryBtn: 'bg-[linear-gradient(135deg,#052E22_0%,#0B5C3A_48%,#22C55E_125%)] text-white uppercase text-[12.5px] font-bold tracking-wide rounded-[12px] hover:opacity-90 transition-opacity',
    secondaryBtn: 'border border-[#E6EBE8] dark:border-[#1E3327] bg-white dark:bg-[#101F17] text-[#0B1F14] dark:text-gray-100 hover:bg-[#F8FAF8] dark:hover:bg-[#0F1F16] uppercase text-[12.5px] font-bold tracking-wide rounded-[12px] transition-colors',
    pillActive: 'bg-[linear-gradient(135deg,#052E22_0%,#0B5C3A_48%,#22C55E_125%)] text-white shadow-[0_8px_20px_rgba(6,78,59,0.25)]',
    pillIdle: 'bg-white dark:bg-[#101F17] border border-[#E6EBE8] dark:border-[#1E3327] text-[#0B1F14] dark:text-gray-100 hover:bg-[#F8FAF8] dark:hover:bg-[#0F1F16]',
    focus: 'focus:border-[#86EFAC] focus:ring-4 focus:ring-green-500/20',
    toggleOn: 'bg-[#22C55E]',
    accentText: 'text-[#B45309] dark:text-[#FCD34D]',
    accentBorder: 'border-[#D97706]',
    headerTitle: 'font-display text-2xl font-bold tracking-tight text-[#0B1F14] dark:text-white',
    brandGrad: 'bg-[linear-gradient(135deg,#052E22_0%,#0B5C3A_48%,#22C55E_125%)]',
    tile: 'bg-gradient-to-br from-[#FEF3C7] to-[#FDE68A] text-[#B45309] dark:from-[#78350F] dark:to-[#92400E] dark:text-[#FDE68A]',
    codebox: 'bg-[#052E22] dark:bg-black text-[#A7F3C7] font-mono rounded-[14px]',
    tableHead: 'bg-[#F8FAF8] dark:bg-[#0F1F16] text-[#94A3B8] dark:text-gray-500 uppercase text-[10.5px] tracking-wider',
    input: 'bg-white dark:bg-[#0F1F16] border border-[#E6EBE8] dark:border-[#1E3327] rounded-[12px] text-[#0B1F14] dark:text-gray-100 placeholder:text-[#94A3B8] focus:border-[#86EFAC] focus:ring-4 focus:ring-green-500/20',
    statTop: 'h-[3px] bg-gradient-to-r from-[#22C55E] to-transparent rounded-t-[20px]',
    num: 'tabular-nums font-display',
    mono: false,
  },
  // AI & API — teal pastel tile. Keys/IDs/code use the dark codebox.
  ai: {
    label: 'AI & API',
    tagline: 'Console — providers, keys and pools, wired live',
    dot: 'bg-[#0D9488]',
    navActive: 'bg-[linear-gradient(135deg,#052E22_0%,#0B5C3A_48%,#22C55E_125%)] text-white shadow-[0_8px_20px_rgba(6,78,59,0.25)]',
    navBar: 'bg-[#0D9488]',
    pageBg: 'bg-[#F4F7F5] dark:bg-[#07130D]',
    hero: 'bg-[linear-gradient(120deg,#052E22_0%,#0A4A33_55%,#116B45_100%)] text-white rounded-[22px]',
    heroSub: 'text-[#C7DDD0]',
    heroChip: 'bg-white/15 text-[#86EFAC]',
    iconChip: 'bg-gradient-to-br from-[#CCFBF1] to-[#99F6E4] text-[#0F766E] dark:from-[#134E4A] dark:to-[#115E59] dark:text-[#99F6E4]',
    card: 'rounded-[20px] bg-white dark:bg-[#101F17] border border-[#E6EBE8] dark:border-[#1E3327] shadow-sm',
    cardStrong: 'rounded-[20px] bg-white dark:bg-[#101F17] border border-[#E6EBE8] dark:border-[#1E3327] shadow-[0_1px_2px_rgba(11,31,20,0.04),0_12px_32px_rgba(11,31,20,0.06)]',
    inner: 'rounded-[14px] bg-[#F0FDF4] dark:bg-[#0F1F16] border border-[#E6EBE8] dark:border-[#1E3327]',
    primaryBtn: 'bg-[linear-gradient(135deg,#052E22_0%,#0B5C3A_48%,#22C55E_125%)] text-white uppercase text-[12.5px] font-bold tracking-wide rounded-[12px] hover:opacity-90 transition-opacity',
    secondaryBtn: 'border border-[#E6EBE8] dark:border-[#1E3327] bg-white dark:bg-[#101F17] text-[#0B1F14] dark:text-gray-100 hover:bg-[#F8FAF8] dark:hover:bg-[#0F1F16] uppercase text-[12.5px] font-bold tracking-wide rounded-[12px] transition-colors',
    pillActive: 'bg-[linear-gradient(135deg,#052E22_0%,#0B5C3A_48%,#22C55E_125%)] text-white shadow-[0_8px_20px_rgba(6,78,59,0.25)]',
    pillIdle: 'bg-white dark:bg-[#101F17] border border-[#E6EBE8] dark:border-[#1E3327] text-[#0B1F14] dark:text-gray-100 hover:bg-[#F8FAF8] dark:hover:bg-[#0F1F16]',
    focus: 'focus:border-[#86EFAC] focus:ring-4 focus:ring-green-500/20',
    toggleOn: 'bg-[#22C55E]',
    accentText: 'text-[#0F766E] dark:text-[#5EEAD4]',
    accentBorder: 'border-[#0D9488]',
    headerTitle: 'font-display text-2xl font-bold tracking-tight text-[#0B1F14] dark:text-white',
    brandGrad: 'bg-[linear-gradient(135deg,#052E22_0%,#0B5C3A_48%,#22C55E_125%)]',
    tile: 'bg-gradient-to-br from-[#CCFBF1] to-[#99F6E4] text-[#0F766E] dark:from-[#134E4A] dark:to-[#115E59] dark:text-[#99F6E4]',
    codebox: 'bg-[#052E22] dark:bg-black text-[#A7F3C7] font-mono rounded-[14px]',
    tableHead: 'bg-[#F8FAF8] dark:bg-[#0F1F16] text-[#94A3B8] dark:text-gray-500 uppercase text-[10.5px] tracking-wider',
    input: 'bg-white dark:bg-[#0F1F16] border border-[#E6EBE8] dark:border-[#1E3327] rounded-[12px] text-[#0B1F14] dark:text-gray-100 placeholder:text-[#94A3B8] focus:border-[#86EFAC] focus:ring-4 focus:ring-green-500/20',
    statTop: 'h-[3px] bg-gradient-to-r from-[#22C55E] to-transparent rounded-t-[20px]',
    // Monospace chip for keys, IDs, hashes and model names — dark
    // green codebox in both modes, never bare on white.
    keyChip: 'font-mono text-[11px] px-2 py-0.5 rounded-[8px] bg-[#052E22] dark:bg-black text-[#A7F3C7]',
    num: 'tabular-nums font-display',
    mono: true,
  },
  // Adobe Tracker — red pastel tile (Adobe red). Keys use the dark codebox.
  tracker: {
    label: 'Adobe Tracker',
    tagline: 'Tracker — quotas, site key pool and user keys',
    dot: 'bg-[#DC2626]',
    navActive: 'bg-[linear-gradient(135deg,#052E22_0%,#0B5C3A_48%,#22C55E_125%)] text-white shadow-[0_8px_20px_rgba(6,78,59,0.25)]',
    navBar: 'bg-[#DC2626]',
    pageBg: 'bg-[#F4F7F5] dark:bg-[#07130D]',
    hero: 'bg-[linear-gradient(120deg,#052E22_0%,#0A4A33_55%,#116B45_100%)] text-white rounded-[22px]',
    heroSub: 'text-[#C7DDD0]',
    heroChip: 'bg-white/15 text-[#86EFAC]',
    iconChip: 'bg-gradient-to-br from-[#FEE2E2] to-[#FECACA] text-[#B91C1C] dark:from-[#7F1D1D] dark:to-[#991B1B] dark:text-[#FECACA]',
    card: 'rounded-[20px] bg-white dark:bg-[#101F17] border border-[#E6EBE8] dark:border-[#1E3327] shadow-sm',
    cardStrong: 'rounded-[20px] bg-white dark:bg-[#101F17] border border-[#E6EBE8] dark:border-[#1E3327] shadow-[0_1px_2px_rgba(11,31,20,0.04),0_12px_32px_rgba(11,31,20,0.06)]',
    inner: 'rounded-[14px] bg-[#F0FDF4] dark:bg-[#0F1F16] border border-[#E6EBE8] dark:border-[#1E3327]',
    primaryBtn: 'bg-[linear-gradient(135deg,#052E22_0%,#0B5C3A_48%,#22C55E_125%)] text-white uppercase text-[12.5px] font-bold tracking-wide rounded-[12px] hover:opacity-90 transition-opacity',
    secondaryBtn: 'border border-[#E6EBE8] dark:border-[#1E3327] bg-white dark:bg-[#101F17] text-[#0B1F14] dark:text-gray-100 hover:bg-[#F8FAF8] dark:hover:bg-[#0F1F16] uppercase text-[12.5px] font-bold tracking-wide rounded-[12px] transition-colors',
    pillActive: 'bg-[linear-gradient(135deg,#052E22_0%,#0B5C3A_48%,#22C55E_125%)] text-white shadow-[0_8px_20px_rgba(6,78,59,0.25)]',
    pillIdle: 'bg-white dark:bg-[#101F17] border border-[#E6EBE8] dark:border-[#1E3327] text-[#0B1F14] dark:text-gray-100 hover:bg-[#F8FAF8] dark:hover:bg-[#0F1F16]',
    focus: 'focus:border-[#86EFAC] focus:ring-4 focus:ring-green-500/20',
    toggleOn: 'bg-[#22C55E]',
    accentText: 'text-[#B91C1C] dark:text-[#FCA5A5]',
    accentBorder: 'border-[#DC2626]',
    headerTitle: 'font-display text-2xl font-bold tracking-tight text-[#0B1F14] dark:text-white',
    brandGrad: 'bg-[linear-gradient(135deg,#052E22_0%,#0B5C3A_48%,#22C55E_125%)]',
    tile: 'bg-gradient-to-br from-[#FEE2E2] to-[#FECACA] text-[#B91C1C] dark:from-[#7F1D1D] dark:to-[#991B1B] dark:text-[#FECACA]',
    codebox: 'bg-[#052E22] dark:bg-black text-[#A7F3C7] font-mono rounded-[14px]',
    tableHead: 'bg-[#F8FAF8] dark:bg-[#0F1F16] text-[#94A3B8] dark:text-gray-500 uppercase text-[10.5px] tracking-wider',
    input: 'bg-white dark:bg-[#0F1F16] border border-[#E6EBE8] dark:border-[#1E3327] rounded-[12px] text-[#0B1F14] dark:text-gray-100 placeholder:text-[#94A3B8] focus:border-[#86EFAC] focus:ring-4 focus:ring-green-500/20',
    statTop: 'h-[3px] bg-gradient-to-r from-[#22C55E] to-transparent rounded-t-[20px]',
    num: 'tabular-nums font-display',
    mono: false,
  },
  // Content & Tools — orange pastel tile.
  content: {
    label: 'Content & Tools',
    tagline: 'Studio — extensions, guides and tools, laid out to browse',
    dot: 'bg-[#EA580C]',
    navActive: 'bg-[linear-gradient(135deg,#052E22_0%,#0B5C3A_48%,#22C55E_125%)] text-white shadow-[0_8px_20px_rgba(6,78,59,0.25)]',
    navBar: 'bg-[#EA580C]',
    pageBg: 'bg-[#F4F7F5] dark:bg-[#07130D]',
    hero: 'bg-[linear-gradient(120deg,#052E22_0%,#0A4A33_55%,#116B45_100%)] text-white rounded-[22px]',
    heroSub: 'text-[#C7DDD0]',
    heroChip: 'bg-white/15 text-[#86EFAC]',
    iconChip: 'bg-gradient-to-br from-[#FFEDD5] to-[#FED7AA] text-[#C2410C] dark:from-[#7C2D12] dark:to-[#9A3412] dark:text-[#FED7AA]',
    card: 'rounded-[20px] bg-white dark:bg-[#101F17] border border-[#E6EBE8] dark:border-[#1E3327] shadow-sm',
    cardStrong: 'rounded-[20px] bg-white dark:bg-[#101F17] border border-[#E6EBE8] dark:border-[#1E3327] shadow-[0_1px_2px_rgba(11,31,20,0.04),0_12px_32px_rgba(11,31,20,0.06)]',
    inner: 'rounded-[14px] bg-[#F0FDF4] dark:bg-[#0F1F16] border border-[#E6EBE8] dark:border-[#1E3327]',
    primaryBtn: 'bg-[linear-gradient(135deg,#052E22_0%,#0B5C3A_48%,#22C55E_125%)] text-white uppercase text-[12.5px] font-bold tracking-wide rounded-[12px] hover:opacity-90 transition-opacity',
    secondaryBtn: 'border border-[#E6EBE8] dark:border-[#1E3327] bg-white dark:bg-[#101F17] text-[#0B1F14] dark:text-gray-100 hover:bg-[#F8FAF8] dark:hover:bg-[#0F1F16] uppercase text-[12.5px] font-bold tracking-wide rounded-[12px] transition-colors',
    pillActive: 'bg-[linear-gradient(135deg,#052E22_0%,#0B5C3A_48%,#22C55E_125%)] text-white shadow-[0_8px_20px_rgba(6,78,59,0.25)]',
    pillIdle: 'bg-white dark:bg-[#101F17] border border-[#E6EBE8] dark:border-[#1E3327] text-[#0B1F14] dark:text-gray-100 hover:bg-[#F8FAF8] dark:hover:bg-[#0F1F16]',
    focus: 'focus:border-[#86EFAC] focus:ring-4 focus:ring-green-500/20',
    toggleOn: 'bg-[#22C55E]',
    accentText: 'text-[#C2410C] dark:text-[#FDBA74]',
    accentBorder: 'border-[#EA580C]',
    headerTitle: 'font-display text-2xl font-bold tracking-tight text-[#0B1F14] dark:text-white',
    brandGrad: 'bg-[linear-gradient(135deg,#052E22_0%,#0B5C3A_48%,#22C55E_125%)]',
    tile: 'bg-gradient-to-br from-[#FFEDD5] to-[#FED7AA] text-[#C2410C] dark:from-[#7C2D12] dark:to-[#9A3412] dark:text-[#FED7AA]',
    codebox: 'bg-[#052E22] dark:bg-black text-[#A7F3C7] font-mono rounded-[14px]',
    tableHead: 'bg-[#F8FAF8] dark:bg-[#0F1F16] text-[#94A3B8] dark:text-gray-500 uppercase text-[10.5px] tracking-wider',
    input: 'bg-white dark:bg-[#0F1F16] border border-[#E6EBE8] dark:border-[#1E3327] rounded-[12px] text-[#0B1F14] dark:text-gray-100 placeholder:text-[#94A3B8] focus:border-[#86EFAC] focus:ring-4 focus:ring-green-500/20',
    statTop: 'h-[3px] bg-gradient-to-r from-[#22C55E] to-transparent rounded-t-[20px]',
    num: 'tabular-nums font-display',
    mono: false,
  },
  // Extensions — blue pastel tile.
  extensions: {
    label: 'Extensions',
    tagline: 'Extensions — browser extensions and their credit policy',
    dot: 'bg-[#2563EB]',
    navActive: 'bg-[linear-gradient(135deg,#052E22_0%,#0B5C3A_48%,#22C55E_125%)] text-white shadow-[0_8px_20px_rgba(6,78,59,0.25)]',
    navBar: 'bg-[#2563EB]',
    pageBg: 'bg-[#F4F7F5] dark:bg-[#07130D]',
    hero: 'bg-[linear-gradient(120deg,#052E22_0%,#0A4A33_55%,#116B45_100%)] text-white rounded-[22px]',
    heroSub: 'text-[#C7DDD0]',
    heroChip: 'bg-white/15 text-[#86EFAC]',
    iconChip: 'bg-gradient-to-br from-[#DBEAFE] to-[#BFDBFE] text-[#1D4ED8] dark:from-[#1E3A8A] dark:to-[#1E40AF] dark:text-[#BFDBFE]',
    card: 'rounded-[20px] bg-white dark:bg-[#101F17] border border-[#E6EBE8] dark:border-[#1E3327] shadow-sm',
    cardStrong: 'rounded-[20px] bg-white dark:bg-[#101F17] border border-[#E6EBE8] dark:border-[#1E3327] shadow-[0_1px_2px_rgba(11,31,20,0.04),0_12px_32px_rgba(11,31,20,0.06)]',
    inner: 'rounded-[14px] bg-[#F0FDF4] dark:bg-[#0F1F16] border border-[#E6EBE8] dark:border-[#1E3327]',
    primaryBtn: 'bg-[linear-gradient(135deg,#052E22_0%,#0B5C3A_48%,#22C55E_125%)] text-white uppercase text-[12.5px] font-bold tracking-wide rounded-[12px] hover:opacity-90 transition-opacity',
    secondaryBtn: 'border border-[#E6EBE8] dark:border-[#1E3327] bg-white dark:bg-[#101F17] text-[#0B1F14] dark:text-gray-100 hover:bg-[#F8FAF8] dark:hover:bg-[#0F1F16] uppercase text-[12.5px] font-bold tracking-wide rounded-[12px] transition-colors',
    pillActive: 'bg-[linear-gradient(135deg,#052E22_0%,#0B5C3A_48%,#22C55E_125%)] text-white shadow-[0_8px_20px_rgba(6,78,59,0.25)]',
    pillIdle: 'bg-white dark:bg-[#101F17] border border-[#E6EBE8] dark:border-[#1E3327] text-[#0B1F14] dark:text-gray-100 hover:bg-[#F8FAF8] dark:hover:bg-[#0F1F16]',
    focus: 'focus:border-[#86EFAC] focus:ring-4 focus:ring-green-500/20',
    toggleOn: 'bg-[#22C55E]',
    accentText: 'text-[#1D4ED8] dark:text-[#93C5FD]',
    accentBorder: 'border-[#2563EB]',
    headerTitle: 'font-display text-2xl font-bold tracking-tight text-[#0B1F14] dark:text-white',
    brandGrad: 'bg-[linear-gradient(135deg,#052E22_0%,#0B5C3A_48%,#22C55E_125%)]',
    tile: 'bg-gradient-to-br from-[#DBEAFE] to-[#BFDBFE] text-[#1D4ED8] dark:from-[#1E3A8A] dark:to-[#1E40AF] dark:text-[#BFDBFE]',
    codebox: 'bg-[#052E22] dark:bg-black text-[#A7F3C7] font-mono rounded-[14px]',
    tableHead: 'bg-[#F8FAF8] dark:bg-[#0F1F16] text-[#94A3B8] dark:text-gray-500 uppercase text-[10.5px] tracking-wider',
    input: 'bg-white dark:bg-[#0F1F16] border border-[#E6EBE8] dark:border-[#1E3327] rounded-[12px] text-[#0B1F14] dark:text-gray-100 placeholder:text-[#94A3B8] focus:border-[#86EFAC] focus:ring-4 focus:ring-green-500/20',
    statTop: 'h-[3px] bg-gradient-to-r from-[#22C55E] to-transparent rounded-t-[20px]',
    num: 'tabular-nums font-display',
    mono: false,
  },
  // System — slate pastel tile.
  system: {
    label: 'System',
    tagline: 'Control room — settings and status, nothing extra',
    dot: 'bg-[#64748B]',
    navActive: 'bg-[linear-gradient(135deg,#052E22_0%,#0B5C3A_48%,#22C55E_125%)] text-white shadow-[0_8px_20px_rgba(6,78,59,0.25)]',
    navBar: 'bg-[#64748B]',
    pageBg: 'bg-[#F4F7F5] dark:bg-[#07130D]',
    hero: 'bg-[linear-gradient(120deg,#052E22_0%,#0A4A33_55%,#116B45_100%)] text-white rounded-[22px]',
    heroSub: 'text-[#C7DDD0]',
    heroChip: 'bg-white/15 text-[#86EFAC]',
    iconChip: 'bg-gradient-to-br from-[#F1F5F9] to-[#E2E8F0] text-[#475569] dark:from-[#1E293B] dark:to-[#334155] dark:text-[#CBD5E1]',
    card: 'rounded-[20px] bg-white dark:bg-[#101F17] border border-[#E6EBE8] dark:border-[#1E3327] shadow-sm',
    cardStrong: 'rounded-[20px] bg-white dark:bg-[#101F17] border border-[#E6EBE8] dark:border-[#1E3327] shadow-[0_1px_2px_rgba(11,31,20,0.04),0_12px_32px_rgba(11,31,20,0.06)]',
    inner: 'rounded-[14px] bg-[#F0FDF4] dark:bg-[#0F1F16] border border-[#E6EBE8] dark:border-[#1E3327]',
    primaryBtn: 'bg-[linear-gradient(135deg,#052E22_0%,#0B5C3A_48%,#22C55E_125%)] text-white uppercase text-[12.5px] font-bold tracking-wide rounded-[12px] hover:opacity-90 transition-opacity',
    secondaryBtn: 'border border-[#E6EBE8] dark:border-[#1E3327] bg-white dark:bg-[#101F17] text-[#0B1F14] dark:text-gray-100 hover:bg-[#F8FAF8] dark:hover:bg-[#0F1F16] uppercase text-[12.5px] font-bold tracking-wide rounded-[12px] transition-colors',
    pillActive: 'bg-[linear-gradient(135deg,#052E22_0%,#0B5C3A_48%,#22C55E_125%)] text-white shadow-[0_8px_20px_rgba(6,78,59,0.25)]',
    pillIdle: 'bg-white dark:bg-[#101F17] border border-[#E6EBE8] dark:border-[#1E3327] text-[#0B1F14] dark:text-gray-100 hover:bg-[#F8FAF8] dark:hover:bg-[#0F1F16]',
    focus: 'focus:border-[#86EFAC] focus:ring-4 focus:ring-green-500/20',
    toggleOn: 'bg-[#22C55E]',
    accentText: 'text-[#475569] dark:text-[#CBD5E1]',
    accentBorder: 'border-[#64748B]',
    headerTitle: 'font-display text-2xl font-bold tracking-tight text-[#0B1F14] dark:text-white',
    brandGrad: 'bg-[linear-gradient(135deg,#052E22_0%,#0B5C3A_48%,#22C55E_125%)]',
    tile: 'bg-gradient-to-br from-[#F1F5F9] to-[#E2E8F0] text-[#475569] dark:from-[#1E293B] dark:to-[#334155] dark:text-[#CBD5E1]',
    codebox: 'bg-[#052E22] dark:bg-black text-[#A7F3C7] font-mono rounded-[14px]',
    tableHead: 'bg-[#F8FAF8] dark:bg-[#0F1F16] text-[#94A3B8] dark:text-gray-500 uppercase text-[10.5px] tracking-wider',
    input: 'bg-white dark:bg-[#0F1F16] border border-[#E6EBE8] dark:border-[#1E3327] rounded-[12px] text-[#0B1F14] dark:text-gray-100 placeholder:text-[#94A3B8] focus:border-[#86EFAC] focus:ring-4 focus:ring-green-500/20',
    statTop: 'h-[3px] bg-gradient-to-r from-[#22C55E] to-transparent rounded-t-[20px]',
    num: 'tabular-nums font-display',
    mono: false,
  },
};

// Tab id -> group key. Mirrors TAB_GROUPS in AdminPanel.jsx.
export const GROUP_OF_TAB = {
  overview: 'overview',
  reports: 'overview',
  messages: 'overview',
  announcements: 'overview',
  notifications: 'overview',
  users: 'money',
  admins: 'system',
  payments: 'money',
  'pricing-tiers': 'money',
  'redeem-trial': 'money',
  'ai-providers': 'ai',
  tools: 'ai',
  'credits-alignment': 'ai',
  'adobe-tracker': 'tracker',
  extensions: 'extensions',
  usefullinks: 'content',
  'flow-ai-pro': 'content',
  'master-prompts': 'content',
  'tool-guides': 'content',
  embed: 'content',
  chatbot: 'content',
  settings: 'system',
  'site-config': 'system',
  'theme': 'system',
  'system-status': 'system',
};

// Theme for a tab id. Sub-tab ids (e.g. 'users-foo', 'tools-all')
// resolve through their parent tab. Unknown ids fall back to the
// Overview theme — never throws.
export function themeForTab(tabId) {
  if (typeof tabId === 'string' && tabId) {
    if (GROUP_OF_TAB[tabId]) return ADMIN_THEMES[GROUP_OF_TAB[tabId]];
    const parent = Object.keys(GROUP_OF_TAB).find(
      (id) => tabId === id || tabId.startsWith(id + '-'),
    );
    if (parent) return ADMIN_THEMES[GROUP_OF_TAB[parent]];
  }
  return ADMIN_THEMES.overview;
}

// Group key for a tab id (same resolution as themeForTab).
export function groupOfTab(tabId) {
  if (typeof tabId === 'string' && tabId) {
    if (GROUP_OF_TAB[tabId]) return GROUP_OF_TAB[tabId];
    const parent = Object.keys(GROUP_OF_TAB).find(
      (id) => tabId === id || tabId.startsWith(id + '-'),
    );
    if (parent) return GROUP_OF_TAB[parent];
  }
  return 'overview';
}
