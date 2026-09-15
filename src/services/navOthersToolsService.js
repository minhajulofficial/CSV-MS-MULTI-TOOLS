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
  ];
  for (const t of defaults) {
    const snap = await getDoc(docRef(t.key));
    if (!snap.exists()) await setDoc(docRef(t.key), { ...t, updatedAt: serverTimestamp() });
  }
}
