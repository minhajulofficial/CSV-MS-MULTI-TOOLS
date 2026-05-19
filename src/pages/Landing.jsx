import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Sparkles, Zap, Layers, ImageIcon, ArrowRight, Check, Cpu, Globe2, Shield, Crown,
  Upload as UploadIcon, Settings as SettingsIcon, Download, Play, BookOpen,
  ZoomIn, ImageMinus, LayoutGrid, Palette as PaletteIcon, Hash, Wrench, FileSymlink, Scissors, BarChart3,
} from 'lucide-react';
import { planIconFor, normalizeFreePlan, sortedPriceEntries } from '../utils/pricing';
import Topbar from '../components/Topbar';
import Footer from '../components/Footer';
import BannerSlider from '../components/BannerSlider';
import AdSlot from '../components/AdSlot';
import AnnouncementBanner from '../components/AnnouncementBanner';
import AuthModal from '../components/AuthModal';
import SiteMeta from '../components/SiteMeta';
import TutorialModal from '../components/popups/TutorialModal';
import { useSiteSettings } from '../contexts/SettingsContext';
import { DEFAULT_TOOLS } from '../services/userService';

export default function Landing() {
  const { settings } = useSiteSettings();
  const [showAuth, setShowAuth] = useState(false);
  const [authMode, setAuthMode] = useState('signup');
  const [showTutorial, setShowTutorial] = useState(false);
  const brand = settings?.brand || {};
  const prices = settings?.prices || {};
  const freePlan = normalizeFreePlan(settings?.freePlan);

  function openAuth(mode = 'signup') {
    setAuthMode(mode);
    setShowAuth(true);
  }

  return (
    <div className="min-h-screen flex flex-col bg-gray-50 dark:bg-[#0a1a0f] text-gray-900 dark:text-gray-100 transition-colors">
      <SiteMeta
        title={brand.tagline || 'AI Metadata Generator'}
        description={brand.description}
      />

      <Topbar sidebarCollapsed={true} onToggleSidebar={() => {}} hideSidebarToggle />

      <main className="flex-1 pt-[56px]">
        <div className="max-w-5xl mx-auto px-4 py-8 w-full">
          <AnnouncementBanner />
          <BannerSlider />

          <section className="text-center pt-6 pb-10 animate-fade-in">
            <div className="inline-flex items-center gap-1.5 text-green-500 text-[10px] font-bold uppercase tracking-[0.25em] mb-4 px-3 py-1 rounded-full bg-green-50 dark:bg-green-900/20">
              <Sparkles size={12} /> {brand.tagline || 'AI Metadata Generator'}
            </div>
            <h1 className="text-3xl md:text-5xl font-extrabold leading-[1.1] tracking-tight max-w-3xl mx-auto">
              Generate <span className="shimmer-text">titles, descriptions and keywords</span> in seconds.
            </h1>
            <p className="text-sm md:text-base text-gray-500 dark:text-gray-400 max-w-2xl mx-auto leading-relaxed mt-5">
              {brand.description || "Drop your images. Pick a microstock platform. We optimize the metadata for AdobeStock, Shutterstock, Magnific (freepik), Vecteezy, Depositphotos, 123RF and Dreamstime — exportable straight to CSV."}
            </p>
            <div className="flex flex-wrap items-center justify-center gap-3 mt-7">
              <button
                onClick={() => openAuth('signup')}
                className="px-5 py-3 rounded-full bg-green-500 hover:bg-green-600 text-white text-xs font-bold uppercase tracking-wider transition-all shadow-lg shadow-green-500/20 inline-flex items-center gap-1.5 glow-pulse"
              >
                Get 50 free credits <ArrowRight size={12} />
              </button>
              <button
                onClick={() => setShowTutorial(true)}
                className="px-5 py-3 rounded-full border border-gray-200 dark:border-gray-700 hover:border-green-400 text-gray-700 dark:text-gray-200 text-xs font-bold uppercase tracking-wider transition-all inline-flex items-center gap-1.5"
              >
                <Play size={12} /> Watch tutorial
              </button>
            </div>
            <p className="text-[10px] text-gray-400 dark:text-gray-500 mt-4 uppercase tracking-wider">No credit card required · Sign in with Google or email</p>
          </section>

          <ToolsShowcase tools={settings?.tools} />

          <FeatureGrid />

          <AdSlot slotId="dashboard-mid" />

          <PlatformsRow />

          <HowItWorks onLearnMore={() => setShowTutorial(true)} />

          <PricingTeaser prices={prices} freePlan={freePlan} onSignIn={() => openAuth('signup')} />

          <AdSlot slotId="dashboard-bottom" />

          <FAQ />

          <FinalCTA onSignIn={() => openAuth('signup')} />
        </div>
        <Footer />
      </main>

      {showAuth && <AuthModal onClose={() => setShowAuth(false)} initialMode={authMode} />}
      {showTutorial && <TutorialModal onClose={() => setShowTutorial(false)} />}
    </div>
  );
}

