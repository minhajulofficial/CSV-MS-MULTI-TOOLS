// Marketing home page — 2026-12 redesign.
//
// Everything that lists tools reads the live registry (ToolNav's
// ALL_TOOLS_MAP + admin settings), so a tool the admin disables or
// re-orders disappears / moves here too, and new tools show up without
// editing this file (they only need a blurb in BLURBS to get copy).
// The hero mosaic is real output: four Stock Builder engines run in the
// visitor's browser (lazy-loaded, so the first paint stays light).

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  Sparkles, ArrowRight, ArrowUpRight, Check, Play, RefreshCw, Crown,
  Puzzle, Globe, ImageMinus, Plus, ShieldCheck, Cpu, Layers, Wand2,
  Shapes, ZoomIn, SquareStack, Star, FileSymlink, Upload, Download, Search,
} from 'lucide-react';
import { normalizeFreePlan, buildPricingTiers } from '../utils/pricing';
import PricingSection from '../components/PricingSection';
import Topbar from '../components/Topbar';
import Footer from '../components/Footer';
import BannerSlider from '../components/BannerSlider';
import AdSlot from '../components/AdSlot';
import AnnouncementBanner from '../components/AnnouncementBanner';
import SiteMeta from '../components/SiteMeta';
import TutorialModal from '../components/popups/TutorialModal';
import { ALL_TOOLS_MAP } from '../components/ToolNav';
import { useSiteSettings } from '../contexts/SettingsContext';
import { useAuth } from '../contexts/AuthContext';
import {
  DEFAULT_TOOLS, TOOL_KEYS, NAV_GROUPS, STOCK_BUILDER_GROUPS,
  getToolOrder, getToolSection, getVisibleStockBuilderSubTools, isAdmin,
} from '../services/userService';

// Marketing copy per tool key. Tools without an entry still list, with a
// generic line, so a new tool never breaks the grid.
const BLURBS = {
  generator: 'Titles, descriptions and 40+ keywords tuned for every stock site — export as CSV.',
  flowAiPro: 'Premium AI generation flows for creators who ship at volume.',
  bgRemover: 'Clean cut-outs with HD edges and no colour fringe. Pro HD model for hair and fur.',
  upscaler: 'Enlarge 2×–6× with real AI detail. Runs on your GPU when it can.',
  stockBuilder: '33 generative studios — textures, patterns, scenes, occasions and more, in 4MP+.',
  promptGenerator: 'Guided prompts for any concept, scene or style. Auto Engine does the thinking.',
  converter: 'Convert, resize and compress JPG, PNG, WebP and SVG in bulk.',
  palette: 'Pull a clean, named colour palette from any image.',
  ascii: 'Turn photos into stylised ASCII art.',
  bento: 'Batch the same edits across hundreds of files.',
  usefulLinks: 'A hand-picked directory of the sites stock creators actually use.',
  aiLabelRemover: 'Strip AI labels and metadata tags before you upload.',
  ditherStudio: 'Retro dithering in a dozen algorithms and palettes.',
  halftoneStudio: 'Halftone dots, lines and vintage print effects.',
  adobeTracker: 'Follow what sells on Adobe Stock and spot rising topics.',
  epsToJpg: 'Preview AI and EPS files as high-resolution JPG, in your browser.',
  svgVectorizer: 'Rebuild flat artwork as editable layers with OCR text.',
  iconBuilder: 'Generate icon sets in any look — line, flat, duotone — never the same set twice.',
  vectorizerPro: 'Smooth, true vectors: silhouette, one-colour, full colour and gradients. Batch HQ.',
};

const GROUP_HINT = {
  main: 'The everyday workflow',
  ai: 'Powered by AI models',
  design: 'Make and style artwork',
  convert: 'Fix, convert and clean files',
  research: 'Know what to make next',
  others: 'Extra utilities',
};

const PLATFORMS = ['Adobe Stock', 'Shutterstock', 'Freepik', 'Vecteezy', 'Depositphotos', '123RF', 'Dreamstime', 'Pond5'];

/* ----------------------------- data helpers ----------------------------- */

function useVisibleTools(settings) {
  return useMemo(() => Object.entries(ALL_TOOLS_MAP).map(([key, base]) => {
    const cfg = { ...DEFAULT_TOOLS[key], ...(settings?.tools?.[key] || {}) };
    const idx = TOOL_KEYS.indexOf(key);
    return {
      key, ...base, cfg,
      blurb: BLURBS[key] || 'Open the tool to see what it can do.',
      order: getToolOrder(settings, key),
      idx: idx < 0 ? 999 : idx,
      group: getToolSection(settings, key),
    };
  })
    .filter((t) => t.cfg.enabled !== false && t.cfg.accessLevel !== 'disabled')
    .sort((a, b) => (a.order - b.order) || (a.idx - b.idx)), [settings]);
}

/* --------------------------------- page --------------------------------- */

