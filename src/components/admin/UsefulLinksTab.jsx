// Admin UI for managing the Useful Links catalog.
//
// Renders a table of all known links (seed + Firestore) with edit /
// delete actions, plus an inline form for creating new ones. Persists
// metadata in the Firestore `usefulLinks` collection — the public page
// at /tools/useful-links reads the same collection.

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Link2,
  Plus,
  Pencil,
  Trash2,
  Save,
  X,
  Loader2,
  RefreshCw,
  Star,
  Eye,
  EyeOff,
  ExternalLink,
  Info,
} from 'lucide-react';
import { useToast } from '../../contexts/ToastContext';
import ConfirmDialog from './ConfirmDialog';
import { ADMIN_THEMES, ADMIN_DISABLED_BTN } from './adminTheme';
import AdminSectionHeader from './AdminSectionHeader';
import {
  listAllUsefulLinks,
  saveUsefulLink,
  deleteUsefulLink,
  linkSlugify,
} from '../../services/usefulLinksService';

const EMPTY_FORM = {
  id: '',
  name: '',
  shortDescription: '',
  description: '',
  url: '',
  logoUrl: '',
  category: '',
  featured: false,
  published: true,
};

export default function UsefulLinksTab() {
  const THEME = ADMIN_THEMES.content;
  const toast = useToast();
  const [links, setLinks] = useState([]);
  const [loading, setLoading] = useState(true);
  const [editing, setEditing] = useState(null); // id of row being edited, or 'new'
  const [form, setForm] = useState(EMPTY_FORM);
  const [saving, setSaving] = useState(false);
  const [confirmDeleteLink, setConfirmDeleteLink] = useState(null);

  const refresh = useCallback(async () => {
    setLoading(true);
    try {
      const list = await listAllUsefulLinks();
      setLinks(list);
    } catch (e) {
      toast.error(e?.message || 'Failed to load links.');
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

  function startEdit(link) {
    setEditing(link.id);
    setForm({
      id: link.id,
      name: link.name || '',
      shortDescription: link.shortDescription || '',
      description: link.description || '',
      url: link.url || '',
      logoUrl: link.logoUrl || '',
      category: link.category || '',
      featured: !!link.featured,
      published: link.published !== false,
    });
  }

  function cancelEdit() {
    setEditing(null);
    setForm(EMPTY_FORM);
  }

  function updateField(key, value) {
    setForm((prev) => {
      const next = { ...prev, [key]: value };
      if (key === 'name' && editing === 'new' && !prev.id) {
        next.id = linkSlugify(value);
      }
      return next;
    });
  }

  async function handleSave() {
    if (!form.id) {
      toast.error('Link id is required.');
      return;
    }
    if (!form.name) {
      toast.error('Name is required.');
      return;
    }
    if (!form.url) {
      toast.error('URL is required.');
      return;
    }
    setSaving(true);
    try {
      const payload = {
        name: form.name.trim(),
        shortDescription: form.shortDescription.trim(),
        description: form.description.trim(),
        url: form.url.trim(),
        logoUrl: form.logoUrl.trim(),
        category: form.category.trim(),
        featured: !!form.featured,
        published: !!form.published,
      };
      await saveUsefulLink(form.id, payload);
      toast.success(`Saved ${form.name}.`);
      cancelEdit();
      refresh();
    } catch (e) {
      toast.error(e?.message || 'Failed to save link.');
    }
    setSaving(false);
  }

  async function handleDelete(link) {
    setConfirmDeleteLink(link);
  }

  async function confirmDeleteLinkItem() {
    const link = confirmDeleteLink;
    setConfirmDeleteLink(null);
    if (!link) return;
    try {
      await deleteUsefulLink(link.id);
      toast.success('Link deleted.');
      refresh();
    } catch (e) {
      toast.error(e?.message || 'Failed to delete.');
    }
  }

  const isEditing = editing !== null;

  return (
    <div className="space-y-4">
      <AdminSectionHeader
        theme={THEME}
        icon={Link2}
        title="Useful Links"
        tagline="Link cards visible at /tools/useful-links"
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
                <Plus size={12} /> New link
              </button>
            )}
          </>
        )}
      />

      {isEditing && (
        <LinkForm
          form={form}
          updateField={updateField}
          onSave={handleSave}
          onCancel={cancelEdit}
          saving={saving}
          isNew={editing === 'new'}
        />
      )}

      <LinksTable
        links={links}
        loading={loading}
        onEdit={startEdit}
        onDelete={handleDelete}
      />

      <ConfirmDialog
        open={!!confirmDeleteLink}
        title="Delete link?"
        message={confirmDeleteLink ? (confirmDeleteLink.seed
          ? `"${confirmDeleteLink.name}" is a built-in seed link. Deleting only removes the Firestore overrides — the seed default will still show on /tools/useful-links. Continue?`
          : `Delete "${confirmDeleteLink.name}"? This removes the link. Cannot be undone.`) : ''}
        confirmLabel="Delete"
        danger
        onConfirm={confirmDeleteLinkItem}
        onCancel={() => setConfirmDeleteLink(null)}
      />
    </div>
  );
}

