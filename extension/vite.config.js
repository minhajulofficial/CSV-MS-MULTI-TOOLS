// Vite config for the CSV Tree Chrome extension. Builds three
// independent bundles into dist/:
//
//   1. sidepanel.html + sidepanel.js   — the React side panel UI
//   2. background.js                    — Manifest V3 service worker
//   3. content.js                       — optional hover-overlay content script
//
// publicDir copies everything in ./public (manifest.json, icons) into
// dist/ as-is. After `npm run build` the dist/ folder is ready to
// load as an unpacked extension or zip up for the Web Store.

import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { resolve, dirname } from 'path';
import { fileURLToPath } from 'url';

const __dirname = dirname(fileURLToPath(import.meta.url));

export default defineConfig({
  plugins: [react()],
  publicDir: resolve(__dirname, 'public'),
  build: {
    outDir: resolve(__dirname, 'dist'),
    emptyOutDir: true,
    sourcemap: false,
    minify: true,
    target: 'chrome114', // sidePanel API requires Chrome 114+
    rollupOptions: {
      input: {
        sidepanel: resolve(__dirname, 'sidepanel.html'),
        background: resolve(__dirname, 'src/background/service-worker.js'),
        content: resolve(__dirname, 'src/content/hover-overlay.js'),
        'site-bridge-main': resolve(__dirname, 'src/content/site-bridge-main.js'),
        'site-bridge-isolated': resolve(__dirname, 'src/content/site-bridge-isolated.js'),
      },
      output: {
        // Background SW and content scripts need predictable filenames
        // because manifest.json references them by name. The side panel
        // HTML pulls in its JS via Vite's normal asset graph, so its
        // entry can use a hashed name.
        entryFileNames: (chunk) => {
          if (chunk.name === 'background') return 'background.js';
          if (chunk.name === 'content') return 'content.js';
          if (chunk.name === 'site-bridge-main') return 'site-bridge-main.js';
          if (chunk.name === 'site-bridge-isolated') return 'site-bridge-isolated.js';
          return 'assets/[name]-[hash].js';
        },
        chunkFileNames: 'assets/[name]-[hash].js',
        assetFileNames: 'assets/[name]-[hash][extname]',
      },
    },
  },
});
