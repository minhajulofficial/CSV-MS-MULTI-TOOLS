// Reusable admin-side "provider token" card. Renders a paste-once
// password-style input that writes a single token to a given Firestore
// `app_config/<provider>` doc via the supplied getter/setter helpers.
//
// Used by UpscalerPremiumTab.jsx for Replicate, OpenAI and Gemini
// admin tokens — same UX, same masking, same audit trail (timestamp +
// admin email). Each provider just supplies its own copy + branding.

import React, { useEffect, useMemo, useState } from 'react';
import {
  KeyRound, Loader2, Save, Eye, EyeOff,
  Check, AlertTriangle, ExternalLink, Trash2,
} from 'lucide-react';
import { useToast } from '../../contexts/ToastContext';

function maskToken(t) {
  if (!t || typeof t !== 'string') return '';
  if (t.length <= 10) return `${t.slice(0, 3)}…${t.slice(-2)}`;
  return `${t.slice(0, 4)}…${t.slice(-4)}`;
}

function formatTimestamp(ts) {
  if (!ts) return '—';
  try {
    if (typeof ts.toDate === 'function') return ts.toDate().toLocaleString();
    if (typeof ts === 'number') return new Date(ts).toLocaleString();
    if (ts instanceof Date) return ts.toLocaleString();
    if (typeof ts === 'string') return new Date(ts).toLocaleString();
  } catch { /* ignore */ }
  return '—';
}

