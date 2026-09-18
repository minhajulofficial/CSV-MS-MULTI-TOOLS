import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Sparkles, Zap, ArrowRight, Check, Play, Crown,
  Upload, Download, Wand2, ZoomIn, ImageMinus, LayoutGrid,
  Palette, Hash, FileSymlink, Puzzle, Globe, Plus,
  SquareStack, BadgeCheck, Dices, Layers, Users, Clock,
  TrendingUp, ExternalLink, MousePointerClick, Star,
} from 'lucide-react';
import { normalizeFreePlan, sortedPriceEntries } from '../utils/pricing';
import Topbar from '../components/Topbar';
import Footer from '../components/Footer';
import BannerSlider from '../components/BannerSlider';
import AdSlot from '../components/AdSlot';
import AnnouncementBanner from '../components/AnnouncementBanner';
import SiteMeta from '../components/SiteMeta';
import TutorialModal from '../components/popups/TutorialModal';
import { useSiteSettings } from '../contexts/SettingsContext';
import { useAuth } from '../contexts/AuthContext';
import { DEFAULT_TOOLS, getUpscalerLink } from '../services/userService';

export default function Landing() {
  const { settings } = useSiteSettings();
  const { currentUser } = useAuth();
  const [showTutorial, setShowTutorial] = useState(false);
  const loggedIn = !!currentUser;
  const brand = settings?.brand || {};
  const prices = settings?.prices || {};
  const freePlan = normalizeFreePlan(settings?.freePlan);

  const seoKeywords = [
    'AI metadata generator', 'image to prompt', 'reverse prompt from image',
    'microstock metadata', 'AdobeStock keywords', 'Shutterstock metadata',
    'Freepik metadata', 'Vecteezy keywords', 'image upscaler',
    'background remover', 'AI prompt generator',
    'PNG to JPG converter', 'image color palette', 'ASCII art generator',
    'stock photography tools', 'CSV Tree',
    'microstock chrome extensions', 'photoroom extension',
  ];
  const origin = typeof window !== 'undefined' ? window.location.origin : 'https://csvtree.pro.bd';
  const siteName = brand.name || 'CSV Tree';
  const siteDesc = brand.description ||
    'AI-powered toolkit for microstock contributors. Generate metadata, reverse prompts from images, upscale, remove backgrounds, craft AI prompts with guided Auto Engine, convert files, and study microstock trends — every step of the stock workflow in one workspace.';
  const upscalerLink = getUpscalerLink(settings);
  const toolList = [
    { name: 'AI Metadata Generator', path: '/tools/generator' },
    { name: 'Image to Prompt',       path: '/tools/generator?mode=img2prompt' },
    ...(upscalerLink.active ? [{ name: 'Image Upscaler', url: upscalerLink.url }] : []),
    { name: 'Background Remover',    path: '/tools/bg-remover' },
    { name: 'AI Prompt Generator',   path: '/tools/prompt-generator' },
    { name: 'File Converter',        path: '/tools/converter' },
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
        { q: 'What is CSV Tree?', a: 'CSV Tree is an AI-powered toolkit for microstock contributors. It bundles metadata generation, image-to-prompt reverse engineering, AI upscaling, background removal, guided AI prompt generation, file conversion, color palette extraction and ASCII art into a single workspace.' },
        { q: 'How does image-to-prompt work?', a: 'Upload any image and CSV Tree uses a vision-capable AI model to produce a descriptive text prompt you can paste into Midjourney, DALL·E, Stable Diffusion or any other image model.' },
        { q: 'Which microstock platforms are supported?', a: 'Metadata is optimized for AdobeStock, Shutterstock, Magnific (Freepik), Vecteezy, Depositphotos, 123RF, Dreamstime and a generic format that fits every other site.' },
        { q: 'Is CSV Tree free?', a: `Yes. Sign up gets you ${freePlan.credits} free credits to start. Background remover, converter, palette and ASCII are always free and run entirely in your browser.` },
      ].map(({ q, a }) => ({
        '@type': 'Question',
        name: q,
        acceptedAnswer: { '@type': 'Answer', text: a },
      })),
    },
  ];

  return (
    <div className="min-h-screen flex flex-col bg-[#f7faf8] dark:bg-[#0a1a0f] text-gray-900 dark:text-gray-100 transition-colors">
      <SiteMeta
        title={brand.tagline || 'All-in-one toolkit for microstock creators — metadata, image-to-prompt, upscaler & more'}
        description={siteDesc}
        keywords={seoKeywords}
        jsonLd={jsonLd}
      />

      <Topbar sidebarCollapsed={true} onToggleSidebar={() => {}} hideSidebarToggle />

      <main className="flex-1 pt-[56px]">
        <div className="max-w-6xl mx-auto px-4 w-full">
          <AnnouncementBanner />
          <Hero loggedIn={loggedIn} freeCredits={freePlan.credits} onDemo={() => setShowTutorial(true)} brand={brand} />
          <BannerSlider />
          <AdSlot slotId="landing-hero" />
          <ToolsGrid tools={settings?.tools} />
          <ExtensionsPanel />
          <HowItWorks />
          <CreatorStats />
          <DualFeatures />
          <AdSlot slotId="dashboard-mid" />
          <PricingSection prices={prices} freePlan={freePlan} loggedIn={loggedIn} />
          <AdSlot slotId="dashboard-bottom" />
          <FaqSection />
          <FinalCTA loggedIn={loggedIn} freeCredits={freePlan.credits} />
        </div>
        <Footer />
      </main>

      {showTutorial && <TutorialModal onClose={() => setShowTutorial(false)} />}
    </div>
  );
}

