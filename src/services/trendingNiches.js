// Trending-niche list for the Adobe Analytics family of tools.
//
// Source of "trending": the admin-verified Adobe Stock 2025/2026 trend themes
// and hot keywords (src/data/microstockSeedData.js + Firestore overrides, read
// via microstockService). These are the platform's own official trend report
// topics — not made up. Each niche's live download data comes from
// /api/adobe-search.

import { listMicrostockPlatforms } from './microstockService';

export async function getTrendingNiches(limit = 18) {
  const platforms = await listMicrostockPlatforms();
  const adobe = platforms.find((p) => p.id === 'adobestock') || platforms[0];
  const seen = new Set();
  const out = [];

  const push = (name, hint) => {
    const key = String(name || '').trim().toLowerCase();
    if (!key || seen.has(key)) return;
    seen.add(key);
    out.push({ name: String(name).trim(), hint: hint || null });
  };

  // Official trend themes first (they are the strongest signal).
  for (const t of adobe?.trends?.topics || []) {
    if (t?.momentum === 'hot' || t?.momentum === 'new') push(t.name, t.hint);
  }
  for (const t of adobe?.trends?.topics || []) {
    if (t?.momentum !== 'hot' && t?.momentum !== 'new') push(t.name, t.hint);
  }
  // Then hot/steady keywords to round out the niche set.
  for (const k of adobe?.trends?.keywords || []) {
    if (typeof k === 'string') push(k);
  }

  return out.slice(0, limit);
}

// Top-N niches actually used for the multi-niche aggregations (keeps the load
// on the upstream proxy bounded).
export const AGGREGATE_NICHES = 8;