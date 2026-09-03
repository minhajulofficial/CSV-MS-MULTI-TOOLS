import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Sparkles, Zap, Layers, ArrowRight, Check, Cpu, Globe2, Shield, Crown,
  Upload as UploadIcon, Settings as SettingsIcon, Download, Play, BookOpen,
  ZoomIn, ImageMinus, LayoutGrid, Palette as PaletteIcon, Hash, Wrench, FileSymlink, Scissors, BarChart3,
  Lock, MousePointerClick, Wand2, SquareStack, Puzzle, BadgeCheck, Grid3x3, Dices, ExternalLink,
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
import { useAuth } from '../contexts/AuthContext';
import { DEFAULT_TOOLS, getUpscalerLink } from '../services/userService';

export default function Landing() {
  const { settings } = useSiteSettings();
  const { currentUser } = useAuth();
  const [showAuth, setShowAuth] = useState(false);
  const [authMode, setAuthMode] = useState('signup');
  const [showTutorial, setShowTutorial] = useState(false);
  const loggedIn = !!currentUser;
  const brand = settings?.brand || {};
  const prices = settings?.prices || {};
  const freePlan = normalizeFreePlan(settings?.freePlan);

  function openAuth(mode = 'signup') {
    setAuthMode(mode);
    setShowAuth(true);
  }

  // Page-level keywords + JSON-LD structured data. Crawlers index this
  // landing page heavily, so we surface every tool name in the SEO
  // payload and emit SoftwareApplication / FAQPage / ItemList schemas
  // for rich-result eligibility.
  const seoKeywords = [
    'AI metadata generator', 'image to prompt', 'reverse prompt from image',
    'microstock metadata', 'AdobeStock keywords', 'Shutterstock metadata',
    'Freepik metadata', 'Vecteezy keywords', 'image upscaler',
    'background remover', 'image vectorizer', 'silhouette SVG',
    'PNG to JPG converter', 'image color palette', 'ASCII art generator',
    'microstock analyzer', 'stock photography tools', 'CSV Tree',
    'microstock chrome extensions', 'photoroom extension',
  ];
  const origin = typeof window !== 'undefined' ? window.location.origin : 'https://csvtree.pro.bd';
  const siteName = brand.name || 'CSV Tree';
  const siteDesc = brand.description ||
    'AI-powered toolkit for microstock contributors. Generate metadata, reverse prompts from images, upscale, remove backgrounds, vectorize silhouettes, convert files, and study microstock trends — every step of the stock workflow in one workspace.';
  const upscalerLink = getUpscalerLink(settings);
  const toolList = [
    { name: 'AI Metadata Generator', path: '/tools/generator' },
    { name: 'Image to Prompt',       path: '/tools/generator?mode=img2prompt' },
    ...(upscalerLink.active ? [{ name: 'Image Upscaler', url: upscalerLink.url }] : []),
    { name: 'Background Remover',    path: '/tools/bg-remover' },
    { name: 'Silhouette Vectorizer', path: '/tools/vectorizer' },
    { name: 'File Converter',        path: '/tools/converter' },
    { name: 'Microstock Analyzer',   path: '/tools/analyzer' },
    { name: 'Color Palette',         path: '/tools/palette' },
    { name: 'ASCII Vision',          path: '/tools/ascii' },
    { name: 'Stock Image Builder',   path: '/tools/stock-builder' },
  ];
  const jsonLd = [
    {
      '@context': 'https://schema.org',
      '@type': 'WebSite',
      name: siteName,
      url: origin,
      description: siteDesc,
      potentialAction: {
        '@type': 'SearchAction',
        target: `${origin}/?q={search_term_string}`,
        'query-input': 'required name=search_term_string',
      },
    },
    {
      '@context': 'https://schema.org',
      '@type': 'SoftwareApplication',
      name: siteName,
      url: origin,
      operatingSystem: 'Web',
      applicationCategory: 'MultimediaApplication',
      description: siteDesc,
      offers: { '@type': 'Offer', price: '0', priceCurrency: 'USD' },
      featureList: toolList.map((t) => t.name).join(', '),
    },
    {
      '@context': 'https://schema.org',
      '@type': 'ItemList',
      name: 'Creator tools on CSV Tree',
      itemListElement: toolList.map((t, i) => ({
        '@type': 'ListItem',
        position: i + 1,
        name: t.name,
        url: t.url || `${origin}${t.path}`,
      })),
    },
    {
      '@context': 'https://schema.org',
      '@type': 'FAQPage',
      mainEntity: [
        { q: 'What is CSV Tree?', a: 'CSV Tree is an AI-powered toolkit for microstock contributors. It bundles metadata generation, image-to-prompt reverse engineering, AI upscaling, background removal, silhouette vectorization, file conversion, color palette extraction, ASCII art and a microstock trend analyzer into a single workspace.' },
        { q: 'How does image-to-prompt work?', a: 'Upload any image and CSV Tree uses a vision-capable AI model (Groq Llama vision, Gemini 2.0 Flash, GPT-4o Mini, Pixtral or OpenRouter) to produce a descriptive text prompt you can paste into Midjourney, DALL·E, Stable Diffusion or any other image model.' },
        { q: 'Which microstock platforms are supported?', a: 'Metadata is optimized for AdobeStock, Shutterstock, Magnific (Freepik), Vecteezy, Depositphotos, 123RF, Dreamstime and a generic format that fits every other site.' },
        { q: 'Is CSV Tree free?', a: `Yes. Sign up gets you ${freePlan.credits} free credits to start. Background remover, vectorizer, converter, palette, ASCII and analyzer are always free and run entirely in your browser.` },
      ].map(({ q, a }) => ({
        '@type': 'Question',
        name: q,
        acceptedAnswer: { '@type': 'Answer', text: a },
      })),
    },
  ];

  return (
    <div className="min-h-screen flex flex-col bg-gray-50 dark:bg-[#0a1a0f] text-gray-900 dark:text-gray-100 transition-colors">
      <SiteMeta
        title={brand.tagline || 'All-in-one toolkit for microstock creators — metadata, image-to-prompt, upscaler & more'}
        description={siteDesc}
        keywords={seoKeywords}
        jsonLd={jsonLd}
      />

      <Topbar sidebarCollapsed={true} onToggleSidebar={() => {}} hideSidebarToggle />

      <main className="flex-1 pt-[56px]">
        <div className="max-w-5xl mx-auto px-4 py-8 w-full">
          <AnnouncementBanner />
          <BannerSlider />

          <section className="text-center pt-6 pb-6 animate-fade-in">
            <div className="inline-flex items-center gap-1.5 text-green-500 text-[10px] font-bold uppercase tracking-[0.25em] mb-4 px-3 py-1 rounded-full bg-green-50 dark:bg-green-900/20">
              <Wrench size={12} /> {brand.tagline || 'Creator toolkit'}
            </div>
            <h1 className="text-3xl md:text-5xl font-extrabold leading-[1.1] tracking-tight max-w-3xl mx-auto">
              All-in-one toolkit for <span className="shimmer-text">microstock creators</span>.
            </h1>
            <p className="text-sm md:text-base text-gray-500 dark:text-gray-400 max-w-2xl mx-auto leading-relaxed mt-5">
              {brand.description || 'Drop your assets, pick a tool. Generate metadata, upscale images, remove backgrounds, vectorize silhouettes, convert files — every step of your stock workflow in one workspace.'}
            </p>
            <div className="flex flex-wrap items-center justify-center gap-3 mt-7">
              {loggedIn ? (
                <Link
                  to="/tools/generator"
                  className="px-5 py-3 rounded-full bg-green-500 hover:bg-green-600 text-white text-xs font-bold uppercase tracking-wider transition-all shadow-lg shadow-green-500/20 inline-flex items-center gap-1.5 glow-pulse"
                >
                  Open your workspace <ArrowRight size={12} />
                </Link>
              ) : (
                <button
                  onClick={() => openAuth('signup')}
                  className="px-5 py-3 rounded-full bg-green-500 hover:bg-green-600 text-white text-xs font-bold uppercase tracking-wider transition-all shadow-lg shadow-green-500/20 inline-flex items-center gap-1.5 glow-pulse"
                >
                  Get {freePlan.credits} free credits <ArrowRight size={12} />
                </button>
              )}
              <button
                onClick={() => setShowTutorial(true)}
                className="px-5 py-3 rounded-full border border-gray-200 dark:border-gray-700 hover:border-green-400 text-gray-700 dark:text-gray-200 text-xs font-bold uppercase tracking-wider transition-all inline-flex items-center gap-1.5"
              >
                <Play size={12} /> Watch tutorial
              </button>
            </div>
            {!loggedIn && (
              <p className="text-[10px] text-gray-400 dark:text-gray-500 mt-4 uppercase tracking-wider">No credit card required · Sign in with Google or email</p>
            )}
          </section>

          <StatsStrip freeCredits={freePlan.credits} />

          <ToolsShowcase tools={settings?.tools} />

          <ExtensionsStrip />

          <ToolDeepDive />

          <FeatureGrid />

          <AdSlot slotId="dashboard-mid" />

          <PlatformsRow />

          <HowItWorks onLearnMore={() => setShowTutorial(true)} />

          <PricingTeaser prices={prices} freePlan={freePlan} loggedIn={loggedIn} onSignIn={() => openAuth('signup')} />

          <AdSlot slotId="dashboard-bottom" />

          <FAQ />

          <FinalCTA freeCredits={freePlan.credits} loggedIn={loggedIn} onSignIn={() => openAuth('signup')} />
        </div>
        <Footer />
      </main>

      {showAuth && <AuthModal onClose={() => setShowAuth(false)} initialMode={authMode} />}
      {showTutorial && <TutorialModal onClose={() => setShowTutorial(false)} />}
    </div>
  );
}

