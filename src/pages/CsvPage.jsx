// CSV Tree Import — upload CSV items, or pull a dataset from a configured
// source, then save it into your personal data tree.
//
// A visible source selector offers three filters:
//   Providers — configured AI model providers (from the site's PROVIDERS
//               registry); free ones need no API key. Imports the catalog
//               as rows (provider + model + free tier) to track and edit.
//   Sites     — the 12 stock platforms from the Microstock Analyzer data
//               (verified royalty / payout / content types).
//   Items     — the classic flow: upload a regular CSV file in-browser,
//               or generate sample rows.
//
// Everything lands in the same preview → import pipeline and is stored
// under the user's Firestore account (users/{uid}/csv_batches).

import React, { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowLeft,
  LayoutGrid,
  UploadCloud,
  Database,
  Globe,
  FileSpreadsheet,
  Sparkles,
  RefreshCw,
  Loader2,
  Trash2,
  Check,
  Cpu,
} from 'lucide-react';
import Topbar from '../components/Topbar';
import ToolNav from '../components/ToolNav';
import Footer from '../components/Footer';
import SiteMeta from '../components/SiteMeta';
import { useAuth } from '../contexts/AuthContext';
import { useToast } from '../contexts/ToastContext';
import CsvPreviewTable from '../components/csv/CsvPreviewTable';
import {
  parseCSV,
  readFileAsText,
  buildSampleRows,
  providersToRows,
  sitesToRows,
  uploadCsvRows,
  listMyCsvBatches,
  deleteCsvHistory,
} from '../services/csvService';
import { PROVIDERS } from '../services/aiApi';
import { listMicrostockPlatforms } from '../services/microstockService';

const SOURCES = [
  { id: 'providers', label: 'Providers', Icon: Cpu, hint: 'Configured AI model providers' },
  { id: 'sites', label: 'Sites', Icon: Globe, hint: '12 microstock platforms' },
  { id: 'items', label: 'Items', Icon: FileSpreadsheet, hint: 'Upload or sample CSV rows' },
];

const SOURCE_NAME = {
  providers: 'AI providers',
  sites: 'Microstock sites',
  sample: 'Sample data',
  csv: 'CSV import',
};

