// POST /api/piprapay-webhook
// Server-to-server webhook from PipraPay. Validates the shared API key
// header, verifies the payment, and auto-fulfills completed orders.
// PipraPay sends JSON: { pp_id, customer_name, amount, status, metadata... }
// with header `mh-piprapay-api-key`.
const admin = require('firebase-admin');
const { getDb } = require('./_lib/firebaseAdmin');
const { configured, apiKey, verifyPayment, getPanelBase, isCompleted, fulfillOrder, sendJson } = require('./_lib/piprapay');

module.exports = async function handler(req, res) {
  if (req.method !== 'POST') {
    sendJson(res, 405, { status: false, message: 'Method not allowed.' });
    return;
  }
  if (!configured()) {
    sendJson(res, 503, { status: false, message: 'Not configured.' });
    return;
  }

  const received =
    req.headers['mh-piprapay-api-key'] ||
    req.headers['mhs-piprapay-api-key'] ||
    req.headers['Mh-Piprapay-Api-Key'] ||
    '';
  if (String(received) !== apiKey()) {
    sendJson(res, 401, { status: false, message: 'Unauthorized.' });
    return;
  }

  const ppId = String(req.body?.pp_id || '').trim();
  if (!ppId) {
    sendJson(res, 200, { status: true, message: 'No pp_id — ignored.' });
    return;
  }

  try {
    const db = getDb();
    const data = await verifyPayment(ppId, await getPanelBase(db));
    if (isCompleted(data)) {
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
      if (reqDoc) await fulfillOrder(db, admin, reqDoc, data);
    }
    sendJson(res, 200, { status: true, message: 'Webhook received.' });
  } catch {
    // Always 200 so PipraPay doesn't retry-storm; verify endpoint covers it.
    sendJson(res, 200, { status: true, message: 'Received.' });
  }
};
