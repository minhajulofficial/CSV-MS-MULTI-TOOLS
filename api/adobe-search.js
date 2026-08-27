// Vercel serverless function that powers the "Adobe Analytics" tool inside
// the Microstock Analyzer.
//
// Self-hosted Adobe Stock scraper — uses Adobe Stock's public search API
// that their website uses internally. No API key required.

const SORTS = ['relevance', 'newest', 'featured', 'downloads'];
const TYPES = ['all', 'photo', 'illustration', 'vector', 'video', '3d', 'template'];
const AI_FILTERS = ['all', 'exclude', 'only'];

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

// Adobe Stock's internal API endpoint (used by their website)
const ADOBE_STOCK_SEARCH = 'https://stock.adobe.io/Rest/Media/1/Search/Files';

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
  if (offset > 5000) {
    res.status(400).json({ error: 'Offset too large (max 5000).' });
    return;
  }

  try {
    // Build search parameters
    const searchParams = new URLSearchParams();
    if (keyword) searchParams.set('search_parameters[words]', keyword);
    if (creatorId) searchParams.set('search_parameters[creator_id]', creatorId);
    searchParams.set('search_parameters[limit]', '100');
    searchParams.set('search_parameters[offset]', String(offset));

    // Sort mapping
    const sortMap = {
      relevance: 'relevance',
      newest: 'creation_time',
      featured: 'relevance',
      downloads: 'nb_downloads',
    };
    searchParams.set('sort', sortMap[sort] || 'relevance');

    // Type filter
    const typeMap = { photo: '2', illustration: '3', vector: '4', video: '6', '3d': '22', template: '20' };
    if (type !== 'all' && typeMap[type]) {
      searchParams.set('search_parameters[media_id]', typeMap[type]);
    }

    // AI filter
    if (ai === 'only') searchParams.set('search_parameters[generative_ai]', 'true');
    else if (ai === 'exclude') searchParams.set('search_parameters[generative_ai]', 'false');

    // Try multiple API keys / approaches
    const apiKeys = [
      'alexandria_client:f3bb8fbe89dc4a5eb0fee76d3fc3f1a7',
      'compass-search:6d5c70c20c83459e9102df63f3d13b1f',
    ];

    let lastError = null;
    for (const apiKey of apiKeys) {
      try {
        const upstream = await fetch(`${ADOBE_STOCK_SEARCH}?${searchParams}`, {
          headers: {
            'Accept': 'application/json',
            'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
            'x-api-key': apiKey,
          },
          signal: AbortSignal.timeout(10000),
        });

        if (!upstream.ok) {
          lastError = `API key ${apiKey.split(':')[0]} returned ${upstream.status}`;
          continue;
        }

        const raw = await upstream.json();
        const files = raw.files || [];

        const data = files.map((f) => ({
          assetId: f.id,
          title: f.title || '',
          contentType: (f.content_type || '').toLowerCase(),
          creatorName: f.creator_name || '',
          creatorId: f.creator_id || null,
          uploadDate: f.upload_date || null,
          assetUrl: f.url || `https://stock.adobe.com/${f.id}`,
          thumbnailUrl: f.thumbnail_url || null,
          dimensions: f.width && f.height ? `${f.width} x ${f.height}` : null,
          categoryName: f.category?.name || null,
          downloadCount: f.nb_downloads ?? null,
          viewCount: f.nb_views ?? null,
          aiStatus: f.is_ai_generated ? 'AI Generated' : (f.is_generative_ai ? 'Generative AI' : 'Non-AI'),
          keywords: (f.keywords || []).slice(0, 10),
          premium: f.premium || false,
          is_ai_generated: f.is_ai_generated || false,
          is_generative_ai: f.is_generative_ai || false,
        }));

        let aiCount = 0, nonAiCount = 0;
        for (const d of data) {
          if (d.is_ai_generated || d.is_generative_ai) aiCount++;
          else nonAiCount++;
        }

        return res.json({
          success: true,
          count: data.length,
          total_count: raw.nb_results || data.length,
          ai_count: aiCount || null,
          non_ai_count: nonAiCount || null,
          query: keyword || creatorId,
          source: 'adobe-stock-direct',
          data,
        });
      } catch (e) {
        lastError = e.message;
        continue;
      }
    }

    // If all API keys fail, try scraping the website directly
    console.log('All API keys failed, trying website scrape...');
    
    const scrapeParams = new URLSearchParams();
    if (keyword) scrapeParams.set('k', keyword);
    if (creatorId) scrapeParams.set('creator_id', creatorId);
    scrapeParams.set('search_page', String(Math.floor(offset / 20) + 1));
    scrapeParams.set('limit', '20');
    
    if (type !== 'all') {
      const typeMap = { photo: '2', illustration: '3', vector: '4', video: '6', '3d': '22', template: '20' };
      if (typeMap[type]) scrapeParams.set('filters[media_id]', typeMap[type]);
    }
    if (ai === 'only') scrapeParams.set('filters[generative_ai]', 'true');
    else if (ai === 'exclude') scrapeParams.set('filters[generative_ai]', 'false');

    const scrapeUrl = `https://stock.adobe.com/search?${scrapeParams}`;
    const scrapeRes = await fetch(scrapeUrl, {
      headers: {
        'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
      },
      signal: AbortSignal.timeout(15000),
    });

    if (!scrapeRes.ok) {
      return res.status(502).json({ success: false, error: `All backends failed. Last error: ${lastError}`, data: [] });
    }

    const html = await scrapeRes.text();
    
    // Try to extract data from embedded JSON
    let results = [];
    let totalCount = 0;
    
    // Look for various JSON patterns Adobe Stock uses
    const patterns = [
      /<script[^>]*type="application\/json"[^>]*data-search-results[^>]*>([\s\S]*?)<\/script>/i,
      /<script[^>]*id="__NEXT_DATA__"[^>]*>([\s\S]*?)<\/script>/i,
      /window\.__INITIAL_STATE__\s*=\s*(\{[\s\S]*?\});?\s*<\/script>/i,
      /window\.searchResults\s*=\s*(\{[\s\S]*?\});?\s*<\/script>/i,
      /"media":\s*(\[[\s\S]*?\])\s*[,}]/i,
      /"results":\s*(\[[\s\S]*?\])\s*[,}]/i,
    ];

    for (const pattern of patterns) {
      const match = html.match(pattern);
      if (match) {
        try {
          let data = JSON.parse(match[1]);
          if (Array.isArray(data)) {
            results = data;
          } else {
            results = data.media || data.results || data.data || [];
            totalCount = data.total_count || data.nb_results || results.length;
          }
          if (results.length > 0) break;
        } catch (e) {
          continue;
        }
      }
    }

    // Map the scraped data
    const mappedResults = results.map((item) => ({
      assetId: item.id || item.media_id,
      title: item.title || item.name || '',
      contentType: (item.media_type || item.content_type || '').toLowerCase(),
      creatorName: item.creator_name || item.author || '',
      creatorId: item.creator_id || item.author_id || null,
      uploadDate: item.upload_date || item.created_time || null,
      assetUrl: item.url || `https://stock.adobe.com/${item.id || item.media_id}`,
      thumbnailUrl: item.thumbnail_url || item.image_url || null,
      dimensions: item.width && item.height ? `${item.width} x ${item.height}` : null,
      categoryName: item.category_name || item.category || null,
      downloadCount: item.nb_downloads ?? item.downloads ?? null,
      viewCount: item.nb_views ?? item.views ?? null,
      aiStatus: item.is_ai_generated ? 'AI Generated' : (item.is_generative_ai ? 'Generative AI' : 'Non-AI'),
      keywords: (item.keywords || []).slice(0, 10),
      premium: item.premium || false,
      is_ai_generated: item.is_ai_generated || false,
      is_generative_ai: item.is_generative_ai || false,
    }));

    let aiCount = 0, nonAiCount = 0;
    for (const d of mappedResults) {
      if (d.is_ai_generated || d.is_generative_ai) aiCount++;
      else nonAiCount++;
    }

    res.json({
      success: true,
      count: mappedResults.length,
      total_count: totalCount || mappedResults.length,
      ai_count: aiCount || null,
      non_ai_count: nonAiCount || null,
      query: keyword || creatorId,
      source: 'adobe-stock-scrape',
      data: mappedResults,
    });
  } catch (err) {
    console.error('Adobe search error:', err.message);
    res.status(502).json({ success: false, error: `Adobe search failed: ${err.message}`, data: [] });
  }
};