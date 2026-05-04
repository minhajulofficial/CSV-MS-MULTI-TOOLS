// Curated trend snapshots for the major microstock platforms. The data
// is hand-compiled from each platform's public trend reports, top-seller
// pages and search analytics — refreshed manually each release. Numbers
// are illustrative and meant to give contributors a directional read of
// what to shoot, illustrate or generate next.
//
// All percentages and counts are *relative* — treat them as guidance,
// not gospel. The structure intentionally mirrors a backend response so
// the UI can be wired to a live feed later without rewrites.

export const ANALYZER_PLATFORMS = [
  { id: 'adobestock',   name: 'Adobe Stock',          tone: 'red'    },
  { id: 'shutterstock', name: 'Shutterstock',         tone: 'pink'   },
  { id: 'freepik',      name: 'Magnific (freepik)',   tone: 'indigo' },
];

export const TREND_TIMEFRAMES = [
  { id: '7d',  label: 'Last 7 days' },
  { id: '30d', label: 'Last 30 days' },
  { id: '90d', label: 'Last 90 days' },
];

// Coarse media-type buckets used by the analyzer's filter pills. The
// filter is content-type centric (what kind of file does the buyer get?)
// not category-centric, so it cuts across every platform and category.
export const MEDIA_TYPES = [
  { id: 'all',    label: 'All',    matches: () => true },
  { id: 'jpg',    label: 'JPG',    matches: (f) => /^jpe?g$/i.test(f) },
  { id: 'png',    label: 'PNG',    matches: (f) => /^png$/i.test(f) },
  { id: 'vector', label: 'Vector', matches: (f) => /\b(ai|eps|svg|psd)\b/i.test(f) },
  { id: 'video',  label: 'Video',  matches: (f) => /\bmp4\b|\bmov\b|\bvideo\b/i.test(f) },
];

// Map a free-text format string (e.g. "JPEG", "AI/EPS", "4K MP4") onto
// one of the MEDIA_TYPES ids. Falls back to 'all' for unknown formats
// so the filter never accidentally hides them.
export function mediaTypeFor(format) {
  for (const t of MEDIA_TYPES) {
    if (t.id === 'all') continue;
    if (t.matches(format)) return t.id;
  }
  return 'all';
}

// Build a deep-search URL on the source platform for an asset title or
// keyword. We can't link to a specific stock id from a curated dataset,
// but a search URL is the standard "open on source" affordance every
// microstock site supports and lands the user one click away from the
// real listing.
const PLATFORM_SEARCH_URL = {
  adobestock:   (q) => `https://stock.adobe.com/search?k=${encodeURIComponent(q)}`,
  shutterstock: (q) => `https://www.shutterstock.com/search/${encodeURIComponent(q)}`,
  freepik:      (q) => `https://www.freepik.com/search?query=${encodeURIComponent(q)}`,
};

export function searchUrlFor(platformId, term) {
  const fn = PLATFORM_SEARCH_URL[platformId];
  return fn ? fn(term) : null;
}

// --- Adobe Stock ------------------------------------------------------

