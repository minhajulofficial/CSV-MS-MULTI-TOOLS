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

import React, { useEffect, useState } from 'react';
import {
  Loader2, Save, Sparkles,
  Lock, Unlock,
} from 'lucide-react';
import { useToast } from '../../contexts/ToastContext';
import {
  getAdminReplicateConfig,
  setAdminReplicateToken,
  clearAdminReplicateToken,
  getAdminOpenAIConfig,
  setAdminOpenAIToken,
  clearAdminOpenAIToken,
  getAdminGeminiConfig,
  setAdminGeminiToken,
  clearAdminGeminiToken,
  getUpscalerModels,
  setUpscalerModels,
  DEFAULT_UPSCALER_MODELS,
  subscribeToAppSettings,
  updateAppSettings,
} from '../../services/userService';
import AdminProviderTokenBlock from './AdminProviderTokenBlock';

export default function UpscalerPremiumTab({ adminEmail }) {
  const toast = useToast();

  // ─── Models state ───
  const [models, setModels] = useState(DEFAULT_UPSCALER_MODELS);
  const [modelsLoading, setModelsLoading] = useState(true);
  const [modelsDirty, setModelsDirty] = useState(false);
  const [modelsSaving, setModelsSaving] = useState(false);

  // ─── Provider on/off toggles (live from settings/app) ───
  // We mirror the on/off flag into the public `settings/app` doc so
  // the client and the server proxies can both read it without
  // touching the admin-only `app_config/<provider>` docs.
  const [imageProviders, setImageProviders] = useState({
    replicate: true, openai: true, gemini: true,
  });
  const [videoProviders, setVideoProviders] = useState({ replicate: true });

  useEffect(() => {
    const unsub = subscribeToAppSettings((next) => {
      const ip = next?.imageGenProviders || {};
      const vp = next?.videoGenProviders || {};
      setImageProviders({
        replicate: ip.replicate !== false,
        openai:    ip.openai    !== false,
        gemini:    ip.gemini    !== false,
      });
      setVideoProviders({
        replicate: vp.replicate !== false,
      });
    });
    return () => unsub && unsub();
  }, []);

  // Toggle a provider on/off in the image-gen group only. Used for
  // the OpenAI and Gemini cards which only ever appear in image gen.
  // The proxy reads the same `settings/app` doc, so one Firestore
  // write is enough.
  async function toggleImageProvider(provider, nextEnabled) {
    await updateAppSettings({
      imageGenProviders: {
        ...imageProviders,
        [provider]: !!nextEnabled,
      },
    });
  }
  // Replicate is shared by both image-gen and video-gen, so a single
  // toggle on the Replicate card flips both groups in lock-step. The
  // alternative — two toggles on the same card — is confusing.
  async function toggleReplicateEverywhere(nextEnabled) {
    await updateAppSettings({
      imageGenProviders: { ...imageProviders, replicate: !!nextEnabled },
      videoGenProviders: { ...videoProviders, replicate: !!nextEnabled },
    });
  }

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
    refreshModels();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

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
      <AdminProviderTokenBlock
        adminEmail={adminEmail}
        title="Replicate API token"
        description={(
          <>Powers the Premium image upscaler, the AI Image Generator and the AI Video Generator. The token is saved to Firestore and read server-side by <code className="px-1 rounded bg-gray-100 dark:bg-gray-800">/api/upscale-proxy</code>, <code className="px-1 rounded bg-gray-100 dark:bg-gray-800">/api/image-gen-proxy</code> and <code className="px-1 rounded bg-gray-100 dark:bg-gray-800">/api/video-gen-proxy</code>. No Vercel redeploy needed.</>
        )}
        dashboardLabel="replicate.com/account/api-tokens"
        dashboardUrl="https://replicate.com/account/api-tokens"
        inputPlaceholder="r8_xxxxxxxxxxxxxxxxxxxxxxxxxxxx"
        inputHelp={(<>Tokens start with <code>r8_</code>. Saved instantly — no Vercel redeploy. The proxy caches the token for 60 s, so a new token takes effect within a minute. The On/Off switch above lets you take Replicate out of every image-gen and video-gen failover chain without removing the token.</>)}
        iconGradient="from-cyan-500 to-blue-600"
        saveBtnTone="bg-cyan-500 hover:bg-cyan-600"
        onlineLabel="Premium upscaler + image/video gen are online (Replicate)."
        offlineLabel="Replicate is offline — no token configured."
        getConfig={getAdminReplicateConfig}
        setToken={setAdminReplicateToken}
        clearToken={clearAdminReplicateToken}
        providerEnabled={imageProviders.replicate && videoProviders.replicate}
        onToggleEnabled={toggleReplicateEverywhere}
        toggleTitle="Switch Replicate OFF in /tools/image-gen and /tools/video-gen. The upscaler is unaffected — that has its own model toggles below."
      />

      {/* ─── OpenAI Token block ─── */}
      <AdminProviderTokenBlock
        adminEmail={adminEmail}
        title="OpenAI API token"
        description={(
          <>Powers <strong>direct</strong> OpenAI image generation (gpt-image-1) in <code className="px-1 rounded bg-gray-100 dark:bg-gray-800">/tools/image-gen</code>. Without this, the OpenAI model falls back to BYOK only (or 503 if the user has no key either).</>
        )}
        dashboardLabel="platform.openai.com/api-keys"
        dashboardUrl="https://platform.openai.com/api-keys"
        inputPlaceholder="sk-xxxxxxxxxxxxxxxxxxxxxxxx"
        inputHelp={(<>Tokens start with <code>sk-</code> (or <code>sk-proj-</code>). gpt-image-1 costs ~$0.04–$0.16 per image, billed to your OpenAI account.</>)}
        iconGradient="from-emerald-500 to-teal-600"
        saveBtnTone="bg-emerald-500 hover:bg-emerald-600"
        onlineLabel="OpenAI image generation is online."
        offlineLabel="OpenAI is offline — admin token not set (users can still BYOK)."
        getConfig={getAdminOpenAIConfig}
        setToken={setAdminOpenAIToken}
        clearToken={clearAdminOpenAIToken}
        providerEnabled={imageProviders.openai}
        onToggleEnabled={(next) => toggleImageProvider('openai', next)}
        toggleTitle="Switch OpenAI Direct OFF in /tools/image-gen."
      />

      {/* ─── Gemini Token block ─── */}
      <AdminProviderTokenBlock
        adminEmail={adminEmail}
        title="Gemini (AI Studio) API token"
        description={(
          <>Powers <strong>direct</strong> Google Nano Banana (gemini-2.5-flash-image) in <code className="px-1 rounded bg-gray-100 dark:bg-gray-800">/tools/image-gen</code>. AI Studio includes a free tier of ~250 images / day. Without this, the Direct Gemini model falls back to BYOK only.</>
        )}
        dashboardLabel="aistudio.google.com/apikey"
        dashboardUrl="https://aistudio.google.com/apikey"
        inputPlaceholder="AIzaxxxxxxxxxxxxxxxxxxxxxxxx"
        inputHelp={(<>Keys start with <code>AIza</code>. The free tier covers ~250 imgs/day; paid is $0.039/image.</>)}
        iconGradient="from-amber-500 to-orange-600"
        saveBtnTone="bg-amber-500 hover:bg-amber-600"
        onlineLabel="Gemini Direct image generation is online."
        offlineLabel="Gemini Direct is offline — admin token not set (users can still BYOK)."
        getConfig={getAdminGeminiConfig}
        setToken={setAdminGeminiToken}
        clearToken={clearAdminGeminiToken}
        providerEnabled={imageProviders.gemini}
        onToggleEnabled={(next) => toggleImageProvider('gemini', next)}
        toggleTitle="Switch Gemini Direct OFF in /tools/image-gen."
      />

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
