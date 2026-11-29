// Site theme tokens — full-site redesign round 1 (2026-11-28).
//
// The approved design (artifact csv-tree-design-demos v3) keeps the live
// site's emerald theme colour and adds a dark-green sidebar app-shell, a
// topbar with search, and an Admin Theme tab with presets + custom colours
// + branding + tool switches.
//
// Tokens are DATA only: no React, no Firebase, no behaviour — so they can
// be imported from services, contexts, admin tabs and node tests alike.
// The live theme is resolved by resolveSiteTheme() (preset + admin custom
// overrides) and applied as CSS variables on documentElement by
// ThemeContext; Tailwind reads them through the `th` colour scale in
// tailwind.config.js (bg-th-primary, text-th-shell-text, …).
//
// IMPORTANT (Tailwind JIT): never use an opacity modifier on a `th-*`
// class (bg-th-primary/20). Tailwind renders that as
// rgb(var(--th-primary) / 0.2) and --th-primary holds a hex value, so the
// colour silently breaks. Use plain th-* classes, or white/black alpha
// (bg-white/10) for translucent surfaces on the dark shell.

// Token keys every preset MUST provide (checked by tests).
export const THEME_TOKEN_KEYS = [
  'primary',
  'primaryDark',
  'primaryLight',
  'primarySoft',
  'shell',
  'shellMuted',
  'shellText',
  'shellTextMuted',
  'tint',
  'ring',
];

// CSS variable name for each token key.
export const CSS_VAR_FOR_TOKEN = {
  primary: '--th-primary',
  primaryDark: '--th-primary-dark',
  primaryLight: '--th-primary-light',
  primarySoft: '--th-primary-soft',
  shell: '--th-shell',
  shellMuted: '--th-shell-muted',
  shellText: '--th-shell-text',
  shellTextMuted: '--th-shell-text-muted',
  tint: '--th-tint',
  ring: '--th-ring',
};

// Custom-colour inputs in the Admin Theme tab. `ring` is excluded: it is
// an rgba() value, not a hex the colour picker can edit.
export const CUSTOM_COLOUR_TOKENS = [
  'primary',
  'primaryDark',
  'primaryLight',
  'shell',
  'tint',
];

// Six presets. Emerald is the live site's own theme colour (#10B981) and
// the default. `shell` is the dark-green sidebar colour from the demo
// (#0A1A0F for Emerald); each preset gets its own dark shell so the
// sidebar follows the preset.
export const THEME_PRESETS = [
  {
    id: 'emerald',
    label: 'Emerald',
    tagline: 'The live site theme',
    tokens: {
      primary: '#10B981',
      primaryDark: '#059669',
      primaryLight: '#6EE7B7',
      primarySoft: '#D1FAE5',
      shell: '#0A1A0F',
      shellMuted: '#14301F',
      shellText: '#ECFDF5',
      shellTextMuted: '#A7F3D0',
      tint: '#F0FDF4',
      ring: 'rgba(16, 185, 129, 0.35)',
    },
  },
  {
    id: 'ocean',
    label: 'Ocean',
    tagline: 'Cool sky blue',
    tokens: {
      primary: '#0EA5E9',
      primaryDark: '#0284C7',
      primaryLight: '#7DD3FC',
      primarySoft: '#E0F2FE',
      shell: '#082A3A',
      shellMuted: '#0C3B52',
      shellText: '#F0F9FF',
      shellTextMuted: '#BAE6FD',
      tint: '#F0F9FF',
      ring: 'rgba(14, 165, 233, 0.35)',
    },
  },
  {
    id: 'sunset',
    label: 'Sunset',
    tagline: 'Warm orange',
    tokens: {
      primary: '#F97316',
      primaryDark: '#EA580C',
      primaryLight: '#FDBA74',
      primarySoft: '#FFEDD5',
      shell: '#2A1503',
      shellMuted: '#451A03',
      shellText: '#FFF7ED',
      shellTextMuted: '#FED7AA',
      tint: '#FFF7ED',
      ring: 'rgba(249, 115, 22, 0.35)',
    },
  },
  {
    id: 'violet',
    label: 'Violet',
    tagline: 'Deep purple',
    tokens: {
      primary: '#8B5CF6',
      primaryDark: '#7C3AED',
      primaryLight: '#C4B5FD',
      primarySoft: '#EDE9FE',
      shell: '#1E1033',
      shellMuted: '#2E1065',
      shellText: '#F5F3FF',
      shellTextMuted: '#DDD6FE',
      tint: '#F5F3FF',
      ring: 'rgba(139, 92, 246, 0.35)',
    },
  },
  {
    id: 'rose',
    label: 'Rose',
    tagline: 'Soft pink red',
    tokens: {
      primary: '#F43F5E',
      primaryDark: '#E11D48',
      primaryLight: '#FDA4AF',
      primarySoft: '#FFE4E6',
      shell: '#2A0A12',
      shellMuted: '#4C0519',
      shellText: '#FFF1F2',
      shellTextMuted: '#FECDD3',
      tint: '#FFF1F2',
      ring: 'rgba(244, 63, 94, 0.35)',
    },
  },
  {
    id: 'slate',
    label: 'Slate',
    tagline: 'Neutral grey blue',
    tokens: {
      primary: '#64748B',
      primaryDark: '#475569',
      primaryLight: '#CBD5E1',
      primarySoft: '#F1F5F9',
      shell: '#0F172A',
      shellMuted: '#1E293B',
      shellText: '#F8FAFC',
      shellTextMuted: '#CBD5E1',
      tint: '#F8FAFC',
      ring: 'rgba(100, 116, 139, 0.35)',
    },
  },
];

