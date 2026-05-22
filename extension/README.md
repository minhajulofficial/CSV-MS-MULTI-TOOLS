# CSV Tree — Image to Prompt (Chrome Extension)

Manifest V3 Chrome extension that turns any image on the web into a
clean text-to-image prompt for Midjourney / SDXL / DALL·E, powered by
the same AI providers you've already configured on
https://csvtree.pro.bd.

## What it does

- Right-click any image on any site → **Generate prompt with CSV Tree**.
- Optional hover overlay (off by default) — floating wand button on
  every image, toggle in Settings.
- All generated prompts collect in the Chrome side panel. Copy
  individually, or **Export all as `.txt`** in the same format the site
  uses (one prompt per block, newline-separated).
- Unlimited generations — you bring your own provider key, so the
  upstream rate limit is whatever the provider gives you.

## How keys work

The extension never asks you to "Sign in" or sets up a separate
account. Instead it piggybacks on the session you already have at
csvtree.pro.bd:

1. Sign in to https://csvtree.pro.bd as usual.
2. Save your Groq / Gemini / OpenAI / Mistral / OpenRouter key under
   **Settings → API Keys**.
3. A content script (only active on `csvtree.pro.bd`) reads the
   saved key from the site's `localStorage`, deobfuscates it, and
   pushes it into the extension's `chrome.storage.local`.
4. The extension uses that key to call the provider directly. Nothing
   is sent through any CSV Tree backend.

If you'd rather not visit the site, you can paste a key directly into
the side panel's onboarding screen or Settings drawer. Manual keys
take precedence over synced keys.

## Building

```bash
cd extension
npm install
npm run build
```

`dist/` is the loadable extension. To dev with hot rebuild:

```bash
npm run dev   # watches & rebuilds dist/ on every save
```

## Loading the extension

1. `npm run build`
2. Open `chrome://extensions`.
3. Top-right → **Developer mode** ON.
4. **Load unpacked** → select the `extension/dist/` folder.
5. Pin **CSV Tree** to the toolbar (puzzle icon → pin).
6. Click the icon to open the side panel.

The extension's stable ID is **`niohglhmciippohfdmfhipfbeelhmjdj`** —
this is pinned via the `key` field in `public/manifest.json` so
re-installing on a different machine yields the same ID.

## Providers

| Provider     | Model                          | Free tier                              |
|--------------|--------------------------------|----------------------------------------|
| Groq         | Llama 4 Scout vision           | 30 RPM · 14.4K req/day · 500K tok/day  |
| Gemini       | Gemini 2.0 Flash               | 10 RPM · ~1000 req/day                 |
| Mistral      | Pixtral 12B                    | 10 RPM · low daily quota               |
| OpenAI       | GPT-4o Mini                    | Paid only                              |
| OpenRouter   | Llama 3.2 11B Vision (free)    | 20 RPM · 50 req/day                    |

CORS-restricted providers (Cloudflare, NVIDIA, SambaNova) that the
site routes through `/api/proxy` are intentionally omitted from the
extension for now — proxying through an extension complicates the
permission story without adding much value while a Groq free key is
~30s to obtain.

## File layout

```
extension/
├── public/
│   ├── manifest.json          # MV3 manifest (sidePanel + contextMenus + content scripts)
│   └── icons/                 # 16/48/128 PNG (gradient wand glyph)
├── sidepanel.html             # Vite entry HTML for the side panel
├── src/
│   ├── sidepanel/             # React UI
│   │   ├── main.jsx
│   │   ├── App.jsx
│   │   └── components/        # HeaderBar, PromptList, SettingsDrawer, …
│   ├── background/
│   │   └── service-worker.js  # MV3 SW: context menu, generation pipeline
│   ├── content/
│   │   ├── hover-overlay.js   # Optional floating button on every image
│   │   ├── site-bridge-main.js     # Runs in csvtree.pro.bd's JS world
│   │   └── site-bridge-isolated.js # Forwards to chrome.runtime
│   ├── lib/
│   │   ├── providers.js       # PROVIDERS table + endpoint configs
│   │   ├── img2prompt.js      # Port of site's img2prompt pipeline
│   │   ├── image-fetch.js     # URL → base64, with auto-resize
│   │   ├── storage.js         # async wrappers around chrome.storage.local
│   │   ├── site-keys.js       # XOR deobfuscate (must match aiApi.js's salt)
│   │   ├── txt-export.js      # buildPromptTxt + chrome.downloads
│   │   └── messages.js        # message-type constants
│   └── styles/tailwind.css
├── vite.config.js
├── tailwind.config.js
├── postcss.config.js
└── package.json
```

## Privacy

- All provider calls happen client-side from the extension's own
  origin. Image bytes and keys never touch any CSV Tree server.
- The `csvtree.pro.bd` content script runs **only on that domain**;
  every other site is matched by the (separate) hover-overlay script
  which has no read access to credentials.
- Keys are stored in `chrome.storage.local`, which is scoped per
  extension and inaccessible to web pages.

## Roadmap

- **PR #2 (this PR):** Scaffold, side panel, context menu, hover
  overlay, content-script key bridge, paste-key fallback.
- **PR #3:** Optional Firebase Auth + Firestore key fetch for users
  who never visit csvtree.pro.bd. Requires the project owner to
  create a GCP OAuth client of type "Chrome Extension" bound to ID
  `niohglhmciippohfdmfhipfbeelhmjdj`.
