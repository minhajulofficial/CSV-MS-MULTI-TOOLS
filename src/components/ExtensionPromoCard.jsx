// Compact promo card that surfaces a published extension on tool pages
// (so users can discover and download it without leaving the workbench).
//
// Selection rules:
//   1. If `extension` is passed explicitly, render it. (Used by admin
//      previews where the caller already has the data.)
//   2. If `tool` is set (e.g. 'img2prompt'), pick the first published
//      extension whose `promoOn<Tool>` flag is true — admins toggle
//      this flag from the Extensions tab to control which extension
//      surfaces on which tool. Returns nothing when no extension is
//      flagged for that tool.
//   3. Otherwise pick the highest-priority published extension overall
//      (featured first, then most recently updated).
//
// Renders nothing while loading or when no extension matches, so
// callers can drop it anywhere without worrying about reserved space.

import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Puzzle, Download, Star, ExternalLink } from 'lucide-react';
import {
  listPublishedExtensions,
  incrementDownloadCount,
  formatExtSize,
} from '../services/extensionsService';

// Map a `tool` prop to the corresponding promo-flag field on the
// extension document. Keep in sync with the admin form toggle labels.
const PROMO_FLAG_BY_TOOL = {
  img2prompt: 'promoOnImg2Prompt',
};

export default function ExtensionPromoCard({
  extension: extOverride,
  variant = 'sidebar',
  tool,
  className = '',
}) {
  const [ext, setExt] = useState(extOverride || null);
  const [loaded, setLoaded] = useState(!!extOverride);

  useEffect(() => {
    if (extOverride) {
      setExt(extOverride);
      setLoaded(true);
      return undefined;
    }
    let alive = true;
    (async () => {
      try {
        const list = await listPublishedExtensions();
        if (!alive) return;
        const flag = PROMO_FLAG_BY_TOOL[tool];
        if (flag) {
          // Tool-scoped pick: only show an extension the admin
          // explicitly opted into for this tool. listPublishedExtensions
          // already sorts featured-first then by updatedAt desc.
          setExt(list.find((e) => e[flag]) || null);
        } else {
          setExt(list[0] || null);
        }
      } catch {
        if (alive) setExt(null);
      }
      if (alive) setLoaded(true);
    })();
    return () => {
      alive = false;
    };
  }, [extOverride, tool]);

  if (!loaded || !ext) return null;

  return variant === 'inline' ? (
    <InlinePromo ext={ext} className={className} />
  ) : (
    <SidebarPromo ext={ext} className={className} />
  );
}

// Compact card used inside the GeneratorControls sidebar — narrow
// column, so the layout is icon + name on row 1, short description
// below, then a download button + "Details" link side by side.
function SidebarPromo({ ext, className }) {
  return (
    <div
      className={`rounded-2xl border border-amber-200 dark:border-amber-800/60 bg-gradient-to-br from-amber-50 via-orange-50 to-amber-50 dark:from-amber-950/40 dark:via-orange-950/30 dark:to-amber-950/40 p-3 shadow-sm ${className}`}
    >
      <div className="flex items-center gap-1.5 mb-2">
        <span className="inline-flex items-center gap-1 text-[9px] font-bold uppercase tracking-wider text-amber-700 dark:text-amber-300">
          <Puzzle size={10} /> Chrome extension
        </span>
        {ext.featured && (
          <span className="inline-flex items-center gap-0.5 text-[9px] font-bold uppercase tracking-wider px-1 py-0.5 rounded bg-amber-200/70 dark:bg-amber-900/60 text-amber-800 dark:text-amber-200">
            <Star size={8} className="fill-current" /> Featured
          </span>
        )}
      </div>

      <div className="flex items-start gap-2 mb-2">
        <div className="w-9 h-9 rounded-lg bg-white dark:bg-gray-900 border border-amber-100 dark:border-amber-900/60 overflow-hidden shrink-0 flex items-center justify-center">
          {ext.iconUrl ? (
            // eslint-disable-next-line jsx-a11y/img-redundant-alt
            <img
              src={ext.iconUrl}
              alt={`${ext.name} icon`}
              className="w-full h-full object-contain"
              onError={(e) => {
                e.currentTarget.style.display = 'none';
              }}
            />
          ) : (
            <Puzzle size={16} className="text-amber-500" />
          )}
        </div>
        <div className="min-w-0 flex-1">
          <p className="text-xs font-extrabold text-gray-900 dark:text-gray-100 leading-tight line-clamp-2">
            {ext.name}
          </p>
          <p className="text-[10px] text-gray-500 dark:text-gray-400 leading-tight mt-0.5">
            v{ext.version || '1.0.0'}
            {ext.fileSize ? ` · ${formatExtSize(ext.fileSize)}` : ''}
          </p>
        </div>
      </div>

      {(ext.shortDescription || ext.description) && (
        <p className="text-[11px] text-gray-700 dark:text-gray-300 leading-relaxed line-clamp-3 mb-2.5">
          {ext.shortDescription || ext.description}
        </p>
      )}

      <div className="flex items-center gap-1.5">
        {ext.downloadUrl ? (
          <a
            href={ext.downloadUrl}
            download={ext.fileName || `${ext.id}.zip`}
            onClick={() => incrementDownloadCount(ext.id).catch(() => {})}
            className="flex-1 inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-gradient-to-r from-amber-500 to-orange-500 hover:from-amber-600 hover:to-orange-600 text-white text-[10.5px] font-extrabold uppercase tracking-wider transition-colors shadow-sm"
          >
            <Download size={11} /> Download
          </a>
        ) : null}
        <Link
          to={`/extensions/${ext.id}`}
          className="inline-flex items-center justify-center gap-1 px-2.5 py-1.5 rounded-lg bg-white dark:bg-gray-900 border border-amber-200 dark:border-amber-900/60 text-amber-700 dark:text-amber-300 text-[10.5px] font-bold uppercase tracking-wider hover:bg-amber-50 dark:hover:bg-amber-900/20 transition-colors"
          title="Open details + install guide"
        >
          Details <ExternalLink size={10} />
        </Link>
      </div>
    </div>
  );
}

