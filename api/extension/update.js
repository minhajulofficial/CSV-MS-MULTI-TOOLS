// GET /api/extension/update?version=<installed-version>
// Update gating for the extension. The admin controls this from the site:
//   * enabled            → allow the installed version to run (false =
//                          remote kill switch).
//   * updateAvailable    → tell the extension a newer build exists.
//   * version / minVersion → informational fields the admin can set.
const { getDb, sendJson, getConfigDoc, backendConfigured } = require('../_lib/photoroomApi');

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

  const installedVersion = (req.query && req.query.version) || '';

  if (!backendConfigured()) {
    const out = {
      ok: true,
      updateAvailable: false,
      enabled: true,
      version: '',
      minVersion: '',
      installedVersion,
    };
    sendJson(res, 200, { ...out, data: { ...out } });
    return;
  }

  try {
    const db = getDb();
    const cfg = await getConfigDoc(db, 'update', {});
    const out = {
      ok: true,
      updateAvailable: !!cfg.updateAvailable,
      enabled: cfg.enabled !== false,
      version: cfg.version || '',
      minVersion: cfg.minVersion || '',
      installedVersion,
    };
    sendJson(res, 200, { ...out, data: { ...out } });
  } catch (err) {
    sendJson(res, 500, { ok: false, updateAvailable: false, enabled: false, error: err.message });
  }
};