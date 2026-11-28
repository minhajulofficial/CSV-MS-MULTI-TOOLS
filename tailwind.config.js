/** @type {import('tailwindcss').Config} */
module.exports = {
  content: ["./src/**/*.{js,jsx,ts,tsx}"],
  darkMode: 'class',
  theme: {
    extend: {
      fontFamily: {
        // Inter renders Latin glyphs; Noto Sans Bengali falls in for any
        // Bangla codepoints automatically, so the same class works for both
        // languages without us tagging spans.
        sans: ['Inter', '"Noto Sans Bengali"', 'system-ui', '-apple-system', 'sans-serif'],
        // Headings / numbers (demo): Plus Jakarta Sans, Inter fallback.
        display: ['"Plus Jakarta Sans"', 'Inter', '"Noto Sans Bengali"', 'system-ui', 'sans-serif'],
        // Keys / IDs / code (demo): JetBrains Mono.
        mono: ['"JetBrains Mono"', 'ui-monospace', 'SFMono-Regular', 'monospace'],
      },
      colors: {
        brand: {
          DEFAULT: '#22c55e',
          light: '#4ade80',
          dark: '#16a34a',
        },
        // Site theme tokens (redesign round 1, FIXED round 2): each value
        // is a CSS variable set on documentElement by ThemeContext, so the
        // whole site recolours when the admin picks another preset. Never use
        // an opacity modifier on these (bg-th-primary/20 renders as
        // rgb(var(--th-primary) / 0.2) — invalid, the variable holds hex).
        //
        // ROUND-2 FIX (sidebar invisible in light mode, live 2026-11-28):
        // the keys MUST be kebab-case strings. Tailwind v3.4 uses config
        // colour keys VERBATIM — a camelCase key like `shellText` does NOT
        // produce a `shell-text` utility, so `text-th-shell-text` matched
        // nothing in the built CSS and sidebar text inherited the page
        // colour (gray-900 in light mode → invisible on the dark shell).
        // Proven by probe: old config generated 5 th-* utilities, kebab
        // keys generate all 12 (incl. text-th-shell-text-muted).
        th: {
          primary: 'var(--th-primary)',
          'primary-dark': 'var(--th-primary-dark)',
          'primary-light': 'var(--th-primary-light)',
          soft: 'var(--th-primary-soft)',
          shell: 'var(--th-shell)',
          'shell-muted': 'var(--th-shell-muted)',
          'shell-text': 'var(--th-shell-text)',
          'shell-text-muted': 'var(--th-shell-text-muted)',
          tint: 'var(--th-tint)',
        },
      },
    },
  },
  plugins: [],
}