export default function Landing() {
  const { settings } = useSiteSettings();
  const { currentUser, userDoc } = useAuth();
  const navigate = useNavigate();
  const [showTutorial, setShowTutorial] = useState(false);
  const loggedIn = !!currentUser;
  // Same viewer context as Pricing.jsx: tiers + CTA labels match /pricing.
  const userPlan = currentUser ? (userDoc?.plan || 'free').toLowerCase() : null;
  const isStudent = (userDoc?.category || '').toLowerCase() === 'student';
  const isAdminUser = isAdmin(currentUser);
  const brand = settings?.brand || {};
  const prices = settings?.prices || {};
  const freePlan = normalizeFreePlan(settings?.freePlan);

  const tools = useVisibleTools(settings);
  const studios = useMemo(() => getVisibleStockBuilderSubTools(settings, false), [settings]);
  const stockOn = tools.some((t) => t.key === 'stockBuilder');

  const origin = typeof window !== 'undefined' ? window.location.origin : 'https://csvtree.pro.bd';
  const siteName = brand.name || 'CSV Tree';
  const siteDesc = brand.description ||
    'The all-in-one workspace for microstock creators: AI metadata, stock art studios, vectorizer, icon builder, background remover, upscaler and more — most of it runs right in your browser.';
  const faq = faqItems(freePlan.credits, studios.length);
  const jsonLd = [
    {
      '@context': 'https://schema.org', '@type': 'WebSite', name: siteName, url: origin, description: siteDesc,
      potentialAction: { '@type': 'SearchAction', target: `${origin}/?q={search_term_string}`, 'query-input': 'required name=search_term_string' },
    },
    {
      '@context': 'https://schema.org', '@type': 'SoftwareApplication', name: siteName, url: origin,
      operatingSystem: 'Web', applicationCategory: 'MultimediaApplication', description: siteDesc,
      offers: { '@type': 'Offer', price: '0', priceCurrency: 'USD' },
      featureList: tools.map((t) => t.label).join(', '),
    },
    {
      '@context': 'https://schema.org', '@type': 'ItemList', name: 'Creator tools on CSV Tree',
      itemListElement: tools.map((t, i) => ({ '@type': 'ListItem', position: i + 1, name: t.label, url: `${origin}${t.to}` })),
    },
    {
      '@context': 'https://schema.org', '@type': 'FAQPage',
      mainEntity: faq.map(({ q, a }) => ({ '@type': 'Question', name: q, acceptedAnswer: { '@type': 'Answer', text: a } })),
    },
  ];

  return (
    <div className="min-h-screen flex flex-col bg-white dark:bg-[#07120b] text-gray-900 dark:text-gray-100 transition-colors">
      <SiteMeta
        title={brand.tagline || 'All-in-one workspace for microstock creators — metadata, stock art, vectorizer, icons & more'}
        description={siteDesc}
        keywords={[
          'AI metadata generator', 'microstock tools', 'stock image generator', 'vectorizer', 'image to vector',
          'icon generator', 'background remover', 'image upscaler', 'seamless pattern generator', 'texture generator',
          'Adobe Stock keywords', 'Shutterstock metadata', 'Freepik', 'CSV Tree',
        ]}
        jsonLd={jsonLd}
      />
      <Topbar sidebarCollapsed onToggleSidebar={() => {}} hideSidebarToggle />

      <main className="flex-1 pt-[56px]">
        <div className="max-w-6xl mx-auto px-4 w-full"><AnnouncementBanner /></div>
        <Hero loggedIn={loggedIn} freeCredits={freePlan.credits} onDemo={() => setShowTutorial(true)}
          brand={brand} toolCount={tools.length} studioCount={studios.length} stockOn={stockOn} />
        <ProofStrip toolCount={tools.length} studioCount={studios.length} />
        <div className="max-w-6xl mx-auto px-4 w-full">
          <BannerSlider />
          <AdSlot slotId="landing-hero" />
        </div>
        <WhatsNew tools={tools} studioCount={studios.length} />
        <ToolCatalog tools={tools} />
        {stockOn && studios.length > 0 && <StudioShowcase studios={studios} />}
        <Workflow tools={tools} />
        <PrivacyBand />
        <div className="max-w-6xl mx-auto px-4 w-full">
          <ExtensionsPanel />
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
          <FaqSection items={faq} />
          <FinalCTA loggedIn={loggedIn} freeCredits={freePlan.credits} toolCount={tools.length} />
        </div>
        <Footer />
      </main>

      {showTutorial && <TutorialModal onClose={() => setShowTutorial(false)} />}
    </div>
  );
}

/* --------------------------------- bits --------------------------------- */

function Eyebrow({ children, light }) {
  return (
    <p className={`inline-flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-[0.22em] mb-3 ${light ? 'text-th-shell-text-muted' : 'text-th-primary dark:text-green-400'}`}>
      {children}
    </p>
  );
}

function SectionHead({ eyebrow, title, sub, center = true }) {
  return (
    <div className={`${center ? 'text-center mx-auto' : ''} max-w-2xl mb-8`}>
      <Eyebrow>{eyebrow}</Eyebrow>
      <h2 className="text-[26px] md:text-[34px] font-extrabold tracking-tight leading-[1.1]">{title}</h2>
      {sub && <p className="text-[14px] text-gray-500 dark:text-gray-400 mt-3 leading-relaxed">{sub}</p>}
    </div>
  );
}

