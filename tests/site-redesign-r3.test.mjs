// Site redesign round-3 tests — admin custom-shell guard (2026-11-29).
//
// THE BUG (verified from the pushed code, af85b4ea): Admin → Theme tab
// custom colours let an admin set ANY `shell` (sidebar) colour, but
// shellText / shellTextMuted stay the preset's light values (Emerald
// #ECFDF5 / #A7F3D0). resolveSiteTheme() applied any valid custom hex
// per token with no luminance check, so a light custom shell + light
// preset text = invisible sidebar text again, exactly the 2026-11-28
// morning bug (contrast ~1:1). All 6 presets have dark shells, so only
// a custom shell is the risk.
//
// THE FIX: when a valid custom `shell` is present, shellText /
// shellTextMuted are derived from the shell's luminance — keep the
// preset's designed text when it already reads (≥ 4.5:1), otherwise flip
// to the pure pole (#FFFFFF / #000000) with the better contrast. Pure
// poles are the only pair whose best-of-two contrast is ≥ 4.5:1 for
// EVERY shell luminance (worst case at the crossover ≈ 4.58:1);
// near-black / near-white poles leave a mid-tone dead zone. Explicit
// shellText / shellTextMuted overrides are respected, never derived.
//
// Run: node --test tests/site-redesign-r3.test.mjs  (from site-redesign/)
// Pre-fix check: STOCK_BUILDER_SRC=staging node --test tests/site-redesign-r3.test.mjs
// (staging/ is the af85b4ea tree — expects failures: no contrast helpers,
// no derivation, no ThemeTab note).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const dir = path.dirname(fileURLToPath(import.meta.url));
// SUITE_MODE: the shared suite (~/workspace/multi-preset-bundle-suite/)
// carries every round's files in changed/; r3 files are overlaid there.
const SUITE_MODE = fs.existsSync(path.resolve(dir, '..', 'head-src'));
const srcRoot = process.env.STOCK_BUILDER_SRC
  ? path.resolve(dir, '..', process.env.STOCK_BUILDER_SRC)
  : SUITE_MODE
    ? path.resolve(dir, '..', 'changed')
    : path.resolve(dir, '..', 'changed-r3');
const read = (p) => fs.readFileSync(path.join(srcRoot, p), 'utf8');

const siteTheme = await import(pathToFileURL(path.join(srcRoot, 'src/services/siteTheme.js')).href);
const {
  THEME_PRESETS,
  resolveSiteTheme,
  relativeLuminance,
  contrastRatio,
  hexToRgb,
  DERIVED_SHELL_TEXT_LIGHT,
  DERIVED_SHELL_TEXT_DARK,
  MIN_SHELL_TEXT_CONTRAST,
} = siteTheme;

const LIGHT_SHELLS = ['#FFFFFF', '#F0FDF4', '#FDE68A', '#E2E8F0', '#FFF'];
const DARK_SHELLS = ['#000000', '#0A1A0F', '#082A3A', '#1E293B'];
const MID_SHELLS = ['#808080', '#64748B', '#6B7280', '#78716C', '#94A3B8'];
const LADDER = [
  '#FFFFFF', '#F8FAFC', '#FDE68A', '#E2E8F0', '#A7F3D0', '#94A3B8',
  '#808080', '#64748B', '#6B7280', '#475569', '#1E293B', '#0A1A0F', '#000000',
];

function themeWithShell(shell, preset = 'emerald', extra = {}) {
  return resolveSiteTheme({ preset, custom: { shell, ...extra } });
}

test('WCAG helpers: luminance and contrast are correct', () => {
  assert.equal(typeof relativeLuminance, 'function', 'relativeLuminance exported');
  assert.equal(typeof contrastRatio, 'function', 'contrastRatio exported');
  assert.deepEqual(hexToRgb('#FFFFFF'), [255, 255, 255]);
  assert.deepEqual(hexToRgb('#000'), [0, 0, 0]);
  assert.deepEqual(hexToRgb('#0A1A0F'), [10, 26, 15]);
  assert.equal(hexToRgb('red'), null);
  assert.equal(hexToRgb('#GGGGGG'), null);
  assert.equal(relativeLuminance('#FFFFFF'), 1);
  assert.equal(relativeLuminance('#000000'), 0);
  assert.ok(Math.abs(relativeLuminance('#808080') - 0.2159) < 0.001, 'mid-grey luminance ≈ 0.2159');
  assert.equal(relativeLuminance('blue'), null);
  assert.equal(contrastRatio('#FFFFFF', '#000000'), 21);
  assert.equal(contrastRatio('#000000', '#FFFFFF'), 21);
  assert.equal(contrastRatio('#FFFFFF', '#FFFFFF'), 1);
  assert.equal(contrastRatio('#ECFDF5', '#0A1A0F') >= 16, true, 'Emerald text on its shell ≈ 17:1');
  assert.equal(contrastRatio('red', '#FFFFFF'), null);
  assert.equal(MIN_SHELL_TEXT_CONTRAST, 4.5);
  assert.equal(DERIVED_SHELL_TEXT_LIGHT, '#FFFFFF');
  assert.equal(DERIVED_SHELL_TEXT_DARK, '#000000');
});

