// Single registry for every API on the API Hub page (PLAN2 §9.3).
// The quest steps, the claim check and the admin analytics all derive
// from here — a future API is ONE entry in this file (see REPORT2.md
// "How to add a future API").
//
// Pure helpers only: no React, no browser APIs, no key material — safe
// to unit-test in Node. Callers pass counts / masked status, never
// key values. The Apify token is checked by presence + length only,
// exactly like provider keys are counted (never live-validated here).

// Minimum length for an Apify Personal API token to count as "added".
// Apify tokens are ~40 chars; 10 only rejects empty/accidental input.
export const APIFY_TOKEN_MIN_LENGTH = 10;

// Non-provider APIs that live on the same page as steps in the task.
// `requiredKeys` is how many tokens the step needs (1 for Apify).
// NOTE: service tokens are NOT pooled — the tracker uses the user's own
// key directly per request — so services never appear in pool stats.
export const API_SERVICES = [
  {
    id: 'apify',
    kind: 'service',
    name: 'Adobe Tracker (Apify)',
    shortName: 'Apify',
    tagline: 'Your own Apify token keeps the Adobe Tracker running on your own quota.',
    docsUrl: 'https://console.apify.com/settings/integrations',
    docsLabel: 'Get a token',
    requiredKeys: 1,
    keyHint: 'apify_api_…',
    free: true,
  },
];

// Whether the Apify step is required for this user. Mirrors the
// tracker's own BYO rule exactly (ToolAdobeTracker.jsx):
// BYO must be enabled by the admin, AND the user's plan must allow it —
// paid plans unless byoPro is off, free plans only when byoFree is on.
// When BYO is not allowed for the plan the step is OPTIONAL: still
// always visible (so the token can always be added from API Hub) but
// excluded from quest progress/completion — requiring it would
// deadlock the task. User decision 2026-12-27: Apify step always
// visible, Optional badge when not required.
export function isApifyStepRequired(settings, userPlan) {
  const adCfg = (settings && settings.adTracker) || {};
  if (adCfg.byoEnabled === false) return false;
  const isPaid = !!userPlan && userPlan !== 'free';
  if (isPaid) return adCfg.byoPro !== false;
  return adCfg.byoFree === true;
}

// Token presence check — the tracker stores it plaintext at
// userDoc.trackerKeys.apify, so the client reads the same field.
export function hasApifyToken(userDoc) {
  // Encrypted first (trackerKeys.apifyEnc), legacy plaintext second —
  // presence only; the value is never read here.
  const token = String((userDoc && userDoc.trackerKeys && (userDoc.trackerKeys.apifyEnc || userDoc.trackerKeys.apify)) || '').trim();
  return token.length >= APIFY_TOKEN_MIN_LENGTH;
}

// Build the ordered quest steps from the enabled providers + services.
//   providers: [{ id, name, model, docsUrl, keyHint, free, ... }]
//   counts: { [providerId]: number of VERIFIED user keys } — see
//     verifiedKeyCounts() in apiOnboarding.js. An unverified key never
//     counts toward `have` / `done`.
//   unverifiedCounts: { [providerId]: number of saved-but-unverified
//     keys } — steps with saved keys but no verified key get
//     `hasUnverified`, so the UI can show "Added — not verified yet".
//   apifyRequired / apifyHave: booleans for the Apify service step.
// Each step: { kind, id, name, model, docsUrl, docsLabel, keyHint, free,
//   required, have, done, hasUnverified, state }.
//   state: 'done' | 'current' (first incomplete step) | 'upcoming'
//   (later incomplete steps). States are PRESENTATIONAL ONLY — every
//   step stays usable in any order (a user blocked on one provider's key
//   must still be able to add keys for the others).
export function buildTaskSteps({ providers, counts, unverifiedCounts, requiredKeysPerProvider, apifyRequired, apifyHave }) {
  const req = Math.max(1, Number(requiredKeysPerProvider) || 1);
  const list = Array.isArray(providers) ? providers : [];
  const steps = list.map((p) => {
    const have = Math.min(Number((counts && counts[p.id]) || 0), req);
    const hasUnverified = Number((unverifiedCounts && unverifiedCounts[p.id]) || 0) > 0;
    return {
      kind: 'provider',
      id: p.id,
      name: p.name,
      model: p.model || '',
      docsUrl: p.docsUrl || '',
      docsLabel: 'Get a key',
      keyHint: p.keyHint || '',
      free: p.free === true,
      required: req,
      have,
      done: have >= req,
      hasUnverified,
      optional: false,
    };
  });
  // Apify step is ALWAYS visible (admin included) so the token add
  // section never disappears from API Hub. It only counts toward
  // quest progress/completion when apifyRequired is true; otherwise
  // it is optional and taskProgress excludes it.
  {
    const svc = API_SERVICES[0];
    steps.push({
      kind: 'service',
      id: svc.id,
      name: svc.name,
      model: svc.tagline,
      docsUrl: svc.docsUrl,
      docsLabel: svc.docsLabel,
      keyHint: svc.keyHint,
      free: true,
      required: svc.requiredKeys,
      have: apifyHave ? 1 : 0,
      done: !!apifyHave,
      optional: !apifyRequired,
    });
  }
  let currentAssigned = false;
  for (const step of steps) {
    if (step.optional && !step.done) {
      step.state = 'optional';
    } else if (step.done) {
      step.state = 'done';
    } else if (!currentAssigned) {
      step.state = 'current';
      currentAssigned = true;
    } else {
      step.state = 'upcoming';
    }
  }
  return steps;
}

// Overall progress across REQUIRED steps only. Optional steps (the
// Apify step when BYO is not required for the plan) are visible but
// never block quest completion.
export function taskProgress(steps) {
  const list = (Array.isArray(steps) ? steps : []).filter((s) => !s.optional);
  const total = list.reduce((sum, s) => sum + (Number(s.required) || 1), 0);
  const added = list.reduce(
    (sum, s) => sum + Math.min(Number(s.have) || 0, Number(s.required) || 1),
    0,
  );
  return {
    added,
    total,
    percent: total > 0 ? Math.round((added / total) * 100) : 100,
    complete: total === 0 || added >= total,
  };
}

// Tools the task unlocks, for copy that names them (quest header,
// lock banners). Keep in sync with API_KEYED_TOOLS in apiOnboarding.js.
export const GATED_TOOL_LABELS = ['Metadata Generator', 'Prompt Generator', 'Adobe Tracker'];
