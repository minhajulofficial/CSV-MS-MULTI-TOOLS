import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, Key } from 'lucide-react';
import SiteMeta from '../components/SiteMeta';
import Topbar from '../components/Topbar';
import ToolNav from '../components/ToolNav';
import Footer from '../components/Footer';
import ApiKeysModal from '../components/ApiKeysModal';
import UserBYOKCard from '../components/UserBYOKCard';
import {
  setUserReplicateToken, clearUserReplicateToken, isPlausibleReplicateToken,
  setUserOpenAIToken, clearUserOpenAIToken, isPlausibleOpenAIToken,
  setUserGeminiToken, clearUserGeminiToken, isPlausibleGeminiToken,
} from '../services/userService';

export default function ApiSettings() {
  const [open, setOpen] = useState(true);

  return (
    <div className="min-h-screen flex flex-col bg-gray-50 dark:bg-[#0a1a0f] text-gray-900 dark:text-gray-100 transition-colors">
      <SiteMeta title="API Settings" noindex />
      <ToolNav />
      <Topbar hideSidebarToggle withToolNav onToggleSidebar={() => {}} />
      <main className="flex-1 pt-[56px] lg:pl-[220px]">
        <div className="max-w-3xl mx-auto px-4 py-10 space-y-6">
          <Link to="/" className="inline-flex items-center gap-2 text-gray-500 hover:text-gray-700 dark:text-gray-400 dark:hover:text-gray-200 text-sm transition-colors">
            <ArrowLeft size={16} /> Back to Dashboard
          </Link>

          <div className="rounded-2xl bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 p-6 text-center">
            <div className="inline-flex items-center justify-center p-3 rounded-2xl bg-green-100 dark:bg-green-900/30 mb-3">
              <Key size={22} className="text-green-600 dark:text-green-400" />
            </div>
            <h1 className="text-2xl font-bold mb-1">Metadata Generator Keys</h1>
            <p className="text-sm text-gray-500 dark:text-gray-400 mb-5 max-w-md mx-auto">
              Configure your AI provider API keys for the Metadata Generator. Multiple keys per provider are rotated automatically when one hits a rate limit.
            </p>
            <button
              onClick={() => setOpen(true)}
              className="px-5 py-2 rounded-xl bg-gray-900 dark:bg-white text-white dark:text-gray-900 text-xs font-bold uppercase tracking-wider hover:opacity-90 transition-opacity"
            >
              Manage Keys
            </button>
          </div>

          {/*
            Image Generator BYOK — one card per provider. The proxy at
            /api/image-gen-proxy picks the right token per request based
            on the model id (`openai:*` → OpenAI, `gemini:*` → Gemini,
            otherwise Replicate). Users only need to fill in the
            providers they actually want to use; the rest fall back to
            the admin token (or 503 if no admin token either).
          */}
          <div>
            <h2 className="text-lg font-bold text-gray-900 dark:text-white mb-2">
              AI Image Generator (BYOK)
            </h2>
            <p className="text-xs text-gray-500 dark:text-gray-400 mb-4 leading-relaxed">
              Optional. Paste your own API token for any provider you want to use. When set, runs against that provider are billed to your own account (not site credits) and the cost badge flips to a green "BYOK · Free" pill.
            </p>
          </div>

          <UserBYOKCard
            providerLabel="Replicate"
            cardTitle="Replicate (Flux, Recraft, Imagen, Nano Banana)"
            description={(
              <>Routes the AI Image Generator and AI Video Generator through your own Replicate account. Pay-as-you-go: ~$0.003 per Flux Schnell image, ~$0.10 per Hailuo video.</>
            )}
            dashboardLabel="replicate.com/account/api-tokens"
            dashboardUrl="https://replicate.com/account/api-tokens"
            inputPlaceholder="r8_xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx"
            iconGradient="from-fuchsia-500 to-purple-600"
            saveBtnGradient="from-fuchsia-500 to-purple-600 hover:from-fuchsia-600 hover:to-purple-700"
            headerLinkColor="text-fuchsia-600 dark:text-fuchsia-400"
            userDocFieldName="replicateToken"
            headerName="X-User-Replicate-Token"
            setToken={setUserReplicateToken}
            clearToken={clearUserReplicateToken}
            isPlausible={isPlausibleReplicateToken}
            successCopy="Replicate token saved. Image + video gen will now bill your account."
          />

          <UserBYOKCard
            providerLabel="OpenAI"
            cardTitle="OpenAI (gpt-image-1)"
            description={(
              <>Routes the OpenAI model directly to OpenAI's API. Native transparent PNG, sharpest text rendering. ~$0.04–$0.16 per image, billed to your OpenAI account.</>
            )}
            dashboardLabel="platform.openai.com/api-keys"
            dashboardUrl="https://platform.openai.com/api-keys"
            inputPlaceholder="sk-xxxxxxxxxxxxxxxxxxxxxxxxxxxx"
            iconGradient="from-emerald-500 to-teal-600"
            saveBtnGradient="from-emerald-500 to-teal-600 hover:from-emerald-600 hover:to-teal-700"
            headerLinkColor="text-emerald-600 dark:text-emerald-400"
            userDocFieldName="openaiToken"
            headerName="X-User-OpenAI-Token"
            setToken={setUserOpenAIToken}
            clearToken={clearUserOpenAIToken}
            isPlausible={isPlausibleOpenAIToken}
            successCopy="OpenAI token saved. gpt-image-1 will now bill your account."
          />

          <UserBYOKCard
            providerLabel="Gemini (AI Studio)"
            cardTitle="Gemini Direct (Nano Banana, gemini-2.5-flash-image)"
            description={(
              <>Routes the Gemini Direct model straight to Google AI Studio. <strong>Free tier covers ~250 images/day</strong> on a personal AI Studio key — effectively unlimited for normal use.</>
            )}
            dashboardLabel="aistudio.google.com/apikey"
            dashboardUrl="https://aistudio.google.com/apikey"
            inputPlaceholder="AIzaxxxxxxxxxxxxxxxxxxxxxxxxxxxx"
            iconGradient="from-amber-500 to-orange-600"
            saveBtnGradient="from-amber-500 to-orange-600 hover:from-amber-600 hover:to-orange-700"
            headerLinkColor="text-amber-600 dark:text-amber-400"
            freeBadge={(
              <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[9px] font-bold uppercase tracking-wider bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300">
                Free tier ~250/day
              </span>
            )}
            userDocFieldName="geminiToken"
            headerName="X-User-Gemini-Token"
            setToken={setUserGeminiToken}
            clearToken={clearUserGeminiToken}
            isPlausible={isPlausibleGeminiToken}
            successCopy="Gemini token saved. Nano Banana Direct will now bill your account."
          />
        </div>
        <Footer />
      </main>

      <ApiKeysModal open={open} onClose={() => setOpen(false)} />
    </div>
  );
}
