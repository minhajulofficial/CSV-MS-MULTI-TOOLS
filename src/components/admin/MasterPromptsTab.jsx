import React, { useState, useEffect } from 'react';
import {
  Sparkles, Plus, Trash2, Save, Loader2, Edit3, X, Check, Wand2,
} from 'lucide-react';
import { subscribeMasterPrompts, createMasterPrompt, updateMasterPrompt, deleteMasterPrompt } from '../../services/masterPromptService';
import { useToast } from '../../contexts/ToastContext';
import ConfirmDialog from './ConfirmDialog';
import { ADMIN_THEMES, ADMIN_DISABLED_BTN } from './adminTheme';
import AdminSectionHeader from './AdminSectionHeader';

export default function MasterPromptsTab({ currentUser }) {
  const THEME = ADMIN_THEMES.content;
  const [prompts, setPrompts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [editing, setEditing] = useState(null);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({ title: '', description: '', systemPrompt: '', isActive: true });
  const [confirmDeleteId, setConfirmDeleteId] = useState(null);
  const toast = useToast();

  useEffect(() => {
    const unsub = subscribeMasterPrompts((data) => {
      setPrompts(data);
      setLoading(false);
    }, (err) => {
      // Keep the last-good list (the service only wipes it when no
      // onError is given) and surface the failure instead of going blank.
      setLoading(false);
      toast.error('Failed to load master prompts: ' + (err?.message || 'unknown error'));
    });
    return unsub;
  }, [toast]);

  function handleNew() {
    setEditing('new');
    setForm({ title: '', description: '', systemPrompt: '', isActive: true });
  }

  function handleEdit(mp) {
    setEditing(mp.id);
    setForm({ title: mp.title, description: mp.description, systemPrompt: mp.systemPrompt, isActive: mp.isActive !== false });
  }

  function handleCancel() {
    setEditing(null);
    setForm({ title: '', description: '', systemPrompt: '', isActive: true });
  }

  async function handleSave() {
    if (!form.title.trim() || !form.systemPrompt.trim()) {
      return;
    }
    setSaving(true);
    try {
      if (editing === 'new') {
        await createMasterPrompt({ ...form, createdBy: currentUser?.email || null });
      } else {
        await updateMasterPrompt(editing, form);
      }
      handleCancel();
      toast.success('Master prompt saved');
    } catch (err) {
      console.error('Failed to save master prompt:', err);
      toast.error('Failed to save master prompt: ' + (err?.message || 'unknown error'));
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete(id) {
    setConfirmDeleteId(id);
  }

  async function confirmDeletePrompt() {
    const id = confirmDeleteId;
    setConfirmDeleteId(null);
    if (!id) return;
    try {
      await deleteMasterPrompt(id);
      if (editing === id) handleCancel();
      toast.success('Master prompt deleted');
    } catch (err) {
      console.error('Failed to delete master prompt:', err);
      toast.error('Failed to delete master prompt: ' + (err?.message || 'unknown error'));
    }
  }

  async function handleToggleActive(mp) {
    try {
      await updateMasterPrompt(mp.id, { isActive: mp.isActive === false });
      toast.success(mp.isActive === false ? 'Master prompt activated' : 'Master prompt deactivated');
    } catch (err) {
      console.error('Failed to toggle active:', err);
      toast.error('Failed to update master prompt: ' + (err?.message || 'unknown error'));
    }
  }

  if (loading) {
    return (
      <div className="flex items-center justify-center py-12">
        <Loader2 size={20} className="animate-spin text-[#22C55E]" />
        <span className="ml-2 text-sm text-[#64748B] dark:text-gray-400">Loading master prompts...</span>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <AdminSectionHeader
        theme={THEME}
        icon={Wand2}
        title="Master Prompts"
        tagline="Manage interactive prompt templates for the Auto Engine."
        actions={(
          <button type="button" onClick={handleNew} className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[12px] text-[10px] font-bold transition-colors ${THEME.primaryBtn}`}>
            <Plus size={12} /> Add Master Prompt
          </button>
        )}
      />

      {editing && (
        <div className="rounded-[20px] bg-white dark:bg-[#101F17] border border-[#E6EBE8] dark:border-[#1E3327] p-4 space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-display font-bold text-[#0B1F14] dark:text-gray-100">{editing === 'new' ? 'New Master Prompt' : 'Edit Master Prompt'}</span>
            <button type="button" onClick={handleCancel} className="text-[#64748B] dark:text-gray-400 hover:text-[#0B1F14] dark:text-gray-100 dark:hover:text-gray-200"><X size={14} /></button>
          </div>
          <input type="text" value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} placeholder="Title (e.g., Halloween Object Bundle)" className="w-full px-3 py-2 rounded-[12px] bg-white dark:bg-[#0F1F16] border border-[#E6EBE8] dark:border-[#1E3327] text-[11px] text-[#0B1F14] dark:text-gray-100 placeholder:text-[#94A3B8] focus:outline-none focus:border-[#86EFAC] focus:ring-2 focus:ring-[rgba(34,197,94,0.12)]" />
          <textarea value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} placeholder="Short description for users" rows={2} className="w-full px-3 py-2 rounded-[12px] bg-white dark:bg-[#0F1F16] border border-[#E6EBE8] dark:border-[#1E3327] text-[11px] text-[#0B1F14] dark:text-gray-100 placeholder:text-[#94A3B8] focus:outline-none focus:border-[#86EFAC] focus:ring-2 focus:ring-[rgba(34,197,94,0.12)] resize-none" />
          <textarea value={form.systemPrompt} onChange={(e) => setForm({ ...form, systemPrompt: e.target.value })} placeholder="System prompt (the master prompt that guides the AI)" rows={10} className="w-full px-3 py-2 rounded-[12px] bg-white dark:bg-[#0F1F16] border border-[#E6EBE8] dark:border-[#1E3327] text-[11px] font-mono focus:outline-none focus:ring-2 focus:ring-[rgba(34,197,94,0.12)] resize-y" />
          <div className="flex items-center gap-3">
            <label className="flex items-center gap-1.5 cursor-pointer">
              <input type="checkbox" checked={form.isActive} onChange={(e) => setForm({ ...form, isActive: e.target.checked })} className="rounded border-[#DDE6DF] text-[#22C55E] focus:ring-[#86EFAC]" />
              <span className="text-[10px] font-semibold text-[#0B1F14] dark:text-gray-100 dark:text-gray-400">Active (visible to users)</span>
            </label>
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={handleCancel} className="px-3 py-1.5 rounded-[12px] border border-[#E6EBE8] dark:border-[#1E3327] text-[10px] font-bold text-[#0B1F14] dark:text-gray-100 dark:text-gray-400 hover:bg-[#F8FDF9] dark:hover:bg-[#0F1F16]">Cancel</button>
            <button type="button" onClick={handleSave} disabled={saving || !form.title.trim() || !form.systemPrompt.trim()} className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[12px] ${ADMIN_DISABLED_BTN} text-[10px] font-bold transition-colors ${THEME.primaryBtn}`}>
              {saving ? <Loader2 size={11} className="animate-spin" /> : <Save size={11} />}
              {editing === 'new' ? 'Create' : 'Save'}
            </button>
          </div>
        </div>
      )}

      <div className="space-y-2">
        {prompts.map((mp) => (
          <div key={mp.id} className="flex items-start gap-3 p-3 rounded-[20px] bg-white dark:bg-[#101F17] border border-[#E6EBE8] dark:border-[#1E3327]">
            <div className="flex-1 min-w-0">
              <div className="flex items-center gap-2">
                <Sparkles size={12} className="text-[#B45309] dark:text-amber-400 shrink-0" />
                <span className="text-[11px] font-display font-bold text-[#0B1F14] dark:text-gray-100">{mp.title}</span>
                <span className={`px-1.5 py-0.5 rounded text-[8px] font-bold uppercase ${mp.isActive !== false ? 'bg-green-50 text-green-600 border border-green-200' : 'bg-[#F1F5F2] dark:bg-[#1E3327] text-[#64748B] dark:text-gray-400 border border-[#E6EBE8] dark:border-[#1E3327]'}`}>
                  {mp.isActive !== false ? 'Active' : 'Inactive'}
                </span>
              </div>
              {mp.description && <p className="text-[9px] text-[#64748B] dark:text-gray-400 mt-1 line-clamp-2">{mp.description}</p>}
              <p className="text-[9px] mt-1 font-mono line-clamp-2 bg-[#052E22] dark:bg-black text-[#A7F3C7] rounded-[14px] px-2 py-1.5">{mp.systemPrompt?.substring(0, 120)}...</p>
            </div>
            <div className="flex items-center gap-1 shrink-0">
              <button type="button" onClick={() => handleToggleActive(mp)} className={`p-1.5 rounded-[12px] transition-colors ${mp.isActive !== false ? 'text-green-600 hover:bg-[#F0FDF4] dark:hover:bg-green-900/20' : 'text-[#64748B] dark:text-gray-400 hover:bg-[#F8FDF9] dark:hover:bg-[#0F1F16]'}`} title={mp.isActive !== false ? 'Deactivate' : 'Activate'}>
                {mp.isActive !== false ? <Check size={12} /> : <X size={12} />}
              </button>
              <button type="button" onClick={() => handleEdit(mp)} className="p-1.5 rounded-[12px] text-[#64748B] dark:text-gray-400 hover:text-blue-600 hover:bg-blue-50 dark:hover:bg-blue-900/20 transition-colors"><Edit3 size={12} /></button>
              <button type="button" onClick={() => handleDelete(mp.id)} className="p-1.5 rounded-[12px] text-[#64748B] dark:text-gray-400 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-900/20 transition-colors"><Trash2 size={12} /></button>
            </div>
          </div>
        ))}
        {!prompts.length && (
          <div className="text-center py-8 text-[11px] text-[#64748B] dark:text-gray-400">
            No master prompts yet. Click "Add Master Prompt" to create one.
          </div>
        )}
      </div>

      <ConfirmDialog
        open={!!confirmDeleteId}
        title="Delete master prompt?"
        message="Delete this master prompt?"
        confirmLabel="Delete"
        danger
        onConfirm={confirmDeletePrompt}
        onCancel={() => setConfirmDeleteId(null)}
      />
    </div>
  );
}
