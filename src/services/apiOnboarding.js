// Pure helpers for the API onboarding task (PLAN.md §4.6).
// No React, no browser APIs, no key material — safe to unit-test in Node.
// Callers pass only counts / masked status, never key values.

// Tools that use backend AI / backend APIs and therefore need the user
// to have completed API onboarding (user decision 2026-12-27: "jei
// tools gulo use korte backend e AI ase ta use korte parbe na" until
// the API Hub task is complete). Audited 2026-12-27:
//   generator       generateMetadata/generateBulk (aiApi -> /api/ai-pool)
//   promptGenerator runVisionAi polish + AutoEngine
//   adobeTracker    /api/adobe-tracker (Apify) + server-AI prompt button
//   svgVectorizer   Magic Layer Pro runVisionAi redraw
//   iconBuilder     runVisionAi AI icon drawing
//   cartoonStory    runVisionAi story + Gemini/Azure TTS (/api/ai-pool)
//   videoMaker      runVisionAi ad copy + AI voice (TTS chain)
//   businessAdImage runVisionAi AI headline
//   upscaler        Server AI Real-ESRGAN via /api/upscale (HF Space)
// Purely client-side tools (bgRemover, converter, stockBuilder,
// palette, bento, pdfTools, …) are deliberately NOT here — they do
// their work locally and must stay unlocked. The chatbot is also NOT
// here: it runs on the admin's key (settings.chatbot.apiKey).
export const API_KEYED_TOOLS = [
  'generator', 'promptGenerator', 'adobeTracker', 'svgVectorizer',
  'iconBuilder', 'cartoonStory', 'videoMaker', 'businessAdImage',
  'upscaler',
];

// Default English notice for the API section (PLAN.md §7). The admin can
// override it via settings.apiOnboarding.notice (canonical key; the older
// `noticeText` alias is accepted too).
export const DEFAULT_API_NOTICE =
  'Your API keys power your own generations first. When you add a key here, an encrypted copy joins our shared pool so other members can keep working if their own key hits its limit — and their keys do the same for you. Keys are stored encrypted and are never shown to other users. You can remove your keys at any time.';

// Admin-configurable onboarding settings, read from settings/app.
// `requiredKeysPerProvider` is clamped to the admin range 1–3.
export function getOnboardingConfig(settings) {
  const raw = settings?.apiOnboarding || {};
  const requiredRaw = Number(raw.requiredKeysPerProvider);
  const required = Number.isFinite(requiredRaw)
    ? Math.max(1, Math.min(3, Math.floor(requiredRaw)))
    : 2;
  const bonusRaw = Number(raw.completionBonusCredits);
  // `0` is a valid admin choice (no bonus); only missing/invalid falls
  // back to the 100-credit default (aligned with userService normaliser).
  const noticeRaw =
    typeof raw.notice === 'string' && raw.notice.trim()
      ? raw.notice.trim()
      : typeof raw.noticeText === 'string' && raw.noticeText.trim()
        ? raw.noticeText.trim()
        : '';
  return {
    enabled: raw.enabled === true,
    requiredKeysPerProvider: required,
    completionBonusCredits: Number.isFinite(bonusRaw) && bonusRaw >= 0 ? Math.floor(bonusRaw) : 100,
    tutorialVideoUrl: typeof raw.tutorialVideoUrl === 'string' ? raw.tutorialVideoUrl.trim() : '',
    noticeText: noticeRaw || DEFAULT_API_NOTICE,
  };
}

// `counts`: { [providerId]: number of saved user keys }.
// `enabledProviders`: array of provider objects (at least `{ id }`).
// Complete when every enabled provider has >= `required` user keys.
// With no enabled providers there is nothing to add, so it is complete.
//
// VERIFIED-COUNTS CONTRACT: `counts` must be VERIFIED counts (see
// verifiedKeyCounts() below) — never raw saved-key counts. An
// unverified key must not complete the quest or unlock the bonus; the
// server (api/ai-pool.js completeHandler) enforces the same rule on
// its own mirror copy, so a client that passed raw counts would be
// contradicted by the server at claim time.
export function isOnboardingComplete(counts, required, enabledProviders) {
  const list = Array.isArray(enabledProviders) ? enabledProviders : [];
  if (!list.length) return true;
  const req = Math.max(1, Number(required) || 1);
  return list.every((p) => (Number(counts?.[p.id]) || 0) >= req);
}

