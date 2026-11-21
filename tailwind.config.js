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
      },
    },
  },
  plugins: [],
}
