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

As of **v0.5.0** the extension runs Firebase Auth natively. There
are two ways to sign in, and either one ends up at the same Firebase
user, the same Firestore doc, and the same credit balance.

### Native (default)

1. Open the side panel — the empty state shows **"Sign in with
   Google"** as the primary CTA.
2. Click it. Chrome shows its account chooser via
   `chrome.identity.getAuthToken`. Pick your Google account and
   approve the `openid`, `email`, `profile` scopes.
3. The extension trades the Google OAuth access token for a
   Firebase session (`signInWithCredential` with
   `GoogleAuthProvider.credential(null, accessToken)`).
4. A Firestore `onSnapshot` on `users/{uid}` keeps the side panel's
   avatar / display name / plan / credits + the synced API keys in
   real time. No site tab required.

Signing in this way works on a brand-new Chrome profile that has
never visited csvtree.pro.bd — the only prerequisite is the
Chrome-Extension OAuth client wired up in `manifest.json` (see
[Configuring the OAuth client](#configuring-the-oauth-client)).

### Site bridge (fallback)

If you'd rather sign in on the website, click **"Open csvtree.pro.bd
to sign in"** in the empty state. A content-script bridge (only
active on csvtree.pro.bd) reads the live Firebase user doc and
forwards it to `chrome.storage.local.userDoc`. The side panel
reflects the bridged state within ~4 seconds.

The bridge is auto-disabled while the native session is active so
the two paths don't fight over the user doc.

## How keys work

Provider keys are still managed exclusively on csvtree.pro.bd —
there is no "paste your key here" UI in the extension. As of
**v0.5.1** the extension also no longer asks you to pick an
*active* provider: every synced key participates in an
auto-fallback rotation, mirroring the site's `generateMetadata`
behaviour.

1. Sign in (either way — native or site bridge).
2. Save one or more provider keys under **Settings → API Keys**
   on the site. Cloudflare, Groq, Gemini, Mistral, OpenAI,
   OpenRouter, NVIDIA, GitHub Models, Cohere, Together AI,
   SambaNova, and DeepInfra are all supported. The site mirrors
   the obfuscated key store to `users/{uid}.apiKeys` in Firestore
   (see `src/services/keySync.js`).
3. The extension reads `users/{uid}.apiKeys` via its own
   Firestore `onSnapshot` subscription, deobfuscates each active
   key, and writes the plaintext into `chrome.storage.local.keys`.
4. On every generation the service worker calls
   `generatePromptWithFallback` from
   `extension/src/lib/img2prompt.js` — it walks the PROVIDERS list
   in order and tries each provider the user has a key for until
   one returns a usable prompt. A 429 / auth failure / empty
   response rotates to the next provider rather than failing the
   request.
5. **Proxied providers (Cloudflare, NVIDIA)** don't send CORS
   headers so the extension routes those through the site's
   `/api/ai-proxy` serverless function. The proxy's origin
   allowlist now includes `chrome-extension://<extension-id>` so
   only this published extension can use it.

If you rotate a key on the site, the Firestore listener fires
within a second and the extension picks up the new value
immediately. If you have **no** synced keys at all, the side
panel shows a **"No API keys synced"** card pointing you back to
csvtree.pro.bd.

## How credits work

The extension charges credits exactly like the site's Image-to-Prompt
tool: **1 credit per generated prompt**.

- **Native session active:** the service worker writes directly to
  `users/{uid}` in Firestore with the same atomic
  `credits: increment(-1) / creditsUsed: increment(1) /
  generations: increment(1)` shape the site uses (see
  `src/services/userService.js::consumeCredits`). The Firestore
  rules already allow this self-decrement, so no rules change is
  needed. The new balance bubbles back through the same
  `onSnapshot` the side panel uses.
- **Site bridge session active:** the service worker broadcasts a
  `csvtree-extension-credit-debit` message to any signed-in
  `csvtree.pro.bd` tab; that tab's `AuthContext` calls
  `consumeCredits(uid, 1)` on Firestore on the extension's behalf.
  If no `csvtree.pro.bd` tab is open during a generation, the
  prompt still completes but the debit is best-effort — the next
  successful generation while a tab is open will catch up.
- Either path uses the same `consumeCredits` semantics so the two
  surfaces stay perfectly in lockstep.

## Configuring the OAuth client

Native sign-in needs a Google OAuth client of type **Chrome
Extension** wired up in the Firebase project's GCP console.

1. Open https://console.cloud.google.com/apis/credentials and pick
   the `csvtree` project (same project as `src/firebase/config.js`).
2. **Create credentials → OAuth client ID**.
3. Application type: **Chrome Extension**.
4. Application ID: **`niohglhmciippohfdmfhipfbeelhmjdj`** — the
   stable extension ID pinned by the `key` field in
   `public/manifest.json`.
5. Copy the resulting client ID and paste it into
   `public/manifest.json` → `oauth2.client_id`.

The scopes `openid`, `email`, `profile` are already declared.
Firebase Auth accepts a Google access token for any client in the
same GCP project, so no separate Firebase OAuth setup is needed.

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
│   │   ├── firebase.js        # Firebase init (Auth + Firestore, IndexedDB persistence)
│   │   ├── native-auth.js     # chrome.identity ↔ Firebase Auth bridge, consumeCredits
│   │   ├── native-sync.js     # onSnapshot → chrome.storage.local sync controller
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
- Native sign-in only requests `openid`, `email`, `profile` from
  Google — the minimum needed to identify you to Firebase Auth.
  No Drive / Gmail / Calendar / Contacts scope is ever requested.
  Firebase Auth state is persisted to IndexedDB scoped to this
  extension's origin and is wiped when you click Sign out.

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
- **v0.4.0:** **Account sync.** Sign-in happens on the site; the
  extension shows your avatar, display name, plan badge, and live
  credit balance in the side panel. Successful generations in the
  extension debit 1 credit from your site account through the
  bridge — same charging model as the site's own Image-to-Prompt
  tool.
- **v0.5.0:** **Native Firebase Auth + Firestore.** Sign in with
  Google directly inside the extension via
  `chrome.identity.getAuthToken` — no site visit required. The
  side panel runs its own `onSnapshot` on `users/{uid}` for live
  credits + plan + apiKeys. Credit debits are issued straight to
  Firestore from the service worker; the site bridge stays as a
  fallback when no native session is active.
- **v0.5.4 (this release):** **Clear / Reload moved to the main
  header.** The Clear-prompts and Reload-extension buttons were
  previously in the Settings drawer (v0.5.2), but having to open
  Settings every time you wanted to wipe a finished batch felt
  fussy. They now live on row 2 of the side-panel header, next to
  the prompt count, with a "CLEAR" / "RELOAD" label. The Clear
  button is disabled when no prompts are collected; both confirm
  before destructive actions. The Settings drawer keeps the heavier
  "Clear all data + reload" (factory reset) in its Danger zone for
  the cases where you want to wipe every chrome.storage.local key
  at once.
- **v0.5.3:** **Admin-controlled credit policy.**
  Whether the extension charges credits per generation — and how
  many — is now configured from `/admin → Extensions → Credit
  policy` on csvtree.pro.bd. The SW subscribes to the
  `settings/extension` Firestore doc via `onSnapshot`, mirrors it
  into `chrome.storage.local.extensionConfig`, and gates every
  debit on `chargeCredits && creditsPerGeneration > 0`. Default
  is **free, 0 credits** — if the admin never visits the
  card, no user is ever charged. A pip in the side-panel header
  shows the current policy ("Free" green or "N cr/gen" amber)
  so users always know the cost before they click. Same gate
  applies whether the SW debits natively (chrome.identity Firebase
  session) or falls back to the site bridge.
- **v0.5.2:** **Manual Save + maintenance actions.**
  Settings no longer auto-commit on every keystroke / toggle. A
  sticky **Save settings** bar at the bottom of the drawer commits
  the entire draft on click, and shows a "No changes" / "Saved"
  state otherwise. Added a **Reload extension** button (wraps
  `chrome.runtime.reload()`) for when the SW gets wedged, and a
  **Clear all data + reload** danger-zone button that wipes every
  chrome.storage.local key and restarts the extension — useful as
  a one-click factory reset. A new **Clear collected prompts**
  button removes only the captured prompt rows without touching
  keys or settings.
- **v0.5.1:** **Auto-fallback across every synced
  provider.** Removed the "Active provider" dropdown — whatever
  keys the user has on csvtree.pro.bd are tried in PROVIDERS
  order until one returns a usable prompt. Added Cloudflare,
  NVIDIA, GitHub Models, Cohere, Together AI, SambaNova, and
  DeepInfra to the extension's catalogue (12 vision providers
  total). Proxied providers (Cloudflare, NVIDIA) route through
  the site's `/api/ai-proxy`, whose origin allowlist now accepts
  the extension's `chrome-extension://` origin. Empty-state copy
  rewritten to clearly tell the user to add at least one key on
  the site when none are synced.
- **Next:** Adobe Stock / Shutterstock / Freepik metadata
  generation (title, keywords, description, CSV export) directly
  in the side panel.
