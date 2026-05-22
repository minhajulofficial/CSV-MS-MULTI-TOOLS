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
  getKeysMeta,
  getUserDoc,
} from '../lib/storage.js';
import { downloadPromptsTxt } from '../lib/txt-export.js';
import { MSG } from '../lib/messages.js';
import { getProvider } from '../lib/providers.js';
import { attachNativeSync } from '../lib/native-sync.js';

// Max in-flight rows kept on screen so the panel doesn't grow without
// bound if the background SW dies before broadcasting completion.
const MAX_PENDING = 6;
const PENDING_TTL_MS = 90_000;

export default function App() {
  const [prompts, setPrompts] = useState([]);
  const [settings, setSettingsState] = useState(null);
  const [keys, setKeys] = useState({});
  const [keysMeta, setKeysMeta] = useState({});
  const [userDoc, setUserDoc] = useState(null);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [status, setStatus] = useState(null); // { kind: 'busy' | 'error', message }
  const [pending, setPending] = useState([]); // [{ jobId, imageUrl, sourceUrl, startedAt }]

  // Initial load.
  useEffect(() => {
    Promise.all([
      getPrompts(),
      getSettings(),
      getKeys(),
      getKeysMeta(),
      getUserDoc(),
    ]).then(([p, s, k, m, u]) => {
      setPrompts(p);
      setSettingsState(s);
      setKeys(k);
      setKeysMeta(m);
      setUserDoc(u);
    });
    const unsubPrompts = subscribe('prompts', (v) => setPrompts(Array.isArray(v) ? v : []));
    const unsubSettings = subscribe('settings', (v) => setSettingsState(v));
    const unsubKeys = subscribe('keys', (v) => setKeys(v || {}));
    const unsubKeysMeta = subscribe('keysMeta', (v) => setKeysMeta(v || {}));
    const unsubUserDoc = subscribe('userDoc', (v) => setUserDoc(v || null));
    // Native Firebase Auth + Firestore subscription. Pushes the
    // signed-in user's doc + apiKeys into chrome.storage.local so the
    // subscriptions above pick the changes up naturally.
    const detachNative = attachNativeSync();
    return () => {
      unsubPrompts();
      unsubSettings();
      unsubKeys();
      unsubKeysMeta();
      unsubUserDoc();
      detachNative();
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

  const handleClearAll = useCallback(async () => {
    const next = await clearPrompts();
    setPrompts(next);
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

  // When the site syncs a key for a provider the user hasn't selected,
  // and they have no key for the currently selected provider, silently
  // switch to the synced one. Without this, a user who saves a Gemini
  // key on the site is still stuck on Groq (the factory default) and
  // sees the onboarding card forever.
  useEffect(() => {
    if (!settings) return;
    const current = settings.activeProvider;
    if (keys[current]) return;
    const firstSynced = Object.keys(keys).find((id) => keys[id]);
    if (firstSynced && firstSynced !== current) {
      setSettings({ activeProvider: firstSynced }).then((s) => setSettingsState(s));
    }
  }, [keys, settings]);

  if (!settings) {
    return (
      <div className="flex h-full items-center justify-center text-zinc-500 text-sm">
        Loading…
      </div>
    );
  }

  const activeProvider = getProvider(settings.activeProvider);
  const hasAnyKey = Object.values(keys).some((v) => !!v);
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
        provider={activeProvider}
        onOpenSettings={() => setSettingsOpen(true)}
        onExport={handleExport}
        exportDisabled={prompts.length === 0}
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
          <KeyOnboarding
            provider={activeProvider}
            onOpenSettings={() => setSettingsOpen(true)}
          />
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
          keys={keys}
          keysMeta={keysMeta}
          promptCount={prompts.length}
          onClose={() => setSettingsOpen(false)}
          onClearAll={handleClearAll}
          userDoc={userDoc}
        />
      )}
    </div>
  );
}
