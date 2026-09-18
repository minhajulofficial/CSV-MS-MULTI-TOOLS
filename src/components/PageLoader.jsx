import React from 'react';

// THE single loading effect for the entire site — settings boot,
// lazy tool chunks, and inline Suspense fallbacks all render this,
// so every page and every tool shows the exact same loader.
//
// Brand mark + indeterminate progress bar. Pure CSS keyframes using
// GPU-friendly transforms only (see .loader-bar-fill in index.css),
// no spinners, no layout thrash.
//
// Variants:
//   - "full"   (default): fixed full-screen overlay
//   - "inline": compact centered block for in-content Suspense
export default function PageLoader({ variant = 'full', label }) {
  const mark = (
    <div className="flex items-center justify-center">
      <img src="/logo.png" alt="CSV Tree" className="h-10 w-auto object-contain dark:hidden" />
      <img src="/logo-white.png" alt="" aria-hidden="true" className="h-10 w-auto object-contain hidden dark:block" />
    </div>
  );
  const bar = (
    <div className="w-44 h-1 rounded-full bg-gray-200 dark:bg-gray-800 overflow-hidden" aria-hidden="true">
      <div className="h-full w-1/4 rounded-full bg-green-500 loader-bar-fill" />
    </div>
  );
  const caption = label ? (
    <p className="text-[10px] font-bold uppercase tracking-[0.25em] text-gray-400 dark:text-gray-500">{label}</p>
  ) : null;

  if (variant === 'inline') {
    return (
      <div className="flex flex-col items-center justify-center gap-3 py-14">
        {mark}
        {bar}
        {caption}
      </div>
    );
  }

  return (
    <div className="fixed inset-0 z-[100] flex flex-col items-center justify-center gap-4 bg-gray-50 dark:bg-[#0a1a0f]">
      {mark}
      {bar}
      {caption}
    </div>
  );
}