/* ---------------------------------- HERO ---------------------------------- */

function Hero({ loggedIn, freeCredits, onDemo, brand }) {
  const perks = ['25+ AI Tools', 'Batch Processing', 'Unlimited Possibilities', 'Built for Creators'];
  return (
    <section className="relative overflow-hidden rounded-3xl mt-4 mb-10 bg-gradient-to-br from-white via-green-50/60 to-blue-50/60 dark:from-gray-900 dark:via-green-950/30 dark:to-gray-900 border border-green-100 dark:border-gray-800">
      <div className="absolute -top-24 -right-24 w-96 h-96 rounded-full bg-green-200/40 dark:bg-green-900/20 blur-3xl" aria-hidden="true" />
      <div className="absolute -bottom-32 -left-16 w-96 h-96 rounded-full bg-blue-200/40 dark:bg-blue-900/10 blur-3xl" aria-hidden="true" />
      <div className="relative grid lg:grid-cols-2 gap-8 items-center p-6 md:p-10">
        {/* Left copy */}
        <div>
          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white dark:bg-gray-900 border border-green-200 dark:border-green-900 text-[10px] font-bold uppercase tracking-[0.18em] text-green-700 dark:text-green-300 shadow-sm mb-4">
            <Star size={11} className="text-green-500" /> #1 AI Toolkit for Microstock Creators
          </div>
          <h1 className="text-4xl md:text-5xl font-extrabold leading-[1.05] tracking-tight">
            Create. Optimize.<br />
            Upload. <span className="text-green-500">Earn More.</span>
          </h1>
          <p className="text-sm md:text-[15px] text-gray-500 dark:text-gray-400 leading-relaxed mt-4 max-w-lg">
            {brand.description || 'All-in-one AI powered toolkit to generate metadata, optimize files, remove backgrounds, upscale images and prepare your microstock assets — in seconds.'}
          </p>
          <div className="flex flex-wrap items-center gap-3 mt-6">
            {loggedIn ? (
              <Link to="/tools/generator" className="px-5 py-3 rounded-xl bg-green-500 hover:bg-green-600 text-white text-xs font-bold uppercase tracking-wider transition-all shadow-lg shadow-green-500/25 inline-flex items-center gap-1.5">
                Open Your Workspace <ArrowRight size={13} />
              </Link>
            ) : (
              <Link to="/signup" className="px-5 py-3 rounded-xl bg-green-500 hover:bg-green-600 text-white text-xs font-bold uppercase tracking-wider transition-all shadow-lg shadow-green-500/25 inline-flex items-center gap-1.5">
                Open Your Workspace <ArrowRight size={13} />
              </Link>
            )}
            <button onClick={onDemo} className="px-5 py-3 rounded-xl bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-700 hover:border-green-400 text-gray-700 dark:text-gray-200 text-xs font-bold uppercase tracking-wider transition-all inline-flex items-center gap-1.5">
              <span className="w-5 h-5 rounded-full bg-gray-900 dark:bg-white text-white dark:text-gray-900 flex items-center justify-center"><Play size={10} /></span> Watch Demo
            </button>
          </div>
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 mt-6">
            {perks.map((p) => (
              <span key={p} className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-gray-600 dark:text-gray-300">
                <span className="w-4 h-4 rounded-full bg-green-100 dark:bg-green-900/40 text-green-600 dark:text-green-400 flex items-center justify-center"><Check size={10} /></span> {p}
              </span>
            ))}
          </div>
          {!loggedIn && (
            <p className="text-[10px] text-gray-400 dark:text-gray-500 mt-3 uppercase tracking-wider">Get {freeCredits} free credits · No credit card required</p>
          )}
        </div>

        {/* Right visual — laptop mockup + floating cards */}
        <div className="relative mx-auto w-full max-w-md lg:max-w-none">
          <p className="text-right text-[11px] font-semibold italic text-green-600 dark:text-green-400 mb-1">Turn your images<br />into income!</p>
          <div className="relative rounded-2xl bg-gray-900 shadow-2xl overflow-hidden border border-gray-800">
            <div className="flex items-center gap-1.5 px-4 py-2.5 bg-gray-800">
              <span className="w-2.5 h-2.5 rounded-full bg-red-400" />
              <span className="w-2.5 h-2.5 rounded-full bg-amber-400" />
              <span className="w-2.5 h-2.5 rounded-full bg-green-400" />
              <span className="ml-2 text-[10px] font-bold text-gray-300 tracking-wider">◇ CSV TREE</span>
            </div>
            <div className="grid grid-cols-[110px_1fr] bg-white dark:bg-gray-900">
              <div className="bg-gray-50 dark:bg-gray-950 p-2.5 space-y-1 border-r border-gray-100 dark:border-gray-800">
                {['Dashboard', 'AI Tools', 'My Projects', 'Exports', 'Credits', 'Support'].map((n, i) => (
                  <div key={n} className={`px-2 py-1.5 rounded-lg text-[9px] font-semibold ${i === 1 ? 'bg-green-500 text-white' : 'text-gray-500 dark:text-gray-400'}`}>{n}</div>
                ))}
              </div>
              <div className="p-3">
                <p className="text-[11px] font-extrabold mb-0.5">Generate Metadata</p>
                <p className="text-[9px] text-gray-400 mb-2">Describe your image</p>
                <div className="rounded-lg border border-dashed border-gray-200 dark:border-gray-700 bg-gray-50 dark:bg-gray-950 h-16 flex items-center justify-center text-[9px] text-gray-400 mb-2">Drop image here or browse</div>
                <div className="h-1.5 rounded bg-gray-100 dark:bg-gray-800 mb-1" />
                <div className="h-1.5 rounded bg-gray-100 dark:bg-gray-800 w-2/3 mb-2" />
                <div className="rounded-lg bg-green-500 text-white text-[9px] font-bold text-center py-1.5">Generate</div>
              </div>
            </div>
          </div>
          {/* floating: faster workflow */}
          <div className="absolute -right-2 md:-right-4 top-16 rounded-xl bg-white dark:bg-gray-900 shadow-xl border border-gray-100 dark:border-gray-800 px-3 py-2 flex items-center gap-2">
            <span className="w-7 h-7 rounded-lg bg-amber-100 dark:bg-amber-900/30 text-amber-500 flex items-center justify-center"><Zap size={14} /></span>
            <div>
              <p className="text-[10px] font-extrabold leading-tight">Faster Workflow</p>
              <p className="text-[9px] text-gray-400 leading-tight">Higher Earnings</p>
            </div>
          </div>
          {/* floating: earnings */}
          <div className="absolute -right-1 md:-right-3 -bottom-5 rounded-xl bg-white dark:bg-gray-900 shadow-xl border border-gray-100 dark:border-gray-800 px-3 py-2.5 flex items-center gap-2.5">
            <div className="flex items-end gap-1 h-8">
              {[10, 16, 12, 22, 18, 28].map((h, i) => (
                <span key={i} style={{ height: h }} className={`w-1.5 rounded-sm ${i === 5 ? 'bg-green-500' : 'bg-green-200 dark:bg-green-900'}`} />
              ))}
            </div>
            <div>
              <p className="text-[9px] text-gray-400 flex items-center gap-1">Creators Earned <TrendingUp size={10} className="text-green-500" /></p>
              <p className="text-sm font-extrabold">$2,847 <span className="text-[9px] font-semibold text-gray-400">This Month</span></p>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

/* ------------------------------- TOOLS GRID ------------------------------- */

function ToolsGrid({ tools }) {
  const { settings } = useSiteSettings();
  const defs = [
    { key: 'generator', to: '/tools/generator', label: 'AI Metadata Generator', Icon: Sparkles, iconBg: 'bg-green-500', blurb: 'Generate titles, descriptions and keywords optimized for Adobe Stock, Shutterstock, Freepik and more.' },
    { key: 'stockBuilder', to: '/tools/stock-builder', label: 'Stock Image Builder', Icon: SquareStack, iconBg: 'bg-purple-500', blurb: 'Create multiple variations, bulk rename and prepare files for upload in one click.' },
    { key: 'img2prompt', cfgKey: 'generator', to: '/tools/generator?mode=img2prompt', label: 'Image to Prompt', Icon: Wand2, iconBg: 'bg-orange-500', blurb: 'Convert any image to detailed AI prompts for MidJourney, DALL-E, Flux and more.' },
    { key: 'upscaler', to: '/tools/upscaler', label: 'Image Upscaler', Icon: ZoomIn, iconBg: 'bg-blue-500', blurb: 'Enhance image quality up to 4x with AI while keeping details sharp and clean.' },
    { key: 'bgRemover', to: '/tools/bg-remover', label: 'Background Remover', Icon: ImageMinus, iconBg: 'bg-pink-500', blurb: 'Remove backgrounds in seconds with high accuracy. Perfect for PNG assets.' },
    { key: 'promptGenerator', to: '/tools/prompt-generator', label: 'AI Prompt Generator', Icon: Zap, iconBg: 'bg-indigo-500', blurb: 'Get creative prompts for concepts, scenes, styles and more.' },
    { key: 'converter', to: '/tools/converter', label: 'File Converter', Icon: FileSymlink, iconBg: 'bg-cyan-500', blurb: 'Convert, resize and optimize files (JPG, PNG, WebP, SVG, etc.).' },
    { key: 'bento', to: '/tools/bento', label: 'Batch Builder', Icon: LayoutGrid, iconBg: 'bg-orange-600', blurb: 'Process hundreds of images with the same settings.' },
    { key: 'palette', to: '/tools/palette', label: 'Color Palette', Icon: Palette, iconBg: 'bg-purple-600', blurb: 'Extract beautiful color palettes from your images.' },
    { key: 'ascii', to: '/tools/ascii', label: 'ASCII Vision', Icon: Hash, iconBg: 'bg-emerald-600', blurb: 'Turn images into stylized ASCII art. Perfect for creative projects.' },
    { key: 'aiLabelRemover', to: '/tools/ai-label-remover', label: 'AI Label Remover', Icon: BadgeCheck, iconBg: 'bg-sky-600', blurb: 'Remove text, logos or unwanted elements using AI in seconds.' },
    { key: 'halftoneStudio', to: '/tools/halftone-studio', label: 'Halftone Studio', Icon: Dices, iconBg: 'bg-rose-500', blurb: 'Create stunning halftone and vintage effects for your designs.' },
  ];

  const items = defs
    .map((t) => ({ ...t, cfg: { ...DEFAULT_TOOLS[t.cfgKey || t.key], ...((tools || {})[t.cfgKey || t.key] || {}) } }))
    .filter((t) => {
      if (t.key === 'upscaler') return getUpscalerLink(settings).active;
      return t.cfg.enabled !== false && t.cfg.accessLevel !== 'disabled';
    })
    .map((t) => (t.key === 'upscaler' ? { ...t, to: getUpscalerLink(settings).url, external: true } : t));

  if (!items.length) return null;

  return (
    <section className="my-12">
      <div className="text-center mb-7">
        <div className="inline-flex items-center gap-1.5 text-green-600 dark:text-green-400 text-[10px] font-bold uppercase tracking-[0.22em] mb-2">
          <Sparkles size={11} /> Powerful AI Tools
        </div>
        <h2 className="text-2xl md:text-[28px] font-extrabold tracking-tight">Everything you need, in one workspace.</h2>
        <p className="text-[13px] text-gray-500 dark:text-gray-400 max-w-2xl mx-auto mt-2 leading-relaxed">
          From idea to upload — CSV Tree gives you all the tools to create, optimize and manage your microstock assets faster than ever.
        </p>
      </div>
      <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
        {items.map(({ key, to, label, Icon, iconBg, blurb, external }) => {
          const inner = (
            <>
              <div className={`w-9 h-9 rounded-lg ${iconBg} text-white flex items-center justify-center shadow mb-3`}>
                <Icon size={16} />
              </div>
              <p className="text-[13px] font-extrabold tracking-tight mb-1">{label}</p>
              <p className="text-[11px] text-gray-500 dark:text-gray-400 leading-relaxed min-h-[48px]">{blurb}</p>
              <span className="mt-2 inline-flex items-center gap-1 text-[11px] font-bold text-green-600 dark:text-green-400 group-hover:gap-2 transition-all">
                Open Tool {external ? <ExternalLink size={11} /> : <ArrowRight size={11} />}
              </span>
            </>
          );
          const cls = 'group rounded-2xl border border-gray-100 dark:border-gray-800 bg-white dark:bg-gray-900 p-4 hover:shadow-lg hover:-translate-y-0.5 transition-all text-left';
          return external
            ? <a key={key} href={to} target="_blank" rel="noopener noreferrer" className={cls}>{inner}</a>
            : <Link key={key} to={to} className={cls}>{inner}</Link>;
        })}
      </div>
    </section>
  );
}

/* ------------------------------ EXTENSIONS PANEL ------------------------------ */

function ExtensionsPanel() {
  const exts = [
    { name: 'CSV Tree - AI Metadata', desc: 'Generate metadata directly from any website.', to: '/extensions', Icon: Globe, iconBg: 'bg-blue-500' },
    { name: 'Image Assistant', desc: 'Quick edit and download images in one click.', to: '/extensions', Icon: ImageMinus, iconBg: 'bg-sky-500' },
    { name: 'Photroom Extension', desc: 'Background remover & quick editing tools for creators.', to: '/photoroom', Icon: Puzzle, iconBg: 'bg-purple-600' },
  ];
  return (
    <section className="my-10 rounded-2xl bg-green-50/70 dark:bg-green-950/20 border border-green-100 dark:border-green-900/40 p-5 md:p-7">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 mb-5">
        <div className="flex items-start gap-3">
          <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-green-500 to-emerald-600 text-white flex items-center justify-center shadow shrink-0">
            <Puzzle size={18} />
          </div>
          <div>
            <p className="text-[10px] font-bold uppercase tracking-[0.22em] text-green-600 dark:text-green-400">Browser Extensions</p>
            <h2 className="text-xl font-extrabold tracking-tight">Extend beyond the browser</h2>
            <p className="text-xs text-gray-500 dark:text-gray-400 mt-1">Install our browser extensions to bring the power of CSV Tree to your daily workflow.</p>
          </div>
        </div>
        <Link to="/extensions" className="inline-flex items-center gap-1 text-xs font-bold text-green-600 dark:text-green-400 hover:underline shrink-0">
          View all extensions <ArrowRight size={12} />
        </Link>
      </div>
      <div className="grid sm:grid-cols-3 gap-3">
        {exts.map((e) => (
          <Link key={e.name} to={e.to} className="rounded-xl bg-white dark:bg-gray-900 border border-gray-100 dark:border-gray-800 p-4 hover:shadow transition-all">
            <div className={`w-8 h-8 rounded-lg ${e.iconBg} text-white flex items-center justify-center mb-2.5`}>
              <e.Icon size={15} />
            </div>
            <p className="text-[13px] font-extrabold">{e.name}</p>
            <p className="text-[11px] text-gray-500 dark:text-gray-400 mt-0.5">{e.desc}</p>
          </Link>
        ))}
      </div>
    </section>
  );
}

/* -------------------------------- HOW IT WORKS -------------------------------- */

function HowItWorks() {
  const steps = [
    { n: 1, Icon: Upload, title: 'Upload or Create', body: 'Upload your image or create with AI tools.' },
    { n: 2, Icon: Sparkles, title: 'Process with AI', body: 'Generate metadata, remove backgrounds, upscale and more.' },
    { n: 3, Icon: Download, title: 'Export & Upload', body: 'Download ready-to-upload files for any microstock platform.' },
  ];
  return (
    <section className="my-12">
      <div className="text-center mb-7">
        <div className="inline-flex items-center gap-1.5 text-green-600 dark:text-green-400 text-[10px] font-bold uppercase tracking-[0.22em] mb-2">
          <MousePointerClick size={11} /> How It Works
        </div>
        <h2 className="text-2xl md:text-[28px] font-extrabold tracking-tight">Three simple steps to upload-ready files.</h2>
        <p className="text-[13px] text-gray-500 dark:text-gray-400 mt-2">Go from a single image to optimized, keyword-rich files in seconds.</p>
      </div>
      <div className="grid md:grid-cols-3 gap-3">
        {steps.map((s) => (
          <div key={s.n} className="relative rounded-2xl border border-gray-100 dark:border-gray-800 bg-white dark:bg-gray-900 p-6 text-center">
            <span className="mx-auto w-9 h-9 rounded-full bg-green-500 text-white text-sm font-extrabold flex items-center justify-center shadow-lg shadow-green-500/25 mb-3">{s.n}</span>
            <s.Icon size={18} className="mx-auto text-green-500 mb-2" />
            <p className="text-sm font-extrabold">{s.title}</p>
            <p className="text-[11px] text-gray-500 dark:text-gray-400 mt-1 leading-relaxed">{s.body}</p>
          </div>
        ))}
      </div>
    </section>
  );
}

/* -------------------------------- CREATOR STATS -------------------------------- */

function CreatorStats() {
  const stats = [
    { Icon: Zap, value: '10x', label: 'Faster Workflow' },
    { Icon: Check, value: '98%', label: 'Time Saved' },
    { Icon: Users, value: '50K+', label: 'Happy Creators' },
    { Icon: TrendingUp, value: '$2.8M+', label: 'Creator Earnings' },
    { Icon: Clock, value: '24/7', label: 'Support' },
  ];
  return (
    <section className="my-12">
      <div className="text-center mb-6">
        <div className="inline-flex items-center gap-1.5 text-green-600 dark:text-green-400 text-[10px] font-bold uppercase tracking-[0.22em] mb-2">
          <Users size={11} /> Why Creators Choose CSV Tree
        </div>
        <h2 className="text-2xl md:text-[28px] font-extrabold tracking-tight">Built for real creators, real results.</h2>
      </div>
      <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
        {stats.map((s) => (
          <div key={s.label} className="rounded-2xl border border-gray-100 dark:border-gray-800 bg-white dark:bg-gray-900 p-5 text-center">
            <s.Icon size={16} className="mx-auto text-green-500 mb-2" />
            <p className="text-xl font-extrabold tracking-tight">{s.value}</p>
            <p className="text-[11px] text-gray-500 dark:text-gray-400 font-semibold">{s.label}</p>
          </div>
        ))}
      </div>
    </section>
  );
}

/* ------------------------------- DUAL FEATURES ------------------------------- */

function DualFeatures() {
  return (
    <section className="grid md:grid-cols-2 gap-4 my-10">
      <div className="rounded-2xl bg-green-50 dark:bg-green-950/25 border border-green-100 dark:border-green-900/40 p-6 overflow-hidden">
        <p className="text-[10px] font-bold uppercase tracking-[0.22em] text-green-600 dark:text-green-400 mb-2">◎ AI Powered</p>
        <h3 className="text-xl font-extrabold tracking-tight leading-snug">Ship microstock-ready metadata in seconds.</h3>
        <p className="text-xs text-gray-500 dark:text-gray-400 leading-relaxed mt-2 max-w-sm">
          Use our AI engine to generate perfect titles, descriptions and keywords for Shutterstock, Adobe Stock, Freepik and more.
        </p>
        <Link to="/tools/generator" className="mt-4 inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-green-500 hover:bg-green-600 text-white text-[11px] font-bold uppercase tracking-wider transition-all">
          Try Metadata Generator <ArrowRight size={12} />
        </Link>
        <div className="mt-5 rounded-xl bg-white dark:bg-gray-900 border border-green-100 dark:border-green-900/40 p-4 flex flex-wrap gap-1.5 max-w-sm">
          <span className="px-2.5 py-1 rounded-md bg-green-500 text-white text-[10px] font-bold">Boost</span>
          {['vector', 'business', 'modern', 'office', 'Minimalist', 'Illustrate'].map((t) => (
            <span key={t} className="px-2.5 py-1 rounded-md bg-gray-100 dark:bg-gray-800 text-[10px] font-semibold text-gray-600 dark:text-gray-300">{t}</span>
          ))}
        </div>
      </div>
      <div className="rounded-2xl bg-blue-50 dark:bg-blue-950/25 border border-blue-100 dark:border-blue-900/40 p-6 overflow-hidden">
        <p className="text-[10px] font-bold uppercase tracking-[0.22em] text-blue-500 mb-2">◎ Boost Quality</p>
        <h3 className="text-xl font-extrabold tracking-tight leading-snug">Enlarge 2x to 6x without losing quality.</h3>
        <p className="text-xs text-gray-500 dark:text-gray-400 leading-relaxed mt-2 max-w-sm">
          Transform low-resolution images into high-quality assets with AI upscaling.
        </p>
        <Link to="/tools/upscaler" className="mt-4 inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-blue-500 hover:bg-blue-600 text-white text-[11px] font-bold uppercase tracking-wider transition-all">
          Try Image Upscaler <ArrowRight size={12} />
        </Link>
        <div className="mt-5 rounded-xl bg-white dark:bg-gray-900 border border-blue-100 dark:border-blue-900/40 p-4 max-w-sm">
          <div className="grid grid-cols-2 gap-2">
            <div className="rounded-lg bg-gray-100 dark:bg-gray-800 h-28 flex flex-col items-center justify-center">
              <span className="text-4xl grayscale opacity-70">🦋</span>
              <span className="text-[9px] font-bold uppercase tracking-wider text-gray-400 mt-1">Before</span>
            </div>
            <div className="rounded-lg bg-gradient-to-br from-orange-100 to-amber-50 dark:from-orange-950 dark:to-amber-950 h-28 flex flex-col items-center justify-center relative overflow-hidden">
              <span className="absolute top-1 right-1 px-1.5 py-0.5 rounded bg-green-500 text-white text-[8px] font-bold">AI</span>
              <span className="text-4xl">🦋</span>
              <span className="text-[9px] font-bold uppercase tracking-wider text-gray-400 mt-1">After</span>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

/* ---------------------------------- PRICING ---------------------------------- */

function PricingSection({ prices, freePlan, loggedIn }) {
  const [cycle, setCycle] = useState('monthly');
  const paidTiers = sortedPriceEntries(prices).map(([id, plan]) => ({
    id, name: plan.name, price: Number(plan.price) || 0, credits: plan.credits,
    highlight: plan.highlight, icon: plan.icon, features: Array.isArray(plan.features) ? plan.features.slice(0, 5) : [],
  }));
  let tiers = [
    { id: 'free', name: freePlan?.name || 'Free', price: 0, credits: freePlan?.credits || 50, features: Array.isArray(freePlan?.features) ? freePlan.features.slice(0, 5) : ['Limited AI credits', 'Access to basic tools', 'Standard processing speed', 'Community support'] },
    ...paidTiers,
  ];
  // Fallback to the reference 3-tier layout when admin has no paid tiers yet.
  if (!paidTiers.length) {
    tiers = [
      { id: 'free', name: 'Free', price: 0, credits: 'Limited', features: ['Limited AI credits', 'Access to basic tools', 'Standard processing speed', 'Community support'] },
      { id: 'pro', name: 'Pro', price: 9, credits: '5,000', highlight: true, features: ['5,000 AI credits/month', 'Access to all tools', 'Faster processing', 'Priority support', 'Commercial use allowed'] },
      { id: 'plus', name: 'Plus', price: 29, credits: '25,000', features: ['25,000 AI credits/month', 'Advanced batch processing', 'Early access to new features', 'Priority support', 'Commercial use allowed'] },
    ];
  }
  const shown = tiers.slice(0, 3).map((t) => {
    if (t.id === 'free' || cycle === 'monthly') return { ...t, displayPrice: t.price, suffix: t.price > 0 ? '/month' : '/month' };
    const discounted = Math.round(Number(t.price) * 0.8 * 100) / 100;
    return { ...t, displayPrice: discounted, suffix: '/month' };
  });

  return (
    <section className="my-12">
      <div className="text-center mb-6">
        <div className="inline-flex items-center gap-1.5 text-green-600 dark:text-green-400 text-[10px] font-bold uppercase tracking-[0.22em] mb-2">
          <Crown size={11} /> Simple Pricing
        </div>
        <h2 className="text-2xl md:text-[28px] font-extrabold tracking-tight">Choose a plan that works for you.</h2>
        <p className="text-[13px] text-gray-500 dark:text-gray-400 mt-2">Start free and upgrade anytime. No hidden fees.</p>
        <div className="mt-4 inline-flex rounded-full bg-gray-100 dark:bg-gray-800 p-1">
          {['monthly', 'yearly'].map((c) => (
            <button key={c} onClick={() => setCycle(c)}
              className={`px-4 py-1.5 rounded-full text-[11px] font-bold uppercase tracking-wider transition-all ${cycle === c ? 'bg-green-500 text-white shadow' : 'text-gray-500 dark:text-gray-400'}`}>
              {c === 'monthly' ? 'Monthly' : 'Yearly 20% Off'}
            </button>
          ))}
        </div>
      </div>
      <div className="grid md:grid-cols-3 gap-4 max-w-4xl mx-auto">
        {shown.map((tier) => {
          const isHi = !!tier.highlight;
          return (
            <div key={tier.id} className={`relative rounded-2xl p-5 border bg-white dark:bg-gray-900 flex flex-col ${isHi ? 'border-green-500 shadow-xl shadow-green-500/10' : 'border-gray-100 dark:border-gray-800'}`}>
              {isHi && (
                <div className="absolute -top-3 left-1/2 -translate-x-1/2 px-3 py-1 rounded-full bg-green-500 text-white text-[9px] font-bold uppercase tracking-wider whitespace-nowrap">
                  Most Popular
                </div>
              )}
              <p className="text-xs font-bold text-gray-700 dark:text-gray-200 flex items-center gap-1.5"><span className="w-4 h-4 rounded-full bg-blue-100 dark:bg-blue-900/40 text-blue-500 flex items-center justify-center text-[9px]">◉</span> {tier.name}</p>
              <div className="mt-1.5 mb-3">
                <span className="text-3xl font-extrabold">${tier.displayPrice}</span>
                <span className="text-xs text-gray-400"> {tier.suffix}</span>
                {cycle === 'yearly' && tier.price > 0 && <p className="text-[10px] text-green-600 font-semibold">billed yearly</p>}
              </div>
              <ul className="space-y-1.5 mb-5 flex-1">
                {(tier.id !== 'free' && typeof tier.credits !== 'string' ? [`${Number(tier.credits || 0).toLocaleString()} AI credits${tier.id === 'free' ? '' : '/month'}`] : []).concat(tier.features).map((f) => (
                  <li key={f} className="flex items-start gap-1.5 text-[11px] text-gray-600 dark:text-gray-300">
                    <Check size={12} className="text-green-500 flex-shrink-0 mt-0.5" />
                    <span>{f}</span>
                  </li>
                ))}
              </ul>
              {tier.id === 'free' ? (
                loggedIn ? (
                  <Link to="/tools/generator" className="w-full py-2.5 rounded-xl text-[11px] font-bold uppercase tracking-wider border border-gray-200 dark:border-gray-700 hover:border-green-500 hover:text-green-500 transition-all flex items-center justify-center gap-1.5">Get Started</Link>
                ) : (
                  <Link to="/signup" className="w-full py-2.5 rounded-xl text-[11px] font-bold uppercase tracking-wider border border-gray-200 dark:border-gray-700 hover:border-green-500 hover:text-green-500 transition-all flex items-center justify-center gap-1.5">Get Started</Link>
                )
              ) : (
                <Link to="/pricing" className={`w-full py-2.5 rounded-xl text-[11px] font-bold uppercase tracking-wider transition-all flex items-center justify-center gap-1.5 ${isHi ? 'bg-green-500 hover:bg-green-600 text-white' : 'border border-gray-200 dark:border-gray-700 hover:border-green-500 hover:text-green-500'}`}>
                  Upgrade to {tier.name} <ArrowRight size={11} />
                </Link>
              )}
            </div>
          );
        })}
      </div>
    </section>
  );
}

/* ------------------------------------ FAQ ------------------------------------ */

function FaqSection() {
  const [open, setOpen] = useState(null);
  const items = [
    { q: 'What is CSV Tree?', a: 'CSV Tree is an AI-powered toolkit for microstock contributors — metadata, upscaling, background removal, prompts, conversion and more in one workspace.' },
    { q: 'Which stock sites are supported?', a: 'AdobeStock, Shutterstock, Freepik (Magnific), Vecteezy, Depositphotos, 123RF, Dreamstime and a General format for everything else.' },
    { q: 'Do I need design skills?', a: 'No. Pick a tool, drop your file, and follow the guided steps. Every tool is built for non-designers.' },
    { q: 'Is my data safe?', a: 'Browser tools never upload your files. AI calls go to your selected provider; upscales run on our open-source backend and are dropped after processing.' },
    { q: 'Can I use it for commercial projects?', a: 'Yes — paid plans include commercial use. Always check the license of the stock site you upload to.' },
    { q: 'How does the AI metadata generator work?', a: 'Upload images, pick a platform, and the AI writes optimized titles, descriptions and 40+ keywords you can export as CSV.' },
    { q: 'How many images can I process at once?', a: 'Up to 100 files per batch in the generator, 20 in BG remover and 30 in converter — with ZIP download.' },
    { q: 'Do you offer refunds?', a: 'Yes, within 7 days of purchase if credits are unused. Contact support and we will sort it out.' },
    { q: 'Can I upgrade or downgrade later?', a: 'Anytime. Upgrades apply instantly; downgrades take effect at the next billing cycle.' },
    { q: 'Still have a question?', a: 'Reach us via the Support page or the chatbot on the bottom-right — we reply within 24 hours.' },
  ];
  return (
    <section className="my-12">
      <div className="text-center mb-6">
        <div className="inline-flex items-center gap-1.5 text-green-600 dark:text-green-400 text-[10px] font-bold uppercase tracking-[0.22em] mb-2">
          <Layers size={11} /> Frequently Asked Questions
        </div>
        <h2 className="text-2xl md:text-[28px] font-extrabold tracking-tight">Got questions? We&apos;ve got answers.</h2>
      </div>
      <div className="grid md:grid-cols-2 gap-2.5 max-w-4xl mx-auto">
        {items.map((it, i) => {
          const isOpen = open === i;
          return (
            <button key={it.q} onClick={() => setOpen(isOpen ? null : i)}
              className={`text-left rounded-xl border px-4 py-3 transition-all ${isOpen ? 'border-green-400 bg-white dark:bg-gray-900 shadow' : 'border-gray-100 dark:border-gray-800 bg-white dark:bg-gray-900/60 hover:border-green-300'}`}>
              <span className="flex items-center justify-between gap-2">
                <span className="text-[12px] font-bold">{it.q}</span>
                <span className={`w-5 h-5 rounded-full flex items-center justify-center shrink-0 ${isOpen ? 'bg-green-500 text-white' : 'bg-gray-100 dark:bg-gray-800 text-gray-500'}`}>
                  <Plus size={12} className={`transition-transform ${isOpen ? 'rotate-45' : ''}`} />
                </span>
              </span>
              {isOpen && <span className="block text-[11px] text-gray-500 dark:text-gray-400 leading-relaxed mt-1.5">{it.a}</span>}
            </button>
          );
        })}
      </div>
    </section>
  );
}

/* --------------------------------- FINAL CTA --------------------------------- */

function FinalCTA({ loggedIn, freeCredits = 50 }) {
  return (
    <section className="my-10">
      <div className="relative rounded-3xl overflow-hidden bg-gradient-to-r from-emerald-900 via-emerald-800 to-green-600 p-8 md:p-10 text-white">
        <div className="absolute -right-10 -top-10 w-56 h-56 rounded-full bg-white/10" aria-hidden="true" />
        <div className="absolute right-24 -bottom-16 w-64 h-64 rounded-full bg-black/10" aria-hidden="true" />
        <div className="relative flex flex-col md:flex-row md:items-center justify-between gap-5">
          <div>
            <p className="text-[10px] font-bold uppercase tracking-[0.22em] text-green-200 mb-2">◎ Ready to create more?</p>
            <h2 className="text-2xl md:text-[26px] font-extrabold tracking-tight leading-tight">Get your entire microstock toolkit in one tab.</h2>
            <p className="text-[13px] text-green-100/80 mt-1.5">
              {loggedIn ? 'You are signed in — your workspace is ready. Jump back in and ship your next batch.' : `Join thousands of creators and start saving time today.`}
            </p>
          </div>
          <div className="shrink-0 text-center md:text-right">
            {loggedIn ? (
              <Link to="/tools/generator" className="inline-flex items-center gap-1.5 px-5 py-3 rounded-xl bg-white text-emerald-900 text-xs font-bold uppercase tracking-wider hover:bg-green-50 transition-all">
                Open Your Workspace <ArrowRight size={13} />
              </Link>
            ) : (
              <Link to="/signup" className="inline-flex items-center gap-1.5 px-5 py-3 rounded-xl bg-white text-emerald-900 text-xs font-bold uppercase tracking-wider hover:bg-green-50 transition-all">
                Open Your Workspace <ArrowRight size={13} />
              </Link>
            )}
            {!loggedIn && <p className="text-[10px] text-green-100/70 mt-2">Get {freeCredits} free credits · No credit card required!</p>}
          </div>
        </div>
      </div>
    </section>
  );
}
