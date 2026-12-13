// platformRules.js — per-platform metadata rules for the generator and the
// sanitizer. One file owns the numbers (same pattern as dreamstimeRules.js);
// callers read them through getPlatformRule() so a platform change never
// means hunting through aiApi.js.
//
// Sources: Dreamstime limits come from DREAMSTIME_LIMITS (dreamstimeRules.js).
// Freepik title cap (100 chars) and the Adobe/Freepik "no description"
// behaviour comes from the comparison pass (the reference generator asks for an
// empty description on Adobe + Freepik because those platforms use the
// title only); Shutterstock / Vecteezy / Pond5 / Depositphotos / 123RF
// title caps are the platforms' published 200-character title limits.

import { DREAMSTIME_LIMITS } from './dreamstimeRules';

export const PLATFORM_RULES = {
  adobestock: {
    label: 'Adobe Stock',
    titleMaxChars: 200,
    // Adobe Stock takes at most 49 keywords (contributor help, since 2021).
    keywordsMax: 49,
    // Adobe Stock uses the title only — the description field is left empty.
    descriptionMode: 'empty',
    stripWords: [],
  },
  shutterstock: {
    label: 'Shutterstock',
    titleMaxChars: 200,
    keywordsMax: 50,
    descriptionMode: 'normal',
    stripWords: [],
  },
  freepik: {
    label: 'Freepik',
    titleMaxChars: 100,
    // Freepik uses title + prompt, no description.
    descriptionMode: 'empty',
    stripWords: [],
  },
  vecteezy: {
    label: 'Vecteezy',
    titleMaxChars: 200,
    descriptionMode: 'normal',
    // Vecteezy rejects these as keywords / title filler.
    stripWords: ['vector', 'photo', 'video', 'illustration'],
  },
  pond5: {
    label: 'Pond5',
    titleMaxChars: 200,
    descriptionMode: 'normal',
    stripWords: [],
  },
  depositphotos: {
    label: 'Depositphotos',
    titleMaxChars: 200,
    descriptionMode: 'normal',
    stripWords: [],
  },
  '123rf': {
    label: '123RF',
    titleMaxChars: 200,
    descriptionMode: 'normal',
    stripWords: [],
  },
  dreamstime: {
    label: 'Dreamstime',
    titleMaxChars: DREAMSTIME_LIMITS.titleMax,
    keywordsMax: DREAMSTIME_LIMITS.kwHardCap,
    descriptionMode: 'normal',
    stripWords: [],
  },
  general: {
    label: 'General',
    titleMaxChars: null,
    descriptionMode: 'normal',
    stripWords: [],
  },
};

export function getPlatformRule(platform) {
  return PLATFORM_RULES[platform] || PLATFORM_RULES.general;
}

// Platform cap wins over the user's own max: min(userMax, platform cap).
export function platformTitleMax(platform, userMax) {
  const cap = getPlatformRule(platform).titleMaxChars;
  return cap ? Math.min(userMax, cap) : userMax;
}

// Most keywords the platform accepts (null = no known cap). The generator
// clamps the user's keyword range to it so an upload never loses keywords.
export function platformKeywordsMax(platform) {
  return getPlatformRule(platform).keywordsMax || null;
}

// Platform cap wins over the user's own keyword max; the min follows it
// down so the range stays valid (min < max).
export function platformKeywordBounds(platform, min, max) {
  const cap = platformKeywordsMax(platform);
  if (!cap) return { min, max };
  const hi = Math.min(max, cap);
  return { min: Math.min(min, hi - 1), max: hi };
}

export function platformDescriptionMode(platform) {
  return getPlatformRule(platform).descriptionMode;
}

export function platformStripWords(platform) {
  return getPlatformRule(platform).stripWords || [];
}
