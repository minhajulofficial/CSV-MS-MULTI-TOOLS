import React from 'react';
import { Loader2, ImageIcon } from 'lucide-react';

function hostOf(url) {
  try { return new URL(url).host.replace(/^www\./, ''); } catch { return ''; }
}

function shortName(url) {
  if (!url) return 'pasted image';
  try {
    const u = new URL(url);
    const last = (u.pathname.split('/').pop() || '').split('?')[0];
    return last || u.host;
  } catch {
    return url;
  }
}

/**
 * Renders one in-flight generation job at the top of the list. Removed
 * automatically when the SW broadcasts PROMPT_GENERATED or PROMPT_FAILED
 * for the same jobId.
 */
export default function PendingRow({ job }) {
  return (
    <article className="flex gap-3 px-3 py-3 bg-amber-500/5 border-b border-amber-500/20">
      <div className="flex-shrink-0">
        <div className="h-14 w-14 rounded-md bg-zinc-800 flex items-center justify-center text-zinc-600">
          <ImageIcon size={20} />
        </div>
      </div>
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-2 mb-1 text-[10px] uppercase tracking-wide text-amber-300">
          <Loader2 size={12} className="animate-spin" />
          <span>Generating prompt</span>
          {job.sourceUrl && (
            <>
              <span>·</span>
              <span className="truncate">{hostOf(job.sourceUrl)}</span>
            </>
          )}
        </div>
        <p className="text-xs text-zinc-400 leading-snug truncate">
          {shortName(job.imageUrl)}
        </p>
      </div>
    </article>
  );
}
