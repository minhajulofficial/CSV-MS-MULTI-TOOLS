import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  BarChart3, BookOpen, Check, CheckCircle2, ExternalLink, Eye, EyeOff, Gift, Key, Loader2,
  Lock, PlayCircle, Plus, RefreshCw, ShieldCheck, Trash2, Trophy, Video,
} from 'lucide-react';
import {
  listKeys, maskKey, addKey, removeKey, setActiveKey,
  reverifyKey, verifyAllKeys, recheckStaleKeys,
  AZURE_REGIONS, AZURE_DEFAULT_REGION, composeAzureKeyValue,
} from '../services/aiApi';
import { getProviderTutorial } from '../data/providerTutorials';
import ApiTutorialPanel from './ApiTutorialPanel';
import KeyHealthBadge from './KeyHealthBadge';
import {
  describeMissing, getOnboardingConfig, interpretClaimResponse, toYouTubeEmbedUrl,
  verifiedKeyCounts,
} from '../services/apiOnboarding';
import {
  APIFY_TOKEN_MIN_LENGTH, GATED_TOOL_LABELS, buildTaskSteps,
  hasApifyToken, isApifyStepRequired, taskProgress,
} from '../services/apiRegistry';
import { getTrackerApiStatus, saveTrackerKey, removeTrackerKey } from '../services/adobeTrackerService';
import { planHasIncludedApi } from '../utils/pricing';
import { useAuth } from '../contexts/AuthContext';
import { useToast } from '../contexts/ToastContext';
import { isAdmin } from '../services/userService';

