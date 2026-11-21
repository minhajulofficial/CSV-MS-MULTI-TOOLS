import React, { useEffect, useState } from 'react';
import { LayoutGrid, Plus, Trash2, Edit3, X, Save, Loader2, Eye, EyeOff } from 'lucide-react';
import { subscribeNavOthersTools, saveNavOthersTool, deleteNavOthersTool, NAV_OTHERS_FALLBACK_KEYS } from '../../services/navOthersToolsService';
import { TOOL_KEYS } from '../../services/userService';
import { useToast } from '../../contexts/ToastContext';
import ConfirmDialog from './ConfirmDialog';
import { ADMIN_THEMES, ADMIN_DISABLED_BTN } from './adminTheme';
import AdminSectionHeader from './AdminSectionHeader';

const ICON_OPTS = ['FileSymlink','Palette','Hash','LayoutGrid','Link2','BadgeCheck','Grid3x3','Dices','Sparkles','Scissors','ImageMinus','SquareStack','Wand2','Puzzle','Eraser','Crown','BarChart3','FileImage'];

// Keys this card must NOT manage: registry tools (TOOL_KEYS) and the
// header fallback keys are placed from the Tool gating list above —
// their header-box docs are synced on Save. This card lists only
// custom Others-box entries (hand-added links with no registry tool).
const MANAGED_ELSEWHERE = new Set([...TOOL_KEYS, ...NAV_OTHERS_FALLBACK_KEYS]);