function PrimaryCta({ loggedIn, children, light }) {
  const cls = light
    ? 'bg-white text-gray-900 hover:bg-th-tint'
    : 'bg-th-primary hover:bg-th-primary-dark text-white shadow-lg';
  return (
    <Link to={loggedIn ? '/tools/generator' : '/signup'}
      className={`inline-flex items-center gap-2 px-6 py-3.5 rounded-full text-[13px] font-bold transition-all ${cls}`}>
      {children || (loggedIn ? 'Open your workspace' : 'Start free')} <ArrowRight size={15} />
    </Link>
  );
}

function AccessBadge({ cfg }) {
  if (cfg.accessLevel === 'premium' || cfg.accessLevel === 'pro') {
    return <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-100 dark:bg-amber-900/40 text-amber-700 dark:text-amber-300 text-[9px] font-bold uppercase tracking-wider"><Crown size={9} /> Pro</span>;
  }
  if (cfg.requireLogin === false) {
    return <span className="px-2 py-0.5 rounded-full bg-th-soft text-th-primary-dark dark:bg-green-900/40 dark:text-green-300 text-[9px] font-bold uppercase tracking-wider">No sign-up</span>;
  }
  return <span className="px-2 py-0.5 rounded-full bg-gray-100 dark:bg-gray-800 text-gray-500 dark:text-gray-400 text-[9px] font-bold uppercase tracking-wider">Free</span>;
}

/* --------------------------------- hero --------------------------------- */

// Real Stock Builder output, rendered in the visitor's browser.
const MOSAIC = [
  { id: 'mesh', label: 'Mesh Gradient', load: () => import('../tools/stock/meshGradientEngine').then((m) => m.buildMeshGradient) },
  { id: 'patternpro', label: 'Pattern Studio', load: () => import('../tools/stock/patternStudioEngine').then((m) => m.buildPatternStudio) },
  { id: 'scenes', label: 'Scene Illustration', load: () => import('../tools/stock/sceneEngine').then((m) => m.buildScene) },
  { id: 'texture', label: 'Texture Studio', load: () => import('../tools/stock/textureEngine').then((m) => m.buildTexture) },
];
const SIZES = [[640, 640], [640, 640], [960, 540], [640, 640]];

function useLiveMosaic() {
  const [tiles, setTiles] = useState([]);
  const [busy, setBusy] = useState(false);
  const make = useCallback(async () => {
    setBusy(true);
    try {
      const builders = await Promise.all(MOSAIC.map((m) => m.load()));
      const next = builders.map((build, i) => {
        const seed = Math.floor(Math.random() * 2147483646) + 1;
        try {
          const [w, h] = SIZES[i];
          const out = build({ width: w, height: h, seed });
          return { ...MOSAIC[i], url: `data:image/svg+xml;charset=utf-8,${encodeURIComponent(out.svg)}` };
        } catch {
          return { ...MOSAIC[i], url: null };
        }
      });
      setTiles(next);
    } catch {
      setTiles([]);
    }
    setBusy(false);
  }, []);
  useEffect(() => { make(); }, [make]);
  return { tiles, busy, make };
}

