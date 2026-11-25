// ImagePreviewCard — the ONE shared image-preview card for the tools
// where the user UPLOADS images (Upscaler, Metadata Generator).
//
// Visual language adopted from the Background Remover's grid card
// (rounded-2xl, soft shadow + hover lift, dark-mode aware, checkerboard
// for transparent results): that card was already modern, so it stays
// exactly as it is — this component copies its look, it does not
// replace it.
//
// Presentation only. Every behaviour (download, remove, select, retry,
// ZIP, refine, compare) stays owned by the calling tool; this card
// only renders what it is given and calls back through props.
//
// Props:
//   src, resultSrc — original + optional result image. When both are
//     present a small Original/Result toggle switches the displayed
//     image (before/after). Default view is the result.
//   title, name, caption — header line, filename, dims/size line.
//   status — 'ready' | 'working' | 'done' | 'failed' (badge top-left).
//   statusText — badge text override. progress — working text.
//   progressPct — 0-100 progress bar while working.
//   error — failure text under the media.
//   transparent — checkerboard background (PNG / cut-out results).
//   fit — 'contain' | 'cover'. aspect — 'square' | 'wide' | 'auto'.
//   loading, loadingLabel — external loading state (e.g. a thumbnail
//     still rendering) shows a skeleton instead of the image.
//   loadTimeoutMs — bound on the <img> spinner (default 10000): an
//     image that has not loaded within this long shows the error
//     state instead of spinning forever. A cached / data-URI / blob
//     image can complete before onLoad attaches, so the card also
//     checks img.complete directly (ref + effect, not onLoad alone).
//   emptyTitle, emptyHint — shown when there is no image at all.
//   fallback — node shown when there is no image (default: image icon).
//   directUrl — when the image cannot load in-page, the fallback offers
//     this direct link (same pattern the Upscaler already had).
//   onDownload, downloadLabel, onRemove, overlayActions, actions,
//   headerActions — buttons/slots. actions render in the footer row.
//   onSelect, selected — clickable card (list/grid use).
//   variant — 'card' (bordered card + caption + footer) or 'media'
//     (just the media box; the caller renders caption itself).
import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  Check,
  Download,
  ExternalLink,
  Image as ImageIcon,
  Loader2,
  X,
} from 'lucide-react';

const STATUS_BADGE = {
  ready: { text: 'Ready', cls: 'bg-gray-500/90 text-white' },
  working: { text: 'Working', cls: 'bg-blue-600/90 text-white' },
  done: { text: 'Done', cls: 'bg-green-600/90 text-white' },
  failed: { text: 'Failed', cls: 'bg-red-600/90 text-white' },
};

function formatDims(width, height) {
  if (!width || !height) return '';
  return `${width} × ${height} px`;
}

