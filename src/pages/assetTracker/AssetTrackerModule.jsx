// Asset Tracker - module host. A third tab inside Microstock Analyzer
// ("Analyzer | Market Intelligence | Asset Tracker").
//
//   Gallery | Leaderboards | Contributor | Collections
//
// Asset detail navigates via the #asset-<id> hash so any page in the app
// can deep-link into a specific asset (approximating the intended
// /microstock-analyze/assets/[id] route without app-router surgery).
import React, { Suspense, lazy, useEffect, useState } from 'react';
import { LayoutGrid, Trophy, Users, Bookmark, ArrowLeft } from 'lucide-react';
import { useSiteSettings } from '../../contexts/SettingsContext';
import { assetTrackerConfig } from '../../services/assetTracker';
import { LoadingBlock } from '../marketIntel/IntelUi';

const AssetsGalleryView = lazy(() => import('./views/AssetsGalleryView'));
const AssetDetailView = lazy(() => import('./views/AssetDetailView'));
const LeaderboardsView = lazy(() => import('./views/LeaderboardsView'));
const ContributorView = lazy(() => import('./views/ContributorView'));
const CollectionsView = lazy(() => import('./views/CollectionsView'));

const TABS = [
  { key: 'gallery', label: 'Gallery', icon: LayoutGrid },
  { key: 'leaderboards', label: 'Leaderboards', icon: Trophy },
  { key: 'contributor', label: 'Contributor', icon: Users },
  { key: 'collections', label: 'Collections', icon: Bookmark },
];

const FEATURE_FOR_TAB = {
  gallery: 'gallery',
  leaderboards: 'leaderboards',
  contributor: 'contributor',
  collections: 'collections',
};

function featureOn(cfg, key) {
  return !cfg || cfg.features?.[key] !== false;
}

function hashAssetId() {
  const m = window.location.hash.match(/^#asset-(.+)$/);
  return m ? decodeURIComponent(m[1]) : null;
}

export default function AssetTrackerModule() {
  const { settings } = useSiteSettings();
  const cfg = settings?.assetTracker ? assetTrackerConfig(settings) : null;

  const [view, setView] = useState('gallery');
  const [selectedId, setSelectedId] = useState(() => hashAssetId() || null);

  // Sync detail open state with the URL hash.
  useEffect(() => {
    if (selectedId) {
      window.location.hash = 'asset-' + encodeURIComponent(selectedId);
    } else if (window.location.hash.startsWith('#asset-')) {
      window.location.replace(window.location.pathname + window.location.search);
    }
  }, [selectedId]);

  useEffect(() => {
    const onHash = () => setSelectedId(hashAssetId());
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, []);

  if (cfg && cfg.enabled === false) {
    return (
      <div className="rounded-2xl bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 p-6">
        <p className="text-xs text-gray-500 dark:text-gray-400">
          <b>Asset Tracker is disabled</b> by the site admin.
        </p>
      </div>
    );
  }

  const visibleTabs = TABS.filter((t) => featureOn(cfg, FEATURE_FOR_TAB[t.key]));
  const detailOff = !featureOn(cfg, 'detail');
  const aiOff = !featureOn(cfg, 'aiAnalysis');
  const effectiveView = view === 'gallery' || visibleTabs.some((t) => t.key === view) ? view : visibleTabs[0]?.key || 'gallery';

  if (selectedId && detailOff) {
    // Detail feature disabled - return a clear notice instead of the page.
    return (
      <div className="mt-6">
        <button onClick={() => setSelectedId(null)} className="mb-3 inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-900 text-[11px] font-bold text-gray-600 dark:text-gray-300 hover:border-green-400 transition-colors">
          <ArrowLeft size={12} /> Back to gallery
        </button>
        <div className="rounded-2xl bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 p-6">
          <p className="text-xs text-gray-500 dark:text-gray-400">
            <b>Asset detail is disabled</b> by the site admin. Use the gallery or other tabs instead.
          </p>
        </div>
      </div>
    );
  }

  if (selectedId) {
    return (
      <Suspense fallback={<LoadingBlock label="Loading asset…" />}>
        <AssetDetailView
          assetId={selectedId}
          aiOff={aiOff}
          onBack={() => {
            setSelectedId(null);
            setView('gallery');
          }}
        />
      </Suspense>
    );
  }

  const openAsset = (a) => {
    if (detailOff) return;
    setSelectedId(a.id);
  };

  return (
    <div className="mt-6 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="inline-flex items-center gap-1 p-1 rounded-xl bg-gray-100 dark:bg-gray-900 border border-gray-200 dark:border-gray-800 text-[11px] font-bold">
          {visibleTabs.map((t) => {
            const Icon = t.icon;
            return (
              <button
                key={t.key}
                onClick={() => setView(t.key)}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg transition-colors ${
                  effectiveView === t.key ? 'bg-white dark:bg-gray-800 text-green-600 shadow-sm' : 'text-gray-500 dark:text-gray-400'
                }`}
              >
                <Icon size={13} /> {t.label}
              </button>
            );
          })}
        </div>
      </div>

      {effectiveView === 'gallery' && (
        <Suspense fallback={<LoadingBlock label="Loading gallery…" />}>
          <AssetsGalleryView onOpen={openAsset} />
        </Suspense>
      )}
      {effectiveView === 'leaderboards' && (
        <Suspense fallback={<LoadingBlock label="Loading leaderboards…" />}>
          <LeaderboardsView onOpen={openAsset} />
        </Suspense>
      )}
      {effectiveView === 'contributor' && (
        <Suspense fallback={<LoadingBlock label="Loading contributor research…" />}>
          <ContributorView onOpen={openAsset} />
        </Suspense>
      )}
      {effectiveView === 'collections' && (
        <Suspense fallback={<LoadingBlock label="Loading collections…" />}>
          <CollectionsView onOpen={openAsset} />
        </Suspense>
      )}
    </div>
  );
}