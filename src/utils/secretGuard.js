/**
 * Heuristics for detecting strings that look like API keys, JWTs, OAuth
 * tokens or other secrets. Used to warn admins before they paste a secret
 * into a publicly-readable Firestore field (banner title, notification body,
 * footer copy, etc.).
 *
 * False positives are acceptable — better to nag than to leak.
 */

// Each pattern carries a label so we can tell the admin what was detected.
const SECRET_PATTERNS = [
  { label: 'Groq API key', re: /\bgsk_[A-Za-z0-9]{20,}\b/ },
  { label: 'OpenAI API key', re: /\bsk-(?:proj-)?[A-Za-z0-9_-]{20,}\b/ },
  { label: 'Anthropic API key', re: /\bsk-ant-[A-Za-z0-9_-]{20,}\b/ },
  { label: 'Google / Firebase API key', re: /\bAIza[0-9A-Za-z_-]{30,}\b/ },
  { label: 'GitHub token', re: /\bghp_[A-Za-z0-9]{30,}\b/ },
  { label: 'GitHub fine-grained PAT', re: /\bgithub_pat_[A-Za-z0-9_]{20,}\b/ },
  { label: 'Slack token', re: /\bxox[abprs]-[A-Za-z0-9-]{10,}\b/ },
  { label: 'AWS access key', re: /\b(AKIA|ASIA)[0-9A-Z]{16}\b/ },
  { label: 'Stripe secret key', re: /\bsk_live_[A-Za-z0-9]{20,}\b/ },
  { label: 'Stripe restricted key', re: /\brk_live_[A-Za-z0-9]{20,}\b/ },
  { label: 'JWT', re: /\beyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\b/ },
  { label: 'Bearer token', re: /\bBearer\s+[A-Za-z0-9._-]{20,}\b/i },
  { label: 'Mistral API key', re: /\b[A-Za-z0-9]{32}\b(?=.*mistral)/i },
];

// Generic high-entropy "looks like a token" pattern. Conservative: requires
// a mix of upper, lower and digits in a 32+ char sequence with no whitespace.
const HIGH_ENTROPY_RE = /\b(?=[A-Za-z0-9_-]*[A-Z])(?=[A-Za-z0-9_-]*[a-z])(?=[A-Za-z0-9_-]*[0-9])[A-Za-z0-9_-]{32,}\b/;

/**
 * Returns null if the value is safe, or an object describing what was matched.
 */
export function detectSecret(value) {
  if (!value || typeof value !== 'string') return null;
  for (const { label, re } of SECRET_PATTERNS) {
    if (re.test(value)) return { label, kind: 'known' };
  }
  if (HIGH_ENTROPY_RE.test(value)) {
    return { label: 'high-entropy token-like string', kind: 'entropy' };
  }
  return null;
}

/**
 * Walks an arbitrary value (string, array, object) and returns the first
 * secret it finds, or null. The hit also carries the field path where it was
 * found (e.g. "developer.photoUrl") so the caller can name the flagged field.
 */
export function findSecretInTree(value, path = '') {
  if (typeof value === 'string') {
    const hit = detectSecret(value);
    return hit ? { ...hit, path } : null;
  }
  if (Array.isArray(value)) {
    for (let i = 0; i < value.length; i++) {
      const hit = findSecretInTree(value[i], path ? `${path}[${i}]` : `[${i}]`);
      if (hit) return hit;
    }
    return null;
  }
  if (value && typeof value === 'object') {
    for (const [key, v] of Object.entries(value)) {
      const hit = findSecretInTree(v, path ? `${path}.${key}` : key);
      if (hit) return hit;
    }
  }
  return null;
}
