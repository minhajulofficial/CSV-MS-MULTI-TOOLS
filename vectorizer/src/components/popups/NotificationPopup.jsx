import React, { useEffect, useMemo, useState } from 'react';
import { Bell, BellOff, ExternalLink, Shield, Crown, Users, AlertTriangle } from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';
import { subscribeToNotifications, subscribeToUserNotifications, shouldShowNotification } from '../../services/notificationService';
import PopoverBackdrop from './PopoverBackdrop';

const READ_KEY = 'csvtree_notif_read_ids';
const USER_READ_KEY = 'csvtree_user_notif_read_ids';

function getReadIds(key) {
  try {
    return new Set(JSON.parse(localStorage.getItem(key) || '[]'));
  } catch {
    return new Set();
  }
}

function setReadIds(key, set) {
  try {
    localStorage.setItem(key, JSON.stringify(Array.from(set)));
  } catch {}
}

/**
 * Compute the unread notification count (global + user-specific).
 * Exposed so the trigger button (Bell) can show a badge before the popup is opened.
 */
export function useUnreadNotifications() {
  const { currentUser, userDoc } = useAuth();
  const [globalItems, setGlobalItems] = useState([]);
  const [userItems, setUserItems] = useState([]);
  const [readIds, setRead] = useState(() => getReadIds(READ_KEY));
  const [userReadIds, setUserRead] = useState(() => getReadIds(USER_READ_KEY));

  useEffect(() => {
    const unsub1 = subscribeToNotifications(setGlobalItems);
    const unsub2 = subscribeToUserNotifications(currentUser?.uid, setUserItems);
    return () => { unsub1(); unsub2(); };
  }, [currentUser?.uid]);

  useEffect(() => {
    function onStorage(e) {
      if (e.key === READ_KEY) setRead(getReadIds(READ_KEY));
      if (e.key === USER_READ_KEY) setUserRead(getReadIds(USER_READ_KEY));
    }
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, []);

  const userPlan = userDoc?.plan || 'free';
  const planExpired = !!(userDoc?.planExpiresAt && new Date(userDoc.planExpiresAt) < new Date());

  const unread = useMemo(() => {
    const gCount = globalItems.filter((n) => n?.id && !readIds.has(n.id) && shouldShowNotification(n, userPlan, planExpired)).length;
    const uCount = userItems.filter((n) => n?.id && !userReadIds.has(n.id)).length;
    return gCount + uCount;
  }, [globalItems, userItems, readIds, userReadIds, userPlan, planExpired]);

  return { unread };
}

const tierIcon = (tier) => {
  if (tier === 'pro') return Crown;
  if (tier === 'expired') return AlertTriangle;
  if (tier === 'free') return Shield;
  if (tier === 'plus') return Users;
  return Bell;
};

export default function NotificationPopup({ onClose, anchorRight = true }) {
  const { currentUser, userDoc } = useAuth();
  const [globalItems, setGlobalItems] = useState([]);
  const [userItems, setUserItems] = useState([]);

  const userPlan = userDoc?.plan || 'free';
  const planExpired = !!(userDoc?.planExpiresAt && new Date(userDoc.planExpiresAt) < new Date());

  // Subscribe to both collections
  useEffect(() => {
    const unsub1 = subscribeToNotifications(setGlobalItems);
    const unsub2 = subscribeToUserNotifications(currentUser?.uid, setUserItems);
    return () => { unsub1(); unsub2(); };
  }, [currentUser?.uid]);

  // Filter global by tier
  const filteredGlobal = useMemo(() => {
    return globalItems
      .filter((n) => shouldShowNotification(n, userPlan, planExpired))
      .slice()
      .sort((a, b) => (b?.createdAt || 0) - (a?.createdAt || 0));
  }, [globalItems, userPlan, planExpired]);

  // Combine: user-specific first, then filtered global
  const allItems = useMemo(() => {
    const sortedUser = (userItems || [])
      .slice()
      .sort((a, b) => (b?.createdAt || 0) - (a?.createdAt || 0));
    return [...sortedUser, ...filteredGlobal];
  }, [userItems, filteredGlobal]);

  // Mark all as read on open
  useEffect(() => {
    const ids = filteredGlobal.map((n) => n?.id).filter(Boolean);
    if (ids.length) {
      const set = getReadIds(READ_KEY);
      let changed = false;
      for (const id of ids) {
        if (!set.has(id)) { set.add(id); changed = true; }
      }
      if (changed) setReadIds(READ_KEY, set);
    }
    const userIds = userItems.map((n) => n?.id).filter(Boolean);
    if (userIds.length) {
      const set = getReadIds(USER_READ_KEY);
      let changed = false;
      for (const id of userIds) {
        if (!set.has(id)) { set.add(id); changed = true; }
      }
      if (changed) setReadIds(USER_READ_KEY, set);
    }
  }, [filteredGlobal, userItems]);

  return (
    <>
      <PopoverBackdrop onClose={onClose} />
      <div className={`absolute top-full mt-2 ${anchorRight ? 'right-0' : 'left-0'} w-80 max-w-[calc(100vw-2rem)] z-50 rounded-2xl bg-white dark:bg-gray-900 border border-gray-100 dark:border-gray-800 shadow-2xl overflow-hidden`}>
        <div className="px-5 pt-5 pb-3 border-b border-gray-100 dark:border-gray-800">
          <p className="text-[10px] font-bold uppercase tracking-[0.25em] text-gray-500 dark:text-gray-400">Notifications</p>
          <p className="text-sm font-bold text-gray-900 dark:text-white mt-1">{allItems.length} update{allItems.length === 1 ? '' : 's'}</p>
        </div>

        {allItems.length === 0 ? (
          <div className="py-8 px-5 text-center">
            <div className="mx-auto w-10 h-10 rounded-full bg-gray-100 dark:bg-gray-800 flex items-center justify-center mb-2">
              <BellOff size={16} className="text-gray-400 dark:text-gray-500" />
            </div>
            <p className="text-xs font-bold uppercase tracking-[0.2em] text-gray-400 dark:text-gray-500">Clear Signal</p>
          </div>
        ) : (
          <div className="max-h-80 overflow-y-auto divide-y divide-gray-100 dark:divide-gray-800">
            {allItems.map((n, i) => {
              const key = n?.id || i;
              const dt = typeof n?.createdAt === 'number' ? new Date(n.createdAt) : null;
              const isUserNotif = !!n?.uid;
              const TierIcon = tierIcon(n?.tier);
              return (
                <div key={key} className={`px-5 py-3 hover:bg-gray-50 dark:hover:bg-gray-800/40 transition-colors ${isUserNotif ? 'bg-green-50/50 dark:bg-green-900/10' : ''}`}>
                  <div className="flex items-start gap-2">
                    <TierIcon size={13} className={`${isUserNotif ? 'text-green-500' : 'text-blue-500'} mt-0.5 flex-shrink-0`} />
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-1.5">
                        <p className="text-sm font-semibold text-gray-900 dark:text-white">{n?.title || 'Update'}</p>
                        {isUserNotif && <span className="text-[8px] px-1 py-0.5 rounded bg-green-100 dark:bg-green-900/30 text-green-600 font-bold uppercase">you</span>}
                      </div>
                      {n?.body && <p className="text-xs text-gray-500 dark:text-gray-400 mt-0.5 leading-relaxed whitespace-pre-wrap">{n.body}</p>}
                      <div className="flex items-center justify-between mt-1.5 gap-2">
                        <span className="text-[10px] text-gray-400 dark:text-gray-500">{dt ? dt.toLocaleString() : ''}</span>
                        {n?.href && (
                          <a
                            href={n.href}
                            target={/^https?:/i.test(n.href) ? '_blank' : undefined}
                            rel="noopener noreferrer"
                            className="text-[10px] font-bold uppercase tracking-wider text-green-500 hover:text-green-600 inline-flex items-center gap-0.5"
                          >
                            Open <ExternalLink size={10} />
                          </a>
                        )}
                      </div>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </>
  );
}
