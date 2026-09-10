import {
  collection, doc, getDocs, getDoc, setDoc, updateDoc, deleteDoc,
  query, orderBy, serverTimestamp, onSnapshot,
} from 'firebase/firestore';
import { db } from '../firebase/config';

const COL = 'toolGuides';
function col() { return collection(db, COL); }
function docRef(id) { return doc(db, COL, id); }

export function subscribeToolGuides(cb) {
  const q = query(col(), orderBy('order', 'asc'));
  return onSnapshot(q, (snap) => {
    cb(snap.docs.map((d) => ({ id: d.id, ...d.data() })));
  }, () => cb([]));
}

export async function listToolGuides() {
  const q = query(col(), orderBy('order', 'asc'));
  const snap = await getDocs(q);
  return snap.docs.map((d) => ({ id: d.id, ...d.data() }));
}

export async function getToolGuide(id) {
  const snap = await getDoc(docRef(id));
  return snap.exists() ? { id: snap.id, ...snap.data() } : null;
}

export async function saveToolGuide(id, data) {
  const payload = {
    key: data.key || id,
    category: data.category || 'General',
    icon: data.icon || 'Sparkles',
    color: data.color || 'from-emerald-500 to-teal-500',
    order: Number(data.order) || 0,
    route: data.route || `/tools/${data.key || id}`,
    access: data.access || 'free',
    en: data.en || { name: '', tagline: '', what: '', how: [], options: [] },
    bn: data.bn || null,
    videoUrlEn: data.videoUrlEn || '',
    videoUrlBn: data.videoUrlBn || '',
    updatedAt: serverTimestamp(),
  };
  await setDoc(docRef(id), payload, { merge: true });
  return id;
}

export async function updateToolGuideOrder(id, order) {
  await updateDoc(docRef(id), { order: Number(order) || 0, updatedAt: serverTimestamp() });
}

export async function deleteToolGuide(id) {
  await deleteDoc(docRef(id));
}

export function ytEmbedUrl(url) {
  if (!url) return '';
  try {
    const u = new URL(String(url).trim());
    let id = '';
    if (u.hostname.includes('youtu.be')) id = u.pathname.slice(1).split('/')[0];
    else if (u.searchParams.get('v')) id = u.searchParams.get('v');
    else {
      const m = u.pathname.match(/\/(?:embed|shorts)\/([^/]+)/);
      if (m) id = m[1];
    }
    if (!id) return '';
    return `https://www.youtube-nocookie.com/embed/${id}?rel=0`;
  } catch { return ''; }
}