function Hero({ loggedIn, freeCredits, onDemo, brand, toolCount, studioCount, stockOn }) {
  const { tiles, busy, make } = useLiveMosaic();
  const intents = [
    { label: 'Make stock art', to: '/tools/stock-builder', Icon: SquareStack },
    { label: 'Vectorize an image', to: '/tools/vectorizer-pro', Icon: Shapes },
    { label: 'Write metadata', to: '/tools/generator', Icon: Sparkles },
    { label: 'Remove a background', to: '/tools/bg-remover', Icon: ImageMinus },
    { label: 'Upscale a photo', to: '/tools/upscaler', Icon: ZoomIn },
    { label: 'Build an icon set', to: '/tools/icon-builder', Icon: Star },
  ];
  return (
    <section className="relative overflow-hidden bg-th-shell text-white">
      {/* soft grid + glow */}
      <div className="absolute inset-0 opacity-[0.07]" aria-hidden="true"
        style={{ backgroundImage: 'linear-gradient(#fff 1px, transparent 1px), linear-gradient(90deg, #fff 1px, transparent 1px)', backgroundSize: '44px 44px' }} />
      <div className="absolute -top-40 right-0 w-[560px] h-[560px] rounded-full bg-th-primary opacity-30 blur-[120px]" aria-hidden="true" />
      <div className="absolute -bottom-48 -left-20 w-[480px] h-[480px] rounded-full bg-th-primary-light opacity-20 blur-[120px]" aria-hidden="true" />

      <div className="relative max-w-6xl mx-auto px-4 pt-12 pb-16 md:pt-16 md:pb-20 grid lg:grid-cols-[1.05fr_1fr] gap-10 items-center">
        <div>
          <Link to="/tools" className="inline-flex items-center gap-2 pl-1 pr-3 py-1 rounded-full bg-white/10 hover:bg-white/15 border border-white/15 text-[11px] font-semibold transition-colors mb-6">
            <span className="px-2 py-0.5 rounded-full bg-th-primary text-white text-[9px] font-bold uppercase tracking-wider">New</span>
            Vectorizer Pro, Icon Builder Pro{stockOn ? ` & ${studioCount} stock studios` : ''}
            <ArrowRight size={12} />
          </Link>
          <h1 className="text-[40px] md:text-[60px] font-extrabold leading-[1.02] tracking-tight">
            Every tool a stock<br className="hidden md:block" /> creator needs.<br />
            <span className="text-th-primary-light">One workspace.</span>
          </h1>
          <p className="text-[15px] md:text-[17px] text-th-shell-text-muted leading-relaxed mt-5 max-w-xl">
            {brand.description || `Make the art, clean it, vectorize it, write the keywords and export for every stock site — ${toolCount} tools that work together, most of them right in your browser.`}
          </p>
          <div className="flex flex-wrap items-center gap-3 mt-8">
            <PrimaryCta loggedIn={loggedIn} />
            <button onClick={onDemo} className="inline-flex items-center gap-2 px-5 py-3.5 rounded-full border border-white/25 hover:bg-white/10 text-[13px] font-bold transition-colors">
              <Play size={13} /> Watch demo
            </button>
          </div>
          {!loggedIn && (
            <p className="text-[12px] text-th-shell-text-muted mt-4 flex items-center gap-1.5">
              <Check size={13} className="text-th-primary-light" /> {freeCredits} free credits · no card needed
            </p>
          )}

          <div className="mt-9">
            <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-th-shell-text-muted mb-3">I want to…</p>
            <div className="flex flex-wrap gap-2">
              {intents.map(({ label, to, Icon }) => (
                <Link key={label} to={to} className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white/[0.06] hover:bg-white/[0.14] border border-white/10 text-[12px] font-semibold transition-colors">
                  <Icon size={13} className="text-th-primary-light" /> {label}
                </Link>
              ))}
            </div>
          </div>
        </div>

        {/* live mosaic */}
        <div className="relative">
          <div className="grid grid-cols-2 gap-3">
            {MOSAIC.map((m, i) => {
              const tile = tiles[i];
              const wide = i === 2;
              return (
                <Link key={m.id} to={`/tools/stock-builder#${m.id}`}
                  className={`group relative overflow-hidden rounded-2xl border border-white/10 bg-white/5 ${wide ? 'col-span-2 aspect-[16/8]' : 'aspect-square'}`}>
                  {tile?.url
                    ? <img src={tile.url} alt={`${m.label} — generated live`} className="absolute inset-0 w-full h-full object-cover transition-transform duration-700 group-hover:scale-105" />
                    : <div className="absolute inset-0 animate-pulse bg-white/10" />}
                  <span className="absolute left-2.5 bottom-2.5 px-2 py-1 rounded-lg bg-black/55 backdrop-blur text-[10px] font-bold">{m.label}</span>
                </Link>
              );
            })}
          </div>
          <div className="mt-4 flex items-center justify-between gap-3">
            <p className="text-[11px] text-th-shell-text-muted leading-snug">
              Made just now in your browser by Stock Builder.<br className="hidden sm:block" /> Every click is a brand-new image.
            </p>
            <button onClick={make} disabled={busy}
              className="shrink-0 inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-white text-gray-900 text-[12px] font-bold hover:bg-th-tint disabled:opacity-60 transition-colors">
              <RefreshCw size={13} className={busy ? 'animate-spin' : ''} /> Generate again
            </button>
          </div>
        </div>
      </div>
    </section>
  );
}

/* ------------------------------ proof strip ------------------------------ */

function ProofStrip({ toolCount, studioCount }) {
  const stats = [
    { v: toolCount, l: 'tools in one workspace' },
    { v: studioCount, l: 'stock art studios' },
    { v: PLATFORMS.length, l: 'stock sites supported' },
    { v: '4MP+', l: 'export size, ready to sell' },
    { v: '100', l: 'files per metadata batch' },
  ];
  return (
    <section className="border-b border-gray-100 dark:border-gray-800">
      <div className="max-w-6xl mx-auto px-4 py-7 grid grid-cols-2 md:grid-cols-5 gap-y-5 gap-x-4">
        {stats.map((s) => (
          <div key={s.l}>
            <p className="text-[28px] font-extrabold tracking-tight leading-none">{s.v}</p>
            <p className="text-[12px] text-gray-500 dark:text-gray-400 mt-1.5">{s.l}</p>
          </div>
        ))}
      </div>
      <div className="max-w-6xl mx-auto px-4 pb-6 flex flex-wrap items-center gap-x-5 gap-y-2 text-[12px] font-bold text-gray-400 dark:text-gray-500">
        <span className="text-gray-500 dark:text-gray-400 font-semibold">Export-ready for</span>
        {PLATFORMS.map((p) => <span key={p}>{p}</span>)}
      </div>
    </section>
  );
}

/* ------------------------------- what's new ------------------------------- */

