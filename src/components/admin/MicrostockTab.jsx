// Admin editor for the Microstock Analyzer data.
//
// Each platform is a Firestore doc under `microstock_platforms` (public
// read, admin write). Platforms without a doc fall back to the built-in
// seed (`src/data/microstockSeedData.js`). This tab lets the admin:
//   - edit any platform as structured JSON (facts + 2026 trends),
//   - save the override to Firestore,
//   - "revert to seed" — delete the Firestore doc so the seed shows again,
//   - add a brand-new platform id (starts from a template).
//
// JSON editing is deliberate: the data shape (nested facts/trends) is
// easiest to keep correct with full-text editing + validation up front.

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Loader2,
  Save,
  Trash2,
  RefreshCw,
  Plus,
  Check,
  ExternalLink,
  AlertTriangle,
  Sparkles,
} from 'lucide-react';
import {
  listMicrostockPlatforms,
  getMicrostockPlatform,
  saveMicrostockPlatform,
  deleteMicrostockPlatform,
  touchMicrostockMeta,
  SEED_PLATFORMS,
} from '../../services/microstockService';
import { useToast } from '../../contexts/ToastContext';
import ReportBanner from '../reports/ReportBanner';

function pretty(o) {
  return JSON.stringify(o, null, 2);
}

function starterTemplate(id) {
  return {
    id,
    name: id,
    tagline: '',
    tone: 'indigo',
    siteUrl: '',
    applyUrl: '',
    searchUrl: '',
    facts: {
      royalty: '',
      model: '',
      media: ['Photo'],
      license: '',
      payout: '',
      methods: '',
      bestFor: '',
      niche: '',
    },
    trends: {
      basis: '',
      reviewed: new Date().toISOString().slice(0, 10),
      topics: [],
      keywords: [],
      insights: [],
    },
    sources: [],
  };
}

