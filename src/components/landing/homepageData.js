// Homepage showcase data + pure logic (demo approved 2026-12-26).
//
// This module is deliberately dependency-free: the caller (Landing.jsx)
// passes the canonical registry (TOOL_META / DEFAULT_TOOLS / getToolOrder
// from services/userService) in, so visibility, ordering and badges always
// follow the admin's live settings exactly like the current homepage grid
// and the /tools page do. Unit tests import this file directly in Node.
//
// The dropped SVG tool (svgVectorizer) is intentionally NOT in the showcase:
// the user dropped it on 2026-12-06. It stays in the registry / settings /
// routes untouched — this is a homepage-only exclusion.

export const SHOWCASE_CATEGORIES = [
  { id: 'all', label: 'All tools' },
  { id: 'ai', label: '🤖 AI & Create' },
  { id: 'design', label: '🎨 Design Studio' },
  { id: 'video', label: '🎬 Video & Motion' },
  { id: 'convert', label: '🔄 Convert & Clean' },
  { id: 'research', label: '📈 Research & More' },
];

// The 30 demo cards: registry key, demo category, mini-interface mock type
// and accent gradient. Label / route / tagline come from TOOL_META at
// render time (single source of truth), never duplicated here.
export const SHOWCASE_TOOLS = [
  // AI & Create
  { key: 'generator', cat: 'ai', mock: 'meta', hue: '#059669,#34d399' },
  { key: 'promptGenerator', cat: 'ai', mock: 'prompt', hue: '#7c3aed,#c084fc' },
  { key: 'bgRemover', cat: 'ai', mock: 'checker', hue: '#f97316,#f43f5e' },
  { key: 'upscaler', cat: 'ai', mock: 'ba', hue: '#0ea5e9,#22d3ee' },
  { key: 'iconBuilder', cat: 'ai', mock: 'icons', hue: '#f59e0b,#f97316' },
  { key: 'vectorizerPro', cat: 'ai', mock: 'vector', hue: '#db2777,#f472b6' },
  { key: 'flowAiPro', cat: 'ai', mock: 'flow', hue: '#b45309,#facc15' },
  { key: 'stockBuilder', cat: 'ai', mock: 'swatches', hue: '#059669,#84cc16' },
  // Design Studio
  { key: 'bento', cat: 'design', mock: 'bento', hue: '#6366f1,#a5b4fc' },
  { key: 'palette', cat: 'design', mock: 'palette', hue: '#ef4444,#f59e0b' },
  { key: 'ascii', cat: 'design', mock: 'ascii', hue: '#111827,#10B981' },
  { key: 'ditherStudio', cat: 'design', mock: 'dots', hue: '#334155,#94a3b8' },
  { key: 'halftoneStudio', cat: 'design', mock: 'dots2', hue: '#0f766e,#2dd4bf' },
  { key: 'backgroundMaker', cat: 'design', mock: 'mesh', hue: '#8b5cf6,#38bdf8' },
  { key: 'knitStudio', cat: 'design', mock: 'knit', hue: '#be185d,#fb7185' },
  { key: 'creativeStudio', cat: 'design', mock: 'shader', hue: '#312e81,#db2777' },
  { key: 'studio3d', cat: 'design', mock: 'cube', hue: '#0369a1,#67e8f9' },
  // Video & Motion
  { key: 'cartoonStory', cat: 'video', mock: 'voice', hue: '#059669,#f59e0b' },
  { key: 'videoMaker', cat: 'video', mock: 'frames', hue: '#dc2626,#fb923c' },
  { key: 'animationStudio', cat: 'video', mock: 'frames', hue: '#7c2d12,#f59e0b' },
  { key: 'mapCreator', cat: 'video', mock: 'map', hue: '#047857,#34d399' },
  { key: 'videoUpscaler', cat: 'video', mock: 'ba', hue: '#1d4ed8,#38bdf8' },
  // Convert & Clean
  { key: 'converter', cat: 'convert', mock: 'convert', hue: '#0891b2,#22d3ee' },
  { key: 'aiLabelRemover', cat: 'convert', mock: 'label', hue: '#65a30d,#a3e635' },
  { key: 'epsToJpg', cat: 'convert', mock: 'convert', hue: '#9333ea,#e879f9' },
  { key: 'imageToPsd', cat: 'convert', mock: 'layers', hue: '#1e40af,#60a5fa' },
  { key: 'pdfTools', cat: 'convert', mock: 'doc', hue: '#b91c1c,#f87171' },
  // Research & More
  { key: 'adobeTracker', cat: 'research', mock: 'bars', hue: '#7c3aed,#38bdf8' },
  { key: 'keywordTool', cat: 'research', mock: 'meta', hue: '#0d9488,#5eead4' },
  { key: 'usefulLinks', cat: 'research', mock: 'links', hue: '#475569,#94a3b8' },
];

