import React, { useEffect, useState, useCallback } from 'react';
import HeaderBar from './components/HeaderBar.jsx';
import PromptList from './components/PromptList.jsx';
import EmptyState from './components/EmptyState.jsx';
import SettingsDrawer from './components/SettingsDrawer.jsx';
import StatusBanner from './components/StatusBanner.jsx';
import KeyOnboarding from './components/KeyOnboarding.jsx';
import {
  getPrompts,
  removePrompt,
  clearPrompts,
  subscribe,
  getSettings,
  getKeys,
  getKeysMeta,
} from '../lib/storage.js';
import { downloadPromptsTxt } from '../lib/txt-export.js';
import { MSG } from '../lib/messages.js';
import { getProvider } from '../lib/providers.js';

export default function App() {
  const [prompts, setPrompts] = useState([]);
  const [settings, setSettings] = useState(null);
  const [keys, setKeys] = useState({});
  const [keysMeta, setKeysMeta] = useState({});
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [status, setStatus] = useState(null); // { kind: 'busy' | 'error', message }

  // Initial load.
  useEffect(() => {
    Promise.all([getPrompts(), getSettings(), getKeys(), getKeysMeta()]).then(([p, s, k, m]) => {
      setPrompts(p);
      setSettings(s);
      setKeys(k);
      setKeysMeta(m);
    });
    const unsubPrompts = subscribe('prompts', (v) => setPrompts(Array.isArray(v) ? v : []));
    const unsubSettings = subscribe('settings', (v) => setSettings(v));
    const unsubKeys = subscribe('keys', (v) => setKeys(v || {}));
    const unsubKeysMeta = subscribe('keysMeta', (v) => setKeysMeta(v || {}));
    return () => {
      unsubPrompts();
      unsubSettings();
      unsubKeys();
      unsubKeysMeta();
    };
  }, []);

  // Listen for background generation events so the UI shows a spinner
  // and an error toast in sync with what's happening in the SW.
  useEffect(() => {
    if (typeof chrome === 'undefined' || !chrome.runtime?.onMessage) return;
    const handler = (msg) => {
      if (!msg || typeof msg !== 'object') return;
      if (msg.type === MSG.PROMPT_GENERATED) {
        setStatus(null);
      } else if (msg.type === MSG.PROMPT_FAILED) {
        setStatus({ kind: 'error', message: msg.error || 'Generation failed.' });
      }
    };
    chrome.runtime.onMessage.addListener(handler);
    return () => chrome.runtime.onMessage.removeListener(handler);
  }, []);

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

  if (!settings) {
    return (
      <div className="flex h-full items-center justify-center text-zinc-500 text-sm">
        Loading…
      </div>
    );
  }

  const activeProvider = getProvider(settings.activeProvider);
  const hasActiveKey = Boolean(keys[activeProvider.id]);
  const showOnboarding = !hasActiveKey && prompts.length === 0;

  return (
    <div className="flex h-full flex-col">
      <HeaderBar
        provider={activeProvider}
        onOpenSettings={() => setSettingsOpen(true)}
        onExport={handleExport}
        exportDisabled={prompts.length === 0}
        promptCount={prompts.length}
      />

      {status && (
        <StatusBanner
          kind={status.kind}
          message={status.message}
          onDismiss={() => setStatus(null)}
        />
      )}

      <div className="flex-1 overflow-y-auto">
        {showOnboarding ? (
          <KeyOnboarding
            provider={activeProvider}
            onOpenSettings={() => setSettingsOpen(true)}
          />
        ) : prompts.length === 0 ? (
          <EmptyState />
        ) : (
          <PromptList prompts={prompts} onDelete={handleDelete} />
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
        />
      )}
    </div>
  );
}
