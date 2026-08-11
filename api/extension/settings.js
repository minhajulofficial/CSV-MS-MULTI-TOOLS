// GET /api/extension/settings
// Global extension settings shown to every install. Admin maintains the
// values in Firestore at `photoroom_config/settings`; defaults here are
// used until the admin saves their first config.
const { getDb, sendJson, getConfigDoc, backendConfigured } = require('../_lib/photoroomApi');

const DEFAULTS = {
  buy_license_url: 'https://csvtree.pro.bd/pricing',
  buy_credit_url: 'https://csvtree.pro.bd/pricing',
  expiry_warning_days: 7,
  hide_ai_tools_promo: false,
};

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
    const def = {
      buy_license_url: DEFAULTS.buy_license_url,
      buy_credit_url: DEFAULTS.buy_credit_url,
      expiry_warning_days: DEFAULTS.expiry_warning_days,
      hide_ai_tools_promo: DEFAULTS.hide_ai_tools_promo,
      buyLicenseUrl: DEFAULTS.buy_license_url,
      buyCreditsUrl: DEFAULTS.buy_credit_url,
      expiryWarningDays: DEFAULTS.expiry_warning_days,
      hideAiToolsPromo: DEFAULTS.hide_ai_tools_promo,
    };
    sendJson(res, 200, { ...def, data: { ...def } });
    return;
  }

  try {
    const db = getDb();
    const cfg = await getConfigDoc(db, 'settings', {});
    const out = {
      buy_license_url: cfg.buy_license_url || DEFAULTS.buy_license_url,
      buy_credit_url: cfg.buy_credit_url || DEFAULTS.buy_credit_url,
      expiry_warning_days: Number(cfg.expiry_warning_days ?? DEFAULTS.expiry_warning_days),
      hide_ai_tools_promo: !!cfg.hide_ai_tools_promo,
      // camelCase mirrors so the worker's coalescing finds a value
      // no matter which spelling it prefers.
      buyLicenseUrl: cfg.buy_license_url || DEFAULTS.buy_license_url,
      buyCreditsUrl: cfg.buy_credit_url || DEFAULTS.buy_credit_url,
      expiryWarningDays: Number(cfg.expiry_warning_days ?? DEFAULTS.expiry_warning_days),
      hideAiToolsPromo: !!cfg.hide_ai_tools_promo,
    };
    sendJson(res, 200, { ...out, data: { ...out } });
  } catch (err) {
    sendJson(res, 500, { ok: false, valid: false, message: 'Settings unavailable.', error: err.message });
  }
};