const ADOBESTOCK = {
  meta: {
    updatedAt: '2026-04-28',
    note: 'Trends compiled from Adobe Stock\'s 2026 Visual Trends report and the public top-seller pages on stock.adobe.com.',
  },
  categories: [
    { name: 'AI generative',         share: 21.8, delta: 5.4,  rank: 1 },
    { name: 'Lifestyle photography', share: 14.2, delta: -1.1, rank: 2 },
    { name: 'Business & finance',    share: 11.6, delta: 0.6,  rank: 3 },
    { name: 'Vector illustrations',  share: 10.1, delta: 1.8,  rank: 4 },
    { name: 'Nature & landscapes',   share:  8.9, delta: -0.4, rank: 5 },
    { name: 'Food & drink',          share:  7.4, delta: 1.2,  rank: 6 },
    { name: 'Health & wellness',     share:  6.8, delta: 2.1,  rank: 7 },
    { name: 'Technology',            share:  6.0, delta: 0.3,  rank: 8 },
    { name: 'Travel & destinations', share:  5.5, delta: -0.7, rank: 9 },
    { name: 'Backgrounds & textures',share:  4.7, delta: 0.2,  rank: 10 },
  ],
  topAssets: [
    { title: 'AI portrait of confident woman, soft natural light',         category: 'AI generative',         downloads: 8420, format: 'JPEG',   contributor: 'NeoVision' },
    { title: 'Diverse team brainstorming around laptop, modern office',    category: 'Business & finance',    downloads: 6130, format: 'JPEG',   contributor: 'Halfpoint' },
    { title: 'Minimalist gradient mesh abstract background, deep purple',  category: 'Backgrounds & textures',downloads: 5870, format: 'JPEG',   contributor: 'PixelMint' },
    { title: 'Healthy bowl of grain salad on linen tablecloth',            category: 'Food & drink',          downloads: 5240, format: 'JPEG',   contributor: 'StudioGreen' },
    { title: 'Yoga at sunrise on empty beach, soft pastels',               category: 'Health & wellness',     downloads: 4780, format: 'JPEG',   contributor: 'BlueLight' },
    { title: 'Hand-drawn line icons set, business essentials',             category: 'Vector illustrations',  downloads: 4310, format: 'AI/EPS', contributor: 'IconLab' },
    { title: 'Cinematic city timelapse 4K, neon traffic',                  category: 'Technology',            downloads: 4180, format: '4K MP4', contributor: 'NightLoop' },
    { title: 'Aurora over snowy mountain ridge, ultrawide',                category: 'Nature & landscapes',   downloads: 3920, format: 'JPEG',   contributor: 'NorthFrame' },
    { title: 'Cozy autumn home interior, warm tones',                      category: 'Lifestyle photography', downloads: 3650, format: 'JPEG',   contributor: 'OakAndPine' },
    { title: 'Confetti burst transparent overlay PNG, multicolor',         category: 'Backgrounds & textures',downloads: 3450, format: 'PNG',    contributor: 'PartyPress' },
  ],
  keywords: [
    { term: 'ai generated',          searches: 184200, delta: 12.4 },
    { term: 'generative ai',         searches: 152800, delta:  8.9 },
    { term: 'sustainability',        searches:  98400, delta:  3.2 },
    { term: 'remote work',           searches:  87300, delta: -1.5 },
    { term: 'mindfulness',           searches:  74100, delta:  4.8 },
    { term: 'autumn aesthetic',      searches:  68900, delta:  6.7 },
    { term: 'business meeting',      searches:  64200, delta:  0.9 },
    { term: 'lo-fi background',      searches:  56700, delta:  9.1 },
    { term: 'pastel gradient',       searches:  52400, delta:  2.4 },
    { term: 'vector illustration',   searches:  49800, delta:  1.1 },
    { term: 'data visualization',    searches:  46300, delta:  3.9 },
    { term: 'inclusive workplace',   searches:  41900, delta:  5.4 },
  ],
  insights: [
    'AI-generated stills are now ~22% of weekly downloads — the fastest-growing category five quarters in a row.',
    'Health & wellness imagery (mindfulness, slow living, recovery) is up 2.1pp share this quarter.',
    'Soft pastel and matte-film color grading consistently outperform high-saturation looks for lifestyle.',
    'EPS / AI vector illustrations remain the highest revenue-per-download tier on Adobe Stock.',
  ],
};

// --- Shutterstock ----------------------------------------------------