test('light custom shell → dark derived text, ≥ 4.5:1 (the reported bug)', () => {
  for (const shell of LIGHT_SHELLS) {
    const r = themeWithShell(shell);
    assert.equal(r.derived.shellText, true, `${shell}: text must be derived`);
    assert.equal(r.derived.shellTextMuted, true, `${shell}: muted must be derived`);
    assert.equal(r.tokens.shellText, DERIVED_SHELL_TEXT_DARK, `${shell}: text must flip dark`);
    assert.ok(contrastRatio(r.tokens.shellText, shell) >= 4.5,
      `${shell}: text contrast ${contrastRatio(r.tokens.shellText, shell)} < 4.5`);
    assert.ok(contrastRatio(r.tokens.shellTextMuted, shell) >= 4.5,
      `${shell}: muted contrast ${contrastRatio(r.tokens.shellTextMuted, shell)} < 4.5`);
    // The bug itself: preset light text on these shells is ~1:1.
    assert.ok(contrastRatio(THEME_PRESETS[0].tokens.shellText, shell) < 2,
      `${shell}: preset text is near-invisible (the bug)`);
  }
});

test('dark custom shell keeps the preset designed text (no surprise flip)', () => {
  for (const shell of DARK_SHELLS) {
    const r = themeWithShell(shell);
    assert.equal(r.derived.shellText, false, `${shell}: text must NOT be derived`);
    assert.equal(r.derived.shellTextMuted, false, `${shell}: muted must NOT be derived`);
    assert.equal(r.tokens.shellText, THEME_PRESETS[0].tokens.shellText, `${shell}: preset text kept`);
    assert.equal(r.tokens.shellTextMuted, THEME_PRESETS[0].tokens.shellTextMuted, `${shell}: preset muted kept`);
    assert.ok(contrastRatio(r.tokens.shellText, shell) >= 4.5, `${shell}: kept text reads`);
    assert.ok(contrastRatio(r.tokens.shellTextMuted, shell) >= 4.5, `${shell}: kept muted reads`);
  }
});

test('mid-tone shells still reach ≥ 4.5:1 (the hard case for fixed poles)', () => {
  for (const shell of MID_SHELLS) {
    const r = themeWithShell(shell);
    assert.ok(contrastRatio(r.tokens.shellText, shell) >= 4.5,
      `${shell}: text contrast ${contrastRatio(r.tokens.shellText, shell)} < 4.5`);
    assert.ok(contrastRatio(r.tokens.shellTextMuted, shell) >= 4.5,
      `${shell}: muted contrast ${contrastRatio(r.tokens.shellTextMuted, shell)} < 4.5`);
  }
});

test('explicit shellText / shellTextMuted overrides are respected, never derived', () => {
  const r = themeWithShell('#FFFFFF', 'emerald', { shellText: '#FF0000', shellTextMuted: '#00FF00' });
  assert.equal(r.tokens.shell, '#FFFFFF');
  assert.equal(r.tokens.shellText, '#FF0000', 'explicit text wins even when unreadable');
  assert.equal(r.tokens.shellTextMuted, '#00FF00', 'explicit muted wins');
  assert.equal(r.derived.shellText, false);
  assert.equal(r.derived.shellTextMuted, false);

  // Only one of the two overridden: the other still derives.
  const half = themeWithShell('#FFFFFF', 'emerald', { shellText: '#123456' });
  assert.equal(half.tokens.shellText, '#123456');
  assert.equal(half.derived.shellText, false);
  assert.equal(half.derived.shellTextMuted, true, 'muted still derives');
  assert.ok(contrastRatio(half.tokens.shellTextMuted, '#FFFFFF') >= 4.5);
});

test('no custom shell → every preset resolves exactly as before', () => {
  for (const preset of THEME_PRESETS) {
    const r = resolveSiteTheme({ preset: preset.id, custom: {} });
    assert.equal(r.presetId, preset.id);
    assert.deepEqual(r.tokens, preset.tokens, `${preset.id} tokens unchanged`);
    assert.equal(r.derived.shellText, false, `${preset.id} nothing derived`);
    assert.equal(r.derived.shellTextMuted, false, `${preset.id} nothing derived`);
  }
  assert.deepEqual(resolveSiteTheme(undefined).tokens, THEME_PRESETS[0].tokens);
  assert.equal(resolveSiteTheme(undefined).derived.shellText, false);
});