// Featured carousel (demo's 6). A slide whose tool the admin has disabled
// simply drops out — the carousel never links to a disabled tool.
export const FEATURED_SLIDES = [
  { key: 'generator', tag: '⭐ Most used', mock: 'meta', gradient: 'linear-gradient(135deg,#065f46,#10B981)', desc: 'Drop a batch of images, get upload-ready titles, 49 keywords and descriptions for Adobe Stock, Shutterstock, Freepik and five more platforms.' },
  { key: 'cartoonStory', tag: '🎙 Bangla AI voice', mock: 'voice', gradient: 'linear-gradient(135deg,#92400e,#f59e0b)', desc: 'One idea becomes a full 2D cartoon: AI writes the story, designs characters and voices every line in Bangla — export MP4 for YouTube & Shorts.' },
  // The tag carries no studio count here: buildFeatured injects the live
  // enabled-studio count, so the claim can never drift from settings
  // (the registry holds more studios than may be enabled live).
  { key: 'stockBuilder', tag: '🎨 Stock studios', mock: 'swatches', gradient: 'linear-gradient(135deg,#4c1d95,#8b5cf6)', desc: 'Neon, patterns, posters, textures, occasions — procedural studios where every Generate is a brand-new, sellable image.' },
  { key: 'bgRemover', tag: '✂️ One click', mock: 'checker', gradient: 'linear-gradient(135deg,#9a3412,#f97316)', desc: 'Clean cutouts for product shots and stock elements, right in your browser — no uploads to a stranger’s server.' },
  { key: 'upscaler', tag: '🔍 Free upscale', mock: 'ba', gradient: 'linear-gradient(135deg,#075985,#0ea5e9)', desc: '2×–6× enlargement, free of charge: instant Fast mode or AI Real-ESRGAN for print-ready detail.' },
  { key: 'videoMaker', tag: '🎬 22 templates', mock: 'frames', gradient: 'linear-gradient(135deg,#881337,#e11d48)', desc: 'Reels, Shorts, stories and ads from animated templates — rendered to MP4 entirely in your browser.' },
];

// Marquee words; the studio count is the live enabled-studio count from
// settings, never a hardcoded number (copy-fix 2026-12-26: static "33"
// drifted from the 32 studios actually enabled live).
export function marqueeWords(studioCount) {
  const n = Number(studioCount) || 0;
  return [
    'Metadata', 'BG Remover', 'Upscaler', 'Cartoon Voice', 'Stock Builder',
    'Vectorizer', 'Icon Sets', 'Prompt AI', 'Adobe Tracker', 'Video Maker',
    n > 0 ? `${n} Studios` : 'Stock Studios', 'Batch CSV',
  ];
}

// Back-compat export (numberless); HeroSection uses marqueeWords(count).
export const MARQUEE_WORDS = marqueeWords();

export const STOCK_SWATCH_HUES = [
  '#f59e0b,#ef4444', '#0ea5e9,#6366f1', '#10B981,#84cc16', '#db2777,#f472b6',
  '#111827,#059669', '#7c3aed,#38bdf8', '#f97316,#facc15', '#0d9488,#5eead4',
];

// Effective per-tool config: code defaults with the admin's saved settings
// spread over them (same merge the current homepage ToolsGrid uses).
export function toolCfg(settings, defaults, key) {
  return { ...(defaults?.[key] || {}), ...((settings?.tools || {})[key] || {}) };
}

export function isToolVisible(cfg) {
  return cfg.enabled !== false && cfg.accessLevel !== 'disabled';
}