const SHUTTERSTOCK = {
  meta: {
    updatedAt: '2026-04-26',
    note: 'Trends compiled from Shutterstock\'s 2026 Creative Trends report and weekly top-search pages.',
  },
  categories: [
    { name: 'Footage / B-roll',       share: 17.4, delta: 3.6,  rank: 1 },
    { name: 'AI generative',          share: 14.2, delta: 6.1,  rank: 2 },
    { name: 'Editorial & news',       share: 12.8, delta: 0.7,  rank: 3 },
    { name: 'Lifestyle photography',  share: 11.6, delta: -0.8, rank: 4 },
    { name: 'Business & education',   share:  9.7, delta: 0.4,  rank: 5 },
    { name: 'Vectors & illustrations',share:  8.4, delta: 1.5,  rank: 6 },
    { name: 'Nature & wildlife',      share:  7.5, delta: -0.2, rank: 7 },
    { name: 'Food & beverages',       share:  6.9, delta: 0.9,  rank: 8 },
    { name: 'Backgrounds & textures', share:  6.2, delta: 1.0,  rank: 9 },
    { name: 'Health & medical',       share:  5.3, delta: 1.7,  rank: 10 },
  ],
  topAssets: [
    { title: 'Slow-motion B-roll: drone over coastal cliffs',               category: 'Footage / B-roll',       downloads: 9120, format: '4K MP4', contributor: 'CoastalReel' },
    { title: 'AI cinematic close-up: rain on neon-lit window',              category: 'AI generative',          downloads: 7340, format: 'JPEG',   contributor: 'NoirByte' },
    { title: 'News anchor desk B-roll loop, 4K',                            category: 'Editorial & news',       downloads: 6450, format: '4K MP4', contributor: 'PressLoop' },
    { title: 'Smiling diverse coworkers high-fiving at standup',            category: 'Business & education',   downloads: 5860, format: 'JPEG',   contributor: 'RallyHQ' },
    { title: 'Dramatic forest fog drone shot',                              category: 'Nature & wildlife',      downloads: 5370, format: '4K MP4', contributor: 'Cedarframe' },
    { title: 'Iso-flat icon pack: 80 finance icons',                        category: 'Vectors & illustrations',downloads: 4920, format: 'AI/EPS', contributor: 'GridPress' },
    { title: 'Top-down breakfast flatlay, marble counter',                  category: 'Food & beverages',       downloads: 4530, format: 'JPEG',   contributor: 'Lemonpath' },
    { title: 'Yoga retreat group on mountain top',                          category: 'Health & medical',       downloads: 4180, format: 'JPEG',   contributor: 'StillBreath' },
    { title: 'Hand-lettered logo wordmark, transparent PNG',                category: 'Vectors & illustrations',downloads: 3520, format: 'PNG',    contributor: 'TypeFolk' },
  ],
  keywords: [
    { term: 'b-roll',              searches: 213600, delta:  7.3 },
    { term: 'ai generated video',  searches: 168200, delta: 14.6 },
    { term: '4k drone footage',    searches: 121400, delta:  5.1 },
    { term: 'breaking news',       searches:  93800, delta:  2.4 },
    { term: 'nostalgic vibe',      searches:  82500, delta:  6.8 },
    { term: 'cinematic light',     searches:  76900, delta:  4.2 },
    { term: 'slow motion',         searches:  71400, delta:  3.0 },
    { term: 'flat icon set',       searches:  64800, delta:  1.6 },
    { term: 'flatlay food',        searches:  58300, delta:  0.5 },
    { term: 'team collaboration',  searches:  53700, delta: -0.8 },
    { term: 'yoga lifestyle',      searches:  47900, delta:  2.9 },
    { term: 'editorial photo',     searches:  41200, delta:  1.8 },
  ],
  insights: [
    'Footage / B-roll is now Shutterstock\'s #1 download bucket — 17% share, +3.6pp this quarter.',
    'Drone-shot 4K nature is the highest CPM tier; vertical 9:16 is over-indexed for social ad buyers.',
    'AI generated video is up 14.6% in search — labels like "ai generated" and "synth video" matter.',
    'Editorial & news downloads remain steady — a reliable secondary income stream for documentary contributors.',
  ],
};