export const DEFAULT_PRESET_ID = 'emerald';

// Stored shape: settings.theme = { preset: 'emerald', custom: {} }.
// `custom` holds per-token overrides (hex strings); empty = pure preset.
export const DEFAULT_SITE_THEME = { preset: 'emerald', custom: {} };

export function isValidHex(value) {
  return typeof value === 'string' && /^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/.test(value.trim());
}

// Accepts a hex colour or an rgb()/rgba() colour (the `ring` token).
export function isValidColourValue(value) {
  if (isValidHex(value)) return true;
  if (typeof value !== 'string') return false;
  const v = value.trim();
  return /^rgba?\(\s*\d{1,3}\s*,\s*\d{1,3}\s*,\s*\d{1,3}\s*(,\s*(0|1|0?\.\d+)\s*)?\)$/.test(v);
}

export function getPreset(presetId) {
  return THEME_PRESETS.find((p) => p.id === presetId) || THEME_PRESETS[0];
}

// --- WCAG contrast helpers (round 3, dependency-free, pure) -----------
// Used to keep sidebar text readable when an admin sets a custom `shell`
// colour: the preset's light text is unreadable on a light shell, so the
// text is derived from the shell's luminance instead.

// Parse #rgb / #rrggbb → [r, g, b] (0–255), or null when not a hex.
export function hexToRgb(hex) {
  if (typeof hex !== 'string') return null;
  const v = hex.trim();
  const short = /^#([0-9a-fA-F])([0-9a-fA-F])([0-9a-fA-F])$/.exec(v);
  if (short) {
    return [
      parseInt(short[1] + short[1], 16),
      parseInt(short[2] + short[2], 16),
      parseInt(short[3] + short[3], 16),
    ];
  }
  const long = /^#([0-9a-fA-F]{2})([0-9a-fA-F]{2})([0-9a-fA-F]{2})$/.exec(v);
  if (long) {
    return [parseInt(long[1], 16), parseInt(long[2], 16), parseInt(long[3], 16)];
  }
  return null;
}

