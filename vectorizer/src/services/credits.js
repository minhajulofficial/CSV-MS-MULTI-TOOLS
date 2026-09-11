import { doc, getDoc, updateDoc, increment, serverTimestamp } from 'firebase/firestore';
import { db } from '../firebase/config';

export const COST_PER_IMAGE = 1;

export async function consumeCredits(uid, amount = COST_PER_IMAGE) {
  if (!uid) throw new Error('Sign in first.');
  const ref = doc(db, 'users', uid);
  const snap = await getDoc(ref);
  if (!snap.exists()) throw new Error('No account found. Sign in on the main site first.');
  const credits = Number(snap.data()?.credits) || 0;
  if (credits < amount) throw new Error(`Not enough credits. Need ${amount}, have ${credits}.`);
  await updateDoc(ref, {
    credits: increment(-amount),
    creditsUsed: increment(amount),
    updatedAt: serverTimestamp(),
  });
  return credits - amount;
}