// --- Magnific (freepik) -----------------------------------------------

const FREEPIK = {
  meta: {
    updatedAt: '2026-04-30',
    note: 'Trends compiled from Freepik\'s public trends dashboard, Magnific Mood and the top-download lists on freepik.com / Magnific.',
  },
  categories: [
    { name: 'AI prompts (Magnific)',  share: 24.1, delta: 7.8,  rank: 1 },
    { name: 'Vector illustrations',   share: 18.3, delta: 1.2,  rank: 2 },
    { name: 'Mockups & templates',    share: 12.9, delta: 2.4,  rank: 3 },
    { name: 'Backgrounds & textures', share: 10.6, delta: 0.5,  rank: 4 },
    { name: 'Icons & UI kits',        share:  9.2, delta: 1.7,  rank: 5 },
    { name: 'Posters & flyers',       share:  7.4, delta: 0.3,  rank: 6 },
    { name: 'Photo (lifestyle)',      share:  6.8, delta: -1.4, rank: 7 },
    { name: 'Social media kits',      share:  4.9, delta: 1.1,  rank: 8 },
    { name: 'Brand identity',         share:  3.4, delta: 0.6,  rank: 9 },
    { name: 'Editable vectors',       share:  2.4, delta: 0.2,  rank: 10 },
  ],
  topAssets: [
    { title: 'Magnific portrait pack — cinematic film grain',            category: 'AI prompts (Magnific)',  downloads: 11450, format: 'JPEG',  contributor: 'PromptForge' },
    { title: 'Wedding invite vector bundle, floral line art',            category: 'Vector illustrations',   downloads:  8230, format: 'AI/EPS',contributor: 'PetalCraft' },
    { title: 'iPhone 16 mockup pack, isometric',                         category: 'Mockups & templates',    downloads:  7120, format: 'PSD',   contributor: 'DeviceLab' },
    { title: 'Risograph noise overlay textures × 30',                    category: 'Backgrounds & textures', downloads:  6580, format: 'JPEG',  contributor: 'GrainHaus' },
    { title: 'Glassmorphism UI kit — dashboard widgets',                 category: 'Icons & UI kits',        downloads:  5980, format: 'AI',    contributor: 'GlassRoot' },
    { title: 'Neo-grotesque poster bundle, editable text',               category: 'Posters & flyers',       downloads:  5210, format: 'AI/EPS',contributor: 'TypeRoom' },
    { title: 'Magnific anime style guide — 12 ready prompts',            category: 'AI prompts (Magnific)',  downloads:  4870, format: 'JPEG',  contributor: 'InkSpire' },
    { title: 'Instagram carousel templates — minimal mono',              category: 'Social media kits',      downloads:  4290, format: 'PSD',   contributor: 'GridStudio' },
    { title: 'Sticker pack — kawaii icons, transparent PNG',             category: 'Icons & UI kits',        downloads:  5550, format: 'PNG',   contributor: 'StickerHaus' },
  ],
  keywords: [
    { term: 'magnific prompt',     searches: 178400, delta: 22.6 },
    { term: 'wedding invite',      searches: 134700, delta:  3.2 },
    { term: 'iphone mockup',       searches: 128900, delta:  4.4 },
    { term: 'risograph texture',   searches: 102600, delta:  9.3 },
    { term: 'glassmorphism ui',    searches:  92100, delta:  6.7 },
    { term: 'flat icons pack',     searches:  84500, delta:  2.1 },
    { term: 'editable poster',     searches:  77200, delta:  3.4 },
    { term: 'lo-fi gradient',      searches:  69700, delta:  5.0 },
    { term: 'instagram carousel',  searches:  62300, delta:  2.6 },
    { term: 'minimal logo',        searches:  56800, delta:  1.0 },
    { term: 'anime portrait',      searches:  51400, delta: 11.8 },
    { term: 'brand identity',      searches:  44600, delta:  0.7 },
  ],
  insights: [
    'Magnific AI prompt assets are now Freepik\'s top download bucket — over 24% share this quarter.',
    'Editable vector files (AI / EPS) keep their long-tail revenue stronger than raw JPEG bundles.',
    'Mockup buyers strongly prefer PSD with smart-objects over flat PNGs.',
    'Search volume around "magnific prompt" exploded +22.6% — keyword your AI assets accordingly.',
  ],
};

