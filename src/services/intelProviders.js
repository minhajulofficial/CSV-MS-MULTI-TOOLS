// Microstock Intelligence - DataProvider abstraction.
//
// Every metric the module shows is a normalized DataPoint:
//
//   {
//     value,            // 0-100 where numeric, else raw payload
//     source,           // provider id (see DATA_SOURCES below)
//     confidence,       // 0-1 (how sure we are, for THIS dataset)
//     data_type,        // verified | observed | imported | estimated | ai_insight | user_provided | computed
//     note,             // optional human note clarifying what the value means
//   }
//
// The rule is strict: we NEVER present estimated/ai values as real
// marketplace numbers. The UI must always render the provenance badge.

export const DATA_SOURCES = {
  verified: {
    id: 'verified',
    label: 'Verified',
    short: 'Verified',
    tone: 'emerald',
    tooltip:
      'Confirmed against an official, attributable source we can actually reach and re-check (e.g. a platform own public contributor page, used under its terms).',
    data_type: 'verified',
  },
  observed: {
    id: 'observed',
    label: 'Observed',
    short: 'Observed',
    tone: 'sky',
    tooltip:
      'Visible from a public/legally-accessed signal (e.g. official trend themes surfaced on marketplace pages). Direction and presence are real; the exact magnitude is not a marketplace download number.',
    data_type: 'observed',
  },
  imported: {
    id: 'imported',
    label: 'Imported',
    short: 'Imported',
    tone: 'indigo',
    tooltip:
      'Loaded from a licensed/admin-uploaded or third-party dataset the app is permitted to use. Provenance and licence are recorded with the data.',
    data_type: 'imported',
  },
  estimated: {
    id: 'estimated',
    label: 'Estimated',
    short: 'Est.',
    tone: 'amber',
    tooltip:
      'Derived from the curated internal signal library and editorial research - a directional model, NOT a real download/search count.',
    data_type: 'estimated',
  },
  ai_insight: {
    id: 'ai_insight',
    label: 'AI Insight',
    short: 'AI',
    tone: 'violet',
    tooltip:
      'Produced by an AI model reasoning over structured research data. Data vs inference is separated wherever a conclusion appears.',
    data_type: 'ai_insight',
  },
  user_provided: {
    id: 'user_provided',
    label: 'User-provided',
    short: 'User',
    tone: 'gray',
    tooltip: 'Created from information you supplied (manual entry, upload metadata, or notes).',
    data_type: 'user_provided',
  },
  computed: {
    id: 'computed',
    label: 'Computed',
    short: 'Calc.',
    tone: 'teal',
    tooltip: "Result of the module's own scoring engine over the labelled inputs above.",
    data_type: 'computed',
  },
};

// Human-friendly tone -> Tailwind classes for provenance badges.
export const SOURCE_TONES = {
  emerald: 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-900/20 dark:text-emerald-300 dark:border-emerald-900/40',
  sky: 'bg-sky-50 text-sky-700 border-sky-200 dark:bg-sky-900/20 dark:text-sky-300 dark:border-sky-900/40',
  indigo: 'bg-indigo-50 text-indigo-700 border-indigo-200 dark:bg-indigo-900/20 dark:text-indigo-300 dark:border-indigo-900/40',
  amber: 'bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-900/20 dark:text-amber-300 dark:border-amber-900/40',
  violet: 'bg-violet-50 text-violet-700 border-violet-200 dark:bg-violet-900/20 dark:text-violet-300 dark:border-violet-900/40',
  gray: 'bg-gray-50 text-gray-600 border-gray-200 dark:bg-gray-800 dark:text-gray-300 dark:border-gray-700',
  teal: 'bg-teal-50 text-teal-700 border-teal-200 dark:bg-teal-900/20 dark:text-teal-300 dark:border-teal-900/40',
};

/**
 * Builds a normalized DataPoint.
 * @param {number|string|boolean|null} value
 * @param {object} opts
 * @param {string}  [opts.source='estimated'] one of DATA_SOURCES ids
 * @param {number}  [opts.confidence=0.6]
 * @param {string}  [opts.note]
 */
export function dp(value, opts = {}) {
  const source = opts.source || 'estimated';
  const meta = DATA_SOURCES[source] || DATA_SOURCES.estimated;
  return {
    value,
    source,
    confidence: clamp01(opts.confidence == null ? 0.6 : opts.confidence),
    data_type: meta.data_type,
    ...(opts.note ? { note: opts.note } : {}),
  };
}

function clamp01(n) {
  if (typeof n !== 'number') return 0.6;
  return Math.max(0, Math.min(1, n));
}

export function provenanceFor(source) {
  return DATA_SOURCES[source] || DATA_SOURCES.estimated;
}

// Registered providers, surfaced in the Admin panel (Phase 9) and used
// everywhere the module needs to explain where signals come from.
export const DATA_PROVIDERS = [
  {
    id: 'observed',
    name: 'Public Marketplace Provider',
    description:
      "Reads the platforms' own public contributor, royalty & official trend pages (reachability + topic presence). Never scrapes private dashboards; respects terms.",
  },
  {
    id: 'internal',
    name: 'Internal Analytics Provider',
    description:
      'The curated signal library shipped with the app (editorial research). Directional, refreshed periodically; clearly labelled Estimated.',
  },
  {
    id: 'imported',
    name: 'Imported Dataset Provider',
    description:
      'Admin-uploaded / licensed datasets the app is legally permitted to use. Provenance and licence are recorded with the row.',
  },
  {
    id: 'user',
    name: 'User-Provided Data Provider',
    description: 'Anything the user supplies themselves: notes, manual entries, upload metadata, uploaded images.',
  },
  {
    id: 'ai',
    name: 'AI Insight Provider',
    description:
      'Structured AI reasoning over the labelled research data. Never a substitute for a real marketplace metric; always presented as AI Insight.',
  },
];

export const MARKET_INTEL_DISCLAIMER =
  'Microstock Intelligence is an independent research & analytics module. It is not affiliated with, endorsed by, or connected to Adobe or any other stock marketplace. All marketplace facts shown are the platforms\' own published information; analytic signals are clearly labelled as verified, observed, imported, estimated, computed or AI-aided.';

// Single source of truth for the admin-configurable Market Intelligence
// options. userService.DEFAULT_SETTINGS embeds this so a fresh install and
// an existing Firestore settings/app doc (which deep-merges) both start sane.
export const MARKET_INTEL_CONFIG_DEFAULTS = {
  enabled: true,
  credits: {
    keywordResearch: 1,
    nicheAnalysis: 2,
    imageAnalysis: 3,
    aiAnalyst: 2,
    contentIdeas: 2,
    promptGeneration: 1,
    metadataGeneration: 1,
    pdfReport: 2,
  },
  scoring: {
    weights: { demand: 0.3, trend: 0.2, contentGap: 0.2, seasonality: 0.1, competition: 0.15, saturation: 0.05 },
    thresholds: { weak: 31, moderate: 51, good: 71, strong: 86 },
  },
  features: {
    keywordResearch: true,
    nicheAnalyzer: true,
    heatmap: true,
    trendAnalyzer: true,
    contentGaps: true,
    imageAnalyzer: true,
    similaritySearch: true,
    portfolioResearch: true,
    assetResearch: true,
    compare: true,
    aiAnalyst: true,
    contentIdeas: true,
    promptGenerator: true,
    metadataGenerator: true,
    workspace: true,
  },
  ai: { enabled: true },
};