// { [providerId]: how many more keys are still needed } (0-entries omitted).
export function missingKeys(counts, required, enabledProviders) {
  const list = Array.isArray(enabledProviders) ? enabledProviders : [];
  const req = Math.max(1, Number(required) || 1);
  const out = {};
  for (const p of list) {
    const have = Number(counts?.[p.id]) || 0;
    if (have < req) out[p.id] = req - have;
  }
  return out;
}

// Overall progress across all enabled providers.
export function onboardingProgress(counts, required, enabledProviders) {
  const list = Array.isArray(enabledProviders) ? enabledProviders : [];
  const req = Math.max(1, Number(required) || 1);
  const total = list.length * req;
  const added = list.reduce(
    (sum, p) => sum + Math.min(Number(counts?.[p.id]) || 0, req),
    0,
  );
  return {
    added,
    total,
    percent: total > 0 ? Math.round((added / total) * 100) : 100,
    complete: total === 0 || added >= total,
  };
}

// Split per-provider key entries into verified counts (quest-eligible)
// and unverified counts (saved but not yet verified).
// `entriesByProvider`: { [providerId]: [{ verified, lastUsed, ... }] }.
// A key counts as verified when a live probe passed it
// (verified === 'verified') OR it has a successful generation on record
// (lastUsed > 0 — legacy keys that work but were never probed).
// Anything else is unverified: it shows as "Added — not verified yet"
// and never completes a quest step. Pure + unit-tested; callers pass
// masked status only, never key values.
export function verifiedKeyCounts(entriesByProvider) {
  const counts = {};
  const unverifiedCounts = {};
  for (const [providerId, list] of Object.entries(entriesByProvider || {})) {
    let verified = 0;
    let unverified = 0;
    for (const entry of Array.isArray(list) ? list : []) {
      if (!entry || typeof entry !== 'object') continue;
      if (entry.verified === 'verified' || Number(entry.lastUsed) > 0) verified += 1;
      else unverified += 1;
    }
    counts[providerId] = verified;
    unverifiedCounts[providerId] = unverified;
  }
  return { counts, unverifiedCounts };
}

// The gate decision used by useToolGate and by tool pages.
// User decision 2026-12-27: "shobaike API Hub task kortei hobe,
// bypass noy" — EVERY non-admin user must complete the quest for
// backend-AI tools, including Pro / Included-API plans (no plan
// bypass; `includedApi` is accepted for call-site compatibility and
// deliberately ignored). Admins are never gated. `apiMode` 3
// (admin-only) and admin-disabled onboarding still void the quest
// (admin configuration, not a user bypass); a missing completion
// flag means incomplete (PLAN §3.4 — no grandfathering).
// Counts are NOT consulted here: the live userDoc flag is the source of
// truth for the lock, because key counts live in per-device localStorage
// and only the flag is server-verified (see api/onboarding-complete.js).
export function shouldGateTool({ toolKey, settings, userDoc, isAdmin, apiMode, includedApi }) {
  if (!API_KEYED_TOOLS.includes(toolKey)) return false;
  if (isAdmin) return false;
  if (Number(apiMode) === 3) return false;
  void includedApi; // no Included-API/Pro bypass (2026-12-27)
  const cfg = getOnboardingConfig(settings);
  if (!cfg.enabled) return false;
  if (userDoc?.apiOnboardingComplete === true) return false;
  return true;
}

