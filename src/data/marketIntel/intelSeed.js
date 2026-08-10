// Microstock Intelligence - combined seed signal library.
import { INTEL_NICHES_A } from './intelNichesA';
import { INTEL_NICHES_B } from './intelNichesB';
import { INTEL_KEYWORDS } from './intelKeywords';
import {
  INTEL_DATASET_META,
  INTEL_TREND_TOPICS,
  INTEL_SEASONAL,
  INTEL_CONTENT_TYPES,
  INTEL_CATEGORIES,
  INTEL_AI_TAGS,
} from './intelTopics';

export const INTEL_NICHES = [...INTEL_NICHES_A, ...INTEL_NICHES_B];

export {
  INTEL_DATASET_META,
  INTEL_TREND_TOPICS,
  INTEL_SEASONAL,
  INTEL_CONTENT_TYPES,
  INTEL_CATEGORIES,
  INTEL_AI_TAGS,
  INTEL_KEYWORDS,
};