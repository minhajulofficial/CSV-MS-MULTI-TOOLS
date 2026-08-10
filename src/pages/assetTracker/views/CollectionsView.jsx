// Asset Tracker - Collections. The user's saved assets (at_saved), joined
// back to live rows. Remove or open from here.
import React, { useMemo } from 'react';
import { Bookmark, Trash2 } from 'lucide-react';
import useAssetTracker from '../useAssetTracker';
import { placeholderThumb, statusFor } from '../../../services/assetTracker';
import { IntelCard, EmptyState, NoteBanner } from '../../marketIntel/IntelUi';

export default function CollectionsView({ onOpen }) {
  const tracker = useAssetTracker();

  const items = useMemo(() => {
    return tracker.saved
      .map((s) => {
        const live = tracker.assets.find((a) => a.id === s.assetId);
        return live ? { saved: s, asset: live } : null;
      })
      .filter(Boolean);
  }, [tracker.saved, tracker.assets]);

  return (
    <div className="space-y-4">
      {!tracker.signInRequired ? (
        <IntelCard title="My collections" subtitle={tracker.saved.length + ' saved assets'} action={<span className="inline-flex items-center gap-1 text-[10px] font-bold text-gray-400"><Bookmark size={10} /> Saved</span>}>
          {items.length ? (
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3">
              {items.map(({ saved, asset }) => (
                <div key={asset.id} className="rounded-xl overflow-hidden border border-gray-100 dark:border-gray-800 hover:border-green-400/60 transition-colors group">
                  <button onClick={() => onOpen && onOpen(asset)} className="w-full block">
                    <img src={asset.thumbUrl || placeholderThumb(asset)} alt={asset.title} loading="lazy" className="aspect-[4/3] w-full object-cover" />
                  </button>
                  <div className="p-2">
                    <p className="text-[10px] font-extrabold leading-tight truncate">{asset.title}</p>
                    <p className="text-[9px] text-gray-400 mt-0.5 truncate">{asset.contributor} · {statusFor(asset).downloads.toLocaleString()} downloads</p>
                    <button
                      onClick={() => tracker.handleSave(asset)}
                      className="mt-1.5 inline-flex items-center gap-1 text-[9px] font-bold text-gray-400 hover:text-red-500 transition-colors"
                    >
                      <Trash2 size={10} /> Remove from collection
                    </button>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <EmptyState icon={<Bookmark size={20} />} title="Nothing saved yet" note="Use the bookmark action on any asset to save it here." />
          )}
        </IntelCard>
      ) : (
        <IntelCard>
          <EmptyState title="Sign in to use collections" note="Saved assets live in your own Firestore sub-collection." />
        </IntelCard>
      )}

      {!tracker.signInRequired && tracker.assets.some((a) => a.sample) && (
        <NoteBanner tone="amber">
          Sample rows included in this collection (identical to the gallery). Verify provenance on each asset before
          treating numbers as real.
        </NoteBanner>
      )}
    </div>
  );
}