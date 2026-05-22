import React from 'react';
import { Crosshair, CircleDot } from 'lucide-react';

/**
 * Big pill button in the side-panel header. ON = "Capturing" with a
 * pulsing dot; OFF = "Start Capture". Toggling the underlying
 * settings.captureMode is handled by the parent — this component is
 * purely presentational.
 */
export default function CaptureToggle({ enabled, onToggle }) {
  return (
    <button
      type="button"
      onClick={() => onToggle(!enabled)}
      className={[
        'inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold transition',
        enabled
          ? 'bg-gradient-to-r from-amber-400 to-orange-600 text-zinc-900 shadow-[0_0_16px_rgba(251,146,60,0.35)] hover:from-amber-300 hover:to-orange-500'
          : 'border border-zinc-700 bg-zinc-900 text-zinc-300 hover:border-orange-500 hover:text-orange-300',
      ].join(' ')}
      title={
        enabled
          ? 'Capture mode is ON. Click any image on any tab to add it. Click here to stop.'
          : 'Click here, then click any image on the web to capture and generate a prompt.'
      }
      aria-pressed={enabled}
    >
      {enabled ? (
        <>
          <CircleDot size={13} className="animate-pulse" />
          Capturing
        </>
      ) : (
        <>
          <Crosshair size={13} />
          Start Capture
        </>
      )}
    </button>
  );
}
