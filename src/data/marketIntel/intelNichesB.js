// Microstock Intelligence - curated niche signals (part B).
// See intelNichesA.js for format notes.
export const INTEL_NICHES_B = [
  {
    id: 'wellness', name: 'Wellness & mental health', mom: 'rising', src: 'estimated', conf: 0.72,
    demand: 78, comp: 60, sat: 54, trend: 74, season: 50,
    why: 'Year-round editorial + brand use; strong post-holiday (January) spike.',
    subs: ['Morning routines', 'Sleep hygiene', 'Digital detox', 'Workplace wellbeing', 'Therapy & coaching visuals'],
    gaps: [
      { t: 'Digital detox rituals', d: 'High in January', c: 'Medium', content: 'Phone in a drawer, journal and tea on a bedside table', style: 'calm still life', ori: 'square', kw: ['digital detox', 'phone free morning', 'journaling', 'screen break'] },
      { t: 'Workplace wellbeing stations', d: 'Rising - office return', c: 'Low', content: 'Quiet room / recharge corner in a modern office', style: 'architectural interior', ori: 'landscape', kw: ['wellbeing room', 'office recharge', 'quiet zone', 'corporate wellness'] },
    ],
    assets: ['photo', 'illustration', 'video'], ain: 'both',
  },
  {
    id: 'education', name: 'E-learning & online education', mom: 'stable', src: 'estimated', conf: 0.68,
    demand: 70, comp: 58, sat: 52, trend: 56, season: 60,
    why: 'Back-to-school peaks (Aug-Sep) plus corporate L&D all year.',
    subs: ['Online courses & cohorts', 'AI tutors', 'Parent helping home learning', 'Corporate training rooms'],
    gaps: [
      { t: 'Parent helping with home learning', d: 'Moderate', c: 'Low', content: 'Parent and child at kitchen table with laptop + printed worksheet', style: 'candid lifestyle', ori: 'landscape', kw: ['home learning parent', 'kitchen table study', 'worksheet help', 'family education'] },
      { t: 'Online course creator filming', d: 'Rising', c: 'Low', content: 'Creator recording a course with phone camera + light ring', style: 'behind-the-scenes', ori: 'landscape', kw: ['course creator', 'filming online course', 'light ring', 'content studio'] },
    ],
    assets: ['photo', 'vector', 'video'], ain: 'both',
  },
  {
    id: 'travel-recovery', name: 'Travel recovery', mom: 'declining', src: 'estimated', conf: 0.6,
    demand: 58, comp: 74, sat: 70, trend: 38, season: 65,
    why: 'Crowded, softening in classic shots; only niche angles remain interesting.',
    subs: ['Off-season destinations', 'Slow travel / train trips', 'Local village stays', 'Accessible travel'],
    gaps: [
      { t: 'Slow travel by train', d: 'Moderate, rising in EU', c: 'Low vs airplane shots', content: 'Scenic rail journey, window seat, minimal people', style: 'documentary', ori: 'landscape', kw: ['slow travel', 'train journey', 'scenic rail', 'window seat'] },
      { t: 'Accessible travel', d: 'Rising', c: 'Low', content: 'Wheelchair-friendly hotel/airport moments, dignified framing', style: 'honest, inclusive', ori: 'landscape', kw: ['accessible travel', 'wheelchair friendly', 'inclusive tourism'] },
    ],
    assets: ['photo', 'video'], ain: 'non-ai',
  },
  {
    id: 'flat-illustration', name: 'Flat vector illustration', mom: 'stable', src: 'observed', conf: 0.7,
    demand: 74, comp: 68, sat: 62, trend: 58, season: 40,
    why: 'Evergreen corporate-usable style; volume market, win with distinctive palettes.',
    subs: ['Abstract 3D-look flat scenes', 'Isometric business scenes', 'Retro flat (Y2K revival)', 'Editorial minimal flat'],
    gaps: [
      { t: 'Isometric business scenes (new style)', d: 'Steady', c: 'Medium', content: 'Isometric office/tech scenes with soft rounded geometry', style: 'isometric flat, pastel', ori: 'square', kw: ['isometric office', 'flat business scene', 'soft geometry', 'pastel vector'] },
      { t: 'Retro Y2K flat', d: 'Rising', c: 'Low', content: 'Futuristic-but-retro workspace with chrome + purple gradients', style: 'y2k retro flat', ori: 'landscape', kw: ['y2k vector', 'retro futurism', 'chrome gradient', 'retro workspace'] },
    ],
    assets: ['vector', 'illustration'], ain: 'non-ai',
  },
  {
    id: 'urban-mobility', name: 'Urban mobility', mom: 'stable', src: 'estimated', conf: 0.66,
    demand: 64, comp: 48, sat: 44, trend: 60, season: 55,
    why: 'E-bikes/scooters peak in spring-summer; city-mobility policies keep demand.',
    subs: ['E-bike commuters', 'Shared scooter fleets', 'Bike infrastructure (new lanes)', 'Last-mile delivery bots'],
    gaps: [
      { t: 'Last-mile delivery robots', d: 'Rising - city pilots', c: 'Low', content: 'Small autonomous delivery robot on a city sidewalk', style: 'clean urban photo', ori: 'landscape', kw: ['delivery robot', 'last mile delivery', 'autonomous delivery', 'city robot'] },
      { t: 'New bike lane infrastructure', d: 'Moderate', c: 'Low', content: 'Protected bike lane in a European city at golden hour', style: 'urban documentary', ori: 'landscape', kw: ['bike lane', 'cycling infrastructure', 'protected lane', 'urban cycling'] },
    ],
    assets: ['photo', 'vector', 'video'], ain: 'both',
  },
  {
    id: 'smart-home', name: 'Smart home', mom: 'rising', src: 'estimated', conf: 0.7,
    demand: 72, comp: 52, sat: 46, trend: 70, season: 45,
    why: 'Home-tech adoption continues; security + energy-monitor angles under-served.',
    subs: ['Energy monitoring apps', 'Smart security cameras', 'Voice assistant in kitchen', 'Smart lighting scenes'],
    gaps: [
      { t: 'Energy monitoring on phone', d: 'Rising - energy costs', c: 'Low', content: 'Hand holding phone with live energy-monitor graph beside smart meter', style: 'lifestyle close-up', ori: 'portrait', kw: ['energy monitoring', 'smart meter app', 'home energy graph', 'utility app'] },
      { t: 'Voice assistant in kitchen', d: 'Steady', c: 'Medium', content: 'Smart speaker on kitchen counter with recipe screen', style: 'warm lifestyle', ori: 'landscape', kw: ['voice assistant', 'kitchen smart speaker', 'recipe screen', 'smart kitchen'] },
    ],
    assets: ['photo', 'vector', 'video', '3d'], ain: 'ai',
  },
];