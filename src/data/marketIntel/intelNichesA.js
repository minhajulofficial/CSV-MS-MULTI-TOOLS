// Microstock Intelligence - curated niche signals (part A).
// Internal Analytics Provider. Directional editorial research, NOT real
// marketplace download data. Compact field names are normalized by
// marketIntelService.normalizeNiche().
export const INTEL_NICHES_A = [
  {
    id: 'ai-tools', name: 'AI healthcare & AI tools', mom: 'rising', src: 'observed', conf: 0.8,
    demand: 82, comp: 58, sat: 52, trend: 88, season: 40,
    why: 'AI is the strongest verified theme across most platforms for 2026 (official theme lists).',
    subs: ['AI in diagnostics / radiology', 'AI assistant on laptop & phone', 'AI collaboration / human + machine', 'AI ethics & governance visuals', 'Retro-futuristic AI (Y2K revival)'],
    gaps: [
      { t: 'AI for small clinics & telehealth', d: 'High - telehealth keeps expanding', c: 'Low - most AI medical art is lab-focussed', content: 'Doctor reviewing AI-assisted scan on a tablet in a small clinic', style: 'clean photo-real, soft clinical light', ori: 'landscape + portrait pair', kw: ['telehealth', 'ai diagnostics', 'clinical ai', 'doctor tablet', 'small clinic'] },
      { t: 'AI tools for students (home study)', d: 'High - back-to-school editorial push', c: 'Low', content: 'Student using an AI study assistant on a budget desk setup', style: 'candid lifestyle photo', ori: 'landscape', kw: ['ai student', 'study assistant', 'budget desk', 'e-learning ai'] },
      { t: 'AI safety / guardrails concepts', d: 'Rising - policy coverage', c: 'Low - still abstract', content: 'Symbolic flat illustration: shield + neural network', style: 'flat vector, restrained palette', ori: 'square', kw: ['ai safety', 'ai governance', 'responsible ai', 'neural shield'] },
    ],
    assets: ['photo', 'vector', 'illustration', '3d', 'video'], ain: 'ai',
  },
  {
    id: 'remote-work', name: 'Remote work', mom: 'stable', src: 'observed', conf: 0.78,
    demand: 74, comp: 66, sat: 60, trend: 55, season: 35,
    why: 'A long-running evergreen niche with steady demand; differentiation wins.',
    subs: ['Remote work in small apartments', 'Remote work for teenagers / students', 'Remote teamwork using AI', 'Remote cybersecurity concepts', 'Digital nomad lifestyle'],
    gaps: [
      { t: 'Remote work in small apartments', d: 'High - search for small-space setups', c: 'Low - most photos show large studios', content: 'Compact corner desk in a studio flat, window light, plants', style: 'natural-light lifestyle photo', ori: 'portrait + landscape', kw: ['small apartment office', 'compact desk', 'studio flat work', 'tiny home office'] },
      { t: 'Remote work for teenagers', d: 'Rising - new editorial angle', c: 'Low', content: 'Teen doing homework / virtual classes from bedroom desk', style: 'candid, youthful', ori: 'landscape', kw: ['teen remote learning', 'bedroom desk', 'virtual class', 'teen laptop'] },
      { t: 'Remote teamwork using AI', d: 'Rising', c: 'Low', content: 'Distributed team on a video call with AI meeting notes on screen', style: 'clean photo + screen mock', ori: 'landscape', kw: ['remote team ai', 'ai meeting notes', 'distributed team', 'virtual collaboration'] },
    ],
    assets: ['photo', 'vector', 'video'], ain: 'both',
  },
  {
    id: 'personal-finance', name: 'Personal finance', mom: 'rising', src: 'estimated', conf: 0.7,
    demand: 76, comp: 52, sat: 46, trend: 72, season: 45,
    why: 'Money visuals get an annual spike around January (new-year budget pushes).',
    subs: ['Budgeting apps & screens', 'Side-hustle income', 'Gen-Z money habits', 'Passive income illustrations', 'Debt-free journey / savings goals'],
    gaps: [
      { t: 'Budgeting app on real hands', d: 'High in Q1', c: 'Low vs abstract money photos', content: 'Person tapping a budgeting app, receipts and coins in frame', style: 'lifestyle macro', ori: 'portrait', kw: ['budgeting app', 'expense tracker', 'monthly budget', 'finance app hand'] },
      { t: 'Gen-Z side hustles', d: 'Rising', c: 'Low', content: 'Young creator selling prints / flipping items from small apartment', style: 'bright candid', ori: 'landscape', kw: ['side hustle', 'gen z income', 'creator income', 'small business home'] },
    ],
    assets: ['photo', 'vector', 'illustration'], ain: 'both',
  },
  {
    id: 'eco-living', name: 'Sustainable living', mom: 'stable', src: 'estimated', conf: 0.7,
    demand: 70, comp: 58, sat: 52, trend: 58, season: 30,
    why: 'Consistent corporate + editorial demand; reusable across green brand campaigns.',
    subs: ['Zero-waste kitchen', 'Upcycling & DIY', 'Urban composting', 'Green energy at home', 'Slow fashion'],
    gaps: [
      { t: 'Urban composting (balcony scale)', d: 'Moderate but rising', c: 'Low', content: 'Balcony compost bin with kitchen scraps and herbs', style: 'fresh close-up', ori: 'square', kw: ['balcony compost', 'urban composting', 'kitchen scraps', 'zero waste'] },
      { t: 'Slow fashion repair culture', d: 'Moderate', c: 'Low', content: 'Hand repairing a denim jacket with visible mending thread', style: 'warm macro', ori: 'landscape', kw: ['clothing repair', 'visible mending', 'slow fashion', 'sustainable style'] },
    ],
    assets: ['photo', 'vector', 'video'], ain: 'non-ai',
  },
  {
    id: 'street-food', name: 'Street food', mom: 'stable', src: 'estimated', conf: 0.68,
    demand: 72, comp: 62, sat: 58, trend: 50, season: 60,
    why: 'Vendor stalls peak in summer festival season; strong for food editors.',
    subs: ['Food truck gourmet', 'Night market stalls', 'Regional specialty dishes', 'Street dessert carts'],
    gaps: [
      { t: 'Gourmet food truck close-up', d: 'High in summer', c: 'Medium', content: 'Chef hands plated dish from a food truck window', style: 'appetizing macro', ori: 'landscape', kw: ['food truck chef', 'street food gourmet', 'food truck dish', 'night market'] },
      { t: 'Street dessert carts', d: 'Moderate', c: 'Low', content: 'Bright dessert cart at dusk, warm lights', style: 'golden-hour photo', ori: 'portrait', kw: ['dessert cart', 'street sweets', 'dusk food stall', 'warm lights'] },
    ],
    assets: ['photo', 'video'], ain: 'non-ai',
  },
  {
    id: 'hybrid-events', name: 'Hybrid events & conferences', mom: 'stable', src: 'estimated', conf: 0.66,
    demand: 66, comp: 54, sat: 48, trend: 54, season: 40,
    why: 'Corporate demand steady as events blend in-person + virtual.',
    subs: ['Virtual stage with live audience', 'Conference streaming setups', 'Networking rooms', 'Event production behind the scenes'],
    gaps: [
      { t: 'Conference streaming setup', d: 'Moderate', c: 'Low', content: 'Broadcast camera + laptop streaming a hybrid session', style: 'clean tech photo', ori: 'landscape', kw: ['hybrid conference', 'event streaming', 'broadcast setup', 'hybrid event'] },
      { t: 'Audience watching virtual panel', d: 'Moderate', c: 'Low', content: 'Crowd watching a large screen panel from above', style: 'wide shot', ori: 'landscape', kw: ['hybrid audience', 'virtual panel', 'conference screen', 'event crowd'] },
    ],
    assets: ['photo', 'vector', 'video'], ain: 'both',
  },
];