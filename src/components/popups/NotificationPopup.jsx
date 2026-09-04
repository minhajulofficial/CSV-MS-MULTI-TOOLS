import React, { useEffect, useMemo, useState } from 'react';
import { Bell, BellOff, ExternalLink } from 'lucide-react';
import { useSiteSettings } from '../../contexts/SettingsContext';
import PopoverBackdrop from './PopoverBackdrop';

const READ_KEY = 'csvtree_notif_read_ids';

function getReadIds() {
  try {
    return new Set(JSON.parse(localStorage.getItem(READ_KEY) || '[]'));
  } catch {
    return new Set();
  }
}

function setReadIds(set) {
  try {
    localStorage.setItem(READ_KEY, JSON.stringify(Array.from(set)));
  } catch {}
}

/**
 * Compute the unread notification count. Exposed so the trigger button (Bell)
 * can show a badge before the popup is opened.
 */
export function useUnreadNotifications() {
  const { settings } = useSiteSettings();
  const raw = settings?.notifications;
  const items = useMemo(() => (Array.isArray(raw) ? raw : []), [raw]);
  const [readIds, setRead] = useState(getReadIds);
  useEffect(() => {
    function onStorage(e) {
      if (e.key === READ_KEY) setRead(getReadIds());
    }
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, []);
  const unread = useMemo(() => items.filter((n) => n && n.id && !readIds.has(n.id)).length, [items, readIds]);
  return { unread, total: items.length };
}

export default function NotificationPopup({ onClose, anchorRight = true }) {
  const { settings } = useSiteSettings();
  const raw = settings?.notifications;
  const items = (Array.isArray(raw) ? raw : []).slice().sort((a, b) => (b?.createdAt || 0) - (a?.createdAt || 0));

  useEffect(() => {
    // Mark everything as read once the user opens the popover.
    const ids = items.map((n) => n?.id).filter(Boolean);
    if (!ids.length) return;
    const set = getReadIds();
    let changed = false;
    for (const id of ids) {
      if (!set.has(id)) {
        set.add(id);
        changed = true;
      }
    }
    if (changed) setReadIds(set);
  }, [items]);

  return (
    <>
      <PopoverBackdrop onClose={onClose} />
      <div className={`absolute top-full mt-2 ${anchorRight ? 'right-0' : 'left-0'} w-80 max-w-[calc(100vw-2rem)] z-50 rounded-2xl bg-white dark:bg-gray-900 border border-gray-100 dark:border-gray-800 shadow-2xl overflow-hidden`}>
        <div className="px-5 pt-5 pb-3 border-b border-gray-100 dark:border-gray-800">
          <p className="text-[10px] font-bold uppercase tracking-[0.25em] text-gray-500 dark:text-gray-400">Global Transmissions</p>
          <p className="text-sm font-bold text-gray-900 dark:text-white mt-1">{items.length} update{items.length === 1 ? '' : 's'}</p>
        </div>

        {items.length === 0 ? (
          <div className="py-8 px-5 text-center">
            <div className="mx-auto w-10 h-10 rounded-full bg-gray-100 dark:bg-gray-800 flex items-center justify-center mb-2">
              <BellOff size={16} className="text-gray-400 dark:text-gray-500" />
            </div>
            <p className="text-xs font-bold uppercase tracking-[0.2em] text-gray-400 dark:text-gray-500">Clear Signal</p>
          </div>
        ) : (
          <div className="max-h-80 overflow-y-auto divide-y divide-gray-100 dark:divide-gray-800">
            {items.map((n, i) => {
              const key = n?.id || i;
              const dt = typeof n?.createdAt === 'number' ? new Date(n.createdAt) : null;
              return (
                <div key={key} className="px-5 py-3 hover:bg-gray-50 dark:hover:bg-gray-800/40 transition-colors">
                  <div className="flex items-start gap-2">
                    <Bell size={13} className="text-green-500 mt-0.5 flex-shrink-0" />
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-semibold text-gray-900 dark:text-white">{n?.title || 'Update'}</p>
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
