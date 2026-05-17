---
name: testing-ai-workbench
description: End-to-end testing recipe for the CSV Tree AI workbench (Prompt Generator, Metadata Generator, img2prompt). Use when verifying changes to GeneratorWorkbench / GeneratorControls / aiApi.js, or any change to provider-key handling.
---

# Testing the CSV Tree AI workbench (img2prompt + metadata)

This skill captures the non-obvious bits of testing the AI workbench so a future session doesn't have to re-derive them.

## Required secrets

- `GOOGLE_AI_API_KEY` (Gemini) — the only key that consistently works for `img2prompt` mode since the repo went Gemini-only for image-side flows in PR #79. The user has historically provided this inline; if it's not in env, ask for it via `request_secret` (type: plain, scope: user).
- For shell-only tests of `mode === 'image-text'` (metadata generation from images), any LLM provider key works.

## Local server setup

```bash
cd /home/ubuntu/repos/microstock-metadata-generator-ui
CI=true npm run build
npx serve -s build -l 3000
```

Then open `http://localhost:3000/` in the existing Chrome (CDP at `localhost:29229`). Sign in as the admin account so credits = Infinity and the credit gate doesn't fire between test cases.

## App localStorage schema (testing-relevant keys)

| Key | Purpose | Format |
|-----|---------|--------|
| `csvtree_api_keys_v2` | Saved API keys per provider | `{ [provider]: [{ id, value: <obfuscated>, status: 'active'\|'healthy'\|'unhealthy', addedAt, lastUsed }] }` |
| `csvtree_ai_provider` | Currently-selected provider | string e.g. `'gemini'`, `'groq'`, `'openai'` |
| `csvtree_auto_fallback` | Cross-provider failover toggle | `'1'` or `'0'`. Turn OFF for deterministic tests. |
| `csvtree_workbench_settings` | Slider values, toggles, prefix/suffix | JSON blob (see `DEFAULT_SETTINGS` in `GeneratorWorkbench.jsx`) |
| `csvtree_theme` | Light / dark mode | `'light'` or `'dark'` |

## API-key obfuscation

Keys in `csvtree_api_keys_v2` are XOR-cycled with a salt then base64-wrapped. To inject a key programmatically (skipping the UI modal):

```js
const SALT = 'csvtree-2026-key-store';
function obfuscate(text) {
  const out = [];
  for (let i = 0; i < text.length; i++) {
    out.push(String.fromCharCode(text.charCodeAt(i) ^ SALT.charCodeAt(i % SALT.length)));
  }
  return btoa(unescape(encodeURIComponent(out.join(''))));
}
// Then write:
localStorage.setItem('csvtree_api_keys_v2', JSON.stringify({
  gemini: [{
    id: 'k_test_' + Math.random().toString(36).slice(2, 8),
    value: obfuscate(YOUR_KEY),
    status: 'active',
    addedAt: Date.now(),
    lastUsed: 0,
  }],
}));
localStorage.setItem('csvtree_ai_provider', 'gemini');
localStorage.setItem('csvtree_auto_fallback', '0');
// Reload so React re-reads the store.
```

The salt and algorithm live in `src/services/aiApi.js` (search for `OBFUSCATION_SALT`). If that file changes, update this block too.

## Driving React-controlled inputs from Playwright

All number / range inputs in `GeneratorControls.jsx` are React-controlled. A naive `el.value = 'x'` won't fire React's synthetic change handler. Use the native value setter:

```python
page.evaluate("""(args) => {
  const inputs = document.querySelectorAll('input[type="number"]');
  const el = inputs[args[0]];
  const proto = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value');
  proto.set.call(el, String(args[1]));
  el.dispatchEvent(new Event('input', { bubbles: true }));
  el.dispatchEvent(new Event('change', { bubbles: true }));
}""", [idx, value])
```

The RangeSlider enforces a `min < max - 50` invariant on every change, so if you're setting both bounds, **widen MAX first** (e.g. set MAX to its ceiling 1500), then set MIN, then set MAX. Otherwise MIN may clamp to (currentMAX − 50) before you've moved MAX.

## Triggering generation programmatically

File input is hidden behind a drop zone but accessible via Playwright's `set_input_files`:

```python
page.set_input_files('input[type="file"]', '/absolute/path/to/image.jpg')
```

Then click "Generate All" by text match. A sample image with non-trivial visual content (so vision models produce 500+ chars naturally) lives at `build/banner-bg.jpg` after `npm run build`.

## Waiting for img2prompt completion correctly

Do **not** wait on the first span matching `/^\d+ chars$/` — that regex also matches the pre-generation `0 chars` placeholder badge that renders before the user clicks Generate. Wait for **all three** signals:

1. `.animate-spin` is gone (the entry's `processing` flag is false).
2. At least one `<textarea>` has non-empty value (the result actually populated).
3. A span matching `^target \d+[\u2013-]\d+` exists with the bounds you just set (proves the badge metadata is for the current generation, not a stale one).

The success modal "Prompts Generated!" pops up afterwards — dismiss it by clicking a button whose text matches `/^close$/i` before taking screenshots.

## Forcing the "undershoot retry" path

The retry in `generateMetadata` (`mode === 'img2prompt'`) only fires when the LLM's first response is shorter than `promptBoundsMin`. Detail-rich photos (architecture, busy scenes) won't trigger it because Gemini happily expands. To force it, use a near-solid-colour image or a single-subject image with simple background, set `promptLengthMin >= 900`, and watch for a second `generativelanguage.googleapis.com/v1beta/models/.../generateContent` request in the Network tab.

## Things that look broken but aren't

- **Pre-generation `0 chars` green badge.** The result card always renders the char-count widget. Before generation, `entry.result` is `null`, so `charCount = 0` and `result?.promptBoundsMin` is `undefined` → `inBounds === true` → green. Cosmetic, not a regression.
- **Sliders show 50–1500 hard limits.** That's by design (`GeneratorControls.jsx`). Don't "fix" it.
- **Saved settings include a stale legacy `promptLength` field after migration.** `loadSettings` honours the new `promptLengthMin/Max` if present, so the residual legacy field is harmless. The migration is one-way and intentionally idempotent.

## Devin Secrets Needed

- `GOOGLE_AI_API_KEY` — Gemini key for live img2prompt tests. Save with `should_save=true`, `save_scope='user'` (it's tied to the human owner's Google Cloud project, not the org).
