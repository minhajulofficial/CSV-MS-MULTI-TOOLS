import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  ArrowRight, RefreshCw, SquareStack, Puzzle, Globe, ImageMinus, Plus,
} from 'lucide-react';
import { normalizeFreePlan, buildPricingTiers } from '../utils/pricing';
import PricingSection from '../components/PricingSection';
import Topbar from '../components/Topbar';
import Footer from '../components/Footer';
import BannerSlider from '../components/BannerSlider';
import AiVideoShowcase from '../components/landing/AiVideoShowcase';
import HeroSection from '../components/landing/HeroSection';
import FeaturedCarousel from '../components/landing/FeaturedCarousel';
import ToolShowcaseGrid from '../components/landing/ToolShowcaseGrid';
import StockStrip from '../components/landing/StockStrip';
import Reveal from '../components/landing/Reveal';
import { buildShowcase, buildFeatured, homepageFaqs } from '../components/landing/homepageData';
import AdSlot from '../components/AdSlot';
import AnnouncementBanner from '../components/AnnouncementBanner';
import SiteMeta from '../components/SiteMeta';
import TutorialModal from '../components/popups/TutorialModal';
import { useSiteSettings } from '../contexts/SettingsContext';
import { useAuth } from '../contexts/AuthContext';
import {
  DEFAULT_TOOLS, TOOL_META, isAdmin, getToolOrder, getStockBuilderSubTools,
} from '../services/userService';

