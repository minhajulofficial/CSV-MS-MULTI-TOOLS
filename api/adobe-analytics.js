// Adobe Stock Analytics - Backend API
// Receives data from browser extension and stores in Firestore.
// Also serves cached data to the web app.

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

function setCors(res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
}

module.exports = async function handler(req, res) {
  setCors(res);
  if (req.method === 'OPTIONS') { res.status(204).end(); return; }

  // GET - Fetch cached analytics data
  if (req.method === 'GET') {
    try {
      const url = new URL(req.url, 'http://localhost');
      const assetId = url.searchParams.get('asset_id');
      const creatorId = url.searchParams.get('creator_id');
      const keyword = url.searchParams.get('keyword');
      const limit = Math.min(100, parseInt(url.searchParams.get('limit') || '50', 10));

      let queryRef;

      if (assetId) {
        // Get specific asset
        const doc = await db.collection('adobe_assets').doc(String(assetId)).get();
        if (!doc.exists) {
          return res.json({ success: true, data: null });
        }
        return res.json({ success: true, data: { id: doc.id, ...doc.data() } });
      }

      if (creatorId) {
        // Get all assets by creator
        queryRef = db.collection('adobe_assets')
          .where('creatorId', '==', creatorId)
          .orderBy('updatedAt', 'desc')
          .limit(limit);
      } else if (keyword) {
        // Search by keyword in cached data
        queryRef = db.collection('adobe_search_cache')
          .doc(keyword)
          .collection('results')
          .orderBy('score', 'desc')
          .limit(limit);
      } else {
        // Get recent assets
        queryRef = db.collection('adobe_assets')
          .orderBy('updatedAt', 'desc')
          .limit(limit);
      }

      const snapshot = await queryRef.get();
      const data = snapshot.docs.map((doc) => ({ id: doc.id, ...doc.data() }));

      return res.json({ success: true, count: data.length, data });
    } catch (e) {
      console.error('GET error:', e.message);
      return res.status(500).json({ success: false, error: e.message });
    }
  }

  // POST - Receive data from browser extension
  if (req.method === 'POST') {
    try {
      const body = await req.json();
      const { assets, searchResults, creatorData } = body;

      // Store individual assets
      if (Array.isArray(assets)) {
        const batch = db.batch();
        for (const asset of assets) {
          if (!asset.id) continue;
          const ref = db.collection('adobe_assets').doc(String(asset.id));
          batch.set(ref, {
            ...asset,
            updatedAt: new Date(),
          }, { merge: true });
        }
        await batch.commit();
      }

      // Store search results
      if (searchResults && searchResults.keyword) {
        const batch = db.batch();
        const keywordRef = db.collection('adobe_search_cache').doc(searchResults.keyword);
        batch.set(keywordRef, {
          keyword: searchResults.keyword,
          totalResults: searchResults.total_count || 0,
          lastUpdated: new Date(),
        }, { merge: true });

        if (Array.isArray(searchResults.data)) {
          for (const asset of searchResults.data) {
            if (!asset.id && !asset.assetId) continue;
            const ref = keywordRef.collection('results').doc(String(asset.id || asset.assetId));
            batch.set(ref, {
              ...asset,
              score: (asset.downloadCount || 0) * 2 + (asset.viewCount || 0),
              updatedAt: new Date(),
            }, { merge: true });
          }
        }
        await batch.commit();
      }

      // Store creator data
      if (creatorData && creatorData.creatorId) {
        await db.collection('adobe_creators').doc(String(creatorData.creatorId)).set({
          ...creatorData,
          updatedAt: new Date(),
        }, { merge: true });
      }

      return res.json({ success: true, message: 'Data synced successfully' });
    } catch (e) {
      console.error('POST error:', e.message);
      return res.status(500).json({ success: false, error: e.message });
    }
  }

  res.status(405).json({ error: 'Method not allowed' });
};
