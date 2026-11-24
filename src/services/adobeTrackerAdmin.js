// Admin client for the Adobe Tracker vault.
//
// Pool keys live AES-encrypted in the `trackerPoolKeys` collection and
// are managed ONLY through POST /api/adobe-tracker (admin actions:
// addKey / updateKey / deleteKey / testKey / testAll / poolStatus).
// The client never sees a key value — the pool card renders masked
// values (first 8 + last 4) returned by the server. Test results are
// persisted server-side (verifiedAt / lastError), so they survive a
// reload.
//
// User keys are NOT shown in full here either: the list returns who
// has a key + a running search total per user (S7), and the reveal/copy
// button is gone (V6) — an admin never needs a user's Apify token.
import { auth, db } from '../firebase/config';
import { collection, getDocs, query, where } from 'firebase/firestore';

const endpoint = '/api/adobe-tracker';

// Honest cap coercion: a stored cap of 0 is real (it disables contributed-
// key serving server-side), so only a missing/non-numeric cap falls back.
// `Number(x) || 10` used to rewrite a stored 0 to 10, hiding a bad write
// in the pool card's usesToday/cap denominator.
export function coerceContributionCap(value, fallback = 10) {
  if (value === null || value === undefined || value === '') return fallback;
  const n = Number(value);
  return Number.isFinite(n) ? n : fallback;
}

async function postAction(action, body = {}) {
  const user = auth.currentUser;
  if (!user) throw new Error('Sign in required.');
  const idToken = await user.getIdToken();
  const res = await fetch(endpoint, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${idToken}` },
    body: JSON.stringify({ action, ...body }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || data.ok === false) {
    throw new Error(data.message || `Tracker vault request failed (HTTP ${res.status}).`);
  }
  return data;
}

// Draft row for the "add key" form. The real rows come from the server.
export function newPoolKey() {
  return { id: '', label: '', key: '', status: 'active' };
}

// Masked display value for a key the client must never see in full.
export function maskKey(k) {
  const s = String(k || '');
  if (s.length <= 12) return `${s.slice(0, 4)}••••`;
  return `${s.slice(0, 8)}••••${s.slice(-4)}`;
}

// Vault pool (masked rows) + today's daily stats + migration state.
export async function getVaultPool() {
  const user = auth.currentUser;
  if (!user) throw new Error('Sign in required.');
  const idToken = await user.getIdToken();
  // Live-check fix: poolStatus used to be able to hang (a slow vault
  // read held the admin card on "Loading pool…" forever with no error
  // to act on). Bound the wait — a stuck endpoint now surfaces as an
  // error instead of an endless spinner.
  const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
  const timer = controller ? setTimeout(() => controller.abort(), 30000) : null;
  let res;
  try {
    res = await fetch(
      `${endpoint}?action=poolStatus&idToken=${encodeURIComponent(idToken)}`,
      controller ? { signal: controller.signal } : undefined,
    );
  } catch (e) {
    if (e && e.name === 'AbortError') {
      throw new Error('Tracker pool request timed out (30s). The server may be slow — try again.');
    }
    throw e;
  } finally {
    if (timer) clearTimeout(timer);
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok || data.ok === false) {
    throw new Error(data.message || `Could not load the tracker pool (HTTP ${res.status}).`);
  }
  return {
    keys: Array.isArray(data.keys) ? data.keys : [],
    today: data.today || { totalRequests: 0, totalSuccess: 0, totalFail: 0, totalNoKey: 0 },
    legacyRemaining: Number(data.legacyRemaining) || 0,
    vaultAvailable: data.vaultAvailable !== false,
    vaultReadError: data.vaultReadError === true,
    contributionCap: coerceContributionCap(data.contributionCap),
  };
}

// Add a vault key. The server verifies it live against Apify first and
// rejects invalid keys — nothing unverified is stored.
export async function addVaultKey(label, key) {
  return postAction('addKey', { label, key });
}

// Label edit, disable (status 'disabled') or revive (status 'active').
export async function updateVaultKey(id, patch) {
  return postAction('updateKey', { id, ...patch });
}

export async function deleteVaultKey(id) {
  return postAction('deleteKey', { id });
}

// Probe one vault key; the server persists verifiedAt / lastError.
export async function testVaultKey(id) {
  return postAction('testKey', { id });
}

// Probe every non-disabled vault key, sequentially; results persisted.
export async function testAllVaultKeys() {
  return postAction('testAll', {});
}

// Admin server backfill (V7 §17): copy every saved BYO key in the
// database into the vault (each key re-probed live first). Returns
// counts only — no key material, ever.
export async function backfillTrackerKeys() {
  return postAction('backfill', {});
}

// Users with their own Apify key: plan + running search total
// (users/{uid}.trackerTotalSearches, kept by the server on every
// counted search — S7, no more N+1 full-subcollection reads). Two
// queries (encrypted + legacy plaintext field) merged by uid. No key
// value is shown — not even masked: an encrypted value cannot be
// masked meaningfully on the client (AES-GCM ciphertext is random
// per encryption), and an admin never needs a user's Apify token.
export async function listUserKeys(limitCount = 50) {
  const out = new Map();
  const base = (d) => {
    const data = d.data() || {};
    const tk = data.trackerKeys || {};
    const hasKey = String(tk.apifyEnc || '').trim() !== '' || String(tk.apify || '').trim() !== '';
    if (!hasKey) return;
    out.set(d.id, {
      uid: d.id,
      name: data.displayName || data.name || '',
      email: data.email || '',
      plan: String(data.plan || 'free').toLowerCase(),
      searches: Number(data.trackerTotalSearches) || 0,
      addedAt: tk.addedAt || null,
    });
  };
  const [a, b] = await Promise.all([
    getDocs(query(collection(db, 'users'), where('trackerKeys.apifyEnc', '!=', ''))),
    getDocs(query(collection(db, 'users'), where('trackerKeys.apify', '!=', ''))),
  ]);
  a.docs.forEach(base);
  b.docs.forEach(base);
  return [...out.values()]
    .sort((x, y) => (y.searches || 0) - (x.searches || 0))
    .slice(0, Math.max(1, limitCount));
}
