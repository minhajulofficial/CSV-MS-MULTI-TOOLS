// Site redesign round-2 tests — URGENT fix round (2026-11-28).
// BUG 1: sidebar text invisible in LIGHT mode. Root cause (proven against
// the live built CSS): Tailwind v3.4 uses config colour keys VERBATIM — the
// camelCase `th` keys (`shellText`, …) never generated the kebab utilities
// (`text-th-shell-text`, …) the sidebar uses, so the text inherited the
// page colour (gray-900 in light mode → invisible on the dark shell).
// BUG 2: the homepage showed NO new design — Landing.jsx never rendered
// the sidebar shell; it kept the old top-nav-only layout.
//
// Run: node --test tests/site-redesign-r2.test.mjs  (from site-redesign/)
// Pre-fix check: STOCK_BUILDER_SRC=staging node --test tests/site-redesign-r2.test.mjs
// (staging/ is the 289052ff tree — expects failures: kebab keys missing,
// sidebar classes unresolvable, Landing has no ToolNav / no PlatformStrip).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const dir = path.dirname(fileURLToPath(import.meta.url));
// SUITE_MODE: the shared suite (~/workspace/multi-preset-bundle-suite/)
// carries every round's files in changed/; r2 files are overlaid there.
const SUITE_MODE = fs.existsSync(path.resolve(dir, '..', 'head-src'));
const srcRoot = process.env.STOCK_BUILDER_SRC
  ? path.resolve(dir, '..', process.env.STOCK_BUILDER_SRC)
  : SUITE_MODE
    ? path.resolve(dir, '..', 'changed')
    : path.resolve(dir, '..', 'changed-r2');
const baseRoot = process.env.R2_BASE_SRC
  ? path.resolve(dir, '..', process.env.R2_BASE_SRC)
  : SUITE_MODE
    ? path.resolve(dir, '..', 'changed')
    : path.resolve(dir, '..', 'staging');
const read = (p) => fs.readFileSync(path.join(srcRoot, p), 'utf8');
const exists = (p) => fs.existsSync(path.join(srcRoot, p));
// Files this round does not touch come from the 289052ff tree (baseRoot).
const readEither = (p) => (exists(p) ? read(p) : fs.readFileSync(path.join(baseRoot, p), 'utf8'));

const ROUND_FILES = [
  'src/components/ToolNav.jsx',
  'src/pages/Landing.jsx',
  'tailwind.config.js',
].sort();

