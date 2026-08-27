// Stock Photo Aggregator - Search API
// Clients can search across multiple stock photo sites.

const { scrapeAll, saveToFirestore, getFromCache } = require('./scrape');

function setCors(res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
}

module.exports = async function handler(req, res) {
  setCors(res);
  if (req.method === 'OPTIONS') { res.status(204).end(); return; }
  if (req.method !== 'GET') { res.status(405).json({ error: 'Method not allowed.' }); return; }

  const url = new URL(req.url, 'http://localhost');
  const keyword = (url.searchParams.get('keyword') || url.searchParams.get('q') || '').trim();
  const page = Math.max(1, parseInt(url.searchParams.get('page') || '1', 10));
  const perPage = Math.min(50, Math.max(1, parseInt(url.searchParams.get('per_page') || '20', 10)));

  if (!keyword) {
    return res.status(400).json({ error: 'Provide ?keyword= or ?q=' });
  }

  // Try cache first
  const cached = await getFromCache(keyword);
  if (cached) {
    return res.json({
      success: true,
      keyword,
      page,
      perPage,
      totalResults: cached.totalResults,
      sources: cached.sources,
      assetCount: cached.assets.length,
      data: cached.assets.slice((page - 1) * perPage, page * perPage),
      fromCache: true,
    });
  }

  // Scrape fresh data
  const result = await scrapeAll(keyword, page, perPage);

  // Save to cache
  await saveToFirestore(keyword, result);

  res.json({
    success: true,
    keyword: result.keyword,
    page: result.page,
    perPage: result.perPage,
    totalResults: result.totalResults,
    sources: result.sources,
    assetCount: result.assetCount,
    data: result.assets,
    fromCache: false,
  });
};