function ToolsShowcase({ tools }) {
  const items = [
    {
      key: 'generator', to: '/',                  label: 'AI Metadata Generator',
      Icon: Sparkles,   gradient: 'from-green-400 to-emerald-600',
      blurb: 'AI-powered titles, descriptions and keywords in seconds. Optimized for AdobeStock, Shutterstock, Magnific (freepik), Vecteezy and 4 more platforms.',
      featured: true,
    },
    {
      key: 'upscaler',  to: '/tools/upscaler',   label: 'Image Upscaler',
      Icon: ZoomIn,     gradient: 'from-blue-400 to-cyan-600',
      blurb: 'Enlarge photos 2x to 8x with ESRGAN super-resolution. Sharper, denoised output that microstock sites accept.',
    },
    {
      key: 'bgRemover', to: '/tools/bg-remover', label: 'Background Remover',
      Icon: ImageMinus, gradient: 'from-pink-400 to-fuchsia-600',
      blurb: 'Cut subjects out cleanly with IS-Net (ONNX). Transparent PNGs in seconds, all in your browser.',
    },
    {
      key: 'vectorizer', to: '/tools/vectorizer', label: 'B&W Silhouette Vectorizer',
      Icon: Scissors,    gradient: 'from-indigo-400 to-purple-600',
      blurb: 'Trace any photo into a clean black & white silhouette SVG. Free, in-browser — perfect for microstock contributors.',
    },
    {
      key: 'converter', to: '/tools/converter',  label: 'File Converter',
      Icon: FileSymlink, gradient: 'from-sky-400 to-blue-600',
      blurb: 'Convert PNG ↔ JPG ↔ WebP, merge multiple images into a single PDF, or split a PDF into per-page images.',
    },
    {
      key: 'bento',     to: '/tools/bento',      label: 'Bento Builder',
      Icon: LayoutGrid, gradient: 'from-orange-400 to-red-500',
      blurb: 'Drop multiple photos into ready-made bento templates. Export a 1080² grid PNG ideal for Instagram.',
    },
    {
      key: 'palette',   to: '/tools/palette',    label: 'Color Palette',
      Icon: PaletteIcon, gradient: 'from-purple-400 to-pink-500',
      blurb: 'Extract dominant colors from any photo. Export as PNG, JSON, CSS variables, or paste into Figma.',
    },
    {
      key: 'ascii',     to: '/tools/ascii',      label: 'ASCII Vision',
      Icon: Hash,       gradient: 'from-emerald-400 to-teal-600',
      blurb: 'Turn images into rich, animated ASCII art. Tweak charset, width, color, contrast — export .txt or .png.',
    },
    {
      key: 'analyzer',  to: '/tools/analyzer',   label: 'Microstock Analyzer',
      Icon: BarChart3,  gradient: 'from-rose-400 to-fuchsia-600',
      blurb: 'See trending categories, top-downloaded assets and hot search keywords on Adobe Stock, Shutterstock and Magnific (freepik). Know what sells before you shoot.',
    },
  ]
    .map((t) => ({ ...t, cfg: { ...DEFAULT_TOOLS[t.key], ...(tools?.[t.key] || {}) } }))
    .filter((t) => t.cfg.enabled !== false && t.cfg.accessLevel !== 'disabled');

  if (!items.length) return null;

  return (
    <section className="my-14">
      <div className="text-center mb-8">
        <div className="inline-flex items-center gap-1.5 text-green-500 text-[10px] font-bold uppercase tracking-[0.25em] mb-2">
          <Wrench size={12} /> Creator toolkit
        </div>
        <h2 className="text-2xl md:text-3xl font-extrabold leading-tight">
          One workspace for every microstock task.
        </h2>
        <p className="text-sm text-gray-500 dark:text-gray-400 max-w-2xl mx-auto mt-3 leading-relaxed">
          AI metadata generation alongside a full kit of free creator tools — every tool runs in your browser, no upload, no watermark.
          Sign in once to unlock all of them; free accounts get 50 credits to start.
        </p>
      </div>

      <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4 stagger-children">
        {items.map(({ key, to, label, Icon, gradient, blurb, featured, cfg }) => {
          const access = cfg.accessLevel || 'free';
          const cost = Number(cfg.cost) || 0;
          const badge = access === 'premium'
            ? { text: 'Premium', cls: 'bg-amber-100 dark:bg-amber-900/30 text-amber-700 dark:text-amber-300' }
            : cost > 0
              ? { text: `${cost} credits / run`, cls: 'bg-green-100 dark:bg-green-900/30 text-green-700 dark:text-green-300' }
              : { text: 'Free', cls: 'bg-green-100 dark:bg-green-900/30 text-green-700 dark:text-green-300' };
          return (
            <Link
              key={key}
              to={to}
              className={`group relative rounded-2xl border bg-white dark:bg-gray-900/50 p-5 hover-lift transition-all ${
                featured
                  ? 'border-green-400 ring-1 ring-green-400/40 dark:border-green-500/60'
                  : 'border-gray-200 dark:border-gray-800 hover:border-green-400'
              }`}
            >
              {featured && (
                <span className="absolute -top-2 right-3 text-[9px] px-1.5 py-0.5 rounded bg-green-500 text-white font-bold uppercase tracking-wider shadow">
                  Main app
                </span>
              )}
              <div className={`w-10 h-10 rounded-xl bg-gradient-to-br ${gradient} text-white flex items-center justify-center shadow-lg mb-3`}>
                <Icon size={18} />
              </div>
              <div className="flex items-start justify-between gap-2 mb-1">
                <p className="text-base font-extrabold tracking-tight">{label}</p>
                <span className={`text-[9px] px-1.5 py-0.5 rounded font-bold uppercase tracking-wider whitespace-nowrap ${badge.cls}`}>
                  {badge.text}
                </span>
              </div>
              <p className="text-xs text-gray-500 dark:text-gray-400 leading-relaxed">{blurb}</p>
              <div className="mt-3 inline-flex items-center gap-1 text-xs font-bold text-green-500 group-hover:gap-2 transition-all">
                Open tool <ArrowRight size={12} />
              </div>
            </Link>
          );
        })}
      </div>
    </section>
  );
}

