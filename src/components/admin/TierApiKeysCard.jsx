// Admin editor for tier-scoped API keys (`tier_api_keys/{free,pro}`).
//
// These are the admin fallback keys the generator spends when API Mode
// is "User keys, then admin fallback" (mode 2) or "Admin keys only"
// (mode 3): free-tier keys serve free-plan users, pro-tier keys serve
// every paid plan. They used to have NO admin UI at all — the old
// "API Configuration" sub-tab was an info-only placeholder telling the
// admin to use the Firebase Console.
//
// Key VALUES are loaded into component state (needed to render the
// masked prefix) but are never logged or rendered in full — only
// `maskAdminKey` prefixes are shown. Each key saves immediately via
// `setTierApiKey` (empty value deletes the field); there is no draft
// and no dependency on the page's "Save providers" button.
import React, { useEffect, useState } from 'react';
import { KeyRound, Save, Trash2, Loader2, RefreshCw } from 'lucide-react';
import { useToast } from '../../contexts/ToastContext';
import { PROVIDERS, verifyKey, isValidKeyFormat, keyFormatHint } from '../../services/aiApi';
import { getAllTierApiKeys, setTierApiKey, TIER_PLAN_IDS } from '../../services/userService';
import { maskAdminKey } from '../../services/adminPanelHelpers';
import ConfirmDialog from './ConfirmDialog';
import { ADMIN_THEMES, ADMIN_DISABLED_BTN } from './adminTheme';

const theme = ADMIN_THEMES.ai;

const TIER_COPY = {
  free: {
    label: 'Free tier',
    desc: 'Spent when a free-plan user has no working key of their own (API Modes 2 and 3).',
  },
  pro: {
    label: 'Pro tier',
    desc: 'Spent when a paid-plan user (starter / pro / plus / any non-free plan) has no working key of their own.',
  },
};

