// Vercel Cron Job: Microstock Analyzer Auto-Sync
// Runs daily to check each platform's sources and update Firestore.
// Vercel Cron: 0 3 * * * (daily at 3 AM UTC)

const { initializeApp, cert, getApps } = require('firebase-admin/app');
const { getFirestore } = require('firebase-admin/firestore');

// Initialize Firebase Admin if not already done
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
    console.error('Firebase admin init error:', e.message);
  }
}

const db = getFirestore();

// Platform source URLs to check for updates
const PLATFORM_SOURCES = {
  adobestock: {
    name: 'Adobe Stock',
    sources: [
      'https://business.adobe.com/resources/creative-trends-report.html',
      'https://helpx.adobe.com/stock/contributor/payments-earnings/royalties-pricing/royalty-rates-assets.html',
    ],
    royaltyUrl: 'https://helpx.adobe.com/stock/contributor/payments-earnings/royalties-pricing/royalty-rates-assets.html',
  },
  shutterstock: {
    name: 'Shutterstock',
    sources: [
      'https://www.shutterstock.com/contributor',
      'https://www.prnewswire.com/news-releases/shutterstock-evolves-its-content-library-into-a-human-led-ai-powered-creative-platform-302797289.html',
    ],
    royaltyUrl: 'https://www.shutterstock.com/contributor',
  },
  istock: {
    name: 'iStock / Getty Images',
    sources: [
      'https://www.gettyimages.com/visualgps/creative-trends/culture/2026-human-craft-or-ai-potential',
      'https://contributors.gettyimages.com',
    ],
  },
  freepik: {
    name: 'Freepik / Magnific',
    sources: [
      'https://www.magnific.com/ai/contributors/payment-information',
      'https://www.freepik.com/ai/contributors/content-distribution',
    ],
  },
  depositphotos: {
    name: 'Depositphotos',
    sources: [
      'https://depositphotos.com/seller-price.html',
      'https://blog.depositphotos.com/design-trends.html',
    ],
  },
  dreamstime: {
    name: 'Dreamstime',
    sources: [
      'https://www.dreamstime.com/sell-stock-photos-images',
    ],
  },
  '123rf': {
    name: '123RF',
    sources: [
      'https://www.123rf.com/contributors',
    ],
  },
  vecteezy: {
    name: 'Vecteezy',
    sources: [
      'https://www.vecteezy.com/contributors',
    ],
  },
  pond5: {
    name: 'Pond5',
    sources: [
      'https://www.pond5.com/artist/how-it-works',
    ],
  },
  alamy: {
    name: 'Alamy',
    sources: [
      'https://www.alamy.com/contributors/signup',
    ],
  },
  envato: {
    name: 'Envato',
    sources: [
      'https://author.envato.com',
    ],
  },
};

// Check if a URL is accessible and get its last-modified header
async function checkSource(url) {
  try {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 10000);
    
    const res = await fetch(url, {
      method: 'HEAD',
      signal: controller.signal,
      headers: { 'User-Agent': 'MicrostockSync/1.0' },
    });
    clearTimeout(timeout);
    
    return {
      ok: res.ok,
      status: res.status,
      lastModified: res.headers.get('last-modified') || null,
      etag: res.headers.get('etag') || null,
    };
  } catch (e) {
    return { ok: false, status: 0, error: e.message };
  }
}

module.exports = async function handler(req, res) {
  // Verify cron secret
  const authHeader = req.headers.authorization;
  if (authHeader !== `Bearer ${process.env.CRON_SECRET}`) {
    return res.status(401).json({ error: 'Unauthorized' });
  }

  console.log('[MicrostockSync] Starting auto-sync...');
  const results = {};
  let updated = 0;
  let failed = 0;

  for (const [platformId, config] of Object.entries(PLATFORM_SOURCES)) {
    console.log(`[MicrostockSync] Checking ${config.name}...`);
    
    const checks = [];
    for (const url of config.sources) {
      const check = await checkSource(url);
      checks.push({ url, ...check });
    }

    const allOk = checks.every((c) => c.ok);
    const anyChanged = checks.some((c) => c.lastModified || c.etag);

    // Update Firestore with sync status
    try {
      const platformRef = db.collection('microstock_platforms').doc(platformId);
      const doc = await platformRef.get();
      
      if (doc.exists) {
        const data = doc.data();
        const lastSync = data._syncStatus?.lastSync?.toDate?.() || null;
        const now = new Date();
        
        // Update sync status
        await platformRef.update({
          '_syncStatus.lastSync': now,
          '_syncStatus.sourcesOk': allOk,
          '_syncStatus.sourceChecks': checks.map((c) => ({
            url: c.url,
            ok: c.ok,
            status: c.status,
            lastModified: c.lastModified,
          })),
        });
        
        results[platformId] = { ok: allOk, checks: checks.length };
        updated++;
      } else {
        results[platformId] = { ok: false, error: 'Platform not in Firestore' };
        failed++;
      }
    } catch (e) {
      console.error(`[MicrostockSync] Error updating ${config.name}:`, e.message);
      results[platformId] = { ok: false, error: e.message };
      failed++;
    }
  }

  // Update global meta
  try {
    await db.collection('microstock_platforms').doc('_meta').set({
      lastAutoSync: new Date(),
      syncResults: results,
      platformsChecked: Object.keys(PLATFORM_SOURCES).length,
      platformsUpdated: updated,
      platformsFailed: failed,
    }, { merge: true });
  } catch (e) {
    console.error('[MicrostockSync] Meta update error:', e.message);
  }

  console.log(`[MicrostockSync] Done. Updated: ${updated}, Failed: ${failed}`);
  
  res.json({
    success: true,
    timestamp: new Date().toISOString(),
    updated,
    failed,
    results,
  });
};
