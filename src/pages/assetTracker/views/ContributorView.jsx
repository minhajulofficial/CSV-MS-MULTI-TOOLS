// Asset Tracker - Contributor research. Search a contributor name, see their
// assets in the tracked set, plus aggregate stats. No private-account access:
// everything comes from the public/observed dataset in the tracker.
import React, { useMemo, useState } from 'react';
import { User, Search, Users } from 'lucide-react';
import useAssetTracker from '../useAssetTracker';
import { statusFor } from '../../../services/assetTracker';
import { IntelCard, ProvenanceTag, EmptyState, NoteBanner } from '../../marketIntel/IntelUi';

export default function ContributorView({ name = '', onOpen }) {
  const tracker = useAssetTracker();
  const [q, setQ] = useState(name || '');

  const contributors = useMemo(() => {
    const map = new Map();
    tracker.assets.forEach((a) => {
      const key = (a.contributor || 'Unknown').trim();
      const cur = map.get(key) || { name: key, assets: [], total: 0 };
      cur.assets.push(a);
      cur.total += statusFor(a).downloads;
      map.set(key, cur);
    });
    return [...map.values()].sort((a, b) => b.assets.length - a.assets.length || b.total - a.total);
  }, [tracker.assets]);

  const active = q.trim().toLowerCase();
  const selected = contributors.find((c) => c.name.toLowerCase().includes(active));

  return (
    <div className="space-y-4">
      <IntelCard title="Contributor research" subtitle="Only public/observed rows in this tracker — no private account access" action={<ProvenanceTag source="computed" />}>
        <div className="relative max-w-md">
          <Search size={14} className="absolute top-1/2 left-3 -translate-y-1/2 text-gray-400" />
          <input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Search a contributor name…"
            className="w-full pl-9 pr-3 py-2.5 rounded-xl bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 text-xs focus:outline-none focus:ring-2 focus:ring-green-500/40"
          />
        </div>

        {!active ? (
          <div className="mt-3">
            <p className="text-[10px] font-bold uppercase tracking-wider text-gray-400 mb-2">Contributors in your set</p>
            <div className="flex flex-wrap gap-1.5">
              {contributors.slice(0, 12).map((c) => (
                <button
                  key={c.name}
                  onClick={() => setQ(c.name)}
                  className="px-2.5 py-1.5 rounded-full border border-gray-200 dark:border-gray-700 bg-gray-50 dark:bg-gray-800 text-[10px] font-bold text-gray-600 dark:text-gray-300 hover:border-green-400 hover:text-green-600 transition-colors"
                >
                  {c.name} · {c.assets.length}
                </button>
              ))}
            </div>
          </div>
        ) : selected ? (
          <div className="mt-3">
            <div className="flex flex-wrap items-center gap-2 mb-3">
              <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-green-50 dark:bg-green-900/20 text-green-700 dark:text-green-300 text-[11px] font-extrabold">
                <User size={12} /> {selected.name}
              </span>
              <span className="text-[10px] text-gray-400">
                {selected.assets.length} asset{selected.assets.length === 1 ? '' : 's'} · {selected.total.toLocaleString()} total downloads
              </span>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3">
              {selected.assets.map((a) => (
                <div key={a.id} className="rounded-xl overflow-hidden border border-gray-100 dark:border-gray-800 hover:border-green-400/60 transition-colors">
                  <button onClick={() => onOpen && onOpen(a)} className="w-full block">
                    <img
                      src={a.thumbUrl || undefined}
                      alt={a.title}
                      className="aspect-[4/3] w-full object-cover bg-gray-100 dark:bg-gray-800"
                    />
                  </button>
                  <div className="p-2">
                    <p className="text-[10px] font-extrabold leading-tight truncate">{a.title}</p>
                    <p className="text-[9px] text-gray-400 mt-0.5 tabular-nums">
                      {statusFor(a).downloads.toLocaleString()} downloads · {a.sample ? 'sample' : 'observed'}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          </div>
        ) : (
          <EmptyState icon={<Users size={20} />} title="Not in the tracked set" note="That contributor has no rows in the sample or imported dataset yet." />
        )}
      </IntelCard>

      {!active && (
        <NoteBanner tone="blue">
          Contributor research is limited to what this tracker holds: the sample set and your own imports. We never ask
          for or access private contributor accounts.
        </NoteBanner>
      )}
    </div>
  );
}