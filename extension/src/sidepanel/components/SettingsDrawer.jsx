import React, { useState } from 'react';
import { X, KeyRound, ExternalLink, Trash2, Globe } from 'lucide-react';
import { PROVIDERS, maskKey } from '../../lib/providers.js';
import { setSettings, setKey } from '../../lib/storage.js';

export default function SettingsDrawer({ settings, keys, keysMeta = {}, promptCount, onClose, onClearAll }) {
  const [draftKey, setDraftKey] = useState({});
  const [showKey, setShowKey] = useState({});
  const [savingKey, setSavingKey] = useState({});

  const updateSetting = (patch) => setSettings(patch);

  const handleKeySave = async (providerId) => {
    const value = (draftKey[providerId] || '').trim();
    if (!value) return;
    setSavingKey((s) => ({ ...s, [providerId]: true }));
    try {
      await setKey(providerId, value);
      setDraftKey((d) => ({ ...d, [providerId]: '' }));
    } finally {
      setSavingKey((s) => ({ ...s, [providerId]: false }));
    }
  };

  const handleKeyRemove = async (providerId) => {
    await setKey(providerId, '');
  };

  return (
    <div className="fixed inset-0 z-50 flex flex-col bg-zinc-950">
      <header className="flex items-center justify-between border-b border-zinc-800/80 px-3 py-2.5">
        <h2 className="text-sm font-semibold text-zinc-100">Settings</h2>
        <button type="button" onClick={onClose} className="btn-ghost" aria-label="Close">
          <X size={15} />
        </button>
      </header>

      <div className="flex-1 overflow-y-auto px-3 py-4 space-y-6">
        {/* Active provider */}
        <section>
          <h3 className="field-label mb-2">Active provider</h3>
          <select
            value={settings.activeProvider}
            onChange={(e) => updateSetting({ activeProvider: e.target.value })}
            className="field-input"
          >
            {PROVIDERS.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name} — {p.model}
              </option>
            ))}
          </select>
          <p className="mt-1.5 text-[11px] text-zinc-500">
            {PROVIDERS.find((p) => p.id === settings.activeProvider)?.description}
          </p>
        </section>

        {/* API keys */}
        <section>
          <h3 className="field-label mb-2 flex items-center gap-1.5">
            <KeyRound size={12} /> API keys
          </h3>
          <ul className="space-y-3">
            {PROVIDERS.map((p) => {
              const saved = keys[p.id];
              return (
                <li key={p.id} className="rounded-md border border-zinc-800/80 p-2.5">
                  <div className="flex items-center justify-between gap-2 mb-1.5">
                    <div className="min-w-0">
                      <div className="text-xs font-medium text-zinc-200">{p.name}</div>
                      <div className="text-[10px] text-zinc-500 truncate">{p.freeLimit}</div>
                    </div>
                    <a
                      href={p.docsUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-0.5 text-[10px] text-orange-400 hover:text-orange-300 whitespace-nowrap"
                    >
                      Get key
                      <ExternalLink size={9} />
                    </a>
                  </div>

                  {saved ? (
                    <div className="flex items-center justify-between gap-2">
                      <div className="min-w-0">
                        <code className="text-[11px] text-zinc-400 font-mono">{maskKey(saved)}</code>
                        {keysMeta[p.id]?.source === 'site' && (
                          <span className="ml-1.5 inline-flex items-center gap-0.5 rounded bg-emerald-500/10 px-1.5 py-0.5 text-[9px] uppercase tracking-wide text-emerald-300">
                            <Globe size={8} />
                            Synced
                          </span>
                        )}
                      </div>
                      <button
                        type="button"
                        onClick={() => handleKeyRemove(p.id)}
                        className="btn-danger"
                        title={
                          keysMeta[p.id]?.source === 'site'
                            ? 'Remove the synced copy. Will reappear next time you visit csvtree.pro.bd.'
                            : 'Remove this key.'
                        }
                      >
                        <Trash2 size={11} />
                        Remove
                      </button>
                    </div>
                  ) : (
                    <div className="flex gap-1.5">
                      <input
                        type={showKey[p.id] ? 'text' : 'password'}
                        spellCheck={false}
                        autoComplete="off"
                        value={draftKey[p.id] || ''}
                        onChange={(e) => setDraftKey((d) => ({ ...d, [p.id]: e.target.value }))}
                        placeholder={p.keyPrefix ? `${p.keyPrefix}…` : 'paste key'}
                        className="field-input font-mono text-[11px]"
                      />
                      <button
                        type="button"
                        onClick={() => handleKeySave(p.id)}
                        disabled={savingKey[p.id]}
                        className="btn-primary"
                      >
                        {savingKey[p.id] ? '…' : 'Save'}
                      </button>
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        </section>

        {/* Length controls */}
        <section>
          <h3 className="field-label mb-2">Prompt length (characters)</h3>
          <div className="grid grid-cols-2 gap-2">
            <label className="block">
              <span className="text-[10px] text-zinc-500">Minimum</span>
              <input
                type="number"
                min={40}
                max={5000}
                step={50}
                value={settings.promptMin}
                onChange={(e) => updateSetting({ promptMin: Number(e.target.value) || 600 })}
                className="field-input"
              />
            </label>
            <label className="block">
              <span className="text-[10px] text-zinc-500">Maximum</span>
              <input
                type="number"
                min={50}
                max={6000}
                step={50}
                value={settings.promptMax}
                onChange={(e) => updateSetting({ promptMax: Number(e.target.value) || 1200 })}
                className="field-input"
              />
            </label>
          </div>
        </section>

        {/* Capture behaviour */}
        <section>
          <h3 className="field-label mb-2">Capture behaviour</h3>
          <div className="space-y-2">
            <Toggle
              label="One-click capture mode"
              hint="When on, clicking any image on any tab adds it to the prompt list. Same as the Start Capture pill at the top."
              value={settings.captureMode}
              onChange={(v) => updateSetting({ captureMode: v })}
            />
            <Toggle
              label="Show wand button on hover (legacy)"
              hint="Floating ✦ wand appears on each image. Useful if one-click capture is too aggressive."
              value={settings.hoverOverlayEnabled}
              onChange={(v) => updateSetting({ hoverOverlayEnabled: v })}
            />
          </div>
        </section>

        {/* Style hints */}
        <section>
          <h3 className="field-label mb-2">Style hints</h3>
          <div className="space-y-2">
            <Toggle
              label="White background"
              hint="Hint the model the scene is on a clean white background."
              value={settings.whiteBackground}
              onChange={(v) => updateSetting({ whiteBackground: v })}
            />
            <Toggle
              label="Include camera parameters"
              hint="Ask for lens, aperture and shutter speed when relevant."
              value={settings.cameraParameters}
              onChange={(v) => updateSetting({ cameraParameters: v })}
            />
          </div>
        </section>

        {/* Negative words */}
        <section>
          <h3 className="field-label mb-2">Negative words</h3>
          <input
            type="text"
            value={settings.negativePromptWords}
            onChange={(e) => updateSetting({ negativePromptWords: e.target.value })}
            placeholder="comma, separated, words to avoid"
            className="field-input"
          />
        </section>

        {/* Danger zone */}
        <section>
          <h3 className="field-label mb-2 text-rose-400">Danger zone</h3>
          <button
            type="button"
            onClick={() => {
              if (confirm(`Delete all ${promptCount} collected prompt(s)? This cannot be undone.`)) {
                onClearAll();
              }
            }}
            disabled={promptCount === 0}
            className="btn-danger w-full justify-center border border-rose-500/30"
          >
            <Trash2 size={13} />
            Clear all collected prompts
          </button>
        </section>
      </div>
    </div>
  );
}

function Toggle({ label, hint, value, onChange }) {
  return (
    <label className="flex items-start gap-2.5 cursor-pointer rounded-md p-2 -mx-2 hover:bg-zinc-900/40">
      <input
        type="checkbox"
        checked={!!value}
        onChange={(e) => onChange(e.target.checked)}
        className="mt-0.5 h-3.5 w-3.5 rounded border-zinc-600 bg-zinc-900 text-orange-500 focus:ring-orange-500"
      />
      <span className="min-w-0">
        <span className="block text-xs font-medium text-zinc-200">{label}</span>
        <span className="block text-[10px] text-zinc-500 leading-snug">{hint}</span>
      </span>
    </label>
  );
}