// --- tailwind `th` scale -------------------------------------------------
function thScaleKeys() {
  const cfg = read('tailwind.config.js');
  const m = cfg.match(/th:\s*\{([\s\S]*?)\n\s*\},/);
  assert.ok(m, 'tailwind config has a th: {...} scale');
  const keys = [...m[1].matchAll(/['"]?([A-Za-z][A-Za-z0-9-]*)['"]?\s*:/g)].map((x) => x[1]);
  return keys;
}

test('tailwind th keys are all kebab-case (camelCase keys generate nothing)', () => {
  const keys = thScaleKeys();
  assert.deepEqual(keys.sort(), [
    'primary', 'primary-dark', 'primary-light', 'shell', 'shell-muted',
    'shell-text', 'shell-text-muted', 'soft', 'tint',
  ].sort());
  for (const k of keys) assert.doesNotMatch(k, /[A-Z]/, `th key ${k} must be kebab-case`);
});

// Every th-* class used anywhere in src must map to a config key, and no
// th-* class may carry an opacity modifier (Tailwind would emit invalid
// rgb(var(--th-…) / alpha)).
const TH_CLASS_FILES = [
  'src/components/ToolNav.jsx',
  'src/components/Sidebar.jsx',
  'src/components/Topbar.jsx',
  'src/components/admin/ThemeTab.jsx',
  'src/pages/Landing.jsx',
  'src/pages/AdminPanel.jsx',
];

test('every th-* class used in src maps to a tailwind th key', () => {
  const keys = new Set(thScaleKeys());
  const missing = [];
  for (const f of TH_CLASS_FILES) {
    const src = readEither(f);
    for (const [, suffix] of src.matchAll(/(?:bg|text|border|ring|from|via|to|divide|placeholder)-th-([a-zA-Z-]+)/g)) {
      if (!keys.has(suffix)) missing.push(`${f}: th-${suffix}`);
    }
  }
  assert.deepEqual(missing, [], `th-* classes with no config key (Tailwind generates nothing for them): ${missing.join(', ')}`);
});

test('no th-* class uses an opacity modifier', () => {
  const bad = [];
  for (const f of ROUND_FILES) {
    const src = read(f)
      .replace(/\/\*[\s\S]*?\*\//g, '')
      .replace(/(^|\s)\/\/.*$/gm, '$1');
    const m = src.match(/(?:bg|text|border|ring|divide|placeholder|from|via|to)-th-[a-zA-Z-]+\/\d+/g);
    if (m) bad.push(`${f}: ${m.join(', ')}`);
  }
  assert.deepEqual(bad, [], bad.join('; '));
});

// --- effective sidebar contrast ------------------------------------------
// WCAG relative luminance / contrast ratio.
function luminance(hex) {
  const c = hex.replace('#', '');
  const [r, g, b] = [0, 2, 4].map((i) => parseInt(c.slice(i, i + 2), 16) / 255)
    .map((v) => (v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4)));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
function contrastRatio(a, b) {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}
// Token key for a th-* class suffix (shell-text-muted -> shellTextMuted).
const TOKEN_FOR_SUFFIX = {
  primary: 'primary',
  'primary-dark': 'primaryDark',
  'primary-light': 'primaryLight',
  soft: 'primarySoft',
  shell: 'shell',
  'shell-muted': 'shellMuted',
  'shell-text': 'shellText',
  'shell-text-muted': 'shellTextMuted',
  tint: 'tint',
};
// Page text colours a sidebar label inherits when its class does not exist.
const INHERITED = { light: '#111827', dark: '#F3F4F6' };

const siteThemePath = exists('src/services/siteTheme.js')
  ? path.join(srcRoot, 'src/services/siteTheme.js')
  : path.join(baseRoot, 'src/services/siteTheme.js');
const { THEME_PRESETS, resolveSiteTheme } = await import(pathToFileURL(siteThemePath).href);

test('sidebar labels are >= 4.5:1 against the shell in light AND dark mode, every preset', () => {
  const keys = new Set(thScaleKeys());
  const nav = read('src/components/ToolNav.jsx');
  // Sidebar text classes: headings, links, icon tiles, footer.
  const labelClasses = [...new Set([...nav.matchAll(/text-(th-[a-z-]+)/g)].map((m) => m[1]))]
    .filter((c) => c.startsWith('th-shell-text'));
  assert.ok(labelClasses.length >= 2, `expected shell-text classes in ToolNav, found: ${labelClasses.join(', ')}`);
  for (const preset of THEME_PRESETS) {
    const { tokens } = resolveSiteTheme({ preset: preset.id, custom: {} });
    for (const cls of labelClasses) {
      const suffix = cls.slice(3); // strip 'th-'
      const tokenKey = TOKEN_FOR_SUFFIX[suffix];
      for (const mode of ['light', 'dark']) {
        const effective = keys.has(suffix) && tokenKey
          ? tokens[tokenKey]
          : INHERITED[mode];
        const ratio = contrastRatio(effective, tokens.shell);
        assert.ok(ratio >= 4.5,
          `${preset.id} ${mode}: ${cls} resolves to ${effective} on shell ${tokens.shell} — ${ratio.toFixed(2)}:1 < 4.5:1`);
      }
    }
  }
});

// --- homepage shell (BUG 2) ----------------------------------------------
test('Landing renders the sidebar shell (ToolNav + Topbar withToolNav)', () => {
  const landing = read('src/pages/Landing.jsx');
  assert.match(landing, /<ToolNav\s*\/>/, 'Landing must render <ToolNav />');
  assert.match(landing, /<Topbar withToolNav/, 'Landing Topbar must get withToolNav');
  assert.match(landing, /lg:pl-\[var\(--toolnav-w,220px\)\]/, 'main must offset for the sidebar');
  assert.doesNotMatch(landing, /<Topbar sidebarCollapsed=\{true\}/, 'old top-nav-only Topbar must be gone');
});

test('Landing keeps every section in order, plus the demo platform strip', () => {
  const landing = read('src/pages/Landing.jsx');
  // Homepage upgrade (2026-12-26, user-approved demo): floating hero,
  // featured carousel, filterable tool showcase and stock rail replace the
  // old Hero/ToolsGrid/CreatorStats/DualFeatures, while the announcement,
  // banner slider, AI video showcase, live gallery, platform strip,
  // extensions panel, shared pricing, FAQ, CTA and footer are preserved.
  const sections = [
    'AnnouncementBanner', 'HeroSection', 'BannerSlider', 'FeaturedCarousel',
    'AiVideoShowcase', 'ToolShowcaseGrid', 'StockStrip', 'LiveGallery',
    'PlatformStrip', 'ExtensionsPanel', 'HowItWorks', 'PricingSection',
    'FaqSection', 'FinalCTA', 'Footer',
  ];
  let last = -1;
  for (const s of sections) {
    const i = landing.indexOf(`<${s}`);
    assert.ok(i > last, `${s} must appear after the previous section (index ${i}, last ${last})`);
    last = i;
  }
  const hero = read('src/components/landing/HeroSection.jsx');
  assert.match(hero, /Every microstock/, 'approved homepage hero copy kept');
  for (const p of ['Adobe Stock', 'Freepik', 'Shutterstock', 'Vecteezy', 'Dreamstime']) {
    assert.ok(landing.includes(p), `platform strip must name ${p}`);
  }
  assert.match(landing, /CSV · XMP export/, 'platform strip export note kept');
});

test('Landing uses theme tokens — no hardcoded light-mode green accents', () => {
  const landing = read('src/pages/Landing.jsx');
  // Strip dark: variants (the dark palette intentionally stays green) and
  // the macOS traffic-light dot in the hero mockup (bg-green-400).
  const lightOnly = landing
    .replace(/dark:[^\s"'`]+/g, '')
    .replace('bg-green-400', '');
  const forbidden = [
    'bg-green-500', 'bg-green-600', 'text-green-500', 'text-green-600',
    'text-green-700', 'from-green-500', 'border-green-400', 'border-green-300',
    'bg-green-50', 'via-green-50', 'to-blue-50', 'border-green-100',
  ];
  const found = forbidden.filter((f) => lightOnly.includes(f));
  assert.deepEqual(found, [], `hardcoded light-mode green accents left: ${found.join(', ')}`);
  assert.ok(lightOnly.includes('bg-th-primary'), 'hero CTAs use the theme primary');
  assert.ok(lightOnly.includes('bg-th-shell'), 'platform strip / final CTA use the shell token');
});

test('ToolNav has a Home link (demo sidebar leads with Home)', () => {
  const nav = read('src/components/ToolNav.jsx');
  assert.match(nav, /from 'lucide-react'/, 'lucide import present');
  assert.ok(nav.includes('Home'), 'Home icon imported/used');
  assert.match(nav, /to="\/"[^>]*aria-label="Home"/, 'Home link to / with aria-label');
  assert.match(nav, /location\.pathname === '\/'/, 'Home active state on /');
  assert.ok(nav.indexOf('Home</span>') < nav.indexOf('{items.map'), 'Home comes before the tool list');
});

// --- no-touch guards -------------------------------------------------------
test('round-2 changed files are exactly the 3 fix files; no tool/generator file touched', () => {
  if (SUITE_MODE) {
    for (const f of ROUND_FILES) assert.ok(exists(f), `${f} must be in the suite tree`);
    return;
  }
  const files = [];
  (function walk(d) {
    for (const e of fs.readdirSync(d, { withFileTypes: true })) {
      const p = path.join(d, e.name);
      if (e.isDirectory()) walk(p);
      else files.push(path.relative(path.join(dir, '..', 'changed-r2'), p));
    }
  })(path.join(dir, '..', 'changed-r2'));
  assert.deepEqual(files.sort(), ROUND_FILES);
  const forbidden = files.filter((f) =>
    f.startsWith('src/tools/') ||
    f === 'src/pages/Dashboard.jsx' ||
    f === 'src/pages/GeneratorWorkbench.jsx' ||
    f === 'src/components/GeneratorWorkbench.jsx' ||
    f === 'src/hooks/useToolGate.js' ||
    f === 'src/data/toolSeo.js' ||
    f === 'src/components/PricingSection.jsx' ||
    f === 'src/components/Footer.jsx');
  assert.deepEqual(forbidden, [], `these files must not change this round: ${forbidden.join(', ')}`);
});

test('gate-property grep: no gate.* reads in round-2 files', () => {
  const hits = [];
  for (const f of ROUND_FILES.filter((x) => x.endsWith('.js') || x.endsWith('.jsx'))) {
    const m = read(f).match(/gate\.[a-zA-Z]+/g);
    if (m) hits.push(`${f}: ${m.join(', ')}`);
  }
  assert.deepEqual(hits, [], hits.join('; '));
});

test('tool pages still render inside the shell (PageLayout contract)', () => {
  const layout = readEither('src/components/PageLayout.jsx');
  assert.match(layout, /<ToolNav \/>/, 'PageLayout still renders the sidebar');
  assert.match(layout, /lg:pl-\[var\(--toolnav-w,220px\)\]/, 'PageLayout still offsets content');
});