// WCAG 2.x relative luminance, 0 (black) to 1 (white). Null when not a hex.
export function relativeLuminance(hex) {
  const rgb = hexToRgb(hex);
  if (!rgb) return null;
  const linear = rgb.map((c) => {
    const s = c / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * linear[0] + 0.7152 * linear[1] + 0.0722 * linear[2];
}

// WCAG contrast ratio between two hex colours, 1 to 21. Null when either
// value is not a hex.
export function contrastRatio(fg, bg) {
  const l1 = relativeLuminance(fg);
  const l2 = relativeLuminance(bg);
  if (l1 === null || l2 === null) return null;
  const hi = Math.max(l1, l2);
  const lo = Math.min(l1, l2);
  return (hi + 0.05) / (lo + 0.05);
}

// Derived sidebar-text poles. Pure black / pure white are the only pair
// whose best-of-two contrast is ≥ 4.5:1 against EVERY shell luminance
// (worst case at the crossover is ≈ 4.58:1); near-black / near-white poles
// leave a mid-tone dead zone (luminance ≈ 0.15–0.26) where neither pole
// reaches 4.5:1.
export const DERIVED_SHELL_TEXT_LIGHT = '#FFFFFF';
export const DERIVED_SHELL_TEXT_DARK = '#000000';

export const MIN_SHELL_TEXT_CONTRAST = 4.5;

// Pick the sidebar text for a shell: keep the preset's designed text
// when it already reads (≥ 4.5:1), otherwise flip to the pure pole with
// the better contrast. Returns { value, derived }.
function deriveShellText(shellHex, presetValue) {
  const presetContrast = contrastRatio(presetValue, shellHex);
  if (presetContrast !== null && presetContrast >= MIN_SHELL_TEXT_CONTRAST) {
    return { value: presetValue, derived: false };
  }
  const light = contrastRatio(DERIVED_SHELL_TEXT_LIGHT, shellHex);
  const dark = contrastRatio(DERIVED_SHELL_TEXT_DARK, shellHex);
  if (light !== null && dark !== null) {
    return light >= dark
      ? { value: DERIVED_SHELL_TEXT_LIGHT, derived: true }
      : { value: DERIVED_SHELL_TEXT_DARK, derived: true };
  }
  return { value: presetValue, derived: false };
}

// Resolve the effective tokens for a stored theme object. Unknown preset
// ids, missing shapes and invalid custom values all fall back to the
// Emerald preset values — the site can never render with a broken theme.
//
// Round-3 guard: when a custom `shell` override is present, the preset's
// light sidebar text can go invisible on a light shell (the 2026-11-28
// morning bug). shellText / shellTextMuted are then derived from the
// shell's luminance — UNLESS the admin explicitly overrode that text token
// too, in which case their choice is respected. `derived` reports which
// text tokens were auto-flipped, so the Theme tab can say so; it is
// additive — existing callers only read `.presetId` / `.tokens`.
export function resolveSiteTheme(theme) {
  const preset = getPreset(theme && typeof theme.preset === 'string' ? theme.preset : null);
  const custom = theme && theme.custom && typeof theme.custom === 'object' ? theme.custom : {};
  const tokens = { ...preset.tokens };
  const overridden = {};
  for (const key of THEME_TOKEN_KEYS) {
    const override = custom[key];
    if (typeof override === 'string' && isValidColourValue(override)) {
      tokens[key] = override.trim();
      overridden[key] = true;
    }
  }
  const derived = { shellText: false, shellTextMuted: false };
  if (overridden.shell && isValidHex(tokens.shell)) {
    if (!overridden.shellText) {
      const d = deriveShellText(tokens.shell, preset.tokens.shellText);
      tokens.shellText = d.value;
      derived.shellText = d.derived;
    }
    if (!overridden.shellTextMuted) {
      const d = deriveShellText(tokens.shell, preset.tokens.shellTextMuted);
      tokens.shellTextMuted = d.value;
      derived.shellTextMuted = d.derived;
    }
  }
  return { presetId: preset.id, tokens, derived };
}

// CSS-variable map for a resolved token set, e.g. { '--th-primary': '#10B981', … }.
// Pass it as a React `style` prop or hand it to applySiteTheme().
export function themeCssVars(tokens) {
  const vars = {};
  for (const key of THEME_TOKEN_KEYS) {
    vars[CSS_VAR_FOR_TOKEN[key]] = tokens[key];
  }
  return vars;
}

// Write the resolved tokens onto documentElement so every `th-*` Tailwind
// class and every var(--th-*) rule on the page follows the theme. No-op
// outside a browser (node tests, SSR).
export function applySiteTheme(tokens) {
  if (typeof document === 'undefined' || !document.documentElement) return;
  const vars = themeCssVars(tokens);
  for (const [name, value] of Object.entries(vars)) {
    document.documentElement.style.setProperty(name, value);
  }
}