function WhatsNew({ tools, studioCount }) {
  const has = (k) => tools.some((t) => t.key === k);
  const cards = [
    has('vectorizerPro') && { to: '/tools/vectorizer-pro', Icon: Shapes, title: 'Vectorizer Pro', body: 'Smooth curves, sharp corners and real gradients — silhouette, one-colour or full colour. Single or batch, in HQ.', big: true },
    has('iconBuilder') && { to: '/tools/icon-builder', Icon: Star, title: 'Icon Builder Pro', body: 'Whole icon sets in one click, with an Expand Strokes switch for stock-ready line icons. Never the same set twice.' },
    has('stockBuilder') && { to: '/tools/stock-builder', Icon: SquareStack, title: `${studioCount} Stock Studios`, body: 'Occasions, textures, patterns, elements, templates and scenes — every image is new, exported at 4MP or more.' },
    has('bgRemover') && { to: '/tools/bg-remover', Icon: ImageMinus, title: 'BG Remover HD', body: 'Cleaner hair and edges, no green or white fringe, plus a Pro HD model for tricky cut-outs.' },
    has('upscaler') && { to: '/tools/upscaler', Icon: ZoomIn, title: 'Real AI Upscaler', body: 'True 4× detail that runs on your own graphics card when it can — faster and lighter on memory.' },
  ].filter(Boolean);
  if (!cards.length) return null;
  return (
    <section className="max-w-6xl mx-auto px-4 py-16 md:py-20">
      <SectionHead eyebrow={<><Sparkles size={11} /> Just shipped</>} title="New this month" sub="The biggest update yet — new tools, new studios and faster, sharper results across the board." />
      <div className="grid md:grid-cols-3 gap-4">
        {cards.map((c, i) => (
          <Link key={c.title} to={c.to}
            className={`group relative overflow-hidden rounded-3xl p-6 border transition-all hover:-translate-y-0.5 hover:shadow-xl ${i === 0
              ? 'md:row-span-2 bg-th-shell text-white border-transparent'
              : 'bg-th-tint dark:bg-gray-900 border-th-soft dark:border-gray-800'}`}>
            <span className={`w-11 h-11 rounded-2xl flex items-center justify-center mb-5 ${i === 0 ? 'bg-th-primary text-white' : 'bg-white dark:bg-gray-800 text-th-primary'}`}>
              <c.Icon size={20} />
            </span>
            <h3 className={`font-extrabold tracking-tight ${i === 0 ? 'text-[26px]' : 'text-[18px]'}`}>{c.title}</h3>
            <p className={`mt-2 leading-relaxed ${i === 0 ? 'text-[14px] text-th-shell-text-muted' : 'text-[13px] text-gray-500 dark:text-gray-400'}`}>{c.body}</p>
            <span className={`mt-5 inline-flex items-center gap-1 text-[12px] font-bold group-hover:gap-2 transition-all ${i === 0 ? 'text-th-primary-light' : 'text-th-primary dark:text-green-400'}`}>
              Try it <ArrowUpRight size={13} />
            </span>
            {i === 0 && <VectorArt />}
          </Link>
        ))}
      </div>
    </section>
  );
}

// Decorative "pixels → vector" illustration for the lead card.
function VectorArt() {
  return (
    <svg viewBox="0 0 320 170" className="mt-8 w-full" aria-hidden="true">
      <g opacity="0.55">
        {Array.from({ length: 8 }).map((_, r) => Array.from({ length: 8 }).map((__, c) => {
          const dx = c - 3.5;
          const dy = r - 3.5;
          const on = (dx * dx) + (dy * dy) < 13;
          return on ? <rect key={`${r}-${c}`} x={10 + (c * 17)} y={14 + (r * 17)} width="15" height="15" rx="2" fill="currentColor" opacity={0.35 + (((r + c) % 3) * 0.2)} /> : null;
        }))}
      </g>
      <path d="M160 85h26" stroke="currentColor" strokeWidth="2" strokeDasharray="4 4" opacity="0.6" />
      <path d="M182 79l8 6-8 6" fill="none" stroke="currentColor" strokeWidth="2" opacity="0.6" />
      <circle cx="252" cy="85" r="60" fill="var(--th-primary)" />
      <circle cx="252" cy="85" r="60" fill="none" stroke="#fff" strokeWidth="1.5" strokeDasharray="3 5" opacity="0.7" />
      {[[252, 25], [312, 85], [252, 145], [192, 85]].map(([x, y]) => (
        <rect key={`${x}-${y}`} x={x - 4} y={y - 4} width="8" height="8" fill="#fff" stroke="var(--th-primary)" strokeWidth="1.5" />
      ))}
    </svg>
  );
}

/* ------------------------------ tool catalog ------------------------------ */

