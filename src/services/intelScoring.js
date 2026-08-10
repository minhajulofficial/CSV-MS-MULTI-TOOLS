// Microstock Intelligence - internal scoring engine.
//
// Opportunity score is a transparent, configurable blend of the labelled
// signals. It is NOT presented as any marketplace's official ranking.
//
//   Opportunity = (demand + trend + content gap + seasonality)
//                 minus (competition + saturation)
//
// Weights are additive modifiers (0-100 each) and admin-editable in the
// Admin > Settings > Market Intelligence panel (Phase 9). Defaults live in
// MARKET_INTEL_CONFIG_DEFAULTS and can be overridden live via Firestore
// settings/app.marketIntel.

import { dp } from './intelProviders';

export const OPPORTUNITY_BANDS = [
  { max: 30, label: 'Weak', tone: 'gray', hint: 'Low signal, hard to win.' },
  { max: 50, label: 'Moderate', tone: 'amber', hint: 'Some signal; pick a focused angle.' },
  { max: 70, label: 'Good', tone: 'green', hint: 'Solid opportunity worth a series.' },
  { max: 85, label: 'Strong', tone: 'emerald', hint: 'Clear demand, low-ish friction.' },
  { max: 100, label: 'Excellent', tone: 'violet', hint: 'High demand + low competition window.' },
];

export const MOMENTUMS = {
  rising: { label: 'Rising', tone: 'emerald' },
  stable: { label: 'Stable', tone: 'gray' },
  declining: { label: 'Declining', tone: 'red' },
};

export const DEFAULT_INTEL_WEIGHTS = {
  demand: 0.3,
  trend: 0.2,
  contentGap: 0.2,
  seasonality: 0.1,
  competition: 0.15,
  saturation: 0.05,
};

export const DEFAULT_INTEL_THRESHOLDS = {
  weak: 31, // >= weak => Moderate
  moderate: 51, // >= moderate => Good
  good: 71, // >= good => Strong
  strong: 86, // >= strong => Excellent
};

/**
 * Clamp to 0-100 and round.
 */
export function nScore(v) {
  const n = Number(v);
  if (!Number.isFinite(n)) return 0;
  return Math.round(Math.max(0, Math.min(100, n)));
}

/**
 * Value of a DataPoint (or plain number), defaulted to 0.
 */
export function signalValue(s) {
  if (s == null) return 0;
  if (typeof s === 'number') return nScore(s);
  return nScore(s.value);
}

/**
 * Compute the opportunity score for a set of labelled signals.
 * @param {object} signals { demand, trend, contentGap, seasonality, competition, saturation }
 * @param {object} config  { weights, thresholds } (merged with defaults)
 * @returns {{ score:number, band:string, bandTone:string, bandHint:string,
 *             confidence:number, source:string, data_type:string, weightDetail:object }}
 */
export function computeOpportunity(signals, config) {
  const weights = { ...DEFAULT_INTEL_WEIGHTS, ...(config?.weights || {}) };
  const thresholds = { ...DEFAULT_INTEL_THRESHOLDS, ...(config?.thresholds || {}) };

  const demand = signalValue(signals?.demand);
  const trend = signalValue(signals?.trend);
  const gap = signalValue(signals?.contentGap ?? signals?.gap);
  const season = signalValue(signals?.seasonality);
  const competition = signalValue(signals?.competition);
  const saturation = signalValue(signals?.saturation);

  const posDen = weights.demand + weights.trend + weights.contentGap + weights.seasonality;
  const negDen = weights.competition + weights.saturation;
  const pos = (weights.demand * demand + weights.trend * trend + weights.contentGap * gap + weights.seasonality * season) / (posDen || 1);
  const neg = (weights.competition * competition + weights.saturation * saturation) / (negDen || 1);

  const score = nScore(pos - neg);

  // Confidence = mean confidence of provided signals (ignores missing).
  const bandLabel = bandForThresholds(score, thresholds);

  return {
    score,
    band: bandLabel.label,
    bandTone: bandLabel.tone,
    bandHint: bandLabel.hint,
    confidence: meanConfidence([signals?.demand, signals?.trend, signals?.contentGap ?? signals?.gap, signals?.seasonality, signals?.competition, signals?.saturation]),
    source: 'computed',
    data_type: 'computed',
    weightDetail: {
      demand,
      trend,
      contentGap: gap,
      seasonality: season,
      competition,
      saturation,
      positive: Math.round(pos),
      negative: Math.round(neg),
      weights,
    },
  };
}

function confidenceOf(s) {
  if (s == null) return null;
  if (typeof s === 'object' && typeof s.confidence === 'number') return s.confidence;
  return null;
}

function meanConfidence(sigs) {
  const cs = (sigs || []).map(confidenceOf).filter((c) => c != null);
  if (!cs.length) return 0.6;
  return Math.round((cs.reduce((a, b) => a + b, 0) / cs.length) * 100) / 100;
}

/**
 * Map a score to a band using admin-configurable lower bounds.
 * thresholds = { weak:31, moderate:51, good:71, strong:86 }
 */
export function bandForThresholds(score, thresholds) {
  const t = { ...DEFAULT_INTEL_THRESHOLDS, ...(thresholds || {}) };
  if (score >= t.strong) return OPPORTUNITY_BANDS[4];
  if (score >= t.good) return OPPORTUNITY_BANDS[3];
  if (score >= t.moderate) return OPPORTUNITY_BANDS[2];
  if (score >= t.weak) return OPPORTUNITY_BANDS[1];
  return OPPORTUNITY_BANDS[0];
}

export function bandForScore(score) {
  for (const b of OPPORTUNITY_BANDS) if (score <= b.max) return b;
  return OPPORTUNITY_BANDS[4];
}

/**
 * Turn a momentum string into a labelled object.
 */
export function momentumInfo(m) {
  return MOMENTUMS[m] || MOMENTUMS.stable;
}

/**
 * Saturation level label (inverse of headroom).
 */
export function saturationInfo(s) {
  const v = signalValue(s);
  if (v >= 71) return { label: 'High', tone: 'red' };
  if (v >= 41) return { label: 'Medium', tone: 'amber' };
  return { label: 'Low', tone: 'emerald' };
}

/**
 * Convenience: build a ready-to-display signal set for a seed entry.
 * Accepts a niche/keyword object with plain 0-100 numbers + optional
 * per-signal overrides, and returns the same keys as DataPoints.
 */
export function signalsFrom(entry, opts = {}) {
  const source = opts.source || 'estimated';
  const confidence = opts.confidence || 0.65;
  return {
    demand: dp(nScore(entry.demand), { source, confidence }),
    trend: dp(nScore(entry.trend), { source, confidence }),
    contentGap: dp(nScore(entry.contentGap ?? entry.gap ?? entry.demand - entry.competition), { source, confidence }),
    seasonality: dp(nScore(entry.seasonality ?? 50), { source, confidence }),
    competition: dp(nScore(entry.competition), { source, confidence }),
    saturation: dp(nScore(entry.saturation ?? entry.competition), { source, confidence }),
  };
}