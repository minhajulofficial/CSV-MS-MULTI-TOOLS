// Vercel serverless function that powers the "Adobe Analytics" tool inside
// the Microstock Analyzer.
//
// Two backends, tried in order:
//   1. ADOBE_STOCK_CLIENT_ID (optional, free key from https://console.adobe.io)
//      -> calls Adobe's official Stock Search API (stock.adobe.io). Stable and
//         sanctioned, but that API does not expose download/view counts or the
//         AI-generated flag, and it supports none of csvnest's fancy filters.
//   2. Keyless fallback -> relays to the public csvnest.com/adobe-search
//      endpoint (Adobe's website data: downloads, views, AI status, creator
//      drill-down). No API key required. NOTE: this is a third-party backend;
//      if it rate-limits or disappears, set ADOBE_STOCK_CLIENT_ID to switch to
//      path 1 without any frontend change.
//
// The client only ever talks to this same-origin function, so the upstream
// choice stays hidden and the tool keeps working if csvnest changes CORS.

const CSVNEST_ENDPOINT = 'https://csvnest.com/api/adobe-search';
const ADOBE_OFFICIAL = 'https://stock.adobe.io/Rest/Media/1/Search/Files';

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

  if (req.method === 'OPTIONS') {
    res.status(204).end();
    return;
  }
  if (req.method !== 'GET') {
    res.status(405).json({ error: 'Method not allowed.' });
    return;
  }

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
    if (process.env.ADOBE_STOCK_CLIENT_ID) {
      // Official Adobe path — no downloads/views/AI status, basic sort only.
      const q = new URLSearchParams();
      q.set('search_terms', keyword);
      q.set('limit', '100');
      q.set('offset', String(offset));
      if (creatorId) {
        res.status(400).json({ error: 'Contributor search needs the csvnest backend (set no ADOBE_STOCK_CLIENT_ID).' });
        return;
      }
      const upstream = await fetch(`${ADOBE_OFFICIAL}?${q}`, {
        headers: { 'X-API-Key': process.env.ADOBE_STOCK_CLIENT_ID, Accept: 'application/json' },
      });
      const raw = await upstream.json();
      const files = (raw.files || []).map((f) => ({
        assetId: f.id,
        title: f.title || '',
        contentType: f.content_type || '',
        creatorName: f.creator_name || '',
        creatorId: f.creator_id || null,
        uploadDate: f.upload_date || null,
        assetUrl: f.url || `https://stock.adobe.com/${f.id}`,
        thumbnailUrl: f.thumbnail_url || null,
        dimensions: f.width && f.height ? `${f.width} x ${f.height}` : null,
        categoryName: f.category?.name || null,
        downloadCount: null,
        viewCount: null,
        aiStatus: null,
        keywords: f.keywords || [],
      }));
      res.json({
        success: true,
        count: files.length,
        total_count: raw.nb_results || files.length,
        ai_count: null,
        non_ai_count: null,
        query: keyword,
        source: 'adobe-official',
        data: files,
      });
      return;
    }

    // Keyless csvnest backend (primary).
    const q = new URLSearchParams();
    q.set('offset', String(offset));
    q.set('sort', sort);
    q.set('type', type);
    q.set('ai', ai);
    if (keyword) q.set('keyword', keyword);
    if (creatorId) q.set('creator_id', creatorId);

    const upstream = await fetch(`${CSVNEST_ENDPOINT}?${q}`, {
      headers: { Accept: 'application/json' },
    });
    const raw = await upstream.json();
    const out = {
      success: !!raw.success,
      count: Array.isArray(raw.data) ? raw.data.length : 0,
      total_count: raw.total_count ?? null,
      ai_count: raw.ai_count ?? null,
      non_ai_count: raw.non_ai_count ?? null,
      query: keyword || creatorId,
      source: 'csvnest',
      data: Array.isArray(raw.data) ? raw.data : [],
      error: raw.error || null,
    };
    res.status(upstream.ok ? 200 : 502).json(out);
  } catch (err) {
    res.status(502).json({ success: false, error: `Adobe search failed: ${err.message}`, data: [] });
  }
};