// Honest access badge for a card. Credit cost wins (a tool that charges
// per run must say so even when it opens without an account); otherwise
// sign-in-gated tools say "Sign in" to signed-out visitors and "Open tool"
// once signed in / when public. Premium is flagged separately.
export function badgeFor(cfg, loggedIn) {
  const cost = Number(cfg.cost) || 0;
  if (cost > 0) {
    return { kind: 'credit', label: `${cost} credit${cost === 1 ? '' : 's'} / run` };
  }
  if (cfg.requireLogin !== false && !loggedIn) {
    return { kind: 'signin', label: 'Sign in' };
  }
  return { kind: 'open', label: 'Open tool' };
}

// Build the visible showcase cards in admin order (orderOf = getToolOrder
// from userService; ties keep the demo's list order). Cards for tools the
// admin disabled — Bento Builder by code default — are hidden until the
// admin enables them; nothing here changes settings.
export function buildShowcase(settings, { meta, defaults, orderOf, loggedIn = false }) {
  return SHOWCASE_TOOLS
    .map((entry, i) => {
      const cfg = toolCfg(settings, defaults, entry.key);
      const m = meta?.[entry.key] || {};
      return {
        ...entry,
        i,
        cfg,
        label: m.label || entry.key,
        route: m.route || '/',
        tagline: m.tagline || '',
        badge: badgeFor(cfg, loggedIn),
        premium: cfg.accessLevel === 'premium',
        featured: !!cfg.featured,
        order: orderOf ? orderOf(settings, entry.key) : i,
      };
    })
    .filter((t) => isToolVisible(t.cfg))
    .sort((a, b) => (a.order - b.order) || (a.i - b.i));
}

export function buildFeatured(settings, { meta, defaults, studioCount }) {
  const n = Number(studioCount) || 0;
  return FEATURED_SLIDES
    .map((slide) => {
      const cfg = toolCfg(settings, defaults, slide.key);
      const m = meta?.[slide.key] || {};
      return {
        ...slide,
        // Live enabled-studio count, same number the hero pill, counter
        // and stock rail show — one source, no drift.
        tag: slide.key === 'stockBuilder' && n > 0 ? `🎨 ${n} studios` : slide.tag,
        cfg,
        label: m.label || slide.key,
        route: m.route || '/',
      };
    })
    .filter((s) => isToolVisible(s.cfg));
}

// Corrected FAQ copy (demo): right providers, no "always free" overclaim,
// redeem mentioned, trial never promised (it ships OFF).
export function homepageFaqs(freeCredits = 50, studioCount) {
  const n = Number(studioCount) || 0;
  const studioPhrase = n > 0 ? `a ${n}-studio` : 'a multi-studio';
  return [
    { q: 'What is CSV Tree?', a: `An all-in-one toolkit for microstock contributors: AI metadata, background removal, upscaling, ${studioPhrase} Stock Image Builder, vector and icon tools, Bangla cartoon video, converters and research tools — one workspace, mostly running in your browser.` },
    { q: 'Is CSV Tree free?', a: `Signing up is free and includes ${freeCredits} credits. Many tools (upscaler, converter, palette, ASCII, Stock Builder and more) run free of charge after sign-in; AI generation tools cost credits per successful run. A few tools open without an account.` },
    { q: 'Which AI providers power it?', a: 'You connect your own free API keys through a short guided quest: Cloudflare, Groq, Gemini and OpenRouter for text/vision, plus Azure Speech for Bangla neural voice. Your keys, your quota — verified before they are ever shared with the community vault.' },
    { q: 'Which stock platforms are supported?', a: 'Metadata is optimized for Adobe Stock, Shutterstock, Magnific (Freepik), Vecteezy, Depositphotos, 123RF, Dreamstime and a generic format for everywhere else.' },
    { q: 'Can it really make Bangla cartoon videos?', a: 'Yes. Cartoon Story Maker writes the story, designs characters, voices every line with Bangla neural voices (নাবনিতা, প্রদীপ and more), adds lip-sync and speech bubbles, then exports MP4. You can also bring your own script, SRT and voice-over.' },
    { q: 'I have a redeem code — where do I use it?', a: 'Sign in, then apply your code from the pricing or credits page. The plan, days and credits activate instantly.' },
  ];
}
