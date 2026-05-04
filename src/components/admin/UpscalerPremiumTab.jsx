// Admin Panel tab for the Premium (Replicate-backed) image upscaler.
//
// Two responsibilities:
//
//   1. Replicate API token — pasted in a password-style box and saved
//      to Firestore at `app_config/replicate.token`. The serverless
//      proxy at /api/upscale-proxy reads this via the Firebase Admin
//      SDK, so a single admin paste reconfigures the entire fleet
//      without needing a Vercel redeploy.
//
//   2. Model toggles — read/write `settings/upscaler_models.list`.
//      Each entry has `enabled` and `accessLevel: 'free' | 'premium'`.
//      ToolUpscaler.jsx subscribes to this same doc, so the picker
//      reflects admin changes live.
//
// Both writes are gated by Firestore rules (admin-only). The form
// shows the current token state masked so the admin can verify it's
// configured without exposing the plaintext value.

import React, { useEffect, useMemo, useState } from 'react';
import {
  KeyRound, Loader2, Save, Eye, EyeOff, Sparkles,
  Lock, Unlock, Check, AlertTriangle, ExternalLink, Trash2,
} from 'lucide-react';
import { useToast } from '../../contexts/ToastContext';
import {
  getAdminReplicateConfig,
  setAdminReplicateToken,
  clearAdminReplicateToken,
  getUpscalerModels,
  setUpscalerModels,
  DEFAULT_UPSCALER_MODELS,
} from '../../services/userService';

function maskToken(t) {
  if (!t || typeof t !== 'string') return '';
  if (t.length <= 10) return `${t.slice(0, 3)}…${t.slice(-2)}`;
  return `${t.slice(0, 4)}…${t.slice(-4)}`;
}

function formatTimestamp(ts) {
  if (!ts) return '—';
  try {
    // Firestore Timestamp or millis or Date
    if (typeof ts.toDate === 'function') return ts.toDate().toLocaleString();
    if (typeof ts === 'number') return new Date(ts).toLocaleString();
    if (ts instanceof Date) return ts.toLocaleString();
    if (typeof ts === 'string') return new Date(ts).toLocaleString();
  } catch { /* ignore */ }
  return '—';
}

