---
name: testing-csvtree
description: End-to-end testing for the csvtree microstock metadata generator UI on https://csvtree.vercel.app. Use when validating AI-provider changes (Groq, Gemini, Cloudflare Workers AI), API Keys modal flows, or generation result cards. Covers the auto-fallback gotcha, Vercel preview auth, bundle hash verification, and the hard-reload requirement.
---

# Testing csvtree.vercel.app

## App overview
React SPA hosted on Vercel. Production: https://csvtree.vercel.app/. Backend is a single Vercel serverless function `api/ai-proxy.js` that proxies CORS-blocked AI providers (Cloudflare Workers AI, NVIDIA NIM). User keys are stored client-side in localStorage. Login is required for most flows (login-gate added in PR #41).

## Devin secrets needed
- `CLOUDFLARE_AI_KEY` (plain) — formatted as `ACCOUNT_ID:API_TOKEN`. Cloudflare API token with Workers AI permissions, plus the account ID. Can be created at https://dash.cloudflare.com/profile/api-tokens (Workers AI template).
- Admin app login: `minhajulofficial.bd@gmail.com` (the account has admin-injected fallback keys for Groq + Gemini). Password is provided by the user per-session.
- Other providers (Groq, Gemini) are usually not needed since the admin account already has admin-injected keys for them.

## Test environment access
- **Prod**: https://csvtree.vercel.app/ — use this to validate merged changes.
- **Vercel preview deployments are auth-locked (HTTP 401)**. They cannot be tested without a Vercel account on the project. Workflow: merge to `devin/initial-ui` (the default branch) → wait for prod redeploy → test on prod.
- **Verify the redeploy completed** before testing. Vercel emits a freshly hashed bundle on every deploy:
  ```bash
  curl -sL https://csvtree.vercel.app/index.html | grep -oE 'main\.[a-f0-9]+\.js' | head -1
  ```
  Compare against the previous hash. The new bundle's content can be inspected by:
  ```bash
  curl -sL https://csvtree.vercel.app/static/js/<new-hash>.js | grep -oE '<fix-marker-string>'
  ```
  Pick a unique-ish string from your fix as the marker (e.g. `JSON.stringify(...response)`).

## ⚠️ Hard-reload required for already-open tabs
Vercel serves cache-busted hashed bundles, but `index.html` is `cache-control: no-store, max-age=0` only — and the *index.html the browser has* may be stale until the tab is hard-reloaded. **If your tab was open before the deploy, hard-reload (`Ctrl+Shift+R` / `Cmd+Shift+R`) before testing**, otherwise you'll be running the pre-fix bundle and your test will incorrectly fail. Verify in DevTools Console:
```js
Array.from(document.scripts).map(s => s.src).filter(s => s.includes('main.'))
```

## ⚠️ Auto-fallback gotcha (most important)
The API Keys modal has an `Auto-fallback` checkbox (default ON). When ON, generation rotates across every provider that has at least one key. The admin test account has admin-injected fallback keys for Groq and Gemini — so even if your target provider's `callXyz` function throws, those silently succeed and the user-visible UI shows a populated metadata card. **This silently masked the Cloudflare bug during PR #42 verification.**

**When validating a provider-specific change, you MUST set Auto-fallback to OFF in the API Keys modal sidebar.** Helper text confirms: *"Use only <Provider>. If every key for this provider fails, the generation will stop instead of switching providers."*

If you can't easily disable auto-fallback (e.g., you don't have access to the modal at the moment), the alternative is to inspect `window.__lastAttemptPlan` or look at the Network tab to confirm only the target provider's endpoint was hit.

## Provider-specific notes

### Cloudflare Workers AI
- Endpoint: `https://api.cloudflare.com/client/v4/accounts/{ACCT}/ai/run/@cf/meta/llama-4-scout-17b-16e-instruct` (native, NOT the OpenAI-compat one — that endpoint silently drops `image_url` parts).
- Request goes through `/api/ai-proxy` (Vercel serverless function) for CORS reasons. The proxy passes responses verbatim.
- **For metadata-mode prompts (asking for JSON output), `result.response` comes back as a parsed JSON object, not a string.** The provider call must `JSON.stringify` it before returning so downstream `parseMetadataResponse` can re-parse it.
- For img2prompt mode (plain text prompt), `result.response` is a string.
- Key format: `ACCOUNT_ID:API_TOKEN` (colon-separated). Account ID is the long hex string in your Cloudflare dashboard URL.

### Groq, Google Gemini
- Standard OpenAI-compat clients. Browser-direct CORS works. No proxy needed.
- Both providers have Free-tier rate limits that may surface as `429` or `daily-quota` errors during testing — `withRetry` wraps each provider call but persistent quota errors will surface in the UI.

## Test plan template (for any provider change)
1. **Pre-checks**: confirm bundle hash on prod includes your fix marker; hard-reload any open tabs.
2. **Adversarial setup**:
   - Open API Keys modal → select target provider.
   - Confirm only the user-provided key for that provider is saved.
   - **Toggle Auto-fallback to OFF.** Verify label updates to `Auto-fallback (OFF)` and helper text references only the target provider.
   - Close modal. Workbench Controls subtitle should match the target provider name.
3. **Trigger flow**: drag-and-drop or browse-pick one real photographic JPG, click `Generate All (1)` (Metadata mode, Adobe Stock platform — defaults).
4. **Assertions**:
   - Result card has non-empty Title (≥ 4 words), Keywords (≥ 10).
   - Success modal `Metadata Generated!` appears.
   - No red error banner saying `Empty response from <provider>.` or `All providers/keys failed.`
   - DevTools Network tab (optional) shows POST to the expected endpoint returning HTTP 200.

## Common UI paths
- API Keys modal: workbench sidebar `Controls` panel → click `API KEYS` button.
- Auto-fallback toggle: API Keys modal sidebar (left column), labeled `Auto-fallback (ON)` or `Auto-fallback (OFF)`.
- Provider selection: API Keys modal sidebar (left column), `Providers` list.
- File upload: workbench main area, `UPLOAD FILES` drop zone — drag-drop or click `browse`.
- Generate: blue `Generate All (1)` button next to `Clear All`.
- Result card appears below upload area, with Title and Keywords textareas.

## Pitfalls
- Don't curl provider endpoints from the browser — same-origin policy blocks Cloudflare. Use `/api/ai-proxy` if absolutely needed.
- Don't use `gh` CLI — repo is configured for the built-in git tools.
- Don't push directly to `devin/initial-ui` (default branch). Always create `devin/<timestamp>-<descriptor>` branches and open PRs against `devin/initial-ui`.
- Don't trust auto-fallback ON results when validating a provider-specific change — see gotcha above.
