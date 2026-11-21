// Pool-key encryption for the CSV Tree shared API pool.
//
// Pool keys are encrypted at rest in Firestore (`apiPoolKeys.keyEnc`) with
// AES-256-GCM. The encryption key is SHA-256 of the `POOL_KEY_SECRET`
// Vercel env var — the raw secret never leaves the server, and the
// ciphertext is the only thing ever stored.
//
// If POOL_KEY_SECRET is absent the pool is disabled: every function here
// throws PoolDisabledError and callers turn that into a "pool disabled"
// response so the client falls back to admin keys. We never fall back to
// storing a key in plaintext.
//
// Blob format: `v1:` + base64(iv[12] || authTag[16] || ciphertext).
// No key/token value is ever logged by this module.

const crypto = require('crypto');

const ALGORITHM = 'aes-256-gcm';
const IV_LENGTH = 12; // 96-bit IV, recommended for GCM
const TAG_LENGTH = 16;
const PREFIX = 'v1:';

class PoolDisabledError extends Error {
  constructor(message) {
    super(message || 'POOL_KEY_SECRET is not set. The shared API pool is disabled.');
    this.name = 'PoolDisabledError';
    this.code = 'POOL_DISABLED';
  }
}

function getEncryptionKey() {
  const secret = process.env.POOL_KEY_SECRET;
  if (!secret || !String(secret).trim()) {
    throw new PoolDisabledError();
  }
  // SHA-256 of the env value -> exactly 32 bytes for AES-256.
  return crypto.createHash('sha256').update(String(secret), 'utf8').digest();
}

// SHA-256 hex of a key value. Used ONLY as a dedup identifier
// (`apiPoolKeys.keyHash` / doc id suffix) — it can never be reversed
// into the key, and it is never logged alongside a provider in a way
// that could be mistaken for the key itself.
function hashPoolKey(keyValue) {
  return crypto.createHash('sha256').update(String(keyValue), 'utf8').digest('hex');
}

function encryptPoolKey(plaintext) {
  if (typeof plaintext !== 'string' || !plaintext) {
    throw new Error('encryptPoolKey requires a non-empty string.');
  }
  const key = getEncryptionKey();
  const iv = crypto.randomBytes(IV_LENGTH);
  const cipher = crypto.createCipheriv(ALGORITHM, key, iv);
  const ciphertext = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return PREFIX + Buffer.concat([iv, tag, ciphertext]).toString('base64');
}

function decryptPoolKey(blob) {
  if (typeof blob !== 'string' || !blob.startsWith(PREFIX)) {
    throw new Error('decryptPoolKey: unsupported or corrupt pool key blob.');
  }
  const key = getEncryptionKey();
  const raw = Buffer.from(blob.slice(PREFIX.length), 'base64');
  if (raw.length <= IV_LENGTH + TAG_LENGTH) {
    throw new Error('decryptPoolKey: pool key blob is too short.');
  }
  const iv = raw.subarray(0, IV_LENGTH);
  const tag = raw.subarray(IV_LENGTH, IV_LENGTH + TAG_LENGTH);
  const ciphertext = raw.subarray(IV_LENGTH + TAG_LENGTH);
  const decipher = crypto.createDecipheriv(ALGORITHM, key, iv);
  decipher.setAuthTag(tag);
  return Buffer.concat([decipher.update(ciphertext), decipher.final()]).toString('utf8');
}

module.exports = {
  PoolDisabledError,
  encryptPoolKey,
  decryptPoolKey,
  hashPoolKey,
};
