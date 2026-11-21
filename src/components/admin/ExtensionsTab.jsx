// Admin UI for managing the Extensions catalog.
//
// Renders a table of all known extensions (seed + Firestore) with edit /
// delete actions, plus an inline form for creating new ones. Uploads
// the bundle zip and icon to Supabase Storage and persists metadata
// in the Firestore `extensions` collection.

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Puzzle,
  Plus,
  Pencil,
  Trash2,
  Save,
  X,
  Upload,
  Loader2,
  RefreshCw,
  Star,
  Eye,
  EyeOff,
  FileArchive,
  Image as ImageIcon,
  ExternalLink,
  Link2,
  Info,
} from 'lucide-react';
import { useToast } from '../../contexts/ToastContext';
import ConfirmDialog from './ConfirmDialog';
import { ADMIN_THEMES, ADMIN_DISABLED_BTN } from './adminTheme';
import AdminSectionHeader from './AdminSectionHeader';
import ExtensionCreditPolicyCard from './ExtensionCreditPolicyCard';
import {
  listAllExtensions,
  saveExtension,
  deleteExtension,
  uploadExtensionBundle,
  uploadExtensionIcon,
  slugify,
  formatExtSize,
} from '../../services/extensionsService';

const EMPTY_FORM = {
  id: '',
  name: '',
  shortDescription: '',
  description: '',
  howToUse: '',
  version: '1.0.0',
  author: '',
  category: 'automation',
  targetSites: '',
  iconUrl: '',
  downloadUrl: '',
  fileName: '',
  fileSize: 0,
  featured: false,
  published: true,
  // When true, this extension is shown as the promo card inside the
  // Image-to-Prompt tool sidebar. The site picks the first matching
  // published entry (featured first, then most recently updated).
  promoOnImg2Prompt: false,
};

