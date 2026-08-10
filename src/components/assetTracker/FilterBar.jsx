// Asset Tracker - filter bar: search + faceted filters + sort.
// Facets only appear when the loaded data actually has that dimension
// (e.g. orientation/color only when imported rows carry them) so the UI
// never implies data that isn't there.
import React from 'react';
import { Search, SlidersHorizontal, X } from 'lucide-react';

const CONTENT_TYPES = ['photo', 'vector', 'video', '3d', 'template'];
const TREND_FILTERS = ['rising', 'climbing', 'cooling', 'declining'];
const AI_FILTERS = ['ai', 'non-ai'];

export default function FilterBar({ filters, setFilters, resultCount }) {
  const set = (patch) => setFilters((f) => ({ ...f, ...patch }));

  const toggle = (key, val) => {
    const arr = filters[key] || [];
    set({ [key]: arr.includes(val) ? arr.filter((v) => v !== val) : [...arr, val] });
  };

  const active = Object.values(filters).filter((v) => Array.isArray(v) && v.length).length +
    (filters.category ? 1 : 0) + (filters.sort !== 'default' ? 1 : 0);

  const hasFilter = active > 0;

  return (
    <div className="space-y-2.5">
      <div className="flex items-center gap-2">
        <div className="relative flex-1 min-w-0">
          <Search size={14} className="absolute top-1/2 left-3 -translate-y-1/2 text-gray-400" />
          <input
            value={filters.q || ''}
            onChange={(e) => set({ q: e.target.value })}
            placeholder="Search asset ID, title, contributor, keyword or URL…"
            className="w-full pl-9 pr-3 py-2.5 rounded-xl bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 text-xs focus:outline-none focus:ring-2 focus:ring-green-500/40"
          />
        </div>
        <select
          value={filters.sort || 'default'}
          onChange={(e) => set({ sort: e.target.value })}
          className="px-3 py-2.5 rounded-xl bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 text-[11px] font-bold text-gray-600 dark:text-gray-300 focus:outline-none"
        >
          <option value="default">Relevance</option>
          <option value="downloads">Most downloaded</option>
          <option value="growth">Top growth</option>
          <option value="velocity">Top velocity</option>
          <option value="recent">Recently added</option>
          <option value="title">Title A–Z</option>
        </select>
      </div>

      <div className="flex flex-wrap items-center gap-1.5 text-[10px]">
        <span className="inline-flex items-center gap-1 font-bold text-gray-400 dark:text-gray-500 uppercase tracking-wider">
          <SlidersHorizontal size={11} /> Filters
        </span>

        <label className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-gray-50 dark:bg-gray-800 border border-gray-200 dark:border-gray-700 font-bold text-gray-500">
          <input type="checkbox" checked={(filters.ai || []).includes('ai')} onChange={() => toggle('ai', 'ai')} className="accent-green-500" />
          AI
        </label>
        <label className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-gray-50 dark:bg-gray-800 border border-gray-200 dark:border-gray-700 font-bold text-gray-500">
          <input type="checkbox" checked={(filters.ai || []).includes('non-ai')} onChange={() => toggle('ai', 'non-ai')} className="accent-green-500" />
          Human-made
        </label>

        {CONTENT_TYPES.map((ct) => (
          <button
            key={ct}
            onClick={() => toggle('contentType', ct)}
            className={`px-2 py-1 rounded-lg border font-bold capitalize transition-colors ${
              (filters.contentType || []).includes(ct)
                ? 'bg-green-50 dark:bg-green-900/20 text-green-600 border-green-300 dark:border-green-800'
                : 'bg-gray-50 dark:bg-gray-800 border-gray-200 dark:border-gray-700 text-gray-500'
            }`}
          >
            {ct}
          </button>
        ))}

        {hasFilter && (
          <>
            <span className="text-gray-300 dark:text-gray-600">|</span>
            <select
              value={filters.category || ''}
              onChange={(e) => set({ category: e.target.value })}
              className="px-2 py-1 rounded-lg border border-gray-200 dark:border-gray-700 bg-gray-50 dark:bg-gray-800 text-[10px] font-bold text-gray-500"
            >
              <option value="">All categories</option>
              {['Healthcare', 'Technology', 'Food & Drink', 'Finance', 'Education', 'Business', 'Fashion', 'Wellness', 'Uncategorized'].map((c) => (
                <option key={c} value={c}>{c}</option>
              ))}
            </select>
            <select
              value={filters.trend || ''}
              onChange={(e) => set({ trend: e.target.value })}
              className="px-2 py-1 rounded-lg border border-gray-200 dark:border-gray-700 bg-gray-50 dark:bg-gray-800 text-[10px] font-bold text-gray-500"
            >
              <option value="">Any momentum</option>
              {TREND_FILTERS.map((t) => (
                <option key={t} value={t}>{t.replace(/^\w/, (c) => c.toUpperCase())}</option>
              ))}
            </select>
            <select
              value={filters.downloads || ''}
              onChange={(e) => set({ downloads: e.target.value })}
              className="px-2 py-1 rounded-lg border border-gray-200 dark:border-gray-700 bg-gray-50 dark:bg-gray-800 text-[10px] font-bold text-gray-500"
            >
              <option value="">Any downloads</option>
              <option value="bucket1">0 – 250</option>
              <option value="bucket2">250 – 500</option>
              <option value="bucket3">500 – 750</option>
              <option value="bucket4">750+</option>
            </select>
            <button
              onClick={() =>
                setFilters({ q: '', sort: 'default', category: '', trend: '', downloads: '', contentType: [], ai: [] })
              }
              className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-gray-100 dark:bg-gray-800 text-gray-500 hover:text-red-500 font-bold"
            >
              <X size={11} /> Clear ({active})
            </button>
          </>
        )}
      </div>

      <p className="text-[10px] text-gray-400 dark:text-gray-500">
        <b className={resultCount > 0 ? 'text-gray-600 dark:text-gray-300' : ''}>{resultCount}</b> asset{resultCount === 1 ? '' : 's'} matched
      </p>
    </div>
  );
}