// Homepage upgrade (demo approved 2026-12-26): floating-card hero with
// counters + marquee, featured carousel, filterable all-tools grid with
// mini interface previews, settings-driven stock rail, demo how-it-works / FAQ /
// CTA. Existing systems are preserved: glass Topbar (same nav/auth/theme,
// Tools dropdown still governed by its admin setting), AnnouncementBanner,
// BannerSlider, AiVideoShowcase, AdSlot positions, shared PricingSection,
// tutorial modal, Footer, no sidebar on home. Tool visibility / order /
// badges follow admin settings via homepageData; The dropped SVG tool is
// excluded from the homepage showcase only (dropped 2026-12-06).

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

  const showcase = useMemo(
    () => buildShowcase(settings, {
      meta: TOOL_META, defaults: DEFAULT_TOOLS, orderOf: getToolOrder, loggedIn,
    }),
    [settings, loggedIn],
  );
  // Enabled Stock Builder studios — the ONE studio count every homepage
  // claim uses (hero pill/counter, marquee, carousel tag, stock rail,
  // gallery, FAQ, meta description), so copy can never drift from the
  // admin's live settings (copy-fix 2026-12-26: static "33" vs 32 live).
  const studios = useMemo(
    () => getStockBuilderSubTools(settings).filter((s) => s.enabled),
    [settings],
  );
  const featured = useMemo(
    () => buildFeatured(settings, {
      meta: TOOL_META, defaults: DEFAULT_TOOLS, studioCount: studios.length,
    }),
    [settings, studios.length],
  );
  const faqs = useMemo(
    () => homepageFaqs(freePlan.credits, studios.length),
    [freePlan.credits, studios.length],
  );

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
    `AI-powered toolkit for microstock contributors. Generate metadata, build stock art in ${studios.length > 0 ? `${studios.length} studios` : 'dozens of studios'}, vectorize images, create icon sets, upscale, remove backgrounds, craft AI prompts, convert files and make Bangla cartoon videos — every step of the stock workflow in one workspace.`;
  // JSON-LD mirrors the visible showcase: admin-disabled tools (and Magic
  // dropped SVG tool) never appear in structured data either.
  const toolList = showcase.map((t) => ({ name: t.label, path: t.route }));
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
        url: `${origin}${t.path}`,
      })),
    },
    {
      '@context': 'https://schema.org',
      '@type': 'FAQPage',
      mainEntity: faqs.map(({ q, a }) => ({
        '@type': 'Question',
        name: q,
        acceptedAnswer: { '@type': 'Answer', text: a },
      })),
    },
  ];

  return (
    // Home has no sidebar (top-nav only, as before the redesign) — the
    // sidebar lives on tool / app / admin pages.
    <div className="min-h-screen flex flex-col bg-th-tint dark:bg-[#0a1a0f] text-gray-900 dark:text-gray-100 transition-colors overflow-x-clip">
      <SiteMeta
        title={brand.tagline || 'All-in-one toolkit for microstock creators — metadata, image-to-prompt, upscaler & more'}
        description={siteDesc}
        keywords={seoKeywords}
        jsonLd={jsonLd}
      />

      <Topbar sidebarCollapsed={true} onToggleSidebar={() => {}} hideSidebarToggle glass />

      <main className="flex-1 pt-[56px]">
        <div className="max-w-6xl mx-auto px-4 w-full">
          <AnnouncementBanner />
          <HeroSection
            loggedIn={loggedIn}
            freeCredits={freePlan.credits}
            toolCount={showcase.length}
            studioCount={studios.length}
            onDemo={() => setShowTutorial(true)}
          />
          <BannerSlider />
          <AdSlot slotId="landing-hero" />
          <FeaturedCarousel slides={featured} />
          <AiVideoShowcase />
          <ToolShowcaseGrid tools={showcase} />
          <StockStrip studios={studios} />
          <LiveGallery studioCount={studios.length} />
          <PlatformStrip />
          {/* SEO landing page is a static file (public/ai-metadata-generator),
              so this must be a plain <a> full-page load, not a router <Link>. */}
          <p className="my-6 text-center text-sm text-gray-500 dark:text-gray-400">
            New to stock keywording? Read how the{' '}
            <a href="/ai-metadata-generator" className="font-bold text-th-primary-dark dark:text-green-400 hover:underline">
              AI Metadata Generator
            </a>{' '}
            creates titles, descriptions and ranked keywords for Adobe Stock, Shutterstock and Freepik.
          </p>
          <ExtensionsPanel />
          <HowItWorks freeCredits={freePlan.credits} />
          <AdSlot slotId="dashboard-mid" />
          <section id="pricing" className="scroll-mt-20">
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
            <p className="text-center text-sm text-gray-500 dark:text-gray-400 -mt-4 mb-10">
              Have a redeem code? Apply it from the{' '}
              <Link to="/pricing" className="font-bold text-th-primary-dark dark:text-green-400 hover:underline">pricing</Link>
              {' '}or credits page after signing in.
            </p>
          </section>
          <AdSlot slotId="dashboard-bottom" />
          <FaqSection faqs={faqs} />
          <FinalCTA loggedIn={loggedIn} freeCredits={freePlan.credits} />
        </div>
        <Footer />
      </main>

      {showTutorial && <TutorialModal onClose={() => setShowTutorial(false)} />}
    </div>
  );
}

/* ------------------------------- LIVE GALLERY -------------------------------
   Eight real Stock Builder images, generated in the visitor's browser. */
const GALLERY_ART = ['occasion', 'texture', 'pattern', 'scene', 'elements', 'mesh', 'neon', 'lowpoly'];