export default function CsvPage() {
  const { currentUser } = useAuth();
  const toast = useToast();

  // The visible source filter.
  const [source, setSource] = useState('providers');

  // Rows currently in the preview (about to be imported).
  const [rows, setRows] = useState([]);
  const [rowsSource, setRowsSource] = useState(null); // 'providers' | 'sites' | 'sample' | 'csv'
  const [fileName, setFileName] = useState('');
  const [error, setError] = useState(null);

  // Upload / import action state.
  const [busy, setBusy] = useState(false);
  const [importing, setImporting] = useState(false);

  // Sites source data (seed + Firestore overrides; seed fallback).
  const [platforms, setPlatforms] = useState([]);
  const [sitesLoading, setSitesLoading] = useState(false);

  // Selection inside the source panels.
  const [providerScope, setProviderScope] = useState('free');
  const [siteScope, setSiteScope] = useState('all');

  // Saved batches (history).
  const [recentBatches, setRecentBatches] = useState([]);
  const [historyOpen, setHistoryOpen] = useState(false);

  const uid = currentUser?.uid || '';
  const scopedRows = useMemo(() => rows.map((r) => ({ ...r, uid })), [rows, uid]);

  useEffect(() => {
    if (uid) listMyCsvBatches(uid).then(({ batches } = {}) => setRecentBatches(batches || []));
  }, [uid]);

  // Lazy-load the Microstock site list the first time Sites is opened.
  useEffect(() => {
    if (source !== 'sites' || platforms.length || sitesLoading) return;
    (async () => {
      setSitesLoading(true);
      try {
        const list = await listMicrostockPlatforms();
        setPlatforms(list);
      } catch {
        setPlatforms([]);
      } finally {
        setSitesLoading(false);
      }
    })();
  }, [source, platforms.length, sitesLoading]);

  function putRows(next, nextSource, label) {
    setRows(next);
    setRowsSource(nextSource);
    setFileName(label);
    setError(null);
  }

  // Providers
  function loadProviders(scope) {
    setProviderScope(scope);
    const built = providersToRows(PROVIDERS, scope);
    if (!built.length) {
      setError('No providers match this filter.');
      return;
    }
    putRows(built, 'providers', scope === 'all' ? 'configured-providers.csv' : `provider-${scope}.csv`);
  }

  // Sites
  function loadSites(scope) {
    setSiteScope(scope);
    const built = sitesToRows(platforms, scope);
    if (!built.length) {
      setError('No site data available yet.');
      return;
    }
    putRows(built, 'sites', scope === 'all' ? 'microstock-sites.csv' : `site-${scope}.csv`);
  }

  // Items — file upload
  function onFile(file) {
    if (!file) return;
    setBusy(true);
    setError(null);
    readFileAsText(file)
      .then((text) => {
        const { headers, rows: parsed } = parseCSV(text);
        if (!headers.length || !parsed.length) {
          setError('No CSV rows found. Make sure the file has a header row.');
          setRows([]);
          return;
        }
        putRows(parsed, 'csv', file.name || 'uploaded.csv');
      })
      .catch((e) => setError(e?.message || String(e)))
      .finally(() => setBusy(false));
  }

  // Items — sample data
  function onSample() {
    putRows(buildSampleRows(15).map((r) => ({ ...r, source: 'sample' })), 'sample', 'sample-data.csv');
  }

  async function handleImport() {
    if (!uid) {
      setError('Sign in to import rows into your tree.');
      return;
    }
    if (!scopedRows.length) {
      setError('No rows to import. Load a source first.');
      return;
    }
    setImporting(true);
    setError(null);
    try {
      const batchSource = rowsSource || 'csv';
      const result = await uploadCsvRows(scopedRows, {
        name: fileName || SOURCE_NAME[batchSource] || 'CSV import',
        source: batchSource,
      });
      toast?.success(`Imported ${result.count} rows`);
      setRecentBatches((prev) => [
        { id: result.batch.id, name: fileName, count: result.count, date: new Date(), source: batchSource },
        ...prev,
      ]);
      setHistoryOpen(true);
    } catch (e) {
      setError(e?.message || String(e));
    } finally {
      setImporting(false);
    }
  }

  async function handleDelete(batchId) {
    if (!uid) return;
    try {
      await deleteCsvHistory(uid, batchId);
      setRecentBatches((prev) => prev.filter((b) => b.id !== batchId));
      toast?.success('Import deleted');
    } catch (e) {
      setError(e?.message || String(e));
    }
  }

  function clearRows() {
    setRows([]);
    setRowsSource(null);
    setFileName('');
    setError(null);
  }

  const freeCount = PROVIDERS.filter((p) => p.free === true).length;

  return (
    <div className="min-h-screen flex flex-col bg-gray-50 dark:bg-[#0a1a0f] text-gray-900 dark:text-gray-100 transition-colors">
      <SiteMeta
        title="CSV Tree Import"
        description="Import uploaded CSV items, AI provider catalogs or microstock site data into your CSV Tree."
      />
      <ToolNav />
      <Topbar hideSidebarToggle withToolNav onToggleSidebar={() => {}} />

      <main className="flex-1 pt-[56px] lg:pl-[var(--toolnav-w,220px)]">
        <div className="max-w-[1100px] mx-auto px-3 md:px-5 py-6">
          <Link to="/" className="inline-flex items-center gap-2 text-gray-500 hover:text-gray-700 dark:text-gray-400 dark:hover:text-gray-200 text-xs mb-4 transition-colors">
            <ArrowLeft size={14} /> Back to Generator
          </Link>

          <header className="mb-5">
            <div className="inline-flex items-center gap-1.5 text-green-500 text-[10px] font-bold uppercase tracking-[0.25em] mb-2">
              <LayoutGrid size={12} /> CSV Tree
            </div>
            <h1 className="text-2xl md:text-3xl font-extrabold tracking-tight">Import anything, build your tree</h1>
            <p className="text-sm text-gray-500 dark:text-gray-400 leading-relaxed mt-2 max-w-3xl">
              Pick a source — Providers, Sites or your own CSV Items — load it into the preview, then import it
              into your personal data tree.
            </p>
          </header>

          {/* ---- Visible source selector ---- */}
          <section className="rounded-2xl bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 p-4">
            <div className="flex flex-col lg:flex-row lg:items-center gap-3">
              <div className="flex-1">
                <h2 className="text-sm font-extrabold flex items-center gap-2">
                  <UploadCloud size={14} className="text-green-500" /> Import from
                </h2>
                <p className="text-[11px] text-gray-500 dark:text-gray-400 mt-0.5">
                  Choose what to pull into your tree first — it appears in the preview below.
                </p>
              </div>
              <div className="inline-flex rounded-xl bg-gray-100 dark:bg-gray-800 p-1">
                {SOURCES.map((s) => {
                  const Icon = s.Icon;
                  const active = source === s.id;
                  return (
                    <button
                      key={s.id}
                      onClick={() => { setSource(s.id); setError(null); }}
                      title={s.hint}
                      className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-[11px] font-bold transition-all ${
                        active
                          ? 'bg-white dark:bg-gray-700 text-gray-900 dark:text-white shadow-sm'
                          : 'text-gray-500 dark:text-gray-400 hover:text-gray-900 dark:hover:text-white'
                      }`}
                    >
                      <Icon size={12} /> {s.label}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="mt-4">
              {/* ---- Providers panel ---- */}
              {source === 'providers' && (
                <div>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="text-xs text-gray-500 dark:text-gray-400 max-w-2xl">
                      The site's configured AI providers. <strong className="text-emerald-600 dark:text-emerald-400">{freeCount} work free</strong>{' '}
                      without an API key — import their model lists as a dataset you can track, edit and filter.
                    </p>
                    <div className="flex items-center gap-1.5">
                      <button onClick={() => loadProviders('free')} className={`px-2.5 py-1 rounded-md text-[10px] font-bold border transition-colors ${providerScope === 'free' ? 'bg-green-500 border-green-500 text-white' : 'bg-white dark:bg-gray-800 border-gray-200 dark:border-gray-700 text-gray-600 dark:text-gray-300'}`}>
                        Free only
                      </button>
                      <button onClick={() => loadProviders('all')} className={`px-2.5 py-1 rounded-md text-[10px] font-bold border transition-colors ${providerScope === 'all' ? 'bg-green-500 border-green-500 text-white' : 'bg-white dark:bg-gray-800 border-gray-200 dark:border-gray-700 text-gray-600 dark:text-gray-300'}`}>
                        All providers
                      </button>
                      <button onClick={() => loadProviders('free')} className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-green-500 hover:bg-green-600 text-white text-[11px] font-bold transition-colors">
                        <Sparkles size={11} /> Load free providers
                      </button>
                    </div>
                  </div>

                  <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-2.5 mt-3">
                    {PROVIDERS.map((p) => {
                      const isFree = p.free === true;
                      const on = providerScope === p.id || (providerScope === 'free' && isFree) || providerScope === 'all';
                      return (
                        <button
                          key={p.id}
                          onClick={() => loadProviders(p.id)}
                          title={`Import ${p.name} models`}
                          className={`text-left rounded-xl border p-3 transition-all ${on ? 'border-green-500 bg-green-50/60 dark:bg-green-900/20' : 'border-gray-200 dark:border-gray-700 bg-gray-50/40 dark:bg-gray-800/40 hover:border-green-400'}`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <p className="text-xs font-extrabold">{p.name}</p>
                            {isFree && (
                              <span className="px-1.5 py-0.5 rounded-full bg-emerald-100 dark:bg-emerald-900/30 text-emerald-700 dark:text-emerald-300 text-[9px] font-bold uppercase tracking-wider">
                                Free
                              </span>
                            )}
                          </div>
                          <p className="text-[10px] text-gray-400 dark:text-gray-500 mt-1">{(p.models || []).length} models</p>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* ---- Sites panel ---- */}
              {source === 'sites' && (
                <div>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="text-xs text-gray-500 dark:text-gray-400 max-w-2xl">
                      Stock platforms from the{' '}
                      <Link to="/tools/analyzer" className="text-green-600 dark:text-green-400 underline">Microstock Analyzer</Link>{' '}
                      — royalty, payout, content types and verification date, sourced from each platform's official pages.
                    </p>
                    <button
                      onClick={() => loadSites('all')}
                      disabled={sitesLoading || platforms.length === 0}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-green-500 hover:bg-green-600 text-white text-[11px] font-bold disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
                    >
                      {sitesLoading ? <Loader2 size={11} className="animate-spin" /> : <Sparkles size={11} />}
                      Load all sites ({platforms.length || '…'})
                    </button>
                  </div>

                  <div className="flex flex-wrap gap-1.5 mt-3">
                    {platforms.map((p) => {
                      const on = siteScope === p.id;
                      return (
                        <button
                          key={p.id}
                          onClick={() => loadSites(p.id)}
                          title={`Import ${p.name}`}
                          className={`px-3 py-1.5 rounded-full text-[11px] font-bold border transition-all ${on ? 'border-green-500 bg-green-50/60 dark:bg-green-900/20 text-green-700 dark:text-green-300' : 'border-gray-200 dark:border-gray-700 bg-gray-50/40 dark:bg-gray-800/40 text-gray-600 dark:text-gray-300 hover:border-green-400'}`}
                        >
                          {p.name}
                        </button>
                      );
                    })}
                    {sitesLoading && <span className="text-[10px] text-gray-400 animate-pulse">Loading platforms…</span>}
                    {!sitesLoading && platforms.length === 0 && <span className="text-[10px] text-gray-400">No platform data available.</span>}
                  </div>
                </div>
              )}

              {/* ---- Items panel ---- */}
              {source === 'items' && (
                <div>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="text-xs text-gray-500 dark:text-gray-400 max-w-2xl">
                      Upload a regular CSV file (header row required) — it's parsed entirely in your browser — or
                      generate a sample dataset to try the flow.
                    </p>
                    <button onClick={onSample} className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-green-500 hover:bg-green-600 text-white text-[11px] font-bold transition-colors">
                      <Sparkles size={11} /> Try sample data
                    </button>
                  </div>

                  <label
                    className={`mt-3 flex flex-col items-center justify-center gap-2 border-2 border-dashed rounded-xl px-4 py-10 cursor-pointer transition-colors ${
                      busy
                        ? 'border-gray-300 dark:border-gray-600 bg-gray-50 dark:bg-gray-800/40'
                        : 'border-green-300 dark:border-green-800 hover:border-green-500 dark:hover:border-green-600 bg-green-50/40 dark:bg-green-900/10'
                    }`}
                  >
                    <FileSpreadsheet size={22} className={busy ? 'text-gray-400 animate-pulse' : 'text-green-500'} />
                    <span className="text-xs font-bold">
                      {busy ? 'Reading file…' : 'Drop a .csv here or click to browse'}
                    </span>
                    <span className="text-[10px] text-gray-400 dark:text-gray-500">Header row = column names. Parsed locally — nothing leaves your browser until you import.</span>
                    <input
                      type="file"
                      accept=".csv,text/csv"
                      className="hidden"
                      disabled={busy}
                      onChange={(e) => {
                        onFile(e.target.files?.[0]);
                        e.target.value = '';
                      }}
                    />
                  </label>
                </div>
              )}

              {error && (
                <div className="mt-3 rounded-lg border border-red-200 dark:border-red-900/50 bg-red-50 dark:bg-red-900/20 text-red-700 dark:text-red-300 px-3 py-2 text-[11px]">
                  {error}
                </div>
              )}
            </div>
          </section>

          {/* ---- Preview + import ---- */}
          <section className="rounded-2xl bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 p-4 mt-4">
            <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
              <div className="flex items-center gap-3 text-[11px]">
                <span className="font-extrabold flex items-center gap-1.5">
                  <Database size={13} className="text-green-500" /> Preview
                </span>
                <span className="text-gray-500 dark:text-gray-400">
                  {rows.length ? `${rows.length} row${rows.length === 1 ? '' : 's'}` : 'no rows'} ·{' '}
                  {rowsSource ? SOURCE_NAME[rowsSource] || rowsSource : '—'}
                </span>
              </div>
              <div className="flex items-center gap-2">
                {rows.length > 0 && (
                  <button onClick={clearRows} className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-gray-200 dark:border-gray-700 text-gray-600 dark:text-gray-300 text-[10px] font-bold hover:bg-gray-50 dark:hover:bg-gray-800 transition-colors">
                    <RefreshCw size={10} /> Clear
                  </button>
                )}
                <button
                  onClick={handleImport}
                  disabled={importing || !rows.length || !uid}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-green-500 hover:bg-green-600 text-white text-[11px] font-bold uppercase tracking-wider disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
                >
                  {importing ? <Loader2 size={12} className="animate-spin" /> : <UploadCloud size={12} />}
                  Import to my tree
                </button>
              </div>
            </div>

            <CsvPreviewTable rows={scopedRows} max={50} limitCols={10} />
          </section>

          {/* ---- Import history ---- */}
          <section className="rounded-2xl bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 p-4 mt-4">
            <div className="flex items-center justify-between gap-2 mb-3">
              <h2 className="text-sm font-extrabold flex items-center gap-2">
                <Database size={14} className="text-green-500" /> Import history
              </h2>
              <button
                onClick={() => setHistoryOpen((v) => !v)}
                className="text-[11px] font-bold text-green-600 dark:text-green-400 hover:underline"
              >
                {historyOpen ? 'Collapse' : 'Expand'}
              </button>
            </div>

            {!historyOpen ? (
              <p className="text-[11px] text-gray-400 dark:text-gray-500">Your saved imports appear here.</p>
            ) : recentBatches.length === 0 ? (
              <p className="text-[11px] text-gray-400 dark:text-gray-500 italic">No imports yet — load a source above and hit Import.</p>
            ) : (
              <ul className="divide-y divide-gray-100 dark:divide-gray-800">
                {recentBatches.map((b) => (
                  <li key={b.id} className="flex items-center justify-between gap-3 py-2">
                    <div className="min-w-0">
                      <p className="text-[11px] font-bold truncate">{b.name || SOURCE_NAME[b.source] || 'CSV import'}</p>
                      <p className="text-[10px] text-gray-400">
                        <span className="capitalize">{b.source || 'csv'}</span> · {b.count} rows ·{' '}
                        {b.date ? new Date(b.date).toLocaleDateString() : 'just now'}
                      </p>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      {b.source === 'providers' && <span className="px-1.5 py-0.5 rounded-full bg-indigo-50 dark:bg-indigo-900/30 text-indigo-600 dark:text-indigo-300 text-[9px] font-bold uppercase">Providers</span>}
                      {b.source === 'sites' && <span className="px-1.5 py-0.5 rounded-full bg-blue-50 dark:bg-blue-900/30 text-blue-600 dark:text-blue-300 text-[9px] font-bold uppercase">Sites</span>}
                      {b.source === 'sample' && <span className="px-1.5 py-0.5 rounded-full bg-emerald-50 dark:bg-emerald-900/30 text-emerald-600 dark:text-emerald-300 text-[9px] font-bold uppercase">Sample</span>}
                      <button
                        onClick={async () => {
                          if (window.confirm('Delete this import? This removes it from your tree.')) await handleDelete(b.id);
                        }}
                        className="p-1.5 rounded-lg text-red-500 hover:bg-red-50 dark:hover:bg-red-900/20 transition-colors"
                        aria-label="Delete import"
                      >
                        <Trash2 size={12} />
                      </button>
                    </div>
                  </li>
                ))}
              </ul>
            )}

            {uid && recentBatches.length === 0 && (
              <p className="text-[10px] text-gray-400 dark:text-gray-500 mt-2">
                <Check size={10} className="inline mr-1 text-green-500" />
                Imports are stored privately under your account (users/&#123;uid&#125;/csv_batches).
              </p>
            )}
          </section>
        </div>
      </main>

      <Footer />
    </div>
  );
}