export default function ExtensionsTab() {
  const THEME = ADMIN_THEMES.extensions;
  const toast = useToast();
  const [exts, setExts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [editing, setEditing] = useState(null); // id of row being edited, or 'new'
  const [form, setForm] = useState(EMPTY_FORM);
  const [saving, setSaving] = useState(false);
  const [uploadingBundle, setUploadingBundle] = useState(false);
  const [uploadingIcon, setUploadingIcon] = useState(false);
  const [confirmDeleteExt, setConfirmDeleteExt] = useState(null);

  const refresh = useCallback(async () => {
    setLoading(true);
    try {
      const list = await listAllExtensions();
      setExts(list);
    } catch (e) {
      toast.error(e?.message || 'Failed to load extensions.');
    }
    setLoading(false);
  }, [toast]);

  useEffect(() => {
    refresh();
  }, [refresh]);

  function startNew() {
    setEditing('new');
    setForm({ ...EMPTY_FORM });
  }

  function startEdit(ext) {
    setEditing(ext.id);
    setForm({
      id: ext.id,
      name: ext.name || '',
      shortDescription: ext.shortDescription || '',
      description: ext.description || '',
      howToUse: ext.howToUse || '',
      version: ext.version || '1.0.0',
      author: ext.author || '',
      category: ext.category || 'automation',
      targetSites: Array.isArray(ext.targetSites) ? ext.targetSites.join(', ') : '',
      iconUrl: ext.iconUrl || '',
      downloadUrl: ext.downloadUrl || '',
      fileName: ext.fileName || '',
      fileSize: Number(ext.fileSize) || 0,
      featured: !!ext.featured,
      published: ext.published !== false,
      promoOnImg2Prompt: !!ext.promoOnImg2Prompt,
    });
  }

  function cancelEdit() {
    setEditing(null);
    setForm(EMPTY_FORM);
  }

  function updateField(key, value) {
    setForm((prev) => {
      const next = { ...prev, [key]: value };
      // Auto-slug from name only when creating + id is empty.
      if (key === 'name' && editing === 'new' && !prev.id) {
        next.id = slugify(value);
      }
      return next;
    });
  }

  async function handleSave() {
    if (!form.id) {
      toast.error('Extension id is required.');
      return;
    }
    if (!form.name) {
      toast.error('Name is required.');
      return;
    }
    setSaving(true);
    try {
      const targetSites = form.targetSites
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);
      const payload = {
        name: form.name.trim(),
        shortDescription: form.shortDescription.trim(),
        description: form.description.trim(),
        howToUse: form.howToUse,
        version: form.version.trim() || '1.0.0',
        author: form.author.trim(),
        category: form.category.trim(),
        targetSites,
        iconUrl: form.iconUrl,
        downloadUrl: form.downloadUrl,
        fileName: form.fileName,
        fileSize: Number(form.fileSize) || 0,
        featured: !!form.featured,
        published: !!form.published,
        promoOnImg2Prompt: !!form.promoOnImg2Prompt,
      };
      await saveExtension(form.id, payload);
      toast.success(`Saved ${form.name}.`);
      cancelEdit();
      refresh();
    } catch (e) {
      toast.error(e?.message || 'Failed to save extension.');
    }
    setSaving(false);
  }

  async function handleDelete(ext) {
    setConfirmDeleteExt(ext);
  }

  async function confirmDeleteExtension() {
    const ext = confirmDeleteExt;
    setConfirmDeleteExt(null);
    if (!ext) return;
    try {
      await deleteExtension(ext.id);
      toast.success('Extension deleted.');
      refresh();
    } catch (e) {
      toast.error(e?.message || 'Failed to delete.');
    }
  }

  function explainStorageError(err) {
    const msg = String(err?.message || err || '').toLowerCase();
    if (msg.includes('supabase is not configured')) {
      return 'Supabase Storage is not configured. Set REACT_APP_SUPABASE_URL + REACT_APP_SUPABASE_ANON_KEY env vars on Vercel and redeploy, or paste an external URL in the field above instead.';
    }
    if (msg.includes('bucket not found') || msg.includes('the resource was not found')) {
      return 'Supabase bucket not found. Create a public bucket named "extensions" (or set REACT_APP_SUPABASE_BUCKET) in the Supabase dashboard, then retry.';
    }
    if (
      msg.includes('row-level security') ||
      msg.includes('row level security') ||
      msg.includes('new row violates') ||
      msg.includes('policy') ||
      msg.includes('unauthorized') ||
      msg.includes('forbidden')
    ) {
      return 'Supabase rejected the upload (RLS policy). Add an INSERT policy on the bucket allowing the anon role, or paste an external URL in the field above instead.';
    }
    if (
      msg.includes('cors') ||
      msg.includes('preflight') ||
      msg.includes('blocked') ||
      msg.includes('failed to fetch') ||
      msg.includes('network')
    ) {
      return 'Network error reaching Supabase. Check the project URL + key, or paste an external URL in the field above instead.';
    }
    return err?.message || 'Upload failed.';
  }

  async function handleBundleUpload(e) {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!form.id) {
      toast.error('Set the extension id first (auto-fills from Name).');
      e.target.value = '';
      return;
    }
    if (!/\.zip$/i.test(file.name)) {
      toast.error('Bundle must be a .zip file.');
      e.target.value = '';
      return;
    }
    setUploadingBundle(true);
    try {
      const { url, size } = await uploadExtensionBundle(form.id, file);
      setForm((prev) => ({
        ...prev,
        downloadUrl: url,
        fileName: file.name,
        fileSize: size,
      }));
      toast.success('Bundle uploaded.');
    } catch (err) {
      toast.error(explainStorageError(err));
    }
    setUploadingBundle(false);
    e.target.value = '';
  }

  async function handleIconUpload(e) {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!form.id) {
      toast.error('Set the extension id first (auto-fills from Name).');
      e.target.value = '';
      return;
    }
    setUploadingIcon(true);
    try {
      const url = await uploadExtensionIcon(form.id, file);
      setForm((prev) => ({ ...prev, iconUrl: url }));
      toast.success('Icon uploaded.');
    } catch (err) {
      toast.error(explainStorageError(err));
    }
    setUploadingIcon(false);
    e.target.value = '';
  }

  const isEditing = editing !== null;

  return (
    <div className="space-y-4">
      <AdminSectionHeader
        theme={THEME}
        icon={Puzzle}
        title="Extensions"
        tagline="Browser extensions visible at /extensions"
        actions={(
          <>
            <button
              type="button"
              onClick={refresh}
              disabled={loading}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[12px] text-xs font-bold text-[#0B1F14] dark:text-gray-100 bg-white dark:bg-[#101F17] border border-[#E6EBE8] dark:border-[#1E3327] hover:bg-[#F8FDF9] dark:hover:bg-[#0F1F16] transition-colors ${ADMIN_DISABLED_BTN}`}
            >
              <RefreshCw size={12} className={loading ? 'animate-spin' : ''} /> Refresh
            </button>
            {!isEditing && (
              <button
                type="button"
                onClick={startNew}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[12px] text-xs font-bold ${THEME.primaryBtn} transition-colors`}
              >
                <Plus size={12} /> New extension
              </button>
            )}
          </>
        )}
      />

      {isEditing && (
        <ExtensionForm
          form={form}
          updateField={updateField}
          onSave={handleSave}
          onCancel={cancelEdit}
          saving={saving}
          uploadingBundle={uploadingBundle}
          uploadingIcon={uploadingIcon}
          onBundleUpload={handleBundleUpload}
          onIconUpload={handleIconUpload}
          isNew={editing === 'new'}
        />
      )}

      <ExtensionsTable
        exts={exts}
        loading={loading}
        onEdit={startEdit}
        onDelete={handleDelete}
      />

      {/* Credit policy for these extensions (settings/extension in
          Firestore, consumed by the Chrome extension service worker).
          Moved here from Tools in round 10 phase 2 so the Extensions
          section holds the extensions AND their credit-spending
          control. */}
      <ExtensionCreditPolicyCard />

      <ConfirmDialog
        open={!!confirmDeleteExt}
        title="Delete extension?"
        message={confirmDeleteExt ? (confirmDeleteExt.seed
          ? `"${confirmDeleteExt.name}" is a built-in seed extension. Deleting only removes the Firestore overrides — the seed defaults will still show on /extensions. Continue?`
          : `Delete "${confirmDeleteExt.name}"? This removes Firestore + Storage files. Cannot be undone.`) : ''}
        confirmLabel="Delete"
        danger
        onConfirm={confirmDeleteExtension}
        onCancel={() => setConfirmDeleteExt(null)}
      />
    </div>
  );
}

function ExtensionsTable({ exts, loading, onEdit, onDelete }) {
  const rows = useMemo(() => exts || [], [exts]);
  if (loading) {
    return (
      <div className="py-10 flex items-center justify-center text-[#64748B] dark:text-gray-400 text-sm">
        <Loader2 size={16} className="animate-spin mr-2" /> Loading…
      </div>
    );
  }
  if (rows.length === 0) {
    return (
      <div className="py-10 text-center text-[#64748B] dark:text-gray-400 text-sm">
        No extensions yet. Click "New extension" to add one.
      </div>
    );
  }
  return (
    <div className="overflow-x-auto rounded-[16px] border border-[#E6EBE8] dark:border-[#1E3327] bg-white dark:bg-[#101F17] shadow-sm">
      <table className="w-full text-sm">
        <thead className="bg-[#F8FAF8] dark:bg-[#0F1F16] text-[10.5px] uppercase tracking-wider text-[#94A3B8] dark:text-gray-400">
          <tr>
            <th className="text-left px-3 py-2.5 font-bold">Extension</th>
            <th className="text-left px-3 py-2.5 font-bold">Version</th>
            <th className="text-left px-3 py-2.5 font-bold">Size</th>
            <th className="text-left px-3 py-2.5 font-bold">Downloads</th>
            <th className="text-left px-3 py-2.5 font-bold">Status</th>
            <th className="text-right px-3 py-2.5 font-bold">Actions</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-[#E6EBE8] dark:divide-[#1E3327]">
          {rows.map((ext) => (
            <tr
              key={ext.id}
              className="hover:bg-[#F8FDF9] dark:hover:bg-[#0F1F16]/40 transition-colors"
            >
              <td className="px-3 py-2.5">
                <div className="flex items-center gap-2">
                  <div className="w-8 h-8 rounded-[12px] bg-gradient-to-br from-[#FFEDD5] to-[#FED7AA] text-[#C2410C] dark:from-[#431407] dark:to-[#7C2D12] dark:text-[#FDBA74] overflow-hidden flex items-center justify-center shrink-0">
                    {ext.iconUrl ? (
                      <img src={ext.iconUrl} alt="" className="w-full h-full object-contain" />
                    ) : (
                      <Puzzle size={14} className="text-[#C2410C] dark:text-[#FDBA74]" />
                    )}
                  </div>
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <span className="font-bold text-xs text-[#0B1F14] dark:text-gray-100 truncate">
                        {ext.name}
                      </span>
                      {ext.featured && (
                        <Star size={10} className="text-amber-500 fill-current" />
                      )}
                      {ext.seed && (
                        <span className="text-[9px] font-bold uppercase tracking-wider px-1 rounded bg-blue-100 dark:bg-blue-900/30 text-blue-700 dark:text-blue-300">
                          Seed
                        </span>
                      )}
                    </div>
                    <div className="text-[10px] font-mono bg-[#F0FDF4] dark:bg-[#0F1F16] text-[#15803D] dark:text-[#86EFAC] rounded px-1.5 py-0.5 inline-block">
                      {ext.id}
                    </div>
                  </div>
                </div>
              </td>
              <td className="px-3 py-2.5 text-xs text-[#0B1F14] dark:text-gray-100 font-mono">
                {ext.version || '—'}
              </td>
              <td className="px-3 py-2.5 text-xs text-[#0B1F14] dark:text-gray-100">
                {ext.fileSize ? formatExtSize(ext.fileSize) : '—'}
              </td>
              <td className="px-3 py-2.5 text-xs text-[#0B1F14] dark:text-gray-100 tabular-nums">
                {ext.downloads || 0}
              </td>
              <td className="px-3 py-2.5">
                {ext.published !== false ? (
                  <span className="inline-flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider px-1.5 py-0.5 rounded bg-green-100 dark:bg-green-900/30 text-green-700 dark:text-green-300">
                    <Eye size={10} /> Published
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider px-1.5 py-0.5 rounded bg-[#F1F5F2] dark:bg-[#101F17] text-[#64748B] dark:text-gray-400">
                    <EyeOff size={10} /> Draft
                  </span>
                )}
              </td>
              <td className="px-3 py-2.5">
                <div className="flex items-center justify-end gap-1">
                  {ext.downloadUrl && (
                    <a
                      href={`/extensions/${ext.id}`}
                      target="_blank"
                      rel="noreferrer"
                      className="p-1.5 rounded text-[#64748B] dark:text-gray-400 hover:text-blue-600 hover:bg-blue-50 dark:hover:bg-blue-900/20 transition-colors"
                      title="View public page"
                    >
                      <ExternalLink size={13} />
                    </a>
                  )}
                  <button
                    type="button"
                    onClick={() => onEdit(ext)}
                    className="p-1.5 rounded text-[#64748B] dark:text-gray-400 hover:text-[#B45309] dark:hover:text-amber-400 hover:bg-[#F0FDF4] dark:hover:bg-green-900/20 transition-colors"
                    title="Edit"
                  >
                    <Pencil size={13} />
                  </button>
                  <button
                    type="button"
                    onClick={() => onDelete(ext)}
                    className="p-1.5 rounded text-[#64748B] dark:text-gray-400 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-900/20 transition-colors"
                    title="Delete"
                  >
                    <Trash2 size={13} />
                  </button>
                </div>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function ExtensionForm({
  form,
  updateField,
  onSave,
  onCancel,
  saving,
  uploadingBundle,
  uploadingIcon,
  onBundleUpload,
  onIconUpload,
  isNew,
}) {
  return (
    <div className="rounded-[20px] bg-white dark:bg-[#101F17] border border-[#E6EBE8] dark:border-[#1E3327] shadow-sm p-5">
      <div className="flex items-center justify-between mb-4">
        <h3 className="text-sm font-display font-bold text-[#0B1F14] dark:text-gray-100">
          {isNew ? 'New extension' : `Edit · ${form.name || form.id}`}
        </h3>
        <button
          type="button"
          onClick={onCancel}
          className="p-1 rounded text-[#64748B] dark:text-gray-400 hover:text-gray-700 dark:hover:text-gray-200 transition-colors"
          aria-label="Close form"
        >
          <X size={16} />
        </button>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
        <Field label="Name" required>
          <input
            type="text"
            value={form.name}
            onChange={(e) => updateField('name', e.target.value)}
            placeholder="Flow Image Automation"
            className="input"
          />
        </Field>
        <Field label="Id (slug)" required>
          <input
            type="text"
            value={form.id}
            onChange={(e) => updateField('id', slugify(e.target.value))}
            disabled={!isNew}
            placeholder="flow-image-automation"
            className={`input font-mono ${ADMIN_DISABLED_BTN}`}
          />
        </Field>
        <Field label="Version">
          <input
            type="text"
            value={form.version}
            onChange={(e) => updateField('version', e.target.value)}
            placeholder="1.0.0"
            className="input font-mono"
          />
        </Field>
        <Field label="Author">
          <input
            type="text"
            value={form.author}
            onChange={(e) => updateField('author', e.target.value)}
            placeholder="CSV Tree"
            className="input"
          />
        </Field>
        <Field label="Category">
          <input
            type="text"
            value={form.category}
            onChange={(e) => updateField('category', e.target.value)}
            placeholder="automation"
            className="input"
          />
        </Field>
        <Field label="Target sites (comma-separated)">
          <input
            type="text"
            value={form.targetSites}
            onChange={(e) => updateField('targetSites', e.target.value)}
            placeholder="labs.google, shutterstock.com"
            className="input"
          />
        </Field>
      </div>

      <div className="mt-3">
        <Field label="Short description (shown on cards)">
          <input
            type="text"
            value={form.shortDescription}
            onChange={(e) => updateField('shortDescription', e.target.value)}
            placeholder="One-line summary"
            className="input"
          />
        </Field>
      </div>

      <div className="mt-3">
        <Field label="Full description">
          <textarea
            value={form.description}
            onChange={(e) => updateField('description', e.target.value)}
            placeholder="Detailed description shown on the detail page"
            className="input h-20 resize-y"
          />
        </Field>
      </div>

      <div className="mt-3">
        <Field label="How to use (markdown: ## headings, - bullets, **bold**)">
          <textarea
            value={form.howToUse}
            onChange={(e) => updateField('howToUse', e.target.value)}
            placeholder="## Quick start&#10;&#10;1. Install the extension&#10;2. Visit ..."
            className="input h-40 resize-y font-mono text-xs"
          />
        </Field>
      </div>

      {/* Uploads — either upload to Supabase Storage OR paste an
          external URL (GitHub Releases, Drive direct link, etc.).
          Supabase is the default (free 1 GB tier). The paste-URL path
          is a fallback for hosts the admin already controls. */}
      <div className="mt-4 rounded-[12px] border border-blue-200 dark:border-blue-900/40 bg-blue-50/30 dark:bg-blue-900/10 px-3 py-2 text-[11px] text-blue-700 dark:text-blue-300 inline-flex items-start gap-1.5">
        <Info size={12} className="shrink-0 mt-0.5" />
        <span>
          Upload to Supabase Storage <strong>or</strong> paste an external URL
          (GitHub Releases / Drive / Dropbox direct link). Both produce a
          public download link the site serves identically.
        </span>
      </div>
      <div className="mt-3 grid grid-cols-1 md:grid-cols-2 gap-3">
        <UploadBlock
          label="Bundle (.zip)"
          icon={<FileArchive size={14} />}
          uploading={uploadingBundle}
          accept=".zip,application/zip"
          onChange={onBundleUpload}
          currentUrl={form.downloadUrl}
          currentName={form.fileName}
          currentSize={form.fileSize}
          urlValue={form.downloadUrl}
          urlPlaceholder="https://github.com/you/repo/releases/download/v1/bundle.zip"
          onUrlChange={(v) => updateField('downloadUrl', v)}
          extraFields={
            <>
              <input
                type="text"
                value={form.fileName}
                onChange={(e) => updateField('fileName', e.target.value)}
                placeholder="bundle.zip (download filename)"
                className="input text-[11px] mt-1"
              />
              <input
                type="number"
                value={form.fileSize || ''}
                onChange={(e) => updateField('fileSize', Number(e.target.value) || 0)}
                placeholder="File size in bytes (optional)"
                className="input text-[11px] mt-1"
              />
            </>
          }
        />
        <UploadBlock
          label="Icon (128×128 PNG)"
          icon={<ImageIcon size={14} />}
          uploading={uploadingIcon}
          accept="image/*"
          onChange={onIconUpload}
          currentUrl={form.iconUrl}
          isImage
          urlValue={form.iconUrl}
          urlPlaceholder="https://example.com/icon.png"
          onUrlChange={(v) => updateField('iconUrl', v)}
        />
      </div>

      <div className="mt-4 flex items-center gap-4 flex-wrap">
        <ToggleField
          label="Featured"
          checked={form.featured}
          onChange={(v) => updateField('featured', v)}
        />
        <ToggleField
          label="Published"
          checked={form.published}
          onChange={(v) => updateField('published', v)}
        />
        <ToggleField
          label="Show on Image-to-Prompt tool"
          checked={form.promoOnImg2Prompt}
          onChange={(v) => updateField('promoOnImg2Prompt', v)}
        />
      </div>

      <div className="mt-5 flex items-center justify-end gap-2">
        <button
          type="button"
          onClick={onCancel}
          className="px-3 py-1.5 rounded-[12px] text-xs font-bold text-[#0B1F14] dark:text-gray-100 bg-white dark:bg-[#101F17] border border-[#E6EBE8] dark:border-[#1E3327] hover:bg-[#F8FDF9] dark:hover:bg-[#0F1F16] transition-colors"
        >
          Cancel
        </button>
        <button
          type="button"
          onClick={onSave}
          disabled={saving}
          className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[12px] text-xs font-bold text-white bg-[linear-gradient(135deg,#052E22_0%,#0B5C3A_48%,#22C55E_125%)] transition-colors ${ADMIN_DISABLED_BTN}`}
        >
          {saving ? <Loader2 size={12} className="animate-spin" /> : <Save size={12} />}
          {saving ? 'Saving…' : 'Save'}
        </button>
      </div>

      <style>{`
        .input {
          width: 100%;
          padding: 0.5rem 0.75rem;
          font-size: 0.75rem;
          color: #0B1F14;
          background: white;
          border: 1px solid #E6EBE8;
          border-radius: 12px;
          outline: none;
          transition: border-color 0.15s;
        }
        .dark .input {
          color: #F3F4F6;
          background: #0F1F16;
          border-color: #1E3327;
        }
        .input:focus {
          border-color: #86EFAC;
          box-shadow: 0 0 0 2px rgba(34,197,94,0.12);
        }
      `}</style>
    </div>
  );
}

function Field({ label, required, children }) {
  return (
    <label className="block">
      <span className="text-[10px] font-bold uppercase tracking-wider text-[#64748B] dark:text-gray-400 mb-1 block">
        {label} {required && <span className="text-red-500">*</span>}
      </span>
      {children}
    </label>
  );
}

function ToggleField({ label, checked, onChange }) {
  return (
    <label className="inline-flex items-center gap-2 cursor-pointer">
      <button
        type="button"
        onClick={() => onChange(!checked)}
        className={`w-9 h-5 rounded-full flex items-center transition-colors ${
          checked ? 'bg-[#22C55E] justify-end' : 'bg-gray-300 dark:bg-[#1E3327] justify-start'
        }`}
        aria-pressed={checked}
      >
        <span className="w-4 h-4 rounded-full bg-white shadow-sm mx-0.5" />
      </button>
      <span className="text-xs font-bold text-[#0B1F14] dark:text-gray-100">{label}</span>
    </label>
  );
}

function UploadBlock({
  label,
  icon,
  uploading,
  accept,
  onChange,
  currentUrl,
  currentName,
  currentSize,
  isImage,
  urlValue,
  urlPlaceholder,
  onUrlChange,
  extraFields,
}) {
  return (
    <div className="rounded-[12px] border border-dashed border-[#DDE6DF] dark:border-[#1E3327] px-3 py-2.5">
      <div className="flex items-center justify-between mb-2">
        <span className="text-[10px] font-bold uppercase tracking-wider text-[#64748B] dark:text-gray-400 inline-flex items-center gap-1">
          {icon} {label}
        </span>
        <label className="inline-flex items-center gap-1 px-2 py-1 rounded text-[10px] font-bold text-white bg-[linear-gradient(135deg,#052E22_0%,#0B5C3A_48%,#22C55E_125%)] cursor-pointer transition-colors">
          {uploading ? (
            <Loader2 size={10} className="animate-spin" />
          ) : (
            <Upload size={10} />
          )}
          {uploading ? 'Uploading…' : 'Upload'}
          <input
            type="file"
            accept={accept}
            onChange={onChange}
            disabled={uploading}
            className="hidden"
          />
        </label>
      </div>
      {/* External URL alternative — paste a link instead of uploading
          to Supabase. Useful when you already host the file elsewhere
          (GitHub Releases, Drive, Dropbox, your own CDN, etc.). */}
      {typeof onUrlChange === 'function' && (
        <div className="mb-2">
          <div className="text-[10px] uppercase tracking-wider text-[#64748B] dark:text-gray-400 flex items-center gap-1 mb-1">
            <Link2 size={10} /> or paste URL
          </div>
          <input
            type="url"
            value={urlValue || ''}
            onChange={(e) => onUrlChange(e.target.value)}
            placeholder={urlPlaceholder || 'https://…'}
            className="input text-[11px]"
          />
          {extraFields}
        </div>
      )}
      {currentUrl ? (
        <div className="flex items-center gap-2 text-[11px] text-[#64748B] dark:text-gray-400 pt-2 border-t border-[#E6EBE8] dark:border-[#1E3327]">
          {isImage ? (
            <img
              src={currentUrl}
              alt=""
              className="w-8 h-8 rounded object-contain bg-[#F1F5F2] dark:bg-[#101F17]"
            />
          ) : null}
          <div className="min-w-0 flex-1">
            {currentName && (
              <div className="font-mono truncate text-[#0B1F14] dark:text-gray-100">
                {currentName}
              </div>
            )}
            {currentSize ? <div>{formatExtSize(currentSize)}</div> : null}
            <a
              href={currentUrl}
              target="_blank"
              rel="noreferrer"
              className="text-[#B45309] dark:text-amber-400 hover:underline inline-flex items-center gap-1 truncate"
            >
              Preview <ExternalLink size={10} />
            </a>
          </div>
        </div>
      ) : (
        <p className="text-[11px] text-[#64748B] dark:text-gray-400 italic">
          No file set yet.
        </p>
      )}
    </div>
  );
}