function LiveGallery({ studioCount }) {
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
            Every image below was generated the moment this page opened — {studioCount > 0 ? `${studioCount} studios` : 'procedural studios'}, unique on every click, exported at 4MP+ with SVG.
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

/* ------------------------------ PLATFORM STRIP ------------------------------ */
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

/* -------------------------------- HOW IT WORKS --------------------------------
   Demo steps, incl. the API-key quest with the correct provider list. */

function HowItWorks({ freeCredits }) {
  const steps = [
    { n: 1, title: 'Create free account', body: `Sign up in seconds and get ${freeCredits} free credits. No card, no commitment.` },
    { n: 2, title: 'Add your free API keys', body: 'A short guided quest connects free providers — Cloudflare, Groq, Gemini, OpenRouter and Azure Speech for Bangla voice.' },
    { n: 3, title: 'Run any tool', body: 'Batch metadata, clean backgrounds, build stock art, voice a cartoon — most processing happens in your browser.' },
    { n: 4, title: 'Export & upload', body: 'Download CSV, JPG, SVG, EPS, PSD or MP4 formatted for Adobe Stock, Shutterstock, Freepik and more.' },
  ];
  return (
    <section id="how" className="scroll-mt-20 pt-14 md:pt-16 pb-4">
      <Reveal className="max-w-2xl mx-auto text-center mb-8">
        <p className="lp-eyebrow">⚡ How it works</p>
        <h2 className="lp-h2">From raw file to upload-ready in four steps.</h2>
      </Reveal>
      <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {steps.map((s, i) => (
          <Reveal key={s.n} delay={i * 0.08}>
            <div className="lp-step">
              <div className="lp-step-n">{s.n}</div>
              <h3 className="text-base font-extrabold mb-1.5">{s.title}</h3>
              <p className="text-[13px] leading-relaxed text-gray-500 dark:text-gray-400">{s.body}</p>
            </div>
          </Reveal>
        ))}
      </div>
    </section>
  );
}

/* ------------------------------------ FAQ ------------------------------------ */

function FaqSection({ faqs }) {
  const [open, setOpen] = useState(null);
  return (
    <section id="faq" className="scroll-mt-20 pt-14 md:pt-16">
      <Reveal className="max-w-2xl mx-auto text-center mb-8">
        <p className="lp-eyebrow">❓ FAQ</p>
        <h2 className="lp-h2">Got questions? We&apos;ve got answers.</h2>
      </Reveal>
      <div className="max-w-3xl mx-auto">
        {faqs.map((item, i) => {
          const isOpen = open === i;
          return (
            <Reveal key={item.q} delay={i * 0.05} className={`lp-faq-item${isOpen ? ' open' : ''}`}>
              <button
                type="button"
                aria-expanded={isOpen}
                aria-controls={`lp-faq-panel-${i}`}
                id={`lp-faq-button-${i}`}
                onClick={() => setOpen(isOpen ? null : i)}
                className="lp-faq-q focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-th-primary"
              >
                <span>{item.q}</span>
                <Plus size={16} className="lp-faq-plus" aria-hidden="true" />
              </button>
              <div
                id={`lp-faq-panel-${i}`}
                role="region"
                aria-labelledby={`lp-faq-button-${i}`}
                className="lp-faq-a"
                hidden={!isOpen}
              >
                <p>{item.a}</p>
              </div>
            </Reveal>
          );
        })}
      </div>
    </section>
  );
}

/* --------------------------------- FINAL CTA --------------------------------- */

function FinalCTA({ loggedIn, freeCredits = 50 }) {
  return (
    <section className="my-14">
      <Reveal className="lp-cta">
        <h2 className="lp-h2">Get your entire microstock toolkit in one tab.</h2>
        <p className="opacity-95 leading-relaxed max-w-xl mx-auto mb-7">
          {loggedIn
            ? 'You are signed in — your workspace is ready. Jump back in and ship your next batch.'
            : <>Join CSV Tree free, claim your {freeCredits} credits, and run your first batch today. <span lang="bn">আজই শুরু করুন — সম্পূর্ণ ফ্রি।</span></>}
        </p>
        <Link
          to={loggedIn ? '/tools/generator' : '/signup'}
          className="lp-btn lp-cta-btn focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white focus-visible:ring-offset-2 focus-visible:ring-offset-emerald-700"
        >
          {loggedIn ? 'Open your workspace' : 'Create free account'} <ArrowRight size={15} />
        </Link>
        {!loggedIn && (
          <p className="text-xs opacity-80 mt-4">Get {freeCredits} free credits · No credit card required</p>
        )}
      </Reveal>
    </section>
  );
}
