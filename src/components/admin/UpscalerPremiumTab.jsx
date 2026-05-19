// Admin Panel tab for the premium third-party AI APIs (Gemini for
// image generation, Replicate for video generation).
//
// The image upscaler used to live here too — it routed through
// Replicate via /api/upscale-proxy and exposed per-model toggles from
// this tab. The site now uses the standalone PixelBoost upscaler
// backend (pixelboost-backend-q659.onrender.com) which has no token
// or model state to configure, so the upscaler-specific UI was
// retired. This tab keeps the Gemini + Replicate token blocks because
// image-gen and video-gen still depend on them.
//
// Writes to `app_config/*` are gated by Firestore rules (admin-only).
// Each token block shows the current state masked so the admin can
// verify it's configured without exposing the plaintext value.

import React, { useEffect, useState } from 'react';
import { useToast } from '../../contexts/ToastContext';
import {
  getAdminReplicateConfig,
  setAdminReplicateToken,
  clearAdminReplicateToken,
  getAdminGeminiConfig,
  setAdminGeminiToken,
  clearAdminGeminiToken,
  subscribeToAppSettings,
  updateAppSettings,
} from '../../services/userService';
import AdminProviderTokenBlock from './AdminProviderTokenBlock';

export default function UpscalerPremiumTab({ adminEmail }) {
  // Toast is no longer used directly here (the token blocks own their
  // own toasts) but the hook is kept so the file matches the pattern
  // of the other admin tabs and so that adding a new section later
  // doesn't need a fresh import.
  useToast();

  // ─── Provider on/off toggles (live from settings/app) ───
  // Image-gen is Gemini-only on this site (the picker only shows
  // Nano Banana). Video-gen still uses Replicate, so the Replicate
  // switch only flips video-gen.
  const [imageProviders, setImageProviders] = useState({
    replicate: false, openai: false, gemini: true,
  });
  const [videoProviders, setVideoProviders] = useState({ replicate: true });

  useEffect(() => {
    const unsub = subscribeToAppSettings((next) => {
      const ip = next?.imageGenProviders || {};
      const vp = next?.videoGenProviders || {};
      setImageProviders({
        // Replicate + OpenAI image-gen models were retired from this
        // site; treat unset as off so a stale Firestore field doesn't
        // accidentally re-enable them.
        replicate: ip.replicate === true,
        openai:    ip.openai    === true,
        // Gemini stays as the always-on default; treat unset as on.
        gemini:    ip.gemini    !== false,
      });
      setVideoProviders({
        replicate: vp.replicate !== false,
      });
    });
    return () => unsub && unsub();
  }, []);

  // Toggle Gemini on/off for image-gen. Replicate + OpenAI image-gen
  // toggles were removed from the UI when those providers stopped
  // appearing in the image-gen catalog.
  async function toggleImageProvider(provider, nextEnabled) {
    await updateAppSettings({
      imageGenProviders: {
        ...imageProviders,
        [provider]: !!nextEnabled,
      },
    });
  }
  // Replicate powers the AI Video Generator. Image-gen is
  // Gemini-only and the image upscaler is now PixelBoost-backed, so
  // this switch only flips video-gen.
  async function toggleReplicateEverywhere(nextEnabled) {
    await updateAppSettings({
      videoGenProviders: { ...videoProviders, replicate: !!nextEnabled },
    });
  }

  return (
    <div className="space-y-4">
      {/* ─── Gemini Token block ─── */}
      {/* Image-gen on this site is Gemini-only. Paste the AI Studio
          key here and it powers Nano Banana for every signed-in user. */}
      <AdminProviderTokenBlock
        adminEmail={adminEmail}
        title="Gemini (AI Studio) API token"
        description={(
          <>Powers Google Nano Banana (gemini-2.5-flash-image) in <code className="px-1 rounded bg-gray-100 dark:bg-gray-800">/tools/image-gen</code>. AI Studio includes a free tier of ~250 images / day. Without this, image gen falls back to BYOK only — users with their own AI Studio key in <code>Settings → API Keys</code> still work.</>
        )}
        dashboardLabel="aistudio.google.com/apikey"
        dashboardUrl="https://aistudio.google.com/apikey"
        inputPlaceholder="AIzaxxxxxxxxxxxxxxxxxxxxxxxx"
        inputHelp={(<>Keys start with <code>AIza</code>. The free tier covers ~250 imgs/day; paid is $0.039/image. Saved instantly — no Vercel redeploy. The proxy caches the token for 60 s, so a new token takes effect within a minute.</>)}
        iconGradient="from-amber-500 to-orange-600"
        saveBtnTone="bg-amber-500 hover:bg-amber-600"
        onlineLabel="Image generation is online (Gemini Nano Banana)."
        offlineLabel="Image generation is offline — Gemini token not set (users can still BYOK)."
        disabledLabel="Image generation is switched OFF in the admin panel."
        getConfig={getAdminGeminiConfig}
        setToken={setAdminGeminiToken}
        clearToken={clearAdminGeminiToken}
        providerEnabled={imageProviders.gemini}
        onToggleEnabled={(next) => toggleImageProvider('gemini', next)}
        toggleTitle="Switch image generation OFF site-wide. The proxy will return 503 service_disabled until you flip it back on."
      />

      {/* ─── Replicate Token block ─── */}
      {/* Replicate is no longer used by image-gen or the image upscaler
          on this site. It still powers the AI Video Generator, so the
          token block stays. The On/Off switch only flips video-gen. */}
      <AdminProviderTokenBlock
        adminEmail={adminEmail}
        title="Replicate API token"
        description={(
          <>Powers the AI Video Generator. Image generation routes through Gemini above, and the image upscaler now uses the standalone PixelBoost backend (no token required). Saved to Firestore and read server-side by <code className="px-1 rounded bg-gray-100 dark:bg-gray-800">/api/video-gen-proxy</code>. No Vercel redeploy needed.</>
        )}
        dashboardLabel="replicate.com/account/api-tokens"
        dashboardUrl="https://replicate.com/account/api-tokens"
        inputPlaceholder="r8_xxxxxxxxxxxxxxxxxxxxxxxxxxxx"
        inputHelp={(<>Tokens start with <code>r8_</code>. Saved instantly — the proxy refreshes within ~60 s. The On/Off switch takes Replicate out of the video-gen failover chain.</>)}
        iconGradient="from-cyan-500 to-blue-600"
        saveBtnTone="bg-cyan-500 hover:bg-cyan-600"
        onlineLabel="AI video generation is online (Replicate)."
        offlineLabel="Replicate is offline — no token configured."
        disabledLabel="Replicate is switched OFF — video generation is offline."
        getConfig={getAdminReplicateConfig}
        setToken={setAdminReplicateToken}
        clearToken={clearAdminReplicateToken}
        providerEnabled={videoProviders.replicate}
        onToggleEnabled={toggleReplicateEverywhere}
        toggleTitle="Switch Replicate OFF in /tools/video-gen."
      />
    </div>
  );
}
