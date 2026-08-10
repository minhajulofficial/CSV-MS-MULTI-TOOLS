// Asset Tracker - dense thumbnail card for the gallery grid.
// Thumbnail-dominant: 4/3 image tile, status overlays, downloads + delta,
// title, contributor, category chips, keywords, track/save/details actions.
import React from 'react';
import { Bookmark, Eye, TrendingUp, Trash2, Flame, Loader2 } from 'lucide-react';
import { placeholderThumb, statusFor } from '../../services/assetTracker';

function Badge({ children, cls }) {
  return (
    <span className={`inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-md text-[9px] font-bold uppercase tracking-wide ${cls}`}>
      {children}
    </span>
  );
}

export default function AssetCard({
  asset,
  tracked = false,
  saved = false,
  busy,
  onOpen,
  onTrack,
  onSave,
  onRemove,
}) {
  const perf = statusFor(asset);
  const thumb = asset.thumbUrl || placeholderThumb(asset);
  const isSample = asset.sample;

  const trendBadge =
    perf.trend === 'rising'
      ? { label: 'Rising', cls: 'bg-red-100 dark:bg-red-900/30 text-red-700 dark:text-red-300' }
      : perf.trend === 'climbing'
      ? { label: 'Climbing', cls: 'bg-emerald-100 dark:bg-emerald-900/30 text-emerald-700 dark:text-emerald-300' }
      : perf.trend === 'cooling'
      ? { label: 'Cooling', cls: 'bg-amber-100 dark:bg-amber-900/30 text-amber-700 dark:text-amber-300' }
      : perf.trend === 'declining'
      ? { label: 'Declining', cls: 'bg-blue-100 dark:bg-blue-900/30 text-blue-700 dark:text-blue-300' }
      : null;

  return (
    <article className="group rounded-2xl bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 overflow-hidden hover:border-green-400/60 hover:shadow-md transition-all">
      <div className="relative aspect-[4/3] bg-gray-100 dark:bg-gray-800 cursor-pointer" onClick={() => onOpen && onOpen(asset)}>
        <img src={thumb} alt={asset.title} loading="lazy" className="h-full w-full object-cover" />
        <span className="absolute inset-0 bg-gradient-to-t from-black/45 via-transparent to-transparent opacity-70" />

        <div className="absolute top-1.5 left-1.5 flex flex-wrap gap-1">
          {tracked && <Badge cls="bg-black/55 text-white"><Eye size={9} /> Tracked</Badge>}
          {saved && <Badge cls="bg-black/55 text-white"><Bookmark size={9} /> Saved</Badge>}
          {trendBadge && <Badge cls={trendBadge.cls}>{trendBadge.label}</Badge>}
          {isSample && <Badge cls="bg-gray-800/80 text-gray-200">Sample</Badge>}
          {asset.ai === 'ai' && <Badge cls="bg-violet-600/80 text-white">AI</Badge>}
        </div>

        <div className="absolute bottom-1.5 left-1.5 right-1.5 flex items-end justify-between gap-2">
          <div className="min-w-0">
            <p className="text-sm font-extrabold text-white leading-tight drop-shadow">{asset.title}</p>
            <p className="text-[9px] text-white/75 truncate">{asset.contributor}</p>
          </div>
          <div className="shrink-0 text-right">
            <p className="text-white font-extrabold text-xs drop-shadow tabular-nums">
              {perf.downloads.toLocaleString()}
            </p>
            <p className="text-[9px] text-white/70">downloads</p>
          </div>
        </div>
      </div>

      <div className="p-2.5">
        <div className="flex items-center justify-between gap-1.5">
          <div className="flex flex-wrap items-center gap-1">
            <span className="px-1.5 py-0.5 rounded bg-gray-100 dark:bg-gray-800 text-[9px] font-bold capitalize text-gray-600 dark:text-gray-300">
              {asset.contentType || 'photo'}
            </span>
            <span className="px-1.5 py-0.5 rounded bg-green-50 dark:bg-green-900/20 text-[9px] font-bold text-green-700 dark:text-green-300">
              {asset.category || 'General'}
            </span>
          </div>
          <span
            className={`inline-flex items-center gap-0.5 text-[9px] font-extrabold tabular-nums ${
              perf.growth >= 0 ? 'text-green-600 dark:text-green-400' : 'text-red-500'
            }`}
            title={`${perf.growth >= 0 ? '+' : ''}${perf.growth} vs previous snapshot`}
          >
            <TrendingUp size={10} className="rotate-90" />
            {perf.growth >= 0 ? '+' : ''}
            {perf.growth}
          </span>
        </div>

        {(asset.keywords || []).length > 0 && (
          <div className="mt-1.5 flex flex-wrap gap-1">
            {(asset.keywords || []).slice(0, 3).map((k) => (
              <span key={k} className="px-1.5 py-0.5 rounded bg-gray-50 dark:bg-gray-800 border border-gray-200 dark:border-gray-700 text-[9px] font-bold text-gray-500">
                {k}
              </span>
            ))}
            {(asset.keywords || []).length > 3 && (
              <span className="text-[9px] text-gray-400">+{(asset.keywords || []).length - 3}</span>
            )}
          </div>
        )}

        <div className="mt-2.5 flex items-center gap-1.5">
          <button
            onClick={() => onOpen && onOpen(asset)}
            className="flex-1 inline-flex items-center justify-center gap-1 px-2 py-1.5 rounded-lg bg-green-500 hover:bg-green-600 text-white text-[10px] font-bold transition-colors"
          >
            Details
          </button>
          {onTrack && (
            <button
              onClick={() => onTrack(asset)}
              disabled={busy}
              title={tracked ? 'Untrack' : 'Track downloads'}
              className={`inline-flex items-center gap-1 px-2 py-1.5 rounded-lg text-[10px] font-bold transition-colors ${
                tracked
                  ? 'bg-green-50 dark:bg-green-900/20 text-green-600'
                  : 'bg-gray-100 dark:bg-gray-800 text-gray-500 hover:text-green-600'
              } disabled:opacity-50`}
            >
              {busy ? <Loader2 size={11} className="animate-spin" /> : <Eye size={11} />}
            </button>
          )}
          {onSave && (
            <button
              onClick={() => onSave(asset)}
              disabled={busy}
              title={saved ? 'Unsave' : 'Save to collection'}
              className={`inline-flex items-center gap-1 px-2 py-1.5 rounded-lg text-[10px] font-bold transition-colors ${
                saved
                  ? 'bg-amber-50 dark:bg-amber-900/20 text-amber-600'
                  : 'bg-gray-100 dark:bg-gray-800 text-gray-500 hover:text-amber-600'
              } disabled:opacity-50`}
            >
              {busy ? <Loader2 size={11} className="animate-spin" /> : <Bookmark size={11} />}
            </button>
          )}
          {onRemove && (
            <button
              onClick={() => onRemove(asset)}
              disabled={busy}
              title="Remove this imported asset"
              className="inline-flex items-center gap-1 px-2 py-1.5 rounded-lg bg-gray-100 dark:bg-gray-800 text-gray-400 hover:text-red-500 transition-colors disabled:opacity-50"
            >
              <Trash2 size={11} />
            </button>
          )}
        </div>

        {asset.url && (
          <a
            href={asset.url}
            target="_blank"
            rel="noopener noreferrer"
            className="mt-1.5 inline-flex items-center gap-1 text-[9px] font-bold text-green-600 dark:text-green-400 hover:underline"
          >
            Open asset page <Flame size={9} />
          </a>
        )}
      </div>

      {isSample && (
        <p className="px-2.5 pb-2 text-[8px] text-gray-400 dark:text-gray-500 leading-snug">
          SAMPLE row — numbers are demo, not real marketplace figures.
        </p>
      )}
    </article>
  );
}