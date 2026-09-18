// Public extensions catalog. Anyone (logged-in or anonymous) can view
// the grid; admins can manage entries from /admin → Extensions tab.

import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Puzzle, Download, Star, Loader2, Tag } from 'lucide-react';
import PageLayout from '../components/PageLayout';
import SiteMeta from '../components/SiteMeta';
import { listPublishedExtensions, formatExtSize } from '../services/extensionsService';

export default function Extensions() {
  const [exts, setExts] = useState(null);
  const [err, setErr] = useState('');

  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const list = await listPublishedExtensions();
        if (alive) setExts(list);
      } catch (e) {
        if (alive) setErr(e?.message || 'Failed to load extensions.');
      }
    })();
    return () => {
      alive = false;
    };
  }, []);

  return (
    <PageLayout maxWidth="max-w-6xl">
      <SiteMeta
        title="Extensions — Browser tools for microstock contributors | CSV Tree"
        description="Chrome extensions for microstock contributors. Batch upload, auto-download, prompt automation and more."
        keywords={['chrome extensions for contributors', 'microstock chrome extension', 'ai metadata extension', 'bulk upload extension', 'photoroom extension']}
      />

      <div className="mb-8">
        <div className="flex items-center gap-3 mb-2">
          <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-green-400 to-emerald-600 text-white flex items-center justify-center shadow-md">
            <Puzzle size={18} />
          </div>
          <h1 className="text-2xl font-extrabold tracking-tight">Extensions</h1>
        </div>
        <p className="text-sm text-gray-500 dark:text-gray-400 max-w-2xl">
          Browser extensions for microstock contributors. Download the .zip, side-load
          into Chrome (Developer mode), and supercharge your workflow.
        </p>
      </div>

      {err && (
        <div className="mb-6 px-4 py-3 rounded-lg bg-red-50 dark:bg-red-900/20 text-red-700 dark:text-red-300 text-sm">
          {err}
        </div>
      )}

      {!exts && !err && (
        <div className="py-20 flex items-center justify-center text-gray-400 dark:text-gray-500 text-sm">
          <Loader2 size={18} className="animate-spin mr-2" />
          Loading extensions…
        </div>
      )}

      {exts && exts.length === 0 && !err && (
        <div className="py-20 text-center text-gray-500 dark:text-gray-400">
          <Puzzle size={36} className="mx-auto mb-3 opacity-50" />
          <p className="text-sm">No extensions yet. Check back soon.</p>
        </div>
      )}

      {exts && exts.length > 0 && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
          {exts.map((ext) => (
            <ExtensionCard key={ext.id} ext={ext} />
          ))}
        </div>
      )}
    </PageLayout>
  );
}

function ExtensionCard({ ext }) {
  const targets = Array.isArray(ext.targetSites) ? ext.targetSites : [];
  return (
    <Link
      to={`/extensions/${ext.id}`}
      className="group block bg-white dark:bg-gray-900 border border-gray-100 dark:border-gray-800 rounded-2xl p-5 hover:shadow-lg hover:border-green-200 dark:hover:border-green-900 transition-all"
    >
      <div className="flex items-start gap-3 mb-3">
        <div className="w-12 h-12 rounded-xl bg-gray-100 dark:bg-gray-800 overflow-hidden shrink-0 flex items-center justify-center">
          {ext.iconUrl ? (
            <img
              src={ext.iconUrl}
              alt={`${ext.name} icon`}
              className="w-full h-full object-contain"
              onError={(e) => {
                // Fallback to puzzle icon if image fails to load.
                e.currentTarget.style.display = 'none';
              }}
            />
          ) : (
            <Puzzle size={20} className="text-gray-400" />
          )}
        </div>
        <div className="flex-1 min-w-0">
          <h3 className="text-sm font-bold text-gray-900 dark:text-white truncate group-hover:text-green-600 dark:group-hover:text-green-400 transition-colors">
            {ext.name}
          </h3>
          <p className="text-[11px] text-gray-400 dark:text-gray-500 mt-0.5">
            v{ext.version || '1.0.0'}
          </p>
        </div>
        {ext.featured && (
          <span className="shrink-0 inline-flex items-center gap-1 text-[9px] font-bold uppercase tracking-wider px-1.5 py-0.5 rounded bg-amber-100 dark:bg-amber-900/30 text-amber-700 dark:text-amber-300">
            <Star size={9} className="fill-current" /> Featured
          </span>
        )}
      </div>

      <p className="text-xs text-gray-600 dark:text-gray-400 leading-relaxed mb-3 line-clamp-3 min-h-[3rem]">
        {ext.shortDescription || ext.description || ''}
      </p>

      <div className="flex items-center justify-between text-[10px] text-gray-400 dark:text-gray-500">
        <div className="flex items-center gap-2 flex-wrap">
          {ext.category && (
            <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-gray-100 dark:bg-gray-800">
              <Tag size={8} /> {ext.category}
            </span>
          )}
          {targets.slice(0, 2).map((t) => (
            <span
              key={t}
              className="px-1.5 py-0.5 rounded bg-green-50 dark:bg-green-900/20 text-green-700 dark:text-green-400"
            >
              {t}
            </span>
          ))}
        </div>
        <span className="inline-flex items-center gap-1">
          <Download size={10} />
          {ext.fileSize ? formatExtSize(ext.fileSize) : 'Download'}
        </span>
      </div>
    </Link>
  );
}