export default function MicrostockTab() {
  const toast = useToast();
  const [list, setList] = useState(null);
  const [selectedId, setSelectedId] = useState('adobestock');
  const [draft, setDraft] = useState('');
  const [dirty, setDirty] = useState(false);
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [err, setErr] = useState(null);
  const [newId, setNewId] = useState('');
  const [showNew, setShowNew] = useState(false);
  const [markingMeta, setMarkingMeta] = useState(false);

  const refresh = useCallback(async () => {
    const l = await listMicrostockPlatforms();
    setList(l);
    return l;
  }, []);

  useEffect(() => {
    (async () => {
      const l = await refresh();
      setSelectedId((prev) => (l.some((p) => p.id === prev) ? prev : l[0]?.id || ''));
    })();
  }, [refresh]);

  const selected = useMemo(
    () => (list || []).find((p) => p.id === selectedId) || null,
    [list, selectedId]
  );

  // Load the current platform's JSON into the editor whenever the
  // selection changes (unless the admin has unsaved edits).
  useEffect(() => {
    if (!selectedId) return;
    (async () => {
      const p = await getMicrostockPlatform(selectedId);
      if (p) {
        setDraft(pretty(p));
        setDirty(false);
        setErr(null);
      }
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedId, list]); // re-run after save/revert so the preview syncs

  async function handleSave() {
    if (!selectedId) return;
    let obj;
    try {
      obj = JSON.parse(draft);
      if (!obj || typeof obj !== 'object' || Array.isArray(obj)) throw new Error('Must be a JSON object.');
    } catch (e) {
      setErr(`Invalid JSON: ${e.message}`);
      return;
    }
    setSaving(true);
    setErr(null);
    try {
      await saveMicrostockPlatform(selectedId, { id: selectedId, ...obj });
      toast?.show?.('Saved', { variant: 'success', duration: 1500 });
      await refresh();
      setDirty(false);
    } catch (e) {
      const msg = e?.code === 'permission-denied'
        ? 'Permission denied — sign in as the admin email and redeploy firestore.rules with microstock_platforms admin write.'
        : `Save failed: ${e?.message || String(e)}`;
      setErr(msg);
    } finally {
      setSaving(false);
    }
  }

  async function handleRevert() {
    if (!selectedId) return;
    if (!window.confirm(`Delete the Firestore override for "${selectedId}" and fall back to the built-in seed?`)) return;
    setDeleting(true);
    setErr(null);
    try {
      await deleteMicrostockPlatform(selectedId);
      await refresh();
      const p = await getMicrostockPlatform(selectedId);
      setDraft(p ? pretty(p) : '');
      setDirty(false);
      toast?.success('Reverted to seed');
    } catch (e) {
      setErr(`Revert failed: ${e.message || String(e)}`);
    } finally {
      setDeleting(false);
    }
  }

  function handleAdd() {
    const id = newId.trim().toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
    if (!id) return;
    if ((list || []).some((p) => p.id === id)) {
      setSelectedId(id);
      setNewId('');
      setShowNew(false);
      return;
    }
    setSelectedId(id);
    setDraft(pretty(starterTemplate(id)));
    setDirty(false);
    setErr(null);
    setNewId('');
    setShowNew(false);
  }

  async function handleMarkRefreshed() {
    setMarkingMeta(true);
    try {
      await touchMicrostockMeta();
      toast?.success('Pulse stamped — analyzer now shows admin refresh time');
    } catch (e) {
      const msg = e?.code === 'permission-denied'
        ? 'Permission denied — redeploy firestore.rules with admin write before marking.' : `Failed: ${e?.message || String(e)}`;
      toast?.error?.(msg);
    } finally {
      setMarkingMeta(false);
    }
  }

  const seedOnly = !(list || []).some((p) => p.id === selectedId) && SEED_PLATFORMS.some((s) => s.id === selectedId);
  const addedById = !(list || []).some((p) => p.id === selectedId) && !SEED_PLATFORMS.some((s) => s.id === selectedId) && draft.trim();

  return (
    <div className="space-y-4">
      <div className="rounded-xl bg-white dark:bg-gray-800/50 border border-gray-200 dark:border-gray-700 p-5">
        <h2 className="text-base font-bold mb-1 flex items-center gap-2">
          <Sparkles size={14} className="text-green-500" /> Microstock Analyzer data
        </h2>
        <p className="text-xs text-gray-500 dark:text-gray-400">
          Royalty facts + 2026 trend themes for /tools/analyzer. Public read, admin write. Each platform is a
          Firestore doc; edit as JSON, save to push live, or revert to the built-in seed.
        </p>

        <div className="flex flex-wrap items-center gap-2 mt-4">
          <select
            value={selectedId}
            onChange={(e) => setSelectedId(e.target.value)}
            className="px-3 py-1.5 rounded-lg bg-gray-50 dark:bg-gray-900 border border-gray-200 dark:border-gray-700 text-sm focus:outline-none focus:border-green-500"
          >
            {(list || []).map((p) => (
              <option key={p.id} value={p.id}>{p.name} ({p.id})</option>
            ))}
            {seedOnly && <option value={selectedId}>Built-in: {selectedId}</option>}
            {addedById && <option value={selectedId}>New: {selectedId}</option>}
          </select>

          <button
            onClick={() => setShowNew((v) => !v)}
            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 text-[11px] font-bold text-gray-700 dark:text-gray-200 hover:bg-gray-50 dark:hover:bg-gray-700 transition-colors"
          >
            <Plus size={11} /> Add platform
          </button>
          <button
            onClick={handleMarkRefreshed}
            disabled={markingMeta}
            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-amber-300 dark:border-amber-900/50 bg-amber-50 dark:bg-amber-900/20 text-amber-700 dark:text-amber-300 text-[11px] font-bold hover:bg-amber-100 dark:hover:bg-amber-900/30 disabled:opacity-40 transition-colors"
            title="Stamp the global freshness date so the analyzer's 'admin refresh' indicator updates"
          >
            {markingMeta ? <Loader2 size={11} className="animate-spin" /> : <RefreshCw size={11} />} Mark refreshed
          </button>

          <div className="ml-auto flex items-center gap-2">
            {seedOnly && (
              <span className="inline-flex items-center gap-1 px-2 py-1 rounded-full bg-amber-50 dark:bg-amber-900/20 text-amber-700 dark:text-amber-300 text-[10px] font-bold">
                Built-in seed (no override yet)
              </span>
            )}
            {addedById && (
              <span className="inline-flex items-center gap-1 px-2 py-1 rounded-full bg-blue-50 dark:bg-blue-900/20 text-blue-700 dark:text-blue-300 text-[10px] font-bold">
                New — not saved yet
              </span>
            )}
            {dirty && (
              <span className="inline-flex items-center gap-1 px-2 py-1 rounded-full bg-orange-50 dark:bg-orange-900/20 text-orange-700 dark:text-orange-300 text-[10px] font-bold">
                Unsaved changes
              </span>
            )}
          </div>
        </div>

        {showNew && (
          <div className="mt-3 flex items-center gap-2">
            <input
              value={newId}
              onChange={(e) => setNewId(e.target.value)}
              onKeyDown={(e) => { if (e.key === 'Enter') handleAdd(); }}
              placeholder="platform-id (lowercase, dashes)"
              className="flex-1 px-3 py-1.5 rounded-lg bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 text-sm focus:outline-none focus:border-green-500 max-w-xs"
            />
            <button
              onClick={handleAdd}
              className="px-3 py-1.5 rounded-lg bg-green-500 hover:bg-green-600 text-white text-[11px] font-bold inline-flex items-center gap-1 transition-colors"
            >
              <Check size={11} /> Load editor
            </button>
          </div>
        )}
      </div>

      {selected || addedById ? (
        <div className="rounded-xl bg-white dark:bg-gray-800/50 border border-gray-200 dark:border-gray-700 p-5 space-y-3">
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <div className="flex items-center gap-2">
              <h3 className="text-sm font-bold">{selected ? selected.name : selectedId}</h3>
              {selected?.siteUrl && (
                <a
                  href={selected.siteUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 text-[10px] font-bold text-green-600 dark:text-green-400 hover:underline"
                >
                  <ExternalLink size={9} /> site
                </a>
              )}
            </div>
            <div className="flex items-center gap-2">
              <button
                onClick={() => { getMicrostockPlatform(selectedId).then((p) => { setDraft(pretty(p)); setDirty(false); }); }}
                className="px-2.5 py-1 rounded-lg border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 text-[10px] font-bold text-gray-600 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-gray-700 transition-colors inline-flex items-center gap-1"
              >
                <RefreshCw size={10} /> Reset editor
              </button>
              {!addedById && (
                <button
                  onClick={handleRevert}
                  disabled={deleting}
                  className="px-2.5 py-1 rounded-lg border border-red-200 dark:border-red-900/50 text-red-600 dark:text-red-300 bg-white dark:bg-gray-800 text-[10px] font-bold hover:bg-red-50 dark:hover:bg-red-900/20 disabled:opacity-40 transition-colors inline-flex items-center gap-1"
                  title="Delete the Firestore doc → back to seed"
                >
                  {deleting ? <Loader2 size={10} className="animate-spin" /> : <Trash2 size={10} />} Revert to seed
                </button>
              )}
              <button
                onClick={handleSave}
                disabled={saving || !dirty}
                className="px-3 py-1.5 rounded-lg bg-green-500 hover:bg-green-600 text-white text-[10px] font-bold uppercase tracking-wider inline-flex items-center gap-1 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
              >
                {saving ? <Loader2 size={10} className="animate-spin" /> : <Save size={10} />} Save
              </button>
            </div>
          </div>

          <textarea
            value={draft}
            onChange={(e) => { setDraft(e.target.value); setDirty(true); setErr(null); }}
            spellCheck={false}
            rows={30}
            className="w-full font-mono text-[11px] leading-relaxed px-3 py-2.5 rounded-lg bg-gray-50 dark:bg-gray-900 border border-gray-200 dark:border-gray-700 focus:outline-none focus:border-green-500 transition-colors resize-y"
          />

          {err && (
            <ReportBanner tone="error" icon={<AlertTriangle size={14} />}>
              {err}
            </ReportBanner>
          )}

          <p className="text-[10px] text-gray-400 dark:text-gray-500 leading-relaxed">
            Data shape: top-level meta (name, tagline, tone, siteUrl, applyUrl, searchUrl with &#123;q&#125; placeholder),
            <code className="font-mono"> facts</code> (#royalty, model, media[], license, payout, methods, bestFor, niche),
            <code className="font-mono"> trends</code> (basis, reviewed, topics[], keywords[], insights[]), and{' '}
            <code className="font-mono"> sources[]</code> (official URLs). Save writes admin-only to{' '}
            <code className="font-mono">microstock_platforms</code> — redeploy firestore.rules first if needed.
          </p>
        </div>
      ) : (
        <div className="flex items-center justify-center py-16 text-gray-400 text-xs">Loading…</div>
      )}
    </div>
  );
}