function LinksTable({ links, loading, onEdit, onDelete }) {
  const rows = useMemo(() => links || [], [links]);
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
        No links yet. Click "New link" to add one.
      </div>
    );
  }
  return (
    <div className="overflow-x-auto rounded-[16px] border border-[#E6EBE8] dark:border-[#1E3327] bg-white dark:bg-[#101F17] shadow-sm">
      <table className="w-full text-sm">
        <thead className="bg-[#F8FAF8] dark:bg-[#0F1F16] text-[10.5px] uppercase tracking-wider text-[#94A3B8] dark:text-gray-400">
          <tr>
            <th className="text-left px-3 py-2.5 font-bold">Link</th>
            <th className="text-left px-3 py-2.5 font-bold">URL</th>
            <th className="text-left px-3 py-2.5 font-bold">Category</th>
            <th className="text-left px-3 py-2.5 font-bold">Status</th>
            <th className="text-right px-3 py-2.5 font-bold">Actions</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-[#E6EBE8] dark:divide-[#1E3327]">
          {rows.map((link) => (
            <tr
              key={link.id}
              className="hover:bg-[#F8FDF9] dark:hover:bg-[#0F1F16]/40 transition-colors"
            >
              <td className="px-3 py-2.5">
                <div className="flex items-center gap-2">
                  <div className="w-8 h-8 rounded-[12px] bg-gradient-to-br from-[#FFEDD5] to-[#FED7AA] text-[#C2410C] dark:from-[#431407] dark:to-[#7C2D12] dark:text-[#FDBA74] overflow-hidden flex items-center justify-center shrink-0">
                    {link.logoUrl ? (
                      <img src={link.logoUrl} alt="" className="w-full h-full object-contain" />
                    ) : (
                      <Link2 size={14} className="text-[#C2410C] dark:text-[#FDBA74]" />
                    )}
                  </div>
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <span className="font-bold text-xs text-[#0B1F14] dark:text-gray-100 truncate">
                        {link.name}
                      </span>
                      {link.featured && (
                        <Star size={10} className="text-amber-500 fill-current" />
                      )}
                      {link.seed && (
                        <span className="text-[9px] font-bold uppercase tracking-wider px-1 rounded bg-blue-100 dark:bg-blue-900/30 text-blue-700 dark:text-blue-300">
                          Seed
                        </span>
                      )}
                    </div>
                    <div className="text-[10px] font-mono bg-[#F0FDF4] dark:bg-[#0F1F16] text-[#15803D] dark:text-[#86EFAC] rounded px-1.5 py-0.5 inline-block">
                      {link.id}
                    </div>
                  </div>
                </div>
              </td>
              <td className="px-3 py-2.5">
                <a
                  href={link.url}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 text-xs text-[#B45309] dark:text-amber-400 hover:underline max-w-[220px] truncate"
                >
                  <ExternalLink size={10} />
                  <span className="truncate">{link.url}</span>
                </a>
              </td>
              <td className="px-3 py-2.5 text-xs text-[#0B1F14] dark:text-gray-100">
                {link.category || '—'}
              </td>
              <td className="px-3 py-2.5">
                {link.published !== false ? (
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
                  <button
                    type="button"
                    onClick={() => onEdit(link)}
                    className="p-1.5 rounded text-[#64748B] dark:text-gray-400 hover:text-[#B45309] dark:hover:text-amber-400 hover:bg-[#F0FDF4] dark:hover:bg-green-900/20 transition-colors"
                    title="Edit"
                  >
                    <Pencil size={13} />
                  </button>
                  <button
                    type="button"
                    onClick={() => onDelete(link)}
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

function LinkForm({ form, updateField, onSave, onCancel, saving, isNew }) {
  return (
    <div className="rounded-[20px] bg-white dark:bg-[#101F17] border border-[#E6EBE8] dark:border-[#1E3327] shadow-sm p-5">
      <div className="flex items-center justify-between mb-4">
        <h3 className="text-sm font-display font-bold text-[#0B1F14] dark:text-gray-100">
          {isNew ? 'New link' : `Edit · ${form.name || form.id}`}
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
            placeholder="Resourify"
            className="input"
          />
        </Field>
        <Field label="Id (slug)" required>
          <input
            type="text"
            value={form.id}
            onChange={(e) => updateField('id', linkSlugify(e.target.value))}
            disabled={!isNew}
            placeholder="resourify"
            className={`input font-mono ${ADMIN_DISABLED_BTN}`}
          />
        </Field>
        <Field label="URL" required>
          <input
            type="url"
            value={form.url}
            onChange={(e) => updateField('url', e.target.value)}
            placeholder="https://example.com"
            className="input font-mono"
          />
        </Field>
        <Field label="Logo URL (site logo / favicon, optional)">
          <input
            type="url"
            value={form.logoUrl}
            onChange={(e) => updateField('logoUrl', e.target.value)}
            placeholder="https://example.com/icon.png"
            className="input font-mono"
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
            placeholder="Detailed description"
            className="input h-20 resize-y"
          />
        </Field>
      </div>

      <div className="mt-3">
        <Field label="Category">
          <input
            type="text"
            value={form.category}
            onChange={(e) => updateField('category', e.target.value)}
            placeholder="Research, Resources, Automation…"
            className="input"
          />
        </Field>
      </div>

      <div className="mt-3 rounded-[12px] border border-blue-200 dark:border-blue-900/40 bg-blue-50/30 dark:bg-blue-900/10 px-3 py-2 text-[11px] text-blue-700 dark:text-blue-300 inline-flex items-start gap-1.5">
        <Info size={12} className="shrink-0 mt-0.5" />
        <span>
          Leave the logo URL empty to show the default link icon. For site logos, use
          Google's favicon service, e.g. <code className="font-mono bg-[#F0FDF4] dark:bg-[#0F1F16] text-[#15803D] dark:text-[#86EFAC] rounded px-1 py-0.5">https://www.google.com/s2/favicons?domain=resourify.com&amp;sz=64</code>.
        </span>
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