export default function NavOthersToolsTab() {
  const THEME = ADMIN_THEMES.ai;
  const toast = useToast();
  const [tools, setTools] = useState([]);
  const [loading, setLoading] = useState(true);
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState(null);
  const [saving, setSaving] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState(null);

  useEffect(() => {
    const unsub = subscribeNavOthersTools((list) => { setTools(list.filter((t) => !MANAGED_ELSEWHERE.has(t.key || t.id))); setLoading(false); });
    return unsub;
  }, []);

  function handleNew() {
    setEditing('_new');
    setForm({ key: '', label: '', to: '', icon: 'FileSymlink', order: tools.length, enabled: true });
  }

  function handleEdit(t) {
    setEditing(t.id);
    setForm({ key: t.key || t.id, label: t.label, to: t.to, icon: t.icon, order: t.order, enabled: t.enabled !== false });
  }

  async function handleSave() {
    if (!form.key.trim() || !form.label.trim() || !form.to.trim()) { toast.error('Key, label and link are all required.'); return; }
    const id = form.key.trim().toLowerCase().replace(/[^a-z0-9_-]/g, '-');
    if (MANAGED_ELSEWHERE.has(id)) { toast.error('Registry tools are placed from the Tool gating list above, not here.'); return; }
    setSaving(true);
    try {
      await saveNavOthersTool(id, { ...form, key: id, order: Number(form.order) || 0 });
      setEditing(null); setForm(null);
    } catch (e) { toast.error(e.message); }
    finally { setSaving(false); }
  }

  async function handleDelete(id) {
    setConfirmDeleteId(id);
  }

  async function confirmDeleteTool() {
    const id = confirmDeleteId;
    setConfirmDeleteId(null);
    if (!id) return;
    try {
      await deleteNavOthersTool(id);
      if (editing === id) { setEditing(null); setForm(null); }
    } catch (e) { toast.error(e.message || 'Delete failed'); }
  }

  async function toggleEnabled(t) {
    try {
      await saveNavOthersTool(t.id, { ...t, enabled: t.enabled === false ? true : false });
    } catch (e) { toast.error(e.message || 'Update failed'); }
  }

  if (loading) return <div className="flex items-center justify-center py-10"><Loader2 size={16} className="animate-spin text-[#22C55E]" /><span className="ml-2 text-xs text-[#64748B] dark:text-gray-400">Loading…</span></div>;

  return (
    <div className="space-y-4">
      <AdminSectionHeader
        theme={THEME}
        icon={LayoutGrid}
        title="Others Tools box — custom entries"
        tagline="Extra links in the header dropdown's Others Tools box that are not registry tools. Registry tools are placed from the Tool gating list above."
        actions={(
          <>
            <button type="button" onClick={handleNew} className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[12px] text-[11px] font-bold ${THEME.primaryBtn}`}><Plus size={12} /> Add tool</button>
          </>
        )}
      />

      {editing && form && (
        <div className="rounded-[20px] bg-white dark:bg-[#101F17] border border-[#E6EBE8] dark:border-[#1E3327] p-4 space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-[#0B1F14] dark:text-gray-100">{editing === '_new' ? 'New tool' : `Edit: ${editing}`}</span>
            <button type="button" onClick={() => { setEditing(null); setForm(null); }} className="p-1 text-[#64748B] dark:text-gray-400 hover:text-gray-700"><X size={14} /></button>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <label className="text-[11px] font-bold text-[#0B1F14] dark:text-gray-100">Key
              <input value={form.key} onChange={(e) => setForm({ ...form, key: e.target.value })} disabled={editing !== '_new'} placeholder="myTool" className={`mt-1 w-full px-3 py-2 rounded-[12px] border border-[#E6EBE8] dark:border-[#1E3327] bg-white dark:bg-[#0F1F16] text-xs text-[#0B1F14] dark:text-gray-100 placeholder:text-[#94A3B8] focus:outline-none focus:border-[#86EFAC] focus:ring-2 focus:ring-[rgba(34,197,94,0.12)] ${ADMIN_DISABLED_BTN}`} />
            </label>
            <label className="text-[11px] font-bold text-[#0B1F14] dark:text-gray-100">Order
              <input type="number" value={form.order} onChange={(e) => setForm({ ...form, order: e.target.value })} className="mt-1 w-full px-3 py-2 rounded-[12px] border border-[#E6EBE8] dark:border-[#1E3327] bg-white dark:bg-[#0F1F16] text-xs text-[#0B1F14] dark:text-gray-100 placeholder:text-[#94A3B8] focus:outline-none focus:border-[#86EFAC] focus:ring-2 focus:ring-[rgba(34,197,94,0.12)]" />
            </label>
            <label className="text-[11px] font-bold text-[#0B1F14] dark:text-gray-100">Label
              <input value={form.label} onChange={(e) => setForm({ ...form, label: e.target.value })} placeholder="My Tool" className="mt-1 w-full px-3 py-2 rounded-[12px] border border-[#E6EBE8] dark:border-[#1E3327] bg-white dark:bg-[#0F1F16] text-xs text-[#0B1F14] dark:text-gray-100 placeholder:text-[#94A3B8] focus:outline-none focus:border-[#86EFAC] focus:ring-2 focus:ring-[rgba(34,197,94,0.12)] font-semibold" />
            </label>
            <label className="text-[11px] font-bold text-[#0B1F14] dark:text-gray-100">Route
              <input value={form.to} onChange={(e) => setForm({ ...form, to: e.target.value })} placeholder="/tools/my-tool" className="mt-1 w-full px-3 py-2 rounded-[12px] border border-[#E6EBE8] dark:border-[#1E3327] bg-white dark:bg-[#0F1F16] text-xs text-[#0B1F14] dark:text-gray-100 placeholder:text-[#94A3B8] focus:outline-none focus:border-[#86EFAC] focus:ring-2 focus:ring-[rgba(34,197,94,0.12)]" />
            </label>
            <label className="text-[11px] font-bold text-[#0B1F14] dark:text-gray-100">Icon
              <select value={form.icon} onChange={(e) => setForm({ ...form, icon: e.target.value })} className="mt-1 w-full px-3 py-2 rounded-[12px] border border-[#E6EBE8] dark:border-[#1E3327] bg-white dark:bg-[#0F1F16] text-xs text-[#0B1F14] dark:text-gray-100 placeholder:text-[#94A3B8] focus:outline-none focus:border-[#86EFAC] focus:ring-2 focus:ring-[rgba(34,197,94,0.12)]">
                {ICON_OPTS.map((ic) => <option key={ic} value={ic}>{ic}</option>)}
              </select>
            </label>
            <label className="text-[11px] font-bold text-[#0B1F14] dark:text-gray-100 flex items-center gap-2 mt-6">
              <input type="checkbox" checked={form.enabled} onChange={(e) => setForm({ ...form, enabled: e.target.checked })} /> Enabled
            </label>
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => { setEditing(null); setForm(null); }} className="px-4 py-2 rounded-[12px] border border-[#E6EBE8] dark:border-[#1E3327] text-xs font-bold text-[#0B1F14] dark:text-gray-100">Cancel</button>
            <button type="button" onClick={handleSave} disabled={saving || !form.key.trim() || !form.label.trim()} className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-[12px] ${ADMIN_DISABLED_BTN} text-xs font-bold ${THEME.primaryBtn}`}>{saving ? <Loader2 size={12} className="animate-spin" /> : <Save size={12} />} Save</button>
          </div>
        </div>
      )}

      <div className="space-y-2">
        {[...tools].sort((a,b) => (a.order||0)-(b.order||0)).map((t) => (
          <div key={t.id} className={`flex items-center gap-3 p-3 rounded-[20px] border ${t.enabled === false ? 'bg-white dark:bg-[#0F1F16] border-[#E6EBE8] dark:border-[#1E3327] opacity-60' : 'bg-white dark:bg-[#101F17] border-[#E6EBE8] dark:border-[#1E3327]'}`}>
            <span className="text-[11px] font-bold text-[#64748B] dark:text-gray-400 w-6 text-center">{t.order}</span>
            <div className="flex-1 min-w-0">
              <p className="text-xs font-bold text-[#0B1F14] dark:text-gray-100 truncate">{t.label} <span className="text-[10px] font-mono bg-[#F0FDF4] dark:bg-[#0F1F16] text-[#15803D] dark:text-[#86EFAC] rounded px-1.5 py-0.5">· {t.key}</span></p>
              <p className="text-[11px] text-[#64748B] dark:text-gray-400 truncate">{t.to} · {t.icon}</p>
            </div>
            <button type="button" onClick={() => toggleEnabled(t)} className={`p-1.5 rounded-[12px] ${t.enabled === false ? 'text-[#64748B] dark:text-gray-400 hover:bg-[#F8FAF8]' : 'text-[#B45309] dark:text-amber-400 hover:bg-[#F0FDF4]'}`} title={t.enabled === false ? 'Disabled' : 'Enabled'}>{t.enabled === false ? <EyeOff size={14} /> : <Eye size={14} />}</button>
            <button type="button" onClick={() => handleEdit(t)} className="p-1.5 text-[#64748B] dark:text-gray-400 hover:text-[#B45309] dark:hover:text-amber-400"><Edit3 size={14} /></button>
            <button type="button" onClick={() => handleDelete(t.id)} className="p-1.5 text-[#64748B] dark:text-gray-400 hover:text-red-500"><Trash2 size={14} /></button>
          </div>
        ))}
        {!tools.length && <p className="text-xs text-[#64748B] dark:text-gray-400 text-center py-6">No custom entries — Add tool to add an extra link to the Others Tools box.</p>}
      </div>

      <ConfirmDialog
        open={!!confirmDeleteId}
        title="Delete tool?"
        message="Delete this custom entry from the Others Tools box?"
        confirmLabel="Delete"
        danger
        onConfirm={confirmDeleteTool}
        onCancel={() => setConfirmDeleteId(null)}
      />
    </div>
  );
}
