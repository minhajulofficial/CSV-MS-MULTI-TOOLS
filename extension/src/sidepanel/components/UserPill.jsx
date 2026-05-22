import React, { useState } from 'react';
import { Coins, User as UserIcon } from 'lucide-react';

/**
 * Avatar + display-name + credits chip shown in the side panel header
 * when a csvtree.pro.bd account is signed in. Photo URL may be blank
 * (email/password signups) — we fall back to the initials.
 */
export default function UserPill({ userDoc, onClick }) {
  const [photoErrored, setPhotoErrored] = useState(false);
  if (!userDoc) return null;

  const name = userDoc.displayName || userDoc.email || 'Account';
  const initials = (name.match(/[a-zA-Z0-9]/g) || ['?']).slice(0, 2).join('').toUpperCase();
  const credits = Number(userDoc.credits) || 0;
  const lowCredits = credits <= 5;
  const showPhoto = !!userDoc.photoURL && !photoErrored;

  return (
    <button
      type="button"
      onClick={onClick}
      title={`${name} · ${credits} credits`}
      className="group flex items-center gap-1.5 rounded-full border border-zinc-800 bg-zinc-900/60 px-1 py-0.5 hover:border-amber-500/40 hover:bg-zinc-900 transition-colors"
    >
      <span className="relative inline-flex h-6 w-6 items-center justify-center rounded-full bg-gradient-to-br from-amber-400 to-orange-600 text-[10px] font-bold text-zinc-900 overflow-hidden">
        {showPhoto ? (
          <img
            src={userDoc.photoURL}
            alt=""
            referrerPolicy="no-referrer"
            onError={() => setPhotoErrored(true)}
            className="h-full w-full object-cover"
          />
        ) : initials || <UserIcon size={11} />}
      </span>
      <span
        className={`flex items-center gap-1 rounded-full px-1.5 py-0.5 text-[10px] font-semibold ${
          lowCredits
            ? 'bg-rose-500/15 text-rose-300'
            : 'bg-emerald-500/10 text-emerald-300'
        }`}
      >
        <Coins size={10} /> {credits}
      </span>
    </button>
  );
}
