// "Never the same image twice" for the Stock Builder and Icon Builder.
//
// Every generate takes a cryptographically random seed and fingerprints
// the result (a hash of the finished SVG / the icon combination). The
// fingerprints of everything this browser has generated are kept per
// tool in localStorage; a result whose fingerprint was seen before is
// thrown away and generated again with a fresh seed. When a tool really
// has no new variations left for the current options (a tiny icon
// category in "single" layout, say), the caller is told so it can ask
// the user to change an option instead of silently repeating.

const STORE_KEY = 'csvtree-unique-v1';
const PER_NS = 8000; // fingerprints kept per tool (oldest dropped first)

let db = null;
let saveTimer = null;

function load() {
  if (db) return db;
  db = {};
  try {
    const raw = JSON.parse(localStorage.getItem(STORE_KEY) || '{}');
    if (raw && typeof raw === 'object') Object.keys(raw).forEach((ns) => { if (Array.isArray(raw[ns])) db[ns] = raw[ns]; });
  } catch { /* storage off / corrupt: start fresh */ }
  return db;
}
const sets = {};
function setFor(ns) {
  if (!sets[ns]) sets[ns] = new Set(load()[ns] || []);
  return sets[ns];
}
function save() {
  if (saveTimer) return;
  saveTimer = setTimeout(() => {
    saveTimer = null;
    try { localStorage.setItem(STORE_KEY, JSON.stringify(db)); } catch {
      // Quota: keep the newest half of every list and retry once.
      try {
        Object.keys(db).forEach((ns) => { db[ns] = db[ns].slice(-Math.floor(PER_NS / 2)); sets[ns] = new Set(db[ns]); });
        localStorage.setItem(STORE_KEY, JSON.stringify(db));
      } catch { /* give up quietly: in-memory set still works this session */ }
    }
  }, 400);
}

// cyrb53 — fast, well-distributed 53-bit string hash.
export function hashStr(str) {
  let h1 = 0xdeadbeef, h2 = 0x41c6ce57;
  for (let i = 0; i < str.length; i++) {
    const ch = str.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 2654435761);
    h2 = Math.imul(h2 ^ ch, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return (4294967296 * (2097151 & h2) + (h1 >>> 0)).toString(36);
}

// Fingerprint of an SVG: the drawing itself. Generated ids are dropped
// (they never change the picture); noise seeds stay — they do.
export function svgFingerprint(svg) {
  return hashStr(String(svg)
    .replace(/\sid="[^"]*"/g, '')
    .replace(/url\(#[^)]*\)/g, 'url()'));
}

let counter = 0;
/** Random 31-bit seed from the crypto RNG (falls back to Math.random). */
export function freshSeed() {
  let v = 0;
  try {
    const a = new Uint32Array(1);
    crypto.getRandomValues(a);
    v = a[0];
  } catch {
    v = Math.floor(Math.random() * 0xffffffff);
  }
  counter = (counter + 0x9e3779b1) >>> 0;
  return (((v ^ counter) >>> 1) % 0x7ffffffe) + 1;
}

export const wasSeen = (ns, fp) => setFor(ns).has(fp);

export function remember(ns, fp) {
  const s = setFor(ns);
  if (s.has(fp)) return;
  s.add(fp);
  const list = (load()[ns] = load()[ns] || []);
  list.push(fp);
  if (list.length > PER_NS) { const drop = list.splice(0, list.length - PER_NS); drop.forEach((d) => s.delete(d)); }
  save();
}

/**
 * Generate until the result is new for this browser.
 * make(seed) -> result; fingerprint(result) -> string.
 * Returns { result, seed, fresh } — fresh=false means every try repeated
 * an earlier result (the options leave no new variations).
 */
export function generateUnique(ns, make, fingerprint, tries = 24) {
  let last = null;
  for (let i = 0; i < tries; i++) {
    const seed = freshSeed();
    const result = make(seed);
    const fp = fingerprint(result);
    last = { result, seed, fp };
    if (!wasSeen(ns, fp)) {
      remember(ns, fp);
      return { result, seed, fresh: true };
    }
  }
  return { result: last.result, seed: last.seed, fresh: false };
}

/** How many fingerprints this browser holds for a tool (for the UI). */
export const seenCount = (ns) => setFor(ns).size;

// Per-item usage counts (icon rotation: rarely used icons come first).
const USE_KEY = 'csvtree-icon-usage-v1';
let usage = null;
export function usageOf(id) {
  if (!usage) { try { usage = JSON.parse(localStorage.getItem(USE_KEY) || '{}') || {}; } catch { usage = {}; } }
  return usage[id] || 0;
}
export function addUsage(ids) {
  usageOf('');
  ids.forEach((id) => { usage[id] = (usage[id] || 0) + 1; });
  try { localStorage.setItem(USE_KEY, JSON.stringify(usage)); } catch { /* ignore */ }
}
