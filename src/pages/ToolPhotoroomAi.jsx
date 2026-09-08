import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Download, Key, CheckCircle, Play, Shield, Zap, Sparkles,
  Copy, Loader2, ImageMinus, Layers,
  ArrowRight, Clock, AlertTriangle,
} from 'lucide-react';
import Topbar from '../components/Topbar';
import ToolNav from '../components/ToolNav';
import Footer from '../components/Footer';
import SiteMeta from '../components/SiteMeta';
import { useAuth } from '../contexts/AuthContext';
import { useSiteSettings } from '../contexts/SettingsContext';
import { useToast } from '../contexts/ToastContext';
import { isPremium } from '../services/userService';
import { doc, getDoc, setDoc, serverTimestamp } from 'firebase/firestore';
import { db } from '../firebase/config';

const DEFAULT_HOWTO = [
  { step: 1, title: 'Install the Extension', desc: 'Click the download button above and add "CSV Tree - Photoroom" to your Chrome browser from the Chrome Web Store.' },
  { step: 2, title: 'Open Your Activation Code', desc: 'Your unique license key is shown below on this page. Copy it — you will need it during activation.' },
  { step: 3, title: 'Activate the Extension', desc: 'Click the extension icon in your Chrome toolbar, paste your activation code, and hit Activate. Your device will be bound automatically.' },
  { step: 4, title: 'Start Editing', desc: 'Navigate to any microstock upload page (Shutterstock, Adobe Stock, iStock, etc.) and the extension will appear on image upload forms. Select your images and let AI do the work.' },
];

