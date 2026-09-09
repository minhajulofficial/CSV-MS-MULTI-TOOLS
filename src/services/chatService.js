import {
  collection, doc, getDocs, getDoc, setDoc, updateDoc, deleteDoc,
  query, orderBy, serverTimestamp, onSnapshot,
} from 'firebase/firestore';
import { db } from '../firebase/config';

function chatSessionsColl(uid) {
  return collection(db, 'users', uid, 'auto_engine_sessions');
}

function chatSessionDoc(uid, sessionId) {
  return doc(db, 'users', uid, 'auto_engine_sessions', sessionId);
}

function chatMessagesColl(uid, sessionId) {
  return collection(db, 'users', uid, 'auto_engine_sessions', sessionId, 'messages');
}

export async function createChatSession(uid, masterPromptId, masterPromptTitle) {
  const ref = doc(chatSessionsColl(uid));
  const payload = {
    masterPromptId,
    masterPromptTitle,
    title: masterPromptTitle,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
    messageCount: 0,
  };
  await setDoc(ref, payload);
  return ref.id;
}

export async function updateChatSessionTitle(uid, sessionId, title) {
  await updateDoc(chatSessionDoc(uid, sessionId), {
    title: String(title || '').trim(),
    updatedAt: serverTimestamp(),
  });
}

export async function deleteChatSession(uid, sessionId) {
  await deleteDoc(chatSessionDoc(uid, sessionId));
}

export async function getChatSession(uid, sessionId) {
  const snap = await getDoc(chatSessionDoc(uid, sessionId));
  return snap.exists() ? { id: snap.id, ...snap.data() } : null;
}

export function subscribeChatSessions(uid, cb) {
  if (!uid) { cb([]); return () => {}; }
  const q = query(chatSessionsColl(uid), orderBy('updatedAt', 'desc'));
  return onSnapshot(q, (snap) => {
    cb(snap.docs.map((d) => ({ id: d.id, ...d.data() })));
  }, () => cb([]));
}

export async function addChatMessage(uid, sessionId, message) {
  const messagesRef = chatMessagesColl(uid, sessionId);
  const ref = doc(messagesRef);
  const payload = {
    role: message.role,
    content: message.content,
    createdAt: serverTimestamp(),
  };
  if (message.prompts) payload.prompts = message.prompts;
  await setDoc(ref, payload);
  await updateDoc(chatSessionDoc(uid, sessionId), {
    updatedAt: serverTimestamp(),
    messageCount: (await getDocs(messagesRef)).size,
  });
  return ref.id;
}

export function subscribeChatMessages(uid, sessionId, cb) {
  if (!uid || !sessionId) { cb([]); return () => {}; }
  const q = query(chatMessagesColl(uid, sessionId), orderBy('createdAt', 'asc'));
  return onSnapshot(q, (snap) => {
    cb(snap.docs.map((d) => ({ id: d.id, ...d.data() })));
  }, () => cb([]));
}

export async function getChatMessages(uid, sessionId) {
  const q = query(chatMessagesColl(uid, sessionId), orderBy('createdAt', 'asc'));
  const snap = await getDocs(q);
  return snap.docs.map((d) => ({ id: d.id, ...d.data() }));
}
