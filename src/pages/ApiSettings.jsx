import React from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, Check } from 'lucide-react';
import SiteMeta from '../components/SiteMeta';
import Topbar from '../components/Topbar';
import Footer from '../components/Footer';
import ApiDashboard from '../components/ApiDashboard';
import DesktopConnectCard from '../components/DesktopConnectCard';
import { getApiMode } from '../services/aiApi';
import { planHasIncludedApi } from '../utils/pricing';
import { useAuth } from '../contexts/AuthContext';
import { useSiteSettings } from '../contexts/SettingsContext';

export default function ApiSettings() {
 const apiMode = getApiMode();
 const { settings } = useSiteSettings();
 const { userDoc } = useAuth();
 const userPlan = userDoc?.plan || 'free';
 // Included API (per-plan): a plan with includedApi covers AI access
 // the same way site-wide mode 3 does — no keys needed.
 const planIncluded = planHasIncludedApi(settings, userPlan);
 const included = apiMode === 3 || planIncluded;
 const planName = userPlan === 'free'
   ? (settings?.freePlan?.name || 'Free')
   : (settings?.prices?.[userPlan]?.name || userPlan);

 return (
  <div className="min-h-screen flex flex-col bg-gray-50 dark:bg-[#0a1a0f] text-gray-900 dark:text-gray-100 transition-colors">
    <SiteMeta title="API Hub" noindex />
    <Topbar />
    <main className="flex-1 pt-[56px]">
    <div className="max-w-3xl mx-auto px-4 py-10 space-y-6">
     <Link to="/" className="inline-flex items-center gap-2 text-gray-500 hover:text-gray-700 dark:text-gray-400 dark:hover:text-gray-200 text-sm transition-colors">
      <ArrowLeft size={16} /> Back to Dashboard
     </Link>

     {included ? (
      <>
       <div className="rounded-2xl bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 p-8 text-center">
        <div className="inline-flex items-center justify-center w-14 h-14 rounded-full bg-green-100 dark:bg-green-900/30 mb-4">
         <Check size={26} className="text-green-600 dark:text-green-400" />
        </div>
        <h1 className="text-2xl font-bold mb-1.5">AI access is included</h1>
        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-green-100 dark:bg-green-900/30 text-green-700 dark:text-green-300 text-[11px] font-bold uppercase tracking-wider">
         <Check size={11} /> Active
        </span>
        <p className="text-sm text-gray-500 dark:text-gray-400 max-w-md mx-auto leading-relaxed mt-2">
         You don&apos;t need to manage any API keys. AI generation is fully handled for you — just upload your images and go.
        </p>
        <p className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-600 dark:text-emerald-400 mt-2">
         <Check size={13} /> Ready to use{planIncluded && apiMode !== 3 ? ` with your ${planName} plan` : ''} — no API key needed.
        </p>
       </div>
       {/* Plan-included users (unlike mode 3) still get the dashboard
           below: their keys are optional, not forbidden — they can add
           their own keys (tried first) and the optional Apify token for
           the tracker. Mode 3 keeps the card-only view, as before. */}
       {apiMode !== 3 && <ApiDashboard />}
      </>
     ) : (
      <>
       <div>
        <h1 className="text-2xl font-bold">API Hub</h1>
        <p className="text-sm text-gray-500 dark:text-gray-400 mt-1">
         Your API mission — every API this site uses, in one place. Connect your AI provider keys and the Adobe Tracker (Apify), claim your bonus, and unlock the tools.
        </p>
       </div>
       <ApiDashboard />
      </>
     )}

     {/* Desktop app: link this signed-in session to the CSV Tree
         desktop app (one-time code + csvtree:// deep link). Renders in
         both branches above — connecting the desktop app has nothing
         to do with whether AI access is included. */}
     <DesktopConnectCard />
    </div>
    <Footer />
   </main>
  </div>
 );
}
