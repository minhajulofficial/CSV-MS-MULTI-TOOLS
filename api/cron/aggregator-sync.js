// Vercel Cron Job: Aggregator Auto-Sync
// Runs every 6 hours to refresh cached search results.
// Vercel Cron: 0 */6 * * *

const { scrapeAll, saveToFirestore, getFromCache } = require('../aggregator/scrape');

// Default trending keywords to keep cached
const DEFAULT_KEYWORDS = [
  'nature', 'business', 'technology', 'people', 'abstract',
  'background', 'food', 'travel', 'fitness', 'education',
  'architecture', 'workspace', 'team', 'city', 'mountain',
];

module.exports = async function handler(req, res) {
  // Verify cron secret
  if (req.headers.authorization !== `Bearer ${process.env.CRON_SECRET}`) {
    return res.status(401).json({ error: 'Unauthorized' });
  }

  console.log('[AggregatorSync] Starting auto-sync...');
  const results = {};
  let synced = 0;

  for (const keyword of DEFAULT_KEYWORDS) {
    console.log(`[AggregatorSync] Syncing: ${keyword}`);
    
    try {
      const result = await scrapeAll(keyword, 1, 20);
      await saveToFirestore(keyword, result);
      results[keyword] = { ok: true, sources: Object.keys(result.sources), assetCount: result.assetCount };
      synced++;
    } catch (e) {
      console.error(`[AggregatorSync] Error syncing ${keyword}:`, e.message);
      results[keyword] = { ok: false, error: e.message };
    }
  }

  console.log(`[AggregatorSync] Done. ${synced}/${DEFAULT_KEYWORDS.length} synced.`);

  res.json({
    success: true,
    timestamp: new Date().toISOString(),
    synced,
    total: DEFAULT_KEYWORDS.length,
    results,
  });
};
