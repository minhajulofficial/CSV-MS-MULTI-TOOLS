// GET /api/products
// Product catalog surfaced inside the extension (buy credits / plans).
// Reads active docs from Firestore `photoroom_products`, ordered by the
// admin-set `order` field.
const { getDb, sendJson, backendConfigured } = require('./_lib/photoroomApi');

module.exports = async function handler(req, res) {
  if (req.method === 'OPTIONS') {
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Methods', 'GET, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
    res.status(204).end();
    return;
  }
  if (req.method !== 'GET') {
    sendJson(res, 405, { ok: false, valid: false, message: 'Method not allowed. Use GET.' });
    return;
  }

  if (!backendConfigured()) {
    sendJson(res, 200, { products: [], data: { products: [] } });
    return;
  }

  try {
    const db = getDb();
    const snap = await db
      .collection('photoroom_products')
      .where('active', '==', true)
      .orderBy('order', 'asc')
      .get();
    const products = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
    sendJson(res, 200, { products, data: { products } });
  } catch (err) {
    sendJson(res, 500, { ok: false, valid: false, message: 'Products unavailable.', error: err.message });
  }
};