export default function AdminProviderTokenBlock({
  adminEmail,
  // Display
  title,                    // e.g. "Replicate API token"
  description,              // JSX or string explaining what the token powers
  dashboardLabel,           // e.g. "replicate.com/account/api-tokens"
  dashboardUrl,             // e.g. "https://replicate.com/account/api-tokens"
  inputPlaceholder,         // e.g. "r8_xxxxxxxxxxxxxxxx"
  inputHelp,                // e.g. "Tokens start with r8_..."
  iconGradient,             // e.g. "from-cyan-500 to-blue-600"
  saveBtnTone,              // tailwind classes for the save button bg
  // Status copy
  onlineLabel,              // e.g. "Premium upscaler is online."
  offlineLabel,             // e.g. "Premium upscaler is offline — no token configured."
  disabledLabel,            // e.g. "Provider is switched OFF in the admin panel."
  // Persistence helpers
  getConfig,                // () => Promise<{token, updatedAt, updatedBy}>
  setToken,                 // (token, adminEmail) => Promise<void>
  clearToken,               // (adminEmail) => Promise<void>
  // Optional provider on/off toggle. When `onToggleEnabled` is passed
  // the header renders a switch and the body's status banner reflects
  // the disabled state. Disabled providers are still allowed to have
  // a saved token (so flipping the switch back on is one click).
  providerEnabled,          // boolean | undefined — shown as on by default
  onToggleEnabled,          // (nextEnabled: boolean) => Promise<void>
  toggleTitle,              // tooltip on the toggle, e.g. "Disable Replicate"
  // Optional refresh signal
  onChanged,                // () => void  (called after save/clear)
}) {
  const toast = useToast();

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [clearing, setClearing] = useState(false);
  const [toggling, setToggling] = useState(false);
  const [info, setInfo] = useState(null);
  const [draft, setDraft] = useState('');
  const [showToken, setShowToken] = useState(false);

  const hasToggle = typeof onToggleEnabled === 'function';
  // Treat anything other than an explicit `false` as "on" so we don't
  // trip on `undefined` from a settings doc that hasn't been written yet.
  const enabled = providerEnabled !== false;

  const refreshInfo = async () => {
    setLoading(true);
    try {
      const cfg = await getConfig();
      setInfo(cfg);
    } catch (err) {
      setInfo(null);
      toast.error(err?.message || `Could not load ${title}.`);
    }
    setLoading(false);
  };

  useEffect(() => {
    refreshInfo();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const tokenConfigured = !!info?.token;
  const masked = useMemo(() => maskToken(info?.token), [info]);

  async function handleSave() {
    const trimmed = draft.trim();
    if (!trimmed) {
      toast.error('Paste a token first.');
      return;
    }
    setSaving(true);
    try {
      await setToken(trimmed, adminEmail);
      toast.success(`${title.replace(/ token$/i, '')} token saved.`);
      setDraft('');
      setShowToken(false);
      await refreshInfo();
      onChanged && onChanged();
    } catch (err) {
      toast.error(err?.message || 'Could not save token.');
    }
    setSaving(false);
  }

  async function handleClear() {
    if (!tokenConfigured) return;
    if (!window.confirm(`Remove the ${title}? Tools backed by this provider will go offline (or fall back to BYOK / other providers).`)) return;
    setClearing(true);
    try {
      await clearToken(adminEmail);
      toast.success('Token cleared.');
      await refreshInfo();
      onChanged && onChanged();
    } catch (err) {
      toast.error(err?.message || 'Could not clear token.');
    }
    setClearing(false);
  }

  async function handleToggleEnabled() {
    if (!hasToggle || toggling) return;
    const next = !enabled;
    setToggling(true);
    try {
      await onToggleEnabled(next);
      toast.success(next ? `${title.replace(/ token$/i, '')} switched ON.` : `${title.replace(/ token$/i, '')} switched OFF.`);
    } catch (err) {
      toast.error(err?.message || 'Could not update provider.');
    }
    setToggling(false);
  }

  return (
    <div className={`rounded-xl bg-white dark:bg-gray-800/50 border border-gray-200 dark:border-gray-700 p-5 ${hasToggle && !enabled ? 'opacity-80' : ''}`}>
      <div className="flex items-start gap-3 mb-4">
        <div className={`w-10 h-10 rounded-xl bg-gradient-to-br ${iconGradient} text-white flex items-center justify-center shrink-0`}>
          <KeyRound size={18} />
        </div>
        <div className="flex-1 min-w-0">
          <h3 className="text-base font-bold text-gray-900 dark:text-white">{title}</h3>
          <p className="text-xs text-gray-500 dark:text-gray-400 leading-relaxed mt-0.5">
            {description}{' '}
            {dashboardUrl && (
              <>Get one at{' '}
                <a
                  href={dashboardUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-cyan-600 dark:text-cyan-400 hover:underline inline-flex items-center gap-0.5"
                >
                  {dashboardLabel || dashboardUrl} <ExternalLink size={11} />
                </a>.
              </>
            )}
          </p>
        </div>
        {hasToggle && (
          <label
            className="inline-flex items-center gap-2 cursor-pointer select-none shrink-0"
            title={toggleTitle || (enabled ? 'Switch this provider OFF — its models are removed from every failover chain and the proxy will reject requests routed to it.' : 'Switch this provider back ON.')}
          >
            <span className={`text-[10px] font-bold uppercase tracking-wider ${enabled ? 'text-green-600 dark:text-green-400' : 'text-gray-400 dark:text-gray-500'}`}>
              {enabled ? 'On' : 'Off'}
            </span>
            <button
              type="button"
              role="switch"
              aria-checked={enabled}
              disabled={toggling}
              onClick={handleToggleEnabled}
              className={`relative inline-flex h-5 w-9 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none focus:ring-2 focus:ring-cyan-400 focus:ring-offset-1 dark:focus:ring-offset-gray-900 disabled:opacity-50 disabled:cursor-wait ${
                enabled ? 'bg-green-500' : 'bg-gray-300 dark:bg-gray-600'
              }`}
            >
              <span
                aria-hidden="true"
                className={`pointer-events-none inline-block h-4 w-4 transform rounded-full bg-white shadow ring-0 transition duration-200 ease-in-out ${
                  enabled ? 'translate-x-4' : 'translate-x-0'
                }`}
              />
            </button>
          </label>
        )}
      </div>

      {loading ? (
        <div className="flex items-center gap-2 text-xs text-gray-500 dark:text-gray-400">
          <Loader2 size={14} className="animate-spin" /> Loading current token…
        </div>
      ) : (
        <>
          <div className={`mb-4 px-3 py-2 rounded-lg border text-xs flex items-center gap-2 ${
            tokenConfigured
              ? 'border-green-300 dark:border-green-700/60 bg-green-50 dark:bg-green-900/20 text-green-800 dark:text-green-200'
              : 'border-amber-300 dark:border-amber-700/60 bg-amber-50 dark:bg-amber-900/20 text-amber-800 dark:text-amber-200'
          }`}>
            {tokenConfigured ? <Check size={14} /> : <AlertTriangle size={14} />}
            <div className="flex-1">
              <p className="font-bold">
                {tokenConfigured ? onlineLabel : offlineLabel}
              </p>
              {tokenConfigured && (
                <p className="text-[11px] opacity-80 mt-0.5">
                  Current token: <code className="font-mono">{masked}</code> ·
                  Updated {formatTimestamp(info?.updatedAt)}
                  {info?.updatedBy ? ` by ${info.updatedBy}` : ''}.
                </p>
              )}
            </div>
          </div>

          <div className="flex items-stretch gap-2">
            <div className="flex-1 relative">
              <input
                type={showToken ? 'text' : 'password'}
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                placeholder={inputPlaceholder}
                className="w-full pl-3 pr-9 py-2 rounded-lg border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-900 text-sm font-mono text-gray-900 dark:text-gray-100"
                disabled={saving}
                onKeyDown={(e) => { if (e.key === 'Enter') handleSave(); }}
              />
              <button
                type="button"
                onClick={() => setShowToken((v) => !v)}
                className="absolute right-2 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600 dark:hover:text-gray-200"
                title={showToken ? 'Hide token' : 'Show token'}
              >
                {showToken ? <EyeOff size={14} /> : <Eye size={14} />}
              </button>
            </div>
            <button
              onClick={handleSave}
              disabled={saving || !draft.trim()}
              className={`px-4 py-2 rounded-lg ${saveBtnTone || 'bg-cyan-500 hover:bg-cyan-600'} disabled:opacity-40 disabled:cursor-not-allowed text-white text-xs font-bold uppercase tracking-wider flex items-center gap-2`}
            >
              {saving ? <Loader2 size={14} className="animate-spin" /> : <Save size={14} />}
              Save
            </button>
            {tokenConfigured && (
              <button
                onClick={handleClear}
                disabled={clearing}
                className="px-3 py-2 rounded-lg border border-red-200 dark:border-red-700/60 text-red-600 dark:text-red-400 text-xs font-bold uppercase tracking-wider hover:bg-red-50 dark:hover:bg-red-900/20 disabled:opacity-40 flex items-center gap-2"
                title="Remove token"
              >
                {clearing ? <Loader2 size={14} className="animate-spin" /> : <Trash2 size={14} />}
              </button>
            )}
          </div>
          {inputHelp && (
            <p className="mt-2 text-[11px] text-gray-500 dark:text-gray-400 leading-snug">
              {inputHelp}
            </p>
          )}
        </>
      )}
    </div>
  );
}
