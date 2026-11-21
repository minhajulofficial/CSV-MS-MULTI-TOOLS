import {
  collection,
  doc,
  addDoc,
  deleteDoc,
  query,
  where,
  orderBy,
  limit,
  serverTimestamp,
  onSnapshot,
} from 'firebase/firestore';
import { db } from '../firebase/config';

const NOTIF_COLLECTION = 'notifications';
const USER_NOTIF_COLLECTION = 'user_notifications';

/**
 * Normalise a stored notification date to a Date (or null).
 * `createdAt` is a ms number on docs written by createNotification, but
 * older docs may hold a Firestore Timestamp or an ISO string — and
 * `new Date(timestampObject)` renders as "Invalid Date". Pure helper.
 */
export function toNotificationDate(value) {
  if (!value) return null;
  if (value instanceof Date) return Number.isNaN(value.getTime()) ? null : value;
  if (typeof value.toDate === 'function') {
    try {
      const d = value.toDate();
      return d instanceof Date && !Number.isNaN(d.getTime()) ? d : null;
    } catch {
      return null;
    }
  }
  if (typeof value === 'number') {
    const d = new Date(value);
    return Number.isNaN(d.getTime()) ? null : d;
  }
  if (typeof value === 'string') {
    const t = Date.parse(value);
    return Number.isFinite(t) ? new Date(t) : null;
  }
  return null;
}

// ─── Admin: Global Notifications ────────────────────────────────────

/**
 * Create a global notification (admin only). Tier targeting:
 *   'all'    → every user sees it
 *   'free'   → only free-plan users
 *   'pro'    → only pro users
 *   'plus'   → only plus users (non-free, non-pro)
 *   'expired' → users with expired plans
 */
export async function createNotification({ title, body, href, tier, type, sendEmail }) {
  const data = {
    title: String(title || '').trim(),
    body: String(body || '').trim(),
    href: String(href || '').trim(),
    tier: tier || 'all',
    type: type || 'info',         // info | success | warning | update | system
    auto: false,
    sendEmail: !!sendEmail,
    createdAt: Date.now(),
  };
  const ref = await addDoc(collection(db, NOTIF_COLLECTION), {
    ...data,
    createdAtTS: serverTimestamp(),
  });
  return { id: ref.id, ...data };
}

/**
 * Delete a global notification.
 */
export async function deleteNotification(id) {
  await deleteDoc(doc(db, NOTIF_COLLECTION, id));
}

/**
 * Subscribe to all global notifications (real-time).
 */
export function subscribeToNotifications(callback) {
  const q = query(
    collection(db, NOTIF_COLLECTION),
    orderBy('createdAt', 'desc'),
    limit(100),
  );
  return onSnapshot(q, (snap) => {
    const items = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
    callback(items);
  }, () => callback([]));
}

// ─── User-Specific Notifications ────────────────────────────────────

/**
 * Write a per-user notification (e.g. auto-generated).
 */
export async function createUserNotification(uid, { title, body, href, type }) {
  const data = {
    uid,
    title: String(title || '').trim(),
    body: String(body || '').trim(),
    href: String(href || '').trim(),
    type: type || 'system',
    auto: true,
    read: false,
    createdAt: Date.now(),
  };
  const ref = await addDoc(collection(db, USER_NOTIF_COLLECTION), {
    ...data,
    createdAtTS: serverTimestamp(),
  });
  return { id: ref.id, ...data };
}

/**
 * Subscribe to a user's personal notifications (real-time).
 */
export function subscribeToUserNotifications(uid, callback) {
  if (!uid) { callback([]); return () => {}; }
  const q = query(
    collection(db, USER_NOTIF_COLLECTION),
    where('uid', '==', uid),
    orderBy('createdAt', 'desc'),
    limit(50),
  );
  return onSnapshot(q, (snap) => {
    const items = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
    callback(items);
  }, () => callback([]));
}

// ─── Tier Filtering ─────────────────────────────────────────────────

/**
 * Check if a notification should be shown to a user based on tier.
 * @param {object} notif - notification doc
 * @param {string} userPlan - user's current plan ('free', 'pro', etc.)
 * @param {boolean} planExpired - whether user's plan has expired
 */
export function shouldShowNotification(notif, userPlan, planExpired) {
  if (!notif) return false;
  const tier = notif.tier || 'all';
  if (tier === 'all') return true;
  if (tier === 'expired') return planExpired;
  if (tier === 'free') return userPlan === 'free';
  if (tier === 'pro') return userPlan === 'pro';
  if (tier === 'plus') return userPlan !== 'free' && userPlan !== 'pro';
  // Fallback: if tier doesn't match any known plan, show to all
  return true;
}

// ─── Email via EmailJS ──────────────────────────────────────────────

const EMAILJS_CDN = 'https://cdn.jsdelivr.net/npm/@emailjs/browser@4/dist/email.min.js';

