import React, { useState } from 'react';
import { KeyRound, ExternalLink, ArrowRight, Globe, ChevronDown } from 'lucide-react';
import { setKey } from '../../lib/storage.js';

export default function KeyOnboarding({ provider, onOpenSettings }) {
  const [manualOpen, setManualOpen] = useState(false);
  const [value, setValue] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const handleSave = async (e) => {
    e.preventDefault();
    setError('');
    const trimmed = value.trim();
    if (!trimmed) {
      setError('Paste a key first.');
      return;
    }
    if (provider.keyPrefix && !trimmed.startsWith(provider.keyPrefix)) {
      setError(`That doesn't look like a ${provider.name} key (expected to start with "${provider.keyPrefix}").`);
      return;
    }
    setSaving(true);
    try {
      await setKey(provider.id, trimmed);
      setValue('');
    } catch (err) {
      setError(err.message || 'Could not save key.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="px-4 py-5 space-y-5">
      {/* Primary path: open csvtree.pro.bd, keys sync automatically. */}
      <section>
        <div className="flex items-center gap-2 mb-3">
          <div className="flex h-9 w-9 items-center justify-center rounded-md bg-gradient-to-br from-amber-400/20 to-orange-600/20 text-orange-400">
            <Globe size={18} />
          </div>
          <div>
            <h2 className="text-sm font-semibold text-zinc-100">Connect to CSV Tree</h2>
            <p className="text-xs text-zinc-500">
              Open the site and sign in once. Your saved keys appear here automatically.
            </p>
          </div>
        </div>

        <a
          href="https://csvtree.pro.bd/?mode=img2prompt"
          target="_blank"
          rel="noreferrer"
          className="btn-primary w-full justify-center"
        >
          Open csvtree.pro.bd
          <ExternalLink size={13} />
        </a>

        <ol className="mt-3 space-y-1 text-[11px] text-zinc-500 leading-relaxed list-decimal list-inside">
          <li>Sign in with Google (top-right corner).</li>
          <li>Open Settings → API Keys → add a Groq / Gemini / OpenAI key.</li>
          <li>Come back to this side panel. Your key is here.</li>
        </ol>
      </section>

      <div className="border-t border-zinc-800/80" />

      {/* Fallback: paste a key directly. */}
      <section>
        <button
          type="button"
          onClick={() => setManualOpen((v) => !v)}
          className="flex w-full items-center justify-between text-xs font-medium text-zinc-400 hover:text-zinc-200"
        >
          <span className="flex items-center gap-1.5">
            <KeyRound size={12} />
            Or paste a {provider.name} key manually
          </span>
          <ChevronDown size={13} className={`transition ${manualOpen ? 'rotate-180' : ''}`} />
        </button>

        {manualOpen && (
          <form onSubmit={handleSave} className="mt-3 space-y-2.5">
            <div>
              <label className="field-label mb-1.5 block">API key</label>
              <input
                type="password"
                autoComplete="off"
                spellCheck={false}
                value={value}
                onChange={(e) => setValue(e.target.value)}
                placeholder={provider.keyPrefix ? `${provider.keyPrefix}…` : 'sk-…'}
                className="field-input font-mono text-xs"
              />
            </div>

            {error && <div className="text-xs text-rose-400">{error}</div>}

            <div className="flex items-center justify-between gap-2 pt-1">
              <a
                href={provider.docsUrl}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1 text-xs text-orange-400 hover:text-orange-300"
              >
                Where do I get one?
                <ExternalLink size={11} />
              </a>
              <button type="submit" disabled={saving} className="btn-primary">
                {saving ? 'Saving…' : (
                  <>
                    Save
                    <ArrowRight size={14} />
                  </>
                )}
              </button>
            </div>

            <button
              type="button"
              onClick={onOpenSettings}
              className="text-[11px] text-zinc-500 hover:text-zinc-300 underline"
            >
              Change active provider
            </button>
          </form>
        )}
      </section>
    </div>
  );
}
