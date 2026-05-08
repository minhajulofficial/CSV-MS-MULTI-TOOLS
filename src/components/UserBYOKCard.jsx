// Generic per-user "bring your own key" card for the AI Image / Video
// Generator tools. Same UI shape for all 3 providers (Replicate,
// OpenAI, Gemini) — caller supplies the provider-specific copy,
// branding, validator and persistence helpers.
//
// When a user has a token saved here:
//   - The matching tool route (image-gen or video-gen) sends the
//     token in the corresponding `X-User-<Provider>-Token` header.
//   - The proxy authenticates upstream as the user, not the admin.
//   - The tool page skips the per-run credit charge for that run.
//   - The cost badge flips to a green "BYOK · Free" pill.
//
// We keep a separate UI from the Metadata-Generator key manager
// because the underlying flow is different (proxy vs direct call) and
// because each of these slots is a single token, not a rotating pool.

import React, { useState } from 'react';
import {
  Eye, EyeOff, Trash2, ExternalLink, CheckCircle2, Server, AlertTriangle, Save, KeyRound,
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { useToast } from '../contexts/ToastContext';

function maskToken(t) {
  if (!t) return '';
  const s = String(t);
  if (s.length <= 10) return '•'.repeat(s.length);
  return `${s.slice(0, 4)}${'•'.repeat(Math.max(4, s.length - 8))}${s.slice(-4)}`;
}

export default function UserBYOKCard({
  // ─── Branding / copy ───
  providerLabel,             // e.g. "Replicate", "OpenAI", "Gemini (AI Studio)"
  cardTitle,                 // e.g. "Image + Video Generator (Replicate BYOK)"
  description,               // JSX explaining what this provider powers
  dashboardLabel,            // e.g. "replicate.com/account/api-tokens"
  dashboardUrl,              // e.g. "https://replicate.com/account/api-tokens"
  inputPlaceholder,          // e.g. "r8_xxxxxxxxxxx"
  iconGradient,              // e.g. "from-fuchsia-500 to-purple-600"
  saveBtnGradient,           // e.g. "from-fuchsia-500 to-purple-600 hover:from-fuchsia-600 hover:to-purple-700"
  headerLinkColor,           // e.g. "text-fuchsia-600 dark:text-fuchsia-400"
  // ─── Header tag (optional) ───
  freeBadge,                 // optional small JSX shown next to the title (e.g. "Free tier")
  // ─── Storage ───
  userDocFieldName,          // e.g. "replicateToken" / "openaiToken" / "geminiToken"
  headerName,                // e.g. "X-User-Replicate-Token"
  // ─── Persistence helpers ───
  setToken,                  // (uid, token) => Promise<void>
  clearToken,                // (uid) => Promise<void>
  isPlausible,               // (token) => boolean
  // ─── Misc ───
  successCopy,               // success toast after save
}) {
  const toast = useToast();
  const { currentUser, userDoc } = useAuth();

  const stored = String(userDoc?.[userDocFieldName] || '').trim();
  const isSet = !!stored;

  const [draft, setDraft] = useState('');
  const [reveal, setReveal] = useState(false);
  const [saving, setSaving] = useState(false);
  const [clearing, setClearing] = useState(false);

  const isSignedIn = !!currentUser;

  async function handleSave() {
    const trimmed = draft.trim();
    if (!isSignedIn) {
      toast.error(`Sign in first to save your ${providerLabel} token.`);
      return;
    }
    if (!trimmed) {
      toast.error(`Paste a ${providerLabel} token first.`);
      return;
    }
    if (isPlausible && !isPlausible(trimmed)) {
      toast.error(`That doesn't look like a ${providerLabel} token.`);
      return;
    }
    setSaving(true);
    try {
      await setToken(currentUser.uid, trimmed);
      toast.success(successCopy || `${providerLabel} token saved.`);
      setDraft('');
      setReveal(false);
    } catch (err) {
      toast.error(err?.message || 'Could not save the token.');
    } finally {
      setSaving(false);
    }
  }

  async function handleClear() {
    if (!isSignedIn) return;
    if (!window.confirm(`Remove your ${providerLabel} token? Image gen will fall back to site credits or the admin token.`)) return;
    setClearing(true);
    try {
      await clearToken(currentUser.uid);
      toast.success(`${providerLabel} token removed.`);
    } catch (err) {
      toast.error(err?.message || 'Could not remove the token.');
    } finally {
      setClearing(false);
    }
  }

  return (
    <div className="rounded-2xl bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 p-6">
      <div className="flex items-start gap-3 mb-4">
        <div className={`w-10 h-10 rounded-xl bg-gradient-to-br ${iconGradient} text-white flex items-center justify-center shrink-0 shadow`}>
          <Server size={18} />
        </div>
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2 flex-wrap">
            <h2 className="text-base font-bold text-gray-900 dark:text-white">
              {cardTitle}
            </h2>
            {freeBadge}
          </div>
          <p className="text-xs text-gray-500 dark:text-gray-400 leading-relaxed mt-0.5">
            {description}{' '}
            {dashboardUrl && (
              <>Get a token at{' '}
                <a
                  href={dashboardUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className={`${headerLinkColor || 'text-fuchsia-600 dark:text-fuchsia-400'} hover:underline inline-flex items-center gap-0.5`}
                >
                  {dashboardLabel || dashboardUrl} <ExternalLink size={11} />
                </a>.
              </>
            )}
          </p>
        </div>
      </div>

      {!isSignedIn && (
        <div className="rounded-xl border border-amber-200 dark:border-amber-900/40 bg-amber-50 dark:bg-amber-900/20 p-3 flex items-start gap-2 mb-4">
          <AlertTriangle size={14} className="text-amber-600 dark:text-amber-400 mt-0.5 shrink-0" />
          <p className="text-[11px] text-amber-800 dark:text-amber-200 leading-relaxed">
            Sign in to save a {providerLabel} token to your account. The
            token is stored on your user profile, encrypted at rest by
            Firebase.
          </p>
        </div>
      )}

      {isSet && (
        <div className="rounded-xl border border-emerald-200 dark:border-emerald-900/40 bg-emerald-50 dark:bg-emerald-900/20 p-3 flex items-start gap-2 mb-4">
          <CheckCircle2 size={14} className="text-emerald-600 dark:text-emerald-400 mt-0.5 shrink-0" />
          <div className="flex-1 min-w-0">
            <p className="text-[12px] font-semibold text-emerald-800 dark:text-emerald-200">
              Token active — {providerLabel} runs are billed to your account.
            </p>
            <p className="text-[11px] text-emerald-700/80 dark:text-emerald-300/80 mt-0.5 font-mono truncate">
              {reveal ? stored : maskToken(stored)}
            </p>
          </div>
          <button
            type="button"
            onClick={() => setReveal((v) => !v)}
            className="p-1 rounded text-emerald-600 dark:text-emerald-400 hover:bg-emerald-100 dark:hover:bg-emerald-900/30"
            title={reveal ? 'Hide' : 'Reveal'}
          >
            {reveal ? <EyeOff size={14} /> : <Eye size={14} />}
          </button>
          <button
            type="button"
            onClick={handleClear}
            disabled={clearing}
            className="p-1 rounded text-rose-600 dark:text-rose-400 hover:bg-rose-100 dark:hover:bg-rose-900/30 disabled:opacity-50"
            title="Remove token"
          >
            <Trash2 size={14} />
          </button>
        </div>
      )}

      <label className="block text-[11px] font-bold uppercase tracking-wider text-gray-500 dark:text-gray-400 mb-1.5">
        {isSet ? 'Replace token' : `${providerLabel} API token`}
      </label>
      <div className="flex items-stretch gap-2">
        <div className="flex-1 flex items-center rounded-xl border border-gray-200 dark:border-gray-700 bg-gray-50 dark:bg-gray-950 focus-within:border-fuchsia-500 transition-colors">
          <span className="pl-3 text-gray-400 dark:text-gray-500">
            <KeyRound size={14} />
          </span>
          <input
            type={reveal ? 'text' : 'password'}
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            placeholder={inputPlaceholder}
            className="flex-1 bg-transparent px-2 py-2 text-xs font-mono outline-none"
            autoComplete="off"
            spellCheck="false"
          />
          <button
            type="button"
            onClick={() => setReveal((v) => !v)}
            className="px-2 text-gray-400 hover:text-gray-600 dark:hover:text-gray-200"
            title={reveal ? 'Hide' : 'Reveal'}
          >
            {reveal ? <EyeOff size={14} /> : <Eye size={14} />}
          </button>
        </div>
        <button
          type="button"
          onClick={handleSave}
          disabled={saving || !draft.trim() || !isSignedIn}
          className={`inline-flex items-center gap-1.5 px-4 rounded-xl bg-gradient-to-br ${saveBtnGradient || 'from-fuchsia-500 to-purple-600 hover:from-fuchsia-600 hover:to-purple-700'} text-white text-xs font-bold uppercase tracking-wider disabled:opacity-50 disabled:cursor-not-allowed transition-all`}
        >
          <Save size={14} /> {saving ? 'Saving…' : 'Save'}
        </button>
      </div>

      <p className="text-[10px] text-gray-400 dark:text-gray-500 mt-2 leading-relaxed">
        Stored on your own user profile in Firestore. Sent to the proxy
        as <code className="px-1 rounded bg-gray-100 dark:bg-gray-800">{headerName}</code>{' '}
        only when running image gen.
      </p>
    </div>
  );
}