function FeatureGrid() {
  const items = [
    { icon: Zap, title: 'Sub-second inference', body: 'Powered by Groq Llama 4 vision, Google Gemini, OpenAI GPT-4o, Mistral Pixtral and OpenRouter.' },
    { icon: Layers, title: '8 microstock platforms', body: 'AdobeStock, Shutterstock, Magnific (freepik), Vecteezy, Depositphotos, 123RF, Dreamstime, General.' },
    { icon: ImageIcon, title: 'Image-to-prompt', body: 'Reverse-engineer prompts from any image to recreate or remix the look.' },
    { icon: Download, title: 'CSV export', body: 'Export metadata in the exact column format each platform requires.' },
    { icon: SettingsIcon, title: 'Tunable output', body: 'Control title length, keyword count, description length, custom prompts.' },
    { icon: Shield, title: 'Bring your own key', body: 'Plug in your Groq, Gemini, OpenAI, Mistral or OpenRouter key — your data, your bill.' },
  ];
  return (
    <section className="grid md:grid-cols-3 gap-4 my-12 stagger-children">
      {items.map(({ icon: Icon, title, body }) => (
        <div key={title} className="rounded-2xl border border-gray-200 dark:border-gray-800 bg-white dark:bg-gray-900/50 p-5 hover:border-green-400 hover-lift transition-all">
          <div className="w-9 h-9 rounded-lg bg-green-100 dark:bg-green-900/30 text-green-600 dark:text-green-400 flex items-center justify-center mb-3">
            <Icon size={16} />
          </div>
          <p className="text-sm font-extrabold tracking-tight">{title}</p>
          <p className="text-xs text-gray-500 dark:text-gray-400 leading-relaxed mt-1">{body}</p>
        </div>
      ))}
    </section>
  );
}

