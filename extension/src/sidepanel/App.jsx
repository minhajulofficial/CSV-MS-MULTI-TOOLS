import React, { useEffect, useState, useCallback } from 'react';
import HeaderBar from './components/HeaderBar.jsx';
import PromptList from './components/PromptList.jsx';
import EmptyState from './components/EmptyState.jsx';
import SettingsDrawer from './components/SettingsDrawer.jsx';
import StatusBanner from './components/StatusBanner.jsx';
import KeyOnboarding from './components/KeyOnboarding.jsx';
import SignInHero from './components/SignInHero.jsx';
import PendingRow from './components/PendingRow.jsx';
import DropTarget from './components/DropTarget.jsx';
import {
  getPrompts,
  removePrompt,
  clearPrompts,
  subscribe,
  getSettings,
  setSettings,
  getKeys,
  getUserDoc,
} from '../lib/storage.js';
import { downloadPromptsTxt } from '../lib/txt-export.js';
import { MSG } from '../lib/messages.js';
import { buildAttemptPlan } from '../lib/img2prompt.js';
import { attachNativeSync } from '../lib/native-sync.js';
import {
  getCachedExtensionConfig,
  subscribeExtensionConfig,
  DEFAULT_CONFIG as DEFAULT_EXTENSION_CONFIG,
} from '../lib/extension-config.js';

// Max in-flight rows kept on screen so the panel doesn't grow without
// bound if the background SW dies before broadcasting completion.
const MAX_PENDING = 6;
const PENDING_TTL_MS = 90_000;

