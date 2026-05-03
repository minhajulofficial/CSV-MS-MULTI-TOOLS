import React, { useState, useEffect, useMemo } from 'react';
import { X, Plus, Eye, EyeOff, Trash2, ExternalLink, CheckCircle2, Heart, Zap, Shield, Key, Lock, Megaphone } from 'lucide-react';
import {
  PROVIDERS, getProvider,
  listKeysMasked, addKey, removeKey, setActiveKey,
  getSelectedProvider, setSelectedProvider,
  getAutoFallback, setAutoFallback,
  isProviderEnabled, hasAdminKey,
} from '../services/aiApi';
import { useToast } from '../contexts/ToastContext';
import useEscapeKey from '../hooks/useEscapeKey';
import { useSiteSettings } from '../contexts/SettingsContext';
import { useAuth } from '../contexts/AuthContext';

export default function ApiKeysModal({ open, onClose }) {
  const [selectedProvider, setSelected] = useState(getSelectedProvider());
  const [keys, setKeys] = useState([]);
  const [newKey, setNewKey] = useState('');
  const [showKeyId, setShowKeyId] = useState(null);
  const [autoFallback, setAutoFallbackState] = useState(getAutoFallback());
  const toast = useToast();
  const { settings } = useSiteSettings();
  const { userDoc } = useAuth();
  const adminKeyNotes = userDoc?.adminApiKeyNotes || {};

  // Filter PROVIDERS by what the admin has enabled site-wide. Keep providers
  // for which the user has either a stored key or an admin-provided key
  // even when disabled — those are still functional.
  const enabledProviders = useMemo(() => {
    return PROVIDERS.filter((p) => {
      if (isProviderEnabled(p.id)) return true;
      if (hasAdminKey(p.id)) return true;
      return false;
    });
  }, [settings?.aiProviders]); // eslint-disable-line react-hooks/exhaustive-deps

  useEscapeKey(open ? onClose : undefined);

  useEffect(() => {
    if (!open) return;
    let initial = getSelectedProvider();
    // If the previously-selected provider has been disabled, fall back to
    // the first enabled one so the modal doesn't render an empty pane.
    if (!enabledProviders.find((p) => p.id === initial) && enabledProviders[0]) {
      initial = enabledProviders[0].id;
      setSelectedProvider(initial);
    }
    setSelected(initial);
    refresh(initial);
    setAutoFallbackState(getAutoFallback());
  }, [open, enabledProviders]);

  function handleToggleFallback() {
    const next = !autoFallback;
    setAutoFallbackState(next);
    setAutoFallback(next);
  }

  function refresh(provider) {
    setKeys(listKeysMasked(provider));
  }

  function handleSelectProvider(p) {
    setSelected(p);
    setSelectedProvider(p);
    refresh(p);
    setNewKey('');
    setShowKeyId(null);
  }

  function handleAdd() {
    try {
      addKey(selectedProvider, newKey);
      toast.success('Key added.');
      setNewKey('');
      refresh(selectedProvider);
    } catch (err) {
      toast.error(err.message);
    }
  }

  function handleRemove(id) {
    removeKey(selectedProvider, id);
    refresh(selectedProvider);
  }

  function handleActivate(id) {
    setActiveKey(selectedProvider, id);
    refresh(selectedProvider);
  }

  if (!open) return null;
  const provider = getProvider(selectedProvider);

  return (
    <div className="fixed inset-0 z-[60] bg-black/50 backdrop-blur-sm flex items-center justify-center p-4" onClick={onClose}>
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-3xl rounded-2xl bg-white dark:bg-gray-900 shadow-2xl border border-gray-200 dark:border-gray-800 overflow-hidden flex flex-col max-h-[90vh]"
      >
        <div className="flex items-center justify-between p-4 border-b border-gray-100 dark:border-gray-800">
          <div className="flex items-center gap-2">
            <div className="p-1.5 rounded-lg bg-green-100 dark:bg-green-900/30">
              <Key size={16} className="text-green-600 dark:text-green-400" />
            </div>
            <h2 className="text-base font-bold uppercase tracking-wider">API Keys</h2>
          </div>
          <button onClick={onClose} className="p-1.5 rounded-lg text-gray-400 hover:text-gray-700 dark:hover:text-gray-200 hover:bg-gray-100 dark:hover:bg-gray-800 transition-colors">
            <X size={18} />
          </button>
        </div>

        {settings?.apiKeysNotice && settings.apiKeysNotice.trim() && (
          <div className="px-4 py-3 bg-amber-50 dark:bg-amber-900/20 border-b border-amber-200 dark:border-amber-900/40 flex items-start gap-2">
            <Megaphone size={14} className="text-amber-600 dark:text-amber-400 mt-0.5 flex-shrink-0" />
            <p className="text-[12px] text-amber-800 dark:text-amber-200 whitespace-pre-wrap leading-snug">
              {settings.apiKeysNotice}
            </p>
          </div>
        )}

        <div className="flex flex-col md:flex-row min-h-0 flex-1">
          {/* Left: providers list */}
          <aside className="md:w-56 border-b md:border-b-0 md:border-r border-gray-100 dark:border-gray-800 bg-gray-50/50 dark:bg-gray-900/50">
            <div className="px-4 py-3">
              <p className="text-[10px] font-bold text-gray-400 uppercase tracking-wider flex items-center gap-1">
                <Shield size={10} /> Providers
              </p>
            </div>
            <ul className="px-2 pb-3">
              {enabledProviders.map((p) => {
                const isActive = p.id === selectedProvider;
                const hasKey = listKeysMasked(p.id).length > 0;
                const adminProvided = hasAdminKey(p.id);
                return (
                  <li key={p.id}>
                    <button
                      onClick={() => handleSelectProvider(p.id)}
                      className={`w-full flex items-center justify-between gap-2 px-3 py-2 rounded-lg text-left transition-colors ${
                        isActive ? 'bg-green-100/60 dark:bg-green-900/30 text-gray-900 dark:text-white' : 'text-gray-600 dark:text-gray-400 hover:bg-gray-100 dark:hover:bg-gray-800'
                      }`}
                    >
                      <span className="flex items-center gap-2">
                        <ProviderIcon id={p.id} active={isActive} />
                        <span className="text-sm font-semibold">{p.name}</span>
                      </span>
                      <span className="flex items-center gap-1">
                        {adminProvided && (
                          <span title="Admin-provided key" className="inline-flex items-center text-blue-500">
                            <Lock size={10} />
                          </span>
                        )}
                        {hasKey && <span className="w-1.5 h-1.5 rounded-full bg-green-500" />}
                      </span>
                    </button>
                  </li>
                );
              })}
              {enabledProviders.length === 0 && (
                <li className="px-3 py-2 text-[11px] text-gray-400 italic">
                  No providers enabled. Contact admin.
                </li>
              )}
            </ul>
            <div className="px-4 pb-3 hidden md:block">
              <p className="text-[10px] text-gray-400 leading-relaxed">Keys are encrypted &amp; stored locally in your browser.</p>
            </div>
            <div className="px-4 pb-4 hidden md:block">
              <label className="flex items-start gap-2 cursor-pointer select-none">
                <input
                  type="checkbox"
                  className="mt-0.5 accent-green-500"
                  checked={autoFallback}
                  onChange={handleToggleFallback}
                />
                <span>
                  <span className="text-[11px] font-bold text-gray-700 dark:text-gray-200">
                    Auto-fallback {autoFallback ? '(ON)' : '(OFF)'}
                  </span>
                  <span className="block text-[10px] text-gray-500 dark:text-gray-400 leading-snug">
                    {autoFallback
                      ? 'Rotates across every provider when a key fails — generation never stops as long as one key works.'
                      : `Use only ${getProvider(selectedProvider).name}. If every key for this provider fails, the generation will stop instead of switching providers.`}
                  </span>
                </span>
              </label>
            </div>
          </aside>

          {/* Right: provider details */}
          <section className="flex-1 p-5 overflow-y-auto">
            <div className="flex items-start justify-between mb-3 gap-3 flex-wrap">
              <div>
                <div className="flex items-center gap-2 flex-wrap">
                  <h3 className="text-xl font-bold">{provider.name}</h3>
                  {provider.free && (
                    <span className="text-[9px] px-2 py-0.5 rounded-full bg-green-100 dark:bg-green-900/40 text-green-700 dark:text-green-300 font-bold uppercase tracking-wider">Free</span>
                  )}
                  {hasAdminKey(selectedProvider) && (
                    <span className="text-[9px] px-2 py-0.5 rounded-full bg-blue-100 dark:bg-blue-900/40 text-blue-700 dark:text-blue-300 font-bold uppercase tracking-wider inline-flex items-center gap-1">
                      <Lock size={9} /> Admin-provided
                    </span>
                  )}
                </div>
                <p className="text-xs text-gray-500 dark:text-gray-400 mt-0.5">{provider.description}</p>
                {provider.needsProxy && (
                  <p className="text-[11px] mt-1.5 px-2 py-1.5 rounded-md bg-amber-50 dark:bg-amber-900/20 text-amber-700 dark:text-amber-300 border border-amber-200 dark:border-amber-800">
                    <strong>Heads up:</strong> {provider.name}'s API doesn't allow direct browser calls (no CORS). Generation from this app will fail until a backend proxy is added. The key is still saved here for when proxy support lands.
                  </p>
                )}
              </div>
              <a
                href={provider.docsUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-gray-200 dark:border-gray-700 text-xs font-semibold hover:bg-gray-50 dark:hover:bg-gray-800 transition-colors"
              >
                <ExternalLink size={12} /> Get API Key
              </a>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mb-4">
              <div>
                <label className="block text-[10px] font-bold text-gray-500 uppercase tracking-wider mb-1.5">Model</label>
                <div className="px-3 py-2 rounded-lg border border-gray-200 dark:border-gray-700 bg-gray-50 dark:bg-gray-800/50 text-sm">
                  {provider.model}
                </div>
                <p className="text-[10px] text-gray-400 mt-1 flex items-center gap-1">
                  <Zap size={9} /> Supports image analysis
                </p>
              </div>
              <div>
                <label className="block text-[10px] font-bold text-gray-500 uppercase tracking-wider mb-1.5">Add API Key</label>
                <div className="flex gap-1">
                  <input
                    type="password"
                    value={newKey}
                    onChange={(e) => setNewKey(e.target.value)}
                    onKeyDown={(e) => e.key === 'Enter' && handleAdd()}
                    placeholder={provider.keyHint ? `Format: ${provider.keyHint}` : `Enter ${provider.name} API key`}
                    className="flex-1 px-3 py-2 rounded-lg border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 text-sm font-mono focus:outline-none focus:border-green-500"
                  />
                  <button
                    onClick={handleAdd}
                    disabled={!newKey.trim()}
                    className="px-3 rounded-lg bg-gray-800 dark:bg-gray-700 text-white hover:bg-gray-900 dark:hover:bg-gray-600 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
                    title="Add key"
                  >
                    <Plus size={16} />
                  </button>
                </div>
              </div>
            </div>

            {hasAdminKey(selectedProvider) && (
              <div className="mb-3 px-3 py-2 rounded-lg border border-blue-200 dark:border-blue-900/40 bg-blue-50 dark:bg-blue-900/20 text-[11px] text-blue-700 dark:text-blue-300 flex items-start gap-2">
                <Lock size={12} className="mt-0.5 flex-shrink-0" />
                <span>
                  <span className="font-bold">An admin has provisioned a {provider.name} key for your account.</span>{' '}
                  It will be used automatically before any key you add yourself. The key value is hidden for security.
                  {adminKeyNotes[selectedProvider] && (
                    <span className="block mt-2 px-2.5 py-1.5 rounded bg-white dark:bg-gray-900 border border-blue-200 dark:border-blue-900/60 text-blue-800 dark:text-blue-200">
                      <span className="text-[9px] font-bold uppercase tracking-wider opacity-60">Note from admin</span>
                      <br />
                      {adminKeyNotes[selectedProvider]}
                    </span>
                  )}
                </span>
              </div>
            )}

            <div className="mb-1">
              <p className="text-[10px] font-bold text-gray-500 uppercase tracking-wider">Your Stored Keys ({keys.length})</p>
            </div>

            <div className="space-y-2">
              {keys.length === 0 && (
                <div className="text-xs text-gray-400 dark:text-gray-500 py-6 text-center border border-dashed border-gray-200 dark:border-gray-700 rounded-lg">
                  No keys stored yet. Paste one above to get started.
                </div>
              )}
              {keys.map((k) => (
                <div
                  key={k.id}
                  className="flex items-center gap-3 px-3 py-2.5 rounded-lg border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800/50"
                >
                  <span className="font-mono text-xs text-gray-700 dark:text-gray-200">
                    {showKeyId === k.id ? k.value : k.masked}
                  </span>
                  <KeyStatusBadges entry={k} />
                  <div className="flex-1" />
                  <button
                    onClick={() => handleActivate(k.id)}
                    title={k.status === 'active' ? 'Active key' : 'Set as active'}
                    className={`p-1.5 rounded-md ${
                      k.status === 'active'
                        ? 'text-green-500'
                        : 'text-gray-400 hover:text-green-500 hover:bg-green-50 dark:hover:bg-green-900/20'
                    } transition-colors`}
                  >
                    <CheckCircle2 size={14} />
                  </button>
                  <button
                    onClick={() => setShowKeyId((curr) => (curr === k.id ? null : k.id))}
                    title="Show / hide"
                    className="p-1.5 rounded-md text-gray-400 hover:text-gray-700 dark:hover:text-gray-200 hover:bg-gray-100 dark:hover:bg-gray-700 transition-colors"
                  >
                    {showKeyId === k.id ? <EyeOff size={14} /> : <Eye size={14} />}
                  </button>
                  <button
                    onClick={() => handleRemove(k.id)}
                    title="Delete key"
                    className="p-1.5 rounded-md text-red-500 hover:bg-red-50 dark:hover:bg-red-900/20 transition-colors"
                  >
                    <Trash2 size={14} />
                  </button>
                </div>
              ))}
            </div>

            <p className="md:hidden text-[10px] text-gray-400 mt-4">Keys are encrypted &amp; stored locally in your browser.</p>
          </section>
        </div>

        <div className="px-4 py-3 border-t border-gray-100 dark:border-gray-800 flex items-center justify-end gap-2 bg-gray-50/50 dark:bg-gray-900/50">
          <button
            onClick={onClose}
            className="px-4 py-1.5 rounded-lg text-xs font-bold text-gray-500 hover:text-gray-700 dark:hover:text-gray-200 uppercase tracking-wider transition-colors flex items-center gap-1"
          >
            <X size={12} /> Close
          </button>
          <button
            onClick={onClose}
            className="px-5 py-1.5 rounded-lg text-xs font-bold uppercase tracking-wider bg-gray-900 dark:bg-white text-white dark:text-gray-900 hover:opacity-90 transition-opacity"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
}

function KeyStatusBadges({ entry }) {
  const isActive = entry.status === 'active';
  const isUnhealthy = entry.health === 'unhealthy' || entry.status === 'unhealthy';
  // Cooldown—key auto-rehabs after 5 min in aiApi.
  const cooldownLeft = isUnhealthy && entry.lastFailedAt
    ? Math.max(0, 5 * 60 * 1000 - (Date.now() - entry.lastFailedAt))
    : 0;
  const inCooldown = cooldownLeft > 0;

  return (
    <>
      {isActive && (
        <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-green-600 dark:text-green-400">
          <CheckCircle2 size={11} /> Active
        </span>
      )}
      {inCooldown ? (
        <span
          title={`Skipped from rotation, will retry in ~${Math.ceil(cooldownLeft / 60000)} min`}
          className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[9px] font-bold uppercase tracking-wider bg-amber-50 dark:bg-amber-900/30 text-amber-600 dark:text-amber-400"
        >
          <span className="w-1.5 h-1.5 rounded-full bg-amber-500" /> Cooling down
        </span>
      ) : isUnhealthy ? (
        <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[9px] font-bold uppercase tracking-wider bg-red-50 dark:bg-red-900/30 text-red-600 dark:text-red-400">
          <span className="w-1.5 h-1.5 rounded-full bg-red-500" /> Unhealthy
        </span>
      ) : (
        <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-emerald-600 dark:text-emerald-400">
          <Heart size={11} /> Healthy
        </span>
      )}
    </>
  );
}

function ProviderIcon({ id, active }) {
  // Simple coloured letter badge per provider — keeps the UI lightweight
  // and avoids an external icon dep.
  const map = {
    groq:       { letter: 'G', from: 'from-orange-400', to: 'to-orange-600' },
    gemini:     { letter: 'G', from: 'from-blue-400',   to: 'to-purple-600' },
    mistral:    { letter: 'M', from: 'from-amber-400',  to: 'to-rose-500' },
    openai:     { letter: 'O', from: 'from-emerald-400', to: 'to-teal-600' },
    openrouter: { letter: 'R', from: 'from-fuchsia-400', to: 'to-pink-600' },
  };
  const cfg = map[id] || map.groq;
  return (
    <span className={`w-6 h-6 rounded-md bg-gradient-to-br ${cfg.from} ${cfg.to} text-white text-[10px] font-bold flex items-center justify-center ${active ? 'ring-2 ring-green-300 dark:ring-green-700' : ''}`}>
      {cfg.letter}
    </span>
  );
}
