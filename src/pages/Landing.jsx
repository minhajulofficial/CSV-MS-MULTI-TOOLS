import React, { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  Sparkles, Zap, ArrowRight, Check, Play,
  Upload, Download, Wand2, ZoomIn, ImageMinus, LayoutGrid,
  Palette, Hash, FileSymlink, Puzzle, Globe, Plus,
  SquareStack, BadgeCheck, Dices, Layers, Users, Clock,
  TrendingUp, ExternalLink, MousePointerClick, Star,
  Shapes, PenTool, Grid3x3, FileImage, Crown, RefreshCw, Search,
} from 'lucide-react';
import { normalizeFreePlan, buildPricingTiers } from '../utils/pricing';
import PricingSection from '../components/PricingSection';
import Topbar from '../components/Topbar';
import Footer from '../components/Footer';
import BannerSlider from '../components/BannerSlider';
import AiVideoShowcase from '../components/landing/AiVideoShowcase';
import AdSlot from '../components/AdSlot';
import AnnouncementBanner from '../components/AnnouncementBanner';
import SiteMeta from '../components/SiteMeta';
import TutorialModal from '../components/popups/TutorialModal';
import { useSiteSettings } from '../contexts/SettingsContext';
import { useAuth } from '../contexts/AuthContext';
import { DEFAULT_TOOLS, isAdmin, getToolOrder, getToolSection, NAV_GROUPS } from '../services/userService';

// Real Stock Builder engines, lazy-loaded so they never slow the first
// paint. Each builder returns { svg } and takes ~1–7 ms at 600px.
const ART = {
  occasion: { label: 'Occasion Studio', hash: 'seasonal', load: () => import('../tools/stock/occasionEngine').then((m) => m.buildOccasion) },
  texture: { label: 'Texture Studio', hash: 'texture', load: () => import('../tools/stock/textureEngine').then((m) => m.buildTexture) },
  pattern: { label: 'Pattern Studio', hash: 'patternpro', load: () => import('../tools/stock/patternStudioEngine').then((m) => m.buildPatternStudio) },
  scene: { label: 'Scene Illustration', hash: 'scenes', load: () => import('../tools/stock/sceneEngine').then((m) => m.buildScene) },
  elements: { label: 'Elements Studio', hash: 'elements', load: () => import('../tools/stock/elementsStudioEngine').then((m) => m.buildElements) },
  mesh: { label: 'Mesh Gradient', hash: 'mesh', load: () => import('../tools/stock/meshGradientEngine').then((m) => m.buildMeshGradient) },
  neon: { label: 'Neon Background', hash: 'neon', load: () => import('../tools/stock/neonEngine').then((m) => m.buildNeon) },
  lowpoly: { label: 'Low Poly', hash: 'lowpoly', load: () => import('../tools/stock/moreEngines').then((m) => m.buildLowPoly) },
};

function useLiveArt(ids, size = 600) {
  const [tiles, setTiles] = useState([]);
  const [busy, setBusy] = useState(false);
  const key = ids.join(',');
  const make = useCallback(async () => {
    setBusy(true);
    const list = key.split(',');
    try {
      const builders = await Promise.all(list.map((id) => ART[id].load()));
      setTiles(builders.map((build, i) => {
        const art = ART[list[i]];
        try {
          const seed = Math.floor(Math.random() * 2147483646) + 1;
          const out = build({ width: size, height: size, seed });
          return { id: list[i], ...art, url: `data:image/svg+xml;charset=utf-8,${encodeURIComponent(out.svg)}` };
        } catch {
          return { id: list[i], ...art, url: null };
        }
      }));
    } catch {
      setTiles([]);
    }
    setBusy(false);
  }, [key, size]);
  useEffect(() => { make(); }, [make]);
  return { tiles, busy, make };
}

function ArtTile({ tile, label, className = '' }) {
  return tile?.url
    ? <img src={tile.url} alt={`${label} — generated live`} loading="lazy" className={`w-full h-full object-cover ${className}`} />
    : <div className={`w-full h-full animate-pulse bg-gray-200 dark:bg-gray-800 ${className}`} />;
}