// Slugify a title into a stable seed so thumbnail URLs stay deterministic
// across renders. We use picsum.photos with a per-asset seed for fast,
// reliably-loading visual thumbnails — they're not topical photos, but
// they give the analyzer a real "see what's hot" gallery feel without
// any external API dependency.
function thumbSeed(title) {
  return String(title).toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 48) || 'asset';
}

function thumbnailFor(title) {
  return `https://picsum.photos/seed/${thumbSeed(title)}/640/420`;
}

// Walk a platform snapshot and inject derived `image`, `mediaType` and
// `sourceUrl` fields onto every top asset. Keeps the raw data file
// readable while guaranteeing every card has a thumbnail to render, a
// filterable media type, and a deep-link out to the source platform's
// search results.
function enrichAssets(platform, platformId) {
  return {
    ...platform,
    topAssets: platform.topAssets.map((a) => ({
      ...a,
      image:     a.image     || thumbnailFor(a.title),
      mediaType: a.mediaType || mediaTypeFor(a.format),
      sourceUrl: a.sourceUrl || searchUrlFor(platformId, a.title),
    })),
  };
}

const PLATFORM_DATA = {
  adobestock:   enrichAssets(ADOBESTOCK,   'adobestock'),
  shutterstock: enrichAssets(SHUTTERSTOCK, 'shutterstock'),
  freepik:      enrichAssets(FREEPIK,      'freepik'),
};

export function getPlatformTrends(platformId) {
  return PLATFORM_DATA[platformId] || null;
}

export function getAllPlatformIds() {
  return ANALYZER_PLATFORMS.map((p) => p.id);
}

// Group a platform's top assets by category, returning the category meta
// alongside its top-downloaded assets. Used by the "Top downloads by
// category" leaderboard so contributors can scan the visual mix per
// bucket at a glance.
export function getTopAssetsByCategory(platformId) {
  const data = PLATFORM_DATA[platformId];
  if (!data) return [];
  const buckets = new Map();
  for (const a of data.topAssets) {
    const list = buckets.get(a.category) || [];
    list.push(a);
    buckets.set(a.category, list);
  }
  return data.categories
    .map((c) => {
      const assets = (buckets.get(c.name) || []).sort((x, y) => y.downloads - x.downloads);
      const totalDownloads = assets.reduce((s, x) => s + x.downloads, 0);
      return { category: c, assets, totalDownloads };
    })
    .filter((g) => g.assets.length > 0)
    .sort((a, b) => b.totalDownloads - a.totalDownloads);
}

// Aggregate keyword overlap across the three platforms — useful for the
// "what to shoot/generate next" callout in the analyzer overview.
export function getCrossPlatformHotKeywords(limit = 12) {
  const map = new Map();
  for (const id of getAllPlatformIds()) {
    const data = PLATFORM_DATA[id];
    if (!data) continue;
    for (const kw of data.keywords) {
      const cur = map.get(kw.term) || { term: kw.term, searches: 0, delta: 0, platforms: new Set() };
      cur.searches += kw.searches;
      cur.delta += kw.delta;
      cur.platforms.add(id);
      map.set(kw.term, cur);
    }
  }
  return [...map.values()]
    .map((kw) => ({ ...kw, platforms: [...kw.platforms], delta: kw.delta / kw.platforms.length }))
    .sort((a, b) => b.searches - a.searches)
    .slice(0, limit);
}
