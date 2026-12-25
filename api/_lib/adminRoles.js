// Server-side admin-role resolution. Mirror of src/services/adminRoles.js
// — keep the Super Admin email and collection name in sync.
//
// Security model: identity comes ONLY from the verified Firebase ID
// token (callers pass decoded.email). A client-sent role/admin flag is
// never read. Super Admin is hardcoded and resolved without any
// Firestore read, so a Firestore outage can never lock them out.
// Regular Admins are `admins/{lowercaseEmail}` docs; lookup failure
// fails closed (treated as non-admin).

const SUPER_ADMIN_EMAIL = 'minhajulofficial.bd@gmail.com';
const ADMINS_COLLECTION = 'admins';
const CACHE_TTL_MS = 60 * 1000;

// Per-email cache so hot paths (tracker search, pool execute) do not
// pay a Firestore read per request. Removal takes effect within TTL.
const cache = new Map(); // email -> { role, at }

function normalizeEmail(value) {
  return typeof value === 'string' ? value.trim().toLowerCase() : '';
}

function isSuperAdminEmail(email) {
  return normalizeEmail(email) === SUPER_ADMIN_EMAIL;
}

/**
 * Resolve 'superadmin' | 'admin' | null for a verified token email.
 * `db` is a Firestore Admin SDK instance (or a test double with
 * collection(name).doc(id).get()).
 */
async function resolveAdminRole(db, email, now = Date.now()) {
  const normalized = normalizeEmail(email);
  if (!normalized) return null;
  if (normalized === SUPER_ADMIN_EMAIL) return 'superadmin';
  const hit = cache.get(normalized);
  if (hit && now - hit.at < CACHE_TTL_MS) return hit.role;
  let role = null;
  try {
    const snap = await db.collection(ADMINS_COLLECTION).doc(normalized).get();
    role = snap && snap.exists ? 'admin' : null;
  } catch {
    role = null; // fail closed
  }
  cache.set(normalized, { role, at: now });
  return role;
}

async function isAdminEmail(db, email) {
  return (await resolveAdminRole(db, email)) !== null;
}

function _clearAdminRoleCache() {
  cache.clear();
}

module.exports = {
  SUPER_ADMIN_EMAIL,
  ADMINS_COLLECTION,
  normalizeEmail,
  isSuperAdminEmail,
  resolveAdminRole,
  isAdminEmail,
  _clearAdminRoleCache,
};