// ── Claim-response interpretation (PLAN4) ─────────────────────────────
// The server (/api/onboarding-complete, api/ai-pool.js completeHandler)
// replies in one of these shapes — the grant contract is: bonus once,
// in one transaction. The client must NEVER claim success on a reply
// that is not a grant:
//
//   { ok: true, complete: true, bonusGranted: N, already: false }
//       first grant — N is the SERVER's granted amount (0 is legitimate
//       when the admin set the bonus to 0)
//   { ok: true, complete: true, bonusGranted: 0, already: true }
//       bonus already granted (flag set, or lost a racing double-submit)
//   { ok: true, complete: true, bonusGranted: 0, already: true, admin: true }
//       admin bypass (the quest never shows the claim button to admins,
//       but the shape exists)
//   { ok: true, complete: false, missing: { [id]: n, apify?: 1 } }
//       incomplete — `missing` is the authoritative list
//   { ok: true, complete: false, reason: 'disabled' }
//       onboarding turned off by the admin
//   { ok: false, error, code } — 401 / 503, message in `error`
//
// An earlier version read data.bonusCredits (a field the server never
// sends) and never checked data.complete, so it toasted "Setup
// complete — 100 credits added." on ANY ok:true reply, including
// complete:false + missing and already:true. That must never happen
// again: only a `granted` status may claim credits were added, and
// only with the server's amount.
//
// `configuredBonus` is used ONLY when the server omits bonusGranted
// entirely (defensive — the current server always sends it).
export function interpretClaimResponse(data, configuredBonus) {
  const d = (data && typeof data === 'object' && !Array.isArray(data)) ? data : {};
  if (d.ok === false) {
    return {
      status: 'error',
      granted: 0,
      missing: {},
      message: String(d.message || d.error || 'Setup could not be completed. Try again.'),
    };
  }
  if (d.complete === false) {
    if (d.reason === 'disabled') {
      return {
        status: 'error',
        granted: 0,
        missing: {},
        message: 'API setup is turned off — there is no bonus to claim right now.',
      };
    }
    const missing = (d.missing && typeof d.missing === 'object' && !Array.isArray(d.missing))
      ? d.missing
      : {};
    return { status: 'incomplete', granted: 0, missing, message: '' };
  }
  if (d.complete === true) {
    if (d.already === true || d.admin === true) {
      return { status: 'already', granted: 0, missing: {}, message: '' };
    }
    const serverAmount = Number(d.bonusGranted);
    const granted = Number.isFinite(serverAmount)
      ? serverAmount
      : (Number(configuredBonus) || 0);
    return { status: 'granted', granted, missing: {}, message: '' };
  }
  return {
    status: 'error',
    granted: 0,
    missing: {},
    message: 'Unexpected response from the server. Try again.',
  };
}

// Turn a server `missing` map into plain words for the error shown to
// the user: 'Groq (1 more key), Adobe Tracker token'.
// `names`: { [id]: displayName } — the caller supplies provider names
// from its own list plus the Apify label. An unknown id falls back to
// the raw id so a stale id can never crash the message (and stays
// visible instead of being silently dropped).
export function describeMissing(missing, names) {
  const map = (missing && typeof missing === 'object' && !Array.isArray(missing)) ? missing : {};
  const lookup = (names && typeof names === 'object') ? names : {};
  const parts = [];
  for (const [id, count] of Object.entries(map)) {
    const name = String(lookup[id] || id);
    if (id === 'apify') {
      parts.push(`${name} token`);
      continue;
    }
    const n = Math.max(1, Number(count) || 1);
    parts.push(`${name} (${n} more ${n === 1 ? 'key' : 'keys'})`);
  }
  return parts.join(', ');
}

// Convert a YouTube watch / youtu.be / shorts / embed URL into an embed
// URL for an <iframe>. Returns null for anything that is not YouTube.
export function toYouTubeEmbedUrl(url) {
  if (typeof url !== 'string') return null;
  const trimmed = url.trim();
  if (!trimmed) return null;
  let videoId = null;
  try {
    const u = new URL(trimmed);
    const host = u.hostname.replace(/^www\./, '');
    if (host === 'youtube.com' || host === 'm.youtube.com' || host === 'music.youtube.com') {
      if (u.pathname === '/watch') videoId = u.searchParams.get('v');
      else if (u.pathname.startsWith('/embed/')) videoId = u.pathname.split('/')[2];
      else if (u.pathname.startsWith('/shorts/')) videoId = u.pathname.split('/')[2];
    } else if (host === 'youtu.be') {
      videoId = u.pathname.replace(/^\//, '').split('/')[0];
    }
  } catch {
    return null;
  }
  if (!videoId || !/^[A-Za-z0-9_-]{6,}$/.test(videoId)) return null;
  return `https://www.youtube-nocookie.com/embed/${videoId}`;
}
