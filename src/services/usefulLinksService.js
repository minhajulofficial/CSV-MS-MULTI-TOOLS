// Useful Links catalog service.
//
// Same hybrid pattern as extensionsService: a small built-in seed list
// merged with admin-created entries stored in Firestore (collection
// `usefulLinks`). Seeds show on day 1 without any admin action; admins
// can override or hide them from the admin "Useful Links" tab.
//
// Public reads (`listPublishedUsefulLinks`) only return
// `published !== false` rows so admins can stage drafts. The admin
// list (`listAllUsefulLinks`) returns everything.

import {
  collection,
  doc,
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
    shortDescription: 'Discover free design, development and creative resources in one directory.',
    description: 'Resourify collects free resources for creators — graphics, fonts, mockups, UI kits, tutorials and more — organized into an easy to browse directory.',
    url: 'https://resourify.com/',
    logoUrl: '',
    category: 'Resources',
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
  try {
    const q = query(collection(db, LINK_COLLECTION));
    const snap = await getDocs(q);
    snap.forEach((d) => fsList.push({ id: d.id, ...d.data() }));
  } catch {
    // Firestore rules / network failure — fall back to seeds only.
  }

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

// Public read — same as listAllUsefulLinks but filters out unpublished rows.
export async function listPublishedUsefulLinks() {
  const all = await listAllUsefulLinks();
  return all.filter((l) => l.published !== false);
}

// Save / update a link's metadata in Firestore.
export async function saveUsefulLink(id, data) {
  if (!id) throw new Error('Link id is required.');
  const payload = {
    ...data,
    updatedAt: serverTimestamp(),
  };
  if (!('createdAt' in data)) payload.createdAt = serverTimestamp();
  await setDoc(doc(db, LINK_COLLECTION, id), payload, { merge: true });
}

// Delete the Firestore doc. Seeds fall back to their defaults afterwards.
export async function deleteUsefulLink(id) {
  if (!id) return;
  await deleteDoc(doc(db, LINK_COLLECTION, id));
}
