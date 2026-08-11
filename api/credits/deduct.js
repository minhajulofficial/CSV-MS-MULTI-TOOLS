// POST /api/credits/deduct
// Atomically deduct credits from a license. Body:
// { licenseKey, deviceId, amount, meta }.
const admin = require('firebase-admin');
const {
  body,
  getDb,
  backendConfigured,
  success,
  failure,
  sendJson,
  normalizeKey,
  isActiveLicense,
  getLicenseDoc,
  licensePayload,
} = require('../_lib/photoroomApi');

module.exports = async function handler(req, res) {
  if (req.method === 'OPTIONS') {
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
    res.status(204).end();
    return;
  }
  if (req.method !== 'POST') {
    sendJson(res, 405, { ok: false, valid: false, message: 'Method not allowed. Use POST.' });
    return;
  }
  if (!backendConfigured()) {
    sendJson(res, 200, failure('License service is temporarily unavailable. Please try again later.'));
    return;
  }

  const { licenseKey, deviceId, amount, meta } = req.body || {};
  const key = normalizeKey(licenseKey);
  const cost = Math.max(0, Number(amount) || 0);

  if (!key) {
    sendJson(res, 200, failure('No active license found.'));
    return;
  }

  try {
    const db = getDb();
    const license = await getLicenseDoc(db, key);
    if (!isActiveLicense(license)) {
      sendJson(res, 200, failure('No active license found.'));
      return;
    }

    const now = new Date().toISOString();
    const ref = db.collection('photoroom_licenses').doc(key);

    // Re-read inside the transaction so concurrent deductions can't
    // overdraw the balance.
    const result = await db.runTransaction(async (t) => {
      const snap = await t.get(ref);
      const current = snap.exists ? snap.data() : null;
      if (!isActiveLicense(current)) {
        return { reason: 'inactive' };
      }

      const remaining = Number(current.creditsRemaining) || 0;
      if (remaining < cost) {
        return {
          reason: 'insufficient',
          remaining,
          requiredCredits: cost - remaining,
        };
      }

      t.update(ref, {
        creditsRemaining: admin.firestore.FieldValue.increment(-cost),
        usedCredits: admin.firestore.FieldValue.increment(cost),
        deviceId: deviceId || current.deviceId || '',
        lastValidatedAt: now,
      });
      return { reason: 'ok', remaining: remaining - cost };
    });

    const fresh = await getLicenseDoc(db, key);
    const base = licensePayload(fresh || license, {
      outOfCredits: result.reason === 'insufficient',
      requiredCredits: result.reason === 'insufficient' ? result.requiredCredits : 0,
    });

    if (result.reason === 'inactive') {
      sendJson(res, 200, failure('No active license found.', base));
      return;
    }
    if (result.reason === 'insufficient') {
      sendJson(
        res,
        200,
        body({
          ...base,
          ok: true,
          valid: true,
          message: 'Insufficient credits.',
          outOfCredits: true,
          requiredCredits: result.requiredCredits,
        }),
      );
      return;
    }

    sendJson(
      res,
      200,
      success('Credit deducted.', {
        ...licensePayload(fresh || license, { outOfCredits: false, requiredCredits: 0 }),
      }),
    );
  } catch (err) {
    sendJson(res, 500, failure('Credit request failed.', { error: err.message }));
  }
};
