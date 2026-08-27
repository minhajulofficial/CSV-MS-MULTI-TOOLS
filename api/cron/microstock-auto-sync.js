// Vercel Cron Job: Microstock Auto-Sync
// Runs daily to fetch data from multiple sources and update Firestore.
// Vercel Cron: 0 4 * * * (daily at 4 AM UTC)

const { initializeApp, cert, getApps } = require('firebase-admin/app');
const { getFirestore } = require('firebase-admin/firestore');

if (!getApps().length) {
  try {
    initializeApp({
      credential: cert({
        projectId: process.env.FIREBASE_PROJECT_ID,
        clientEmail: process.env.FIREBASE_CLIENT_EMAIL,
        privateKey: process.env.FIREBASE_PRIVATE_KEY?.replace(/\\n/g, '\n'),
      }),
    });
  } catch (e) {
    console.error('Firebase init error:', e.message);
  }
}

const db = getFirestore();

// Trending keywords to sync (updated by admin)
const DEFAULT_KEYWORDS = [
  'nature', 'business', 'technology', 'people', 'abstract',
  'background', 'food', 'travel', 'fitness', 'education',
];

// Fetch from Pexels
async function fetchPexels(keyword) {
  if (!process.env.PEXELS_API_KEY) return null;
  try {
    const res = await fetch(
      `https://api.pexels.com/v1/search?query=${encodeURIComponent(keyword)}&per_page=10`,
      { headers: { Authorization: process.env.PEXELS_API_KEY }, signal: AbortSignal.timeout(10000) }
    );
    if (!res.ok) return null;
    const data = await res.json();
    return {
      source: 'pexels',
      total: data.total_results || 0,
      assets: (data.photos || []).map((p) => ({
        id: `pexels-${p.id}`,
        title: p.alt || `Photo ${p.id}`,
        thumbnail: p.src?.medium,
        url: p.url,
        creator: p.photographer,
        width: p.width,
        height: p.height,
      })),
    };
  } catch { return null; }
}

// Fetch from Pixabay
async function fetchPixabay(keyword) {
  if (!process.env.PIXABAY_API_KEY) return null;
  try {
    const res = await fetch(
      `https://pixabay.com/api/?key=${process.env.PIXABAY_API_KEY}&q=${encodeURIComponent(keyword)}&per_page=10`,
      { signal: AbortSignal.timeout(10000) }
    );
    if (!res.ok) return null;
    const data = await res.json();
    return {
      source: 'pixabay',
      total: data.totalHits || 0,
      assets: (data.hits || []).map((h) => ({
        id: `pixabay-${h.id}`,
        title: h.tags,
        thumbnail: h.webformatURL,
        url: h.pageURL,
        creator: h.user,
        downloads: h.downloads,
        views: h.views,
      })),
    };
  } catch { return null; }
}

// Fetch from Unsplash
async function fetchUnsplash(keyword) {
  if (!process.env.UNSPLASH_ACCESS_KEY) return null;
  try {
    const res = await fetch(
      `https://api.unsplash.com/search/photos?query=${encodeURIComponent(keyword)}&per_page=10`,
      { headers: { Authorization: `Client-ID ${process.env.UNSPLASH_ACCESS_KEY}` }, signal: AbortSignal.timeout(10000) }
    );
    if (!res.ok) return null;
    const data = await res.json();
    return {
      source: 'unsplash',
      total: data.total || 0,
      assets: (data.results || []).map((r) => ({
        id: `unsplash-${r.id}`,
        title: r.description || r.alt_description || `Photo ${r.id}`,
        thumbnail: r.urls?.small,
        url: r.links?.html,
        creator: r.user?.name,
        downloads: r.downloads,
        views: r.views,
      })),
    };
  } catch { return null; }
}

// Fetch from Adobe Stock
async function fetchAdobeStock(keyword) {
  if (!process.env.ADOBE_STOCK_CLIENT_ID) return null;
  try {
    const params = new URLSearchParams({
      'search_parameters[words]': keyword,
      'search_parameters[limit]': '10',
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
        id: `adobe-${f.id}`,
        title: f.title,
        thumbnail: f.thumbnail_url,
        url: f.url,
        creator: f.creator_name,
        downloads: f.nb_downloads,
        views: f.nb_views,
        isAi: f.is_ai_generated || f.is_generative_ai,
      })),
    };
  } catch { return null; }
}

module.exports = async function handler(req, res) {
  // Verify cron secret
  if (req.headers.authorization !== `Bearer ${process.env.CRON_SECRET}`) {
    return res.status(401).json({ error: 'Unauthorized' });
  }

  console.log('[MicrostockAutoSync] Starting...');
  
  // Get keywords to sync (from Firestore or defaults)
  let keywords = DEFAULT_KEYWORDS;
  try {
    const settingsDoc = await db.collection('microstock_platforms').doc('_settings').get();
    if (settingsDoc.exists) {
      const settings = settingsDoc.data();
      if (Array.isArray(settings.syncKeywords) && settings.syncKeywords.length > 0) {
        keywords = settings.syncKeywords;
      }
    }
  } catch { /* use defaults */ }

  const results = {};
  
  for (const keyword of keywords) {
    console.log(`[MicrostockAutoSync] Syncing: ${keyword}`);
    
    const [pexels, pixabay, unsplash, adobe] = await Promise.allSettled([
      fetchPexels(keyword),
      fetchPixabay(keyword),
      fetchUnsplash(keyword),
      fetchAdobeStock(keyword),
    ]);

    const sources = {};
    const allAssets = [];

    for (const result of [pexels, pixabay, unsplash, adobe]) {
      if (result.status === 'fulfilled' && result.value) {
        const src = result.value.source;
        sources[src] = { total: result.value.total, count: result.value.assets.length };
        allAssets.push(...result.value.assets.map((a) => ({ ...a, source: src })));
      }
    }

    // Sort by downloads
    allAssets.sort((a, b) => (b.downloads || 0) - (a.downloads || 0));

    // Save to Firestore
    try {
      await db.collection('microstock_search_cache').doc(keyword).set({
        keyword,
        sources,
        totalResults: Object.values(sources).reduce((sum, s) => sum + s.total, 0),
        assets: allAssets.slice(0, 50), // Keep top 50
        updatedAt: new Date(),
      }, { merge: true });
      
      results[keyword] = { ok: true, sources, assetCount: allAssets.length };
    } catch (e) {
      console.error(`[MicrostockAutoSync] Error saving ${keyword}:`, e.message);
      results[keyword] = { ok: false, error: e.message };
    }
  }

  // Update meta
  try {
    await db.collection('microstock_platforms').doc('_meta').set({
      lastAutoSync: new Date(),
      syncKeywords: keywords,
      syncResults: results,
    }, { merge: true });
  } catch { /* ignore */ }

  const successCount = Object.values(results).filter((r) => r.ok).length;
  console.log(`[MicrostockAutoSync] Done. ${successCount}/${keywords.length} synced.`);

  res.json({ success: true, synced: successCount, total: keywords.length, results });
};