// Compact stats strip directly under the hero. Reinforces the
// "multi-tool" pitch in a single horizontal scan before the visitor
// scrolls into the tool grid.
function StatsStrip({ freeCredits = 50 }) {
  const stats = [
    { icon: Wrench,        label: '11 creator tools' },
    { icon: Layers,        label: '8 microstock platforms' },
    { icon: Sparkles,      label: `${freeCredits} free credits` },
    { icon: Shield,        label: 'No watermark, no upload' },
  ];
  return (
    <section className="mt-4 mb-10">
      <div className="flex flex-wrap items-center justify-center gap-2 md:gap-3">
        {stats.map(({ icon: Icon, label }) => (
          <div
            key={label}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full border border-gray-200 dark:border-gray-800 bg-white dark:bg-gray-900/50 text-[11px] font-bold uppercase tracking-wider text-gray-600 dark:text-gray-300"
          >
            <Icon size={12} className="text-green-500" /> {label}
          </div>
        ))}
      </div>
    </section>
  );
}

function ToolsShowcase({ tools }) {
  const { settings } = useSiteSettings();
  const items = [
    {
      key: 'generator', to: '/tools/generator', label: 'AI Metadata Generator',
      Icon: Sparkles,   gradient: 'from-green-400 to-emerald-600',
      blurb: 'AI-powered titles, descriptions and keywords in seconds. Optimized for AdobeStock, Shutterstock, Magnific (freepik), Vecteezy and 4 more platforms.',
      featured: true,
    },
    {
      key: 'stockBuilder', to: '/tools/stock-builder', label: 'Stock Image Builder',
      Icon: SquareStack,  gradient: 'from-lime-400 to-green-600',
      blurb: 'Sixteen procedural generators in one workspace — posters, neon backgrounds, dark art, light FX, patterns, stickers, badges, speech bubbles and more.',
    },
    {
      key: 'img2prompt', cfgKey: 'generator', to: '/tools/generator?mode=img2prompt', label: 'Image to Prompt',
      Icon: Wand2,       gradient: 'from-amber-400 to-orange-600',
      blurb: 'Reverse-engineer the prompt behind any image. Get a clean, detailed text description ready to paste into Midjourney, DALL·E, SDXL or any image model.',
    },
    {
      key: 'upscaler',  to: '/tools/upscaler',   label: 'Image Upscaler',
      Icon: ZoomIn,     gradient: 'from-blue-400 to-cyan-600',
      blurb: 'Enlarge photos 2x to 6x with ESRGAN super-resolution. Sharper, denoised output that microstock sites accept.',
    },
    {
      key: 'bgRemover', to: '/tools/bg-remover', label: 'Background Remover',
      Icon: ImageMinus, gradient: 'from-pink-400 to-fuchsia-600',
      blurb: 'Cut subjects out cleanly with IS-Net (ONNX). Transparent PNGs in seconds, all in your browser.',
    },
    {
      key: 'vectorizer', to: '/tools/vectorizer', label: 'Vectorizer',
      Icon: Scissors,    gradient: 'from-indigo-400 to-purple-600',
      blurb: 'Trace any photo into a clean black & white silhouette or a full-color vector with automatic quantization and background removal. Free, in-browser — perfect for microstock contributors.',
    },
    {
      key: 'converter', to: '/tools/converter',  label: 'File Converter',
      Icon: FileSymlink, gradient: 'from-sky-400 to-blue-600',
      blurb: 'Convert PNG ↔ JPG ↔ WebP, merge multiple images into a single PDF, or split a PDF into per-page images.',
    },
    {
      key: 'analyzer',  to: '/tools/analyzer',   label: 'Microstock Analyzer',
      Icon: BarChart3,  gradient: 'from-rose-400 to-fuchsia-600',
      blurb: 'See trending categories, top-downloaded assets and hot search keywords on Adobe Stock, Shutterstock and Magnific (freepik). Know what sells before you shoot.',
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
      key: 'aiLabelRemover', to: '/tools/ai-label-remover', label: 'AI Label Remover',
      Icon: BadgeCheck, gradient: 'from-teal-400 to-cyan-600',
      blurb: 'Strip C2PA, XMP, EXIF and PNG metadata losslessly so AI-generated images no longer carry the "AI info" label. 100% in-browser.',
    },
    {
      key: 'ditherStudio', to: '/tools/dither-studio', label: 'Dither Studio',
      Icon: Grid3x3, gradient: 'from-lime-400 to-green-600',
      blurb: 'Premium image dithering — Bayer matrices, Floyd-Steinberg, Atkinson, dot halftone and more. Export PNG or SVG vector.',
    },
    {
      key: 'halftoneStudio', to: '/tools/halftone-studio', label: 'Halftone Studio',
      Icon: Dices, gradient: 'from-orange-400 to-red-500',
      blurb: 'Professional halftone & stippling — amplitude-modulated dot grids, threshold matrices and character patterns. PNG or SVG export.',
    },
  ]
    // `cfgKey` lets a card inherit the gating of another tool. The
    // Image-to-Prompt card is a sub-mode of the generator, so it
    // shares the generator's accessLevel / cost / enabled flag.
    .map((t) => {
      const cfgKey = t.cfgKey || t.key;
      return { ...t, cfg: { ...DEFAULT_TOOLS[cfgKey], ...(tools?.[cfgKey] || {}) } };
    })
    .filter((t) => {
      if (t.key === 'upscaler') return getUpscalerLink(settings).active;
      return t.cfg.enabled !== false && t.cfg.accessLevel !== 'disabled';
    })
    // External upscaler card opens in a new tab.
    .map((t) => {
      if (t.key === 'upscaler') {
        const u = getUpscalerLink(settings);
        return { ...t, to: u.url, label: u.label, external: true, cfg: { ...t.cfg, accessLevel: 'free', cost: 0 } };
      }
      return t;
    });

  if (!items.length) return null;

  return (
    <section className="my-14">
      <div className="text-center mb-8">
        <div className="inline-flex items-center gap-1.5 text-green-500 text-[10px] font-bold uppercase tracking-[0.25em] mb-2">
          <Wrench size={12} /> Creator toolkit
        </div>
        <h2 className="text-2xl md:text-3xl font-extrabold leading-tight">
          Every tool you need, one workspace.
        </h2>
        <p className="text-sm text-gray-500 dark:text-gray-400 max-w-2xl mx-auto mt-3 leading-relaxed">
          Metadata, upscale, background removal, vector tracing, file conversion, market research — every step of a microstock workflow lives here. Most tools run free in your browser; the AI ones draw on your credit balance per run.
        </p>
      </div>

      <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4 stagger-children">
        {items.map(({ key, to, label, Icon, gradient, blurb, featured, cfg, external }) => {
          const access = cfg.accessLevel || 'free';
          const cost = Number(cfg.cost) || 0;
          const badge = external
            ? { text: 'Open', cls: 'bg-blue-100 dark:bg-blue-900/30 text-blue-700 dark:text-blue-400' }
            : access === 'premium'
              ? { text: 'Premium', cls: 'bg-amber-100 dark:bg-amber-900/30 text-amber-700 dark:text-amber-300' }
              : cost > 0
                ? { text: `${cost} credits / run`, cls: 'bg-green-100 dark:bg-green-900/30 text-green-700 dark:text-green-300' }
                : { text: 'Free', cls: 'bg-green-100 dark:bg-green-900/30 text-green-700 dark:text-green-300' };
          const cardInner = (
            <>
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
                Open tool {external ? <ExternalLink size={12} /> : <ArrowRight size={12} />}
              </div>
            </>
          );
          const cardCls = `group relative rounded-2xl border bg-white dark:bg-gray-900/50 p-5 hover-lift transition-all ${
            featured
              ? 'border-green-400 ring-1 ring-green-400/40 dark:border-green-500/60'
              : 'border-gray-200 dark:border-gray-800 hover:border-green-400'
          }`;
          return external
            ? <a key={key} href={to} target="_blank" rel="noopener noreferrer" className={cardCls}>{cardInner}</a>
            : <Link key={key} to={to} className={cardCls}>{cardInner}</Link>;
        })}
      </div>
    </section>
  );
}

