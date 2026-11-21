import React, { useEffect, useState } from 'react';
import { LayoutGrid, Plus, Trash2, Edit3, X, Save, Loader2, Eye, EyeOff } from 'lucide-react';
import { subscribeNavOthersTools, saveNavOthersTool, deleteNavOthersTool, seedDefaultOthersTools } from '../../services/navOthersToolsService';
import { useToast } from '../../contexts/ToastContext';
import ConfirmDialog from './ConfirmDialog';
import { ADMIN_THEMES } from './adminTheme';
import AdminSectionHeader from './AdminSectionHeader';

const ICON_OPTS = ['FileSymlink','Palette','Hash','LayoutGrid','Link2','BadgeCheck','Grid3x3','Dices','Sparkles','Scissors','ImageMinus','SquareStack','Wand2','Puzzle','Eraser','Crown','BarChart3','FileImage'];

export default function NavOthersToolsTab() {
  const THEME = ADMIN_THEMES.content;
  const toast = useToast();
  const [tools, setTools] = useState([]);
  const [loading, setLoading] = useState(true);
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState(null);
  const [saving, setSaving] = useState(false);
  const [seeding, setSeeding] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState(null);

  useEffect(() => {
    const unsub = subscribeNavOthersTools((list) => { setTools(list); setLoading(false); });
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
    setSaving(true);
    try {
      const id = form.key.trim().toLowerCase().replace(/[^a-z0-9_-]/g, '-');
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

  async function handleSeed() {
    setSeeding(true);
    try { await seedDefaultOthersTools(); } catch (e) { toast.error(e.message); }
    finally { setSeeding(false); }
  }

  if (loading) return <div className="flex items-center justify-center py-10"><Loader2 size={16} className="animate-spin text-amber-500" /><span className="ml-2 text-xs text-gray-500">Loading…</span></div>;

  return (
    <div className="space-y-4">
      <AdminSectionHeader
        theme={THEME}
        icon={LayoutGrid}
        title="Others Tools"
        tagline="This is the dropdown/grid under header TOOLS → Others Tools and sidebar popup. Add/remove, on/off, reorder, icon change."
        actions={(
          <>
            <button type="button" onClick={handleSeed} disabled={seeding} className="px-3 py-1.5 rounded-lg border border-amber-200 dark:border-amber-800 text-amber-700 dark:text-amber-300 text-[11px] font-bold hover:bg-amber-50 dark:hover:bg-amber-900/20 disabled:opacity-50">{seeding ? <Loader2 size={11} className="animate-spin inline" /> : tools.length === 0 ? 'Seed defaults' : 'Re-seed missing'}</button>
            <button type="button" onClick={handleNew} className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-[11px] font-bold ${THEME.primaryBtn}`}><Plus size={12} /> Add tool</button>
          </>
        )}
      />

      {editing && form && (
        <div className="rounded-2xl bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-700 p-4 space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-gray-800 dark:text-gray-100">{editing === '_new' ? 'New tool' : `Edit: ${editing}`}</span>
            <button type="button" onClick={() => { setEditing(null); setForm(null); }} className="p-1 text-gray-400 hover:text-gray-700"><X size={14} /></button>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <label className="text-[11px] font-bold text-gray-600 dark:text-gray-300">Key
              <input value={form.key} onChange={(e) => setForm({ ...form, key: e.target.value })} disabled={editing !== '_new'} placeholder="myTool" className="mt-1 w-full px-3 py-2 rounded-lg border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 text-xs disabled:opacity-60" />
            </label>
            <label className="text-[11px] font-bold text-gray-600 dark:text-gray-300">Order
              <input type="number" value={form.order} onChange={(e) => setForm({ ...form, order: e.target.value })} className="mt-1 w-full px-3 py-2 rounded-lg border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 text-xs" />
            </label>
            <label className="text-[11px] font-bold text-gray-600 dark:text-gray-300">Label
              <input value={form.label} onChange={(e) => setForm({ ...form, label: e.target.value })} placeholder="My Tool" className="mt-1 w-full px-3 py-2 rounded-lg border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 text-xs font-semibold" />
            </label>
            <label className="text-[11px] font-bold text-gray-600 dark:text-gray-300">Route
              <input value={form.to} onChange={(e) => setForm({ ...form, to: e.target.value })} placeholder="/tools/my-tool" className="mt-1 w-full px-3 py-2 rounded-lg border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 text-xs" />
            </label>
            <label className="text-[11px] font-bold text-gray-600 dark:text-gray-300">Icon
              <select value={form.icon} onChange={(e) => setForm({ ...form, icon: e.target.value })} className="mt-1 w-full px-3 py-2 rounded-lg border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 text-xs">
                {ICON_OPTS.map((ic) => <option key={ic} value={ic}>{ic}</option>)}
              </select>
            </label>
            <label className="text-[11px] font-bold text-gray-600 dark:text-gray-300 flex items-center gap-2 mt-6">
              <input type="checkbox" checked={form.enabled} onChange={(e) => setForm({ ...form, enabled: e.target.checked })} /> Enabled
            </label>
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => { setEditing(null); setForm(null); }} className="px-4 py-2 rounded-lg border border-gray-200 dark:border-gray-700 text-xs font-bold text-gray-600">Cancel</button>
            <button type="button" onClick={handleSave} disabled={saving || !form.key.trim() || !form.label.trim()} className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-lg disabled:opacity-50 text-xs font-bold ${THEME.primaryBtn}`}>{saving ? <Loader2 size={12} className="animate-spin" /> : <Save size={12} />} Save</button>
          </div>
        </div>
      )}

      <div className="space-y-2">
        {[...tools].sort((a,b) => (a.order||0)-(b.order||0)).map((t) => (
          <div key={t.id} className={`flex items-center gap-3 p-3 rounded-2xl border ${t.enabled === false ? 'bg-gray-50 dark:bg-gray-900/50 border-gray-200 dark:border-gray-800 opacity-60' : 'bg-white dark:bg-gray-900 border-gray-200 dark:border-gray-700'}`}>
            <span className="text-[11px] font-bold text-gray-400 w-6 text-center">{t.order}</span>
            <div className="flex-1 min-w-0">
              <p className="text-xs font-bold text-gray-900 dark:text-white truncate">{t.label} <span className="text-[10px] font-normal text-gray-400">· {t.key}</span></p>
              <p className="text-[11px] text-gray-500 truncate">{t.to} · {t.icon}</p>
            </div>
            <button type="button" onClick={() => toggleEnabled(t)} className={`p-1.5 rounded-lg ${t.enabled === false ? 'text-gray-400 hover:bg-gray-100' : 'text-amber-600 hover:bg-amber-50'}`} title={t.enabled === false ? 'Disabled' : 'Enabled'}>{t.enabled === false ? <EyeOff size={14} /> : <Eye size={14} />}</button>
            <button type="button" onClick={() => handleEdit(t)} className="p-1.5 text-gray-400 hover:text-amber-600"><Edit3 size={14} /></button>
            <button type="button" onClick={() => handleDelete(t.id)} className="p-1.5 text-gray-400 hover:text-red-500"><Trash2 size={14} /></button>
          </div>
        ))}
        {!tools.length && <p className="text-xs text-gray-400 text-center py-6">No tools — click “Seed defaults” to load the 8 default tools, or Add tool.</p>}
      </div>

      <ConfirmDialog
        open={!!confirmDeleteId}
        title="Delete tool?"
        message="Delete this tool from Others Tools?"
        confirmLabel="Delete"
        danger
        onConfirm={confirmDeleteTool}
        onCancel={() => setConfirmDeleteId(null)}
      />
    </div>
  );
}
