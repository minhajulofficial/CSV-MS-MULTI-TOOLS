import React, { useEffect, useState } from 'react';
import { Megaphone, X } from 'lucide-react';
import { getAppSettings } from '../services/userService';

export default function AnnouncementBanner() {
  const [text, setText] = useState('');
  const [dismissed, setDismissed] = useState(false);

  useEffect(() => {
    let active = true;
    getAppSettings()
      .then((s) => {
        if (!active) return;
        const ann = (s.announcement || '').trim();
        if (ann && localStorage.getItem('csvtree_dismiss_ann') !== ann) {
          setText(ann);
        }
      })
      .catch(() => {});
    return () => { active = false; };
  }, []);

  if (!text || dismissed) return null;

  function dismiss() {
    localStorage.setItem('csvtree_dismiss_ann', text);
    setDismissed(true);
  }

  return (
    <div className="rounded-xl border border-green-200 dark:border-green-800 bg-green-50 dark:bg-green-900/20 px-4 py-2.5 flex items-center gap-2 mb-4">
      <Megaphone size={14} className="text-green-600 dark:text-green-400 flex-shrink-0" />
      <p className="text-xs text-green-700 dark:text-green-300 flex-1 leading-relaxed">{text}</p>
      <button onClick={dismiss} className="text-green-600 dark:text-green-400 hover:opacity-70 transition-opacity">
        <X size={13} />
      </button>
    </div>
  );
}
