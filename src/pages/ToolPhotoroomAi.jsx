import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Download, Play, CheckCircle, Copy, Clock, AlertTriangle, ArrowRight,
  Key, Loader2, ImageMinus, Zap, Layers, Shield, Sparkles,
} from 'lucide-react';
import Topbar from '../components/Topbar';
import AdSlot from '../components/AdSlot';
import ToolNav from '../components/ToolNav';
import Footer from '../components/Footer';
import SiteMeta from '../components/SiteMeta';
import { getToolSeo } from '../data/toolSeo';
import { useAuth } from '../contexts/AuthContext';
import { useSiteSettings } from '../contexts/SettingsContext';
import { useToast } from '../contexts/ToastContext';
import { isPremium } from '../services/userService';
import { doc, getDoc, setDoc, serverTimestamp, query, collection, where, getDocs } from 'firebase/firestore';
import { db } from '../firebase/config';

export default function ToolPhotoroomAi() {
  const { currentUser } = useAuth();
  const { settings } = useSiteSettings();
  const toast = useToast();
  const [license, setLicense] = useState(null);
  const [loadingLicense, setLoadingLicense] = useState(true);
  const [copied, setCopied] = useState(false);

  const prSettings = settings?.photoroom || {};
  const downloadUrl = prSettings.downloadUrl || 'https://csvtree.pro.bd/extensions/csvtree-photoroom-v1.0.7.zip';
  const videoUrl = prSettings.videoUrl || '';
  const description = prSettings.description || 'Professional background removal and batch upscaling — right inside your browser. Optimized for microstock contributors who need fast, clean edits before uploading to Shutterstock, Adobe Stock, iStock and more.';

  const defaultCredits = Number(settings?.photoroom?.defaultCredits) || 500;

  useEffect(() => {
    if (!currentUser) { setLoadingLicense(false); return; }
    (async () => {
      try {
        const q = query(collection(db, 'photoroom_licenses'), where('issuedTo', '==', currentUser.email));
        const qSnap = await getDocs(q);
        if (!qSnap.empty) {
          const docSnap = qSnap.docs[0];
          setLicense({ id: docSnap.id, ...docSnap.data() });
        } else {
          const userSnap = await getDoc(doc(db, 'users', currentUser.uid));
          const uDoc = userSnap.exists() ? userSnap.data() : {};
          if (isPremium(currentUser) || isPremium(uDoc)) {
            const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
            const seg = () => Array.from({ length: 4 }, () => chars[Math.floor(Math.random() * chars.length)]).join('');
            const key = `PRD-${seg()}-${seg()}-${seg()}`;
            const now = new Date();
            const expires = new Date(now);
            expires.setMonth(expires.getMonth() + 1);
            const licenseData = {
              key,
              status: 'active',
              plan: 'pro',
              issuedTo: currentUser.email,
              expiresOn: expires.toISOString().slice(0, 10),
              creditsTotal: defaultCredits,
              creditsRemaining: defaultCredits,
              creditPerImage: 1,
              usedCredits: 0,
              createdAt: serverTimestamp(),
            };
            await setDoc(doc(db, 'photoroom_licenses', key), licenseData);
            setLicense({ id: key, ...licenseData });
            toast.success('License key auto-created!');
          }
        }
      } catch (e) {
        console.error('PhotoRoom license error:', e);
      }
      setLoadingLicense(false);
    })();
  }, [currentUser, toast, defaultCredits]);

  function copyKey() {
    if (!license?.key) return;
    navigator.clipboard.writeText(license.key);
    setCopied(true);
    toast.success('License key copied!');
    setTimeout(() => setCopied(false), 2000);
  }

  const isActive = license && license.status === 'active' && (!license.expiresOn || new Date(license.expiresOn) > new Date());

  return (
    <div className="min-h-screen flex flex-col bg-gray-50 dark:bg-[#0a1a0f] text-gray-900 dark:text-gray-100">
      <SiteMeta {...(getToolSeo('photoroomAi') || {})} />
      <ToolNav />
      <Topbar hideSidebarToggle withToolNav />
      <main className="flex-1 pt-[56px] lg:pl-[var(--toolnav-w,220px)]">
        <AdSlot slotId="tools-top" />
        <div className="max-w-4xl mx-auto space-y-8 p-5 pb-12">

        {/* Hero — compact for all users */}
        <div className="rounded-2xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-900/50 overflow-hidden">
          <div className="bg-gradient-to-r from-green-600 via-emerald-600 to-teal-600 p-6 md:p-8 text-white">
            <div className="flex items-center gap-2 mb-3">
              <div className="w-9 h-9 rounded-xl bg-white/20 backdrop-blur flex items-center justify-center">
                <ImageMinus size={18} />
              </div>
              <span className="text-[10px] font-bold uppercase tracking-[0.2em] text-green-100">Chrome Extension</span>
            </div>
            <h1 className="text-xl md:text-2xl font-extrabold tracking-tight mb-2">PhotoRoom AI</h1>
            <p className="text-green-100/80 text-sm max-w-lg leading-relaxed">{description}</p>
            <div className="flex flex-wrap gap-3 mt-4">
              <a href={downloadUrl} target="_blank" rel="noopener noreferrer"
                className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-white text-green-700 text-xs font-bold hover:bg-green-50 transition-colors">
                <Download size={13} /> Install Extension
              </a>
              {videoUrl && (
                <a href={videoUrl} target="_blank" rel="noopener noreferrer"
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-white/15 backdrop-blur text-white text-xs font-bold hover:bg-white/25 transition-colors">
                  <Play size={13} /> Watch Demo
                </a>
              )}
            </div>
          </div>
          <div className="p-4 md:p-6 grid grid-cols-2 md:grid-cols-4 gap-3">
            {[
              { icon: Zap, label: 'Instant BG Removal', sub: 'One-click processing' },
              { icon: Layers, label: 'Batch Upscaling', sub: 'Multiple images at once' },
              { icon: Shield, label: 'Device Bound', sub: 'Secure license system' },
              { icon: Sparkles, label: 'AI Powered', sub: 'Clean, professional results' },
            ].map(({ icon: I, label, sub }) => (
              <div key={label} className="text-center">
                <div className="w-8 h-8 rounded-lg bg-green-50 dark:bg-green-900/20 flex items-center justify-center mx-auto mb-1.5">
                  <I size={14} className="text-green-500" />
                </div>
                <p className="text-[11px] font-bold text-gray-900 dark:text-white">{label}</p>
                <p className="text-[10px] text-gray-500 dark:text-gray-400">{sub}</p>
              </div>
            ))}
          </div>
        </div>

        {/* Activation Code Section */}
        <div className="rounded-2xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-900/50 p-6 md:p-8">
          <h2 className="text-lg font-extrabold flex items-center gap-2 mb-4">
            <Key size={18} className="text-green-500" /> Your Activation Code
          </h2>
          {!currentUser ? (
            <div className="p-4 rounded-xl bg-gray-50 dark:bg-gray-800/50 border border-gray-200 dark:border-gray-700 text-center">
              <p className="text-sm text-gray-500 dark:text-gray-400 mb-3">Sign in to view your license key.</p>
              <Link to="/login" className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-green-500 text-white text-xs font-bold hover:bg-green-600 transition-colors">
                Sign In <ArrowRight size={12} />
              </Link>
            </div>
          ) : loadingLicense ? (
            <div className="flex items-center gap-2 text-sm text-gray-500">
              <Loader2 size={14} className="animate-spin" /> Loading license…
            </div>
          ) : license ? (
            <div className="space-y-3">
              <div className="flex items-center gap-3 p-4 rounded-xl bg-gray-50 dark:bg-gray-800/50 border border-gray-200 dark:border-gray-700">
                <code className="flex-1 text-sm md:text-base font-mono font-bold text-gray-900 dark:text-white tracking-wider">{license.key}</code>
                <button onClick={copyKey} className="p-2 rounded-lg hover:bg-gray-200 dark:hover:bg-gray-700 transition-colors" title="Copy key">
                  {copied ? <CheckCircle size={16} className="text-green-500" /> : <Copy size={16} className="text-gray-400" />}
                </button>
              </div>
              <div className="flex flex-wrap gap-2">
                <span className={`text-[10px] font-bold uppercase tracking-wider px-2 py-1 rounded-full ${isActive ? 'bg-green-100 dark:bg-green-900/30 text-green-700 dark:text-green-400' : 'bg-red-100 dark:bg-red-900/30 text-red-700 dark:text-red-400'}`}>
                  {isActive ? 'Active' : 'Inactive'}
                </span>
                {license.creditsRemaining != null && (
                  <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-1 rounded-full bg-amber-100 dark:bg-amber-900/30 text-amber-700 dark:text-amber-400">
                    {license.creditsRemaining} credits left
                  </span>
                )}
                {license.expiresOn && (
                  <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-1 rounded-full bg-gray-100 dark:bg-gray-800 text-gray-600 dark:text-gray-400 flex items-center gap-1">
                    <Clock size={9} /> Expires {license.expiresOn}
                  </span>
                )}
              </div>
              <p className="text-[11px] text-gray-400 dark:text-gray-500">
                Paste this code in the PhotoRoom AI Chrome extension to activate.
              </p>
            </div>
          ) : (
            <div className="p-4 rounded-xl bg-gray-50 dark:bg-gray-800/50 border border-gray-200 dark:border-gray-700">
              <div className="flex items-start gap-3">
                <AlertTriangle size={16} className="text-amber-500 mt-0.5 shrink-0" />
                <div>
                  <p className="text-sm font-semibold text-gray-900 dark:text-white">No license key found</p>
                  <p className="text-xs text-gray-500 dark:text-gray-400 mt-1">
                    You don't have a PhotoRoom AI license yet. This tool is available for Pro subscribers.
                  </p>
                  <p className="text-xs text-gray-500 dark:text-gray-400 mt-2">
                    Contact admin to get your activation code.
                  </p>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Video Embed */}
        {videoUrl && (
          <div className="rounded-2xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-900/50 p-6 md:p-8">
            <h2 className="text-lg font-extrabold flex items-center gap-2 mb-4">
              <Play size={18} className="text-green-500" /> How It Works
            </h2>
            <div className="relative w-full aspect-video rounded-xl overflow-hidden bg-gray-100 dark:bg-gray-800">
              <iframe
                src={videoUrl}
                title="PhotoRoom AI Demo"
                className="absolute inset-0 w-full h-full"
                allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                allowFullScreen
              />
            </div>
          </div>
        )}

        {/* Admin-editable: custom sections */}
        {prSettings.customHtml && (
          <div className="rounded-2xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-900/50 p-6 md:p-8">
            <div dangerouslySetInnerHTML={{ __html: prSettings.customHtml }} />
          </div>
        )}
        </div>
        <AdSlot slotId="tools-bottom" />
      </main>
      <Footer />
    </div>
  );
}
