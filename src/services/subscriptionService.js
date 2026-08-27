import { collection, doc, addDoc, updateDoc, getDoc, getDocs, query, where, orderBy, serverTimestamp, increment } from 'firebase/firestore';
import { db } from '../lib/firebase';
import { sortedPriceEntries } from '../utils/pricing';

// Central subscription state logic — never trust stored status alone
export function getSubscriptionStatus(sub) {
  if (!sub) return 'no_subscription';
  if (sub.isLifetime || sub.status === 'lifetime') return 'lifetime';
  if (sub.status === 'cancelled') return 'cancelled';
  const end = sub.endAt?.toDate ? sub.endAt.toDate() : sub.endAt ? new Date(sub.endAt) : null;
  if (!end) return sub.status || 'active';
  if (new Date() < end) {
    const daysLeft = (end - new Date()) / (1000 * 60 * 60 * 24);
    if (daysLeft <= 7) return 'expiring_soon';
    return 'active';
  }
  return 'expired';
}

export function canAccessTool(subscription, toolId) {
  const status = getSubscriptionStatus(subscription);
  return status === 'active' || status === 'expiring_soon' || status === 'lifetime';
}

export async function createSubscription({ userId, planId, planSnapshot, startAt = new Date(), billingDurationDays, isLifetime = false }) {
  const endAt = isLifetime ? null : new Date(startAt.getTime() + billingDurationDays * 24 * 60 * 60 * 1000);
  const ref = await addDoc(collection(db, 'subscriptions'), {
    userId,
    planId,
    planName: planSnapshot.name,
    planPrice: planSnapshot.price,
    currency: planSnapshot.currency || 'USD',
    billingType: planSnapshot.billingType || (isLifetime ? 'lifetime' : 'monthly'),
    billingDurationDays: billingDurationDays || 30,
    startAt,
    endAt,
    status: isLifetime ? 'lifetime' : 'active',
    isLifetime,
    amountPaid: planSnapshot.price,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });
  return ref.id;
}

export async function listUserSubscriptions(userId) {
  const q = query(collection(db, 'subscriptions'), where('userId', '==', userId), orderBy('startAt', 'desc'));
  const snap = await getDocs(q);
  return snap.docs.map(d => ({ id: d.id, ...d.data() }));
}

export async function getCurrentSubscription(userId) {
  const subs = await listUserSubscriptions(userId);
  return subs.find(s => getSubscriptionStatus(s) === 'active' || getSubscriptionStatus(s) === 'lifetime' || getSubscriptionStatus(s) === 'expiring_soon') || null;
}

export function generateInvoiceNumber(counter) {
  return `INV-${new Date().getFullYear()}-${String(counter).padStart(6, '0')}`;
}