export default function Landing() {
  const { settings } = useSiteSettings();
  const { currentUser, userDoc } = useAuth();
  const navigate = useNavigate();
  const [showTutorial, setShowTutorial] = useState(false);
  const loggedIn = !!currentUser;
  // Same viewer context as Pricing.jsx (PLAN14 fix 1): the landing tier
  // list + CTA labels must match /pricing for the same signed-in viewer
  // (students/admins see the Student tier; the own plan reads "Current plan").
  const userPlan = currentUser ? (userDoc?.plan || 'free').toLowerCase() : null;
  const isStudent = (userDoc?.category || '').toLowerCase() === 'student';
  const isAdminUser = isAdmin(currentUser);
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
    'microstock chrome extensions', 'image to vector', 'vectorizer',
    'icon generator', 'seamless pattern generator', 'texture generator',
    'AI cartoon video maker', 'Bangla cartoon story video', 'AI story video generator', 'reels maker', 'shorts video maker', 'bangla AI voice',
  ];
  const origin = typeof window !== 'undefined' ? window.location.origin : 'https://csvtree.pro.bd';
  const siteName = brand.name || 'CSV Tree';
  const siteDesc = brand.description ||
    'AI-powered toolkit for microstock contributors. Generate metadata, build stock art in 33 studios, vectorize images, create icon sets, upscale, remove backgrounds, craft AI prompts, convert files and study microstock trends — every step of the stock workflow in one workspace.';
  const toolList = [
    { name: 'AI Metadata Generator', path: '/tools/generator' },
    { name: 'Image to Prompt',       path: '/tools/generator?mode=img2prompt' },
    { name: 'Image Upscaler',        path: '/tools/upscaler' },
    { name: 'Background Remover',    path: '/tools/bg-remover' },
    { name: 'AI Prompt Generator',   path: '/tools/prompt-generator' },
    { name: 'File Converter',        path: '/tools/converter' },
    { name: 'Color Palette',         path: '/tools/palette' },
    { name: 'ASCII Vision',          path: '/tools/ascii' },
    { name: 'Stock Image Builder',   path: '/tools/stock-builder' },
    { name: 'Vectorizer Pro',        path: '/tools/vectorizer-pro' },
    { name: 'Icon Builder Pro',      path: '/tools/icon-builder' },
    { name: 'Magic Layer Pro',       path: '/tools/svg-vectorizer' },
    { name: 'AI/EPS to JPG',         path: '/tools/eps-to-jpg' },
    { name: 'Dither Studio',         path: '/tools/dither-studio' },
    { name: 'Halftone Studio',       path: '/tools/halftone-studio' },
    { name: 'Adobe Stock Tracker',   path: '/tools/adobe-tracker' },
    { name: 'Cartoon Story Maker (AI)', path: '/tools/cartoon-story' },
    { name: 'Video Maker',           path: '/tools/video-maker' },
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
        { q: 'What is CSV Tree?', a: 'CSV Tree is an AI-powered toolkit for microstock contributors. It bundles metadata generation, image-to-prompt, a 33-studio Stock Image Builder, Vectorizer Pro, Icon Builder Pro, AI upscaling, background removal, guided AI prompt generation, file conversion and research tools into a single workspace.' },
        { q: 'How does image-to-prompt work?', a: 'Upload any image and CSV Tree uses a vision-capable AI model to produce a descriptive text prompt you can paste into Midjourney, DALL·E, Stable Diffusion or any other image model.' },
        { q: 'Which microstock platforms are supported?', a: 'Metadata is optimized for AdobeStock, Shutterstock, Magnific (Freepik), Vecteezy, Depositphotos, 123RF, Dreamstime and a generic format that fits every other site.' },
        { q: 'Can CSV Tree make AI cartoon story videos?', a: 'Yes. Cartoon Story Maker turns a one-line idea into a full 2D Bangla cartoon video: AI writes the story, designs the characters and voices every line, then you export an MP4 for YouTube or Shorts. You can also use your own script, SRT and voice-over.' },
        { q: 'Is CSV Tree free?', a: `Yes. Sign up gets you ${freePlan.credits} free credits to start. Background remover, converter, palette and ASCII are always free and run entirely in your browser.` },
      ].map(({ q, a }) => ({
        '@type': 'Question',
        name: q,
        acceptedAnswer: { '@type': 'Answer', text: a },
      })),
    },
  ];

  return (
    // Home has no sidebar (top-nav only, as before the redesign) — the
    // sidebar lives on tool / app / admin pages.
    <div className="min-h-screen flex flex-col bg-th-tint dark:bg-[#0a1a0f] text-gray-900 dark:text-gray-100 transition-colors">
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
          <AiVideoShowcase />
          <BannerSlider />
          <AdSlot slotId="landing-hero" />
          <ToolsGrid settings={settings} />
          <LiveGallery />
          <PlatformStrip />
          <ExtensionsPanel />
          <HowItWorks />
          <CreatorStats />
          <DualFeatures />
          <DualFeaturesNew />
          <AdSlot slotId="dashboard-mid" />
          <PricingSection
            tiers={buildPricingTiers({ prices, freePlan: settings?.freePlan, isStudent, isAdmin: isAdminUser, currentPlanId: userPlan, loggedIn })}
            currentPlanId={userPlan}
            onSelect={(planId) => {
              if (planId === 'free') navigate(loggedIn ? '/tools/generator' : '/signup');
              else navigate('/pricing');
            }}
            headingTag="h2"
            showCta={false}
            loggedIn={loggedIn}
            freeCredits={freePlan.credits}
          />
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

const HERO_ART = ['scene', 'pattern', 'occasion', 'mesh'];

function Hero({ loggedIn, freeCredits, onDemo, brand }) {
  const heroArt = useLiveArt(HERO_ART, 400);
  const perks = ['25+ AI Tools', 'AI Video Studio', '33 Stock Studios', 'Batch Processing', '4MP+ Exports'];
  return (
    <section className="relative overflow-hidden rounded-3xl mt-4 mb-10 bg-gradient-to-br from-white via-th-tint to-th-soft dark:from-gray-900 dark:via-green-950/30 dark:to-gray-900 border border-gray-100 dark:border-gray-800">
      <div className="absolute -top-24 -right-24 w-96 h-96 rounded-full bg-th-soft blur-3xl" aria-hidden="true" />
      <div className="absolute -bottom-32 -left-16 w-96 h-96 rounded-full bg-th-primary-light opacity-40 blur-3xl" aria-hidden="true" />
      <div className="relative grid lg:grid-cols-2 gap-8 items-center p-6 md:p-10">
        {/* Left copy */}
        <div>
          <div className="flex flex-wrap items-center gap-2 mb-4">
            <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white dark:bg-gray-900 border border-th-soft dark:border-green-900 text-[10px] font-bold uppercase tracking-[0.18em] text-th-primary-dark dark:text-th-primary-light shadow-sm">
              <Star size={11} className="text-th-primary" /> #1 AI Toolkit for Microstock Creators
            </div>
            <Link to="/tools/cartoon-story" className="inline-flex items-center gap-1.5 pl-1 pr-2.5 py-1 rounded-full bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-700 hover:border-th-primary text-[10px] font-bold text-gray-600 dark:text-gray-300 shadow-sm transition-colors">
              <span className="px-1.5 py-0.5 rounded-full bg-th-primary text-white text-[9px] uppercase tracking-wider">New</span> AI Cartoon Story Maker · Video Maker <ArrowRight size={10} />
            </Link>
          </div>
          <h1 className="text-4xl md:text-5xl font-extrabold leading-[1.05] tracking-tight">
            Create. Optimize.<br />
            Upload. <span className="text-th-primary">Earn More.</span>
          </h1>
          <p className="text-sm md:text-[15px] text-gray-500 dark:text-gray-400 leading-relaxed mt-4 max-w-lg">
            {brand.description || 'All-in-one AI powered toolkit to build stock art, vectorize, create icon sets, generate metadata, remove backgrounds, upscale images and prepare your microstock assets — in seconds.'}
          </p>
          <div className="flex flex-wrap items-center gap-3 mt-6">
            {loggedIn ? (
              <Link to="/tools/generator" className="px-5 py-3 rounded-xl bg-th-primary hover:bg-th-primary-dark text-white text-xs font-bold uppercase tracking-wider transition-all shadow-lg inline-flex items-center gap-1.5">
                Open Your Workspace <ArrowRight size={13} />
              </Link>
            ) : (
              <Link to="/signup" className="px-5 py-3 rounded-xl bg-th-primary hover:bg-th-primary-dark text-white text-xs font-bold uppercase tracking-wider transition-all shadow-lg inline-flex items-center gap-1.5">
                Open Your Workspace <ArrowRight size={13} />
              </Link>
            )}
            <button onClick={onDemo} className="px-5 py-3 rounded-xl bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-700 hover:border-th-primary text-gray-700 dark:text-gray-200 text-xs font-bold uppercase tracking-wider transition-all inline-flex items-center gap-1.5">
              <span className="w-5 h-5 rounded-full bg-gray-900 dark:bg-white text-white dark:text-gray-900 flex items-center justify-center"><Play size={10} /></span> Watch Demo
            </button>
          </div>
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 mt-6">
            {perks.map((p) => (
              <span key={p} className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-gray-600 dark:text-gray-300">
                <span className="w-4 h-4 rounded-full bg-th-soft text-th-primary dark:bg-green-900/40 dark:text-green-400 flex items-center justify-center"><Check size={10} /></span> {p}
              </span>
            ))}
          </div>
          {!loggedIn && (
            <p className="text-[10px] text-gray-400 dark:text-gray-500 mt-3 uppercase tracking-wider">Get {freeCredits} free credits · No credit card required</p>
          )}
        </div>

        {/* Right visual — laptop mockup + floating cards */}
        <div className="relative mx-auto w-full max-w-md lg:max-w-none">
          <p className="text-right text-[11px] font-semibold italic text-th-primary dark:text-green-400 mb-1">Turn your images<br />into income!</p>
          <div className="relative rounded-2xl bg-gray-900 shadow-2xl overflow-hidden border border-gray-800">
            <div className="flex items-center gap-1.5 px-4 py-2.5 bg-gray-800">
              <span className="w-2.5 h-2.5 rounded-full bg-red-400" />
              <span className="w-2.5 h-2.5 rounded-full bg-amber-400" />
              <span className="w-2.5 h-2.5 rounded-full bg-green-400" />
              <span className="ml-2 text-[10px] font-bold text-gray-300 tracking-wider">◇ CSV TREE</span>
            </div>
            <div className="grid grid-cols-[110px_1fr] bg-white dark:bg-gray-900">
              <div className="bg-gray-50 dark:bg-gray-950 p-2.5 space-y-1 border-r border-gray-100 dark:border-gray-800">
                {['Main Tools', 'Stock Builder', 'AI Tools', 'Design Studio', 'Convert & Clean', 'Research'].map((n, i) => (
                  <div key={n} className={`px-2 py-1.5 rounded-lg text-[9px] font-semibold ${i === 1 ? 'bg-th-primary text-white' : 'text-gray-500 dark:text-gray-400'}`}>{n}</div>
                ))}
              </div>
              <div className="p-3">
                <div className="flex items-center justify-between mb-2">
                  <div>
                    <p className="text-[11px] font-extrabold leading-tight">Stock Image Builder</p>
                    <p className="text-[9px] text-gray-400">33 studios · 4MP+ export</p>
                  </div>
                  <button onClick={heroArt.make} disabled={heroArt.busy} title="Generate new images"
                    className="inline-flex items-center gap-1 px-2 py-1 rounded-md bg-th-primary hover:bg-th-primary-dark text-white text-[9px] font-bold disabled:opacity-60">
                    <RefreshCw size={9} className={heroArt.busy ? 'animate-spin' : ''} /> Generate
                  </button>
                </div>
                <div className="grid grid-cols-2 gap-1.5">
                  {HERO_ART.map((id, i) => (
                    <div key={id} className="relative aspect-square rounded-md overflow-hidden bg-gray-100 dark:bg-gray-800">
                      <ArtTile tile={heroArt.tiles[i]} label={ART[id].label} />
                      <span className="absolute left-1 bottom-1 px-1 py-0.5 rounded bg-black/55 text-white text-[7px] font-bold">{ART[id].label}</span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
          {/* floating: faster workflow */}
          <div className="absolute -right-2 md:-right-4 top-16 rounded-xl bg-white dark:bg-gray-900 shadow-xl border border-gray-100 dark:border-gray-800 px-3 py-2 flex items-center gap-2">
            <span className="w-7 h-7 rounded-lg bg-amber-100 dark:bg-amber-900/30 text-amber-500 flex items-center justify-center"><Zap size={14} /></span>
            <div>
              <p className="text-[10px] font-extrabold leading-tight">New Every Click</p>
              <p className="text-[9px] text-gray-400 leading-tight">Never the same image twice</p>
            </div>
          </div>
          {/* floating: earnings */}
          <div className="absolute -right-1 md:-right-3 -bottom-5 rounded-xl bg-white dark:bg-gray-900 shadow-xl border border-gray-100 dark:border-gray-800 px-3 py-2.5 flex items-center gap-2.5">
            <div className="flex items-end gap-1 h-8">
              {[10, 16, 12, 22, 18, 28].map((h, i) => (
                <span key={i} style={{ height: h }} className={`w-1.5 rounded-sm ${i === 5 ? 'bg-th-primary' : 'bg-th-soft dark:bg-green-900'}`} />
              ))}
            </div>
            <div>
              <p className="text-[9px] text-gray-400 flex items-center gap-1">Creators Earned <TrendingUp size={10} className="text-th-primary" /></p>
              <p className="text-sm font-extrabold">$2,847 <span className="text-[9px] font-semibold text-gray-400">This Month</span></p>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

/* ------------------------------- TOOLS GRID ------------------------------- */

function ToolsGrid({ settings }) {
  const tools = settings?.tools;
  const [tab, setTab] = useState('all');
  const [q, setQ] = useState('');
  const defs = [
    { key: 'generator', to: '/tools/generator', label: 'AI Metadata Generator', Icon: Sparkles, blurb: 'Generate titles, descriptions and keywords optimized for Adobe Stock, Shutterstock, Freepik and more.' },
    { key: 'stockBuilder', to: '/tools/stock-builder', label: 'Stock Image Builder', Icon: SquareStack, blurb: '33 studios — textures, patterns, occasions, scenes and more. Every image is new, exported at 4MP+.', isNew: true },
    { key: 'vectorizerPro', to: '/tools/vectorizer-pro', label: 'Vectorizer Pro', Icon: Shapes, blurb: 'Smooth, true vectors — silhouette, one-colour, full colour and gradients. Single or batch HQ.', isNew: true },
    { key: 'iconBuilder', to: '/tools/icon-builder', label: 'Icon Builder Pro', Icon: Star, blurb: 'Whole icon sets in one click, with Expand Strokes for stock-ready line icons.', isNew: true },
    { key: 'img2prompt', cfgKey: 'generator', to: '/tools/generator?mode=img2prompt', label: 'Image to Prompt', Icon: Wand2, blurb: 'Convert any image to detailed AI prompts for MidJourney, DALL-E, Flux and more.' },
    { key: 'upscaler', to: '/tools/upscaler', label: 'Image Upscaler', Icon: ZoomIn, blurb: 'Upscale photos 2×–6× with real AI x4 detail — runs on your GPU when it can.' },
    { key: 'bgRemover', to: '/tools/bg-remover', label: 'Background Remover', Icon: ImageMinus, blurb: 'HD edges with no colour fringe, plus a Pro HD model for hair and fur.' },
    { key: 'promptGenerator', to: '/tools/prompt-generator', label: 'AI Prompt Generator', Icon: Zap, blurb: 'Get creative prompts for concepts, scenes, styles and more.' },
    { key: 'svgVectorizer', to: '/tools/svg-vectorizer', label: 'Magic Layer Pro', Icon: PenTool, blurb: 'Rebuild flat artwork as editable layers with OCR text.' },
    { key: 'epsToJpg', to: '/tools/eps-to-jpg', label: 'AI/EPS to JPG', Icon: FileImage, blurb: 'Preview AI and EPS files as high-resolution JPG in your browser.' },
    { key: 'converter', to: '/tools/converter', label: 'File Converter', Icon: FileSymlink, blurb: 'Convert, resize and optimize files (JPG, PNG, WebP, SVG, etc.).' },
    { key: 'bento', to: '/tools/bento', label: 'Batch Builder', Icon: LayoutGrid, blurb: 'Process hundreds of images with the same settings.' },
    { key: 'palette', to: '/tools/palette', label: 'Color Palette', Icon: Palette, blurb: 'Extract beautiful color palettes from your images.' },
    { key: 'ascii', to: '/tools/ascii', label: 'ASCII Vision', Icon: Hash, blurb: 'Turn images into stylized ASCII art. Perfect for creative projects.' },
    { key: 'aiLabelRemover', to: '/tools/ai-label-remover', label: 'AI Label Remover', Icon: BadgeCheck, blurb: 'Remove text, logos or unwanted elements using AI in seconds.' },
    { key: 'ditherStudio', to: '/tools/dither-studio', label: 'Dither Studio', Icon: Grid3x3, blurb: 'Retro dithering in a dozen algorithms and palettes.' },
    { key: 'halftoneStudio', to: '/tools/halftone-studio', label: 'Halftone Studio', Icon: Dices, blurb: 'Create stunning halftone and vintage effects for your designs.' },
    { key: 'adobeTracker', to: '/tools/adobe-tracker', label: 'Adobe Stock Tracker', Icon: TrendingUp, blurb: 'Follow what sells on Adobe Stock and spot rising topics.' },
  ];

  // Admin order + group (same as the sidebar); ties keep this list's order.
  const all = defs
    .map((t, i) => {
      const k = t.cfgKey || t.key;
      return { ...t, i, cfg: { ...DEFAULT_TOOLS[k], ...((tools || {})[k] || {}) }, order: getToolOrder(settings, k), group: getToolSection(settings, k) };
    })
    .filter((t) => t.cfg.enabled !== false && t.cfg.accessLevel !== 'disabled')
    .sort((a, b) => (a.order - b.order) || (a.i - b.i));
  if (!all.length) return null;
  const groups = NAV_GROUPS.filter((g) => all.some((t) => t.group === g.id));
  const needle = q.trim().toLowerCase();
  const items = all.filter((t) => (tab === 'all' || t.group === tab)
    && (!needle || `${t.label} ${t.blurb}`.toLowerCase().includes(needle)));

  return (
    <section className="my-12">
      <div className="text-center mb-7">
        <div className="inline-flex items-center gap-1.5 text-th-primary dark:text-green-400 text-[10px] font-bold uppercase tracking-[0.22em] mb-2">
          <Sparkles size={11} /> Powerful AI Tools
        </div>
        <h2 className="text-2xl md:text-[28px] font-extrabold tracking-tight">Everything you need, in one workspace.</h2>
        <p className="text-[13px] text-gray-500 dark:text-gray-400 max-w-2xl mx-auto mt-2 leading-relaxed">
          From idea to upload — CSV Tree gives you all the tools to create, optimize and manage your microstock assets faster than ever.
        </p>
      </div>
      <div className="flex flex-col md:flex-row md:items-center gap-3 mb-5">
        <div className="flex gap-1.5 overflow-x-auto pb-1 flex-1">
          {[{ id: 'all', label: `All tools (${all.length})` }, ...groups].map((g) => (
            <button key={g.id} onClick={() => setTab(g.id)}
              className={`shrink-0 px-3.5 py-1.5 rounded-full text-[11px] font-bold border transition-all ${tab === g.id
                ? 'bg-th-primary border-th-primary text-white shadow'
                : 'bg-white dark:bg-gray-900 border-gray-100 dark:border-gray-800 text-gray-600 dark:text-gray-300 hover:border-th-primary'}`}>
              {g.label}
            </button>
          ))}
        </div>
        <label className="relative md:w-56 shrink-0">
          <Search size={13} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search tools…"
            className="w-full pl-8 pr-3 py-2 rounded-full bg-white dark:bg-gray-900 border border-gray-100 dark:border-gray-800 text-[12px] outline-none focus:border-th-primary" />
        </label>
      </div>
      {!items.length && <p className="text-center text-[12px] text-gray-500 py-8">No tool matches “{q}”.</p>}
      <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
        {items.map(({ key, to, label, Icon, blurb, external, isNew, cfg }) => {
          const inner = (
            <>
              {/* Demo-faithful icon chip: uniform theme tint, not a rainbow
                  of per-tool colours — the chip recolours with the preset. */}
              <div className="w-9 h-9 rounded-lg bg-th-soft text-th-primary flex items-center justify-center shadow mb-3">
                <Icon size={16} />
              </div>
              <p className="text-[13px] font-extrabold tracking-tight mb-1 flex items-center gap-1.5 flex-wrap">
                {label}
                {isNew && <span className="px-1.5 py-0.5 rounded bg-th-primary text-white text-[8px] font-bold uppercase tracking-wider">New</span>}
                {cfg.accessLevel === 'premium' && <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-amber-100 dark:bg-amber-900/40 text-amber-700 dark:text-amber-300 text-[8px] font-bold uppercase tracking-wider"><Crown size={8} /> Pro</span>}
              </p>
              <p className="text-[11px] text-gray-500 dark:text-gray-400 leading-relaxed min-h-[48px]">{blurb}</p>
              <span className="mt-2 inline-flex items-center gap-1 text-[11px] font-bold text-th-primary dark:text-green-400 group-hover:gap-2 transition-all">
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

/* ------------------------------- LIVE GALLERY -------------------------------
   Eight real Stock Builder images, generated in the visitor's browser. */
const GALLERY_ART = ['occasion', 'texture', 'pattern', 'scene', 'elements', 'mesh', 'neon', 'lowpoly'];

function LiveGallery() {
  const { tiles, busy, make } = useLiveArt(GALLERY_ART, 600);
  return (
    <section className="my-12 rounded-3xl bg-white dark:bg-gray-900 border border-gray-100 dark:border-gray-800 p-5 md:p-7">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-5">
        <div>
          <div className="inline-flex items-center gap-1.5 text-th-primary dark:text-green-400 text-[10px] font-bold uppercase tracking-[0.22em] mb-2">
            <SquareStack size={11} /> Stock Image Builder · Live
          </div>
          <h2 className="text-2xl md:text-[28px] font-extrabold tracking-tight">Made just now, in your browser.</h2>
          <p className="text-[13px] text-gray-500 dark:text-gray-400 mt-1.5 max-w-xl leading-relaxed">
            Every image below was generated the moment this page opened — 33 studios, unique on every click, exported at 4MP+ with SVG.
          </p>
        </div>
        <div className="flex gap-2 shrink-0">
          <button onClick={make} disabled={busy}
            className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-700 hover:border-th-primary text-[11px] font-bold uppercase tracking-wider disabled:opacity-60 transition-all">
            <RefreshCw size={12} className={busy ? 'animate-spin' : ''} /> Generate again
          </button>
          <Link to="/tools/stock-builder" className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-th-primary hover:bg-th-primary-dark text-white text-[11px] font-bold uppercase tracking-wider transition-all shadow">
            Open Builder <ArrowRight size={12} />
          </Link>
        </div>
      </div>
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        {GALLERY_ART.map((id, i) => (
          <Link key={id} to={`/tools/stock-builder#${ART[id].hash}`}
            className="group relative aspect-square rounded-2xl overflow-hidden border border-gray-100 dark:border-gray-800 bg-gray-50 dark:bg-gray-800">
            <ArtTile tile={tiles[i]} label={ART[id].label} className="transition-transform duration-500 group-hover:scale-105" />
            <span className="absolute left-2 bottom-2 px-2 py-1 rounded-lg bg-white/90 dark:bg-gray-900/90 text-[10px] font-bold shadow">{ART[id].label}</span>
          </Link>
        ))}
      </div>
    </section>
  );
}

/* ------------------------------ PLATFORM STRIP ------------------------------
   Demo homepage (csv-tree-design-demos v3): dark shell strip under the
   tools grid — "Works with" the stock platforms. Uses the fixed shell
   text tokens, so it also proves the sidebar-contrast fix. */
function PlatformStrip() {
  const platforms = ['Adobe Stock', 'Freepik', 'Shutterstock', 'Vecteezy', 'Depositphotos', '123RF', 'Dreamstime'];
  return (
    <section className="my-10 flex flex-wrap items-center gap-3 rounded-2xl bg-th-shell px-5 py-4 text-[13px] font-bold text-th-shell-text-muted">
      <span>Works with</span>
      {platforms.map((p) => (
        <React.Fragment key={p}>
          <b className="text-white">{p}</b>
          <span className="w-1 h-1 rounded-full bg-th-primary" aria-hidden="true" />
        </React.Fragment>
      ))}
      <span className="ml-auto">CSV · XMP export</span>
    </section>
  );
}

/* ------------------------------ EXTENSIONS PANEL ------------------------------ */

function ExtensionsPanel() {
  const exts = [
    { name: 'CSV Tree - AI Metadata', desc: 'Generate metadata directly from any website.', to: '/extensions', Icon: Globe, iconBg: 'bg-blue-500' },
    { name: 'Image Assistant', desc: 'Quick edit and download images in one click.', to: '/extensions', Icon: ImageMinus, iconBg: 'bg-sky-500' },
  ];
  return (
    <section className="my-10 rounded-2xl bg-th-tint dark:bg-green-950/20 border border-th-soft dark:border-green-900/40 p-5 md:p-7">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 mb-5">
        <div className="flex items-start gap-3">
          <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-th-primary to-th-primary-dark text-white flex items-center justify-center shadow shrink-0">
            <Puzzle size={18} />
          </div>
          <div>
            <p className="text-[10px] font-bold uppercase tracking-[0.22em] text-th-primary dark:text-green-400">Browser Extensions</p>
            <h2 className="text-xl font-extrabold tracking-tight">Extend beyond the browser</h2>
            <p className="text-xs text-gray-500 dark:text-gray-400 mt-1">Install our browser extensions to bring the power of CSV Tree to your daily workflow.</p>
          </div>
        </div>
        <Link to="/extensions" className="inline-flex items-center gap-1 text-xs font-bold text-th-primary dark:text-green-400 hover:underline shrink-0">
          View all extensions <ArrowRight size={12} />
        </Link>
      </div>
      <div className="grid sm:grid-cols-2 gap-3">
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
    { n: 1, Icon: Upload, title: 'Upload or Create', body: 'Upload your image or make new art with Stock Builder and Icon Builder.', tools: [['Stock Builder', '/tools/stock-builder'], ['Icon Builder', '/tools/icon-builder']] },
    { n: 2, Icon: ImageMinus, title: 'Clean & Enhance', body: 'Remove backgrounds in HD and upscale with real AI detail.', tools: [['BG Remover', '/tools/bg-remover'], ['Upscaler', '/tools/upscaler']] },
    { n: 3, Icon: Shapes, title: 'Vectorize & Describe', body: 'Turn pixels into clean vectors, then let AI write titles and keywords.', tools: [['Vectorizer Pro', '/tools/vectorizer-pro'], ['Metadata', '/tools/generator']] },
    { n: 4, Icon: Download, title: 'Export & Upload', body: 'Download ready-to-upload files and CSV for any microstock platform.', tools: [['Converter', '/tools/converter']] },
  ];
  return (
    <section className="my-12">
      <div className="text-center mb-7">
        <div className="inline-flex items-center gap-1.5 text-th-primary dark:text-green-400 text-[10px] font-bold uppercase tracking-[0.22em] mb-2">
          <MousePointerClick size={11} /> How It Works
        </div>
        <h2 className="text-2xl md:text-[28px] font-extrabold tracking-tight">Four simple steps to upload-ready files.</h2>
        <p className="text-[13px] text-gray-500 dark:text-gray-400 mt-2">Go from a single image to optimized, keyword-rich files in seconds.</p>
      </div>
      <div className="grid sm:grid-cols-2 md:grid-cols-4 gap-3">
        {steps.map((s) => (
          <div key={s.n} className="relative rounded-2xl border border-gray-100 dark:border-gray-800 bg-white dark:bg-gray-900 p-6 text-center">
            <span className="mx-auto w-9 h-9 rounded-full bg-th-primary text-white text-sm font-extrabold flex items-center justify-center shadow-lg mb-3">{s.n}</span>
            <s.Icon size={18} className="mx-auto text-th-primary mb-2" />
            <p className="text-sm font-extrabold">{s.title}</p>
            <p className="text-[11px] text-gray-500 dark:text-gray-400 mt-1 leading-relaxed">{s.body}</p>
            <div className="mt-3 flex flex-wrap justify-center gap-1">
              {s.tools.map(([label, to]) => (
                <Link key={label} to={to} className="px-2 py-1 rounded-md bg-th-soft text-th-primary-dark dark:bg-green-900/40 dark:text-green-300 text-[10px] font-bold hover:bg-th-primary hover:text-white transition-colors">{label}</Link>
              ))}
            </div>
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
        <div className="inline-flex items-center gap-1.5 text-th-primary dark:text-green-400 text-[10px] font-bold uppercase tracking-[0.22em] mb-2">
          <Users size={11} /> Why Creators Choose CSV Tree
        </div>
        <h2 className="text-2xl md:text-[28px] font-extrabold tracking-tight">Built for real creators, real results.</h2>
      </div>
      <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
        {stats.map((s) => (
          <div key={s.label} className="rounded-2xl border border-gray-100 dark:border-gray-800 bg-white dark:bg-gray-900 p-5 text-center">
            <s.Icon size={16} className="mx-auto text-th-primary mb-2" />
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
      <div className="rounded-2xl bg-th-tint dark:bg-green-950/25 border border-th-soft dark:border-green-900/40 p-6 overflow-hidden">
        <p className="text-[10px] font-bold uppercase tracking-[0.22em] text-th-primary dark:text-green-400 mb-2">◎ AI Powered</p>
        <h3 className="text-xl font-extrabold tracking-tight leading-snug">Ship microstock-ready metadata in seconds.</h3>
        <p className="text-xs text-gray-500 dark:text-gray-400 leading-relaxed mt-2 max-w-sm">
          Use our AI engine to generate perfect titles, descriptions and keywords for Shutterstock, Adobe Stock, Freepik and more.
        </p>
        <Link to="/tools/generator" className="mt-4 inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-th-primary hover:bg-th-primary-dark text-white text-[11px] font-bold uppercase tracking-wider transition-all">
          Try Metadata Generator <ArrowRight size={12} />
        </Link>
        <div className="mt-5 rounded-xl bg-white dark:bg-gray-900 border border-th-soft dark:border-green-900/40 p-4 flex flex-wrap gap-1.5 max-w-sm">
          <span className="px-2.5 py-1 rounded-md bg-th-primary text-white text-[10px] font-bold">Boost</span>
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
              <span className="absolute top-1 right-1 px-1.5 py-0.5 rounded bg-th-primary text-white text-[8px] font-bold">AI</span>
              <span className="text-4xl">🦋</span>
              <span className="text-[9px] font-bold uppercase tracking-wider text-gray-400 mt-1">After</span>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

/* ---------------------------- DUAL FEATURES (NEW) ----------------------------
   Same card style as DualFeatures, for the 2026-12 tools. */
function DualFeaturesNew() {
  return (
    <section className="grid md:grid-cols-2 gap-4 my-10">
      <div className="rounded-2xl bg-violet-50 dark:bg-violet-950/25 border border-violet-100 dark:border-violet-900/40 p-6 overflow-hidden">
        <p className="text-[10px] font-bold uppercase tracking-[0.22em] text-violet-500 mb-2">◎ New · Vectorizer Pro</p>
        <h3 className="text-xl font-extrabold tracking-tight leading-snug">Pixels to clean vectors, not traces.</h3>
        <p className="text-xs text-gray-500 dark:text-gray-400 leading-relaxed mt-2 max-w-sm">
          Smooth curves, sharp corners and real gradients — silhouette, one-colour or full colour. One file or a whole batch, in HQ.
        </p>
        <Link to="/tools/vectorizer-pro" className="mt-4 inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-violet-500 hover:bg-violet-600 text-white text-[11px] font-bold uppercase tracking-wider transition-all">
          Try Vectorizer Pro <ArrowRight size={12} />
        </Link>
        <div className="mt-5 rounded-xl bg-white dark:bg-gray-900 border border-violet-100 dark:border-violet-900/40 p-4 max-w-sm">
          <div className="grid grid-cols-2 gap-2">
            <div className="rounded-lg bg-gray-100 dark:bg-gray-800 h-28 flex flex-col items-center justify-center">
              <svg viewBox="0 0 40 40" className="w-14 h-14" aria-hidden="true" shapeRendering="crispEdges">
                {[[16,4],[12,8],[20,8],[8,12],[24,12],[8,16],[24,16],[8,20],[24,20],[12,24],[20,24],[16,28]].map(([x, y]) => (
                  <rect key={`${x}-${y}`} x={x} y={y} width="8" height="8" fill="#9ca3af" />
                ))}
              </svg>
              <span className="text-[9px] font-bold uppercase tracking-wider text-gray-400 mt-1">Pixels</span>
            </div>
            <div className="rounded-lg bg-gradient-to-br from-violet-100 to-fuchsia-50 dark:from-violet-950 dark:to-fuchsia-950 h-28 flex flex-col items-center justify-center relative overflow-hidden">
              <span className="absolute top-1 right-1 px-1.5 py-0.5 rounded bg-th-primary text-white text-[8px] font-bold">SVG</span>
              <svg viewBox="0 0 40 40" className="w-14 h-14" aria-hidden="true">
                <circle cx="20" cy="20" r="14" fill="#8b5cf6" />
                {[[20, 6], [34, 20], [20, 34], [6, 20]].map(([x, y]) => (
                  <rect key={`${x}-${y}`} x={x - 2} y={y - 2} width="4" height="4" fill="#fff" stroke="#8b5cf6" strokeWidth="1" />
                ))}
              </svg>
              <span className="text-[9px] font-bold uppercase tracking-wider text-gray-400 mt-1">Vector</span>
            </div>
          </div>
        </div>
      </div>
      <div className="rounded-2xl bg-amber-50 dark:bg-amber-950/25 border border-amber-100 dark:border-amber-900/40 p-6 overflow-hidden">
        <p className="text-[10px] font-bold uppercase tracking-[0.22em] text-amber-600 mb-2">◎ New · Stock Image Builder</p>
        <h3 className="text-xl font-extrabold tracking-tight leading-snug">33 studios. Never the same image twice.</h3>
        <p className="text-xs text-gray-500 dark:text-gray-400 leading-relaxed mt-2 max-w-sm">
          Occasions, textures, patterns, elements, templates and scenes — sellable art at 4MP+, plus Icon Builder Pro for full icon sets.
        </p>
        <div className="mt-4 flex flex-wrap gap-2">
          <Link to="/tools/stock-builder" className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-amber-500 hover:bg-amber-600 text-white text-[11px] font-bold uppercase tracking-wider transition-all">
            Open Stock Builder <ArrowRight size={12} />
          </Link>
          <Link to="/tools/icon-builder" className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-white dark:bg-gray-900 border border-amber-200 dark:border-amber-900/40 text-amber-700 dark:text-amber-300 text-[11px] font-bold uppercase tracking-wider transition-all hover:border-amber-400">
            Icon Builder <ArrowRight size={12} />
          </Link>
        </div>
        <div className="mt-5 rounded-xl bg-white dark:bg-gray-900 border border-amber-100 dark:border-amber-900/40 p-4 max-w-sm flex flex-wrap gap-1.5">
          {['Occasions', 'Textures', 'Patterns', 'Elements', 'Templates', 'Scenes', 'Neon', 'Paper', 'Low Poly', 'Mesh'].map((t, i) => (
            <span key={t} className={`px-2.5 py-1 rounded-md text-[10px] font-semibold ${i === 0 ? 'bg-amber-500 text-white' : 'bg-gray-100 dark:bg-gray-800 text-gray-600 dark:text-gray-300'}`}>{t}</span>
          ))}
        </div>
      </div>
    </section>
  );
}

/* ------------------------------------ FAQ ------------------------------------ */

function FaqSection() {
  const [open, setOpen] = useState(null);
  const items = [
    { q: 'What is CSV Tree?', a: 'CSV Tree is an AI-powered toolkit for microstock contributors and video creators — metadata, a 33-studio Stock Image Builder, Vectorizer Pro, Icon Builder Pro, upscaling, background removal, prompts, conversion and more in one workspace.' },
    { q: 'Can I make AI cartoon story videos?', a: 'Yes — open Cartoon Story Maker, pick a style (family drama, horror or finance explainer), type a story idea and AI writes the story, designs characters and voices every line in Bangla. Export MP4 for YouTube (16:9) or Shorts (9:16).' },
    { q: 'Can I sell what the Stock Image Builder makes?', a: 'Yes. Every generation is a new, unique image — never the same one twice — exported at 4MP or larger. Always follow each stock site’s own rules for generated content.' },
    { q: 'Which stock sites are supported?', a: 'AdobeStock, Shutterstock, Freepik (Magnific), Vecteezy, Depositphotos, 123RF, Dreamstime and a General format for everything else.' },
    { q: 'Do I need design skills?', a: 'No. Pick a tool, drop your file, and follow the guided steps. Every tool is built for non-designers.' },
    { q: 'Is my data safe?', a: 'Browser tools never upload your files. AI calls go to your selected provider; Fast upscales run entirely in your browser, and AI upscales run on our free open-source service and are dropped after processing.' },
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
        <div className="inline-flex items-center gap-1.5 text-th-primary dark:text-green-400 text-[10px] font-bold uppercase tracking-[0.22em] mb-2">
          <Layers size={11} /> Frequently Asked Questions
        </div>
        <h2 className="text-2xl md:text-[28px] font-extrabold tracking-tight">Got questions? We&apos;ve got answers.</h2>
      </div>
      <div className="grid md:grid-cols-2 gap-2.5 max-w-4xl mx-auto">
        {items.map((it, i) => {
          const isOpen = open === i;
          return (
            <button key={it.q} onClick={() => setOpen(isOpen ? null : i)}
              className={`text-left rounded-xl border px-4 py-3 transition-all ${isOpen ? 'border-th-primary bg-white dark:bg-gray-900 shadow' : 'border-gray-100 dark:border-gray-800 bg-white dark:bg-gray-900/60 hover:border-th-primary'}`}>
              <span className="flex items-center justify-between gap-2">
                <span className="text-[12px] font-bold">{it.q}</span>
                <span className={`w-5 h-5 rounded-full flex items-center justify-center shrink-0 ${isOpen ? 'bg-th-primary text-white' : 'bg-gray-100 dark:bg-gray-800 text-gray-500'}`}>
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
      <div className="relative rounded-3xl overflow-hidden bg-th-shell p-8 md:p-10 text-white">
        <div className="absolute -right-10 -top-10 w-56 h-56 rounded-full bg-white/10" aria-hidden="true" />
        <div className="absolute right-24 -bottom-16 w-64 h-64 rounded-full bg-black/10" aria-hidden="true" />
        <div className="relative flex flex-col md:flex-row md:items-center justify-between gap-5">
          <div>
            <p className="text-[10px] font-bold uppercase tracking-[0.22em] text-th-shell-text-muted mb-2">◎ Ready to create more?</p>
            <h2 className="text-2xl md:text-[26px] font-extrabold tracking-tight leading-tight">Get your entire microstock toolkit in one tab.</h2>
            <p className="text-[13px] text-th-shell-text-muted mt-1.5">
              {loggedIn ? 'You are signed in — your workspace is ready. Jump back in and ship your next batch.' : `Join thousands of creators and start saving time today.`}
            </p>
          </div>
          <div className="shrink-0 text-center md:text-right">
            {loggedIn ? (
              <Link to="/tools/generator" className="inline-flex items-center gap-1.5 px-5 py-3 rounded-xl bg-white text-th-shell text-xs font-bold uppercase tracking-wider hover:bg-th-tint transition-all">
                Open Your Workspace <ArrowRight size={13} />
              </Link>
            ) : (
              <Link to="/signup" className="inline-flex items-center gap-1.5 px-5 py-3 rounded-xl bg-white text-th-shell text-xs font-bold uppercase tracking-wider hover:bg-th-tint transition-all">
                Open Your Workspace <ArrowRight size={13} />
              </Link>
            )}
            {!loggedIn && <p className="text-[10px] text-th-shell-text-muted mt-2">Get {freeCredits} free credits · No credit card required!</p>}
          </div>
        </div>
      </div>
    </section>
  );
}
