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
  // Persistence helpers
  getConfig,                // () => Promise<{token, updatedAt, updatedBy}>
  setToken,                 // (token, adminEmail) => Promise<void>
  clearToken,               // (adminEmail) => Promise<void>
  // Optional refresh signal
  onChanged,                // () => void  (called after save/clear)
}) {
  const toast = useToast();

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [clearing, setClearing] = useState(false);
  const [info, setInfo] = useState(null);
  const [draft, setDraft] = useState('');
  const [showToken, setShowToken] = useState(false);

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

  return (
    <div className="rounded-xl bg-white dark:bg-gray-800/50 border border-gray-200 dark:border-gray-700 p-5">
      <div className="flex items-start gap-3 mb-4">
        <div className={`w-10 h-10 rounded-xl bg-gradient-to-br ${iconGradient} text-white flex items-center justify-center shrink-0`}>
          <KeyRound size={18} />
        </div>
        <div className="flex-1">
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
