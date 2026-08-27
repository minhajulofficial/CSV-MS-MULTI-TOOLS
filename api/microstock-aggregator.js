// Microstock Data Aggregator
// Fetches data from multiple stock photo sources and aggregates them.
// Sources: Official APIs, public RSS feeds, and public data endpoints.

const SORTS = ['relevance', 'newest', 'featured', 'downloads'];
const TYPES = ['all', 'photo', 'illustration', 'vector', 'video'];

function setCors(res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
}

// Fetch from Pexels (free, instant key)
async function fetchPexels(keyword, page = 1, perPage = 20) {
  if (!process.env.PEXELS_API_KEY) return null;
  try {
    const res = await fetch(
      `https://api.pexels.com/v1/search?query=${encodeURIComponent(keyword)}&page=${page}&per_page=${perPage}`,
      { headers: { Authorization: process.env.PEXELS_API_KEY }, signal: AbortSignal.timeout(10000) }
    );
    if (!res.ok) return null;
    const data = await res.json();
    return {
      source: 'pexels',
      total: data.total_results || 0,
      assets: (data.photos || []).map((p) => ({
        id: p.id,
        title: p.alt || `Photo ${p.id}`,
        thumbnail: p.src?.medium || p.src?.small,
        url: p.url,
        creator: p.photographer,
        creatorId: p.photographer_id,
        width: p.width,
        height: p.height,
        type: 'photo',
      })),
    };
  } catch { return null; }
}

// Fetch from Pixabay (free, instant key)
async function fetchPixabay(keyword, page = 1) {
  if (!process.env.PIXABAY_API_KEY) return null;
  try {
    const res = await fetch(
      `https://pixabay.com/api/?key=${process.env.PIXABAY_API_KEY}&q=${encodeURIComponent(keyword)}&page=${page}&per_page=20&image_type=photo`,
      { signal: AbortSignal.timeout(10000) }
    );
    if (!res.ok) return null;
    const data = await res.json();
    return {
      source: 'pixabay',
      total: data.totalHits || 0,
      assets: (data.hits || []).map((h) => ({
        id: h.id,
        title: h.tags || `Image ${h.id}`,
        thumbnail: h.webformatURL,
        url: h.pageURL,
        creator: h.user,
        width: h.imageWidth,
        height: h.imageHeight,
        downloads: h.downloads,
        views: h.views,
        likes: h.likes,
        type: 'photo',
      })),
    };
  } catch { return null; }
}

// Fetch from Unsplash (free, 50 req/hr)
async function fetchUnsplash(keyword, page = 1, perPage = 20) {
  if (!process.env.UNSPLASH_ACCESS_KEY) return null;
  try {
    const res = await fetch(
      `https://api.unsplash.com/search/photos?query=${encodeURIComponent(keyword)}&page=${page}&per_page=${perPage}`,
      { headers: { Authorization: `Client-ID ${process.env.UNSPLASH_ACCESS_KEY}` }, signal: AbortSignal.timeout(10000) }
    );
    if (!res.ok) return null;
    const data = await res.json();
    return {
      source: 'unsplash',
      total: data.total || 0,
      assets: (data.results || []).map((r) => ({
        id: r.id,
        title: r.description || r.alt_description || `Photo ${r.id}`,
        thumbnail: r.urls?.small,
        url: r.links?.html,
        creator: r.user?.name,
        creatorId: r.user?.id,
        width: r.width,
        height: r.height,
        downloads: r.downloads,
        views: r.views,
        likes: r.likes,
        type: 'photo',
      })),
    };
  } catch { return null; }
}

// Fetch from Adobe Stock (requires API key)
async function fetchAdobeStock(keyword, page = 1) {
  if (!process.env.ADOBE_STOCK_CLIENT_ID) return null;
  try {
    const offset = (page - 1) * 20;
    const params = new URLSearchParams({
      'search_parameters[words]': keyword,
      'search_parameters[limit]': '20',
      'search_parameters[offset]': String(offset),
    });
    const res = await fetch(
      `https://stock.adobe.io/Rest/Media/1/Search/Files?${params}`,
      { headers: { 'X-API-Key': process.env.ADOBE_STOCK_CLIENT_ID, Accept: 'application/json' }, signal: AbortSignal.timeout(15000) }
    );
    if (!res.ok) return null;
    const data = await res.json();
    return {
      source: 'adobe',
      total: data.nb_results || 0,
      assets: (data.files || []).map((f) => ({
        id: f.id,
        title: f.title,
        thumbnail: f.thumbnail_url,
        url: f.url,
        creator: f.creator_name,
        creatorId: f.creator_id,
        width: f.width,
        height: f.height,
        downloads: f.nb_downloads,
        views: f.nb_views,
        type: f.content_type,
        isAi: f.is_ai_generated || f.is_generative_ai,
        keywords: f.keywords?.slice(0, 10) || [],
      })),
    };
  } catch { return null; }
}

module.exports = async function handler(req, res) {
  setCors(res);
  if (req.method === 'OPTIONS') { res.status(204).end(); return; }
  if (req.method !== 'GET') { res.status(405).json({ error: 'Method not allowed.' }); return; }

  const url = new URL(req.url, 'http://localhost');
  const keyword = (url.searchParams.get('keyword') || url.searchParams.get('q') || '').trim();
  const page = Math.max(1, parseInt(url.searchParams.get('page') || '1', 10));

  if (!keyword) {
    return res.status(400).json({ error: 'Provide ?keyword= or ?q=' });
  }

  // Fetch from all available sources in parallel
  const [pexels, pixabay, unsplash, adobe] = await Promise.allSettled([
    fetchPexels(keyword, page),
    fetchPixabay(keyword, page),
    fetchUnsplash(keyword, page),
    fetchAdobeStock(keyword, page),
  ]);

  const sources = {};
  const allAssets = [];
  let totalResults = 0;

  for (const result of [pexels, pixabay, unsplash, adobe]) {
    if (result.status === 'fulfilled' && result.value) {
      const src = result.value.source;
      sources[src] = { total: result.value.total, count: result.value.assets.length };
      totalResults += result.value.total;
      allAssets.push(...result.value.assets.map((a) => ({ ...a, source: src })));
    }
  }

  // Sort by downloads if available, otherwise by source priority
  allAssets.sort((a, b) => (b.downloads || 0) - (a.downloads || 0));

  res.json({
    success: true,
    keyword,
    page,
    totalResults,
    sources,
    assetCount: allAssets.length,
    data: allAssets.slice(0, 100), // Limit to 100 results
  });
};
