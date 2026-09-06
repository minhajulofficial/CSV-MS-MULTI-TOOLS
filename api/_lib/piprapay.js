// Shared PipraPay helper for Vercel serverless functions.
//
// Env vars (Vercel → Project Settings → Environment Variables):
//   PIPRAPAY_BASE_URL  e.g. https://paybyplickify.freedev.app (no trailing slash)
//   PIPRAPAY_API_KEY   secret API key from the PipraPay dashboard (Developer → API Keys)
//
// The API key NEVER leaves the server — the browser only talks to our
// own /api/piprapay-* endpoints.

function baseUrl() {
  const raw = (process.env.PIPRAPAY_BASE_URL || 'https://paybyplickify.freedev.app').trim();
  return raw.replace(/\/+$/, '');
}

function apiKey() {
  return (process.env.PIPRAPAY_API_KEY || '').trim();
}

function configured() {
  return !!apiKey();
}

async function pipraPost(path, body, baseOverride) {
  const base = String(baseOverride || baseUrl()).replace(/\/+$/, '');
  const res = await fetch(`${base}${path}`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'mh-piprapay-api-key': apiKey(),
    },
    body: JSON.stringify(body),
  });
  const text = await res.text();
  let data = null;
  try {
    data = JSON.parse(text);
  } catch {
    if (/<html|aes\.js|toNumbers/i.test(text)) {
      throw new Error(
        'PipraPay panel blocked the API call (hosting anti-bot challenge). ' +
        'Free hosting (freedev.app) serves a JS challenge to all server requests, so automatic checkout cannot work from there. ' +
        'Move the PipraPay panel to hosting without JS-challenge (paid shared hosting / VPS) or use PipraPay cloud.'
      );
    }
    throw new Error(`PipraPay returned non-JSON (HTTP ${res.status})`);
  }
  return data;
}

async function createCharge({ fullName, emailMobile, amount, metadata, redirectUrl, cancelUrl, webhookUrl, baseUrl: baseOverride }) {
  return pipraPost('/api/create-charge', {
    full_name: fullName,
    email_mobile: emailMobile,
    amount: String(amount),
    metadata: metadata || {},
    redirect_url: redirectUrl,
    cancel_url: cancelUrl,
    return_type: 'GET',
    webhook_url: webhookUrl,
    currency: 'BDT',
  }, baseOverride);
}

async function verifyPayment(ppId, baseOverride) {
  return pipraPost('/api/verify-payment', { pp_id: ppId }, baseOverride);
}

async function getPanelBase(db) {
  try {
    const snap = await db.collection('settings').doc('app').get();
    const url = snap.exists ? snap.data()?.payments?.piprapay?.baseUrl : '';
    if (url && String(url).startsWith('http')) return String(url).replace(/\/+$/, '');
  } catch { /* fall through to env */ }
  return baseUrl();
}

function isCompleted(verifyData) {
  const s = String(verifyData?.status || '').toLowerCase();
  return s === 'completed' || s === 'success' || s === 'paid';
}

// Fulfill a paid order: grant plan credits + set plan, mark the
// payment_requests doc approved. Idempotent — safe to call twice.
async function fulfillOrder(db, admin, reqDoc, verifyData) {
  const data = reqDoc.data() || {};
  if (data.status === 'approved') return { already: true };
  const uid = data.uid;
  const planId = data.planId;
  if (!uid || !planId) throw new Error('Order is missing uid/planId');

  const settingsSnap = await db.collection('settings').doc('app').get();
  const prices = (settingsSnap.exists && settingsSnap.data().prices) || {};
  const credits = Number(prices[planId]?.credits) || Number(data.planCredits) || 0;

  const userRef = db.collection('users').doc(uid);
  const userSnap = await userRef.get();
  if (!userSnap.exists) throw new Error('User not found');
  await userRef.update({
    plan: planId,
    credits: admin.firestore.FieldValue.increment(credits),
    updatedAt: admin.firestore.FieldValue.serverTimestamp(),
  });

  await reqDoc.ref.update({
    status: 'approved',
    approvedAt: Date.now(),
    approvedBy: 'piprapay-auto',
    gatewayVerify: {
      pp_id: String(verifyData?.pp_id || ''),
      gateway: String(verifyData?.gateway || verifyData?.payment_method || ''),
      transaction_id: String(verifyData?.transaction_id || ''),
      amount: String(verifyData?.amount ?? ''),
      sender: String(verifyData?.sender || ''),
    },
  });
  return { already: false, credits };
}

function sendJson(res, code, obj) {
  res.status(code).setHeader('Content-Type', 'application/json').end(JSON.stringify(obj));
}

function cors(res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
}

module.exports = {
  baseUrl,
  getPanelBase,
  apiKey,
  configured,
  createCharge,
  verifyPayment,
  isCompleted,
  fulfillOrder,
  sendJson,
  cors,
};
