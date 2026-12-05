import {
  collection, doc, getDocs, getDoc, setDoc, deleteDoc,
  query, orderBy, serverTimestamp, onSnapshot,
} from 'firebase/firestore';
import { db } from '../firebase/config';

const COL = 'navOthersTools';
function col() { return collection(db, COL); }
function docRef(id) { return doc(db, COL, id); }

export function subscribeNavOthersTools(cb) {
  const q = query(col(), orderBy('order', 'asc'));
  return onSnapshot(q, (snap) => {
    cb(snap.docs.map((d) => ({ id: d.id, ...d.data() })));
  }, () => cb([]));
}

export async function listNavOthersTools() {
  const q = query(col(), orderBy('order', 'asc'));
  const snap = await getDocs(q);
  return snap.docs.map((d) => ({ id: d.id, ...d.data() }));
}

export async function saveNavOthersTool(id, data) {
  const payload = {
    key: data.key || id,
    label: data.label || '',
    to: data.to || `/tools/${data.key || id}`,
    icon: data.icon || 'FileSymlink',
    order: Number(data.order) || 0,
    enabled: data.enabled !== false,
    updatedAt: serverTimestamp(),
  };
  await setDoc(docRef(id), payload, { merge: true });
  return id;
}

export async function deleteNavOthersTool(id) {
  await deleteDoc(docRef(id));
}

export async function seedDefaultOthersTools() {
  const defaults = [
    { key: 'converter', label: 'File Converter', to: '/tools/converter', icon: 'FileSymlink', order: 0, enabled: true },
    { key: 'palette', label: 'Color Palette', to: '/tools/palette', icon: 'Palette', order: 1, enabled: true },
    { key: 'ascii', label: 'ASCII Vision', to: '/tools/ascii', icon: 'Hash', order: 2, enabled: true },
    { key: 'bento', label: 'Bento Builder', to: '/tools/bento', icon: 'LayoutGrid', order: 3, enabled: true },
    { key: 'usefulLinks', label: 'Useful Links', to: '/tools/useful-links', icon: 'Link2', order: 4, enabled: true },
    { key: 'aiLabelRemover', label: 'AI Label Remover', to: '/tools/ai-label-remover', icon: 'BadgeCheck', order: 5, enabled: true },
    { key: 'ditherStudio', label: 'Dither Studio', to: '/tools/dither-studio', icon: 'Grid3x3', order: 6, enabled: true },
    { key: 'halftoneStudio', label: 'Halftone Studio', to: '/tools/halftone-studio', icon: 'Dices', order: 7, enabled: true },
    { key: 'epsToJpg', label: 'AI/EPS to JPG', to: '/tools/eps-to-jpg', icon: 'FileImage', order: 8, enabled: true },
    { key: 'svgVectorizer', label: 'Magic Layer Pro', to: '/tools/svg-vectorizer', icon: 'PenTool', order: 9, enabled: true },
  ];
  for (const t of defaults) {
    const snap = await getDoc(docRef(t.key));
    if (!snap.exists()) await setDoc(docRef(t.key), { ...t, updatedAt: serverTimestamp() });
  }
}

// Keys the header dropdown falls back to when the collection is empty
// (Topbar OTHERS_FALLBACK). The seed list below is these 8 + epsToJpg.
export const NAV_OTHERS_FALLBACK_KEYS = [
  'converter', 'palette', 'ascii', 'bento',
  'usefulLinks', 'aiLabelRemover', 'ditherStudio', 'halftoneStudio',
];

// Keys seeded by seedDefaultOthersTools (fallback keys + epsToJpg + svgVectorizer).
export const NAV_OTHERS_SEED_KEYS = [...NAV_OTHERS_FALLBACK_KEYS, 'epsToJpg', 'svgVectorizer'];

// Registry tools the sync must never create a header-box doc for.
// adobeTracker is placed in 'others' by default but is excluded from
// the sidebar Others flyout (ToolNav special case) and has never been
// in the header dropdown's fallback/seed lists — creating a doc for it
// would surface it in the header box for the first time.
export const NAV_OTHERS_EXCLUDED_KEYS = ['adobeTracker'];