test('reset clears derivation (custom: {} → pure preset)', () => {
  const customised = themeWithShell('#FFFFFF');
  assert.equal(customised.derived.shellText, true, 'setup: derivation happened');
  const reset = resolveSiteTheme({ preset: 'emerald', custom: {} });
  assert.deepEqual(reset.tokens, THEME_PRESETS[0].tokens, 'reset restores preset tokens');
  assert.equal(reset.derived.shellText, false, 'reset clears derivation');
  assert.equal(reset.derived.shellTextMuted, false);
  // ThemeTab reset button still clears custom: {} (source check).
  const tab = read('src/components/admin/ThemeTab.jsx');
  assert.ok(tab.includes("patchTheme({ custom: {} })"), 'Reset custom colours button clears custom');
});

test('sweep: every preset × 13-shell luminance ladder, text + muted ≥ 4.5:1', () => {
  let checked = 0;
  for (const preset of THEME_PRESETS) {
    for (const shell of LADDER) {
      const r = themeWithShell(shell, preset.id);
      assert.ok(contrastRatio(r.tokens.shellText, shell) >= 4.5,
        `${preset.id} + ${shell}: text ${contrastRatio(r.tokens.shellText, shell)} < 4.5`);
      assert.ok(contrastRatio(r.tokens.shellTextMuted, shell) >= 4.5,
        `${preset.id} + ${shell}: muted ${contrastRatio(r.tokens.shellTextMuted, shell)} < 4.5`);
      checked += 2;
    }
  }
  assert.equal(checked, THEME_PRESETS.length * LADDER.length * 2);
});

test('non-hex custom shell skips derivation (rgba cannot take a luminance)', () => {
  const r = resolveSiteTheme({ preset: 'emerald', custom: { shell: 'rgba(255, 255, 255, 1)' } });
  assert.equal(r.tokens.shell, 'rgba(255, 255, 255, 1)', 'rgba override still applies');
  assert.equal(r.tokens.shellText, THEME_PRESETS[0].tokens.shellText, 'preset text kept');
  assert.equal(r.derived.shellText, false);
});

test('ThemeTab shows a derived-automatically note when text was flipped', () => {
  const tab = read('src/components/admin/ThemeTab.jsx');
  assert.ok(/derived automatically/i.test(tab), 'note text present');
  assert.ok(tab.includes('resolved.derived'), 'note reads resolveSiteTheme derived flags');
  assert.ok(tab.includes('shellTextDerived'), 'note is conditional on derivation');
  assert.ok(tab.includes('var(--th-shell-text-muted)'), 'preview renders sidebar labels via the shell-text var');
  assert.ok(tab.includes('style={previewVars}'), 'preview applies the resolved tokens');
  assert.ok(tab.includes("patchTheme({ preset: preset.id, custom: {} })"),
    'picking a preset still clears custom colours');
});

test('guards: scope, no opacity modifiers on th-* classes, siteTheme stays dependency-free', () => {
  // This round touches exactly two source files (+ this test).
  if (!SUITE_MODE) {
    const r3Dir = path.resolve(dir, '..', 'changed-r3');
    const files = [];
    (function walk(d) {
      for (const e of fs.readdirSync(d, { withFileTypes: true })) {
        if (e.isDirectory()) walk(path.join(d, e.name));
        else files.push(path.relative(r3Dir, path.join(d, e.name)).split(path.sep).join('/'));
      }
    })(r3Dir);
    assert.deepEqual(files.sort(), [
      'src/components/admin/ThemeTab.jsx',
      'src/services/siteTheme.js',
    ]);
  }
  const themeSrc = read('src/services/siteTheme.js');
  const tabSrc = read('src/components/admin/ThemeTab.jsx');
  // Strip // comments first: the siteTheme header itself warns against
  // `bg-th-primary/20` in prose, which is not a class usage.
  const stripComments = (src) => src.split('\n').map((line) => line.split('//')[0]).join('\n');
  for (const [name, src] of [['siteTheme.js', stripComments(themeSrc)], ['ThemeTab.jsx', stripComments(tabSrc)]]) {
    assert.doesNotMatch(src, /\bth-[a-z-]+\/\d+/, `${name}: no opacity modifier on a th-* class`);
    assert.doesNotMatch(src, /gate\.[a-zA-Z]+/, `${name}: no gate.* reads`);
    assert.doesNotMatch(src, /src\/tools\//, `${name}: no tool internals touched`);
  }
  assert.doesNotMatch(themeSrc, /^import /m, 'siteTheme.js: no imports — still pure data');
  assert.doesNotMatch(themeSrc, /from 'firebase|require\(/, 'siteTheme.js: no Firebase');
  assert.doesNotMatch(tabSrc, /GeneratorWorkbench|useToolGate|toolSeo/, 'ThemeTab: no generator/gate code');
});
