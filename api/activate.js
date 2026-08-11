// POST /api/activate
// Activate a license key from the extension. Body: { licenseKey, deviceId }.
const {
  getDb,
  backendConfigured,
  success,
  failure,
  sendJson,
  normalizeKey,
  isActiveLicense,
  getLicenseDoc,
  licensePayload,
} = require('./_lib/photoroomApi');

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

  const { licenseKey, deviceId } = req.body || {};
  const key = normalizeKey(licenseKey);
  if (!key) {
    sendJson(res, 200, failure('License key is required.'));
    return;
  }

  try {
    const db = getDb();
    const license = await getLicenseDoc(db, key);
    if (!isActiveLicense(license)) {
      sendJson(res, 200, failure('Invalid license key.'));
      return;
    }

    const now = new Date().toISOString();
    const update = {
      deviceId: deviceId || license.deviceId || '',
      activatedAt: license.activatedAt || now,
      lastValidatedAt: now,
    };
    await db.collection('photoroom_licenses').doc(key).update(update);

    sendJson(
      res,
      200,
      success('Activation successful.', licensePayload({ ...license, ...update })),
    );
  } catch (err) {
    sendJson(res, 500, failure('Activation failed.', { error: err.message }));
  }
};