export default function UpscalerPremiumTab({ adminEmail }) {
  const toast = useToast();

  // ─── Replicate token state ───
  const [tokenLoading, setTokenLoading] = useState(true);
  const [tokenSaving, setTokenSaving] = useState(false);
  const [tokenClearing, setTokenClearing] = useState(false);
  const [tokenInfo, setTokenInfo] = useState(null);
  const [tokenDraft, setTokenDraft] = useState('');
  const [showToken, setShowToken] = useState(false);

  // ─── Models state ───
  const [models, setModels] = useState(DEFAULT_UPSCALER_MODELS);
  const [modelsLoading, setModelsLoading] = useState(true);
  const [modelsDirty, setModelsDirty] = useState(false);
  const [modelsSaving, setModelsSaving] = useState(false);

  const refreshTokenInfo = async () => {
    setTokenLoading(true);
    try {
      const cfg = await getAdminReplicateConfig();
      setTokenInfo(cfg);
    } catch (err) {
      // Non-admin users shouldn't even see this tab, but if Firestore
      // rules deny the read for any reason we just blank it out.
      setTokenInfo(null);
      toast.error(err?.message || 'Could not load Replicate config.');
    }
    setTokenLoading(false);
  };

  const refreshModels = async () => {
    setModelsLoading(true);
    try {
      const list = await getUpscalerModels();
      setModels(list);
      setModelsDirty(false);
    } catch (err) {
      toast.error(err?.message || 'Could not load upscaler models.');
    }
    setModelsLoading(false);
  };

  useEffect(() => {
    refreshTokenInfo();
    refreshModels();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const tokenConfigured = !!tokenInfo?.token;
  const maskedToken = useMemo(() => maskToken(tokenInfo?.token), [tokenInfo]);

  async function handleSaveToken() {
    const trimmed = tokenDraft.trim();
    if (!trimmed) {
      toast.error('Paste a Replicate token first.');
      return;
    }
    setTokenSaving(true);
    try {
      await setAdminReplicateToken(trimmed, adminEmail);
      toast.success('Replicate token saved.');
      setTokenDraft('');
      setShowToken(false);
      await refreshTokenInfo();
    } catch (err) {
      toast.error(err?.message || 'Could not save token.');
    }
    setTokenSaving(false);
  }

  async function handleClearToken() {
    if (!tokenConfigured) return;
    if (!window.confirm('Remove the Replicate token? Premium upscaler will go offline until a new token is saved.')) return;
    setTokenClearing(true);
    try {
      await clearAdminReplicateToken(adminEmail);
      toast.success('Replicate token cleared.');
      await refreshTokenInfo();
    } catch (err) {
      toast.error(err?.message || 'Could not clear token.');
    }
    setTokenClearing(false);
  }

  function patchModel(id, patch) {
    setModels((curr) => curr.map((m) => (m.id === id ? { ...m, ...patch } : m)));
    setModelsDirty(true);
  }

  async function handleSaveModels() {
    setModelsSaving(true);
    try {
      await setUpscalerModels(models);
      toast.success('Model settings saved.');
      setModelsDirty(false);
    } catch (err) {
      toast.error(err?.message || 'Could not save models.');
    }
    setModelsSaving(false);
  }

  async function handleResetModels() {
    if (!window.confirm('Reset to default model list (3 models, premium tiering as shipped)?')) return;
    setModels(DEFAULT_UPSCALER_MODELS);
    setModelsDirty(true);
  }

  return (
    <div className="space-y-4">
      {/* ─── Replicate Token block ─── */}
      <div className="rounded-xl bg-white dark:bg-gray-800/50 border border-gray-200 dark:border-gray-700 p-5">
        <div className="flex items-start gap-3 mb-4">
          <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-cyan-500 to-blue-600 text-white flex items-center justify-center shrink-0">
            <KeyRound size={18} />
          </div>
          <div className="flex-1">
            <h3 className="text-base font-bold text-gray-900 dark:text-white">Replicate API token</h3>
            <p className="text-xs text-gray-500 dark:text-gray-400 leading-relaxed mt-0.5">
              Powers the Premium image upscaler. The token is saved to
              Firestore and read server-side by{' '}
              <code className="px-1 rounded bg-gray-100 dark:bg-gray-800">/api/upscale-proxy</code>.
              No Vercel redeploy needed. Get one at{' '}
              <a
                href="https://replicate.com/account/api-tokens"
                target="_blank"
                rel="noopener noreferrer"
                className="text-cyan-600 dark:text-cyan-400 hover:underline inline-flex items-center gap-0.5"
              >
                replicate.com/account/api-tokens <ExternalLink size={11} />
              </a>
              .
            </p>
          </div>
        </div>

        {tokenLoading ? (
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
                  {tokenConfigured ? 'Premium upscaler is online.' : 'Premium upscaler is offline — no token configured.'}
                </p>
                {tokenConfigured && (
                  <p className="text-[11px] opacity-80 mt-0.5">
                    Current token: <code className="font-mono">{maskedToken}</code> ·
                    Updated {formatTimestamp(tokenInfo?.updatedAt)}
                    {tokenInfo?.updatedBy ? ` by ${tokenInfo.updatedBy}` : ''}.
                  </p>
                )}
              </div>
            </div>

            <div className="flex items-stretch gap-2">
              <div className="flex-1 relative">
                <input
                  type={showToken ? 'text' : 'password'}
                  value={tokenDraft}
                  onChange={(e) => setTokenDraft(e.target.value)}
                  placeholder="r8_xxxxxxxxxxxxxxxxxxxxxxxxxxxx"
                  className="w-full pl-3 pr-9 py-2 rounded-lg border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-900 text-sm font-mono text-gray-900 dark:text-gray-100"
                  disabled={tokenSaving}
                  onKeyDown={(e) => { if (e.key === 'Enter') handleSaveToken(); }}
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
                onClick={handleSaveToken}
                disabled={tokenSaving || !tokenDraft.trim()}
                className="px-4 py-2 rounded-lg bg-cyan-500 hover:bg-cyan-600 disabled:opacity-40 disabled:cursor-not-allowed text-white text-xs font-bold uppercase tracking-wider flex items-center gap-2"
              >
                {tokenSaving ? <Loader2 size={14} className="animate-spin" /> : <Save size={14} />}
                Save
              </button>
              {tokenConfigured && (
                <button
                  onClick={handleClearToken}
                  disabled={tokenClearing}
                  className="px-3 py-2 rounded-lg border border-red-200 dark:border-red-700/60 text-red-600 dark:text-red-400 text-xs font-bold uppercase tracking-wider hover:bg-red-50 dark:hover:bg-red-900/20 disabled:opacity-40 flex items-center gap-2"
                  title="Remove token"
                >
                  {tokenClearing ? <Loader2 size={14} className="animate-spin" /> : <Trash2 size={14} />}
                </button>
              )}
            </div>
            <p className="mt-2 text-[11px] text-gray-500 dark:text-gray-400 leading-snug">
              Tokens start with <code>r8_</code>. Saved instantly — no
              Vercel redeploy. The proxy caches the token for 60 s, so a
              new token takes effect within a minute.
            </p>
          </>
        )}
      </div>

      {/* ─── Models block ─── */}
      <div className="rounded-xl bg-white dark:bg-gray-800/50 border border-gray-200 dark:border-gray-700 p-5">
        <div className="flex items-start gap-3 mb-4">
          <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-purple-500 to-pink-600 text-white flex items-center justify-center shrink-0">
            <Sparkles size={18} />
          </div>
          <div className="flex-1">
            <h3 className="text-base font-bold text-gray-900 dark:text-white">Upscaler models</h3>
            <p className="text-xs text-gray-500 dark:text-gray-400 leading-relaxed mt-0.5">
              Toggle which Replicate models the Premium upscaler offers
              and which require a paid plan. Free users only see free
              models unlocked; premium models appear with a lock icon
              and a tooltip asking them to upgrade.
            </p>
          </div>
          <button
            onClick={handleResetModels}
            disabled={modelsLoading || modelsSaving}
            className="px-3 py-1.5 rounded-lg border border-gray-200 dark:border-gray-700 text-[11px] font-bold uppercase tracking-wider text-gray-600 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-gray-800 disabled:opacity-40"
          >
            Reset to defaults
          </button>
        </div>

        {modelsLoading ? (
          <div className="flex items-center gap-2 text-xs text-gray-500 dark:text-gray-400">
            <Loader2 size={14} className="animate-spin" /> Loading models…
          </div>
        ) : (
          <>
            <div className="space-y-2">
              {models.map((m) => {
                const isPremium = m.accessLevel === 'premium';
                return (
                  <div
                    key={m.id}
                    className={`flex flex-col md:flex-row md:items-center gap-3 px-3 py-2.5 rounded-lg border ${
                      m.enabled
                        ? 'border-gray-200 dark:border-gray-700 bg-gray-50 dark:bg-gray-800/40'
                        : 'border-gray-100 dark:border-gray-800 bg-gray-50/60 dark:bg-gray-800/20 opacity-70'
                    }`}
                  >
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-bold text-gray-900 dark:text-gray-100 truncate">{m.label}</p>
                      <code className="text-[10px] font-mono text-gray-500 dark:text-gray-400 break-all">{m.id}</code>
                    </div>

                    <div className="flex items-center gap-3 shrink-0">
                      {/* Tier picker (free/premium) */}
                      <div className="inline-flex rounded-md overflow-hidden border border-gray-200 dark:border-gray-700">
                        <button
                          onClick={() => patchModel(m.id, { accessLevel: 'free' })}
                          className={`px-2 py-1 text-[10px] font-bold uppercase tracking-wider flex items-center gap-1 ${
                            !isPremium
                              ? 'bg-green-500 text-white'
                              : 'bg-white dark:bg-gray-900 text-gray-500 dark:text-gray-400 hover:bg-gray-100 dark:hover:bg-gray-800'
                          }`}
                          disabled={!m.enabled}
                          title="All signed-in users can use this model"
                        >
                          <Unlock size={10} /> Free
                        </button>
                        <button
                          onClick={() => patchModel(m.id, { accessLevel: 'premium' })}
                          className={`px-2 py-1 text-[10px] font-bold uppercase tracking-wider flex items-center gap-1 ${
                            isPremium
                              ? 'bg-purple-500 text-white'
                              : 'bg-white dark:bg-gray-900 text-gray-500 dark:text-gray-400 hover:bg-gray-100 dark:hover:bg-gray-800'
                          }`}
                          disabled={!m.enabled}
                          title="Only premium-plan users can use this model"
                        >
                          <Lock size={10} /> Premium
                        </button>
                      </div>

                      {/* Enabled / disabled switch */}
                      <label
                        className="inline-flex items-center gap-2 cursor-pointer select-none"
                        title={m.enabled ? 'Disable this model — it will disappear from the upscaler model picker' : 'Enable this model — users with the right tier can pick it from the upscaler model picker'}
                      >
                        <span className={`text-[10px] font-bold uppercase tracking-wider ${m.enabled ? 'text-green-600 dark:text-green-400' : 'text-gray-400 dark:text-gray-500'}`}>
                          {m.enabled ? 'On' : 'Off'}
                        </span>
                        <button
                          type="button"
                          role="switch"
                          aria-checked={m.enabled}
                          onClick={() => patchModel(m.id, { enabled: !m.enabled })}
                          className={`relative inline-flex h-5 w-9 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none focus:ring-2 focus:ring-cyan-400 focus:ring-offset-1 dark:focus:ring-offset-gray-900 ${
                            m.enabled ? 'bg-green-500' : 'bg-gray-300 dark:bg-gray-600'
                          }`}
                        >
                          <span
                            aria-hidden="true"
                            className={`pointer-events-none inline-block h-4 w-4 transform rounded-full bg-white shadow ring-0 transition duration-200 ease-in-out ${
                              m.enabled ? 'translate-x-4' : 'translate-x-0'
                            }`}
                          />
                        </button>
                      </label>
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="flex items-center justify-between mt-4">
              <p className="text-[11px] text-gray-500 dark:text-gray-400">
                {modelsDirty ? 'Unsaved changes.' : 'All changes saved.'}
              </p>
              <button
                onClick={handleSaveModels}
                disabled={!modelsDirty || modelsSaving}
                className="px-4 py-2 rounded-lg bg-cyan-500 hover:bg-cyan-600 disabled:opacity-40 disabled:cursor-not-allowed text-white text-xs font-bold uppercase tracking-wider flex items-center gap-2"
              >
                {modelsSaving ? <Loader2 size={14} className="animate-spin" /> : <Save size={14} />}
                Save model settings
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
