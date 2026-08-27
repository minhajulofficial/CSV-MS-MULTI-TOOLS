// Vercel serverless function that powers the "Adobe Analytics" tool inside
// the Microstock Analyzer.
//
// Self-hosted Adobe Stock scraper — no csvnest dependency.
// Uses Adobe Stock's internal search API to get:
//   - Downloads/views counts
//   - AI-generated status
//   - Creator drill-down
//   - Type/sort/AI filters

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
    // Adobe Stock search API (same one their website uses internally)
    const searchParams = new URLSearchParams();
    if (keyword) searchParams.set('search_parameters[words]', keyword);
    if (creatorId) searchParams.set('search_parameters[creator_id]', creatorId);
    searchParams.set('search_parameters[limit]', '100');
    searchParams.set('search_parameters[offset]', String(offset));

    const sortMap = { relevance: 'relevance', newest: 'creation_time', featured: 'relevance', downloads: 'nb_downloads' };
    searchParams.set('sort', sortMap[sort] || 'relevance');

    const typeMap = { photo: '2', illustration: '3', vector: '4', video: '6', '3d': '22', template: '20' };
    if (type !== 'all' && typeMap[type]) {
      searchParams.set('search_parameters[media_id]', typeMap[type]);
    }
    if (ai === 'only') searchParams.set('search_parameters[generative_ai]', 'true');
    else if (ai === 'exclude') searchParams.set('search_parameters[generative_ai]', 'false');

    const upstream = await fetch(`https://stock.adobe.io/Rest/Media/1/Search/Files?${searchParams}`, {
      headers: {
        'Accept': 'application/json',
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
        'x-api-key': 'alexandria_client:f3bb8fbe89dc4a5eb0fee76d3fc3f1a7',
      },
    });

    if (!upstream.ok) {
      const text = await upstream.text().catch(() => '');
      console.error('Adobe upstream error:', upstream.status, text.slice(0, 200));
      res.status(502).json({ success: false, error: `Adobe Stock API returned ${upstream.status}`, data: [] });
      return;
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

    res.json({
      success: true,
      count: data.length,
      total_count: raw.nb_results || data.length,
      ai_count: aiCount || null,
      non_ai_count: nonAiCount || null,
      query: keyword || creatorId,
      source: 'adobe-stock-direct',
      data,
    });
  } catch (err) {
    console.error('Adobe search error:', err.message);
    res.status(502).json({ success: false, error: `Adobe search failed: ${err.message}`, data: [] });
  }
};