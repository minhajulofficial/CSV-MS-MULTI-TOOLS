// Useful Links catalog service.
//
// Same hybrid pattern as extensionsService: a small built-in seed list
// merged with admin-created entries stored in Firestore (collection
// `usefulLinks`). Seeds show on day 1 without any admin action; admins
// can override or hide them from the admin "Useful Links" tab.
//
// Public reads (`listPublishedUsefulLinks`) only return
// `published !== false` rows so admins can stage drafts. The admin
// list (`listAllUsefulLinks`) returns everything — and THROWS on a
// Firestore read failure so the admin tab can surface the error instead
// of silently showing seeds only. The public read keeps the seed
// fallback so a Firestore outage never blanks the public page.

import {
  collection,
  doc,
  getDoc,
  getDocs,
  setDoc,
  deleteDoc,
  query,
  serverTimestamp,
} from 'firebase/firestore';
import { db } from '../firebase/config';

const LINK_COLLECTION = 'usefulLinks';

// Slugify a name into a Firestore-safe id.
export function linkSlugify(input) {
  return String(input || '')
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 64);
}

// Return the URL only if it is a safe http(s) link, otherwise null.
// Guards the public page against `javascript:` / `data:` / `file:`
// URLs (or a missing url) stored in a Firestore doc — those must never
// reach an <a href> on a public page.
export function toSafeHttpUrl(input) {
  const raw = String(input || '').trim();
  if (!raw) return null;
  let parsed;
  try {
    parsed = new URL(raw);
  } catch {
    return null;
  }
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return null;
  return parsed.href;
}

// Built-in seed links. Shipped as static defaults so the /tools/useful-links
// page has content even on a brand-new Firestore.
export const SEED_USEFUL_LINKS = [
  {
    id: 'osint4all',
    name: 'OSINT4All',
    shortDescription: 'A curated all-in-one OSINT start page with hundreds of research resources, tools and dashboards.',
    description: 'A massive start.me dashboard collecting OSINT (open-source intelligence) resources — people search, social media, image, map, business and deep-web tools all in one place.',
    url: 'https://start.me/p/L1rEYQ/osint4all',
    logoUrl: '',
    category: 'Research',
    featured: true,
    published: true,
    seed: true,
  },
  {
    id: 'resourify',
    name: 'Resourify',
    shortDescription: 'Digital deals and discounts on software, AI tools and services — updated daily.',
    description: 'Resourify collects digital deals for creators — software, AI tools, hosting and services with promo codes and discounts, updated daily.',
    url: 'https://resourify.com/',
    logoUrl: '',
    category: 'Deals',
    featured: false,
    published: true,
    seed: true,
  },
  {
    id: 'flow-image-automation',
    name: 'Flow Image Automation update version',
    shortDescription: 'Automate text-to-image generation on Google Flow and download results at scale.',
    description: 'A shared Google Flow tool that queues text-to-image prompts, runs them sequentially and saves every generated image to disk — built for batch generation workflows.',
    url: 'https://labs.google/fx/tools/flow/shared/tool/0ffb2e7d-9528-4c65-8337-ec33697be54a',
    logoUrl: '',
    category: 'Automation',
    featured: false,
    published: true,
    seed: true,
  },
];

function mergeWithSeed(seed, fs) {
  return {
    ...seed,
    ...fs,
    seed: true,
  };
}

function toMillis(v) {
  if (!v) return 0;
  if (typeof v.toDate === 'function') {
    try { return v.toDate().getTime(); } catch { return 0; }
  }
  if (v instanceof Date) return v.getTime();
  if (typeof v === 'number') return v;
  if (typeof v === 'string') {
    const d = new Date(v);
    return Number.isNaN(d.getTime()) ? 0 : d.getTime();
  }
  return 0;
}

export async function listAllUsefulLinks() {
  const seedById = new Map(SEED_USEFUL_LINKS.map((s) => [s.id, s]));
  const fsList = [];
  // NOTE: intentionally no try/catch here — a Firestore / rules failure
  // must surface to the caller (the admin tab toasts it) instead of
  // silently degrading to seeds-only, which looks like "no custom links".
  const q = query(collection(db, LINK_COLLECTION));
  const snap = await getDocs(q);
  snap.forEach((d) => fsList.push({ id: d.id, ...d.data() }));

  const out = [];
  const seenIds = new Set();
  for (const fs of fsList) {
    if (seedById.has(fs.id)) {
      out.push(mergeWithSeed(seedById.get(fs.id), fs));
    } else {
      out.push({ ...fs, seed: false });
    }
    seenIds.add(fs.id);
  }
  for (const seed of SEED_USEFUL_LINKS) {
    if (!seenIds.has(seed.id)) out.push(seed);
  }

  out.sort((a, b) => {
    const fa = a.featured ? 1 : 0;
    const fb = b.featured ? 1 : 0;
    if (fa !== fb) return fb - fa;
    const ta = toMillis(a.updatedAt) || toMillis(a.createdAt) || 0;
    const tb = toMillis(b.updatedAt) || toMillis(b.createdAt) || 0;
    return tb - ta;
  });
  return out;
}

// Public read — same as listAllUsefulLinks but filters out unpublished
// rows and rows with no safe http(s) URL. On a Firestore read failure
// it falls back to the published seeds so the public page never blanks.
export async function listPublishedUsefulLinks() {
  let all;
  try {
    all = await listAllUsefulLinks();
  } catch {
    // Firestore rules / network failure — fall back to seeds only.
    all = [...SEED_USEFUL_LINKS];
  }
  return all.filter((l) => l.published !== false && toSafeHttpUrl(l.url));
}

// Save / update a link's metadata in Firestore.
export async function saveUsefulLink(id, data) {
  if (!id) throw new Error('Link id is required.');
  const payload = {
    ...data,
    updatedAt: serverTimestamp(),
  };
  // createdAt is set once, on create. The admin payload never carries
  // it, so unconditionally writing it here used to reset createdAt on
  // every edit.
  const ref = doc(db, LINK_COLLECTION, id);
  try {
    const existing = await getDoc(ref);
    if (!existing.exists()) payload.createdAt = serverTimestamp();
  } catch {
    // Existence check failed — leave createdAt unset and let the write
    // below surface the real error instead of masking it.
  }
  await setDoc(ref, payload, { merge: true });
}

// Delete the Firestore doc. Seeds fall back to their defaults afterwards.
export async function deleteUsefulLink(id) {
  if (!id) return;
  await deleteDoc(doc(db, LINK_COLLECTION, id));
}
