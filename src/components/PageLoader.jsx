import React from 'react';
import { Loader2 } from 'lucide-react';

// THE single loading effect for the entire site — settings boot,
// lazy pages and tool chunks, and inline Suspense fallbacks all
// render this, so landing and tools always show the exact same
// simple loader. Kept deliberately minimal (icon + text, no images)
// so it paints instantly and adds zero weight.
export default function PageLoader({ variant = 'full', label = 'Loading…' }) {
  const body = (
    <>
      <Loader2 size={22} className="animate-spin text-green-500" />
      <p className="text-[11px] font-bold uppercase tracking-[0.25em] text-gray-400 dark:text-gray-500">{label}</p>
    </>
  );

  if (variant === 'inline') {
    return (
      <div className="flex flex-col items-center justify-center gap-2.5 py-14">
        {body}
      </div>
    );
  }

  return (
    <div className="fixed inset-0 z-[100] flex flex-col items-center justify-center gap-2.5 bg-gray-50 dark:bg-[#0a1a0f]">
      {body}
    </div>
  );
}
