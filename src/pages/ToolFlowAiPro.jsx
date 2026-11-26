/* eslint-disable no-unused-vars */
import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Sparkles, Crown, Puzzle, ExternalLink, Play, Check, Shield, Zap, ArrowRight, Star, RefreshCw } from 'lucide-react';
import Topbar from '../components/Topbar';
import AdSlot from '../components/AdSlot';
import ToolNav from '../components/ToolNav';
import Footer from '../components/Footer';
import SiteMeta from '../components/SiteMeta';
import { getToolSeo } from '../data/toolSeo';
import { useToolGate } from '../hooks/useToolGate';
import ToolGateBanner, { CreditCostBadge } from '../components/ToolGateBanner';
import { subscribeFlowAiConfig, getUsableExternalLink, toEmbedUrl } from '../services/flowAiProService';

export default function ToolFlowAiPro() {
  const gate = useToolGate('flowAiPro');
  const [config, setConfig] = useState(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);

  useEffect(() => {
    let unsub;
    try {
      // D4: subscribe with an error callback — a Firestore failure used
      // to leave this page on its skeleton forever (no error path).
      unsub = subscribeFlowAiConfig(
        (data) => {
          setConfig(data);
          setLoading(false);
        },
        () => {
          setLoadError(true);
          setLoading(false);
        },
      );
    } catch {
      setLoadError(true);
      setLoading(false);
    }
    return () => { if (unsub) unsub(); };
  }, []);

  if (loadError && !config) {
    return (
      <div className="min-h-screen flex flex-col bg-gray-50 dark:bg-[#0a1a0f]">
        <ToolNav />
        <Topbar hideSidebarToggle withToolNav />
        <main className="flex-1 pt-[56px] lg:pl-[var(--toolnav-w,220px)]">
          <div className="max-w-6xl mx-auto px-4 py-6">
            <div className="rounded-2xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-900 p-6 md:p-8 shadow-sm text-center">
              <h1 className="text-xl font-extrabold text-gray-900 dark:text-white">Couldn&apos;t load Flow AI Pro</h1>
              <p className="text-sm text-gray-600 dark:text-gray-400 mt-2">The catalogue could not be loaded. Check your connection and try again.</p>
              <button type="button" onClick={() => window.location.reload()} className="mt-5 inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold bg-gray-900 text-white dark:bg-white dark:text-gray-900 hover:opacity-90 disabled:opacity-40 disabled:cursor-not-allowed">
                <RefreshCw size={14} /> Retry
              </button>
            </div>
          </div>
        </main>
        <Footer />
      </div>
    );
  }

  if (loading || !config) {
    return (
      <div className="min-h-screen flex flex-col bg-gray-50 dark:bg-[#0a1a0f]">
        <ToolNav />
        <Topbar hideSidebarToggle withToolNav />
        <main className="flex-1 pt-[56px] lg:pl-[var(--toolnav-w,220px)]">
          <div className="max-w-6xl mx-auto px-4 py-6 animate-pulse">
            <div className="h-8 w-48 rounded-lg bg-gray-200 dark:bg-gray-800 mb-4" />
            <div className="rounded-2xl bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-700 p-6 md:p-8 mb-8">
              <div className="h-6 w-32 rounded-full bg-gray-200 dark:bg-gray-800 mb-3" />
              <div className="h-9 w-64 rounded-lg bg-gray-200 dark:bg-gray-800 mb-2" />
              <div className="h-4 w-full max-w-2xl rounded bg-gray-200 dark:bg-gray-800" />
            </div>
            <div className="grid md:grid-cols-2 gap-4">
              {[0, 1].map((i) => (
                <div key={i} className="rounded-2xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800/50 p-6">
                  <div className="h-6 w-40 rounded bg-gray-200 dark:bg-gray-800 mb-3" />
                  <div className="h-9 w-32 rounded bg-gray-200 dark:bg-gray-800 mb-3" />
                  <div className="space-y-2">{[0, 1, 2].map((j) => <div key={j} className="h-4 w-full rounded bg-gray-200 dark:bg-gray-800" />)}</div>
                </div>
              ))}
            </div>
          </div>
        </main>
      </div>
    );
  }

  const showSubs = config.sections?.subscriptions !== false;
  const showExts = config.sections?.extensions !== false;
  const showTools = config.sections?.externalTools !== false;
  const subs = showSubs ? (config.subscriptions || []).filter((s) => s.enabled !== false).sort((a, b) => (a.order || 0) - (b.order || 0)) : [];
  // D6: hide extensions with no usable action (no externalLink and no
  // downloadUrl) — the default catalogue item shipped with neither, so
  // its card had no action button at all, only Details.
  const exts = showExts ? (config.extensions || []).filter((e) => e.enabled !== false && (e.externalLink || e.downloadUrl)).sort((a, b) => (a.order || 0) - (b.order || 0)) : [];
  // D6: hide external tools with no usable link — the default item's
  // empty url rendered a dead "Link soon" span.
  const tools = showTools ? (config.externalTools || []).filter((t) => t.enabled !== false && getUsableExternalLink(t)).sort((a, b) => (a.order || 0) - (b.order || 0)) : [];

  return (
    <div className="min-h-screen flex flex-col bg-gray-50 dark:bg-[#0a1a0f]">
      <SiteMeta {...getToolSeo('flowAiPro')} />
      <ToolNav />
      <Topbar hideSidebarToggle withToolNav />
      <main className="flex-1 pt-[56px] lg:pl-[var(--toolnav-w,220px)]">
        <AdSlot slotId="tools-top" />
        <div className="max-w-6xl mx-auto px-4 py-6 text-center">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-violet-100 dark:bg-violet-900/30 text-violet-700 dark:text-violet-300 text-[10px] font-bold uppercase tracking-wider mb-4">
            <Crown size={12} /> Flow AI Pro — Central Hub
          </div>
          <div className="rounded-2xl bg-gradient-to-br from-violet-600 via-purple-600 to-indigo-600 p-[1px] mb-8 shadow-lg">
            <div className="rounded-2xl bg-white dark:bg-gray-900 p-6 md:p-8">
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div>
                  <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-violet-100 dark:bg-violet-900/30 text-violet-700 dark:text-violet-300 text-[10px] font-bold uppercase tracking-wider mb-3">
                    <Crown size={12} /> Flow AI Pro
                  </div>
                  <h1 className="text-3xl md:text-4xl font-extrabold text-gray-900 dark:text-white">Flow AI Pro</h1>
                  <p className="text-sm text-gray-600 dark:text-gray-400 mt-2 max-w-2xl">Google AI Pro subscriptions, premium extensions & curated external tools — all in one flow. Manage, purchase and learn with video guides.</p>
                </div>
                <CreditCostBadge cost={gate.cost} />
              </div>
              <ToolGateBanner gate={gate} toolLabel="Flow AI Pro" />
            </div>
          </div>

          {/* Sections are left-aligned: the wrapper above is text-center for the hero only. */}
          <div className="space-y-5 text-left">
          {/* Subscriptions */}
          {showSubs ? (
            <section>
              <div className="flex items-center gap-2 mb-4">
                <Crown size={18} className="text-amber-500" />
                <h2 className="text-lg font-bold">Google AI Pro Subscriptions</h2>
                <span className="text-[10px] px-2 py-0.5 rounded-full bg-amber-100 dark:bg-amber-900/30 text-amber-700 dark:text-amber-300 font-bold uppercase">12 & 18 Months</span>
              </div>
              <div className="grid md:grid-cols-2 gap-4">
                {subs.map((sub) => (
                  <div key={sub.id} className={`rounded-2xl border p-6 shadow-sm hover:shadow-lg transition-all ${sub.featured ? 'border-amber-300 dark:border-amber-700 bg-gradient-to-br from-amber-50 to-orange-50 dark:from-amber-900/20 dark:to-orange-900/10' : 'border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800/50'} relative`}>
                    {sub.featured && <span className="absolute -top-3 left-6 px-3 py-1 rounded-full bg-amber-500 text-white text-[10px] font-bold uppercase tracking-wider">Most Popular</span>}
                    <div className="flex items-start gap-3">
                      {sub.logoUrl ? <img src={sub.logoUrl} alt="" loading="lazy" className="w-12 h-12 rounded-xl object-cover border border-gray-200 dark:border-gray-700" /> : <div className="w-12 h-12 rounded-xl bg-gradient-to-br from-violet-500 to-purple-600 flex items-center justify-center text-white"><Crown size={20} /></div>}
                      <div className="flex-1 min-w-0">
                        <h3 className="text-lg font-bold text-gray-900 dark:text-white">{sub.title}</h3>
                        <p className="text-xs text-gray-600 dark:text-gray-400 mt-1 line-clamp-2">{sub.description}</p>
                      </div>
                    </div>
                    <div className="mt-4 flex flex-wrap items-baseline gap-2">
                      <span className="text-3xl font-extrabold text-gray-900 dark:text-white">৳{sub.price || 0}</span>
                      {sub.months != null && <span className="text-sm text-gray-600 dark:text-gray-400">/ {sub.months} months</span>}
                      {sub.originalPrice && <span className="text-xs line-through text-gray-500 dark:text-gray-400">৳{sub.originalPrice}</span>}
                      {sub.priceUsd != null && <span className="text-xs text-gray-500 dark:text-gray-400">(${sub.priceUsd})</span>}
                      {sub.free && <span className="ml-auto text-xs bg-green-100 dark:bg-green-900/30 text-green-600 dark:text-green-400 px-2 py-0.5 rounded-full font-bold">FREE</span>}
                    </div>
                    <ul className="mt-4 space-y-2">
                      {(sub.features || []).map((f, i) => (
                        <li key={i} className="flex items-center gap-2 text-sm text-gray-800 dark:text-gray-200"><Check size={14} className="text-green-500 shrink-0" />{f}</li>
                      ))}
                    </ul>
                    {sub.videoUrl && (
                      <div className="mt-4 aspect-video rounded-xl overflow-hidden bg-black">
                        <iframe src={toEmbedUrl(sub.videoUrl)} title={sub.title} className="w-full h-full" loading="lazy" allowFullScreen />
                      </div>
                    )}
                    <div className="mt-6 flex gap-2">
                      <Link to={`/tools/flow-ai-pro/subscription/${sub.id}`} className="flex-1 px-4 py-2.5 rounded-xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 text-gray-900 dark:text-white text-center text-sm font-bold hover:bg-gray-50 dark:hover:bg-gray-800 disabled:opacity-40 disabled:cursor-not-allowed">View Details</Link>
                      <Link to={`/tools/flow-ai-pro/checkout/subscription/${sub.id}`} className="flex-1 px-4 py-2.5 rounded-xl bg-violet-600 hover:bg-violet-700 text-white text-center text-sm font-bold inline-flex items-center justify-center gap-1 shadow-md">{sub.free ? 'Get Free' : 'Buy Now'} <ArrowRight size={14} /></Link>
                    </div>
                  </div>
                ))}
                {subs.length === 0 && <p className="text-sm text-gray-500 col-span-2 text-center py-8">No subscriptions available.</p>}
              </div>
            </section>
          ) : null}

          {/* Extensions */}
          {showExts ? (
            <section>
              <div className="flex items-center gap-2 mb-4">
                <Puzzle size={18} className="text-purple-500" />
                <h2 className="text-lg font-bold">Extensions</h2>
              </div>
              <div className="grid md:grid-cols-3 gap-4">
                {exts.map((ext) => (
                  <div key={ext.id} className="rounded-2xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800/50 p-5 shadow-sm hover:shadow-lg transition-all">
                    <div className="flex items-start gap-3">
                      {ext.logoUrl ? <img src={ext.logoUrl} alt="" loading="lazy" className="w-10 h-10 rounded-xl object-cover border border-gray-200 dark:border-gray-700" /> : <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-purple-500 to-indigo-600 flex items-center justify-center text-white"><Puzzle size={16} /></div>}
                      <div className="flex-1 min-w-0">
                        <h3 className="font-bold truncate">{ext.name}</h3>
                        {ext.free ? <span className="text-[10px] bg-green-100 dark:bg-green-900/30 text-green-600 px-1.5 py-0.5 rounded-full font-bold">FREE</span> : ext.price ? <span className="text-xs font-bold">৳{ext.price}</span> : null}
                      </div>
                    </div>
                    <p className="text-xs text-gray-500 dark:text-gray-400 mt-2 line-clamp-2">{ext.description}</p>
                    <ul className="mt-3 space-y-1">
                      {(ext.features || []).slice(0, 3).map((f, i) => (
                        <li key={i} className="flex items-center gap-1.5 text-xs text-gray-600 dark:text-gray-300"><Star size={10} className="text-amber-500" />{f}</li>
                      ))}
                    </ul>
                    {ext.videoUrl && (
                      <div className="mt-3 aspect-video rounded-lg overflow-hidden bg-black">
                        <iframe src={toEmbedUrl(ext.videoUrl)} title={ext.name} className="w-full h-full" loading="lazy" allowFullScreen />
                      </div>
                    )}
                    <div className="mt-4 flex gap-2">
                    <Link to={`/tools/flow-ai-pro/extension/${ext.id}`} className="flex-1 px-3 py-2 rounded-xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 text-gray-900 dark:text-white text-center text-xs font-bold hover:bg-gray-50 dark:hover:bg-gray-800 disabled:opacity-40 disabled:cursor-not-allowed">Details</Link>
                    {ext.externalLink ? <a href={ext.externalLink} target="_blank" rel="noopener noreferrer" className="flex-1 px-3 py-2 rounded-xl bg-purple-600 hover:bg-purple-700 text-white text-center text-xs font-bold inline-flex items-center justify-center gap-1 shadow-sm">{ext.buttonText || 'Get Access'} <ExternalLink size={12} /></a> : ext.downloadUrl ? <a href={ext.downloadUrl} target="_blank" rel="noopener noreferrer" className="flex-1 px-3 py-2 rounded-xl bg-green-600 hover:bg-green-700 text-white text-center text-xs font-bold shadow-sm">Download</a> : null}
                  </div>
                  </div>
                ))}
                {exts.length === 0 && <p className="text-sm text-gray-500 col-span-3 text-center py-8">No extensions yet.</p>}
              </div>
            </section>
          ) : null}

          {/* External Tools */}
          {showTools ? (
            <section>
              <div className="flex items-center gap-2 mb-4">
                <ExternalLink size={18} className="text-blue-500" />
                <h2 className="text-lg font-bold text-gray-900 dark:text-white">External Tools</h2>
              </div>
              <div className="grid md:grid-cols-3 gap-4">
                {tools.map((tool) => {
                  const toolLink = getUsableExternalLink(tool);
                  return (
                  <div key={tool.id} className="rounded-2xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800/50 p-5 shadow-sm hover:shadow-lg transition-all">
                    <div className="flex items-start gap-3">
                      {tool.logoUrl ? <img src={tool.logoUrl} alt="" loading="lazy" className="w-10 h-10 rounded-xl object-cover border border-gray-200 dark:border-gray-700" /> : tool.iconUrl ? <img src={tool.iconUrl} alt="" loading="lazy" className="w-10 h-10 rounded-xl object-cover border border-gray-200 dark:border-gray-700" /> : <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-blue-500 to-cyan-600 flex items-center justify-center text-white"><ExternalLink size={16} /></div>}
                      <div className="flex-1 min-w-0">
                        <h3 className="font-bold text-gray-900 dark:text-white truncate">{tool.name}</h3>
                        {tool.free ? <span className="text-[10px] bg-green-100 dark:bg-green-900/30 text-green-600 dark:text-green-400 px-1.5 py-0.5 rounded-full font-bold">FREE</span> : tool.price ? <span className="text-xs font-bold text-gray-900 dark:text-white">৳{tool.price}</span> : null}
                      </div>
                    </div>
                    <p className="text-xs text-gray-600 dark:text-gray-400 mt-2 line-clamp-2">{tool.description}</p>
                    <div className="mt-3 flex flex-wrap gap-1">
                      {(tool.features || []).slice(0, 3).map((f, i) => (
                        <span key={i} className="text-[10px] px-2 py-0.5 rounded-full bg-blue-100 dark:bg-blue-900/30 text-blue-700 dark:text-blue-300 font-bold uppercase">{f}</span>
                      ))}
                    </div>
                    {tool.videoUrl && (
                      <div className="mt-3 aspect-video rounded-lg overflow-hidden bg-black">
                        <iframe src={toEmbedUrl(tool.videoUrl)} title={tool.name} className="w-full h-full" loading="lazy" allowFullScreen />
                      </div>
                    )}
                    <div className="mt-4 flex gap-2">
                      <Link to={`/tools/flow-ai-pro/tool/${tool.id}`} className="flex-1 px-3 py-2 rounded-xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 text-gray-900 dark:text-white text-center text-xs font-bold hover:bg-gray-50 dark:hover:bg-gray-800 disabled:opacity-40 disabled:cursor-not-allowed">Details</Link>
                      {toolLink ? (
                        <a href={toolLink} target="_blank" rel="noopener noreferrer" className="flex-1 px-3 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-center text-xs font-bold inline-flex items-center justify-center gap-1 shadow-sm">{tool.buttonText || 'Open'} <ExternalLink size={12} /></a>
                      ) : (
                        <span className="flex-1 px-3 py-2 rounded-xl bg-gray-100 dark:bg-gray-800 text-gray-400 text-center text-xs font-bold">Link soon</span>
                      )}
                    </div>
                  </div>
                  );
                })}
                {tools.length === 0 && <p className="text-sm text-gray-500 col-span-3 text-center py-8">No external tools yet.</p>}
              </div>
            </section>
          ) : null}
          </div>

          <div className="mt-5 rounded-xl bg-gradient-to-r from-green-500/10 to-emerald-500/10 border border-green-200 dark:border-green-800 p-4 flex items-center gap-3 text-left">
            <Shield size={20} className="text-green-600 dark:text-green-400 shrink-0" />
            <p className="text-sm text-gray-700 dark:text-gray-300">All purchases are verified by admin. Need help? Contact via Messages in admin or email support.</p>
          </div>
        </div>
        <AdSlot slotId="tools-bottom" />
      </main>
      <Footer />
    </div>
  );
}
