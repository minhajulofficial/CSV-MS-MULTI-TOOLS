import React, { useState } from 'react';
import { Copy, Trash2, ExternalLink, Check } from 'lucide-react';
import { getProvider } from '../../lib/providers.js';

function relativeTime(ms) {
  const d = Date.now() - ms;
  if (d < 60_000) return 'just now';
  if (d < 60 * 60_000) return `${Math.floor(d / 60_000)}m ago`;
  if (d < 24 * 60 * 60_000) return `${Math.floor(d / 3_600_000)}h ago`;
  return `${Math.floor(d / 86_400_000)}d ago`;
}

function hostOf(url) {
  try { return new URL(url).host.replace(/^www\./, ''); } catch { return ''; }
}

export default function PromptCard({ entry, onDelete }) {
  const [copied, setCopied] = useState(false);
  const provider = getProvider(entry.provider);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(entry.prompt || '');
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      // ignore — could fall back to execCommand but Chrome 114+ supports clipboard.writeText
    }
  };

  return (
    <article className="flex gap-3 px-3 py-3 hover:bg-zinc-900/40">
      <div className="flex-shrink-0">
        {entry.thumbnail ? (
          <img
            src={entry.thumbnail}
            alt=""
            className="h-14 w-14 rounded-md object-cover bg-zinc-800"
            onError={(e) => { e.currentTarget.style.opacity = '0.3'; }}
          />
        ) : (
          <div className="h-14 w-14 rounded-md bg-zinc-800" />
        )}
      </div>

      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-2 mb-1 text-[10px] uppercase tracking-wide text-zinc-500">
          <span>{provider?.name || entry.provider}</span>
          <span>·</span>
          <span>{relativeTime(entry.createdAt)}</span>
          {entry.sourceUrl && (
            <>
              <span>·</span>
              <a
                href={entry.sourceUrl}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-0.5 truncate hover:text-zinc-300"
                title={entry.sourceUrl}
              >
                {hostOf(entry.sourceUrl)}
                <ExternalLink size={9} />
              </a>
            </>
          )}
        </div>

        <p className="text-sm text-zinc-100 leading-snug whitespace-pre-wrap break-words">
          {entry.prompt}
        </p>

        <div className="mt-2 flex items-center gap-1">
          <button type="button" onClick={handleCopy} className="btn-ghost">
            {copied ? (
              <>
                <Check size={13} className="text-emerald-400" />
                Copied
              </>
            ) : (
              <>
                <Copy size={13} />
                Copy
              </>
            )}
          </button>
          <button type="button" onClick={onDelete} className="btn-danger" title="Remove from list">
            <Trash2 size={13} />
          </button>
        </div>
      </div>
    </article>
  );
}
