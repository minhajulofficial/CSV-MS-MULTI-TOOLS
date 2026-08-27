// Vercel serverless function that powers the "Adobe Analytics" tool inside
// the Microstock Analyzer.
//
// Requires ADOBE_STOCK_CLIENT_ID env var (free key from https://console.adobe.io).
// Adobe Stock blocks requests from cloud IPs (Vercel, AWS, etc.) so
// direct scraping is not possible — the official API is the only reliable path.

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

  // Check for API key
  if (!process.env.ADOBE_STOCK_CLIENT_ID) {
    return res.status(503).json({
      success: false,
      error: 'Adobe Analytics requires an API key. Get a free key at https://console.adobe.io and add ADOBE_STOCK_CLIENT_ID to Vercel env vars.',
      setupUrl: 'https://console.adobe.io',
      data: [],
    });
  }

  if (creatorId) {
    return res.status(400).json({
      success: false,
      error: 'Contributor search is not available via the Adobe Stock API. Use keyword search instead.',
      data: [],
    });
  }

  try {
    const q = new URLSearchParams();
    q.set('search_parameters[words]', keyword);
    q.set('search_parameters[limit]', '100');
    q.set('search_parameters[offset]', String(offset));

    const sortMap = { relevance: 'relevance', newest: 'creation_time', featured: 'relevance', downloads: 'nb_downloads' };
    q.set('sort', sortMap[sort] || 'relevance');

    const typeMap = { photo: '2', illustration: '3', vector: '4', video: '6', '3d': '22', template: '20' };
    if (type !== 'all' && typeMap[type]) {
      q.set('search_parameters[media_id]', typeMap[type]);
    }

    if (ai === 'only') q.set('search_parameters[generative_ai]', 'true');
    else if (ai === 'exclude') q.set('search_parameters[generative_ai]', 'false');

    const upstream = await fetch(`${ADOBE_OFFICIAL}?${q}`, {
      headers: {
        'X-API-Key': process.env.ADOBE_STOCK_CLIENT_ID,
        'Accept': 'application/json',
      },
      signal: AbortSignal.timeout(15000),
    });

    const raw = await upstream.json();

    if (!upstream.ok) {
      console.error('Adobe API error:', upstream.status, JSON.stringify(raw).slice(0, 300));
      return res.status(502).json({
        success: false,
        error: `Adobe Stock API returned ${upstream.status}: ${raw.message || raw.error || 'Unknown error'}`,
        data: [],
      });
    }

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

    res.json({
      success: true,
      count: data.length,
      total_count: raw.nb_results || data.length,
      ai_count: aiCount || null,
      non_ai_count: nonAiCount || null,
      query: keyword,
      source: 'adobe-official',
      data,
    });
  } catch (err) {
    console.error('Adobe search error:', err.message);
    res.status(502).json({ success: false, error: `Adobe search failed: ${err.message}`, data: [] });
  }
};