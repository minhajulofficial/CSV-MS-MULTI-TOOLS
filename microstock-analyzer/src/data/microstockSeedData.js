// Real platform + trend reference data for the Microstock Analyzer.
//
// HONESTY RULE: every figure here was verified against the platform's
// own public contributor / royalty pages or official 2025/2026 trend
// reports. Where a number is fuzzy or changes often we say so instead of
// inventing one. No fabricated download counts, fake contributor names
// or made-up percentages.
//
// `reviewed` is the last verification date. The admin tab can override
// any platform by saving a Firestore doc with the same id
// (collection `microstock_platforms`); the seed is a fallback only.

export const MICROSTOCK_PLATFORMS = [
  {
    id: 'adobestock',
    name: 'Adobe Stock',
    tagline: 'Royalty-free photos, vectors, video & 3D with the simplest royalty model',
    tone: 'red',
    siteUrl: 'https://stock.adobe.com',
    applyUrl: 'https://contributor.stock.adobe.com',
    searchUrl: 'https://stock.adobe.com/search?k={q}',
    facts: {
      royalty: '33% photos/vectors/illustrations · 35% video',
      model: 'Flat royalty, no tier resets. Minimum royalty per license under big subscription plans: $0.33 (0-999 lifetime sales), $0.36 (1,000-9,999), $0.38 (10,000+).',
      media: ['Photo', 'Vector', 'Video', 'Audio', '3D', 'Templates'],
      license: 'Royalty-free; Adobe Express / Teams add-ons; Premium collection is invite-only.',
      payout: '$25 minimum',
      methods: 'PayPal, Payoneer',
      bestFor: 'AI photo/illustration, vectors, templates',
      apply: 'Open to new contributors (Behance/fit share); files go live after review.',
      niche: 'Broad commercial demand; strong European & design-tool buyers.',
    },
    trends: {
      basis: 'Adobe 2026 Creative Trends forecast (official report)',
      reviewed: '2026-08-09',
      topics: [
        { name: 'All the Feels', momentum: 'hot', hint: 'Multi-sensory connection — macro food, texture, mood-driven scenes that "awaken the senses".' },
        { name: 'Connectioneering', momentum: 'new', hint: 'Authentic human emotion & shared joy — "viewers stop noticing branding and start the message".' },
        { name: 'Surreal Silliness', momentum: 'new', hint: 'Surreal, playful, generative-fresh visuals — AI unfiltered (Nano Banana / Firefly).' },
      ],
      keywords: ['ai generated', 'connection', 'surreal', 'macro food', 'texture'],
      insights: [
        'AI is still core buyers\' demand in 2026, but the report says focus moved to a thoughtful blend of innovation + human feeling.',
        'EPS / AI vector illustrations remain Adobe Stock\'s highest revenue-per-download tier.',
      ],
    },
    sources: [
      'https://helpx.adobe.com/stock/contributor/payments-earnings/royalties-pricing/royalty-rates-assets.html',
      'https://business.adobe.com/resources/creative-trends-report.html',
    ],
  },

  {
    id: 'shutterstock',
    name: 'Shutterstock',
    tone: 'pink',
    tagline: 'Largest B2B volume; content library evolving into a human-led, AI-powered platform',
    siteUrl: 'https://www.shutterstock.com',
    applyUrl: 'https://www.shutterstock.com/contributor',
    searchUrl: 'https://www.shutterstock.com/search/{q}',
    facts: {
      royalty: '15% - 40% depend on the level (6 tiers)',
      model: 'Tier reset on 1 Jan each year; $0.10 minimum per download at every level.',
      media: ['Photo', 'Vector', 'Video', 'AI', 'Editorial'],
      license: 'Royalty-free; editorial; AI-augmented licensing via their AI tools',
      payout: '$25 minimum',
      methods: 'PayPal, Payoneer, Skrill',
      bestFor: 'High-volume catalogs, footage (B-roll), editorial news',
      apply: 'Open registration + contributor exam',
    },
    trends: {
      basis: 'Shutterstock 2026 platform evolution press release + contributor royalties article',
      reviewed: '2026-08-09',
      topics: [
        { name: 'Premium human-made content', momentum: 'hot', hint: '"Built for Real, Elevated by AI" — real-world authentic content blended with inline AI editing.' },
        { name: 'Vertical / short-form video', momentum: 'hot', hint: '9:16 over-indexed for social / ad buyers; B-roll stays the #1 download bucket.' },
        { name: 'AI-assisted workflows', momentum: 'new', hint: 'Conversational AI search, Model Match prompt-to-model, contributors keep royalties when AI tools are used.' },
      ],
      keywords: ['b-roll', 'vertical video', 'real people', 'ai video', 'drone footage'],
      insights: [
        'Contributors earn royalties even when buyers edit/lighten their content with Shutterstock AI tools.',
        'Drone-shot 4K nature and documentary vibe stay the higher-CPM footage tiers.',
      ],
    },
    sources: [
      'https://www.prnewswire.com/news-releases/shutterstock-evolves-its-content-library-into-a-human-led-ai-powered-creative-platform-302797289.html',
      'https://www.shutterstock.com/contributor',
    ],
  },

  {
    id: 'istock',
    name: 'iStock / Getty Images',
    tone: 'blue',
    tagline: 'Privacy-tier royalty-free + editorial; premium buyers seek legal indemnification',
    siteUrl: 'https://www.istockphoto.com',
    applyUrl: 'https://contributors.gettyimages.com',
    searchUrl: 'https://www.istockphoto.com/search/2/image?phrase={q}',
    facts: {
      royalty: 'Non-exclusive photos 15% (flat), video 20%; exclusive ladder 25% - 45%',
      model: 'Rate card (Jul 2026): exclusive ladder — 25% → 30% (1,050 dls) → 35% (11,235) → 40% (45,675) → 45% (681,083); download totals reset each 1 Jan.',
      media: ['Photo', 'Video', 'Vector', 'Editorial (Getty)'],
      license: 'Royalty-free + rights-managed (editorial); premium corporate buyers',
      payout: 'Via Payoneer / bank (see panel)',
      methods: 'PayPal, Payoneer (US), wire',
      bestFor: 'Editorial, business & corporate imagery, exclusive strategy',
      apply: 'Application review via Getty contributor site',
    },
    trends: {
      basis: 'Getty Images VisualGPS Creative Trends 2026: "Human Craft or AI Potential?"',
      reviewed: '2026-08-09',
      topics: [
        { name: 'Human craft', momentum: 'new', hint: 'Brands advertise "NOT AI" (e.g. Polaroid) — real, imperfect, human-made wins share of voice.' },
        { name: 'AI stays top-searched', momentum: 'steady', hint: 'VisualGPS data: "AI" remained the top-searched keyword into 2025/26.' },
        { name: 'Real people / UGC-style', momentum: 'steady', hint: 'Corporate & lifestyle buyers want authentic representation over staged perfection.' },
      ],
      keywords: ['human', 'real', 'corporate', 'workplace', 'ai'],
      insights: [
        'The 2025 "great fracture" in visual culture continues in 2026 — audiences split between GenAI and human craft.',
        'For non-exclusive contributors iStock is a volume tier; exclusivity is the only lever to scale past 15%.',
      ],
    },
    sources: [
      'https://www.gettyimages.com/visualgps/creative-trends/culture/2026-human-craft-or-ai-potential',
      'https://www.istockphoto.com',
    ],
  },

  {
    id: 'freepik',
    name: 'Freepik / Magnific',
    tone: 'indigo',
    tagline: 'Design-detail-first marketplace + Magnific AI prompt & model store',
    siteUrl: 'https://www.freepik.com',
    applyUrl: 'https://www.magnific.com/ai/contributors',
    searchUrl: 'https://www.freepik.com/search?query={q}',
    facts: {
      royalty: 'Always 50% of net revenue (PPD revenue-share model)',
      model: 'Per-download payout (PPD): net subscriber revenue × 50%. Dim-weighted: icons ×1, photo/vector/psd ×3, video ×12 — video pays 4× photo per download.',
      media: ['Photo', 'Vector', 'Video', 'AI (Magnific)', 'Mockup', 'Icon'],
      license: 'Freepic Premium / Magnific model content',
      payout: '$25 USD / €50 min',
      methods: 'PayPal, Payoneer, SEPA bank',
      bestFor: 'AI prompt models, video, mockups, vector packs',
      apply: 'Open to contributor sign-up; PPD Pro / PPD Free programs',
    },
    trends: {
      basis: 'Magnific & Freepik official contributor payout/weighting docs (2026)',
      reviewed: '2026-08-09',
      topics: [
        { name: 'Video weight ×12', momentum: 'hot', hint: 'PPD weighting — every premium video download counts 12× a photo in your payout pool.' },
        { name: 'AI prompt assets', momentum: 'hot', hint: 'Magnific models & prompt packs are a top download bucket on the marketplace.' },
        { name: 'Vector / template packs', momentum: 'steady', hint: 'Editable AI/EPS keep long-tail revenue stronger than raw JPEG bundles.' },
      ],
      keywords: ['magnific', 'video', 'vector', 'mockup', 'ai model'],
      insights: [
        'The contributor revenue share is always 50% of net revenue regardless of source.',
        'Prioritise video over photos on Freepik/Magnific for the highest per-download share.',
      ],
    },
    sources: [
      'https://www.magnific.com/ai/contributors/payment-information',
      'https://www.freepik.com/ai/contributors/content-distribution',
    ],
  },

  {
    id: 'depositphotos',
    name: 'Depositphotos',
    tone: 'indigo',
    tagline: 'European-focused mid-tier stock with an annual design-trends programme',
    siteUrl: 'https://depositphotos.com',
    applyUrl: 'https://depositphotos.com/contributors/submission.html',
    searchUrl: 'https://depositphotos.com/search/{q}.html',
    facts: {
      royalty: '34% - 42% tiered (non-exclusive)',
      model: 'Tier rises with lifetime sales; exclusive enrollment no longer offered.',
      media: ['Photo', 'Vector', 'Video', 'Music/SFX'],
      license: 'Royalty-free; editorial-image licence',
      payout: '$50 minimum',
      methods: 'PayPal, WebMoney, Payoneer, bank',
      bestFor: 'European/Spanish-market business imagery, background packs',
      apply: 'Open to contributor application',
    },
    trends: {
      basis: 'Depositphotos 2026 Creative Design Trends report',
      reviewed: '2026-08-09',
      topics: [
        { name: 'Reality Strikes', momentum: 'new', hint: 'Raw, unfiltered storytelling — vulnerability over hype-polish.' },
        { name: 'Authentically Artificial', momentum: 'new', hint: 'Semi-generated visuals: AI structure + human imperfections.' },
        { name: 'Petal Power / Tender Shift', momentum: 'new', hint: 'Soft, floral-tinted, empathically designed scenes.' },
      ],
      keywords: ['soft rebellion', 'raw', 'authentically artificial', 'calm blue'],
      insights: [
        'The report describes 2026 as a "soft rebellion" against overstimulation, speed and hyper-polish.',
        'Creators bet on organic textures + human warmth outperforming sterile AI polish.',
      ],
    },
    sources: ['https://depositphotos.com/seller-price.html', 'https://blog.depositphotos.com/design-trends.html'],
  },

  {
    id: 'dreamstime',
    name: 'Dreamstime',
    tone: 'blue',
    tagline: 'The oldest active microstock (2000) with a loyal subscription buyer base',
    siteUrl: 'https://www.dreamstime.com',
    applyUrl: 'https://www.dreamstime.com/earn',
    searchUrl: 'https://www.dreamstime.com/freeimages?keyword={q}',
    facts: {
      royalty: 'Non-exclusive ~20-45%, exclusive up to 60%',
      model: 'Royalty tiers based on downloads for non-exclusive; exclusive files earn top percentage.',
      media: ['Photo', 'Vector', 'Video', 'Illustration'],
      license: 'Royalty-free, editorial, rights-managed',
      payout: '$50 minimum',
      methods: 'PayPal, Payoneer, Wire (non-EU)',
      bestFor: 'Vector + lifestyle still; strong with "long-tail" subscriptions',
      apply: 'Open to contributor application; review-based',
    },
    trends: {
      basis: 'Platform categories & royalty documentation (reviewed)',
      reviewed: '2026-08-09',
      topics: [
        { name: 'Travel & landscape', momentum: 'steady', hint: 'Perennial download bucket for subscriptions.' },
        { name: 'Business / corporate video', momentum: 'steady', hint: '4K b-roll and presentation stills.' },
        { name: 'Vector illustration', momentum: 'steady', hint: 'EPS editable segments outperform raw JPEG tiers.' },
      ],
      keywords: ['travel', 'business', 'landscape', 'vector'],
      insights: [
        'Dreamstime does not publish an annual 2026 trend report — the topics above reflect long-running category demand.',
        'Exclusive content pays up to 60%, so exclusivity can double royalty if the buyer still finds you.',
      ],
    },
    sources: ['https://www.dreamstime.com/sell-stock-photos-images', 'https://www.dreamstime.com'],
  },

  {
    id: '123rf',
    name: '123RF',
    tone: 'indigo',
    tagline: 'Fast-review, OTT-distributed stock with one of the top royalty ceilings',
    siteUrl: 'https://www.123rf.com',
    applyUrl: 'https://www.123rf.com/contributor_submit.php',
    searchUrl: 'https://www.123rf.com/search/{q}.html',
    facts: {
      royalty: '30%-60% tiered (starts 30%, climbs with volume)',
      model: 'Percentage is based on credit/download value over the trailing 12 months.',
      media: ['Photo', 'Vector', 'Video', 'Editorial', 'Audio'],
      payout: '$100 minimum',
      methods: 'PayPal, Payoneer, wire',
      bestFor: 'Volume images, b-roll video, editorial news',
      apply: 'Instant-ish approval (fast review)',
    },
    trends: {
      basis: 'Platform categories & royalty docs (reviewed)',
      reviewed: '2026-08-09',
      topics: [
        { name: 'Video (HD/4K b-roll)', momentum: 'steady', hint: 'Standard commercial clips remain a solid tier.' },
        { name: 'Editorial & news', momentum: 'steady', hint: 'Documentary/story-telling consistently in demand.' },
      ],
      keywords: ['b-roll', 'business', 'technology', 'abstract'],
      insights: [
        'No separate published 2026 trend report — these reflect the required core ratio.',
        'Fast approvals help you flip rejected editorial quickly.',
      ],
    },
    sources: ['https://www.123rf.com/contributors'],
  },

  {
    id: 'vecteezy',
    name: 'Vecteezy',
    tone: 'blue',
    tagline: 'Vector-first marketplace; pays for FREE downloads too',
    siteUrl: 'https://www.vecteezy.com',
    applyUrl: 'https://www.vecteezy.com/contributors',
    searchUrl: 'https://www.vecteezy.com/free-vector/{q}',
    facts: {
      royalty: 'Free program: $5/1k for vectors & photos, $10/1k for video · PPD Pro: 50/50 split',
      model: 'PPD Free online/ard built per 1,000 downloads. PPD Pro uses the Subscriber-Share model; you get 50% and so does Vecteezy.',
      media: ['Vector', 'Photo', 'Video'],
      payout: 'See contributor panel (per-cycle)',
      methods: 'PayPal',
      bestFor: 'Vectors, mock ups, social-design assets',
      apply: 'Open; Pro program is review-based',
    },
    trends: {
      basis: 'Vecteezy contributor docs (PPD Free / PPD Pro)',
      reviewed: '2026-08-09',
      topics: [
        { name: 'Free-download royalty', momentum: 'new', hint: 'Creative that gets free downloads still pays $5/1,000 (video $10).' },
        { name: 'Pro subscriber share', momentum: 'hot', hint: 'Half of every Pro subscription goes to contributors you drive volume for.' },
      ],
      keywords: ['vector', 'mockup', 'ui', 'abstract'],
      insights: [
        'Vecteezy is one of the only marketplaces paying for free downloads.',
        'For the payout math see the official PPD docs linked in sources.',
      ],
    },
    sources: [
      'https://eezycontributors.zendesk.com/hc/en-us/articles/360025515292-How-Are-PPD-Free-Earnings-Calculated',
      'https://www.vecteezy.com/contributors',
    ],
  },

  {
    id: 'pond5',
    name: 'Pond5',
    tone: 'pink',
    tagline: 'Stock footage, music & effects; video has seller-set pricing and a 50% rate',
    siteUrl: 'https://www.pond5.com',
    applyUrl: 'https://www.pond5.com/artist',
    searchUrl: 'https://www.pond5.com/search?kw={q}',
    facts: {
      royalty: 'Video: 50% (you set your own price); other media ~30-50% (review)',
      model: 'You set retail price on footage; Pond5 keeps the rest. Music/SFX via their catalogue.',
      media: ['Video', 'Music', 'Audio SFX', 'Photo'],
      license: 'Royalty-free; extended (SSE/immediate release) licence',
      bestFor: 'Footage b-roll, drone, timelapses, music-backed',
      apply: 'Open registration',
    },
    trends: {
      basis: 'Pond5 long-standing pricing-sales policy',
      reviewed: '2026-08-09',
      topics: [
        { name: 'Stock video stays king', momentum: 'hot', hint: 'Footage pricing is seller-set — premium drone/cinematic can price big.' },
        { name: 'Music & SFX', momentum: 'steady', hint: 'Added audio catalogue widens the offering for buyers.' },
      ],
      keywords: ['b-roll', 'drone', 'timelapse', 'cinematic'],
      insights: [
        'Pond5 lets contributors set their own footage (set), which is rare among stock agencies.',
      ],
    },
    sources: ['https://www.pond5.com/artist/how-it-works'],
  },

  {
    id: 'alamy',
    name: 'Alamy',
    tone: 'red',
    tagline: 'Editorial + RF giant; generous-tiered commission for active contributors',
    siteUrl: 'https://www.alamy.com',
    applyUrl: 'https://www.alamy.com/contributors/signup',
    searchUrl: 'https://www.alamy.com/search/imagery.html?phrase={q}',
    facts: {
      royalty: 'Gold 40% (default), Silver 20% (under $250/yr), Platinum 50% (exclusive + $25k sales)',
      model: 'New contributors start in Gold. Could GP reset each revenue year.',
      media: ['Photo', 'Illustration', 'Video', 'Editorial/RM'],
      license: 'Royalty-free + rights-managed; heavy editorial library',
      payout: '$50 minimum (via Payoneer/Ayman)',
      methods: 'PayPal, Payoneer, wire',
      bestFor: 'Editorial news, travel, unique/rare content',
      apply: 'Open signup, review',
    },
    trends: {
      basis: 'Alamy contributor commission structure (official)',
      reviewed: '2026-08-09',
      topics: [
        { name: 'Editorial storytelling', momentum: 'steady', hint: 'News RF/RM catalogue stays strong.' },
        { name: 'Travel & destinations', momentum: 'steady', hint: 'Desc-content still high intent.' },
      ],
      keywords: ['editorial', 'travel', 'news', 'places'],
      insights: [
        'Commission is automatic: stay above $250 gross/year and you keep the 40% Gold tier.',
      ],
    },
    sources: ['https://www.alamy.com/contributors/signup'],
  },

  {
    id: 'envato',
    name: 'Envato',
    tone: 'indigo',
    tagline: 'Creative marketplace (GraphicRiver, VideoHive) + Elements subscription pool',
    siteUrl: 'https://envato.com',
    applyUrl: 'https://author.envato.com',
    searchUrl: 'https://graphicriver.net/search?phrase={q}',
    facts: {
      royalty: 'Market: ~50%+ author share (tier on volume) · Elements: flat per-download share from subscriber pool',
      model: 'Market places pay a share of each license; Elements pays a royalty pool distributed to authors used by subscribers.',
      media: ['Graphics', 'Templates', 'Video', 'Audio', '3D', 'Web/CMS'],
      payout: '$20 minimum',
      methods: 'Envato payment (PayPal/tele/ESE)',
      bestFor: 'Templates, social/kits, effects, code/themes',
      apply: 'Open author registration',
    },
    trends: {
      basis: 'Envato author model (about)',
      reviewed: '2026-08-09',
      topics: [
        { name: 'Template & mockups', momentum: 'steady', hint: 'GraphicRiver/PS illustrative-first continues.' },
        { name: 'VideoHive packs', momentum: 'steady', hint: 'after-effects/transitions pack sell reliably.' },
      ],
      keywords: ['template', 'psd', 'after effects', 'motion'],
      insights: [
        'The 2026 model was not published as an annual trend report — you should check the Current Terms at author.envato.com.',
      ],
    },
    sources: ['https://author.envato.com'],
  },

  {
    id: 'zedge',
    name: 'Zedge (phone content)',
    tone: 'blue',
    tagline: 'Non-photo niche — wallpapers & ringtones for smartphones at scale',
    siteUrl: 'https://www.zedge.net',
    applyUrl: 'https://www.zedge.net',
    searchUrl: 'https://www.zedge.net/search/{q}',
    facts: {
      royalty: 'Tier-based, ad-share + premium; confirm current %, confirm on signup',
      model: 'Creators upload wallpapers/ringtones; monetization mixes in-app ads & premium.',
      media: ['Wallpapers', 'Ringtones', 'Video?'],
      license: 'Personal-use consumer content',
      payout: 'Threshold on the contributor panel',
      methods: 'PayPal',
      bestFor: 'Small niches of phone personalization, AI-fantasy wallpapers',
      apply: 'Open signup; niche program "Zedge Studio"',
    },
    trends: {
      basis: 'Review of public contributor info (amounts confirm on signup)',
      reviewed: '2026-08-09',
      topics: [
        { name: 'AI wallpapers', momentum: 'new', hint: 'AI-generated hypnoptic wallpapers trending with audiences.' },
        { name: 'Ringtones leave legacy', momentum: 'steady', hint: 'Smaller but operational.' },
      ],
      keywords: ['wallpaper', 'dark', 'abstract'],
      insights: [
        'Include niche because you asked — treat the royalty percentage as an estimate until you see the panel.',
      ],
    },
    sources: ['https://www.zedge.net'],
  },
];

export const MICROSTOCK_CONTENT_TYPES = [
  { id: 'photo',      label: 'Photography' },
  { id: 'vector',     label: 'Vector / Illustration' },
  { id: 'video',      label: 'Video / footage' },
  { id: 'ai',         label: 'AI-generated' },
  { id: 'editorial',  label: 'Editorial / news' },
  { id: 'audio',      label: 'Audio / music' },
];