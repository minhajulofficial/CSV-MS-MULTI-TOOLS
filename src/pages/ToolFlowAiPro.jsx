import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Sparkles, Crown, Puzzle, ExternalLink, Play, Check, Shield, Zap, ArrowRight, Star } from 'lucide-react';
import Topbar from '../components/Topbar';
import ToolNav from '../components/ToolNav';
import Footer from '../components/Footer';
import SiteMeta from '../components/SiteMeta';
import { getToolSeo } from '../data/toolSeo';
import { useToolGate } from '../hooks/useToolGate';
import ToolGateBanner from '../components/ToolGateBanner';
import CreditCostBadge from '../components/CreditCostBadge';
import { getFlowAiConfig, subscribeFlowAiConfig } from '../services/flowAiProService';

export default function ToolFlowAiPro() {
  const gate = useToolGate('flowAiPro');
  const [config, setConfig] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let unsub;
    try {
      unsub = subscribeFlowAiConfig((data) => {
        setConfig(data);
        setLoading(false);
      });
    } catch {
      setLoading(false);
    }
    return () => { if (unsub) unsub(); };
  }, []);

  if (loading || !config) {
    return (
      <div className="min-h-screen flex flex-col bg-gray-50 dark:bg-[#0a1a0f]">
        <ToolNav />
        <Topbar />
        <main className="flex-1 pt-[56px] lg:pl-[var(--toolnav-w,220px)] flex items-center justify-center">
          <div className="text-sm text-gray-500">Loading Flow AI Pro...</div>
        </main>
      </div>
    );
  }

  const subs = (config.subscriptions || []).filter((s) => s.enabled !== false).sort((a, b) => (a.order || 0) - (b.order || 0));
  const exts = (config.extensions || []).filter((e) => e.enabled !== false).sort((a, b) => (a.order || 0) - (b.order || 0));
  const tools = (config.externalTools || []).filter((t) => t.enabled !== false).sort((a, b) => (a.order || 0) - (b.order || 0));

  return (
    <div className="min-h-screen flex flex-col bg-gray-50 dark:bg-[#0a1a0f]">
      <SiteMeta {...getToolSeo('flowAiPro')} />
      <ToolNav />
      <Topbar hideSidebarToggle withToolNav />
      <main className="flex-1 pt-[56px] lg:pl-[var(--toolnav-w,220px)]">
        <div className="max-w-6xl mx-auto px-4 py-6">
          <Link to="/tools/generator" className="inline-flex items-center gap-1.5 text-xs text-gray-500 hover:text-green-600 dark:text-gray-400 dark:hover:text-green-400 mb-4">
            ← Back to Tools
          </Link>

          <div className="rounded-2xl bg-gradient-to-br from-violet-600 via-purple-600 to-indigo-600 p-[1px] mb-8">
            <div className="rounded-2xl bg-white dark:bg-gray-900 p-6 md:p-8">
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div>
                  <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-violet-100 dark:bg-violet-900/30 text-violet-700 dark:text-violet-300 text-[10px] font-bold uppercase tracking-wider mb-3">
                    <Crown size={12} /> Flow AI Pro
                  </div>
                  <h1 className="text-3xl md:text-4xl font-extrabold">Flow AI Pro</h1>
                  <p className="text-sm text-gray-500 dark:text-gray-400 mt-2 max-w-2xl">Google AI Pro subscriptions, premium extensions & curated external tools — all in one flow. Manage, purchase and learn with video guides.</p>
                </div>
                <CreditCostBadge cost={gate.cost} />
              </div>
              <ToolGateBanner gate={gate} toolLabel="Flow AI Pro" />
            </div>
          </div>

          {/* Subscriptions */}
          <section className="mb-10">
            <div className="flex items-center gap-2 mb-4">
              <Crown size={18} className="text-amber-500" />
              <h2 className="text-lg font-bold">Google AI Pro Subscriptions</h2>
              <span className="text-[10px] px-2 py-0.5 rounded-full bg-amber-100 dark:bg-amber-900/30 text-amber-700 dark:text-amber-300 font-bold uppercase">12 & 18 Months</span>
            </div>
            <div className="grid md:grid-cols-2 gap-4">
              {subs.map((sub) => (
                <div key={sub.id} className={`rounded-2xl border p-6 ${sub.featured ? 'border-amber-300 dark:border-amber-700 bg-amber-50/50 dark:bg-amber-900/10' : 'border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800/50'} relative`}>
                  {sub.featured && <span className="absolute -top-3 left-6 px-3 py-1 rounded-full bg-amber-500 text-white text-[10px] font-bold uppercase tracking-wider">Most Popular</span>}
                  <h3 className="text-lg font-bold">{sub.title}</h3>
                  <p className="text-xs text-gray-500 dark:text-gray-400 mt-1">{sub.description}</p>
                  <div className="mt-4 flex items-baseline gap-2">
                    <span className="text-3xl font-extrabold">৳{sub.price}</span>
                    <span className="text-sm text-gray-500">/ {sub.months} months</span>
                    <span className="text-xs text-gray-400">(${sub.priceUsd})</span>
                  </div>
                  <ul className="mt-4 space-y-2">
                    {(sub.features || []).map((f, i) => (
                      <li key={i} className="flex items-center gap-2 text-sm text-gray-700 dark:text-gray-300"><Check size={14} className="text-green-500 shrink-0" />{f}</li>
                    ))}
                  </ul>
                  {sub.videoUrl && (
                    <div className="mt-4 aspect-video rounded-xl overflow-hidden bg-black">
                      <iframe src={sub.videoUrl} title={sub.title} className="w-full h-full" allowFullScreen />
                    </div>
                  )}
                  <div className="mt-6 flex gap-2">
                    <Link to={`/tools/flow-ai-pro/subscription/${sub.id}`} className="flex-1 px-4 py-2.5 rounded-xl border border-gray-200 dark:border-gray-700 text-center text-sm font-bold hover:bg-gray-50 dark:hover:bg-gray-800">View Details</Link>
                    <Link to={`/tools/flow-ai-pro/checkout/subscription/${sub.id}`} className="flex-1 px-4 py-2.5 rounded-xl bg-violet-600 hover:bg-violet-700 text-white text-center text-sm font-bold inline-flex items-center justify-center gap-1">Buy Now <ArrowRight size={14} /></Link>
                  </div>
                </div>
              ))}
              {subs.length === 0 && <p className="text-sm text-gray-500 col-span-2 text-center py-8">No subscriptions available.</p>}
            </div>
          </section>

          {/* Extensions */}
          <section className="mb-10">
            <div className="flex items-center gap-2 mb-4">
              <Puzzle size={18} className="text-purple-500" />
              <h2 className="text-lg font-bold">Extensions</h2>
            </div>
            <div className="grid md:grid-cols-3 gap-4">
              {exts.map((ext) => (
                <div key={ext.id} className="rounded-2xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800/50 p-5">
                  <h3 className="font-bold">{ext.name}</h3>
                  <p className="text-xs text-gray-500 dark:text-gray-400 mt-1 line-clamp-2">{ext.description}</p>
                  <ul className="mt-3 space-y-1">
                    {(ext.features || []).slice(0, 3).map((f, i) => (
                      <li key={i} className="flex items-center gap-1.5 text-xs text-gray-600 dark:text-gray-300"><Star size={10} className="text-amber-500" />{f}</li>
                    ))}
                  </ul>
                  {ext.videoUrl && (
                    <div className="mt-3 aspect-video rounded-lg overflow-hidden bg-black">
                      <iframe src={ext.videoUrl} title={ext.name} className="w-full h-full" allowFullScreen />
                    </div>
                  )}
                  <div className="mt-4 flex gap-2">
                    <Link to={`/tools/flow-ai-pro/extension/${ext.id}`} className="flex-1 px-3 py-2 rounded-lg border border-gray-200 dark:border-gray-700 text-center text-xs font-bold hover:bg-gray-50 dark:hover:bg-gray-800">Details</Link>
                    <Link to={`/tools/flow-ai-pro/checkout/extension/${ext.id}`} className="flex-1 px-3 py-2 rounded-lg bg-purple-600 hover:bg-purple-700 text-white text-center text-xs font-bold">Get</Link>
                  </div>
                </div>
              ))}
              {exts.length === 0 && <p className="text-sm text-gray-500 col-span-3 text-center py-8">No extensions yet.</p>}
            </div>
          </section>

          {/* External Tools */}
          <section className="mb-10">
            <div className="flex items-center gap-2 mb-4">
              <ExternalLink size={18} className="text-blue-500" />
              <h2 className="text-lg font-bold">External Tools</h2>
            </div>
            <div className="grid md:grid-cols-3 gap-4">
              {tools.map((tool) => (
                <div key={tool.id} className="rounded-2xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800/50 p-5">
                  <h3 className="font-bold flex items-center gap-2">{tool.name} <ExternalLink size={12} className="text-gray-400" /></h3>
                  <p className="text-xs text-gray-500 dark:text-gray-400 mt-1 line-clamp-2">{tool.description}</p>
                  <div className="mt-3 flex flex-wrap gap-1">
                    {(tool.features || []).slice(0, 3).map((f, i) => (
                      <span key={i} className="text-[10px] px-2 py-0.5 rounded-full bg-blue-100 dark:bg-blue-900/30 text-blue-700 dark:text-blue-300 font-bold uppercase">{f}</span>
                    ))}
                  </div>
                  {tool.videoUrl && (
                    <div className="mt-3 aspect-video rounded-lg overflow-hidden bg-black">
                      <iframe src={tool.videoUrl} title={tool.name} className="w-full h-full" allowFullScreen />
                    </div>
                  )}
                  <div className="mt-4 flex gap-2">
                    <Link to={`/tools/flow-ai-pro/tool/${tool.id}`} className="flex-1 px-3 py-2 rounded-lg border border-gray-200 dark:border-gray-700 text-center text-xs font-bold hover:bg-gray-50 dark:hover:bg-gray-800">Details</Link>
                    <a href={tool.url} target="_blank" rel="noopener noreferrer" className="flex-1 px-3 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-center text-xs font-bold inline-flex items-center justify-center gap-1">Open <ExternalLink size={12} /></a>
                  </div>
                </div>
              ))}
              {tools.length === 0 && <p className="text-sm text-gray-500 col-span-3 text-center py-8">No external tools yet.</p>}
            </div>
          </section>

          <div className="rounded-xl bg-gradient-to-r from-green-500/10 to-emerald-500/10 border border-green-200 dark:border-green-800 p-4 flex items-center gap-3">
            <Shield size={20} className="text-green-600 dark:text-green-400" />
            <p className="text-sm text-gray-700 dark:text-gray-300">All purchases are verified by admin. Need help? Contact via Messages in admin or email support.</p>
          </div>
        </div>
      </main>
      <Footer />
    </div>
  );
}