export default function App() {
  const [prompts, setPrompts] = useState([]);
  const [settings, setSettingsState] = useState(null);
  const [keys, setKeys] = useState({});
  const [userDoc, setUserDoc] = useState(null);
  const [extensionConfig, setExtensionConfig] = useState(DEFAULT_EXTENSION_CONFIG);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [status, setStatus] = useState(null); // { kind: 'busy' | 'error', message }
  const [pending, setPending] = useState([]); // [{ jobId, imageUrl, sourceUrl, startedAt }]

  // Initial load.
  useEffect(() => {
    Promise.all([
      getPrompts(),
      getSettings(),
      getKeys(),
      getUserDoc(),
      getCachedExtensionConfig(),
    ]).then(([p, s, k, u, cfg]) => {
      setPrompts(p);
      setSettingsState(s);
      setKeys(k);
      setUserDoc(u);
      setExtensionConfig(cfg);
    });
    const unsubPrompts = subscribe('prompts', (v) => setPrompts(Array.isArray(v) ? v : []));
    const unsubSettings = subscribe('settings', (v) => setSettingsState(v));
    const unsubKeys = subscribe('keys', (v) => setKeys(v || {}));
    const unsubUserDoc = subscribe('userDoc', (v) => setUserDoc(v || null));
    const unsubConfig = subscribe('extensionConfig', (v) => setExtensionConfig({ ...DEFAULT_EXTENSION_CONFIG, ...(v || {}) }));
    // Native Firebase Auth + Firestore subscription. Pushes the
    // signed-in user's doc + apiKeys into chrome.storage.local so the
    // subscriptions above pick the changes up naturally.
    const detachNative = attachNativeSync();
    // Live Firestore subscription to the admin's credit policy.
    // Mirrors into chrome.storage.local.extensionConfig so the SW
    // and any other side panel see the same value within a second.
    const detachConfig = subscribeExtensionConfig((cfg) => setExtensionConfig(cfg));
    return () => {
      unsubPrompts();
      unsubSettings();
      unsubKeys();
      unsubUserDoc();
      unsubConfig();
      detachNative();
      detachConfig();
    };
  }, []);

  // Listen for background generation events so the UI shows a spinner
  // and an error toast in sync with what's happening in the SW.
  useEffect(() => {
    if (typeof chrome === 'undefined' || !chrome.runtime?.onMessage) return;
    const handler = (msg) => {
      if (!msg || typeof msg !== 'object') return;
      if (msg.type === MSG.GENERATION_STARTED) {
        setPending((cur) => {
          const next = [
            { jobId: msg.jobId, imageUrl: msg.imageUrl || '', sourceUrl: msg.sourceUrl || '', startedAt: Date.now() },
            ...cur.filter((j) => j.jobId !== msg.jobId),
          ].slice(0, MAX_PENDING);
          return next;
        });
        setStatus(null);
      } else if (msg.type === MSG.PROMPT_GENERATED) {
        setPending((cur) => cur.filter((j) => j.jobId !== msg.jobId));
        setStatus(null);
      } else if (msg.type === MSG.PROMPT_FAILED) {
        setPending((cur) => cur.filter((j) => j.jobId !== msg.jobId));
        setStatus({ kind: 'error', message: msg.error || 'Generation failed.' });
      }
    };
    chrome.runtime.onMessage.addListener(handler);
    return () => chrome.runtime.onMessage.removeListener(handler);
  }, []);

  // Sweep stale in-flight rows whose SW broadcast got lost (e.g. SW
  // killed mid-fetch). 90s is conservative — the longest provider
  // call we've seen is ~30s.
  useEffect(() => {
    if (pending.length === 0) return undefined;
    const timer = setInterval(() => {
      const now = Date.now();
      setPending((cur) => cur.filter((j) => now - j.startedAt < PENDING_TTL_MS));
    }, 5_000);
    return () => clearInterval(timer);
  }, [pending.length]);

  const handleDelete = useCallback(async (id) => {
    const next = await removePrompt(id);
    setPrompts(next);
  }, []);

  // Header "Clear" button. Confirms before wiping so an accidental
  // click after a long capture session can't destroy work.
  const handleClearPromptsConfirmed = useCallback(async () => {
    if (!prompts.length && !pending.length) return;
    const total = prompts.length + pending.length;
    if (!confirm(`Clear all ${total} prompt${total === 1 ? '' : 's'} from the side panel? Images and generated text will be removed. This cannot be undone.`)) return;
    const next = await clearPrompts();
    setPrompts(next);
    setPending([]);
    setStatus(null);
  }, [prompts.length, pending.length]);

  // Header "Reload" button. Restarts the SW + every extension page;
  // useful when the SW gets wedged or sign-in stalls.
  const handleReloadExtension = useCallback(() => {
    if (!confirm('Reload the extension? Any in-flight prompt generation will be cancelled.')) return;
    try {
      chrome.runtime.reload();
    } catch (e) {
      setStatus({ kind: 'error', message: `Could not reload extension: ${e?.message || e}` });
    }
  }, []);

  const handleExport = useCallback(async () => {
    try {
      await downloadPromptsTxt(prompts);
    } catch (e) {
      setStatus({ kind: 'error', message: e.message || 'Export failed.' });
    }
  }, [prompts]);

  const handleToggleCapture = useCallback(async (next) => {
    const updated = await setSettings({ captureMode: !!next });
    setSettingsState(updated);
  }, []);

  if (!settings) {
    return (
      <div className="flex h-full items-center justify-center text-zinc-500 text-sm">
        Loading…
      </div>
    );
  }

  // v0.5.1+ no longer has a single "active" provider — every synced
  // provider participates in the auto-fallback rotation. The header
  // and onboarding cards take the plan length so they can show how
  // many providers are wired up.
  const attemptPlan = buildAttemptPlan(keys);
  const hasAnyKey = attemptPlan.length > 0;
  const isSignedIn = !!(userDoc && userDoc.uid);
  // Layered onboarding: signed-out users get SignInHero first, then
  // (after sign-in) KeyOnboarding if no key is synced yet, then the
  // empty-state / prompt list. Once the user has captured prompts we
  // never hide them behind onboarding cards.
  const showSignInHero = !isSignedIn && prompts.length === 0 && pending.length === 0;
  const showKeyOnboarding = isSignedIn && !hasAnyKey && prompts.length === 0 && pending.length === 0;
  const captureMode = !!settings.captureMode;

  return (
    <div className="flex h-full flex-col">
      <HeaderBar
        providerCount={attemptPlan.length}
        extensionConfig={extensionConfig}
        onOpenSettings={() => setSettingsOpen(true)}
        onExport={handleExport}
        exportDisabled={prompts.length === 0}
        onClearPrompts={handleClearPromptsConfirmed}
        onReloadExtension={handleReloadExtension}
        promptCount={prompts.length}
        captureMode={captureMode}
        onToggleCapture={handleToggleCapture}
        userDoc={userDoc}
      />

      {status && (
        <StatusBanner
          kind={status.kind}
          message={status.message}
          onDismiss={() => setStatus(null)}
        />
      )}

      <div className="flex-1 overflow-y-auto">
        {showSignInHero ? (
          <SignInHero />
        ) : showKeyOnboarding ? (
          <KeyOnboarding onOpenSettings={() => setSettingsOpen(true)} />
        ) : (
          <>
            {pending.length > 0 && (
              <ul>
                {pending.map((job) => (
                  <li key={job.jobId}>
                    <PendingRow job={job} />
                  </li>
                ))}
              </ul>
            )}
            {prompts.length === 0 && pending.length === 0 ? (
              <EmptyState
                captureMode={captureMode}
                onError={(message) => setStatus({ kind: 'error', message })}
              />
            ) : (
              <>
                <PromptList prompts={prompts} onDelete={handleDelete} />
                {/* Always keep a small drop target available below the
                    list so the user can keep adding local files without
                    scrolling back up. */}
                <div className="px-5 pb-5">
                  <DropTarget onError={(message) => setStatus({ kind: 'error', message })} />
                </div>
              </>
            )}
          </>
        )}
      </div>

      {settingsOpen && (
        <SettingsDrawer
          settings={settings}
          onClose={() => setSettingsOpen(false)}
          userDoc={userDoc}
        />
      )}
    </div>
  );
}
