/* eslint-disable no-unused-vars */
import React, { useEffect, useState } from 'react';
import { useParams, Link } from 'react-router-dom';
import { ArrowLeft, Check, Play, ExternalLink, Puzzle, Crown, ShoppingCart, Star, Loader2 } from 'lucide-react';
import Topbar from '../components/Topbar';
import AdSlot from '../components/AdSlot';
import ToolNav from '../components/ToolNav';
import Footer from '../components/Footer';
import SiteMeta from '../components/SiteMeta';
import { getToolSeo } from '../data/toolSeo';
import { getFlowAiConfig, getUsableExternalLink, toEmbedUrl } from '../services/flowAiProService';

export default function FlowAiProDetail() {
 const { type, id } = useParams();
 const [item, setItem] = useState(null);
 const [loading, setLoading] = useState(true);
 const [unavailable, setUnavailable] = useState(false);

 useEffect(() => {
  getFlowAiConfig().then((cfg) => {
   let found = null;
   if (type === 'subscription') found = (cfg.subscriptions || []).find((s) => s.id === id);
   else if (type === 'extension') found = (cfg.extensions || []).find((e) => e.id === id);
   else if (type === 'tool') found = (cfg.externalTools || []).find((t) => t.id === id);
   // D2: a disabled item (or one in a hidden section) must not stay
   // buyable via its direct URL — the hub filters these out, so the
   // detail page has to enforce the same rule.
   let isUnavailable = false;
   if (found) {
    const sectionOn = type === 'subscription'
     ? cfg.sections?.subscriptions !== false
     : type === 'extension'
      ? cfg.sections?.extensions !== false
      : cfg.sections?.externalTools !== false;
    if (found.enabled === false || !sectionOn) {
     isUnavailable = true;
     found = null;
    }
   }
   setItem(found || null);
   setUnavailable(isUnavailable);
   setLoading(false);
  });
 }, [type, id]);

 if (loading) {
  return (
   <div className="min-h-screen flex flex-col bg-gray-50 dark:bg-[#0a1a0f]">
    <SiteMeta {...getToolSeo('flowAiPro')} />
    <ToolNav />
    <Topbar hideSidebarToggle withToolNav />
    <main className="flex-1 pt-[56px] lg:pl-[var(--toolnav-w,220px)] flex items-center justify-center">
     <div className="flex items-center gap-2 text-sm text-gray-500"><Loader2 size={16} className="animate-spin" /> Loading...</div>
    </main>
    <Footer />
   </div>
  );
 }

 if (!item) {
  return (
   <div className="min-h-screen flex flex-col bg-gray-50 dark:bg-[#0a1a0f]">
    <SiteMeta {...getToolSeo('flowAiPro')} />
    <ToolNav />
    <Topbar hideSidebarToggle withToolNav />
    <main className="flex-1 pt-[56px] lg:pl-[var(--toolnav-w,220px)]">
     <div className="max-w-4xl mx-auto px-4 py-8 text-center">
      <p className="text-gray-500">{unavailable ? 'This item is currently unavailable.' : 'Item not found.'}</p>
      <Link to="/tools/flow-ai-pro" className="inline-flex items-center gap-1.5 mt-4 text-sm text-green-600 hover:text-green-500">← Back to Flow AI Pro</Link>
     </div>
    </main>
    <Footer />
   </div>
  );
 }

 const isSub = type === 'subscription';
 const isExt = type === 'extension';
 const title = item.title || item.name;
 // D5: only render the price/months fields that exist, with per-type
 // labels — extensions/tools have no `months`, and priceUsd may be absent.
 const price = item.price ? `৳${item.price}` : '';
 const duration = isSub && item.months ? ` / ${item.months} months` : '';
 const toolLink = getUsableExternalLink(item);

 return (
  <div className="min-h-screen flex flex-col bg-gray-50 dark:bg-[#0a1a0f]">
   <SiteMeta title={`${title} · Flow AI Pro`} description={item.description} />
   <ToolNav />
   <Topbar hideSidebarToggle withToolNav />
   <main className="flex-1 pt-[56px] lg:pl-[var(--toolnav-w,220px)]">
     <AdSlot slotId="site-top" />
    <div className="max-w-4xl mx-auto px-4 py-6">
     <Link to="/tools/flow-ai-pro" className="inline-flex items-center gap-1.5 text-xs text-gray-500 hover:text-green-600 dark:text-gray-400 dark:hover:text-green-400 mb-4">
      <ArrowLeft size={12} /> Back to Flow AI Pro
     </Link>

     <div className="rounded-2xl bg-white dark:bg-gray-800/50 border border-gray-200 dark:border-gray-700 p-6 md:p-8 shadow-sm">
      <div className="flex items-start justify-between gap-4 flex-wrap">
       <div>
        <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-violet-100 dark:bg-violet-900/30 text-violet-700 dark:text-violet-300 text-[10px] font-bold uppercase tracking-wider mb-3">
         {isSub ? <Crown size={12} /> : isExt ? <Puzzle size={12} /> : <ExternalLink size={12} />} {type}
        </div>
        <h1 className="text-2xl md:text-3xl font-extrabold text-gray-900 dark:text-white">{title}</h1>
        <p className="text-sm text-gray-600 dark:text-gray-400 mt-2 max-w-2xl">{item.description}</p>
        {price && <p className="text-2xl font-extrabold mt-3 text-gray-900 dark:text-white">{price}{duration}{item.priceUsd != null && <span className="text-sm font-normal text-gray-500"> (${item.priceUsd})</span>}</p>}
       </div>
       {isSub ? (
        <Link to={`/tools/flow-ai-pro/checkout/${type}/${item.id}`} className="px-6 py-3 rounded-xl bg-violet-600 hover:bg-violet-700 text-white text-sm font-bold inline-flex items-center gap-2">
         <ShoppingCart size={16} /> {item.free ? 'Get Free' : 'Buy Now'}
        </Link>
       ) : isExt ? (
        item.externalLink ? <a href={item.externalLink} target="_blank" rel="noopener noreferrer" className="px-6 py-3 rounded-xl bg-purple-600 hover:bg-purple-700 text-white text-sm font-bold inline-flex items-center gap-2"><ExternalLink size={16} /> {item.buttonText || 'Get Access'}</a> : item.downloadUrl ? <a href={item.downloadUrl} target="_blank" rel="noopener noreferrer" className="px-6 py-3 rounded-xl bg-green-600 hover:bg-green-700 text-white text-sm font-bold inline-flex items-center gap-2"><ExternalLink size={16} /> Download</a> : <span className="px-6 py-3 rounded-xl bg-gray-100 dark:bg-gray-800 text-gray-400 text-sm font-bold inline-flex items-center gap-2">Coming soon</span>
       ) : toolLink ? (
        <a href={toolLink} target="_blank" rel="noopener noreferrer" className="px-6 py-3 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-sm font-bold inline-flex items-center gap-2"><ExternalLink size={16} /> {item.buttonText || 'Visit Tool'}</a>
       ) : (
        <span className="px-6 py-3 rounded-xl bg-gray-100 dark:bg-gray-800 text-gray-400 text-sm font-bold inline-flex items-center gap-2">Link soon</span>
       )}
      </div>

      {item.videoUrl && (
       <div className="mt-6 aspect-video rounded-2xl overflow-hidden bg-black">
        <iframe src={toEmbedUrl(item.videoUrl)} title={title} className="w-full h-full" loading="lazy" allowFullScreen allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture" />
       </div>
      )}

      <div className="mt-8 grid md:grid-cols-2 gap-6">
       <div>
        <h3 className="text-xs font-bold uppercase tracking-wider text-gray-500 dark:text-gray-400 mb-3">Features</h3>
        <ul className="space-y-2">
         {(item.features || []).map((f, i) => (
          <li key={i} className="flex items-start gap-2 text-sm text-gray-700 dark:text-gray-300">
           <Check size={14} className="text-green-500 mt-0.5 shrink-0" />
           <span>{f}</span>
          </li>
         ))}
         {(!item.features || item.features.length === 0) && <p className="text-sm text-gray-500">No features listed.</p>}
        </ul>
       </div>
       <div>
        <h3 className="text-xs font-bold uppercase tracking-wider text-gray-500 dark:text-gray-400 mb-3">How to Use</h3>
        <p className="text-sm text-gray-700 dark:text-gray-300 whitespace-pre-wrap leading-relaxed">{item.howToUse || item.description || 'Follow the instructions after purchase. Admin will verify and deliver access via email/WhatsApp.'}</p>
        {item.downloadUrl && (
         <a href={item.downloadUrl} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1.5 mt-4 px-4 py-2 rounded-xl bg-green-600 hover:bg-green-700 text-white text-xs font-bold">
          Download <ExternalLink size={12} />
         </a>
        )}
       </div>
      </div>

      <div className="mt-8 flex gap-3">
       {isSub ? (
        <Link to={`/tools/flow-ai-pro/checkout/${type}/${item.id}`} className="flex-1 md:flex-none px-6 py-3 rounded-xl bg-gradient-to-r from-violet-600 to-indigo-600 hover:from-violet-500 hover:to-indigo-500 text-white text-sm font-bold text-center inline-flex items-center justify-center gap-2">
         <ShoppingCart size={16} /> {item.free ? 'Get Free' : `Checkout — ৳${item.price || 0}`}
        </Link>
       ) : isExt ? (
        item.externalLink ? <a href={item.externalLink} target="_blank" rel="noopener noreferrer" className="flex-1 md:flex-none px-6 py-3 rounded-xl bg-purple-600 hover:bg-purple-700 text-white text-sm font-bold text-center inline-flex items-center justify-center gap-2"><ExternalLink size={16} /> {item.buttonText || 'Get Access'}</a> : item.downloadUrl ? <a href={item.downloadUrl} target="_blank" rel="noopener noreferrer" className="flex-1 md:flex-none px-6 py-3 rounded-xl bg-green-600 hover:bg-green-700 text-white text-sm font-bold text-center inline-flex items-center justify-center gap-2"><ExternalLink size={16} /> Download</a> : <span className="flex-1 md:flex-none px-6 py-3 rounded-xl bg-gray-100 dark:bg-gray-800 text-gray-400 text-sm font-bold text-center inline-flex items-center justify-center gap-2">Coming soon</span>
       ) : toolLink ? (
        <a href={toolLink} target="_blank" rel="noopener noreferrer" className="flex-1 md:flex-none px-6 py-3 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-sm font-bold text-center inline-flex items-center justify-center gap-2"><ExternalLink size={16} /> {item.buttonText || 'Visit Tool'}</a>
       ) : (
        <span className="flex-1 md:flex-none px-6 py-3 rounded-xl bg-gray-100 dark:bg-gray-800 text-gray-400 text-sm font-bold text-center inline-flex items-center justify-center gap-2">Link soon</span>
       )}
       <Link to="/tools/flow-ai-pro" className="px-6 py-3 rounded-xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 text-gray-900 dark:text-white text-sm font-bold text-center hover:bg-gray-50 dark:hover:bg-gray-800 shadow-sm inline-flex items-center gap-1.5 disabled:opacity-40 disabled:cursor-not-allowed">
        <ArrowLeft size={14} /> Back
       </Link>
      </div>
     </div>
    </div>
     <AdSlot slotId="site-bottom" />
   </main>
   <Footer />
  </div>
 );
}
