import React from 'react';
import { MousePointerClick, ImageIcon } from 'lucide-react';

export default function EmptyState() {
  return (
    <div className="flex flex-col items-center justify-center px-6 py-10 text-center">
      <div className="mb-4 flex h-14 w-14 items-center justify-center rounded-full bg-gradient-to-br from-amber-400/20 to-orange-600/20 text-orange-400">
        <ImageIcon size={26} />
      </div>
      <h2 className="text-base font-semibold text-zinc-100">Ready when you are</h2>
      <p className="mt-2 max-w-xs text-sm leading-relaxed text-zinc-400">
        Right-click any image on the web and pick{' '}
        <span className="rounded bg-zinc-800/80 px-1.5 py-0.5 text-zinc-200 whitespace-nowrap">
          Generate prompt with CSV Tree
        </span>
        . The prompt lands here in a second or two.
      </p>
      <div className="mt-5 flex items-center gap-1.5 text-xs text-zinc-500">
        <MousePointerClick size={14} />
        Or enable the hover overlay in Settings.
      </div>
    </div>
  );
}
