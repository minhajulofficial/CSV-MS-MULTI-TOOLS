import React from 'react';
import { MousePointerClick, ImageIcon, Crosshair } from 'lucide-react';
import DropTarget from './DropTarget.jsx';

export default function EmptyState({ captureMode, onError }) {
  return (
    <div className="flex flex-col px-5 py-6">
      <div className="flex flex-col items-center text-center">
        <div className="mb-4 flex h-14 w-14 items-center justify-center rounded-full bg-gradient-to-br from-amber-400/20 to-orange-600/20 text-orange-400">
          <ImageIcon size={26} />
        </div>
        <h2 className="text-base font-semibold text-zinc-100">Ready when you are</h2>
        {captureMode ? (
          <p className="mt-2 max-w-xs text-sm leading-relaxed text-zinc-400">
            Capture mode is on. Open any tab and{' '}
            <span className="rounded bg-zinc-800/80 px-1.5 py-0.5 text-zinc-200 whitespace-nowrap">
              click any image
            </span>{' '}
            to add it. Prompts collect here — export everything as a single{' '}
            <code className="text-orange-300">.txt</code> when you're done.
          </p>
        ) : (
          <p className="mt-2 max-w-xs text-sm leading-relaxed text-zinc-400">
            Hit{' '}
            <span className="inline-flex items-center gap-1 rounded bg-zinc-800/80 px-1.5 py-0.5 text-zinc-200">
              <Crosshair size={11} />
              Start Capture
            </span>{' '}
            up top, then click any image on any tab. The prompt lands here in a second or two.
          </p>
        )}
        <div className="mt-4 flex items-center gap-1.5 text-[11px] text-zinc-500">
          <MousePointerClick size={12} />
          Right-clicking still works as a fallback.
        </div>
      </div>

      <DropTarget onError={onError} />
    </div>
  );
}
