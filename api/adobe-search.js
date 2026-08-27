// Vercel serverless function that powers the "Adobe Analytics" tool inside
// the Microstock Analyzer.
//
// Two backends:
//   1. ADOBE_STOCK_CLIENT_ID (if set) — Adobe Stock official API
//   2. PEXELS_API_KEY (fallback) — free, instant key from https://www.pexels.com/api/
//
// Adobe Stock blocks cloud IPs (Vercel), so scraping doesn't work.
// Get a free Pexels key instantly at https://www.pexels.com/api/

const SORTS = ['relevance', 'newest', 'featured', 'downloads'];
const TYPES = ['all', 'photo', 'illustration', 'vector', 'video', '3d', 'template'];
const AI_FILTERS = ['all', 'exclude', 'only'];
const ADOBE_OFFICIAL = 'https://stock.adobe.io/Rest/Media/1/Search/Files';

function setCors(res, origin) {
  if (origin) {
    res.setHeader('Access-Control-Allow-Origin', origin);
    res.setHeader('Vary', 'Origin');
  } else {
    res.setHeader('Access-Control-Allow-Origin', '*');
  }
  res.setHeader('Access-Control-Allow-Methods', 'GET, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
}

// Try Adobe Stock official API
async function searchAdobeStock(keyword, offset, sort, type, ai) {
  if (!process.env.ADOBE_STOCK_CLIENT_ID) return null;

  const q = new URLSearchParams();
  q.set('search_parameters[words]', keyword);
  q.set('search_parameters[limit]', '100');
  q.set('search_parameters[offset]', String(offset));
  const sortMap = { relevance: 'relevance', newest: 'creation_time', featured: 'relevance', downloads: 'nb_downloads' };
  q.set('sort', sortMap[sort] || 'relevance');
  const typeMap = { photo: '2', illustration: '3', vector: '4', video: '6', '3d': '22', template: '20' };
  if (type !== 'all' && typeMap[type]) q.set('search_parameters[media_id]', typeMap[type]);
  if (ai === 'only') q.set('search_parameters[generative_ai]', 'true');
  else if (ai === 'exclude') q.set('search_parameters[generative_ai]', 'false');

  const upstream = await fetch(`${ADOBE_OFFICIAL}?${q}`, {
    headers: { 'X-API-Key': process.env.ADOBE_STOCK_CLIENT_ID, Accept: 'application/json' },
    signal: AbortSignal.timeout(15000),
  });
  if (!upstream.ok) return null;
  const raw = await upstream.json();
  const files = raw.files || [];
  return {
    success: true,
    count: files.length,
    total_count: raw.nb_results || files.length,
    data: files.map((f) => ({
      assetId: f.id, title: f.title || '', contentType: (f.content_type || '').toLowerCase(),
      creatorName: f.creator_name || '', creatorId: f.creator_id || null,
      uploadDate: f.upload_date || null, assetUrl: f.url || `https://stock.adobe.com/${f.id}`,
      thumbnailUrl: f.thumbnail_url || null,
      dimensions: f.width && f.height ? `${f.width} x ${f.height}` : null,
      categoryName: f.category?.name || null,
      downloadCount: f.nb_downloads ?? null, viewCount: f.nb_views ?? null,
      aiStatus: f.is_ai_generated ? 'AI Generated' : (f.is_generative_ai ? 'Generative AI' : 'Non-AI'),
      keywords: (f.keywords || []).slice(0, 10), premium: f.premium || false,
      is_ai_generated: f.is_ai_generated || false, is_generative_ai: f.is_generative_ai || false,
      source: 'adobe',
    })),
    source: 'adobe-official',
  };
}

// Try Pexels API (free, instant key)
async function searchPexels(keyword, offset, type) {
  if (!process.env.PEXELS_API_KEY) return null;

  const perPage = 80;
  const page = Math.floor(offset / perPage) + 1;
  const isVideo = type === 'video';

  const endpoint = isVideo
    ? `https://api.pexels.com/videos/search?query=${encodeURIComponent(keyword)}&page=${page}&per_page=${perPage}`
    : `https://api.pexels.com/v1/search?query=${encodeURIComponent(keyword)}&page=${page}&per_page=${perPage}`;

  const upstream = await fetch(endpoint, {
    headers: { Authorization: process.env.PEXELS_API_KEY },
    signal: AbortSignal.timeout(15000),
  });
  if (!upstream.ok) return null;
  const raw = await upstream.json();

  const items = isVideo ? (raw.videos || []) : (raw.photos || []);
  const data = items.map((item) => {
    if (isVideo) {
      const best = (item.video_files || []).sort((a, b) => (b.height || 0) - (a.height || 0))[0] || {};
      return {
        assetId: item.id, title: item.user?.name || `Video ${item.id}`, contentType: 'video',
        creatorName: item.user?.name || '', creatorId: item.user?.id || null,
        uploadDate: null, assetUrl: item.url || `https://www.pexels.com/video/${item.id}/`,
        thumbnailUrl: item.image || item.video_pictures?.[0]?.picture || null,
        dimensions: item.width && item.height ? `${item.width} x ${item.height}` : null,
        categoryName: null, downloadCount: null, viewCount: null, aiStatus: 'Non-AI',
        keywords: [], premium: false, is_ai_generated: false, is_generative_ai: false,
        videoUrl: best.link || null, source: 'pexels',
      };
    }
    return {
      assetId: item.id, title: item.alt || `Photo ${item.id}`, contentType: 'photo',
      creatorName: item.photographer || '', creatorId: item.photographer_id || null,
      uploadDate: null, assetUrl: item.url || `https://www.pexels.com/photo/${item.id}/`,
      thumbnailUrl: item.src?.large2x || item.src?.large || item.src?.medium || null,
      dimensions: item.width && item.height ? `${item.width} x ${item.height}` : null,
      categoryName: null, downloadCount: null, viewCount: null, aiStatus: 'Non-AI',
      keywords: [], premium: false, is_ai_generated: false, is_generative_ai: false,
      avgColor: item.avg_color || null, source: 'pexels',
    };
  });

  return {
    success: true,
    count: data.length,
    total_count: raw.total_results || data.length,
    data,
    source: 'pexels',
  };
}

module.exports = async function handler(req, res) {
  const origin = req.headers.origin || '';
  setCors(res, origin);

  if (req.method === 'OPTIONS') { res.status(204).end(); return; }
  if (req.method !== 'GET') { res.status(405).json({ error: 'Method not allowed.' }); return; }

  const url = new URL(req.url, 'http://localhost');
  const keyword = (url.searchParams.get('keyword') || '').trim();
  const creatorId = (url.searchParams.get('creator_id') || '').trim();
  const offset = Math.max(0, parseInt(url.searchParams.get('offset') || '0', 10) || 0);
  const sort = SORTS.includes(url.searchParams.get('sort')) ? url.searchParams.get('sort') : 'relevance';
  const type = TYPES.includes(url.searchParams.get('type')) ? url.searchParams.get('type') : 'all';
  const ai = AI_FILTERS.includes(url.searchParams.get('ai')) ? url.searchParams.get('ai') : 'all';

  if (!keyword && !creatorId) {
    res.status(400).json({ error: 'Provide either ?keyword= or ?creator_id=.' });
    return;
  }

  // No API keys configured at all
  if (!process.env.ADOBE_STOCK_CLIENT_ID && !process.env.PEXELS_API_KEY) {
    return res.status(503).json({
      success: false,
      error: 'Adobe Analytics requires an API key. Add PEXELS_API_KEY (free, instant at https://www.pexels.com/api/) or ADOBE_STOCK_CLIENT_ID to Vercel env vars.',
      setupUrl: 'https://www.pexels.com/api/',
      data: [],
    });
  }

  // Creator search only works with Adobe Stock
  if (creatorId && !process.env.ADOBE_STOCK_CLIENT_ID) {
    return res.status(400).json({
      success: false,
      error: 'Contributor search requires Adobe Stock API key. Apply at https://console.adobe.io',
      data: [],
    });
  }

  try {
    // Try Adobe Stock first
    const adobeResult = await searchAdobeStock(keyword, offset, sort, type, ai).catch(() => null);
    if (adobeResult && adobeResult.success) return res.json(adobeResult);

    // Fallback to Pexels
    const pexelsResult = await searchPexels(keyword, offset, type).catch(() => null);
    if (pexelsResult && pexelsResult.success) return res.json(pexelsResult);

    // Both failed
    const hasAdobeKey = !!process.env.ADOBE_STOCK_CLIENT_ID;
    const hasPexelsKey = !!process.env.PEXELS_API_KEY;
    res.status(502).json({
      success: false,
      error: `Search failed. ${hasAdobeKey ? 'Adobe Stock API returned error. ' : ''}${hasPexelsKey ? 'Pexels API returned error.' : ''}`,
      data: [],
    });
  } catch (err) {
    console.error('Search error:', err.message);
    res.status(502).json({ success: false, error: `Search failed: ${err.message}`, data: [] });
  }
};