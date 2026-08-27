// Vercel serverless function that powers the "Adobe Analytics" tool inside
// the Microstock Analyzer.
//
// Two backends, tried in order:
//   1. ADOBE_STOCK_CLIENT_ID (optional, free key from https://console.adobe.io)
//      -> calls Adobe's official Stock Search API (stock.adobe.io).
//   2. Keyless fallback -> relays to the public csvnest.com/adobe-search
//      endpoint (Adobe's website data: downloads, views, AI status, creator
//      drill-down).
//
// If both fail, returns a clear error message.

const CSVNEST_ENDPOINT = 'https://csvnest.com/api/adobe-search';
const ADOBE_OFFICIAL = 'https://stock.adobe.io/Rest/Media/1/Search/Files';

// Firebase Admin for cache fallback
let db;
try {
  const { initializeApp, cert, getApps } = require('firebase-admin/app');
  const { getFirestore } = require('firebase-admin/firestore');
  if (!getApps().length) {
    initializeApp({
      credential: cert({
        projectId: process.env.FIREBASE_PROJECT_ID,
        clientEmail: process.env.FIREBASE_CLIENT_EMAIL,
        privateKey: process.env.FIREBASE_PRIVATE_KEY?.replace(/\\n/g, '\n'),
      }),
    });
  }
  db = getFirestore();
} catch { /* Firebase not configured */ }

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

  // --- Path 1: Adobe Stock official API (if key is set) ---
  if (process.env.ADOBE_STOCK_CLIENT_ID && keyword) {
    try {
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
      if (upstream.ok) {
        const raw = await upstream.json();
        const files = raw.files || [];
        const data = files.map((f) => ({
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
        }));
        let aiCount = 0, nonAiCount = 0;
        for (const d of data) { if (d.is_ai_generated || d.is_generative_ai) aiCount++; else nonAiCount++; }
        return res.json({ success: true, count: data.length, total_count: raw.nb_results || data.length, ai_count: aiCount || null, non_ai_count: nonAiCount || null, query: keyword, source: 'adobe-official', data });
      }
    } catch { /* fall through to csvnest */ }
  }

  // --- Path 2: csvnest.com keyless proxy ---
  try {
    const q = new URLSearchParams();
    q.set('offset', String(offset));
    q.set('sort', sort);
    q.set('type', type);
    q.set('ai', ai);
    if (keyword) q.set('keyword', keyword);
    if (creatorId) q.set('creator_id', creatorId);

    const upstream = await fetch(`${CSVNEST_ENDPOINT}?${q}`, {
      headers: { Accept: 'application/json' },
      signal: AbortSignal.timeout(15000),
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
    if (upstream.ok) return res.json(out);
    // csvnest returned error — fall through
  } catch { /* fall through */ }

  // --- Both failed - try aggregated cache ---
  try {
    const cacheSnap = await db.collection('microstock_search_cache').doc(keyword).get();
    if (cacheSnap.exists) {
      const cached = cacheSnap.data();
      return res.json({
        success: true,
        count: (cached.assets || []).length,
        total_count: cached.totalResults || (cached.assets || []).length,
        data: cached.assets || [],
        source: 'cache',
        cachedAt: cached.updatedAt,
      });
    }
  } catch { /* ignore */ }

  // --- Everything failed ---
  res.status(502).json({
    success: false,
    error: 'All search sources unavailable. Add PEXELS_API_KEY (free at https://www.pexels.com/api/) to Vercel env vars.',
    data: [],
  });
};