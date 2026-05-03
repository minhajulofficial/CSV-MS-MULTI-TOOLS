---
name: testing-csvtree
description: Test the AI metadata/prompt generation flow on csvtree.vercel.app end-to-end. Use when verifying changes to src/services/aiApi.js, src/components/GeneratorControls.jsx, or favicon/branding assets.
---

# Testing csvtree (microstock metadata generator)

## Live URLs
- Production: https://csvtree.vercel.app
- Vercel previews are auto-built per PR; the URL is posted by `vercel[bot]` in the PR conversation.

## Devin Secrets Needed
- `GROQ_API_KEY` — Groq Llama-4 Scout vision key (free tier ~500K TPD). Best default for tests.
- `GEMINI_API_KEY` — optional; only needed to verify quota-fallback paths (free-tier limits are very low: 5–20 RPD on heavy models).
- `MISTRAL_API_KEY` / `OPENROUTER_API_KEY` — optional fallbacks.

## Login
- Admin user (kept by repo owner): `minhajulofficial.bd@gmail.com` / `admin1122`. Has unlimited credits. The owner is fine with this account being used for automated testing.
- Sign in via the avatar / SIGN IN button in the top-right header → email + password fields → submit.

## Adding the API key
The app stores keys in **browser localStorage**, never in env vars. Even if `GROQ_API_KEY` is set in your shell, the website cannot see it. Steps:
1. After login, click `API KEYS` in the Controls panel header.
2. Paste the key into the matching provider input → click `+` to add.
3. The provider should flip to Active / Healthy.

## Reaching each tested feature
- Mode tabs are inside the Controls panel header: `METADATA` (default) and `PROMPT` (img2prompt). The unused `Sidebar.jsx` does NOT control mode — only `GeneratorControls.jsx` does.
- All sidebar options (Prefix, Suffix, Negative Title Words, Negative Keywords, Negative Prompt Words, White Background, Camera Parameters, Prompt Length) live in this same Controls panel and are persisted to localStorage on every change.

## Critical gotcha — verify post-processed output, not LLM compliance
Vision LLMs (Groq Llama-4 Scout, Gemini Flash) routinely ignore prompt instructions like "start title with X" or "return plain text only". The codebase has a deterministic layer at `src/services/aiApi.js:enforceUserSettings()` that runs AFTER parsing and:
- Forces prefix/suffix on the title (and on the img2prompt prompt).
- Strips banned words via case-insensitive word-boundary regex.
- Filters banned keywords from the keywords array.
- Clamps img2prompt prompt at `promptLength`.

For img2prompt mode there is also `extractImg2PromptText()` (added in PR #25) that salvages the `prompt` field from JSON responses (Groq especially loves to wrap output in `{prompt, negative_prompt, style_raw, aspect_ratio}`).

**A passing test must therefore set values that the LLM would never produce on its own** — e.g. an unusual prefix like `ZZTEST` proves `applyAffix` ran rather than the LLM cooperating by chance.

## Fast adversarial test recipe (5–10 min)
1. Login → add Groq key → switch active provider to Groq.
2. **Metadata mode:** Set Prefix=`ZZTEST `, Negative Title Words=`beautiful, stunning, amazing`, Negative Keywords=`nsfw, watermark`. Upload any JPG. Generate. Assert:
   - Title starts with `ZZTEST ` (case-insensitive)
   - Title contains none of the banned words (word-boundary)
   - Keywords array contains neither `nsfw` nor `watermark`
3. **PROMPT mode:** Set Prompt Length to 300, keep Prefix=`ZZTEST`. Upload any JPG. Generate. Assert:
   - Result text first non-whitespace char is A–Z (NOT `{`)
   - Result contains none of `"prompt":`, `"negative_prompt":`, `"style_raw":`, `"aspect_ratio":`
   - Result length ≤ 300 chars (clamp working)

## Verifying the favicon shape (rounded vs square) without eyeballing
The browser tab is too small to read reliably. Instead probe alpha at the corners and center of the live ICO:
```bash
curl -s -o live.ico https://csvtree.vercel.app/favicon.ico
python3 -c "from PIL import Image
img=Image.open('live.ico').convert('RGBA').resize((256,256))
for xy in [(2,2),(253,2),(253,253),(128,128)]: print(xy, img.getpixel(xy))"
```
A Devin-style **circle** has all four corners alpha=0 and center alpha=255. A square has alpha=255 at all four corners.

## Quota / rate-limit failure modes
If you see `"All providers/keys failed"` with quota messages: the active key has hit a daily limit. The cooldown logic (`cooldownForError` in aiApi.js) will park the key for 1 hour on a daily-quota signal, or longer if the provider's `"retry in Xs"` hint exceeds 1 hour. A successful retry usually requires either a fresh key or waiting out the hint window.

Free-tier daily limits to remember:
- Gemini 2.5-flash: ~20 req/day. Lite variants: 250–1000+ req/day.
- Groq Llama-4 Scout: ~500K TPD per org (shared across keys in the same org).

## Where the bodies are buried
- Mode/options state: `src/components/GeneratorWorkbench.jsx:25–60`.
- All options-→ AI request mapping: `buildOptions()` at `GeneratorWorkbench.jsx:136`.
- Toggle UI: `GeneratorControls.jsx`. The slider for Prompt Length is at lines 159–167 (range 100–1000, step 50, default 500).
- AI provider call + key rotation: `aiApi.js:generateMetadata()` (~line 900). Per-provider call funcs: `callGroq`, `callGemini`, `callMistral`, `callOpenAI`, `callOpenRouter`.
- Post-processing: `enforceUserSettings()` at the bottom of `aiApi.js`.
- Result card render: `src/components/UploadCard.jsx:319–360`. Note the `mode === 'img2prompt' ? <plain prompt> : <title/keywords/desc>` branch.
