// Admin Panel visual identities — round 9 design.
//
// One theme per nav group. Every value is a COMPLETE literal Tailwind
// class string: Tailwind's JIT scanner only generates classes it can
// see in source, so class names must never be built with template
// interpolation (e.g. `bg-${color}-500` would silently produce no CSS).
// This module lives in src/, so all of these literals are scanned.
//
// Rules:
// - Every surface carries a `dark:` variant (darkMode is 'class').
// - Semantic colors stay semantic: green = ok, red = error, amber =
//   warn. Group accents never recolor a status pill or a danger button.
// - Tokens are data only: no React, no Firebase, no behavior.

export const ADMIN_GROUP_KEYS = ['overview', 'money', 'ai', 'content', 'system'];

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
];

export const ADMIN_THEMES = {
  // Overview — "Command center": indigo/violet, gradient hero, big KPIs.
  overview: {
    label: 'Overview',
    tagline: 'Command center — the whole platform at a glance',
    dot: 'bg-indigo-500',
    navActive: 'bg-indigo-500/10 text-indigo-600 dark:text-indigo-400',
    navBar: 'bg-indigo-500',
    pageBg: 'bg-indigo-50/60 dark:bg-[#0d1126]',
    hero: 'bg-gradient-to-r from-indigo-600 via-violet-600 to-indigo-700 dark:from-indigo-950 dark:via-[#1b1440] dark:to-indigo-950 text-white',
    heroSub: 'text-indigo-100 dark:text-indigo-200',
    heroChip: 'bg-white/15 text-white',
    iconChip: 'bg-indigo-100 dark:bg-indigo-900/40 text-indigo-600 dark:text-indigo-300',
    card: 'rounded-xl bg-white dark:bg-gray-800/50 border border-gray-200 dark:border-gray-700',
    cardStrong: 'rounded-xl bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-600 shadow-sm',
    inner: 'rounded-lg bg-indigo-50/60 dark:bg-indigo-950/30 border border-indigo-100 dark:border-indigo-900/50',
    primaryBtn: 'bg-indigo-600 hover:bg-indigo-700 text-white',
    secondaryBtn: 'border border-gray-200 dark:border-gray-700 hover:border-indigo-500 hover:text-indigo-600 dark:hover:text-indigo-400',
    pillActive: 'bg-indigo-600 text-white',
    pillIdle: 'text-gray-500 dark:text-gray-400 hover:bg-indigo-50 dark:hover:bg-indigo-900/30',
    focus: 'focus:border-indigo-500 focus:ring-indigo-500/40',
    toggleOn: 'bg-indigo-600',
    accentText: 'text-indigo-600 dark:text-indigo-400',
    accentBorder: 'border-indigo-500',
    headerTitle: 'text-xl font-extrabold tracking-tight text-gray-900 dark:text-white',
    // KPI icon chips, cycled in order (indigo, violet, amber, emerald).
    kpiChips: [
      'bg-indigo-100 dark:bg-indigo-900/40 text-indigo-600 dark:text-indigo-300',
      'bg-violet-100 dark:bg-violet-900/40 text-violet-600 dark:text-violet-300',
      'bg-amber-100 dark:bg-amber-900/40 text-amber-600 dark:text-amber-300',
      'bg-emerald-100 dark:bg-emerald-900/40 text-emerald-600 dark:text-emerald-300',
    ],
    num: 'tabular-nums',
    mono: false,
  },
  // Users & Money — "Fintech ledger": emerald/teal, table-first.
  money: {
    label: 'Users & Money',
    tagline: 'Ledger — users, payments and pricing, down to the taka',
    dot: 'bg-emerald-500',
    navActive: 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400',
    navBar: 'bg-emerald-500',
    pageBg: 'bg-emerald-50/50 dark:bg-[#07130d]',
    hero: 'bg-gradient-to-r from-emerald-600 to-teal-600 dark:from-emerald-950 dark:to-teal-950 text-white',
    heroSub: 'text-emerald-100 dark:text-emerald-200',
    heroChip: 'bg-white/15 text-white',
    iconChip: 'bg-emerald-100 dark:bg-emerald-900/40 text-emerald-600 dark:text-emerald-300',
    card: 'rounded-xl bg-white dark:bg-gray-800/50 border border-gray-200 dark:border-gray-700',
    cardStrong: 'rounded-xl bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-600 shadow-sm',
    inner: 'rounded-lg bg-emerald-50/60 dark:bg-emerald-950/30 border border-emerald-100 dark:border-emerald-900/50',
    primaryBtn: 'bg-emerald-600 hover:bg-emerald-700 text-white',
    secondaryBtn: 'border border-gray-200 dark:border-gray-700 hover:border-emerald-500 hover:text-emerald-600 dark:hover:text-emerald-400',
    pillActive: 'bg-emerald-600 text-white',
    pillIdle: 'text-gray-500 dark:text-gray-400 hover:bg-emerald-50 dark:hover:bg-emerald-900/30',
    focus: 'focus:border-emerald-500 focus:ring-emerald-500/40',
    toggleOn: 'bg-emerald-600',
    accentText: 'text-emerald-600 dark:text-emerald-400',
    accentBorder: 'border-emerald-500',
    headerTitle: 'text-xl font-extrabold tracking-tight text-gray-900 dark:text-white',
    num: 'tabular-nums',
    mono: false,
  },
  // AI & API — "AI console": deep slate, neon green + cyan, monospace.
  ai: {
    label: 'AI & API',
    tagline: 'Console — providers, keys and pools, wired live',
    dot: 'bg-green-400',
    navActive: 'bg-green-500/10 text-green-600 dark:text-green-400',
    navBar: 'bg-green-500',
    pageBg: 'bg-slate-100 dark:bg-[#04070d]',
    hero: 'bg-slate-900 dark:bg-black text-green-300',
    heroSub: 'text-slate-400 dark:text-slate-500',
    heroChip: 'bg-green-500/15 text-green-300',
    iconChip: 'bg-green-500/15 text-green-600 dark:text-green-400',
    card: 'rounded-xl bg-white dark:bg-slate-900 border border-gray-200 dark:border-slate-700',
    cardStrong: 'rounded-xl bg-white dark:bg-slate-900 border border-gray-200 dark:border-slate-600 shadow-sm',
    inner: 'rounded-lg bg-slate-100 dark:bg-slate-950 border border-slate-200 dark:border-slate-800',
    primaryBtn: 'bg-green-600 hover:bg-green-500 text-white shadow-[0_0_16px_rgba(34,197,94,0.35)]',
    secondaryBtn: 'border border-slate-300 dark:border-slate-600 hover:border-cyan-400 hover:text-cyan-600 dark:hover:text-cyan-400',
    pillActive: 'bg-green-600 text-white',
    pillIdle: 'text-gray-500 dark:text-slate-400 hover:bg-green-50 dark:hover:bg-green-900/20',
    focus: 'focus:border-green-500 focus:ring-green-500/40',
    toggleOn: 'bg-green-500 shadow-[0_0_12px_rgba(34,197,94,0.45)]',
    accentText: 'text-green-600 dark:text-green-400',
    accentBorder: 'border-green-500',
    headerTitle: 'text-xl font-extrabold tracking-tight font-mono text-gray-900 dark:text-white',
    // Monospace chip for keys, IDs, hashes and model names.
    keyChip: 'font-mono text-[11px] px-2 py-0.5 rounded bg-slate-900 dark:bg-black text-green-300 border border-slate-700',
    num: 'tabular-nums',
    mono: true,
  },
  // Content & Tools — "Studio": warm amber/orange, rounder cards.
  content: {
    label: 'Content & Tools',
    tagline: 'Studio — extensions, guides and tools, laid out to browse',
    dot: 'bg-amber-500',
    navActive: 'bg-amber-500/10 text-amber-600 dark:text-amber-400',
    navBar: 'bg-amber-500',
    pageBg: 'bg-amber-50/60 dark:bg-[#171207]',
    hero: 'bg-gradient-to-r from-amber-500 to-orange-500 dark:from-amber-900 dark:to-orange-900 text-white',
    heroSub: 'text-amber-50 dark:text-amber-200',
    heroChip: 'bg-white/15 text-white',
    iconChip: 'bg-amber-100 dark:bg-amber-900/40 text-amber-600 dark:text-amber-300',
    card: 'rounded-2xl bg-white dark:bg-gray-800/50 border border-gray-200 dark:border-gray-700',
    cardStrong: 'rounded-2xl bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-600 shadow-sm',
    inner: 'rounded-xl bg-amber-50/60 dark:bg-amber-950/30 border border-amber-100 dark:border-amber-900/50',
    primaryBtn: 'bg-amber-600 hover:bg-amber-700 text-white',
    secondaryBtn: 'border border-gray-200 dark:border-gray-700 hover:border-amber-500 hover:text-amber-600 dark:hover:text-amber-400',
    pillActive: 'bg-amber-600 text-white',
    pillIdle: 'text-gray-500 dark:text-gray-400 hover:bg-amber-50 dark:hover:bg-amber-900/30',
    focus: 'focus:border-amber-500 focus:ring-amber-500/40',
    toggleOn: 'bg-amber-600',
    accentText: 'text-amber-600 dark:text-amber-400',
    accentBorder: 'border-amber-500',
    headerTitle: 'text-xl font-extrabold tracking-tight text-gray-900 dark:text-white',
    num: 'tabular-nums',
    mono: false,
  },
  // System — "Control room": minimal monochrome slate, sharp, no decor.
  system: {
    label: 'System',
    tagline: 'Control room — settings and status, nothing extra',
    dot: 'bg-slate-400',
    navActive: 'bg-slate-500/10 text-slate-700 dark:text-slate-200',
    navBar: 'bg-slate-500',
    pageBg: 'bg-gray-100 dark:bg-[#0b0b0d]',
    hero: 'bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-700 text-gray-900 dark:text-white',
    heroSub: 'text-gray-500 dark:text-gray-400',
    heroChip: 'bg-gray-100 dark:bg-gray-800 text-gray-600 dark:text-gray-300',
    iconChip: 'bg-gray-100 dark:bg-gray-800 text-gray-600 dark:text-gray-300',
    card: 'rounded-md bg-white dark:bg-gray-800/50 border border-gray-200 dark:border-gray-700',
    cardStrong: 'rounded-md bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-600 shadow-sm',
    inner: 'rounded bg-gray-50 dark:bg-gray-900 border border-gray-200 dark:border-gray-700',
    primaryBtn: 'bg-slate-800 hover:bg-slate-900 dark:bg-slate-100 dark:hover:bg-white dark:text-slate-900 text-white',
    secondaryBtn: 'border border-gray-300 dark:border-gray-600 hover:border-slate-500 hover:text-slate-700 dark:hover:text-slate-200',
    pillActive: 'bg-slate-800 dark:bg-slate-100 dark:text-slate-900 text-white',
    pillIdle: 'text-gray-500 dark:text-gray-400 hover:bg-gray-100 dark:hover:bg-gray-800',
    focus: 'focus:border-slate-500 focus:ring-slate-500/40',
    toggleOn: 'bg-slate-600 dark:bg-slate-400',
    accentText: 'text-slate-700 dark:text-slate-200',
    accentBorder: 'border-slate-500',
    headerTitle: 'text-xl font-extrabold tracking-tight text-gray-900 dark:text-white',
    num: 'tabular-nums',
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
  payments: 'money',
  'pricing-tiers': 'money',
  'ai-providers': 'ai',
  tools: 'ai',
  'credits-alignment': 'ai',
  extensions: 'content',
  usefullinks: 'content',
  photoroom: 'content',
  'flow-ai-pro': 'content',
  'master-prompts': 'content',
  'tool-guides': 'content',
  'others-tools': 'content',
  embed: 'content',
  chatbot: 'content',
  settings: 'system',
  'site-config': 'system',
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