function PlatformsRow() {
  const platforms = ['AdobeStock', 'Shutterstock', 'Magnific (freepik)', 'Vecteezy', 'Depositphotos', '123RF', 'Dreamstime'];
  return (
    <section className="my-12 text-center">
      <p className="text-[10px] font-bold uppercase tracking-[0.25em] text-gray-500 dark:text-gray-400 mb-4">Optimized for every major microstock platform</p>
      <div className="flex flex-wrap items-center justify-center gap-2">
        {platforms.map((p) => (
          <span key={p} className="px-3 py-1.5 rounded-full bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 text-xs font-semibold text-gray-700 dark:text-gray-300">
            {p}
          </span>
        ))}
      </div>
    </section>
  );
}

function HowItWorks({ onLearnMore }) {
  const steps = [
    { icon: UploadIcon, title: 'Upload', body: 'Drop one image or a hundred. JPG, PNG, MP4, anything.' },
    { icon: SettingsIcon, title: 'Tune', body: 'Pick a target platform and dial in title and keyword length.' },
    { icon: Sparkles, title: 'Generate', body: 'AI returns optimized metadata in seconds — ready to export.' },
  ];
  return (
    <section className="my-12">
      <div className="text-center mb-8">
        <div className="inline-flex items-center gap-1.5 text-green-500 text-[10px] font-bold uppercase tracking-[0.25em] mb-2">
          <Cpu size={12} /> How it works
        </div>
        <h2 className="text-2xl md:text-3xl font-extrabold">Three steps from raw asset to upload-ready CSV.</h2>
      </div>
      <div className="grid md:grid-cols-3 gap-4 stagger-children">
        {steps.map(({ icon: Icon, title, body }, i) => (
          <div key={title} className="relative rounded-2xl border border-gray-200 dark:border-gray-800 bg-white dark:bg-gray-900/50 p-6 hover-lift">
            <span className="absolute -top-3 left-6 px-2.5 py-0.5 rounded-full bg-green-500 text-white text-[10px] font-bold uppercase tracking-wider">
              Step {i + 1}
            </span>
            <Icon size={20} className="text-green-500 mb-3" />
            <p className="text-base font-extrabold">{title}</p>
            <p className="text-xs text-gray-500 dark:text-gray-400 leading-relaxed mt-1">{body}</p>
          </div>
        ))}
      </div>
      <div className="text-center mt-5">
        <button onClick={onLearnMore} className="text-xs font-bold uppercase tracking-wider text-green-500 hover:text-green-600 inline-flex items-center gap-1">
          <BookOpen size={11} /> Read full tutorial
        </button>
      </div>
    </section>
  );
}

