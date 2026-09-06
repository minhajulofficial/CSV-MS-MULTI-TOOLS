// POST /api/piprapay-create
// Body: { idToken, planId, name, email, whatsapp, origin }
// Verifies the Firebase user, creates a pending payment_requests doc,
// creates a PipraPay charge, returns { ok, pp_url, pp_id }.
// The browser then redirects the user to pp_url to pay.
const { getDb, verifyIdToken } = require('./_lib/firebaseAdmin');
const { configured, createCharge, getPanelBase, sendJson, cors } = require('./_lib/piprapay');

module.exports = async function handler(req, res) {
  cors(res);
  if (req.method === 'OPTIONS') {
    res.status(204).end();
    return;
  }
  if (req.method !== 'POST') {
    sendJson(res, 405, { ok: false, message: 'Method not allowed. Use POST.' });
    return;
  }
  if (!configured()) {
    sendJson(res, 503, { ok: false, message: 'PipraPay is not configured. Admin must set PIPRAPAY_API_KEY in Vercel.' });
    return;
  }

  const { idToken, planId, name, email, whatsapp, origin } = req.body || {};
  if (!idToken || !planId) {
    sendJson(res, 400, { ok: false, message: 'Missing idToken or planId.' });
    return;
  }

  let uid;
  try {
    const decoded = await verifyIdToken(idToken);
    uid = decoded.uid;
  } catch {
    sendJson(res, 401, { ok: false, message: 'Sign in expired. Please sign in again.' });
    return;
  }

  const siteOrigin = String(origin || '').startsWith('http')
    ? String(origin).replace(/\/+$/, '')
    : 'https://csvtree.pro.bd';

  try {
    const db = getDb();
    const settingsSnap = await db.collection('settings').doc('app').get();
    const settings = settingsSnap.exists ? settingsSnap.data() : {};
    const gateways = settings?.payments?.gateways || {};
    if (gateways.piprapay === false) {
      sendJson(res, 403, { ok: false, message: 'PipraPay is currently disabled by admin.' });
      return;
    }
    const plan = (settings.prices || {})[planId];
    if (!plan) {
      sendJson(res, 400, { ok: false, message: 'Invalid plan.' });
      return;
    }
    const fxRate = Number(settings?.payments?.fxRate) || 110;
    const amountBdt = Math.round(Number(plan.price) * fxRate);
    if (!(amountBdt > 0)) {
      sendJson(res, 400, { ok: false, message: 'Invalid plan amount.' });
      return;
    }

    const customerName = String(name || '').trim() || 'CSV Tree User';
    const customerEmail = String(email || '').trim();
    const customerPhone = String(whatsapp || '').trim();
    if (!customerEmail || !customerPhone) {
      sendJson(res, 400, { ok: false, message: 'Name, email and WhatsApp number are required.' });
      return;
    }

    // Pending order first — its id becomes the invoice id for tracking.
    const admin = require('firebase-admin');
    const orderRef = await db.collection('payment_requests').add({
      uid,
      userEmail: customerEmail,
      userName: customerName,
      whatsapp: customerPhone,
      planId,
      planName: plan.name || planId,
      planCredits: Number(plan.credits) || 0,
      method: 'piprapay',
      methodLabel: 'PipraPay Online',
      amount: amountBdt,
      amountUsd: Number(plan.price) || 0,
      currency: 'BDT',
      status: 'pending',
      createdAt: admin.firestore.FieldValue.serverTimestamp(),
    });

    const panelBase = await getPanelBase(db);
    const charge = await createCharge({
      fullName: customerName,
      emailMobile: customerEmail,
      amount: amountBdt,
      metadata: { invoiceid: orderRef.id, planId, uid },
      redirectUrl: `${siteOrigin}/payment/success`,
      cancelUrl: `${siteOrigin}/pricing`,
      webhookUrl: `${siteOrigin}/api/piprapay-webhook`,
      baseUrl: panelBase,
    });

    if (!charge || charge.status !== true || !charge.pp_url) {
      await orderRef.update({ status: 'failed', adminNote: String(charge?.message || 'Charge creation failed') });
      sendJson(res, 502, { ok: false, message: String(charge?.message || 'Could not start PipraPay checkout.') });
      return;
    }

    await orderRef.update({ pp_id: String(charge.pp_id || '') });
    sendJson(res, 200, { ok: true, pp_url: charge.pp_url, pp_id: String(charge.pp_id || ''), orderId: orderRef.id });
  } catch (err) {
    console.error('piprapay-create failed:', err);
    sendJson(res, 500, { ok: false, message: 'Checkout failed. Please try again.', detail: String(err?.message || err) });
  }
};
