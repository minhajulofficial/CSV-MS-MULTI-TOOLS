import {
  collection, doc, getDocs, getDoc, setDoc, updateDoc, deleteDoc,
  query, orderBy, serverTimestamp, onSnapshot,
} from 'firebase/firestore';
import { db } from '../firebase/config';

const MASTER_PROMPTS_COLLECTION = 'master_prompts';

function masterPromptsColl() {
  return collection(db, MASTER_PROMPTS_COLLECTION);
}

function masterPromptDoc(id) {
  return doc(db, MASTER_PROMPTS_COLLECTION, id);
}

export async function createMasterPrompt(data) {
  const ref = doc(masterPromptsColl());
  const payload = {
    title: String(data.title || '').trim(),
    description: String(data.description || '').trim(),
    systemPrompt: String(data.systemPrompt || '').trim(),
    isActive: data.isActive !== false,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
    createdBy: data.createdBy || null,
  };
  await setDoc(ref, payload);
  return ref.id;
}

export async function updateMasterPrompt(id, data) {
  const payload = { updatedAt: serverTimestamp() };
  if (data.title !== undefined) payload.title = String(data.title).trim();
  if (data.description !== undefined) payload.description = String(data.description).trim();
  if (data.systemPrompt !== undefined) payload.systemPrompt = String(data.systemPrompt).trim();
  if (data.isActive !== undefined) payload.isActive = data.isActive;
  await updateDoc(masterPromptDoc(id), payload);
}

export async function deleteMasterPrompt(id) {
  await deleteDoc(masterPromptDoc(id));
}

export async function getMasterPrompt(id) {
  const snap = await getDoc(masterPromptDoc(id));
  return snap.exists() ? { id: snap.id, ...snap.data() } : null;
}

export async function listMasterPrompts() {
  const q = query(masterPromptsColl(), orderBy('createdAt', 'desc'));
  const snap = await getDocs(q);
  return snap.docs.map((d) => ({ id: d.id, ...d.data() }));
}

export function subscribeMasterPrompts(cb, onError) {
  const q = query(masterPromptsColl(), orderBy('createdAt', 'desc'));
  return onSnapshot(q, (snap) => {
    cb(snap.docs.map((d) => ({ id: d.id, ...d.data() })));
  }, (err) => {
    // Never deliver [] on a transient error: the listener is removed
    // by Firestore after an error, and wiping the list would leave the
    // picker empty (live: auto Start failing right after sign-in).
    // Keep the last-good list; the caller re-subscribes via onError.
    if (typeof onError === 'function') onError(err);
    else cb([]);
  });
}

export function subscribeActiveMasterPrompts(cb, onError) {
  const q = query(masterPromptsColl(), orderBy('createdAt', 'desc'));
  return onSnapshot(q, (snap) => {
    cb(snap.docs.filter((d) => d.data().isActive !== false).map((d) => ({ id: d.id, ...d.data() })));
  }, (err) => {
    // Same rule as subscribeMasterPrompts: no destructive [] on error.
    if (typeof onError === 'function') onError(err);
    else cb([]);
  });
}
