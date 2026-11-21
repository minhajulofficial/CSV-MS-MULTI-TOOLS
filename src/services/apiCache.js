// Client-side result cache for METADATA generation only.
//
// A cache hit skips the LLM call entirely (and therefore the credit
// charge, which happens per generation at the tool level). Scope is
// deliberately narrow:
//   - metadata mode only — prompt-generator outputs are NEVER cached
//     (users expect fresh variety there);
//   - same user / same browser (localStorage), keyed by the original
//     file bytes + the prompt options that affect output + the
//     selected provider/model;
//   - failures are never stored (callers only store after success);
//   - TTL 24h, max 50 entries, LRU eviction.
//
// Values are deep-cloned on the way in and out so a caller mutating
// the returned result (e.g. stamping `_meta.cached`) can never
// pollute the stored copy. No key material is stored here.

const STORAGE_KEY = 'csvtree_api_cache_v1';
export const CACHE_TTL_MS = 24 * 60 * 60 * 1000; // 24h
export const CACHE_MAX_ENTRIES = 50;

let memory = null; // [{ key, value, at }] in LRU order (most recent last)

function load() {
  if (memory) return memory;
  memory = [];
  try {
    const raw = typeof localStorage !== 'undefined' ? localStorage.getItem(STORAGE_KEY) : null;
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        const now = Date.now();
        parsed.forEach((e) => {
          if (!e || typeof e.key !== 'string' || !('value' in e)) return;
          if (!Number.isFinite(Number(e.at)) || now - Number(e.at) > CACHE_TTL_MS) return;
          memory.push({ key: e.key, value: e.value, at: Number(e.at) });
        });
        memory = memory.slice(-CACHE_MAX_ENTRIES);
      }
    }
  } catch {}
  return memory;
}

function persist() {
  try {
    if (typeof localStorage === 'undefined') return;
    localStorage.setItem(STORAGE_KEY, JSON.stringify(memory || []));
  } catch {}
}

function clone(value) {
  if (value === undefined) return undefined;
  try {
    if (typeof structuredClone === 'function') return structuredClone(value);
  } catch {}
  try {
    return JSON.parse(JSON.stringify(value));
  } catch {
    return value;
  }
}

/** Return the cached result for `key`, or null on miss / expiry. */
export function getCached(key) {
  if (!key) return null;
  const entries = load();
  const idx = entries.findIndex((e) => e.key === key);
  if (idx === -1) return null;
  const entry = entries[idx];
  if (Date.now() - entry.at > CACHE_TTL_MS) {
    entries.splice(idx, 1);
    persist();
    return null;
  }
  // LRU touch: move to the end.
  entries.splice(idx, 1);
  entries.push(entry);
  persist();
  return clone(entry.value);
}

/**
 * Store a successful result. `opts.at` overrides the timestamp
 * (used by tests to simulate expiry). Never call with a failure.
 */
export function putCached(key, value, opts = {}) {
  if (!key || value === undefined) return;
  const entries = load();
  const at = Number.isFinite(Number(opts.at)) ? Number(opts.at) : Date.now();
  const existing = entries.findIndex((e) => e.key === key);
  if (existing !== -1) entries.splice(existing, 1);
  entries.push({ key, value: clone(value), at });
  // Evict expired, then oldest-first down to the cap.
  const now = Date.now();
  for (let i = entries.length - 1; i >= 0; i--) {
    if (now - entries[i].at > CACHE_TTL_MS) entries.splice(i, 1);
  }
  while (entries.length > CACHE_MAX_ENTRIES) entries.shift();
  persist();
}

/** Remove one entry by key (no-op when absent). Used to evict entries
 * that fail validation on read — e.g. an empty result stored before the
 * callers started validating completeness. */
export function removeCached(key) {
  if (!key) return;
  const entries = load();
  const idx = entries.findIndex((e) => e.key === key);
  if (idx !== -1) {
    entries.splice(idx, 1);
    persist();
  }
}

/** Clear the whole cache (memory + storage). */
export function clearApiCache() {
  memory = [];
  try {
    if (typeof localStorage !== 'undefined') localStorage.removeItem(STORAGE_KEY);
  } catch {}
}

// --- key construction -------------------------------------------------------

function stableStringify(value) {
  if (value === null || typeof value !== 'object') return JSON.stringify(value) ?? 'null';
  if (Array.isArray(value)) return `[${value.map((v) => stableStringify(v)).join(',')}]`;
  const keys = Object.keys(value)
    .filter((k) => value[k] !== undefined && typeof value[k] !== 'function')
    .sort();
  return `{${keys.map((k) => `${JSON.stringify(k)}:${stableStringify(value[k])}`).join(',')}}`;
}

/** SHA-256 hex of a string or ArrayBuffer. Null when crypto.subtle is unavailable. */
export async function sha256Hex(data) {
  try {
    // globalThis is the portable way to reach WebCrypto in browsers and Node;
    // the project's ESLint env does not declare it, so suppress no-undef here.
    // eslint-disable-next-line no-undef
    const subtle = globalThis.crypto?.subtle;
    if (!subtle) return null;
    const buf = typeof data === 'string'
      ? new TextEncoder().encode(data)
      : data;
    const hash = await subtle.digest('SHA-256', buf);
    return Array.from(new Uint8Array(hash)).map((b) => b.toString(16).padStart(2, '0')).join('');
  } catch {
    return null;
  }
}

/**
 * Build the cache key for a metadata generation.
 * Hashes the ORIGINAL file bytes (not the compressed blob) plus the
 * prompt options that affect output, plus the selected provider/model.
 * Returns null when hashing is unavailable — callers then skip
 * caching silently instead of failing the generation.
 */
export async function computeMetadataCacheKey({ file, options, providerId, modelId }) {
  try {
    if (!file || typeof file.arrayBuffer !== 'function') return null;
    const fileHash = await sha256Hex(await file.arrayBuffer());
    if (!fileHash) return null;
    // `burst` affects scheduling, not output — exclude it so a burst
    // re-run can still hit the cache.
    const { burst, ...outputOptions } = options || {};
    void burst;
    const optionsHash = await sha256Hex(stableStringify(outputOptions));
    if (!optionsHash) return null;
    return `v1:${fileHash}:${optionsHash}:${providerId || ''}:${modelId || ''}`;
  } catch {
    return null;
  }
}