export default function TierApiKeysCard() {
  const toast = useToast();
  const [keys, setKeys] = useState(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [inputs, setInputs] = useState({});
  const [savingKey, setSavingKey] = useState('');
  const [verifyingKey, setVerifyingKey] = useState('');
  // Per-row inline verify errors, keyed by `${tier}:${provider}`.
  const [verifyError, setVerifyError] = useState({});
  const [confirmRemove, setConfirmRemove] = useState(null); // { tier, provider } or null

  async function load() {
    setLoading(true);
    setLoadError('');
    try {
      const all = await getAllTierApiKeys();
      setKeys(all || {});
    } catch (err) {
      setLoadError(err?.message || 'Failed to load tier keys.');
      setKeys({});
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => { load(); }, []);

  function setInput(tier, provider, value) {
    setInputs((prev) => ({ ...prev, [`${tier}:${provider}`]: value }));
  }

  // Save a tier key AFTER a live verification probe (same flow as user
  // keys). A wrong tier key is blocked — it would burn every fallback
  // attempt for that tier (API Modes 2/3). An unreachable provider
  // still allows the save (the admin's call), but the key is flagged
  // unverified in the toast, not silently trusted.
  async function handleSave(tier, provider) {
    const value = (inputs[`${tier}:${provider}`] || '').trim();
    if (!value) return;
    const rowKey = `${tier}:${provider}`;
    setVerifyError((prev) => {
      const next = { ...prev };
      delete next[rowKey];
      return next;
    });
    // Format check first (instant, no network) — same rule as user keys.
    if (!isValidKeyFormat(provider, value)) {
      const hint = keyFormatHint(provider);
      setVerifyError((prev) => ({
        ...prev,
        [rowKey]: `Invalid ${provider} key.${hint ? ` Expected format: ${hint}.` : ''}`,
      }));
      return;
    }
    setVerifyingKey(rowKey);
    setSavingKey(rowKey);
    try {
      const verdict = await verifyKey(provider, value);
      if (verdict.verdict === 'invalid') {
        setVerifyError((prev) => ({
          ...prev,
          [rowKey]: `This key looks wrong — ${provider} said: invalid API key. Check the key and try again.`,
        }));
        return;
      }
      await setTierApiKey(tier, provider, value);
      setKeys((prev) => ({ ...prev, [tier]: { ...(prev?.[tier] || {}), [provider]: value } }));
      setInput(tier, provider, '');
      if (verdict.verdict === 'rate_limited') {
        toast.success(`${provider} key saved for the ${tier} tier — note: the key is rate-limited right now.`);
      } else if (verdict.verdict === 'quota_exhausted') {
        toast.success(`${provider} key saved for the ${tier} tier — note: the key is out of daily quota right now.`);
      } else if (verdict.verdict === 'unknown') {
        toast.success(`${provider} key saved for the ${tier} tier — warning: the provider could not be reached, so the key is unverified.`);
      } else {
        toast.success(`${provider} key saved for the ${tier} tier.`);
      }
    } catch (err) {
      toast.error(err?.message || 'Failed to save key.');
    } finally {
      setVerifyingKey('');
      setSavingKey('');
    }
  }

  async function handleRemove(tier, provider) {
    setConfirmRemove({ tier, provider });
  }

  async function confirmRemoveKey() {
    const { tier, provider } = confirmRemove || {};
    if (!tier || !provider) return;
    setConfirmRemove(null);
    setSavingKey(`${tier}:${provider}`);
    try {
      await setTierApiKey(tier, provider, '');
      setKeys((prev) => {
        const next = { ...(prev?.[tier] || {}) };
        delete next[provider];
        return { ...prev, [tier]: next };
      });
      toast.success(`${provider} key removed from the ${tier} tier.`);
    } catch (err) {
      toast.error(err?.message || 'Failed to remove key.');
    } finally {
      setSavingKey('');
    }
  }

  if (loading) {
    return (
      <div className="flex items-center gap-2 py-6 text-sm text-[#64748B] dark:text-gray-400">
        <Loader2 size={16} className={`${theme.accentText} animate-spin`} /> Loading tier keys…
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className={`flex items-center gap-2 px-4 py-2.5 rounded-xl ${theme.hero} font-mono text-xs`}>
        <span className="flex gap-1.5 shrink-0">
          <span className="w-2.5 h-2.5 rounded-full bg-red-400/80" />
          <span className="w-2.5 h-2.5 rounded-full bg-amber-400/80" />
          <span className="w-2.5 h-2.5 rounded-full bg-green-400/80" />
        </span>
        <span className="truncate">tier_api_keys — admin fallback</span>
        <span className="ml-auto shrink-0 text-[#C7DDD0]">{PROVIDERS.length} providers</span>
      </div>
      <div>
        <p className="text-sm text-[#0B1F14] dark:text-gray-100">
          Admin fallback keys, one per provider per tier. They are spent only when a user&apos;s own key
          fails or hits its limit (API Mode 2) or when API Mode is &ldquo;Admin keys only&rdquo; (mode 3).
          Keys are stored in the admin-only <code className="font-mono text-[11px] px-2 py-0.5 rounded bg-[#052E22] dark:bg-black text-[#A7F3C7]">tier_api_keys</code> collection —
          never in the public settings document.
        </p>
        {loadError && (
          <p className="text-xs text-amber-700 dark:text-amber-300 mt-2">
            {loadError}{' '}
            <button type="button" onClick={load} className="font-bold underline">Retry</button>
          </p>
        )}
      </div>
      {TIER_PLAN_IDS.map((tier) => {
        const tierKeys = keys?.[tier] || {};
        return (
          <div key={tier} className={`${theme.inner} p-4`}>
            <div className="flex items-center justify-between gap-2 mb-1">
              <h3 className="text-sm font-bold font-display text-[#0B1F14] dark:text-gray-100 flex items-center gap-2">
                <KeyRound size={14} className={theme.accentText} /> {TIER_COPY[tier].label}
              </h3>
              <span className="text-[10px] font-bold uppercase tracking-wider tabular-nums text-[#64748B] dark:text-gray-400">
                {Object.keys(tierKeys).length} / {PROVIDERS.length} providers
              </span>
            </div>
            <p className="text-[11px] text-[#64748B] dark:text-gray-400 mb-3">{TIER_COPY[tier].desc}</p>
            <div className="space-y-2">
              {PROVIDERS.map((p) => {
                const existing = tierKeys[p.id] || '';
                const inputValue = inputs[`${tier}:${p.id}`] || '';
                const busy = savingKey === `${tier}:${p.id}`;
                return (
                  <div key={p.id} className={`${theme.card} flex items-center gap-2 flex-wrap px-3 py-2`}>
                    <span className="w-28 text-xs font-bold font-mono text-[#0B1F14] dark:text-gray-100 truncate">{p.name}</span>
                    {existing ? (
                      <span className="font-mono text-[11px] px-2 py-0.5 rounded bg-[#052E22] dark:bg-black text-[#A7F3C7] border border-[#052E22]">
                        {maskAdminKey(existing)}
                      </span>
                    ) : (
                      <span className="text-[10px] px-2 py-1 rounded bg-[#F1F5F2] dark:bg-white/5 text-[#64748B] dark:text-gray-400 font-bold uppercase">No key</span>
                    )}
                    <input
                      type="password"
                      autoComplete="new-password"
                      value={inputValue}
                      onChange={(e) => setInput(tier, p.id, e.target.value)}
                      placeholder={existing ? 'Replace key…' : (p.keyHint ? `Format: ${p.keyHint}` : `Paste ${p.keyPrefix || p.name} key`)}
                      className={`flex-1 min-w-[140px] px-3 py-1.5 bg-white dark:bg-[#0F1F16] border border-[#E6EBE8] dark:border-[#1E3327] rounded-[12px] text-xs font-mono text-[#0B1F14] dark:text-gray-100 placeholder-[#94A3B8] focus:outline-none ${theme.focus}`}
                    />
                    <button
                      type="button"
                      onClick={() => handleSave(tier, p.id)}
                      disabled={!inputValue || busy}
                      className={`px-2.5 py-1.5 rounded-[12px] ${theme.primaryBtn} text-[10px] font-bold uppercase tracking-wider ${ADMIN_DISABLED_BTN} inline-flex items-center gap-1`}
                    >
                      {busy ? <Loader2 size={10} className="animate-spin" /> : <Save size={10} />} {verifyingKey === `${tier}:${p.id}` ? 'Verifying…' : 'Save'}
                    </button>
                    {verifyError[`${tier}:${p.id}`] && (
                      <p className="w-full text-[11px] text-red-600 dark:text-red-400 px-1">{verifyError[`${tier}:${p.id}`]}</p>
                    )}
                    {existing && (
                      <button
                        type="button"
                        onClick={() => handleRemove(tier, p.id)}
                        disabled={busy}
                        className={`px-2.5 py-1.5 rounded-[12px] text-[#DC2626] hover:bg-[#FEE2E2] dark:hover:bg-red-900/20 text-[10px] font-bold uppercase tracking-wider ${ADMIN_DISABLED_BTN} inline-flex items-center gap-1`}
                        title="Remove key"
                      >
                        <Trash2 size={10} />
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        );
      })}
      <button type="button" onClick={load} className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-[12px] ${theme.secondaryBtn} text-xs font-bold uppercase tracking-wider`}>
        <RefreshCw size={12} /> Reload keys
      </button>
      <ConfirmDialog
        open={!!confirmRemove}
        title="Remove tier key?"
        message={confirmRemove ? `Remove the ${confirmRemove.provider} key for the ${confirmRemove.tier} tier? Users on that tier will fall back to their own keys.` : ''}
        confirmLabel="Remove"
        danger
        onConfirm={confirmRemoveKey}
        onCancel={() => setConfirmRemove(null)}
      />
    </div>
  );
}
