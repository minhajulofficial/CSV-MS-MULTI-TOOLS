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
        // Site theme tokens (redesign round 1): each value is a CSS
        // variable set on documentElement by ThemeContext, so the whole
        // site recolours when the admin picks another preset. Never use
        // an opacity modifier on these (bg-th-primary/20 renders as
        // rgb(var(--th-primary) / 0.2) — invalid, the variable holds hex).
        th: {
          primary: 'var(--th-primary)',
          primaryDark: 'var(--th-primary-dark)',
          primaryLight: 'var(--th-primary-light)',
          soft: 'var(--th-primary-soft)',
          shell: 'var(--th-shell)',
          shellMuted: 'var(--th-shell-muted)',
          shellText: 'var(--th-shell-text)',
          shellTextMuted: 'var(--th-shell-text-muted)',
          tint: 'var(--th-tint)',
        },
      },
    },
  },
  plugins: [],
}