function PricingTeaser({ prices, freePlan, onSignIn }) {
  // Landing teaser caps the bullet list at 4 items to keep cards compact.
  const trimFeatures = (list) => (Array.isArray(list) ? list.slice(0, 4) : []);
  const paidTiers = sortedPriceEntries(prices).map(([id, plan]) => ({
    id,
    name: plan.name,
    price: plan.price,
    credits: plan.credits,
    perMonth: plan.perMonth,
    highlight: plan.highlight,
    icon: plan.icon,
    features: trimFeatures(plan.features),
  }));
  const tiers = [
    {
      id: 'free',
      name: freePlan?.name || 'Free',
      price: 0,
      credits: freePlan?.credits || 50,
      icon: freePlan?.icon,
      features: trimFeatures(freePlan?.features),
    },
    ...paidTiers,
  ];
  return (
    <section className="my-12">
      <div className="text-center mb-8">
        <div className="inline-flex items-center gap-1.5 text-green-500 text-[10px] font-bold uppercase tracking-[0.25em] mb-2">
          <Crown size={12} /> Pricing
        </div>
        <h2 className="text-2xl md:text-3xl font-extrabold">Simple credits. Cancel anytime.</h2>
        <p className="text-sm text-gray-500 dark:text-gray-400 mt-2">One credit = one generation. Roll-over included on all paid plans.</p>
      </div>
      <div className="flex flex-wrap justify-center gap-4">
        {tiers.map((tier) => {
          const Icon = planIconFor(tier.icon);
          const isFree = tier.id === 'free';
          const isHi = tier.highlight;
          return (
            <div
              key={tier.id}
              className={`relative rounded-2xl p-5 border flex flex-col w-full sm:w-64 lg:flex-1 lg:max-w-xs ${
                isHi ? 'border-green-500 bg-white dark:bg-gray-900 shadow-2xl shadow-green-500/10' : 'border-gray-200 dark:border-gray-800 bg-white dark:bg-gray-900/50'
              }`}
            >
              {isHi && (
                <div className="absolute -top-3 left-1/2 -translate-x-1/2 px-3 py-1 rounded-full bg-green-500 text-white text-[10px] font-bold uppercase tracking-wider">
                  Most popular
                </div>
              )}
              <div className="flex items-center gap-2 mb-1.5">
                <Icon size={14} className="text-green-500" />
                <span className="text-xs font-bold uppercase tracking-wider text-gray-500 dark:text-gray-400">{tier.name}</span>
              </div>
              <div className="mb-1">
                <span className="text-3xl font-extrabold">${tier.price}</span>
                {tier.price > 0 && tier.perMonth !== false && <span className="text-xs text-gray-400">/mo</span>}
              </div>
              <p className="text-[11px] font-semibold text-green-500 mb-3">{(tier.credits || 0).toLocaleString()} credits</p>
              <ul className="space-y-1.5 mb-4 flex-1">
                {tier.features.map((f) => (
                  <li key={f} className="flex items-start gap-1.5 text-[11px] text-gray-600 dark:text-gray-300">
                    <Check size={12} className="text-green-500 flex-shrink-0 mt-0.5" />
                    <span>{f}</span>
                  </li>
                ))}
              </ul>
              {isFree ? (
                <button onClick={onSignIn} className="w-full py-2.5 rounded-xl text-[11px] font-bold uppercase tracking-wider border border-gray-200 dark:border-gray-700 hover:border-green-500 hover:text-green-500 transition-all">
                  Start free
                </button>
              ) : (
                <Link to="/pricing" className="w-full py-2.5 rounded-xl text-[11px] font-bold uppercase tracking-wider bg-green-500 hover:bg-green-600 text-white transition-all flex items-center justify-center gap-1.5">
                  See details <ArrowRight size={11} />
                </Link>
              )}
            </div>
          );
        })}
      </div>
    </section>
  );
}

function FAQ() {
  const items = [
    { q: 'How does generation work?', a: 'Drop an image, choose a platform, and our AI returns a title, description, and 40+ optimized keywords. Each generation costs one credit.' },
    { q: 'Which AI providers are supported?', a: 'Groq (Llama 4 Scout vision), Google Gemini 2.0 Flash, OpenAI GPT-4o Mini, Mistral (Pixtral 12B) and OpenRouter. You can plug in your own keys in Settings.' },
    { q: 'How do I pay from Bangladesh?', a: 'Use bKash or Nagad "Send Money" — instructions are in the credits page after you pick a plan.' },
    { q: 'Do unused credits expire?', a: 'No. Free credits never expire. Subscription credits roll over for up to 60–90 days depending on the plan.' },
  ];
  return (
    <section className="my-12">
      <div className="text-center mb-6">
        <h2 className="text-2xl md:text-3xl font-extrabold">Frequently asked</h2>
      </div>
      <div className="grid md:grid-cols-2 gap-5 max-w-3xl mx-auto">
        {items.map((it) => (
          <div key={it.q}>
            <p className="text-sm font-bold mb-1">{it.q}</p>
            <p className="text-xs text-gray-500 dark:text-gray-400 leading-relaxed">{it.a}</p>
          </div>
        ))}
      </div>
    </section>
  );
}

function FinalCTA({ onSignIn }) {
  return (
    <section className="my-12">
      <div className="rounded-3xl border border-green-200 dark:border-green-900 bg-gradient-to-br from-green-50 to-white dark:from-green-900/20 dark:to-gray-900/30 p-8 md:p-12 text-center floating-dots animate-scale-in">
        <Globe2 size={28} className="mx-auto text-green-500 mb-3" />
        <h2 className="text-2xl md:text-3xl font-extrabold tracking-tight">Ready to generate metadata in seconds?</h2>
        <p className="text-sm text-gray-500 dark:text-gray-400 mt-2 max-w-xl mx-auto">Sign up free, get 50 credits, and ship your next batch tonight.</p>
        <button
          onClick={onSignIn}
          className="mt-5 inline-flex items-center gap-1.5 px-6 py-3 rounded-full bg-green-500 hover:bg-green-600 text-white text-xs font-bold uppercase tracking-wider transition-all"
        >
          Create your account <ArrowRight size={12} />
        </button>
      </div>
    </section>
  );
}
