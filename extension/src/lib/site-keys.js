// Parse and deobfuscate the AI provider keys the site stores in
// localStorage at `csvtree_api_keys_v2`. The site uses a simple XOR +
// base64 obfuscation defined in src/services/aiApi.js — we keep the
// same constant here so the extension can decode the payload it
// receives from the site-bridge content scripts.
//
// The same shape is mirrored to Firestore at `users/{uid}.apiKeys`
// by src/services/keySync.js, so when the extension reads keys via
// native Firebase Auth it gets identical structure and uses the same
// `parseApiKeysObject` helper.
//
// IMPORTANT: keep `OBFUSCATION_SALT` in sync with the value in the
// site's aiApi.js. If the site rotates the salt, this extension stops
// being able to read site-side keys.

const OBFUSCATION_SALT = 'csvtree-2026-key-store';

function deobfuscate(text) {
  if (!text) return '';
  try {
    const decoded = decodeURIComponent(escape(atob(text)));
    const out = [];
    for (let i = 0; i < decoded.length; i++) {
      out.push(
        String.fromCharCode(
          decoded.charCodeAt(i) ^ OBFUSCATION_SALT.charCodeAt(i % OBFUSCATION_SALT.length),
        ),
      );
    }
    return out.join('');
  } catch {
    return '';
  }
}

/**
 * Given the raw JSON string the site stores under
 * `csvtree_api_keys_v2`, return a flat `{ providerId: plaintextKey }`
 * map containing only the **currently active** key for each provider
 * (which is the one the site itself would use). Unknown providers and
 * empty lists are skipped.
 */
export function parseSiteKeys(raw) {
  if (!raw) return {};
  let store = null;
  try {
    store = JSON.parse(raw);
  } catch {
    return {};
  }
  return parseApiKeysObject(store);
}

/**
 * Pre-parsed variant of {@link parseSiteKeys}. Use this when the keys
 * already come back as a JS object — e.g. Firestore returns the
 * `apiKeys` field as an object, not a JSON string.
 */
export function parseApiKeysObject(store) {
  if (!store || typeof store !== 'object') return {};
  const out = {};
  Object.entries(store).forEach(([providerId, list]) => {
    if (!Array.isArray(list) || list.length === 0) return;
    const active = list.find((k) => k && k.status === 'active') || list[0];
    if (!active || !active.value) return;
    const plaintext = deobfuscate(active.value);
    if (plaintext) out[providerId] = plaintext;
  });
  return out;
}