// Wider banner-style card. Suited to admin previews / horizontal
// layouts where the description has room to breathe.
function InlinePromo({ ext, className }) {
  return (
    <div
      className={`rounded-2xl border border-amber-200 dark:border-amber-800/60 bg-gradient-to-br from-amber-50 via-orange-50 to-amber-50 dark:from-amber-950/40 dark:via-orange-950/30 dark:to-amber-950/40 p-4 ${className}`}
    >
      <div className="flex items-start gap-3">
        <div className="w-12 h-12 rounded-xl bg-white dark:bg-gray-900 border border-amber-100 dark:border-amber-900/60 overflow-hidden shrink-0 flex items-center justify-center">
          {ext.iconUrl ? (
            // eslint-disable-next-line jsx-a11y/img-redundant-alt
            <img
              src={ext.iconUrl}
              alt={`${ext.name} icon`}
              className="w-full h-full object-contain"
              onError={(e) => {
                e.currentTarget.style.display = 'none';
              }}
            />
          ) : (
            <Puzzle size={20} className="text-amber-500" />
          )}
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-1.5 flex-wrap mb-1">
            <span className="inline-flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider text-amber-700 dark:text-amber-300">
              <Puzzle size={11} /> Chrome extension
            </span>
            {ext.featured && (
              <span className="inline-flex items-center gap-0.5 text-[10px] font-bold uppercase tracking-wider px-1.5 py-0.5 rounded bg-amber-200/70 dark:bg-amber-900/60 text-amber-800 dark:text-amber-200">
                <Star size={9} className="fill-current" /> Featured
              </span>
            )}
            <span className="text-[10px] text-gray-500 dark:text-gray-400">
              v{ext.version || '1.0.0'}
              {ext.fileSize ? ` · ${formatExtSize(ext.fileSize)}` : ''}
            </span>
          </div>
          <p className="text-sm font-extrabold text-gray-900 dark:text-gray-100 leading-tight">
            {ext.name}
          </p>
          {(ext.shortDescription || ext.description) && (
            <p className="text-xs text-gray-600 dark:text-gray-300 leading-relaxed line-clamp-2 mt-1">
              {ext.shortDescription || ext.description}
            </p>
          )}
        </div>
        <div className="hidden sm:flex flex-col items-end gap-1.5 shrink-0">
          {ext.downloadUrl && (
            <a
              href={ext.downloadUrl}
              download={ext.fileName || `${ext.id}.zip`}
              onClick={() => incrementDownloadCount(ext.id).catch(() => {})}
              className="inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg bg-gradient-to-r from-amber-500 to-orange-500 hover:from-amber-600 hover:to-orange-600 text-white text-[11px] font-extrabold uppercase tracking-wider transition-colors shadow-sm"
            >
              <Download size={12} /> Download
            </a>
          )}
          <Link
            to={`/extensions/${ext.id}`}
            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-white dark:bg-gray-900 border border-amber-200 dark:border-amber-900/60 text-amber-700 dark:text-amber-300 text-[11px] font-bold uppercase tracking-wider hover:bg-amber-50 dark:hover:bg-amber-900/20 transition-colors"
          >
            Details <ExternalLink size={11} />
          </Link>
        </div>
      </div>

      <div className="sm:hidden mt-3 flex items-center gap-1.5">
        {ext.downloadUrl && (
          <a
            href={ext.downloadUrl}
            download={ext.fileName || `${ext.id}.zip`}
            onClick={() => incrementDownloadCount(ext.id).catch(() => {})}
            className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg bg-gradient-to-r from-amber-500 to-orange-500 hover:from-amber-600 hover:to-orange-600 text-white text-[11px] font-extrabold uppercase tracking-wider transition-colors shadow-sm"
          >
            <Download size={12} /> Download
          </a>
        )}
        <Link
          to={`/extensions/${ext.id}`}
          className="inline-flex items-center justify-center gap-1 px-3 py-1.5 rounded-lg bg-white dark:bg-gray-900 border border-amber-200 dark:border-amber-900/60 text-amber-700 dark:text-amber-300 text-[11px] font-bold uppercase tracking-wider hover:bg-amber-50 dark:hover:bg-amber-900/20 transition-colors"
        >
          Details <ExternalLink size={11} />
        </Link>
      </div>
    </div>
  );
}
