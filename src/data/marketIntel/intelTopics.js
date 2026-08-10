// Microstock Intelligence - trend topics, seasonal calendar, taxonomy.
// Trend topics mark which signal came from an officially published theme
// (observed) vs editorial direction (estimated). We do NOT fabricate
// historical time series: entries carry historyAvailable:false, so the
// Trend Analyzer shows "Insufficient historical data" instead of a fake
// line chart.

export const INTEL_DATASET_META = {
  name: 'Microstock Intelligence signal library',
  version: '2026.06',
  reviewed: '2026-06-13',
  basis:
    'Editorial research + officially published trend themes on major microstock contributor pages. Directional signals; never real download counts.',
};

export const INTEL_TREND_TOPICS = [
  { topic: 'Artificial intelligence', mom: 'rising', src: 'observed', basis: 'Official 2026 theme lists', reviewed: '2026-06-01', historyAvailable: false, note: 'Strongest verified theme across platforms.' },
  { topic: 'AI in healthcare', mom: 'rising', src: 'observed', basis: 'Official 2026 theme lists', reviewed: '2026-06-01', historyAvailable: false, note: 'Clinical + telehealth AI under-served.' },
  { topic: 'Remote work', mom: 'stable', src: 'observed', basis: 'Official trend pages', reviewed: '2026-05-15', historyAvailable: false, note: 'Evergreen; differentiate with small-space + teen angles.' },
  { topic: 'Personal finance & budgeting', mom: 'rising', src: 'estimated', basis: 'Editorial research', reviewed: '2026-06-10', historyAvailable: false, note: 'Q1 spike from new-year budget pushes.' },
  { topic: 'Wellness & mental health', mom: 'rising', src: 'estimated', basis: 'Editorial research', reviewed: '2026-06-10', historyAvailable: false, note: 'Ritual-based scenes outperform generic zen.' },
  { topic: 'Sustainable living', mom: 'stable', src: 'estimated', basis: 'Editorial research', reviewed: '2026-06-10', historyAvailable: false, note: 'Tangible acts (repair, compost) beat green symbols.' },
  { topic: 'Street food', mom: 'stable', src: 'estimated', basis: 'Editorial research', reviewed: '2026-06-10', historyAvailable: false, note: 'Peaks in summer festival season.' },
  { topic: 'Hybrid events', mom: 'stable', src: 'estimated', basis: 'Editorial research', reviewed: '2026-06-10', historyAvailable: false, note: 'Streaming setups under-served.' },
  { topic: 'E-learning', mom: 'stable', src: 'estimated', basis: 'Editorial research', reviewed: '2026-06-10', historyAvailable: false, note: 'Aug-Sep back-to-school peak.' },
  { topic: 'Smart home', mom: 'rising', src: 'estimated', basis: 'Editorial research', reviewed: '2026-06-10', historyAvailable: false, note: 'Energy-monitor angles under-served.' },
  { topic: 'Travel recovery', mom: 'declining', src: 'estimated', basis: 'Editorial research', reviewed: '2026-06-10', historyAvailable: false, note: 'Crowded classic shots; only niche angles remain.' },
  { topic: 'Flat vector illustration', mom: 'stable', src: 'observed', basis: 'Official trend pages', reviewed: '2026-05-15', historyAvailable: false, note: 'Y2K retro flat is the freshest sub-style.' },
];

// Month number (1-12) -> themes that tend to spike. Editorial calendar,
// labelled Estimated; used by the Trend Analyzer + Content Gaps.
export const INTEL_SEASONAL = {
  1: ['new year budget', 'wellness reset', 'digital detox', 'winter home office'],
  2: ['valentine concepts', 'tax preparation', 'winter sports'],
  3: ['spring cleaning', 'women in business', 'earth month prep'],
  4: ['earth day', 'spring fashion', 'outdoor fitness'],
  5: ['mother day', 'graduation', 'summer travel prep'],
  6: ['pride', 'summer festival', 'wedding season', 'outdoor dining'],
  7: ['beach summer', 'street food', 'outdoor events'],
  8: ['back to school', 'smart home setup', 'summer heat'],
  9: ['autumn fashion', 'harvest', 'back to office'],
  10: ['halloween', 'cozy autumn', 'remote work cabin'],
  11: ['black friday retail', 'thankful lifestyle', 'holiday planning'],
  12: ['holiday season', 'smart home gifts', 'winter wellness'],
};

export const INTEL_CONTENT_TYPES = ['photo', 'vector', 'illustration', 'video', 'template', '3d'];

export const INTEL_CATEGORIES = [
  'business', 'technology', 'lifestyle', 'nature', 'people', 'food',
  'travel', 'finance', 'health', 'education', 'home', 'events', 'wellness', 'transport',
];

export const INTEL_AI_TAGS = ['ai', 'non-ai'];