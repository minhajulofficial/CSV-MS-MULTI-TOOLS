// generatorUiHelpers.js — pure UI helpers for the metadata generator
// (no DOM, no React): the canonical supported-format list, the WhatsApp
// invite check, the embedded-ZIP naming/toast text, the mode-aware share
// text, mode-switch result clearing, and the "Don't show again" flag for
// the success popup. Used by GeneratorWorkbench / SuccessModal; exported
// for tests. No live calls, no keys.

// F8 — one canonical format list, used for the format pills, the
// "Supports …" sub-copy, the rejection toast and the file-picker accept
// attribute. This is the set proven live (PSD + WebP included).
export const GENERATOR_FORMATS = ['JPG', 'PNG', 'WebP', 'PSD', 'MP4', 'SVG', 'AI', 'EPS'];
export const GENERATOR_FORMATS_LABEL = 'JPG, PNG, WebP, PSD, MP4, SVG, AI, EPS';
export const GENERATOR_ACCEPT = '.jpg,.jpeg,.png,.webp,.psd,.mp4,.svg,.ai,.eps';

// F6 — the shipped WhatsApp default used to be the bare invite root
// (https://chat.whatsapp.com/), which leads nowhere useful. Only a URL
// carrying a real invite code (or a wa.me chat link) counts as configured;
// anything else — empty, bare root, non-WhatsApp — hides the row.
export function isWhatsAppInviteUrl(url) {
  if (typeof url !== 'string' || !url.trim()) return false;
  let parsed;
  try {
    parsed = new URL(url.trim());
  } catch {
    return false;
  }
  const host = parsed.hostname.toLowerCase();
  // chat.whatsapp.com/<code> is a group invite; the bare root ('/') is not.
  if (host === 'chat.whatsapp.com') return parsed.pathname.replace(/\/+$/, '') !== '';
  // wa.me/<phone> is a real chat destination; the bare root is not.
  if (host === 'wa.me') return parsed.pathname.replace(/\/+$/, '') !== '';
  return false;
}

// F5 — mode-aware share-text fallback. An admin-set shareText wins for
// both modes (there is a single admin field); only the fallback differs,
// so prompt-mode shares no longer claim "generated metadata".
export const FALLBACK_SHARE_TEXT =
  'I just generated metadata in seconds with CSV Tree — try it free:';
export const FALLBACK_PROMPT_SHARE_TEXT =
  'I just generated image prompts in seconds with CSV Tree — try it free:';

export function shareTextForMode(adminText, isPrompt) {
  if (typeof adminText === 'string' && adminText.trim()) return adminText;
  return isPrompt ? FALLBACK_PROMPT_SHARE_TEXT : FALLBACK_SHARE_TEXT;
}

// F3 — ZIP naming + toast text, gated on whether embedding actually
// applies (embed toggle ON and the user can embed). With embedding off
// the ZIP holds untouched originals, so nothing may claim embedding.
export function zipFileName(platform, embedEnabled, now = Date.now()) {
  return embedEnabled ? `${platform}-embedded-${now}.zip` : `${platform}-files-${now}.zip`;
}

export function zipStartToast({ embedCount, total, includePreviews, embedEnabled }) {
  const previews = includePreviews ? ' + JPG previews' : '';
  const plural = total === 1 ? '' : 's';
  if (!embedEnabled) return `Preparing ZIP (no embedding)${previews}...`;
  return `Embedding ${embedCount} of ${total} file${plural}${previews}...`;
}

export function zipDoneToast({ embeddedCount, total, embedEnabled }) {
  if (!embedEnabled) return `ZIP ready (${total} files).`;
  return `Embedded ZIP ready (${embeddedCount} of ${total} files).`;
}

// P5 — switching Metadata ↔ Prompt clears generated results (a metadata
// result shown in Prompt mode renders an empty prompt field, and Export
// TXT would silently export titles as prompts) but keeps the queued files.
export function clearFileResults(files) {
  return (files || []).map((f) => ({ ...f, result: null, error: null, processing: false }));
}

// P6 — the success popup's "Don't show again" flag. Node-safe: without
// a window there is no stored flag, and resetting is a no-op.
export const SUCCESS_MODAL_HIDE_KEY = 'csvtree_hide_success_modal';

export function isSuccessModalHidden() {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return false;
    return window.localStorage.getItem(SUCCESS_MODAL_HIDE_KEY) === '1';
  } catch {
    return false;
  }
}

export function resetSuccessModalHidden() {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return;
    window.localStorage.removeItem(SUCCESS_MODAL_HIDE_KEY);
  } catch {
    // Storage unavailable — nothing to reset.
  }
}
