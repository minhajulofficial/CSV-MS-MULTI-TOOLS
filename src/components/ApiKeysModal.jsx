import React, { useState, useEffect, useMemo } from 'react';
import { X, Plus, Eye, EyeOff, Trash2, ExternalLink, CheckCircle2, Heart, Zap, Shield, Key, Megaphone, HelpCircle, Sparkles, Check } from 'lucide-react';
import {
  PROVIDERS, getProvider,
  listKeysMasked, addKey, removeKey, setActiveKey,
  getSelectedProvider, setSelectedProvider,
  getAutoFallback, setAutoFallback,
  isProviderEnabled, hasAdminKey, canUseProviderOnPlan, getProviderTier,
  getProviderStatus, getApiMode,
} from '../services/aiApi';
import { useToast } from '../contexts/ToastContext';
import useEscapeKey from '../hooks/useEscapeKey';
import { useSiteSettings } from '../contexts/SettingsContext';
import { useAuth } from '../contexts/AuthContext';
import { isAdmin } from '../services/userService';
import HowToGetApiModal from './HowToGetApiModal';

export default function ApiKeysModal({ open, onClose }) {
  const [selectedProvider, setSelected] = useState(getSelectedProvider());
  const [keys, setKeys] = useState([]);
  const [newKey, setNewKey] = useState('');
  const [showKeyId, setShowKeyId] = useState(null);
  const [autoFallback, setAutoFallbackState] = useState(getAutoFallback());
  const [tutorialFor, setTutorialFor] = useState(null);
  const toast = useToast();
  const { settings } = useSiteSettings();
  const { currentUser, userDoc } = useAuth();
  const isAdminUser = isAdmin(currentUser);
  const userPlan = userDoc?.plan || 'free';
  // Site-wide API mode (admin-controlled). 3 = admin keys only, so the
  // whole key-management UI collapses into an "API included" card.
  const apiMode = getApiMode();

  // Filter PROVIDERS by what the admin has enabled site-wide AND by the
  // current user's plan tier. Keep providers for which the user has
  // either a stored key or an admin-provided key even when disabled —
  // those are still functional. Admin sees every provider regardless of
  // tier so they can preview the user experience.
  const enabledProviders = useMemo(() => {
    return PROVIDERS.filter((p) => {
      if (isAdminUser) {
        return isProviderEnabled(p.id) || hasAdminKey(p.id);
      }
      // Mode 1 — user keys only. Admin keys don't count as "available",
      // so don't surface a provider merely because the admin has a key.
      if (apiMode === 1) {
        if (!isProviderEnabled(p.id)) return false;
        return canUseProviderOnPlan(p.id, userPlan);
      }
      if (hasAdminKey(p.id)) return true;
      if (!isProviderEnabled(p.id)) return false;
      return canUseProviderOnPlan(p.id, userPlan);
    });
  }, [settings?.aiProviders, settings?.providerAccess, isAdminUser, userPlan, apiMode]); // eslint-disable-line react-hooks/exhaustive-deps

  const providerGroups = useMemo(() => {
    const free = [], paid = [], legacy = [];
    enabledProviders.forEach((p) => {
      if (p.legacy) legacy.push(p);
      else if (p.free === false) paid.push(p);
      else free.push(p);
    });
    return [
      { id: 'free', label: 'Free', items: free },
      { id: 'paid', label: 'Paid', items: paid },
      { id: 'legacy', label: 'Retired', items: legacy },
    ].filter((g) => g.items.length);
  }, [enabledProviders]);

  function statusDot(p) {
    // In Mode 1 an admin key must not light the dot green — the user has
    // to supply their own. Compute status from the user's own keys only.
    const s = apiMode === 1
      ? (() => {
          const mine = listKeysMasked(p.id);
          if (!mine.length) return 'empty';
          const anyHealthy = mine.some((k) => k.health !== 'unhealthy' && k.status !== 'unhealthy');
          return anyHealthy ? 'ready' : 'cooldown';
        })()
      : getProviderStatus(p.id);
    const title = s === 'ready' ? 'Working key available' : s === 'cooldown' ? 'Keys in cooldown after failures' : 'No key saved';
    const cls = s === 'ready' ? 'bg-green-500' : s === 'cooldown' ? 'bg-amber-500' : 'bg-gray-300 dark:bg-gray-600';
    return <span title={title} className={`w-1.5 h-1.5 rounded-full ${cls}`} />;
  }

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

  // Mode 3 — API is included. Users never manage keys, so skip the whole
  // provider/key UI and show a short confirmation card instead.
  if (apiMode === 3) {
    return (
      <div className="fixed inset-0 z-[60] bg-black/50 flex items-center justify-center p-4" onClick={onClose}>
        <div
          onClick={(e) => e.stopPropagation()}
          className="w-full max-w-md rounded-2xl bg-white dark:bg-gray-900 shadow-2xl border border-gray-200 dark:border-gray-800 overflow-hidden"
        >
          <div className="flex items-center justify-between p-4 border-b border-gray-100 dark:border-gray-800">
            <div className="flex items-center gap-2">
              <div className="p-1.5 rounded-lg bg-green-100 dark:bg-green-900/30">
                <Key size={16} className="text-green-600 dark:text-green-400" />
              </div>
              <h2 className="text-base font-bold uppercase tracking-wider">AI Access</h2>
            </div>
            <button onClick={onClose} className="p-1.5 rounded-lg text-gray-400 hover:text-gray-700 dark:hover:text-gray-200 hover:bg-gray-100 dark:hover:bg-gray-800 transition-colors">
              <X size={18} />
            </button>
          </div>
          <div className="p-6 text-center">
            <div className="inline-flex items-center justify-center w-14 h-14 rounded-full bg-green-100 dark:bg-green-900/30 mb-4">
              <Check size={26} className="text-green-600 dark:text-green-400" />
            </div>
            <h3 className="text-lg font-bold mb-1.5">API included</h3>
            <p className="text-sm text-gray-500 dark:text-gray-400 leading-relaxed">
              Your AI access is fully managed by us — no API key needed. Just upload your images and start generating.
            </p>
          </div>
          <div className="px-4 py-3 border-t border-gray-100 dark:border-gray-800 flex justify-end bg-gray-50/50 dark:bg-gray-900/50">
            <button
              onClick={onClose}
              className="px-5 py-1.5 rounded-lg text-xs font-bold uppercase tracking-wider bg-gray-900 dark:bg-white text-white dark:text-gray-900 hover:opacity-90 transition-opacity"
            >
              Got it
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="fixed inset-0 z-[60] bg-black/50 flex items-center justify-center p-4" onClick={onClose}>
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

        {!isAdminUser && apiMode === 2 && (
          <div className="px-4 py-2.5 bg-green-50 dark:bg-green-900/20 border-b border-green-200 dark:border-green-900/40 flex items-start gap-2">
            <Shield size={13} className="text-green-600 dark:text-green-400 mt-0.5 flex-shrink-0" />
            <p className="text-[11px] text-green-800 dark:text-green-200 leading-snug">
              <strong>Backup AI enabled.</strong> Your own key is used first; if it runs out or fails, we automatically switch to our included AI so generation never stops.
            </p>
          </div>
        )}

        {!isAdminUser && apiMode === 1 && (
          <div className="px-4 py-2.5 bg-blue-50 dark:bg-blue-900/20 border-b border-blue-200 dark:border-blue-900/40 flex items-start gap-2">
            <Key size={13} className="text-blue-600 dark:text-blue-400 mt-0.5 flex-shrink-0" />
            <p className="text-[11px] text-blue-800 dark:text-blue-200 leading-snug">
              <strong>Bring your own key.</strong> This site uses only your API keys. Add at least one working key below to generate metadata.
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
              {providerGroups.map((g) => (
                <li key={g.id}>
                  <p className="px-3 pt-2 pb-1 text-[9px] font-bold uppercase tracking-[0.18em] text-gray-400">
                    {g.label} ({g.items.length})
                  </p>
                  {g.items.map((p) => {
                    const isActive = p.id === selectedProvider;
                    const tier = getProviderTier(p.id);
                    return (
                      <div
                        key={p.id}
                        className={`w-full flex items-center justify-between gap-1 pl-3 pr-1 py-2 rounded-lg text-left transition-colors ${
                          isActive ? 'bg-green-100/60 dark:bg-green-900/30 text-gray-900 dark:text-white' : 'text-gray-600 dark:text-gray-400 hover:bg-gray-100 dark:hover:bg-gray-800'
                        } ${p.legacy ? 'opacity-70' : ''}`}
                      >
                        <button
                          onClick={() => handleSelectProvider(p.id)}
                          className="flex items-center gap-2 flex-1 min-w-0 text-left"
                        >
                          <ProviderIcon id={p.id} active={isActive} />
                          <span className="text-sm font-semibold truncate">{p.name}</span>
                          {p.featured && (
                            <Sparkles size={10} className="text-amber-500 shrink-0" />
                          )}
                        </button>
                        <span className="flex items-center gap-1 shrink-0">
                          {tier === 'pro' && (
                            <span className="text-[8px] px-1 py-0.5 rounded bg-purple-100 dark:bg-purple-900/40 text-purple-700 dark:text-purple-300 font-bold uppercase tracking-wider">Pro</span>
                          )}
                          {statusDot(p)}
                          <button
                            onClick={(e) => { e.stopPropagation(); setTutorialFor(p.id); }}
                            title={`How to get a ${p.name} API key`}
                            className="p-1 rounded text-gray-400 hover:text-green-600 dark:hover:text-green-400 hover:bg-green-100 dark:hover:bg-green-900/30 transition-colors"
                          >
                            <HelpCircle size={13} />
                          </button>
                        </span>
                      </div>
                    );
                  })}
                </li>
              ))}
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
                  {provider.featured && (
                    <span className="inline-flex items-center gap-1 text-[9px] px-2 py-0.5 rounded-full bg-amber-100 dark:bg-amber-900/40 text-amber-700 dark:text-amber-300 font-bold uppercase tracking-wider">
                      <Sparkles size={9} /> Top AI
                    </span>
                  )}
                  {provider.legacy ? (
                    <span className="text-[9px] px-2 py-0.5 rounded-full bg-gray-200 dark:bg-gray-700 text-gray-500 dark:text-gray-400 font-bold uppercase tracking-wider">Retired</span>
                  ) : provider.free && (
                    <span className="text-[9px] px-2 py-0.5 rounded-full bg-green-100 dark:bg-green-900/40 text-green-700 dark:text-green-300 font-bold uppercase tracking-wider">Free</span>
                  )}
                  {getProviderTier(provider.id) === 'pro' && (
                    <span className="text-[9px] px-2 py-0.5 rounded-full bg-purple-100 dark:bg-purple-900/40 text-purple-700 dark:text-purple-300 font-bold uppercase tracking-wider">Pro plan</span>
                  )}
                </div>
                {isAdminUser && provider.description && (
                  <p className="text-xs text-gray-500 dark:text-gray-400 mt-0.5">{provider.description}</p>
                )}
                {provider.freeLimit && (
                  <p className="text-[10px] text-gray-400 dark:text-gray-500 mt-1 font-mono">
                    Limit: {provider.freeLimit}
                  </p>
                )}
              </div>
              <div className="flex items-center gap-1.5 flex-wrap">
                <button
                  onClick={() => setTutorialFor(provider.id)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-green-500 hover:bg-green-600 text-white text-xs font-bold transition-colors"
                  title="Step-by-step bilingual tutorial"
                >
                  <HelpCircle size={12} /> How to get it
                </button>
                <a
                  href={provider.docsUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-gray-200 dark:border-gray-700 text-xs font-semibold hover:bg-gray-50 dark:hover:bg-gray-800 transition-colors"
                >
                  <ExternalLink size={12} /> Open dashboard
                </a>
              </div>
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

      <HowToGetApiModal
        open={Boolean(tutorialFor)}
        providerId={tutorialFor}
        providerName={tutorialFor ? getProvider(tutorialFor).name : ''}
        onClose={() => setTutorialFor(null)}
      />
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
    cloudflare: { letter: 'C', from: 'from-amber-400',   to: 'to-orange-600' },
    sambanova:  { letter: 'S', from: 'from-rose-400',    to: 'to-red-600' },
    cerebras:   { letter: 'C', from: 'from-violet-400',  to: 'to-purple-600' },
    nvidia:     { letter: 'N', from: 'from-lime-400',    to: 'to-green-600' },
    cohere:     { letter: 'C', from: 'from-cyan-400',    to: 'to-sky-600' },
    together:   { letter: 'T', from: 'from-indigo-400',  to: 'to-blue-600' },
    deepinfra:  { letter: 'D', from: 'from-slate-400',   to: 'to-gray-600' },
    xai:        { letter: 'X', from: 'from-zinc-400',    to: 'to-black' },
    anthropic:  { letter: 'A', from: 'from-orange-300',  to: 'to-amber-600' },
    huggingface:{ letter: 'H', from: 'from-yellow-400',  to: 'to-amber-500' },
    deepseek:   { letter: 'D', from: 'from-blue-400',    to: 'to-indigo-600' },
  };
  const cfg = map[id] || map.groq;
  return (
    <span className={`w-6 h-6 rounded-md bg-gradient-to-br ${cfg.from} ${cfg.to} text-white text-[10px] font-bold flex items-center justify-center ${active ? 'ring-2 ring-green-300 dark:ring-green-700' : ''}`}>
      {cfg.letter}
    </span>
  );
}
