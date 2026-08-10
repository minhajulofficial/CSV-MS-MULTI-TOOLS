// Asset Tracker - Gallery. Dense thumbnail grid of assets (sample demo set
// + the user's own imported/uploaded assets), with faceted search/filter,
// CSV import + manual upload, and honest sample-label banner.
import React, { useMemo, useState } from 'react';
import { Upload, ImagePlus, Info, FileWarning } from 'lucide-react';
import { useAuth } from '../../../contexts/AuthContext';
import { addUserAsset, statusFor, hasSampleAssets } from '../../../services/assetTracker';
import useAssetTracker from '../useAssetTracker';
import AssetCard from '../../../components/assetTracker/AssetCard';
import FilterBar from '../../../components/assetTracker/FilterBar';
import ImportCsvModal from '../../../components/assetTracker/ImportCsvModal';
import UploadAssetModal from '../../../components/assetTracker/UploadAssetModal';
import { IntelCard, NoteBanner, EmptyState } from '../../marketIntel/IntelUi';

const PAGE = 24;

function passesFilters(a, f) {
  const q = (f.q || '').trim().toLowerCase();
  if (q) {
    const hay = [
      a.id,
      a.title,
      a.contributor,
      a.category,
      a.url,
      ...(a.keywords || []),
    ]
      .filter(Boolean)
      .join(' ')
      .toLowerCase();
    if (!hay.includes(q)) return false;
  }
  if ((f.contentType || []).length && !(f.contentType || []).includes(a.contentType)) return false;
  if ((f.ai || []).length && !(f.ai || []).includes(a.ai)) return false;
  if (f.category && a.category !== f.category) return false;
  if (f.trend && statusFor(a).trend !== f.trend) return false;
  if (f.downloads) {
    const d = statusFor(a).downloads;
    if (f.downloads === 'bucket1' && !(d > 0 && d < 250)) return false;
    if (f.downloads === 'bucket2' && !(d >= 250 && d < 500)) return false;
    if (f.downloads === 'bucket3' && !(d >= 500 && d < 750)) return false;
    if (f.downloads === 'bucket4' && !(d >= 750)) return false;
  }
  return true;
}

function sortAssets(list, sort) {
  const arr = [...list];
  if (sort === 'downloads') arr.sort((a, b) => statusFor(b).downloads - statusFor(a).downloads);
  else if (sort === 'growth') arr.sort((a, b) => statusFor(b).growth - statusFor(a).growth);
  else if (sort === 'velocity') arr.sort((a, b) => statusFor(b).velocity - statusFor(a).velocity);
  else if (sort === 'recent') arr.sort((a, b) => (b.firstSeen || '').localeCompare(a.firstSeen || ''));
  else if (sort === 'title') arr.sort((a, b) => String(a.title).localeCompare(String(b.title)));
  return arr;
}

export default function AssetsGalleryView({ onOpen }) {
  const { currentUser } = useAuth();
  const tracker = useAssetTracker();
  const [filters, setFilters] = useState({
    q: '',
    sort: 'default',
    category: '',
    trend: '',
    downloads: '',
    contentType: [],
    ai: [],
  });
  const [show, setShow] = useState(PAGE);
  const [importOpen, setImportOpen] = useState(false);
  const [uploadOpen, setUploadOpen] = useState(false);
  const [importing, setImporting] = useState(false);

  const hasSample = hasSampleAssets(tracker.assets);

  const filtered = useMemo(() => {
    const list = tracker.assets.filter((a) => passesFilters(a, filters));
    return sortAssets(list, filters.sort);
  }, [tracker.assets, filters]);

  const visible = filtered.slice(0, show);

  async function doImport(rows) {
    if (!tracker.uid) return;
    setImporting(true);
    try {
      for (const row of rows) {
        await addUserAsset(tracker.uid, row);
      }
    } catch (e) {
      window.alert('Import failed: ' + (e?.message || e));
    } finally {
      setImporting(false);
    }
  }

  return (
    <div className="space-y-4">
      {hasSample && (
        <NoteBanner tone="amber">
          <b>You are looking at demo/sample rows.</b> The numbers shown are sample data for the interface — they are not
          real marketplace figures and are labelled as such. Import your own portfolio CSV or upload your assets to see
          real, observed numbers.{' '}
          <span className="ml-1 text-[10px] opacity-70">
            ({tracker.assets.filter((a) => a.sample).length} sample, {tracker.userAssets.length} of yours)
          </span>
        </NoteBanner>
      )}

      {!tracker.signInRequired && (
        <IntelCard title="My asset feed" subtitle="Sample demo set + your imports/uploads">
          <div className="flex flex-wrap items-center gap-2">
            <button
              onClick={() => setImportOpen(true)}
              disabled={importing}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-green-500 hover:bg-green-600 text-white text-[11px] font-bold transition-colors disabled:opacity-50"
            >
              <Upload size={12} /> Import portfolio CSV
            </button>
            <button
              onClick={() => setUploadOpen(true)}
              disabled={importing}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-gray-100 dark:bg-gray-800 border border-gray-200 dark:border-gray-700 text-gray-600 dark:text-gray-300 text-[11px] font-bold hover:border-green-400 transition-colors disabled:opacity-50"
            >
              <ImagePlus size={12} /> Add asset manually
            </button>
            <span className="ml-auto text-[10px] text-gray-400 dark:text-gray-500">
              {tracker.userAssets.length} imported ·{' '}
              {currentUser?.credits != null ? currentUser.credits.toLocaleString() : '—'} credits
            </span>
          </div>
        </IntelCard>
      )}

      {importing && (
        <p className="text-[11px] text-green-600 font-bold">Importing rows…</p>
      )}

      <FilterBar filters={filters} setFilters={setFilters} resultCount={filtered.length} />

      {visible.length === 0 ? (
        <IntelCard>
          <EmptyState
            icon={<FileWarning size={20} />}
            title="No assets match"
            note="Try clearing filters, importing your portfolio, or uploading an asset."
          />
        </IntelCard>
      ) : (
        <>
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3">
            {visible.map((a) => (
              <AssetCard
                key={a.id}
                asset={a}
                tracked={tracker.isTracked(a)}
                saved={tracker.isSaved(a)}
                busy={tracker.busyId === a.id}
                onOpen={onOpen}
                onTrack={tracker.handleTrack}
                onSave={tracker.handleSave}
                onRemove={tracker.handleRemove}
              />
            ))}
          </div>
          {filtered.length > show && (
            <div className="flex justify-center pt-2">
              <button
                onClick={() => setShow((s) => s + PAGE)}
                className="px-4 py-2 rounded-full border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-900 text-[11px] font-bold text-gray-600 dark:text-gray-300 hover:border-green-400 transition-colors"
              >
                Load more ({filtered.length - show} more)
              </button>
            </div>
          )}
        </>
      )}

      {hasSample && (
        <p className="flex items-start gap-1.5 text-[9px] text-gray-400 dark:text-gray-600 leading-relaxed">
          <Info size={11} className="mt-0.5 shrink-0" />
          All download numbers shown for sample rows are illustrative demo data with provenance{' '}
          <span className="font-bold">Sample / Imported (confidence 50%)</span>. We never scrape or fabricate real
          Adobe Stock counts — real numbers only come from your own imports.
        </p>
      )}

      {importOpen && (
        <ImportCsvModal onClose={() => setImportOpen(false)} onImport={doImport} />
      )}
      {uploadOpen && (
        <UploadAssetModal onClose={() => setUploadOpen(false)} onSave={(row) => doImport([row])} />
      )}
    </div>
  );
}