export default function ToolPhotoroomAi() {
  const { currentUser } = useAuth();
  const { settings } = useSiteSettings();
  const toast = useToast();
  const [license, setLicense] = useState(null);
  const [loadingLicense, setLoadingLicense] = useState(true);
  const [copied, setCopied] = useState(false);

  const prSettings = settings?.photoroom || {};
  const downloadUrl = prSettings.downloadUrl || 'https://chromewebstore.google.com/detail/csv-tree-photoroom';
  const videoUrl = prSettings.videoUrl || '';
  const howtoSteps = Array.isArray(prSettings.howto) && prSettings.howto.length > 0 ? prSettings.howto : DEFAULT_HOWTO;
  const description = prSettings.description || 'Professional background removal and batch upscaling — right inside your browser. Optimized for microstock contributors who need fast, clean edits before uploading to Shutterstock, Adobe Stock, iStock and more.';

  useEffect(() => {
    if (!currentUser) { setLoadingLicense(false); return; }
    (async () => {
      try {
        const snap = await getDoc(doc(db, 'photoroom_licenses', currentUser.email));
        if (snap.exists()) {
          setLicense({ id: snap.id, ...snap.data() });
        } else {
          const userSnap = await getDoc(doc(db, 'users', currentUser.email));
          const uDoc = userSnap.exists() ? userSnap.data() : {};
          if (isPremium(currentUser) || isPremium(uDoc)) {
          // Auto-create license for pro users
          const key = `PRD-${Array.from({ length: 4 }, () => 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'[Math.floor(Math.random() * 30)]).join('')}-${Array.from({ length: 4 }, () => 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'[Math.floor(Math.random() * 30)]).join('')}-${Array.from({ length: 4 }, () => 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'[Math.floor(Math.random() * 30)]).join('')}`;
          const now = new Date();
          const expires = new Date(now);
          expires.setMonth(expires.getMonth() + 1);
          const licenseData = {
            key,
            status: 'active',
            plan: 'pro',
            issuedTo: currentUser.email,
            expiresOn: expires.toISOString().slice(0, 10),
            creditsTotal: 500,
            creditsRemaining: 500,
            creditPerImage: 1,
            usedCredits: 0,
            createdAt: serverTimestamp(),
          };
          await setDoc(doc(db, 'photoroom_licenses', currentUser.email), licenseData);
          setLicense({ id: currentUser.email, ...licenseData });
          toast.success('License key auto-created!');
          }
        }
      } catch { /* no license found */ }
      setLoadingLicense(false);
    })();
  }, [currentUser, toast]);

  function copyKey() {
    if (!license?.key) return;
    navigator.clipboard.writeText(license.key);
    setCopied(true);
    toast.success('License key copied!');
    setTimeout(() => setCopied(false), 2000);
  }

  const isActive = license && license.status === 'active' && (!license.expiresOn || new Date(license.expiresOn) > new Date());

  return (
    <div className="min-h-screen bg-gray-50 dark:bg-[#0a1a0f]">
      <SiteMeta title="PhotoRoom AI — Background Remover Extension" description={description} />
      <Topbar />
      <ToolNav />
      <main className="pl-0 lg:pl-[var(--toolnav-w,220px)] pt-[56px]">
        <div className="max-w-4xl mx-auto space-y-8 p-5 pb-12">

        {/* Hero */}
        <div className="rounded-2xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-900/50 overflow-hidden">
          <div className="bg-gradient-to-r from-green-600 via-emerald-600 to-teal-600 p-8 md:p-10 text-white">
            <div className="flex items-center gap-2 mb-3">
              <div className="w-10 h-10 rounded-xl bg-white/20 backdrop-blur flex items-center justify-center">
                <ImageMinus size={20} />
              </div>
              <span className="text-[10px] font-bold uppercase tracking-[0.2em] text-green-100">Chrome Extension</span>
            </div>
            <h1 className="text-2xl md:text-3xl font-extrabold tracking-tight mb-2">PhotoRoom AI</h1>
            <p className="text-green-100/80 text-sm md:text-base max-w-xl leading-relaxed">{description}</p>
            <div className="flex flex-wrap gap-3 mt-5">
              <a href={downloadUrl} target="_blank" rel="noopener noreferrer"
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-white text-green-700 text-sm font-bold hover:bg-green-50 transition-colors">
                <Download size={14} /> Install Extension
              </a>
              {videoUrl && (
                <a href={videoUrl} target="_blank" rel="noopener noreferrer"
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-white/15 backdrop-blur text-white text-sm font-bold hover:bg-white/25 transition-colors">
                  <Play size={14} /> Watch Demo
                </a>
              )}
            </div>
          </div>
          <div className="p-6 md:p-8 grid grid-cols-2 md:grid-cols-4 gap-4">
            {[
              { icon: Zap, label: 'Instant BG Removal', sub: 'One-click processing' },
              { icon: Layers, label: 'Batch Upscaling', sub: 'Multiple images at once' },
              { icon: Shield, label: 'Device Bound', sub: 'Secure license system' },
              { icon: Sparkles, label: 'AI Powered', sub: 'Clean, professional results' },
            ].map(({ icon: I, label, sub }) => (
              <div key={label} className="text-center">
                <div className="w-9 h-9 rounded-lg bg-green-50 dark:bg-green-900/20 flex items-center justify-center mx-auto mb-2">
                  <I size={16} className="text-green-500" />
                </div>
                <p className="text-xs font-bold text-gray-900 dark:text-white">{label}</p>
                <p className="text-[10px] text-gray-500 dark:text-gray-400">{sub}</p>
              </div>
            ))}
          </div>
        </div>

        {/* Activation Code */}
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
                {license.plan && (
                  <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-1 rounded-full bg-blue-100 dark:bg-blue-900/30 text-blue-700 dark:text-blue-400">
                    {license.plan}
                  </span>
                )}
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
            </div>
          ) : (
            <div className="p-4 rounded-xl bg-gray-50 dark:bg-gray-800/50 border border-gray-200 dark:border-gray-700">
              <div className="flex items-start gap-3">
                <AlertTriangle size={16} className="text-amber-500 mt-0.5 shrink-0" />
                <div>
                  <p className="text-sm font-semibold text-gray-900 dark:text-white">No license key found</p>
                  <p className="text-xs text-gray-500 dark:text-gray-400 mt-1">
                    You don't have a PhotoRoom AI license yet. This tool is available for Pro subscribers.
                    {' '}<Link to="/pricing" className="text-green-500 font-bold hover:underline">Upgrade to Pro</Link>
                    {' '}or contact admin to get your license.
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
              <Play size={18} className="text-green-500" /> How It Works — Video Guide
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

        {/* How to Use */}
        <div className="rounded-2xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-900/50 p-6 md:p-8">
          <h2 className="text-lg font-extrabold flex items-center gap-2 mb-6">
            <CheckCircle size={18} className="text-green-500" /> How to Use
          </h2>
          <div className="space-y-4">
            {howtoSteps.map((s, i) => (
              <div key={i} className="flex gap-4 items-start">
                <div className="w-8 h-8 rounded-full bg-green-50 dark:bg-green-900/20 flex items-center justify-center shrink-0">
                  <span className="text-sm font-bold text-green-600 dark:text-green-400">{s.step || i + 1}</span>
                </div>
                <div className="flex-1">
                  <h3 className="text-sm font-bold text-gray-900 dark:text-white mb-1">{s.title}</h3>
                  <p className="text-xs text-gray-500 dark:text-gray-400 leading-relaxed">{s.desc}</p>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Features */}
        <div className="rounded-2xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-900/50 p-6 md:p-8">
          <h2 className="text-lg font-extrabold flex items-center gap-2 mb-4">
            <Sparkles size={18} className="text-green-500" /> Features
          </h2>
          <div className="grid md:grid-cols-2 gap-3">
            {[
              'Remove backgrounds from product photos in one click',
              'Batch upscale multiple images simultaneously',
              'Optimized output for Shutterstock, Adobe Stock, iStock',
              'Clean AI-generated results — no watermarks',
              'Secure device-bound license — one key per machine',
              'Works on any microstock upload page',
              'Supports JPG, PNG, WebP input formats',
              'Custom resolution and quality settings',
            ].map((f) => (
              <div key={f} className="flex items-start gap-2 p-3 rounded-lg bg-gray-50 dark:bg-gray-800/50">
                <CheckCircle size={13} className="text-green-500 mt-0.5 shrink-0" />
                <span className="text-xs text-gray-600 dark:text-gray-300">{f}</span>
              </div>
            ))}
          </div>
        </div>

        {/* Admin-editable: custom sections */}
        {prSettings.customHtml && (
          <div className="rounded-2xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-900/50 p-6 md:p-8">
            <div dangerouslySetInnerHTML={{ __html: prSettings.customHtml }} />
          </div>
        )}
        </div>
      </main>
      <Footer />
    </div>
  );
}