function ToolCatalog({ tools }) {
  const [tab, setTab] = useState('all');
  const [q, setQ] = useState('');
  const groups = NAV_GROUPS.filter((g) => tools.some((t) => t.group === g.id));
  const needle = q.trim().toLowerCase();
  const shown = tools.filter((t) => (tab === 'all' || t.group === tab)
    && (!needle || `${t.label} ${t.blurb}`.toLowerCase().includes(needle)));
  if (!tools.length) return null;
  return (
    <section id="tools" className="bg-gray-50 dark:bg-[#0a1a0f] border-y border-gray-100 dark:border-gray-800">
      <div className="max-w-6xl mx-auto px-4 py-16 md:py-20">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-6 mb-8">
          <SectionHead center={false} eyebrow={<><Layers size={11} /> The toolkit</>} title={`${tools.length} tools. Zero tab-hopping.`}
            sub="From the first idea to the upload CSV — every step of the stock workflow lives here." />
          <label className="relative md:w-64 shrink-0 md:mb-8">
            <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Find a tool…"
              className="w-full pl-9 pr-3 py-2.5 rounded-full bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-700 text-[13px] outline-none focus:border-th-primary" />
          </label>
        </div>

        <div className="flex gap-2 overflow-x-auto pb-1 mb-6 -mx-1 px-1">
          {[{ id: 'all', label: 'All tools' }, ...groups].map((g) => (
            <button key={g.id} onClick={() => setTab(g.id)}
              className={`shrink-0 px-4 py-2 rounded-full text-[12px] font-bold border transition-colors ${tab === g.id
                ? 'bg-gray-900 dark:bg-white text-white dark:text-gray-900 border-transparent'
                : 'bg-white dark:bg-gray-900 text-gray-600 dark:text-gray-300 border-gray-200 dark:border-gray-700 hover:border-th-primary'}`}>
              {g.label}
            </button>
          ))}
        </div>
        {tab !== 'all' && GROUP_HINT[tab] && <p className="text-[12px] text-gray-500 dark:text-gray-400 -mt-2 mb-5">{GROUP_HINT[tab]}</p>}

        {shown.length ? (
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {shown.map((t) => (
              <Link key={t.key} to={t.to}
                className="group flex gap-4 rounded-2xl bg-white dark:bg-gray-900 border border-gray-100 dark:border-gray-800 p-4 hover:border-th-primary hover:shadow-lg transition-all">
                <span className="w-11 h-11 rounded-xl bg-th-soft text-th-primary flex items-center justify-center shrink-0 group-hover:bg-th-primary group-hover:text-white transition-colors">
                  <t.Icon size={19} />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="flex items-center gap-2 flex-wrap">
                    <span className="text-[14px] font-extrabold tracking-tight">{t.label}</span>
                    <AccessBadge cfg={t.cfg} />
                  </span>
                  <span className="block text-[12px] text-gray-500 dark:text-gray-400 leading-relaxed mt-1">{t.blurb}</span>
                </span>
                <ArrowUpRight size={15} className="text-gray-300 group-hover:text-th-primary shrink-0 transition-colors" />
              </Link>
            ))}
          </div>
        ) : (
          <p className="text-center text-[13px] text-gray-500 py-10">No tool matches “{q}”.</p>
        )}
      </div>
    </section>
  );
}

/* ---------------------------- studio showcase ---------------------------- */

