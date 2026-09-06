// GET /api/piprapay-verify?pp_id=...  (also accepts POST { pp_id })
// Verifies a PipraPay payment. If completed, auto-fulfills the order
// (grants credits + plan) and returns { ok, status: 'approved', ... }.
const admin = require('firebase-admin');
const { getDb } = require('./_lib/firebaseAdmin');
const { configured, verifyPayment, getPanelBase, isCompleted, fulfillOrder, sendJson, cors } = require('./_lib/piprapay');

module.exports = async function handler(req, res) {
  cors(res);
  if (req.method === 'OPTIONS') {
    res.status(204).end();
    return;
  }
  const ppId = String((req.method === 'POST' ? req.body?.pp_id : req.query?.pp_id) || '').trim();
  if (!ppId) {
    sendJson(res, 400, { ok: false, message: 'Missing pp_id.' });
    return;
  }
  if (!configured()) {
    sendJson(res, 503, { ok: false, message: 'PipraPay is not configured.' });
    return;
  }

  try {
    const db0 = getDb();
    const data = await verifyPayment(ppId, await getPanelBase(db0));
    if (!data || data.error) {
      sendJson(res, 502, { ok: false, message: String(data?.error?.message || 'Verification failed.') });
      return;
    }

    const db = db0;
    const invoiceId = String(data?.metadata?.invoiceid || data?.metadata?.invoice_id || '');
    let reqDoc = null;
    if (invoiceId) {
      const snap = await db.collection('payment_requests').doc(invoiceId).get();
      if (snap.exists) reqDoc = snap;
    }
    if (!reqDoc) {
      const snap = await db.collection('payment_requests').where('pp_id', '==', ppId).limit(1).get();
      if (!snap.empty) reqDoc = snap.docs[0];
    }

    if (isCompleted(data)) {
      if (reqDoc) {
        const result = await fulfillOrder(db, admin, reqDoc, data);
        sendJson(res, 200, { ok: true, status: 'approved', already: result.already, credits: result.credits || 0 });
      } else {
        // Paid on gateway but no local order (edge case) — report paid.
        sendJson(res, 200, { ok: true, status: 'paid-no-order', amount: String(data.amount ?? '') });
      }
      return;
    }

    sendJson(res, 200, { ok: true, status: String(data.status || 'pending') });
  } catch (err) {
    console.error('piprapay-verify failed:', err);
    sendJson(res, 500, { ok: false, message: 'Verification failed. Please try again.', detail: String(err?.message || err) });
  }
};
