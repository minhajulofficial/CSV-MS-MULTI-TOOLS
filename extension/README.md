# CSV Tree — Image to Prompt (Chrome Extension)

Manifest V3 Chrome extension that turns any image on the web into a
clean text-to-image prompt for Midjourney / SDXL / DALL·E, powered by
the same AI providers you've already configured on
https://csvtree.pro.bd.

## What it does

- Click the extension icon → the side panel opens on the right.
- Hit **Start Capture** — then **click any image on any tab** to capture
  it. The click is intercepted (the page doesn't navigate), the image
  is fetched, an AI prompt is generated, and the result lands in the
  side panel within a couple of seconds.
- Drop / paste / pick local image files directly in the side panel.
- Right-click an image → **Generate prompt with CSV Tree** still works
  as a per-image fallback (no Capture toggle needed).
- Optional legacy **hover wand** overlay (off by default) — a floating
  ✦ button appears on top-right of every image on hover; toggle in
  Settings if you want pre-v0.2.0 behaviour.
- All generated prompts collect in the Chrome side panel. Copy
  individually, or **Export all as `.txt`** in the same format the site
  uses (one prompt per block, newline-separated).
- Unlimited generations — you bring your own provider key, so the
  upstream rate limit is whatever the provider gives you.

## How sign-in works

The extension piggybacks on the site's existing Firebase auth — it
doesn't run its own login flow, doesn't bundle the Firebase SDK, and
doesn't need a separate OAuth client. The flow is:

1. Open the side panel. If you're not signed in yet, you'll see a
   **"Open csvtree.pro.bd to sign in"** button.
2. Click it. The site opens and (if needed) prompts you to sign in
   with Google.
3. A content-script bridge (only active on `csvtree.pro.bd`) reads
   the live Firebase user doc (uid, display name, photo URL,
   credits, plan, generations) and forwards it to the extension via
   `chrome.storage.local.userDoc`.
4. Come back to the side panel — within ~1 second you'll see your
   avatar + credit count in the header.

If the user doc updates on the site (credits granted by an admin,
monthly reset, a generation in another tab), the side panel
reflects the new state within ~4 seconds.

## How keys work

The extension is **site-only** for credentials too. There is no
"paste your key here" UI — keys are managed exclusively on
csvtree.pro.bd and mirrored in by the same bridge that handles
sign-in.

1. After signing in, save your Groq / Gemini / OpenAI / Mistral /
   OpenRouter key under **Settings → API Keys** on the site.
2. The bridge picks it up, deobfuscates it, and writes it to
   `chrome.storage.local.keys`. The extension's settings drawer
   shows it under "Synced from csvtree.pro.bd".
3. The active-provider dropdown is restricted to providers that
   actually have a synced key.

If you rotate a key on the site, the extension picks up the new one
within ~4 seconds (the bridge polls the same tab) or instantly when
the site fires a `storage` event.

## How credits work

The extension charges credits exactly like the site's Image-to-Prompt
tool: **1 credit per generated prompt**.

- After each successful generation in the extension, the service
  worker broadcasts a `csvtree-extension-credit-debit` message to
  any signed-in `csvtree.pro.bd` tab.
- That tab's `AuthContext` calls `consumeCredits(uid, 1)` on
  Firestore. The new balance bubbles back through the bridge
  within a couple of seconds and the side panel updates.
- If you have no `csvtree.pro.bd` tab open during a generation, the
  prompt still completes but the debit is best-effort — the next
  successful generation while a tab is open will catch up.
- The extension never writes to Firestore directly. All credit
  bookkeeping is the site's responsibility, so the existing
  Firestore rules apply unchanged.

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
│   │   ├── capture-mode.js         # Click-to-capture + legacy hover wand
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
  every other site is matched by the (separate) capture-mode script
  which has no read access to credentials. Capture mode is **off by
  default** — you have to flip the Start Capture pill to opt in.
- Keys are stored in `chrome.storage.local`, which is scoped per
  extension and inaccessible to web pages.

## Roadmap

- **v0.1.0:** Scaffold, side panel, context menu, hover wand,
  content-script key bridge, paste-key fallback.
- **v0.2.0:** One-click **Capture Mode** that intercepts image clicks
  on every tab, a Start Capture pill in the side-panel header, live
  in-flight "generating…" rows, drop / paste / file-pick upload in
  the side panel, page-level capture toasts.
- **v0.3.0:** Site-only credentials. Removed the manual key-paste
  UI — keys are managed exclusively on csvtree.pro.bd and mirrored
  in by the site bridge. New empty-state "Open csvtree.pro.bd"
  CTA. Prompt-length control is now a twin-slider matching the
  site's RangeSlider (50–1500, step 25; defaults 300–700, same as
  the site's GeneratorWorkbench).
- **v0.4.0 (this release):** **Account sync.** Sign-in happens on
  the site; the extension shows your avatar, display name, plan
  badge, and live credit balance in the side panel. Successful
  generations in the extension debit 1 credit from your site
  account through the bridge — same charging model as the site's
  own Image-to-Prompt tool.
- **Next:** Native Firebase Auth + Firestore in the extension for
  users who never visit csvtree.pro.bd. Requires the project owner
  to create a GCP OAuth client of type "Chrome Extension" bound to
  ID `niohglhmciippohfdmfhipfbeelhmjdj`.