export default function ImagePreviewCard({
  src,
  resultSrc,
  alt = '',
  title,
  name,
  caption,
  width,
  height,
  status,
  statusText,
  progress,
  progressPct,
  error,
  transparent = false,
  fit = 'contain',
  aspect = 'auto',
  loading = false,
  loadingLabel = 'Loading…',
  // Bound on the <img> spinner: an image that has not loaded within
  // this long is treated as failed instead of spinning forever (see
  // the load-state effect below).
  loadTimeoutMs = 10000,
  emptyTitle = 'No image yet',
  emptyHint = '',
  fallback,
  directUrl,
  directLabel = 'Direct link',
  fallbackLinkLabel = 'Open the image',
  onDownload,
  downloadLabel = 'Download',
  onRemove,
  removeLabel = 'Remove',
  overlayActions,
  actions,
  headerActions,
  onSelect,
  selected = false,
  showStatusLine = true,
  variant = 'card',
  className = '',
}) {
  const [imgFailed, setImgFailed] = useState(false);
  const [imgLoaded, setImgLoaded] = useState(false);
  // Before/after: default to the result when one exists.
  const [view, setView] = useState('result');
  const hasBoth = Boolean(src && resultSrc && resultSrc !== src);
  const displaySrc = hasBoth ? (view === 'result' ? resultSrc : src) : (resultSrc || src || null);
  const imgRef = useRef(null);

  // An <img> whose load already finished (cached / data-URI / blob
  // URL) can complete BEFORE React attaches onLoad, so onLoad alone
  // would leave the spinner up forever (live 2026-11-25: a thumbnail
  // sat on a grey spinner for minutes and only rendered after the
  // image was upscaled). Check `complete` directly: a complete image
  // with a real width has loaded; a complete image with no width has
  // failed. Returns true when the load state is settled either way.
  const checkImgComplete = useCallback((el) => {
    const node = el || imgRef.current;
    if (!node || !node.complete) return false;
    if (node.naturalWidth > 0) setImgLoaded(true);
    else setImgFailed(true);
    return true;
  }, []);

  // A new image resets the load/error state (e.g. after Retry).
  // The reset runs AFTER render, so check the (possibly already
  // complete) image here — not only in onLoad — and arm a bounded
  // fallback: an image that still has not loaded after loadTimeoutMs
  // shows the error state (with the direct link when one exists)
  // instead of spinning forever. The timer is not armed while the
  // caller-owned `loading` skeleton is up (no <img> is rendered then).
  useEffect(() => {
    setImgFailed(false);
    setImgLoaded(false);
    if (loading) return undefined;
    checkImgComplete();
    const timer = setTimeout(() => {
      if (!checkImgComplete()) setImgFailed(true);
    }, loadTimeoutMs);
    return () => clearTimeout(timer);
  }, [displaySrc, loading, loadTimeoutMs, checkImgComplete]);

  const badge = status ? STATUS_BADGE[status] : null;
  const dims = formatDims(width, height);
  const captionLine = [caption, dims].filter(Boolean).join(' · ') || (caption || dims || '');
  const aspectCls = aspect === 'square' ? 'aspect-square' : aspect === 'wide' ? 'aspect-video' : '';
  const checkerCls = transparent
    ? 'bg-[repeating-conic-gradient(#e5e7eb_0%_25%,#fff_0%_50%)] bg-[length:16px_16px] dark:bg-[repeating-conic-gradient(#1f2937_0%_25%,#111827_0%_50%)]'
    : 'bg-gray-100 dark:bg-gray-800';

  // The media box must NEVER be wider than the card (live 2026-11-25:
  // the image stuck out of the card by ~28px on desktop, ~45px on
  // mobile). Root cause: `aspect-square` + `min-h-[240px]` — when the
  // card content is narrower than 240px, the min-height transfers
  // through the aspect ratio and Chrome sizes the box 240px WIDE
  // (the ratio derives the width from the forced height). A definite
  // `w-full` breaks that transfer: width stays 100% of the card and
  // the height is max(width, 240px). The <img> also gets min-w-0 /
  // min-h-0 so its automatic flex-item minimum can never force the
  // box bigger, and the card shell gets min-w-0 so a grid/flex parent
  // can never stretch it past its track.
  const media = (
    <div
      className={`relative ${aspectCls} ${checkerCls} overflow-hidden flex items-center justify-center w-full ${
        variant === 'media' ? 'rounded-xl border border-gray-200 dark:border-gray-700 h-full' : 'rounded-xl min-h-[240px]'
      }`}
    >
      {loading ? (
        <div className="w-full h-full min-h-[120px] flex flex-col items-center justify-center gap-1.5 text-gray-400 animate-pulse">
          <Loader2 size={18} className="animate-spin text-green-500" />
          <span className="text-[10px] font-bold">{loadingLabel}</span>
        </div>
      ) : !displaySrc || imgFailed ? (
        <div className="p-6 text-center">
          {fallback || (
            <>
              <ImageIcon size={24} className="mx-auto mb-2 text-gray-400" />
              <p className="text-xs font-bold text-gray-600 dark:text-gray-300">
                {imgFailed ? 'Preview could not be loaded in-page.' : emptyTitle}
              </p>
              {!imgFailed && emptyHint && (
                <p className="text-[11px] text-gray-500 dark:text-gray-400 mt-1 max-w-[260px] mx-auto">{emptyHint}</p>
              )}
            </>
          )}
          {directUrl && (
            <a
              href={directUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 mt-2 text-xs font-bold text-blue-600 dark:text-blue-400 underline"
            >
              <ExternalLink size={12} /> {fallbackLinkLabel}
            </a>
          )}
        </div>
      ) : (
        <>
          {!imgLoaded && (
            <div className="absolute inset-0 flex items-center justify-center text-gray-400 animate-pulse">
              <Loader2 size={20} className="animate-spin" />
            </div>
          )}
          <img
            ref={(el) => {
              imgRef.current = el;
              // Belt-and-braces for the already-complete case: the ref
              // callback runs on mount and on every commit (inline
              // callback), so a cached image resolves even if the
              // effect above has not re-run for it yet. Skipped once
              // loaded, so this can never loop.
              if (el && !imgLoaded) checkImgComplete(el);
            }}
            src={displaySrc}
            alt={alt || name || ''}
            onLoad={() => setImgLoaded(true)}
            onError={() => setImgFailed(true)}
            className={`${aspect === 'square' || fit === 'cover' ? 'w-full h-full' : 'max-h-[480px] w-auto max-w-full'} min-w-0 min-h-0 ${
              fit === 'cover' ? 'object-cover' : 'object-contain'
            } ${imgLoaded ? '' : 'opacity-0'}`}
          />
        </>
      )}

      {badge && !loading && (
        <span className={`absolute top-2 left-2 text-[9px] px-1.5 py-0.5 rounded font-bold uppercase tracking-wider ${badge.cls}`}>
          {status === 'working' ? <Loader2 size={9} className="inline animate-spin mr-0.5" /> : null}
          {statusText || badge.text}
        </span>
      )}
      {hasBoth && !loading && displaySrc && !imgFailed && (
        <span className={`absolute top-2 flex rounded-lg overflow-hidden border border-gray-200 dark:border-gray-700 shadow-sm ${overlayActions ? 'right-12' : 'right-2'}`}>
          {['original', 'result'].map((v) => (
            <button
              key={v}
              type="button"
              onClick={(e) => { e.stopPropagation(); setView(v); }}
              className={`px-2 py-1 text-[10px] font-bold capitalize ${
                view === v ? 'bg-gray-900 dark:bg-white text-white dark:text-gray-900' : 'bg-white/90 dark:bg-gray-900/90 text-gray-600 dark:text-gray-300'
              }`}
            >
              {v}
            </button>
          ))}
        </span>
      )}
      {overlayActions && (
        <span className="absolute top-2 right-2 flex gap-1">{overlayActions}</span>
      )}
      {status === 'working' && typeof progressPct === 'number' && (
        <span className="absolute inset-x-0 bottom-0 h-1 bg-gray-200 dark:bg-gray-700">
          <span className="block h-full bg-blue-500 transition-all" style={{ width: `${Math.max(0, Math.min(100, progressPct))}%` }} />
        </span>
      )}
    </div>
  );

  // Media-only: the caller owns caption/actions (Generator file rows).
  if (variant === 'media') {
    return (
      <div className={`relative min-w-0 ${className}`}>
        {media}
      </div>
    );
  }

  const showFooter = Boolean(onDownload || directUrl || actions || error || progress || captionLine || name);
  const hasHeader = Boolean(title || onRemove || headerActions);

  return (
    <div
      onClick={onSelect ? () => onSelect() : undefined}
      className={`rounded-2xl border bg-white dark:bg-gray-900/50 p-4 shadow-sm transition-all min-w-0 ${
        selected ? 'border-blue-500 ring-1 ring-blue-500' : 'border-gray-200 dark:border-gray-700'
      } ${onSelect ? 'cursor-pointer hover:shadow-md hover:-translate-y-0.5' : 'hover:shadow-md'} ${className}`}
    >
      {hasHeader && (
        <div className="flex items-center justify-between gap-2 mb-3">
          <p className="text-xs font-bold uppercase tracking-wider text-gray-500 dark:text-gray-400 truncate min-w-0">
            {title || name || 'Preview'}
          </p>
          <span className="flex items-center gap-1 shrink-0">
            {headerActions}
            {onRemove && (
              <button
                type="button"
                onClick={(e) => { e.stopPropagation(); onRemove(); }}
                className="inline-flex items-center gap-1 text-[11px] font-bold text-gray-500 hover:text-red-500"
                title={removeLabel}
              >
                <X size={12} /> {removeLabel}
              </button>
            )}
          </span>
        </div>
      )}

      {media}

      {captionLine && (
        <p className="text-[11px] text-gray-500 dark:text-gray-400 mt-3 truncate" title={captionLine}>
          {captionLine}
        </p>
      )}
      {name && !hasHeader && (
        <p className="text-xs font-bold truncate mt-1" title={name}>{name}</p>
      )}
      {showStatusLine && status === 'working' && progress && (
        <p className="text-[11px] text-blue-600 dark:text-blue-400 mt-1.5 flex items-center gap-1">
          <Loader2 size={11} className="animate-spin shrink-0" /> <span className="truncate">{progress}</span>
        </p>
      )}
      {showStatusLine && status === 'done' && (
        <p className="text-[11px] text-green-600 dark:text-green-400 mt-1.5 flex items-center gap-1">
          <Check size={11} className="shrink-0" /> Done
        </p>
      )}
      {status === 'failed' && error && (
        <p className="text-[11px] text-red-600 dark:text-red-400 mt-1.5">{error}</p>
      )}

      {showFooter && (onDownload || directUrl || actions) && (
        <div className="flex flex-wrap gap-2 mt-4">
          {onDownload && (
            <button
              type="button"
              onClick={(e) => { e.stopPropagation(); onDownload(); }}
              className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold uppercase tracking-wider"
            >
              <Download size={13} /> {downloadLabel}
            </button>
          )}
          {directUrl && (
            <a
              href={directUrl}
              target="_blank"
              rel="noopener noreferrer"
              onClick={(e) => e.stopPropagation()}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl border border-gray-300 dark:border-gray-700 text-xs font-bold"
            >
              <ExternalLink size={12} /> {directLabel}
            </a>
          )}
          {actions}
        </div>
      )}
      {showStatusLine && status === 'failed' && !error && (
        <p className="text-[11px] text-red-600 dark:text-red-400 mt-1.5 flex items-center gap-1">
          <AlertCircle size={11} className="shrink-0" /> Failed
        </p>
      )}
    </div>
  );
}