// Per-tool deep-dive section: 4 alternating image-left / image-right
// blocks for the headline tools. Each block carries a stylized visual
// (gradient + icon + chip row) instead of a real screenshot so the
// section renders without external assets. Copy stays short — the
// purpose is to give visitors a concrete idea of what each tool does
// without forcing them to open the tool page first.
function ToolDeepDive() {
  const { settings } = useSiteSettings();
  const blocks = [
    {
      key: 'generator',
      to: '/tools/generator',
      Icon: Sparkles,
      gradient: 'from-green-400 to-emerald-600',
      tag: 'Metadata',
      headline: 'Ship microstock-ready metadata in seconds.',
      body:
        'Drop one image or 100. Pick a platform — AdobeStock, Shutterstock, Magnific (freepik), Vecteezy, more — and get an optimized title, description, and 40+ keywords ready to export as platform-perfect CSV.',
      chips: ['Title', 'Description', '40+ keywords', 'CSV export'],
      cta: 'Open generator',
    },
    {
      key: 'img2prompt',
      to: '/tools/generator?mode=img2prompt',
      Icon: Wand2,
      gradient: 'from-amber-400 to-orange-600',
      tag: 'Image to Prompt',
      headline: 'Reverse-engineer the prompt behind any image.',
      body:
        'Drop a reference into Image to Prompt mode and get back a detailed, model-ready text description you can paste straight into Midjourney, DALL·E, Stable Diffusion or any other image generator. Tune length, control camera-style hints, batch a whole folder and export every prompt as a single TXT file.',
      chips: ['Midjourney', 'DALL·E', 'SDXL', 'Batch TXT export'],
      cta: 'Open image to prompt',
    },
    {
      key: 'upscaler',
      to: '/tools/upscaler',
      Icon: ZoomIn,
      gradient: 'from-blue-400 to-cyan-600',
      tag: 'Upscaler',
      headline: 'Enlarge 2× to 6× without losing quality.',
      body:
        'Two engines in one. Fast LANCZOS for everyday resizes, or AI Enhance (Real-ESRGAN) for full restoration of soft, noisy or low-res shots. Batch queue with single-click ZIP download. Output passes microstock review on the first submission.',
      chips: ['2×', '4×', '6×', 'AI restore', 'Batch ZIP'],
      cta: 'Open upscaler',
    },
    {
      key: 'bgRemover',
      to: '/tools/bg-remover',
      Icon: ImageMinus,
      gradient: 'from-pink-400 to-fuchsia-600',
      tag: 'BG Remover',
      headline: 'Transparent PNGs in one click.',
      body:
        'In-browser IS-Net (ONNX) removes backgrounds with sharp edge detection — hair, fur, complex outlines, all handled. Nothing is uploaded to a server, so even client work stays private. Batch a folder, download as ZIP.',
      chips: ['Transparent PNG', 'Edge-perfect cutouts', 'Browser-only'],
      cta: 'Open BG remover',
    },
    {
      key: 'vectorizer',
      to: '/tools/vectorizer',
      Icon: Scissors,
      gradient: 'from-indigo-400 to-purple-600',
      tag: 'Vectorizer',
      headline: 'Two models: clean silhouettes or full-color vectors.',
      body:
        'Trace any photo into a single-color vector silhouette, or switch to the color model for Vector-Magic-style output — automatic k-means color quantization, dominant-background removal and smooth Catmull-Rom curves, exported as SVG, EPS or PNG. All in your browser.',
      chips: ['B&W silhouettes', 'Multi-color', 'Background removal', 'SVG · EPS · PNG'],
      cta: 'Open vectorizer',
    },
  ];

  const upscalerLink = getUpscalerLink(settings);
  const shownBlocks = blocks
    .filter((b) => b.key !== 'upscaler' || upscalerLink.active)
    .map((b) => b.key === 'upscaler'
      ? { ...b, to: upscalerLink.url, external: true, cta: b.cta || upscalerLink.label }
      : b);

  return (
    <section className="my-16 space-y-10">
      <div className="text-center">
        <div className="inline-flex items-center gap-1.5 text-green-500 text-[10px] font-bold uppercase tracking-[0.25em] mb-2">
          <MousePointerClick size={12} /> What you can do
        </div>
        <h2 className="text-2xl md:text-3xl font-extrabold leading-tight">
          Built for the actual microstock workflow.
        </h2>
        <p className="text-sm text-gray-500 dark:text-gray-400 max-w-2xl mx-auto mt-3 leading-relaxed">
          A closer look at the four tools most contributors use daily. Open them once, sign in once, and they're all yours.
        </p>
      </div>

      {shownBlocks.map((b, i) => {
        const reverse = i % 2 === 1;
        return (
          <div
            key={b.key}
            className={`grid md:grid-cols-2 gap-6 md:gap-10 items-center ${reverse ? 'md:[&>*:first-child]:order-2' : ''}`}
          >
            {/* Stylised visual block — no external image required. */}
            <div className="rounded-3xl border border-gray-200 dark:border-gray-800 bg-white dark:bg-gray-900/50 p-6 md:p-8 overflow-hidden relative">
              <div className={`absolute inset-0 opacity-[0.08] bg-gradient-to-br ${b.gradient}`} aria-hidden="true" />
              <div className="relative flex flex-col items-center text-center">
                <div className={`w-16 h-16 rounded-2xl bg-gradient-to-br ${b.gradient} text-white flex items-center justify-center shadow-xl mb-4`}>
                  <b.Icon size={28} />
                </div>
                <div className="text-[10px] font-bold uppercase tracking-[0.25em] text-gray-500 dark:text-gray-400 mb-4">
                  {b.tag}
                </div>
                <div className="flex flex-wrap items-center justify-center gap-1.5">
                  {b.chips.map((c) => (
                    <span
                      key={c}
                      className="px-2.5 py-1 rounded-full bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 text-[10px] font-bold uppercase tracking-wider text-gray-600 dark:text-gray-300"
                    >
                      {c}
                    </span>
                  ))}
                </div>
              </div>
            </div>

            <div>
              <h3 className="text-xl md:text-2xl font-extrabold tracking-tight leading-tight">{b.headline}</h3>
              <p className="text-sm text-gray-500 dark:text-gray-400 leading-relaxed mt-3">{b.body}</p>
              {b.external ? (
                <a
                  href={b.to}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="mt-5 inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-green-500 hover:bg-green-600 text-white text-[11px] font-bold uppercase tracking-wider transition-all"
                >
                  {b.cta} <ExternalLink size={12} />
                </a>
              ) : (
                <Link
                  to={b.to}
                  className="mt-5 inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-green-500 hover:bg-green-600 text-white text-[11px] font-bold uppercase tracking-wider transition-all"
                >
                  {b.cta} <ArrowRight size={12} />
                </Link>
              )}
            </div>
          </div>
        );
      })}
    </section>
  );
}

