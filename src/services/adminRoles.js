// Pure admin-role logic (no Firebase imports, unit-testable).
// Super Admin is hardcoded and can never be removed/demoted via UI or
// data. Regular Admins live in Firestore `admins/{lowercaseEmail}` docs,
// writable only by the Super Admin (see firestore.rules). Keep this file
// in sync with api/_lib/adminRoles.js (server mirror).

export const SUPER_ADMIN_EMAIL = 'minhajulofficial.bd@gmail.com';

// Back-compat alias: older code imports ADMIN_EMAIL for "the admin".
export const ADMIN_EMAIL = SUPER_ADMIN_EMAIL;

export function normalizeEmail(value) {
  return typeof value === 'string' ? value.trim().toLowerCase() : '';
}

export function emailOf(userOrEmail) {
  if (!userOrEmail) return '';
  if (typeof userOrEmail === 'string') return normalizeEmail(userOrEmail);
  return normalizeEmail(userOrEmail.email);
}

export function isSuperAdmin(userOrEmail) {
  return emailOf(userOrEmail) === SUPER_ADMIN_EMAIL;
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

export function isValidEmail(value) {
  const email = normalizeEmail(value);
  return email.length <= 254 && EMAIL_RE.test(email) && !email.includes('/');
}

/**
 * Validate an email the Super Admin wants to add as Admin.
 * existingEmails: iterable of current admin emails (any case).
 * Returns { ok: true, email } or { ok: false, error }.
 */
export function validateNewAdminEmail(value, existingEmails = []) {
  const email = normalizeEmail(value);
  if (!email) return { ok: false, error: 'Enter an email address.' };
  if (!isValidEmail(email)) return { ok: false, error: 'That does not look like a valid email address.' };
  if (email === SUPER_ADMIN_EMAIL) {
    return { ok: false, error: 'That is the Super Admin — already has full access, no need to add.' };
  }
  const existing = new Set([...existingEmails].map(normalizeEmail));
  if (existing.has(email)) return { ok: false, error: 'That email is already an Admin.' };
  return { ok: true, email };
}

/**
 * Resolve a role from an email + the known admin-email list.
 * Returns 'superadmin' | 'admin' | null. Fail-closed: anything
 * unrecognised is null.
 */
export function resolveAdminRole(userOrEmail, adminEmails = []) {
  const email = emailOf(userOrEmail);
  if (!email) return null;
  if (email === SUPER_ADMIN_EMAIL) return 'superadmin';
  const list = adminEmails instanceof Set ? adminEmails : new Set([...adminEmails].map(normalizeEmail));
  return list.has(email) ? 'admin' : null;
}

/** Only the Super Admin may add/remove Admins. */
export function canManageAdmins(userOrEmail) {
  return isSuperAdmin(userOrEmail);
}
