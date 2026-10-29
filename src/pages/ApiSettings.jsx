import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, Key, Check, Shield } from 'lucide-react';
import SiteMeta from '../components/SiteMeta';
import Topbar from '../components/Topbar';
import Footer from '../components/Footer';
import ApiKeysModal from '../components/ApiKeysModal';
import { getApiMode } from '../services/aiApi';

export default function ApiSettings() {
 const [open, setOpen] = useState(false);
 const apiMode = getApiMode();
 const included = apiMode === 3;

 return (
  <div className="min-h-screen flex flex-col bg-gray-50 dark:bg-[#0a1a0f] text-gray-900 dark:text-gray-100 transition-colors">
    <SiteMeta title="API Settings" noindex />
    <Topbar />
    <main className="flex-1 pt-[56px]">
    <div className="max-w-3xl mx-auto px-4 py-10 space-y-6">
     <Link to="/" className="inline-flex items-center gap-2 text-gray-500 hover:text-gray-700 dark:text-gray-400 dark:hover:text-gray-200 text-sm transition-colors">
      <ArrowLeft size={16} /> Back to Dashboard
     </Link>

     {included ? (
      <div className="rounded-2xl bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 p-8 text-center">
       <div className="inline-flex items-center justify-center w-14 h-14 rounded-full bg-green-100 dark:bg-green-900/30 mb-4">
        <Check size={26} className="text-green-600 dark:text-green-400" />
       </div>
       <h1 className="text-2xl font-bold mb-1.5">AI access is included</h1>
       <p className="text-sm text-gray-500 dark:text-gray-400 max-w-md mx-auto leading-relaxed">
        You don&apos;t need to manage any API keys. AI generation is fully handled for you — just upload your images and go.
       </p>
      </div>
     ) : (
      <div className="rounded-2xl bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 p-6 text-center">
       <div className="inline-flex items-center justify-center p-3 rounded-2xl bg-green-100 dark:bg-green-900/30 mb-3">
        <Key size={22} className="text-green-600 dark:text-green-400" />
       </div>
       <h1 className="text-2xl font-bold mb-1">Metadata Generator Keys</h1>
       <p className="text-sm text-gray-500 dark:text-gray-400 mb-5 max-w-md mx-auto">
        {apiMode === 2
         ? 'Add your own AI provider API key. If it runs out or fails, we automatically fall back to included AI so generation never stops.'
         : 'This site uses only your own API keys. Add at least one working key to generate metadata.'}
       </p>
       {apiMode === 2 && (
        <p className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-green-700 dark:text-green-300 bg-green-50 dark:bg-green-900/20 px-3 py-1.5 rounded-full mb-5">
         <Shield size={12} /> Backup AI enabled
        </p>
       )}
       <div>
        <button
         onClick={() => setOpen(true)}
         className="px-5 py-2 rounded-xl bg-gray-900 dark:bg-white text-white dark:text-gray-900 text-xs font-bold uppercase tracking-wider hover:opacity-90 transition-opacity"
        >
         Manage Keys
        </button>
       </div>
      </div>
     )}
    </div>
    <Footer />
   </main>

   {!included && <ApiKeysModal open={open} onClose={() => setOpen(false)} />}
  </div>
 );
}