function FeatureGrid() {
  const items = [
    { icon: Zap, title: 'Sub-second inference', body: 'Real-time AI for metadata, prompts and bulk runs — powered by Groq, Gemini, OpenAI, Mistral and OpenRouter.' },
    { icon: Layers, title: '8 microstock platforms', body: 'AdobeStock, Shutterstock, Magnific (freepik), Vecteezy, Depositphotos, 123RF, Dreamstime, General.' },
    { icon: Shield, title: 'Browser-first privacy', body: 'BG remover, vectorizer, converter and palette all run locally — your photos never leave your laptop. The upscaler hits the open-source PixelBoost backend.' },
    { icon: Download, title: 'Bulk-friendly', body: 'Every batch tool has a queue, ZIP downloads and a clear progress view. Process 100 images without hand-clicking each one.' },
    { icon: SettingsIcon, title: 'Tunable output', body: 'Title length, keyword count, description length, upscale factor, threshold, format — each tool exposes the knobs that matter.' },
    { icon: Lock, title: 'Bring your own key', body: 'Plug in your Groq, Gemini, OpenAI, Mistral or OpenRouter key. Your data, your bill, your rate limits.' },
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
  const platforms = ['AdobeStock', 'Shutterstock', 'Magnific (freepik)', 'Vecteezy', 'Depositphotos', '123RF', 'Dreamstime', 'General'];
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
    { icon: MousePointerClick, title: 'Pick a tool', body: 'Metadata, upscale, BG remove, vectorize, convert — choose the one that fits the job.' },
    { icon: UploadIcon, title: 'Drop your asset', body: 'One image, a batch, a TXT of prompts, a PDF — every tool takes its native input.' },
    { icon: Download, title: 'Export the result', body: 'Download as PNG, SVG, PDF, ZIP or CSV. Ready to upload to your stock dashboard.' },
  ];
  return (
    <section className="my-12">
      <div className="text-center mb-8">
        <div className="inline-flex items-center gap-1.5 text-green-500 text-[10px] font-bold uppercase tracking-[0.25em] mb-2">
          <Cpu size={12} /> How it works
        </div>
        <h2 className="text-2xl md:text-3xl font-extrabold">Three steps from raw asset to upload-ready file.</h2>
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

function PricingTeaser({ prices, freePlan, loggedIn, onSignIn }) {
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
        <p className="text-sm text-gray-500 dark:text-gray-400 mt-2">Credits power the AI tools — metadata, upscale and more. Browser tools stay free.</p>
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
                loggedIn ? (
                  <Link to="/tools/generator" className="w-full py-2.5 rounded-xl text-[11px] font-bold uppercase tracking-wider border border-gray-200 dark:border-gray-700 hover:border-green-500 hover:text-green-500 transition-all flex items-center justify-center gap-1.5">
                    Open workspace <ArrowRight size={11} />
                  </Link>
                ) : (
                  <button onClick={onSignIn} className="w-full py-2.5 rounded-xl text-[11px] font-bold uppercase tracking-wider border border-gray-200 dark:border-gray-700 hover:border-green-500 hover:text-green-500 transition-all">
                    Start free
                  </button>
                )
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

function ExtensionsStrip() {
  const exts = [
    { key: 'ai-metadata', name: 'CSV Tree - AI Metadata Generator', desc: 'Auto-fill titles, keywords and descriptions while you upload.', to: '/extensions/ai-metadata-generator' },
    { key: 'flow', name: 'Flow Image Automation', desc: 'Auto-generate and download images at scale on Google Flow.', to: '/extensions/flow-image-automation' },
    { key: 'photoroom', name: 'CSV Tree - Photoroom', desc: 'Background removal + batch upscaling inside Photoroom, credit-based.', to: '/photoroom' },
  ];
  return (
    <section className="my-14">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-8">
        <div>
          <div className="inline-flex items-center gap-1.5 text-green-500 text-[10px] font-bold uppercase tracking-[0.25em] mb-2">
            <Puzzle size={12} /> Extensions
          </div>
          <h2 className="text-2xl md:text-3xl font-extrabold tracking-tight">Extend beyond the browser</h2>
          <p className="text-sm text-gray-500 dark:text-gray-400 mt-2 max-w-2xl">
            Chrome extensions that plug straight into the microstock sites you already use.
          </p>
        </div>
        <Link to="/extensions" className="inline-flex items-center gap-2 text-xs font-bold text-green-600 dark:text-green-400 hover:underline shrink-0">
          Browse all extensions <ArrowRight size={11} />
        </Link>
      </div>
      <div className="grid sm:grid-cols-3 gap-4">
        {exts.map((e) => (
          <Link
            key={e.key}
            to={e.to}
            className="group rounded-2xl border border-gray-200 dark:border-gray-800 bg-white dark:bg-gray-900/50 p-5 hover-lift transition-all"
          >
            <div className="w-9 h-9 rounded-xl bg-purple-100 dark:bg-purple-900/30 text-purple-600 dark:text-purple-400 flex items-center justify-center mb-3">
              <Puzzle size={15} />
            </div>
            <h3 className="text-sm font-extrabold mb-1">{e.name}</h3>
            <p className="text-xs text-gray-500 dark:text-gray-400 leading-relaxed">{e.desc}</p>
          </Link>
        ))}
      </div>
    </section>
  );
}

function FAQ() {
  const items = [
    { q: 'What is CSV Tree?', a: 'A toolkit for microstock contributors. Generate metadata, reverse prompts from images, upscale, remove backgrounds, vectorize silhouettes, convert files, study trends — every step of the workflow under one login.' },
    { q: 'How does image-to-prompt work?', a: 'Drop any image in. A vision-capable AI model (Groq Llama vision, Gemini 2.0 Flash, GPT-4o Mini, Pixtral 12B or any model on OpenRouter) returns a detailed text prompt you can paste straight into Midjourney, DALL·E, Stable Diffusion or any other image generator.' },
    { q: 'Which tools cost credits?', a: 'The AI Metadata Generator and Image to Prompt mode draw from your credit balance per run. The upscaler AI engine is also credit-based. Everything else — browser upscaler, BG remover, vectorizer, converter, palette, ASCII, analyzer — is free.' },
    { q: 'Which AI providers are supported?', a: 'Groq (Llama 4 Scout vision), Google Gemini 2.0 Flash, OpenAI GPT-4o Mini, Mistral (Pixtral 12B) and OpenRouter. You can plug in your own keys in Settings.' },
    { q: 'How do I pay from Bangladesh?', a: 'Use bKash or Nagad "Send Money" — instructions appear on the credits page after you pick a plan.' },
    { q: 'Do unused credits expire?', a: 'No. Free credits never expire. Subscription credits roll over for up to 60–90 days depending on the plan.' },
    { q: 'Is anything uploaded to your servers?', a: 'AI metadata and image-to-prompt calls hit your selected provider; the upscaler sends your image to the open-source PixelBoost backend (kept in memory only, dropped after the response). BG remover, vectorizer, converter, palette and ASCII run entirely in your browser — those photos never leave the device.' },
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

function FinalCTA({ onSignIn, loggedIn, freeCredits = 50 }) {
  return (
    <section className="my-12">
      <div className="rounded-3xl border border-green-200 dark:border-green-900 bg-gradient-to-br from-green-50 to-white dark:from-green-900/20 dark:to-gray-900/30 p-8 md:p-12 text-center floating-dots animate-scale-in">
        <Globe2 size={28} className="mx-auto text-green-500 mb-3" />
        <h2 className="text-2xl md:text-3xl font-extrabold tracking-tight">Get your entire microstock toolkit in one tab.</h2>
        {loggedIn ? (
          <p className="text-sm text-gray-500 dark:text-gray-400 mt-2 max-w-xl mx-auto">
            You're signed in — your workspace is ready. Jump back in and ship your next batch.
          </p>
        ) : (
          <p className="text-sm text-gray-500 dark:text-gray-400 mt-2 max-w-xl mx-auto">Sign up free, get {freeCredits} credits, and ship your next batch tonight — metadata, upscaled assets, transparent cutouts, the lot.</p>
        )}
        {loggedIn ? (
          <Link
            to="/tools/generator"
            className="mt-5 inline-flex items-center gap-1.5 px-6 py-3 rounded-full bg-green-500 hover:bg-green-600 text-white text-xs font-bold uppercase tracking-wider transition-all"
          >
            Open your workspace <ArrowRight size={12} />
          </Link>
        ) : (
          <button
            onClick={onSignIn}
            className="mt-5 inline-flex items-center gap-1.5 px-6 py-3 rounded-full bg-green-500 hover:bg-green-600 text-white text-xs font-bold uppercase tracking-wider transition-all"
          >
            Create your account <ArrowRight size={12} />
          </button>
        )}
      </div>
    </section>
  );
}