// API quest (PLAN2 §§8–9): the API Hub page IS this task. One numbered
// step per registry entry (AI providers + the Apify service step), each
// showing its state — done / in-progress (current) / locked (upcoming) —
// with a prominent progress indicator and the credit bonus displayed
// as the prize. Step states are PRESENTATIONAL ONLY: every step stays
// usable in any order, because a user blocked on one provider's key
// must still be able to add keys for the others.
//
// Keys are added INLINE per step (no popup): the input calls the same
// aiApi addKey path the old modal used, so keys land in localStorage +
// the Firestore mirror exactly as before, and the pool contribution
// still fires. This component only ever reads MASKED key status —
// never a key value. The credit bonus is granted server-side only, via
// /api/onboarding-complete (the endpoint verifies stored-key counts
// and the Apify token, and grants once); the client only calls it.
//
// The Apify step writes the token to the SAME field the tracker reads
// (users/{uid}.trackerKeys.apify, plaintext) so the tracker and the task
// stay in sync. Service tokens are NOT pooled.
//
// After completion the same steps stay on the page as key management
// (add/remove keys any time). When onboarding is disabled by the admin,
// or for admins (who bypass the task), the component renders in
// "manage" mode instead: same steps, no mission framing, no claim.
// Plans with Included API render the same manage mode, with an
// "included" banner instead of the mission header — keys stay optional
// there, and the Apify step is tracker-only (optional, never required
// for AI access).
export default function ApiOnboardingTask({ settings, enabledProviders, onComplete }) {
  const { currentUser, userDoc, refreshUserDoc } = useAuth();
  const toast = useToast();
  const config = getOnboardingConfig(settings);
  const isAdminUser = isAdmin(currentUser);
  const userPlan = userDoc?.plan || 'free';
  // Included API (per-plan): members on a plan with includedApi use AI
  // without adding their own keys — the quest does not apply to them.
  const includedApi = planHasIncludedApi(settings, userPlan);
  const planName = userPlan === 'free'
    ? (settings?.freePlan?.name || 'Free')
    : (settings?.prices?.[userPlan]?.name || userPlan);
  // Memoised so the reference is stable across renders: a fresh `[]`
  // literal here would make the useCallback/useMemo deps below change
  // on every render (react-hooks/exhaustive-deps, fatal under CI).
  const providers = useMemo(
    () => (Array.isArray(enabledProviders) ? enabledProviders : []),
    [enabledProviders],
  );
  const required = config.requiredKeysPerProvider;
  const bonus = config.completionBonusCredits;

  // Quest mode only for non-admins while onboarding is enabled — and
  // never for plans with Included API (their AI access needs no keys).
  const isQuest = config.enabled && !isAdminUser && !includedApi;

  // Per-provider masked key entries only: { id, masked, status, health,
  // lastFailedAt }. The raw value is stripped here on purpose — this
  // component must never hold a key value in state.
  const [entriesByProvider, setEntriesByProvider] = useState({});
  // Per-key show/hide (eye toggle): the raw value is only rendered
  // when the user explicitly reveals that key.
  const [visibleKeys, setVisibleKeys] = useState({});
  const [claiming, setClaiming] = useState(false);
  const [claimError, setClaimError] = useState('');
  const [claimed, setClaimed] = useState(null);
  // Inline key/token drafts, keyed by step id. The value lives here
  // only until the user submits (cleared on add, same as the old modal).
  const [draftByStep, setDraftByStep] = useState({});
  // Azure Speech needs key + region: the region dropdown selection is
  // composed with the pasted key into the stored "REGION:KEY" value.
  const [azureRegion, setAzureRegion] = useState(AZURE_DEFAULT_REGION);
  const [addingStep, setAddingStep] = useState(null);
  // Inline add errors, keyed by step id: { message, docsUrl, kind }.
  // A wrong key shows a red box (draft preserved); an unreachable
  // provider shows an amber box with an "Add anyway" action.
  const [addErrorByStep, setAddErrorByStep] = useState({});
  // Per-key re-verification in flight (key id), and Verify-all progress.
  const [verifyingKeyId, setVerifyingKeyId] = useState(null);
  const [verifyAll, setVerifyAll] = useState(null); // { running, done, total } or null
  // Inline "How to get" tutorial: which step's panel is open (one at a
  // time) + its language. The tutorial used to be a popup (deleted);
  // now it expands inside the step, for every API.
  const [openTutorial, setOpenTutorial] = useState(null);
  const [tutorialLang, setTutorialLang] = useState('en');
  // Apify token: optimistic flag synced from the user doc. The doc is
  // the source of truth; this flag only covers the window before the
  // doc refresh returns after a save.
  const [apifySaved, setApifySaved] = useState(false);
  const [apifySaving, setApifySaving] = useState(false);
  const [trackerStatus, setTrackerStatus] = useState({ loading: false, status: null });

  const apifyRequired = isApifyStepRequired(settings, userPlan);
  const apifyHave = apifyRequired && (hasApifyToken(userDoc) || apifySaved);

  const refresh = useCallback(() => {
    const next = {};
    for (const p of providers) {
      try {
        // listKeys (raw values) so the eye toggle can reveal a key on
        // demand; the chip still shows the masked form by default.
        next[p.id] = listKeys(p.id).map((k) => ({
          id: k.id,
          value: k.value,
          masked: maskKey(k.value),
          status: k.status,
          health: k.health,
          lastFailedAt: k.lastFailedAt || null,
          cooldownMs: k.cooldownMs || null,
          verified: k.verified || 'unverified',
          lastVerifiedAt: k.lastVerifiedAt || 0,
          lastVerifyNote: k.lastVerifyNote || null,
          limited: k.limited || null,
        }));
      } catch {
        next[p.id] = [];
      }
    }
    setEntriesByProvider(next);
  }, [providers]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => { refresh(); }, [refresh]);

  // Re-read keys once sign-in hydration lands (PLAN3): the mirror
  // keys arrive in the per-user store asynchronously, after the first
  // render — without this the quest can briefly show 0 for a returning
  // user. AuthContext dispatches the event when
  // hydrateApiKeysFromCloud() settles.
  useEffect(() => {
    if (typeof window === 'undefined') return undefined;
    const onHydrated = () => {
      refresh();
      // Bounded /api-load re-check: once per page load, stale keys only
      // (older than 24 h or never verified). Silent unless a verdict
      // changed — then the badges re-render from the fresh store.
      recheckStaleKeys().then((r) => { if (r.changed) refresh(); }).catch(() => {});
    };
    window.addEventListener('csvtree:keys-hydrated', onHydrated);
    return () => window.removeEventListener('csvtree:keys-hydrated', onHydrated);
  }, [refresh]);

  // Fallback for the re-check when hydration already settled before
  // this component mounted (the hydrated event would have been missed
  // — hydration runs on sign-in, not on /api open). recheckStaleKeys()
  // is guarded to one pass per page load, so calling it from both
  // places can never double-probe.
  useEffect(() => {
    let cancelled = false;
    const t = setTimeout(() => {
      if (cancelled) return;
      recheckStaleKeys().then((r) => { if (!cancelled && r.changed) refresh(); }).catch(() => {});
    }, 2500);
    return () => { cancelled = true; clearTimeout(t); };
  }, [refresh]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    setApifySaved(hasApifyToken(userDoc));
  }, [userDoc?.trackerKeys?.apifyEnc, userDoc?.trackerKeys?.apify]); // eslint-disable-line react-hooks/exhaustive-deps

  // Quest counts are VERIFIED counts only: a key counts when a live
  // probe passed it, or when it has a successful generation on record
  // (lastUsed > 0 — legacy keys that work but were never probed).
  // Unverified keys are counted separately so the step can show
  // "Added — not verified yet" instead of silently counting them.
  const { counts, unverifiedCounts } = useMemo(
    () => verifiedKeyCounts(entriesByProvider),
    [entriesByProvider],
  );

  const totalKeys = useMemo(
    () => Object.values(entriesByProvider).reduce(
      (n, list) => n + (Array.isArray(list) ? list.length : 0),
      0,
    ),
    [entriesByProvider],
  );

  const steps = useMemo(() => buildTaskSteps({
    providers,
    counts,
    unverifiedCounts,
    requiredKeysPerProvider: required,
    apifyRequired,
    apifyHave,
  }), [providers, counts, unverifiedCounts, required, apifyRequired, apifyHave]);

  const progress = taskProgress(steps);
  const complete = progress.complete;
  const alreadyDone = userDoc?.apiOnboardingComplete === true || claimed !== null;
  const embedUrl = toYouTubeEmbedUrl(config.tutorialVideoUrl);
  const gatedToolsText = GATED_TOOL_LABELS.join(', ');

  // Live tracker connection check once the Apify token is saved.
  // Best-effort: on any failure the step degrades to "Saved".
  useEffect(() => {
    let cancelled = false;
    if (!apifyHave || !currentUser) {
      setTrackerStatus({ loading: false, status: null });
      return undefined;
    }
    setTrackerStatus((prev) => ({ ...prev, loading: true }));
    currentUser.getIdToken()
      .then((idToken) => getTrackerApiStatus(idToken))
      .then((status) => { if (!cancelled) setTrackerStatus({ loading: false, status }); })
      .catch(() => { if (!cancelled) setTrackerStatus({ loading: false, status: null }); });
    return () => { cancelled = true; };
  }, [apifyHave, currentUser?.uid]); // eslint-disable-line react-hooks/exhaustive-deps

  function setDraft(stepId, value) {
    setDraftByStep((d) => ({ ...d, [stepId]: value }));
  }

  // Add a provider key AFTER a live verification probe (addKey verifies
  // first). A wrong key is blocked: nothing is saved, nothing is pooled,
  // the draft stays so the user can fix a typo, and the error shows
  // inline under the input — not just a toast, which disappears.
  async function handleAddProviderKey(step) {
    const draftValue = String(draftByStep[step.id] || '').trim();
    const value = step.id === 'azure' ? composeAzureKeyValue(azureRegion, draftValue) : draftValue;
    if (!value) return;
    setClaimError('');
    setAddErrorByStep((prev) => {
      const next = { ...prev };
      delete next[step.id];
      return next;
    });
    setAddingStep(step.id);
    try {
      const { verdict } = await addKey(step.id, value);
      if (verdict.verdict === 'rate_limited') {
        toast.success('Key verified and added — note: the key is rate-limited right now, it will work when the limit resets.');
      } else if (verdict.verdict === 'quota_exhausted') {
        toast.success('Key verified and added — note: the key is out of daily quota right now.');
      } else {
        toast.success('Key verified and added.');
      }
      setDraft(step.id, '');
      refresh();
    } catch (err) {
      if (err && err.code === 'key-invalid') {
        setAddErrorByStep((prev) => ({
          ...prev,
          [step.id]: {
            kind: 'invalid',
            message: err.message || 'This key looks wrong.',
            docsUrl: err.docsUrl || step.docsUrl,
            showAddAnyway: false,
          },
        }));
      } else if (err && err.code === 'key-unverifiable') {
        setAddErrorByStep((prev) => ({
          ...prev,
          [step.id]: {
            kind: 'unverifiable',
            message: err.message || "Couldn't reach the provider.",
            docsUrl: step.docsUrl,
            showAddAnyway: true,
          },
        }));
      } else {
        toast.error(err.message || 'Could not add key.');
      }
    } finally {
      setAddingStep(null);
    }
  }

  // "Add anyway" after an unreachable provider: the key is stored as
  // 'unverified' — it is never pooled and never counts toward the quest
  // until it verifies (per-key Verify button, or the /api-load re-check).
  async function handleAddAnyway(step) {
    const draftValue = String(draftByStep[step.id] || '').trim();
    const value = step.id === 'azure' ? composeAzureKeyValue(azureRegion, draftValue) : draftValue;
    if (!value) return;
    setAddingStep(step.id);
    try {
      await addKey(step.id, value, { allowUnverified: true });
      toast.success('Key added unverified — it will not count toward the quest until it verifies.');
      setDraft(step.id, '');
      setAddErrorByStep((prev) => {
        const next = { ...prev };
        delete next[step.id];
        return next;
      });
      refresh();
    } catch (err) {
      toast.error(err.message || 'Could not add key.');
    } finally {
      setAddingStep(null);
    }
  }

  // Per-key re-verification (Verify button on the key chip).
  async function handleVerifyKey(step, keyId) {
    if (verifyingKeyId) return;
    setVerifyingKeyId(keyId);
    try {
      const verdict = await reverifyKey(step.id, keyId);
      if (verdict.verdict === 'invalid') toast.error('This key is wrong — it was not verified.');
      else if (verdict.verdict === 'unknown') toast.error("Couldn't reach the provider — the key is unchanged.");
      else if (verdict.verdict === 'rate_limited') toast.success('Key verified — it is rate-limited right now.');
      else if (verdict.verdict === 'quota_exhausted') toast.success('Key verified — it is out of daily quota right now.');
      else toast.success('Key verified.');
      refresh();
    } catch (err) {
      toast.error(err.message || 'Could not verify key.');
    } finally {
      setVerifyingKeyId(null);
    }
  }

  // Verify-all: sequential (never parallel — provider RPM), skipping
  // keys checked within the last hour, with a progress count.
  async function handleVerifyAll() {
    if (verifyAll && verifyAll.running) return;
    setVerifyAll({ running: true, done: 0, total: 0 });
    try {
      const result = await verifyAllKeys((done, total) => setVerifyAll({ running: true, done, total }));
      setVerifyAll({ running: false, done: result.checked, total: result.checked });
      toast.success(result.checked > 0
        ? `Checked ${result.checked} key${result.checked === 1 ? '' : 's'}.`
        : 'All keys were checked recently.');
      refresh();
    } catch {
      setVerifyAll(null);
      toast.error('Could not verify keys.');
    }
  }

  function handleRemoveProviderKey(step, keyId) {
    removeKey(step.id, keyId);
    refresh();
  }

  function handleActivateProviderKey(step, keyId) {
    setActiveKey(step.id, keyId);
    refresh();
  }

  async function handleSaveApify() {
    const token = String(draftByStep.apify || '').trim();
    if (token.length < APIFY_TOKEN_MIN_LENGTH) {
      toast.error('Paste your full Apify token.');
      return;
    }
    if (!currentUser) { toast.error('Sign in to save your token.'); return; }
    setClaimError('');
    setApifySaving(true);
    try {
      // Server-side: verified live against Apify, then stored encrypted
      // (trackerKeys.apifyEnc) — an invalid token is rejected, never saved.
      const idToken = await currentUser.getIdToken();
      const r = await saveTrackerKey(token, idToken);
      setApifySaved(true);
      setDraft('apify', '');
      // V7: the token joins the site pool automatically on save; the
      // first join earns the one-time sharing bonus.
      toast.success(`Apify token saved — connected as ${r.username || 'Apify user'}${r.planId ? ` · ${r.planId}` : ''}${r.bonusGranted ? ` · +${r.bonusGranted} credits earned for sharing your key with the site pool` : ''}.`);
      try { refreshUserDoc && refreshUserDoc(); } catch {}
    } catch (err) {
      toast.error(err.message || 'Could not save token.');
    } finally {
      setApifySaving(false);
    }
  }

  async function handleRemoveApify() {
    if (!currentUser) return;
    setApifySaving(true);
    try {
      const idToken = await currentUser.getIdToken();
      await removeTrackerKey(idToken);
      setApifySaved(false);
      setTrackerStatus({ loading: false, status: null });
      toast.success('Apify token removed.');
      try { refreshUserDoc && refreshUserDoc(); } catch {}
    } catch (err) {
      toast.error(err.message || 'Could not remove token.');
    } finally {
      setApifySaving(false);
    }
  }

  // PLAN4: the server's reply is the ONLY authority on whether the
  // bonus was granted. interpretClaimResponse() maps every server
  // shape to granted / already / incomplete / error — a success toast
  // fires ONLY on a real grant, with the SERVER's amount, and an
  // already-claimed reply gets a neutral note, never "credits added".
  async function handleClaim() {
    if (!complete || claiming) return;
    if (!currentUser) { toast.error('Sign in to complete setup.'); return; }
    setClaiming(true);
    setClaimError('');
    try {
      const idToken = await currentUser.getIdToken();
      const res = await fetch('/api/onboarding-complete', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${idToken}`,
        },
        body: JSON.stringify({}),
      });
      const data = await res.json().catch(() => ({}));
      const result = interpretClaimResponse(data, bonus);
      if (result.status === 'granted') {
        setClaimed({ bonusCredits: result.granted });
        if (result.granted > 0) toast.success(`Setup complete — ${result.granted} credits added.`);
        else toast.success('Setup complete — you are all set.');
        try { refreshUserDoc && refreshUserDoc(); } catch {}
        if (onComplete) onComplete(data);
      } else if (result.status === 'already') {
        setClaimed({ bonusCredits: 0, already: true });
        toast.success('Bonus already claimed — you are all set.');
        try { refreshUserDoc && refreshUserDoc(); } catch {}
        if (onComplete) onComplete(data);
      } else if (result.status === 'incomplete') {
        const names = {};
        for (const p of providers) names[p.id] = p.name;
        names.apify = 'Adobe Tracker';
        const missingText = describeMissing(result.missing, names);
        setClaimError(
          missingText
            ? `Still missing: ${missingText}. Add them and try again.`
            : 'The server says the setup is not complete yet. Add the missing keys and try again.',
        );
      } else {
        setClaimError(result.message || 'Could not complete setup. Try again.');
      }
    } catch (err) {
      setClaimError(err.message || 'Could not complete setup. Try again.');
    } finally {
      setClaiming(false);
    }
  }

  return (
    <section className="rounded-2xl bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 overflow-hidden">
      {/* ── Mission header (quest) / included banner / manage header ── */}
      {includedApi ? (
        <div className="p-5 sm:p-6 bg-gradient-to-br from-green-50 via-white to-emerald-50 dark:from-green-900/20 dark:via-gray-900 dark:to-emerald-900/10 border-b border-green-100 dark:border-green-900/40">
          <p className="inline-flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-[0.18em] text-green-600 dark:text-green-400">
            <ShieldCheck size={12} /> API included
          </p>
          <h2 className="text-xl font-bold mt-1">AI access included</h2>
          <p className="text-xs text-gray-500 dark:text-gray-400 mt-1 max-w-lg leading-relaxed">
            AI access is included with your {planName} plan — generations use the shared pool. No keys needed.
            You can still add your own keys below — they&apos;ll be tried first.
          </p>
        </div>
      ) : isQuest && !alreadyDone ? (
        <div className="p-5 sm:p-6 bg-gradient-to-br from-amber-50 via-white to-emerald-50 dark:from-amber-900/20 dark:via-gray-900 dark:to-emerald-900/10 border-b border-gray-100 dark:border-gray-800">
          <div className="flex items-start justify-between gap-4 flex-wrap">
            <div className="flex-1 min-w-[220px]">
              <p className="inline-flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-[0.18em] text-amber-600 dark:text-amber-400">
                <Trophy size={12} /> Your API mission
              </p>
              <h2 className="text-xl font-bold mt-1">Connect your APIs, unlock the tools</h2>
              <p className="text-xs text-gray-500 dark:text-gray-400 mt-1 max-w-lg leading-relaxed">
                Add {required} {required === 1 ? 'key' : 'keys'} for each step below to unlock the{' '}
                {gatedToolsText}. Keys you already saved count toward this.
              </p>
            </div>
            {/* Prize + progress */}
            <div className="flex items-center gap-3 shrink-0">
              <div className="text-center rounded-xl bg-amber-100 dark:bg-amber-900/30 border border-amber-200 dark:border-amber-800/50 px-3 py-2">
                <p className="inline-flex items-center gap-1 text-[9px] font-bold uppercase tracking-wider text-amber-600 dark:text-amber-400">
                  <Gift size={11} /> Reward
                </p>
                <p className="text-base font-extrabold leading-tight text-amber-700 dark:text-amber-300">+{bonus} credits</p>
              </div>
              <div className="flex items-center gap-2">
                <ProgressRing percent={progress.percent} />
                <div className="text-right">
                  <p className="text-lg font-bold leading-none">{progress.added}<span className="text-gray-400 text-sm"> / {progress.total}</span></p>
                  <p className="text-[10px] font-bold uppercase tracking-wider text-gray-400 mt-1">steps done</p>
                </div>
              </div>
            </div>
          </div>
          <div className="mt-4 h-2.5 rounded-full bg-gray-200 dark:bg-gray-700 overflow-hidden" role="progressbar" aria-valuenow={progress.percent} aria-valuemin={0} aria-valuemax={100}>
            <div className="h-full rounded-full bg-gradient-to-r from-amber-400 via-green-500 to-emerald-500 transition-all duration-500" style={{ width: `${progress.percent}%` }} />
          </div>
          <p className="text-[11px] font-bold text-gray-500 dark:text-gray-400 mt-2">
            {progress.percent}% complete — {progress.total - progress.added} {progress.total - progress.added === 1 ? 'step' : 'steps'} to go. Complete the steps in any order.
          </p>
        </div>
      ) : isQuest && alreadyDone ? (
        <div className="p-5 sm:p-6 bg-gradient-to-br from-green-50 via-white to-emerald-50 dark:from-green-900/20 dark:via-gray-900 dark:to-emerald-900/10 border-b border-green-100 dark:border-green-900/40 text-center">
          <div className="inline-flex items-center justify-center w-14 h-14 rounded-full bg-gradient-to-br from-amber-300 to-emerald-400 text-white mb-3 shadow-lg shadow-emerald-500/30">
            <Trophy size={26} />
          </div>
          <h2 className="text-xl font-bold">Quest complete!</h2>
          <p className="text-sm text-gray-500 dark:text-gray-400 mt-1 max-w-md mx-auto leading-relaxed">
            {claimed
              ? (claimed.already
                ? `Your bonus was already claimed. All API tools are unlocked — ${gatedToolsText}.`
                : claimed.bonusCredits > 0
                  ? `You claimed ${claimed.bonusCredits} bonus credits. All API tools are unlocked — ${gatedToolsText}.`
                  : `Setup complete. All API tools are unlocked — ${gatedToolsText}.`)
              : `All API tools are unlocked — ${gatedToolsText}.`}
          </p>
          <p className="text-xs text-gray-400 mt-2">Your keys stay here — add or remove them any time.</p>
        </div>
      ) : (
        <div className="p-5 sm:p-6 border-b border-gray-100 dark:border-gray-800">
          <p className="inline-flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-[0.18em] text-gray-400">
            <ShieldCheck size={12} /> API Hub
          </p>
          <h2 className="text-xl font-bold mt-1">Your API keys</h2>
          <p className="text-xs text-gray-500 dark:text-gray-400 mt-1 max-w-lg leading-relaxed">
            Manage the keys this site uses — AI providers below, plus the Adobe Tracker (Apify) token.
            {isAdminUser && ' You are an admin — the setup task is bypassed for you.'}
          </p>
        </div>
      )}

      {/* Video tutorial (quest mode, while incomplete) */}
      {isQuest && !alreadyDone && (
        <div className="px-5 sm:px-6 pt-5">
          {embedUrl ? (
            <div className="rounded-xl overflow-hidden border border-gray-200 dark:border-gray-700 bg-black">
              <div className="relative w-full" style={{ paddingTop: '56.25%' }}>
                <iframe
                  src={embedUrl}
                  title="API setup tutorial"
                  className="absolute inset-0 w-full h-full"
                  frameBorder="0"
                  allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                  allowFullScreen
                />
              </div>
            </div>
          ) : config.tutorialVideoUrl ? (
            <a
              href={config.tutorialVideoUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="flex items-center gap-3 rounded-xl border border-gray-200 dark:border-gray-700 bg-gray-50 dark:bg-gray-800/50 px-4 py-3 hover:border-green-400 transition-colors"
            >
              <span className="p-2 rounded-lg bg-red-100 dark:bg-red-900/30 text-red-600 dark:text-red-400">
                <PlayCircle size={18} />
              </span>
              <span className="flex-1 min-w-0">
                <span className="block text-sm font-bold truncate">Watch the API setup tutorial</span>
                <span className="block text-[11px] text-gray-500 dark:text-gray-400 truncate">{config.tutorialVideoUrl}</span>
              </span>
              <ExternalLink size={14} className="text-gray-400 shrink-0" />
            </a>
          ) : (
            <div className="flex items-center gap-3 rounded-xl border border-dashed border-gray-200 dark:border-gray-700 px-4 py-3">
              <span className="p-2 rounded-lg bg-gray-100 dark:bg-gray-800 text-gray-400">
                <Video size={18} />
              </span>
              <span>
                <span className="block text-sm font-bold">Video tutorial coming soon</span>
                <span className="block text-[11px] text-gray-500 dark:text-gray-400">Follow the steps below — each one links to its own key dashboard.</span>
              </span>
            </div>
          )}
        </div>
      )}

      {/* ── Quest steps ── */}
      <div className="p-5 sm:p-6 space-y-3">
        {totalKeys > 0 && (
          <div className="flex items-center justify-between gap-2 pb-1">
            <p className="text-[11px] text-gray-400">
              {totalKeys} key{totalKeys === 1 ? '' : 's'} saved
            </p>
            <button
              type="button"
              onClick={handleVerifyAll}
              disabled={verifyAll && verifyAll.running}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-gray-200 dark:border-gray-700 text-[11px] font-bold text-emerald-600 dark:text-emerald-400 hover:border-emerald-400 disabled:opacity-40"
            >
              {verifyAll && verifyAll.running ? (
                <><Loader2 size={12} className="animate-spin" /> Checking {verifyAll.done} of {verifyAll.total}…</>
              ) : (
                <><RefreshCw size={12} /> Verify all keys</>
              )}
            </button>
          </div>
        )}
        {steps.length === 0 && (
          <p className="text-xs text-gray-400 italic py-4 text-center">No providers enabled. Contact admin.</p>
        )}
        {steps.map((step, idx) => {
          const isService = step.kind === 'service';
          const entries = isService ? [] : (entriesByProvider[step.id] || []);
          const done = step.done;
          const draft = draftByStep[step.id] || '';
          const addError = addErrorByStep[step.id] || null;
          const busy = addingStep === step.id || (isService && apifySaving);
          return (
            <div
              key={step.id}
              className={`rounded-xl border p-4 transition-colors ${
                done
                  ? 'border-green-200 dark:border-green-800 bg-green-50/50 dark:bg-green-900/10'
                  : step.state === 'current'
                    ? 'border-emerald-300 dark:border-emerald-700 bg-white dark:bg-gray-800/30 shadow-sm'
                    : 'border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800/30 opacity-90'
              }`}
            >
              <div className="flex items-start gap-3">
                {/* State marker */}
                <span className={`w-7 h-7 rounded-full flex items-center justify-center text-xs font-bold shrink-0 mt-0.5 ${
                  done
                    ? 'bg-green-500 text-white'
                    : step.state === 'current'
                      ? 'bg-emerald-500 text-white ring-4 ring-emerald-500/20'
                      : 'bg-gray-100 dark:bg-gray-800 text-gray-400 dark:text-gray-500'
                }`}>
                  {done ? <Check size={14} /> : step.state === 'current' ? idx + 1 : <Lock size={12} />}
                </span>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <h3 className="text-sm font-bold">{step.name}</h3>
                    {isService ? (
                      <span className="inline-flex items-center gap-1 text-[9px] px-2 py-0.5 rounded-full bg-sky-100 dark:bg-sky-900/40 text-sky-700 dark:text-sky-300 font-bold uppercase tracking-wider">
                        <BarChart3 size={9} /> Service
                      </span>
                    ) : step.free ? (
                      <span className="text-[9px] px-2 py-0.5 rounded-full bg-green-100 dark:bg-green-900/40 text-green-700 dark:text-green-300 font-bold uppercase tracking-wider">Free</span>
                    ) : (
                      <span className="text-[9px] px-2 py-0.5 rounded-full bg-purple-100 dark:bg-purple-900/40 text-purple-700 dark:text-purple-300 font-bold uppercase tracking-wider">Paid</span>
                    )}
                    {isService && includedApi && (
                      <span className="text-[9px] px-2 py-0.5 rounded-full bg-gray-100 dark:bg-gray-800 text-gray-500 font-bold uppercase tracking-wider">Optional · tracker only</span>
                    )}
                    {done ? (
                      <span className="text-[9px] px-2 py-0.5 rounded-full bg-green-500 text-white font-bold uppercase tracking-wider">Done</span>
                    ) : step.state === 'current' ? (
                      <span className="text-[9px] px-2 py-0.5 rounded-full bg-emerald-100 dark:bg-emerald-900/40 text-emerald-700 dark:text-emerald-300 font-bold uppercase tracking-wider">In progress</span>
                    ) : (
                      <span className="text-[9px] px-2 py-0.5 rounded-full bg-gray-100 dark:bg-gray-800 text-gray-500 font-bold uppercase tracking-wider">Up next</span>
                    )}
                    {!done && step.hasUnverified && (
                      <span className="text-[9px] px-2 py-0.5 rounded-full bg-amber-100 dark:bg-amber-900/40 text-amber-700 dark:text-amber-300 font-bold uppercase tracking-wider">Added — not verified yet</span>
                    )}
                    <a href={step.docsUrl} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-[11px] font-semibold text-green-600 dark:text-green-400 hover:underline">
                      {step.docsLabel} <ExternalLink size={10} />
                    </a>
                    <button
                      type="button"
                      onClick={() => setOpenTutorial(openTutorial === step.id ? null : step.id)}
                      className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-600 dark:text-emerald-400 hover:underline"
                    >
                      <BookOpen size={10} /> How to get
                    </button>
                  </div>
                  <p className="text-[11px] text-gray-500 dark:text-gray-400 mt-0.5 leading-snug">{step.model}</p>

                  {/* Per-step progress */}
                  <div className="flex items-center gap-2 mt-2.5">
                    <div className="flex-1 h-1.5 rounded-full bg-gray-200 dark:bg-gray-700 overflow-hidden">
                      <div
                        className={`h-full rounded-full transition-all ${done ? 'bg-green-500' : 'bg-emerald-400'}`}
                        style={{ width: `${Math.min(100, (step.have / step.required) * 100)}%` }}
                      />
                    </div>
                    <span className="text-[11px] font-bold text-gray-600 dark:text-gray-300 whitespace-nowrap">
                      {isService
                        ? (step.have >= 1 ? 'token saved' : '1 token needed')
                        : `${step.have} / ${step.required} ${step.have === 1 ? 'key' : 'keys'}`}
                    </span>
                  </div>

                  {/* Saved keys (providers) */}
                  {!isService && entries.length > 0 && (
                    <div className="flex flex-wrap gap-1.5 mt-2.5">
                      {entries.map((k) => (
                        <span key={k.id} className="inline-flex items-center gap-1.5 px-2 py-1 rounded-lg border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-900 text-[11px] font-mono text-gray-600 dark:text-gray-300">
                          <Key size={10} className="text-gray-400 shrink-0" />
                          <span className="break-all">{visibleKeys[k.id] ? k.value : k.masked}</span>
                          <KeyHealthBadge
                            entry={k}
                            onVerify={() => handleVerifyKey(step, k.id)}
                            verifying={verifyingKeyId === k.id}
                          />
                          {k.status === 'active' && (
                            <span className="inline-flex items-center gap-0.5 text-[10px] font-bold text-emerald-600 dark:text-emerald-400 shrink-0">
                              <CheckCircle2 size={10} /> Active
                            </span>
                          )}
                          <button
                            type="button"
                            onClick={() => setVisibleKeys((v) => ({ ...v, [k.id]: !v[k.id] }))}
                            title={visibleKeys[k.id] ? 'Hide key' : 'Show key'}
                            className="p-0.5 rounded text-gray-400 hover:text-gray-600 dark:hover:text-gray-200"
                          >
                            {visibleKeys[k.id] ? <EyeOff size={12} /> : <Eye size={12} />}
                          </button>
                          <button
                            type="button"
                            onClick={() => handleActivateProviderKey(step, k.id)}
                            title={k.status === 'active' ? 'Active key' : 'Set as active'}
                            className={`p-0.5 rounded ${k.status === 'active' ? 'text-green-500' : 'text-gray-400 hover:text-green-500'}`}
                          >
                            <CheckCircle2 size={12} />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleRemoveProviderKey(step, k.id)}
                            title="Remove key"
                            className="p-0.5 rounded text-gray-400 hover:text-red-500"
                          >
                            <Trash2 size={12} />
                          </button>
                        </span>
                      ))}
                    </div>
                  )}

                  {/* Saved token (Apify service step) */}
                  {isService && step.have >= 1 && (
                    <div className="flex flex-wrap items-center gap-1.5 mt-2.5">
                      <span className="inline-flex items-center gap-1.5 px-2 py-1 rounded-lg border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-900 text-[11px] text-gray-600 dark:text-gray-300">
                        <Key size={10} className="text-gray-400 shrink-0" />
                        Apify token saved
                        {trackerStatus.loading ? (
                          <span className="inline-flex items-center gap-1 text-[10px] text-gray-400"><Loader2 size={10} className="animate-spin" /> Checking…</span>
                        ) : trackerStatus.status?.connected ? (
                          <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-emerald-600 dark:text-emerald-400">
                            <CheckCircle2 size={11} /> Connected{trackerStatus.status.planTier ? ` · ${trackerStatus.status.planTier}` : ''}
                          </span>
                        ) : (
                          <span className="text-[10px] text-gray-400">Saved</span>
                        )}
                      </span>
                      <button
                        type="button"
                        onClick={handleRemoveApify}
                        disabled={apifySaving}
                        title="Remove token"
                        className="p-1.5 rounded-lg border border-gray-200 dark:border-gray-700 text-gray-400 hover:text-red-500 disabled:opacity-40"
                      >
                        <Trash2 size={12} />
                      </button>
                    </div>
                  )}

                  {/* Inline "How to get" tutorial for this API (no popup) */}
                  {openTutorial === step.id && (
                    <ApiTutorialPanel
                      tutorial={getProviderTutorial(step.id)}
                      docsUrl={step.docsUrl}
                      docsLabel={step.docsLabel}
                      lang={tutorialLang}
                      onLangChange={setTutorialLang}
                    />
                  )}

                  {/* Inline add (providers: key; Apify: token).
                      Azure Speech also needs its resource region: the
                      dropdown + key compose the stored "REGION:KEY". */}
                  <div className="flex gap-1.5 mt-2.5">
                    {step.id === 'azure' && (
                      <select
                        value={azureRegion}
                        onChange={(e) => setAzureRegion(e.target.value)}
                        disabled={busy}
                        aria-label="Azure Speech region"
                        title="Region of your Azure Speech resource (Keys and Endpoint page)"
                        className="max-w-[42%] px-2 py-2 rounded-lg border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 text-xs focus:outline-none focus:border-green-500 disabled:opacity-60"
                      >
                        {AZURE_REGIONS.map((r) => (
                          <option key={r.id} value={r.id}>{r.label}</option>
                        ))}
                      </select>
                    )}
                    <input
                      type="password"
                      value={draft}
                      onChange={(e) => setDraft(step.id, e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key !== 'Enter') return;
                        if (isService) handleSaveApify();
                        else handleAddProviderKey(step);
                      }}
                      placeholder={isService
                        ? 'Paste your Apify Personal API token'
                        : step.id === 'azure'
                          ? 'Paste Azure Speech key (region selected at left)'
                          : (step.keyHint ? `Format: ${step.keyHint}` : `Enter ${step.name} API key`)}
                      autoComplete="off"
                      disabled={busy}
                      className="flex-1 min-w-0 px-3 py-2 rounded-lg border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 text-sm font-mono focus:outline-none focus:border-green-500 disabled:opacity-60"
                    />
                    <button
                      type="button"
                      onClick={() => (isService ? handleSaveApify() : handleAddProviderKey(step))}
                      disabled={!draft.trim() || busy}
                      className="inline-flex items-center gap-1 px-3 py-2 rounded-lg bg-green-500 hover:bg-green-600 disabled:opacity-40 disabled:cursor-not-allowed text-white text-xs font-bold transition-colors shrink-0"
                    >
                      {busy ? <Loader2 size={13} className="animate-spin" /> : <Plus size={13} />}
                      {busy && !isService ? 'Verifying…' : (isService ? 'Save token' : (done ? 'Add more' : 'Add key'))}
                    </button>
                  </div>
                  {/* Inline add error: wrong key (red) or unreachable
                      provider (amber + "Add anyway"). The draft stays
                      so the user can fix a typo. */}
                  {addError && (
                    <div className="mt-2">
                      <p className={`rounded-lg border px-3 py-2 text-xs ${
                        addError.kind === 'invalid'
                          ? 'bg-red-50 dark:bg-red-900/20 border-red-200 dark:border-red-800 text-red-600 dark:text-red-300'
                          : 'bg-amber-50 dark:bg-amber-900/20 border-amber-200 dark:border-amber-800 text-amber-700 dark:text-amber-300'
                      }`}>
                        {addError.message}
                        {addError.docsUrl && (
                          <>
                            {' '}
                            <a href={addError.docsUrl} target="_blank" rel="noopener noreferrer" className="font-bold underline">Check the key</a>
                          </>
                        )}
                      </p>
                      {addError.showAddAnyway && (
                        <button
                          type="button"
                          onClick={() => handleAddAnyway(step)}
                          disabled={busy}
                          className="mt-1.5 inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-amber-300 dark:border-amber-700 text-[11px] font-bold text-amber-700 dark:text-amber-300 hover:bg-amber-50 dark:hover:bg-amber-900/20 disabled:opacity-40"
                        >
                          Add anyway (unverified)
                        </button>
                      )}
                    </div>
                  )}
                </div>
              </div>
            </div>
          );
        })}
        {steps.length > 0 && isQuest && !alreadyDone && (
          <p className="text-[11px] text-gray-400 text-center pt-1">Complete the steps in any order — a locked step never blocks the others.</p>
        )}
      </div>

      {/* Claim (quest mode, while incomplete) */}
      {isQuest && !alreadyDone && (
        <div className="px-5 sm:px-6 pb-5 sm:pb-6">
          {claimError && (
            <p className="mb-3 rounded-lg bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800 px-3 py-2 text-xs text-red-600 dark:text-red-300">
              {claimError}
            </p>
          )}
          <button
            type="button"
            onClick={handleClaim}
            disabled={!complete || claiming}
            className="w-full inline-flex items-center justify-center gap-2 px-4 py-3 rounded-xl bg-gradient-to-r from-amber-500 to-emerald-600 hover:from-amber-600 hover:to-emerald-700 disabled:opacity-40 disabled:cursor-not-allowed text-white text-sm font-bold transition-colors shadow-lg shadow-emerald-500/20"
          >
            {claiming ? <Loader2 size={16} className="animate-spin" /> : <Gift size={16} />}
            {complete
              ? `Complete mission & claim ${bonus} credits`
              : `Add ${progress.total - progress.added} more ${(progress.total - progress.added) === 1 ? 'step' : 'steps'} to claim ${bonus} credits`}
          </button>
          <p className="text-[10px] text-gray-400 text-center mt-2">
            The bonus is granted once, after the server verifies your saved keys and token.
          </p>
        </div>
      )}

      {/* English notice (PLAN §7) */}
      <div className="px-5 sm:px-6 py-3 bg-gray-50 dark:bg-gray-800/40 border-t border-gray-100 dark:border-gray-800">
        <p className="text-[11px] leading-relaxed text-gray-500 dark:text-gray-400">{config.noticeText}</p>
      </div>
    </section>
  );
}

function ProgressRing({ percent }) {
  const r = 15.9155;
  const c = 2 * Math.PI * r;
  return (
    <svg viewBox="0 0 36 36" className="w-10 h-10 -rotate-90" aria-hidden="true">
      <circle cx="18" cy="18" r={r} fill="none" strokeWidth="3" className="stroke-gray-200 dark:stroke-gray-700" />
      <circle
        cx="18" cy="18" r={r} fill="none" strokeWidth="3" strokeLinecap="round"
        className="stroke-green-500" strokeDasharray={`${(percent / 100) * c} ${c}`}
      />
    </svg>
  );
}
