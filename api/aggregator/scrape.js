// Stock Photo Aggregator - Scraper Service
// Scrapes data from multiple stock photo sites and stores in Firestore.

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

// Supported stock photo sites
const STOCK_SITES = {
  pexels: {
    name: 'Pexels',
    baseUrl: 'https://api.pexels.com',
    searchEndpoint: '/v1/search',
    requiresKey: true,
    keyEnvVar: 'PEXELS_API_KEY',
    rateLimit: 200, // requests per hour
  },
  pixabay: {
    name: 'Pixabay',
    baseUrl: 'https://pixabay.com/api',
    searchEndpoint: '/',
    requiresKey: true,
    keyEnvVar: 'PIXABAY_API_KEY',
    rateLimit: 100,
  },
  unsplash: {
    name: 'Unsplash',
    baseUrl: 'https://api.unsplash.com',
    searchEndpoint: '/search/photos',
    requiresKey: true,
    keyEnvVar: 'UNSPLASH_ACCESS_KEY',
    rateLimit: 50,
  },
  adobestock: {
    name: 'Adobe Stock',
    baseUrl: 'https://stock.adobe.io/Rest/Media/1',
    searchEndpoint: '/Search/Files',
    requiresKey: true,
    keyEnvVar: 'ADOBE_STOCK_CLIENT_ID',
    rateLimit: 1000,
  },
};

// Scrape from Pexels
async function scrapePexels(keyword, page = 1, perPage = 20) {
  const apiKey = process.env[STOCK_SITES.pexels.keyEnvVar];
  if (!apiKey) return null;

  try {
    const res = await fetch(
      `${STOCK_SITES.pexels.baseUrl}${STOCK_SITES.pexels.searchEndpoint}?query=${encodeURIComponent(keyword)}&page=${page}&per_page=${perPage}`,
      {
        headers: { Authorization: apiKey },
        signal: AbortSignal.timeout(10000),
      }
    );
    if (!res.ok) return null;
    const data = await res.json();
    return {
      source: 'pexels',
      total: data.total_results || 0,
      page,
      perPage,
      assets: (data.photos || []).map((p) => ({
        id: `pexels-${p.id}`,
        sourceId: p.id,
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
  } catch (e) {
    console.error('Pexels scrape error:', e.message);
    return null;
  }
}

// Scrape from Pixabay
async function scrapePixabay(keyword, page = 1, perPage = 20) {
  const apiKey = process.env[STOCK_SITES.pixabay.keyEnvVar];
  if (!apiKey) return null;

  try {
    const res = await fetch(
      `${STOCK_SITES.pixabay.baseUrl}${STOCK_SITES.pixabay.searchEndpoint}?key=${apiKey}&q=${encodeURIComponent(keyword)}&page=${page}&per_page=${perPage}`,
      { signal: AbortSignal.timeout(10000) }
    );
    if (!res.ok) return null;
    const data = await res.json();
    return {
      source: 'pixabay',
      total: data.totalHits || 0,
      page,
      perPage,
      assets: (data.hits || []).map((h) => ({
        id: `pixabay-${h.id}`,
        sourceId: h.id,
        title: h.tags,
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
  } catch (e) {
    console.error('Pixabay scrape error:', e.message);
    return null;
  }
}

// Scrape from Unsplash
async function scrapeUnsplash(keyword, page = 1, perPage = 20) {
  const apiKey = process.env[STOCK_SITES.unsplash.keyEnvVar];
  if (!apiKey) return null;

  try {
    const res = await fetch(
      `${STOCK_SITES.unsplash.baseUrl}${STOCK_SITES.unsplash.searchEndpoint}?query=${encodeURIComponent(keyword)}&page=${page}&per_page=${perPage}`,
      {
        headers: { Authorization: `Client-ID ${apiKey}` },
        signal: AbortSignal.timeout(10000),
      }
    );
    if (!res.ok) return null;
    const data = await res.json();
    return {
      source: 'unsplash',
      total: data.total || 0,
      page,
      perPage,
      assets: (data.results || []).map((r) => ({
        id: `unsplash-${r.id}`,
        sourceId: r.id,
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
  } catch (e) {
    console.error('Unsplash scrape error:', e.message);
    return null;
  }
}

// Scrape from Adobe Stock
async function scrapeAdobeStock(keyword, page = 1, perPage = 20) {
  const apiKey = process.env[STOCK_SITES.adobestock.keyEnvVar];
  if (!apiKey) return null;

  try {
    const offset = (page - 1) * perPage;
    const params = new URLSearchParams({
      'search_parameters[words]': keyword,
      'search_parameters[limit]': String(perPage),
      'search_parameters[offset]': String(offset),
    });
    const res = await fetch(
      `${STOCK_SITES.adobestock.baseUrl}${STOCK_SITES.adobestock.searchEndpoint}?${params}`,
      {
        headers: { 'X-API-Key': apiKey, Accept: 'application/json' },
        signal: AbortSignal.timeout(15000),
      }
    );
    if (!res.ok) return null;
    const data = await res.json();
    return {
      source: 'adobestock',
      total: data.nb_results || 0,
      page,
      perPage,
      assets: (data.files || []).map((f) => ({
        id: `adobe-${f.id}`,
        sourceId: f.id,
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
  } catch (e) {
    console.error('Adobe Stock scrape error:', e.message);
    return null;
  }
}

// Main scrape function - scrapes from all available sources
async function scrapeAll(keyword, page = 1, perPage = 20) {
  const results = await Promise.allSettled([
    scrapePexels(keyword, page, perPage),
    scrapePixabay(keyword, page, perPage),
    scrapeUnsplash(keyword, page, perPage),
    scrapeAdobeStock(keyword, page, perPage),
  ]);

  const sources = {};
  const allAssets = [];
  let totalResults = 0;

  for (const result of results) {
    if (result.status === 'fulfilled' && result.value) {
      const src = result.value.source;
      sources[src] = {
        total: result.value.total,
        count: result.value.assets.length,
        page: result.value.page,
      };
      totalResults += result.value.total;
      allAssets.push(...result.value.assets.map((a) => ({ ...a, source: src })));
    }
  }

  // Sort by downloads if available
  allAssets.sort((a, b) => (b.downloads || 0) - (a.downloads || 0));

  return {
    keyword,
    page,
    perPage,
    totalResults,
    sources,
    assetCount: allAssets.length,
    assets: allAssets,
  };
}

// Save to Firestore
async function saveToFirestore(keyword, data) {
  try {
    await db.collection('aggregator_cache').doc(keyword).set({
      keyword,
      data,
      updatedAt: new Date(),
      sourceCount: Object.keys(data.sources).length,
      assetCount: data.assetCount,
    }, { merge: true });
    return true;
  } catch (e) {
    console.error('Firestore save error:', e.message);
    return false;
  }
}

// Get from Firestore cache
async function getFromCache(keyword) {
  try {
    const doc = await db.collection('aggregator_cache').doc(keyword).get();
    if (doc.exists) {
      const data = doc.data();
      // Cache valid for 1 hour
      const age = Date.now() - data.updatedAt.toDate().getTime();
      if (age < 3600000) {
        return data.data;
      }
    }
  } catch (e) {
    console.error('Cache read error:', e.message);
  }
  return null;
}

module.exports = {
  scrapeAll,
  saveToFirestore,
  getFromCache,
  STOCK_SITES,
};
