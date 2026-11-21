// POST /api/pool-contribute — contribute a user's own key to the shared pool.
//
// When a user saves a key through the onboarding / API section, the
// client sends the key here (once, over the authenticated call). The
// server encrypts it with POOL_KEY_SECRET (AES-256-GCM, see
// ./_lib/poolCrypto.js) and stores it in Firestore `apiPoolKeys`.
// The user's own copy stays in their own key store as today; the pool
// copy is server-only — the client NEVER downloads pool keys.
//
// Dedup is by sha256(keyValue) per provider: the doc id is
// `<providerId>_<keyHash>`, so re-adding the same key is a no-op upsert
// (added:false) even under concurrent calls.
//
// Auth + Firestore access copy the pattern from api/adobe-tracker.js:
// same ./_lib/firebaseAdmin import, same Bearer / body.idToken
// extraction, same getDb().
//
// Validation is deliberately light: known provider id + non-empty
// string + the provider's documented key prefix when one exists.
// No test call is made here — liveness is handled by health tracking
// at use time (api/ai-pool.js). The key value is never echoed back,
// never logged.

const { getDb, verifyIdToken } = require('./_lib/firebaseAdmin');
const { encryptPoolKey, hashPoolKey, PoolDisabledError } = require('./_lib/poolCrypto');

const POOL_COLLECTION = 'apiPoolKeys';

// Provider ids + documented key prefixes, copied from aiApi.js
// PROVIDERS. Empty prefix = no prefix check for that provider.
const KNOWN_PROVIDERS = {
  cloudflare: '',
  groq: 'gsk_',
  gemini: 'AIza',
  mistral: '',
  openrouter: 'sk-or-',
  sambanova: '',
  cerebras: 'csk-',
  openai: 'sk-',
  nvidia: 'nvapi-',
  cohere: '',
  together: '',
  deepinfra: '',
  xai: 'xai-',
  anthropic: 'sk-ant-',
  huggingface: 'hf_',
  deepseek: 'sk-',
};

function sendJson(res, code, obj) {
  res.setHeader('Content-Type', 'application/json');
  res.status(code).end(JSON.stringify(obj));
}

// Pure + unit-tested: is this key value plausibly shaped for the provider?
// Only the documented prefix is checked (providers with no documented
// prefix accept any non-empty string). Cloudflare keys are
// "ACCOUNT_ID:API_TOKEN" and carry no fixed prefix.
function keyShapeOk(providerId, keyValue) {
  if (typeof keyValue !== 'string' || !keyValue.trim()) return false;
  const prefix = KNOWN_PROVIDERS[providerId];
  if (prefix === undefined) return false; // unknown provider
  if (!prefix) return true;
  return keyValue.trim().startsWith(prefix);
}

function poolDocId(providerId, keyHash) {
  return `${providerId}_${keyHash}`;
}

async function handler(req, res, deps) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
  if (req.method === 'OPTIONS') {
    res.status(204).end();
    return;
  }
  if (req.method !== 'POST') {
    sendJson(res, 405, { ok: false, error: 'Method not allowed. Use POST.', code: 'bad-method' });
    return;
  }

  // Auth — Firebase ID token (same shape as api/adobe-tracker.js).
  const header = String(req.headers.authorization || '');
  const bearer = header.toLowerCase().startsWith('bearer ') ? header.slice(7).trim() : '';
  const body = req.body && typeof req.body === 'object' ? req.body : {};
  const idToken = bearer || String(body.idToken || '') || String((req.query || {}).idToken || '');
  if (!idToken) {
    sendJson(res, 401, { ok: false, error: 'Sign in required.', code: 'unauthenticated' });
    return;
  }
  let uid = '';
  try {
    const decoded = await verifyIdToken(idToken);
    uid = decoded.uid || '';
  } catch {
    sendJson(res, 401, { ok: false, error: 'Invalid or expired session. Sign in again.', code: 'unauthenticated' });
    return;
  }
  if (!uid) {
    sendJson(res, 401, { ok: false, error: 'Sign in required.', code: 'unauthenticated' });
    return;
  }

  const providerId = String(body.providerId || '').trim();
  const keyValue = typeof body.keyValue === 'string' ? body.keyValue.trim() : '';
  if (!Object.prototype.hasOwnProperty.call(KNOWN_PROVIDERS, providerId)) {
    sendJson(res, 400, { ok: false, error: `Unknown provider: ${providerId || '(missing)'}`, code: 'unknown-provider' });
    return;
  }
  if (!keyValue) {
    sendJson(res, 400, { ok: false, error: 'keyValue must be a non-empty string.', code: 'bad-request' });
    return;
  }
  if (!keyShapeOk(providerId, keyValue)) {
    sendJson(res, 400, {
      ok: false,
      error: `Key does not look like a ${providerId} key (expected prefix "${KNOWN_PROVIDERS[providerId]}").`,
      code: 'bad-key-format',
    });
    return;
  }

  let keyEnc;
  let keyHash;
  try {
    keyHash = hashPoolKey(keyValue);
    keyEnc = encryptPoolKey(keyValue);
  } catch (e) {
    if (e && e.code === 'POOL_DISABLED') {
      sendJson(res, 503, { ok: false, error: 'Shared pool is not configured.', code: 'pool-disabled' });
      return;
    }
    throw e;
  }
  // The plaintext keyValue goes out of scope here — only keyHash/keyEnc
  // are stored or returned. Never log keyValue.

  const db = (deps && deps.db) || getDb();
  const docId = poolDocId(providerId, keyHash);
  const ref = db.collection(POOL_COLLECTION).doc(docId);
  let existed = false;
  try {
    const snap = await ref.get();
    existed = !!snap.exists;
    // A re-contributed key must NOT reset live health: on an existing
    // doc we only refresh the static fields and leave status /
    // cooldownUntil / counters untouched (e.g. an admin-disabled key
    // stays disabled). New docs get the full initial shape.
    const payload = {
      providerId,
      keyHash,
      keyEnc,
      ownerUid: uid,
      addedAt: Date.now(),
    };
    if (!existed) {
      Object.assign(payload, {
        status: 'active',
        cooldownUntil: null,
        uses: 0,
        successes: 0,
        failures: 0,
        lastUsedAt: null,
        lastError: null,
      });
    }
    await ref.set(payload, { merge: true });
  } catch (e) {
    sendJson(res, 503, { ok: false, error: 'Pool store unavailable. Try again shortly.', code: 'pool-unavailable' });
    return;
  }

  sendJson(res, 200, { ok: true, added: !existed, providerId });
}

module.exports = handler;
module.exports.keyShapeOk = keyShapeOk;
module.exports.poolDocId = poolDocId;
module.exports.KNOWN_PROVIDERS = KNOWN_PROVIDERS;
module.exports.POOL_COLLECTION = POOL_COLLECTION;