function loadEmailJsScript() {
  return new Promise((resolve, reject) => {
    if (window.emailjs) { resolve(window.emailjs); return; }
    const existing = document.querySelector(`script[src="${EMAILJS_CDN}"]`);
    if (existing) {
      existing.addEventListener('load', () => resolve(window.emailjs));
      existing.addEventListener('error', () => reject(new Error('EmailJS CDN load failed')));
      return;
    }
    const s = document.createElement('script');
    s.src = EMAILJS_CDN;
    s.async = true;
    s.onload = () => resolve(window.emailjs);
    s.onerror = () => reject(new Error('EmailJS CDN load failed'));
    document.head.appendChild(s);
  });
}

/**
 * Send an email notification via EmailJS (client-side).
 * Dynamically loads the EmailJS CDN script and initializes with the public key.
 */
export async function sendEmailNotification({ toEmail, subject, body, settings }) {
  const emailConfig = settings?.notificationSettings?.emailConfig;
  if (!emailConfig?.serviceId || !emailConfig?.templateId || !emailConfig?.publicKey) {
    console.warn('EmailJS not configured');
    return false;
  }
  try {
    const emailjs = await loadEmailJsScript();
    if (!emailjs) { console.warn('EmailJS failed to load'); return false; }
    emailjs.init(emailConfig.publicKey);
    await emailjs.send(
      emailConfig.serviceId,
      emailConfig.templateId,
      {
        to_email: toEmail,
        subject,
        message: body,
        from_name: emailConfig.fromName || 'CSV Tree',
      },
      { publicKey: emailConfig.publicKey },
    );
    return true;
  } catch (err) {
    console.error('Email send failed:', err);
    return false;
  }
}

// ─── Auto Notification Triggers ─────────────────────────────────────

/**
 * Send plan activation notification + email.
 */
export async function notifyPlanActivated(uid, email, plan, credits, settings) {
  try {
    await createUserNotification(uid, {
      title: `Welcome to ${plan}!`,
      body: `Your plan is active with ${credits} credits. Start creating!`,
      href: '/credits',
      type: 'success',
    });
    if (settings?.notificationSettings?.emailEnabled) {
      await sendEmailNotification({
        toEmail: email,
        subject: `Your ${plan} plan is active!`,
        body: `Your ${plan} plan is now active with ${credits} credits. Log in to start creating.`,
        settings,
      });
    }
  } catch (err) {
    console.error('notifyPlanActivated error:', err);
  }
}

/**
 * Send plan expiry reminder (call 3 days before expiry).
 */
export async function notifyPlanExpiryReminder(uid, email, plan, daysLeft, settings) {
  try {
    await createUserNotification(uid, {
      title: `Plan expiring in ${daysLeft} days`,
      body: `Your ${plan} plan expires soon. Contact admin to renew.`,
      href: '/credits',
      type: 'warning',
    });
    if (settings?.notificationSettings?.emailEnabled) {
      await sendEmailNotification({
        toEmail: email,
        subject: `Your ${plan} plan expires in ${daysLeft} days`,
        body: `Your ${plan} plan will expire in ${daysLeft} days. Contact support to renew.`,
        settings,
      });
    }
  } catch (err) {
    console.error('notifyPlanExpiryReminder error:', err);
  }
}

/**
 * Send plan expired notification.
 */
export async function notifyPlanExpired(uid, email, plan, settings) {
  try {
    await createUserNotification(uid, {
      title: `${plan} plan expired`,
      body: `Your ${plan} plan has expired. You are now on the Free plan. Contact admin to renew.`,
      href: '/credits',
      type: 'warning',
    });
    if (settings?.notificationSettings?.emailEnabled) {
      await sendEmailNotification({
        toEmail: email,
        subject: `Your ${plan} plan has expired`,
        body: `Your ${plan} plan has expired. You are now on the Free plan. Contact support to renew.`,
        settings,
      });
    }
  } catch (err) {
    console.error('notifyPlanExpired error:', err);
  }
}

/**
 * Send low credits warning.
 */
export async function notifyLowCredits(uid, email, credits, settings) {
  try {
    await createUserNotification(uid, {
      title: 'Low credits',
      body: `You have ${credits} credits remaining. Top up to continue.`,
      href: '/credits',
      type: 'warning',
    });
  } catch (err) {
    console.error('notifyLowCredits error:', err);
  }
}

/**
 * Send monthly credit reset notification.
 */
export async function notifyCreditReset(uid, email, amount, settings) {
  try {
    await createUserNotification(uid, {
      title: 'Credits refreshed!',
      body: `Your monthly credits have been reset to ${amount}.`,
      href: '/credits',
      type: 'success',
    });
  } catch (err) {
    console.error('notifyCreditReset error:', err);
  }
}
