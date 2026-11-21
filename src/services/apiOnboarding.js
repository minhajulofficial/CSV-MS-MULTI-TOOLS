// Pure helpers for the API onboarding task (PLAN.md §4.6).
// No React, no browser APIs, no key material — safe to unit-test in Node.
// Callers pass only counts / masked status, never key values.

// Tools whose work calls generateMetadata / runVisionAi / the Apify
// tracker API and therefore need the user to have completed API
// onboarding. Non-AI tools (bgRemover, converter, stockBuilder, …) are
// deliberately NOT here — they do their work locally and must stay
// unlocked. The chatbot is also NOT here: it runs on the admin's key
// (settings.chatbot.apiKey), so no user key is ever needed for it.
export const API_KEYED_TOOLS = ['generator', 'promptGenerator', 'adobeTracker'];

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

// The gate decision used by useToolGate and by tool pages.
// `apiMode` 3 (admin-only) voids onboarding entirely; a missing
// completion flag means incomplete (PLAN §3.4 — no grandfathering).
// Counts are NOT consulted here: the live userDoc flag is the source of
// truth for the lock, because key counts live in per-device localStorage
// and only the flag is server-verified (see api/onboarding-complete.js).
export function shouldGateTool({ toolKey, settings, userDoc, isAdmin, apiMode }) {
  if (!API_KEYED_TOOLS.includes(toolKey)) return false;
  if (isAdmin) return false;
  if (Number(apiMode) === 3) return false;
  const cfg = getOnboardingConfig(settings);
  if (!cfg.enabled) return false;
  if (userDoc?.apiOnboardingComplete === true) return false;
  return true;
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