/**
 * Plan the Firestore side of a Tools-save: which navOthersTools docs to
 * create / update (order) / delete so the HEADER dropdown's Others box
 * matches the placement the admin just saved in settings.tools.
 * Pure — no Firestore, no React. The caller (ToolsConfigTab) executes
 * the plan with save/delete/seed above and supplies label/route/icon
 * for creates from TOOL_META.
 *
 * Inputs are already-resolved per-tool values (the caller resolves
 * them with getToolSection/getToolOrder, so this function needs no
 * DEFAULT_TOOLS knowledge):
 *   sections: { [key]: 'main' | 'others' } — saved placement per key
 *   orders:   { [key]: number }            — saved order per key
 *   docByKey: { [key]: { order: number } } — docs currently in the
 *             collection (empty object = unseeded collection)
 *   dirtyOrderKeys: keys whose order the admin changed in this draft
 *             (only these get an order write — an unrelated save must
 *             never silently reorder the header box, because doc order
 *             (seed 0-8) and settings order (50-130) live on different
 *             scales).
 *
 * Returns { seedFirst, create: [{key, order}], updateOrder: [{key, order}], remove: [key] }.
 * seedFirst is true when the collection is empty but the plan would
 * change the box: seeding first stops Topbar's OTHERS_FALLBACK from
 * masking the change (a lone create would otherwise replace the whole
 * 8-entry fallback with a single entry).
 */
export function planNavOthersSync({ sections, orders, docByKey, dirtyOrderKeys }) {
  const sectionsMap = sections || {};
  const ordersMap = orders || {};
  const dirty = new Set(dirtyOrderKeys || []);
  const existing = new Set(Object.keys(docByKey || {}));
  const fallbackMainFlip = [...Object.keys(sectionsMap)].some(
    (k) => NAV_OTHERS_FALLBACK_KEYS.includes(k) && sectionsMap[k] === 'main',
  );

  // Compute the doc ops against a given effective doc set (key -> order).
  function compute(effOrder) {
    const effExisting = new Set(Object.keys(effOrder));
    const create = [];
    const updateOrder = [];
    const remove = [];
    // Membership scope: every registry key in the saved settings, plus
    // every key that has a doc — that covers seeded entries with no
    // registry entry (usefulLinks, epsToJpg).
    const keys = new Set([...Object.keys(sectionsMap), ...effExisting]);
    for (const key of keys) {
      if (NAV_OTHERS_EXCLUDED_KEYS.includes(key)) continue;
      const section = sectionsMap[key];
      const hasDoc = effExisting.has(key);
      if (section === 'main') {
        if (hasDoc) remove.push(key);
        continue;
      }
      if (section !== 'others') continue;
      const order = Number(ordersMap[key]);
      const safeOrder = Number.isFinite(order) ? order : 999;
      if (!hasDoc) {
        // Create a doc only for keys the header can show: fallback keys
        // or registry keys the admin explicitly placed in 'others'.
        if (NAV_OTHERS_FALLBACK_KEYS.includes(key) || Object.prototype.hasOwnProperty.call(sectionsMap, key)) {
          create.push({ key, order: safeOrder });
        }
        continue;
      }
      if (dirty.has(key) && Number.isFinite(order) && effOrder[key] !== order) {
        updateOrder.push({ key, order });
      }
    }
    return { create, updateOrder, remove };
  }

  const liveOrder = {};
  for (const k of existing) liveOrder[k] = (docByKey || {})[k]?.order;
  let plan = compute(liveOrder);
  // An empty collection means Topbar renders OTHERS_FALLBACK. Any doc
  // write (or a fallback key leaving the box) would replace that whole
  // fallback with just the written docs, so seed first — then recompute
  // against the post-seed doc set (seeded docs carry their seed-list
  // index as order).
  let seedFirst = false;
  if (existing.size === 0 && (plan.create.length > 0 || fallbackMainFlip)) {
    seedFirst = true;
    const seededOrder = {};
    NAV_OTHERS_SEED_KEYS.forEach((k, idx) => { seededOrder[k] = idx; });
    plan = compute(seededOrder);
  }
  const ops = plan.create.length + plan.updateOrder.length + plan.remove.length;
  return { seedFirst: seedFirst && ops > 0, ...plan };
}