function StudioShowcase({ studios }) {
  const visible = new Set(studios.map((s) => s.id));
  const label = Object.fromEntries(studios.map((s) => [s.id, s.label]));
  const groups = STOCK_BUILDER_GROUPS
    .map((g) => ({ ...g, ids: g.ids.filter((id) => visible.has(id)) }))
    .filter((g) => g.ids.length);
  return (
    <section className="max-w-6xl mx-auto px-4 py-16 md:py-20">
      <div className="grid lg:grid-cols-[0.9fr_1.4fr] gap-10 items-start">
        <div className="lg:sticky lg:top-24">
          <Eyebrow><SquareStack size={11} /> Stock Builder</Eyebrow>
          <h2 className="text-[26px] md:text-[34px] font-extrabold tracking-tight leading-[1.1]">
            {studios.length} studios that make sellable art from scratch.
          </h2>
          <p className="text-[14px] text-gray-500 dark:text-gray-400 mt-3 leading-relaxed">
            Pick a studio, a style and a palette — get a finished background, pattern, element or scene. Every generation is unique, with SVG and 4MP+ exports and keywords ready to go.
          </p>
          <ul className="mt-6 space-y-2.5">
            {['Never the same image twice', 'Vector-clean SVG, PNG and JPG', 'Bundles of variations in one click', 'Occasion calendar for 80+ events'].map((p) => (
              <li key={p} className="flex items-center gap-2 text-[13px] font-semibold">
                <span className="w-5 h-5 rounded-full bg-th-soft text-th-primary flex items-center justify-center"><Check size={11} /></span>{p}
              </li>
            ))}
          </ul>
          <Link to="/tools/stock-builder" className="mt-7 inline-flex items-center gap-2 px-5 py-3 rounded-full bg-gray-900 dark:bg-white text-white dark:text-gray-900 text-[13px] font-bold hover:opacity-90 transition-opacity">
            Open Stock Builder <ArrowRight size={14} />
          </Link>
        </div>
        <div className="grid sm:grid-cols-2 gap-3">
          {groups.map((g) => (
            <div key={g.id} className="rounded-2xl border border-gray-100 dark:border-gray-800 p-4 bg-white dark:bg-gray-900">
              <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-gray-400 mb-3">{g.label}</p>
              <div className="flex flex-wrap gap-1.5">
                {g.ids.map((id) => (
                  <Link key={id} to={`/tools/stock-builder#${id}`}
                    className="px-2.5 py-1.5 rounded-lg bg-gray-50 dark:bg-gray-800 hover:bg-th-primary hover:text-white text-[12px] font-semibold transition-colors">
                    {label[id]}
                  </Link>
                ))}
              </div>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

/* -------------------------------- workflow -------------------------------- */

function Workflow({ tools }) {
  const has = (k) => tools.some((t) => t.key === k);
  const pick = (...keys) => keys.filter(has).map((k) => tools.find((t) => t.key === k));
  const steps = [
    { n: '01', title: 'Create', Icon: Wand2, body: 'Generate art or start from your own file.', tools: pick('stockBuilder', 'iconBuilder', 'promptGenerator') },
    { n: '02', title: 'Clean up', Icon: ImageMinus, body: 'Cut out, enlarge and fix what needs fixing.', tools: pick('bgRemover', 'upscaler', 'aiLabelRemover') },
    { n: '03', title: 'Vectorize', Icon: Shapes, body: 'Turn pixels into crisp, editable vectors.', tools: pick('vectorizerPro', 'svgVectorizer', 'epsToJpg') },
    { n: '04', title: 'Describe', Icon: Sparkles, body: 'AI titles and keywords for every site.', tools: pick('generator') },
    { n: '05', title: 'Export', Icon: Download, body: 'CSV, ZIP and the right format, in one go.', tools: pick('converter') },
  ];
  return (
    <section className="bg-th-tint dark:bg-[#0a1a0f] border-y border-th-soft dark:border-gray-800">
      <div className="max-w-6xl mx-auto px-4 py-16 md:py-20">
        <SectionHead eyebrow={<><Upload size={11} /> How it fits together</>} title="From blank canvas to upload CSV."
          sub="Each tool hands off to the next, so a whole batch moves through the pipeline without leaving the site." />
        <ol className="grid md:grid-cols-5 gap-3 relative">
          {steps.map((s) => (
            <li key={s.n} className="relative rounded-2xl bg-white dark:bg-gray-900 border border-gray-100 dark:border-gray-800 p-5">
              <div className="flex items-center justify-between mb-4">
                <span className="w-10 h-10 rounded-xl bg-th-primary text-white flex items-center justify-center"><s.Icon size={18} /></span>
                <span className="text-[22px] font-extrabold text-gray-200 dark:text-gray-700">{s.n}</span>
              </div>
              <p className="text-[15px] font-extrabold">{s.title}</p>
              <p className="text-[12px] text-gray-500 dark:text-gray-400 mt-1 leading-relaxed">{s.body}</p>
              {s.tools.length > 0 && (
                <div className="mt-3 flex flex-wrap gap-1">
                  {s.tools.map((t) => (
                    <Link key={t.key} to={t.to} className="px-2 py-1 rounded-md bg-th-soft text-th-primary-dark dark:bg-green-900/40 dark:text-green-300 text-[10px] font-bold hover:bg-th-primary hover:text-white transition-colors">{t.label}</Link>
                  ))}
                </div>
              )}
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}

/* ------------------------------ privacy band ------------------------------ */

function PrivacyBand() {
  const items = [
    { Icon: Cpu, title: 'Runs in your browser', body: 'Stock Builder, Vectorizer, BG Remover, Converter and more process files on your own device.' },
    { Icon: ShieldCheck, title: 'Your files stay yours', body: 'Browser tools never upload your images. AI tools send only what the job needs.' },
    { Icon: FileSymlink, title: 'Ready-to-sell output', body: 'Big, clean exports with metadata in each stock site’s own format.' },
  ];
  return (
    <section className="max-w-6xl mx-auto px-4 py-16 md:py-20">
      <div className="grid md:grid-cols-3 gap-8">
        {items.map((it) => (
          <div key={it.title}>
            <it.Icon size={22} className="text-th-primary mb-3" />
            <p className="text-[16px] font-extrabold">{it.title}</p>
            <p className="text-[13px] text-gray-500 dark:text-gray-400 mt-1.5 leading-relaxed">{it.body}</p>
          </div>
        ))}
      </div>
    </section>
  );
}

/* ---------------------------- extensions panel ---------------------------- */

function ExtensionsPanel() {
  const exts = [
    { name: 'CSV Tree - AI Metadata', desc: 'Generate metadata straight from any stock site upload page.', Icon: Globe },
    { name: 'Image Assistant', desc: 'Quick edits and one-click downloads while you browse.', Icon: ImageMinus },
  ];
  return (
    <section className="mb-16 rounded-3xl border border-gray-100 dark:border-gray-800 p-6 md:p-8 grid md:grid-cols-[1fr_1.3fr] gap-6 items-center">
      <div>
        <Eyebrow><Puzzle size={11} /> Browser extensions</Eyebrow>
        <h2 className="text-[22px] md:text-[26px] font-extrabold tracking-tight leading-tight">Take CSV Tree to every upload page.</h2>
        <Link to="/extensions" className="mt-4 inline-flex items-center gap-1 text-[13px] font-bold text-th-primary dark:text-green-400 hover:underline">
          See all extensions <ArrowRight size={13} />
        </Link>
      </div>
      <div className="grid sm:grid-cols-2 gap-3">
        {exts.map((e) => (
          <Link key={e.name} to="/extensions" className="rounded-2xl bg-gray-50 dark:bg-gray-900 p-4 hover:shadow-md transition-all">
            <span className="w-9 h-9 rounded-xl bg-th-primary text-white flex items-center justify-center mb-3"><e.Icon size={16} /></span>
            <p className="text-[13px] font-extrabold">{e.name}</p>
            <p className="text-[12px] text-gray-500 dark:text-gray-400 mt-1">{e.desc}</p>
          </Link>
        ))}
      </div>
    </section>
  );
}

/* ---------------------------------- FAQ ---------------------------------- */

function faqItems(freeCredits, studioCount) {
  return [
    { q: 'What is CSV Tree?', a: 'An all-in-one workspace for microstock creators: AI metadata, stock art studios, a vectorizer, an icon builder, background removal, upscaling, conversion and research tools — all in one place.' },
    { q: 'Is it free?', a: `Yes. You get ${freeCredits} free credits when you sign up, and many tools — like the converter, palette and several Stock Builder studios — cost nothing to use. Premium plans unlock the Pro tools and more credits.` },
    { q: 'Which stock sites are supported?', a: 'Adobe Stock, Shutterstock, Freepik, Vecteezy, Depositphotos, 123RF, Dreamstime and a general format that fits any other site.' },
    { q: 'Can I sell what Stock Builder makes?', a: `Yes. The ${studioCount} studios create original artwork on every click — no image is ever generated twice — at 4MP or larger. Always follow each stock site’s own rules for generated content.` },
    { q: 'How good is the Vectorizer?', a: 'Vectorizer Pro fits smooth curves, keeps sharp corners and rebuilds gradients. It handles silhouettes, one-colour and full-colour art, one file or a whole batch.' },
    { q: 'Are my files private?', a: 'Browser tools process files on your own device and never upload them. AI tools send only what the job needs to the selected provider.' },
    { q: 'How many files can I process at once?', a: 'Up to 100 images per metadata batch, with batch modes in the vectorizer, BG remover, converter and Stock Builder bundles.' },
    { q: 'Can I upgrade or cancel later?', a: 'Any time. Upgrades apply straight away; downgrades take effect at the next billing cycle.' },
  ];
}

function FaqSection({ items }) {
  const [open, setOpen] = useState(0);
  return (
    <section className="py-16 md:py-20 grid lg:grid-cols-[0.8fr_1.4fr] gap-10">
      <div>
        <Eyebrow><Plus size={11} /> FAQ</Eyebrow>
        <h2 className="text-[26px] md:text-[34px] font-extrabold tracking-tight leading-[1.1]">Questions, answered.</h2>
        <p className="text-[14px] text-gray-500 dark:text-gray-400 mt-3">Something else? <Link to="/contact" className="text-th-primary font-bold hover:underline">Contact us</Link> — we reply within a day.</p>
      </div>
      <div className="divide-y divide-gray-100 dark:divide-gray-800 border-y border-gray-100 dark:border-gray-800">
        {items.map((it, i) => {
          const isOpen = open === i;
          return (
            <div key={it.q}>
              <button onClick={() => setOpen(isOpen ? -1 : i)} aria-expanded={isOpen}
                className="w-full flex items-center justify-between gap-4 py-4 text-left">
                <span className="text-[15px] font-bold">{it.q}</span>
                <Plus size={16} className={`shrink-0 text-th-primary transition-transform ${isOpen ? 'rotate-45' : ''}`} />
              </button>
              {isOpen && <p className="pb-4 -mt-1 text-[13px] text-gray-500 dark:text-gray-400 leading-relaxed pr-8">{it.a}</p>}
            </div>
          );
        })}
      </div>
    </section>
  );
}

/* -------------------------------- final CTA -------------------------------- */

function FinalCTA({ loggedIn, freeCredits = 50, toolCount }) {
  return (
    <section className="mb-16">
      <div className="relative overflow-hidden rounded-[32px] bg-th-shell text-white px-6 py-14 md:py-16 text-center">
        <div className="absolute -top-32 left-1/2 -translate-x-1/2 w-[620px] h-[320px] rounded-full bg-th-primary opacity-30 blur-[100px]" aria-hidden="true" />
        <div className="relative">
          <h2 className="text-[30px] md:text-[44px] font-extrabold tracking-tight leading-[1.05]">Your next batch starts here.</h2>
          <p className="text-[15px] text-th-shell-text-muted mt-4 max-w-xl mx-auto">
            {loggedIn ? 'Your workspace is ready — jump back in.' : `${toolCount} tools, ${freeCredits} free credits, no card needed.`}
          </p>
          <div className="mt-8 flex flex-wrap justify-center gap-3">
            <PrimaryCta loggedIn={loggedIn} light />
            <a href="#tools" className="inline-flex items-center gap-2 px-6 py-3.5 rounded-full border border-white/25 hover:bg-white/10 text-[13px] font-bold transition-colors">
              Browse tools
            </a>
          </div>
        </div>
      </div>
    </section>
  );
}
