import React, { useEffect, useState } from 'react';
import {
  BookOpen, Plus, Trash2, Save, Loader2, Edit3, X, GripVertical, ExternalLink,
} from 'lucide-react';
import { subscribeToolGuides, saveToolGuide, deleteToolGuide, ytEmbedUrl } from '../../services/toolGuideService';
import TOOL_GUIDE_SEED, { SEED_GUIDE_ICONS } from '../../data/toolGuide';
import { useToast } from '../../contexts/ToastContext';
import ConfirmDialog from './ConfirmDialog';
import { ADMIN_THEMES, ADMIN_DISABLED_BTN } from './adminTheme';
import AdminSectionHeader from './AdminSectionHeader';

const CATEGORY_OPTS = ['Metadata & AI', 'Image Editing', 'Vector & Art', 'Design', 'Research & Links', 'General'];
const ICON_OPTS = ['Sparkles','Scissors','ImageMinus','FileSymlink','BadgeCheck','SquareStack','Palette','Hash','LayoutGrid','Wand2','Grid3x3','Dices','Link2','Eraser','Crown','BarChart3','Puzzle'];
const COLOR_OPTS = [
  'from-emerald-500 to-teal-500', 'from-sky-500 to-blue-500', 'from-violet-500 to-purple-500',
  'from-rose-500 to-pink-500', 'from-amber-500 to-orange-500', 'from-gray-500 to-gray-600',
];

function emptyGuide(order = 0) {
  return {
    key: '', category: 'General', icon: 'Sparkles', color: 'from-emerald-500 to-teal-500',
    order, route: '', access: 'free',
    en: { name: '', tagline: '', what: '', how: [''], options: [{ label: '', desc: '' }] },
    bn: { name: '', tagline: '', what: '', how: [''], options: [{ label: '', desc: '' }] },
    videoUrlEn: '', videoUrlBn: '',
  };
}

export default function ToolGuidesAdminTab() {
  const THEME = ADMIN_THEMES.content;
  const toast = useToast();
  const [guides, setGuides] = useState([]);
  const [loading, setLoading] = useState(true);
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState(null);
  const [tab, setTab] = useState('en');
  const [saving, setSaving] = useState(false);
  const [seeding, setSeeding] = useState(false);
  const [confirmSeed, setConfirmSeed] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState(null);

  useEffect(() => {
    const unsub = subscribeToolGuides((list) => {
      setGuides(list);
      setLoading(false);
    });
    return unsub;
  }, []);

  function handleNew() {
    setEditing('_new');
    setForm(emptyGuide(guides.length));
    setTab('en');
  }

  function handleEdit(g) {
    setEditing(g.id || g.key);
    setForm({
      key: g.key, category: g.category, icon: g.icon, color: g.color, order: g.order, route: g.route, access: g.access || 'free',
      en: { name: g.en?.name || '', tagline: g.en?.tagline || '', what: g.en?.what || '', how: g.en?.how?.length ? g.en.how : [''], options: g.en?.options?.length ? g.en.options : [{ label: '', desc: '' }] },
      bn: g.bn ? { name: g.bn?.name || '', tagline: g.bn?.tagline || '', what: g.bn?.what || '', how: g.bn?.how?.length ? g.bn.how : [''], options: g.bn?.options?.length ? g.bn.options : [{ label: '', desc: '' }] } : { name: '', tagline: '', what: '', how: [''], options: [{ label: '', desc: '' }] },
      videoUrlEn: g.videoUrlEn || '', videoUrlBn: g.videoUrlBn || '',
    });
    setTab('en');
  }

  async function handleSeed() {
    setConfirmSeed(true);
  }

  async function confirmSeedGuides() {
    setConfirmSeed(false);
    setSeeding(true);
    try {
      for (let i = 0; i < TOOL_GUIDE_SEED.length; i++) {
        const t = TOOL_GUIDE_SEED[i];
        await saveToolGuide(t.key, {
          key: t.key, category: t.category, icon: SEED_GUIDE_ICONS[t.key] || 'Sparkles', color: CATEGORY_OPTS.indexOf(t.category) === 0 ? COLOR_OPTS[0] : COLOR_OPTS[CATEGORY_OPTS.indexOf(t.category) % COLOR_OPTS.length],
          order: i, route: t.route, access: 'free',
          en: { name: t.name, tagline: t.tagline, what: t.what, how: t.how, options: t.options },
          bn: { name: t.name, tagline: t.tagline, what: t.what, how: t.how, options: t.options.map((o) => ({ ...o })) },
          videoUrlEn: '', videoUrlBn: '',
        });
      }
      toast.success(`Seeded ${TOOL_GUIDE_SEED.length} default guides.`);
    } catch (e) {
      console.error(e);
      toast.error(e.message || 'Seeding failed — some guides may not have been created.');
    } finally {
      setSeeding(false);
    }
  }

  async function handleSave() {
    if (!form.key.trim()) return;
    setSaving(true);
    try {
      const id = form.key.trim().toLowerCase().replace(/[^a-z0-9_-]/g, '-');
      const cleanHow = (arr) => (arr || []).map((s) => String(s).trim()).filter(Boolean);
      const cleanOpts = (arr) => (arr || []).map((o) => ({ label: String(o.label || '').trim(), desc: String(o.desc || '').trim() })).filter((o) => o.label);
      await saveToolGuide(id, {
        key: id,
        category: form.category,
        icon: form.icon,
        color: form.color,
        order: Number(form.order) || 0,
        route: form.route || `/tools/${id}`,
        access: form.access,
        en: { name: form.en.name.trim(), tagline: form.en.tagline.trim(), what: form.en.what.trim(), how: cleanHow(form.en.how), options: cleanOpts(form.en.options) },
        bn: { name: form.bn.name.trim(), tagline: form.bn.tagline.trim(), what: form.bn.what.trim(), how: cleanHow(form.bn.how), options: cleanOpts(form.bn.options) },
        videoUrlEn: form.videoUrlEn.trim(),
        videoUrlBn: form.videoUrlBn.trim(),
      });
      setEditing(null);
      setForm(null);
    } catch (e) {
      console.error(e);
      toast.error(e.message || 'Save failed');
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete(id) {
    setConfirmDeleteId(id);
  }

  async function confirmDeleteGuide() {
    const id = confirmDeleteId;
    setConfirmDeleteId(null);
    if (!id) return;
    try {
      await deleteToolGuide(id);
      if (editing === id) { setEditing(null); setForm(null); }
    } catch (e) {
      console.error(e);
      toast.error(e.message || 'Delete failed');
    }
  }

  if (loading) return <div className="flex items-center justify-center py-12"><Loader2 size={18} className="animate-spin text-[#22C55E]" /><span className="ml-2 text-xs text-[#64748B] dark:text-gray-400">Loading guides…</span></div>;

  return (
    <div className="space-y-4">
      <AdminSectionHeader
        theme={THEME}
        icon={BookOpen}
        title="Tools Guide"
        tagline="Per-tool pages for /guide — EN/BN, video, order, category. Bilingual toggle at top of the page."
        actions={(
          <>
            {guides.length === 0 && (
              <button type="button" onClick={handleSeed} disabled={seeding} className={`px-3 py-1.5 rounded-[12px] border border-[#E6EBE8] dark:border-[#1E3327] bg-white dark:bg-[#101F17] text-[#B45309] dark:text-amber-300 text-[11px] font-bold hover:bg-[#F8FAF8] dark:hover:bg-[#0F1F16] ${ADMIN_DISABLED_BTN}`}>{seeding ? 'Seeding…' : 'Seed defaults'}</button>
            )}
            <button type="button" onClick={handleNew} className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[12px] text-[11px] font-bold ${THEME.primaryBtn}`}><Plus size={12} /> Add guide</button>
          </>
        )}
      />

      {editing && form && (
        <div className="rounded-[20px] bg-white dark:bg-[#101F17] border border-[#E6EBE8] dark:border-[#1E3327] p-4 space-y-4">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-[#0B1F14] dark:text-gray-100">{editing === '_new' ? 'New guide' : `Edit: ${editing}`}</span>
            <button type="button" onClick={() => { setEditing(null); setForm(null); }} className="p-1 rounded-[12px] text-[#64748B] dark:text-gray-400 hover:text-gray-700 dark:hover:text-gray-200 hover:bg-[#F8FAF8] dark:hover:bg-[#0F1F16]"><X size={14} /></button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <label className="text-[11px] font-bold text-[#0B1F14] dark:text-gray-100">Key (id)
              <input value={form.key} onChange={(e) => setForm({ ...form, key: e.target.value })} disabled={editing !== '_new'} placeholder="my-tool" className={`mt-1 w-full px-3 py-2 rounded-[12px] border border-[#E6EBE8] dark:border-[#1E3327] bg-white dark:bg-[#0F1F16] text-xs text-[#0B1F14] dark:text-gray-100 placeholder:text-[#94A3B8] focus:outline-none focus:border-[#86EFAC] focus:ring-2 focus:ring-[rgba(34,197,94,0.12)] font-semibold ${ADMIN_DISABLED_BTN}`} />
            </label>
            <label className="text-[11px] font-bold text-[#0B1F14] dark:text-gray-100">Route
              <input value={form.route} onChange={(e) => setForm({ ...form, route: e.target.value })} placeholder="/tools/my-tool" className="mt-1 w-full px-3 py-2 rounded-[12px] border border-[#E6EBE8] dark:border-[#1E3327] bg-white dark:bg-[#0F1F16] text-xs text-[#0B1F14] dark:text-gray-100 placeholder:text-[#94A3B8] focus:outline-none focus:border-[#86EFAC] focus:ring-2 focus:ring-[rgba(34,197,94,0.12)]" />
            </label>
            <label className="text-[11px] font-bold text-[#0B1F14] dark:text-gray-100">Category
              <select value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })} className="mt-1 w-full px-3 py-2 rounded-[12px] border border-[#E6EBE8] dark:border-[#1E3327] bg-white dark:bg-[#0F1F16] text-xs text-[#0B1F14] dark:text-gray-100 placeholder:text-[#94A3B8] focus:outline-none focus:border-[#86EFAC] focus:ring-2 focus:ring-[rgba(34,197,94,0.12)]">
                {CATEGORY_OPTS.map((c) => <option key={c} value={c}>{c}</option>)}
              </select>
            </label>
            <label className="text-[11px] font-bold text-[#0B1F14] dark:text-gray-100">Order
              <input type="number" value={form.order} onChange={(e) => setForm({ ...form, order: e.target.value })} className="mt-1 w-full px-3 py-2 rounded-[12px] border border-[#E6EBE8] dark:border-[#1E3327] bg-white dark:bg-[#0F1F16] text-xs text-[#0B1F14] dark:text-gray-100 placeholder:text-[#94A3B8] focus:outline-none focus:border-[#86EFAC] focus:ring-2 focus:ring-[rgba(34,197,94,0.12)]" />
            </label>
            <label className="text-[11px] font-bold text-[#0B1F14] dark:text-gray-100">Icon
              <select value={form.icon} onChange={(e) => setForm({ ...form, icon: e.target.value })} className="mt-1 w-full px-3 py-2 rounded-[12px] border border-[#E6EBE8] dark:border-[#1E3327] bg-white dark:bg-[#0F1F16] text-xs text-[#0B1F14] dark:text-gray-100 placeholder:text-[#94A3B8] focus:outline-none focus:border-[#86EFAC] focus:ring-2 focus:ring-[rgba(34,197,94,0.12)]">
                {ICON_OPTS.map((ic) => <option key={ic} value={ic}>{ic}</option>)}
              </select>
            </label>
            <label className="text-[11px] font-bold text-[#0B1F14] dark:text-gray-100">Color
              <select value={form.color} onChange={(e) => setForm({ ...form, color: e.target.value })} className="mt-1 w-full px-3 py-2 rounded-[12px] border border-[#E6EBE8] dark:border-[#1E3327] bg-white dark:bg-[#0F1F16] text-xs text-[#0B1F14] dark:text-gray-100 placeholder:text-[#94A3B8] focus:outline-none focus:border-[#86EFAC] focus:ring-2 focus:ring-[rgba(34,197,94,0.12)]">
                {COLOR_OPTS.map((c) => <option key={c} value={c}>{c}</option>)}
              </select>
            </label>
            <label className="text-[11px] font-bold text-[#0B1F14] dark:text-gray-100">Access
              <select value={form.access} onChange={(e) => setForm({ ...form, access: e.target.value })} className="mt-1 w-full px-3 py-2 rounded-[12px] border border-[#E6EBE8] dark:border-[#1E3327] bg-white dark:bg-[#0F1F16] text-xs text-[#0B1F14] dark:text-gray-100 placeholder:text-[#94A3B8] focus:outline-none focus:border-[#86EFAC] focus:ring-2 focus:ring-[rgba(34,197,94,0.12)]">
                <option value="free">free</option><option value="1cr">1cr</option><option value="premium">premium</option>
              </select>
            </label>
          </div>

          <div className="flex items-center gap-1 p-1 rounded-xl bg-[#F1F5F2] dark:bg-[#101F17] w-fit">
            <button type="button" onClick={() => setTab('en')} className={`px-4 py-1.5 rounded-[12px] text-xs font-bold ${tab === 'en' ? 'bg-white dark:bg-[#1E3327] shadow-sm text-amber-700 dark:text-amber-300' : 'text-[#64748B] dark:text-gray-400'}`}>EN</button>
            <button type="button" onClick={() => setTab('bn')} className={`px-4 py-1.5 rounded-[12px] text-xs font-bold ${tab === 'bn' ? 'bg-white dark:bg-[#1E3327] shadow-sm text-amber-700 dark:text-amber-300' : 'text-[#64748B] dark:text-gray-400'}`}>BN (Bangla)</button>
          </div>

          {['en','bn'].map((lng) => (
            <div key={lng} className={tab === lng ? 'space-y-3' : 'hidden'}>
              <input value={form[lng].name} onChange={(e) => setForm({ ...form, [lng]: { ...form[lng], name: e.target.value } })} placeholder={lng === 'bn' ? 'নাম (BN)' : 'Name (EN)'} className="w-full px-3 py-2 rounded-[12px] border border-[#E6EBE8] dark:border-[#1E3327] bg-white dark:bg-[#0F1F16] text-xs text-[#0B1F14] dark:text-gray-100 placeholder:text-[#94A3B8] focus:outline-none focus:border-[#86EFAC] focus:ring-2 focus:ring-[rgba(34,197,94,0.12)] font-bold" />
              <input value={form[lng].tagline} onChange={(e) => setForm({ ...form, [lng]: { ...form[lng], tagline: e.target.value } })} placeholder={lng === 'bn' ? 'ট্যাগলাইন' : 'Tagline'} className="w-full px-3 py-2 rounded-[12px] border border-[#E6EBE8] dark:border-[#1E3327] bg-white dark:bg-[#0F1F16] text-xs text-[#0B1F14] dark:text-gray-100 placeholder:text-[#94A3B8] focus:outline-none focus:border-[#86EFAC] focus:ring-2 focus:ring-[rgba(34,197,94,0.12)]" />
              <textarea value={form[lng].what} onChange={(e) => setForm({ ...form, [lng]: { ...form[lng], what: e.target.value } })} placeholder={lng === 'bn' ? 'এটি কী করে' : 'What it does'} rows={3} className="w-full px-3 py-2 rounded-[12px] border border-[#E6EBE8] dark:border-[#1E3327] bg-white dark:bg-[#0F1F16] text-xs text-[#0B1F14] dark:text-gray-100 placeholder:text-[#94A3B8] focus:outline-none focus:border-[#86EFAC] focus:ring-2 focus:ring-[rgba(34,197,94,0.12)]" />
              <div>
                <p className="text-[11px] font-bold text-[#0B1F14] dark:text-gray-100 mb-1">How to use (steps)</p>
                {form[lng].how.map((s, i) => (
                  <div key={i} className="flex items-center gap-2 mb-1.5">
                    <span className="w-6 h-6 rounded-full bg-amber-100 dark:bg-amber-900/30 text-amber-700 dark:text-amber-300 text-[10px] font-bold flex items-center justify-center shrink-0">{i + 1}</span>
                    <input value={s} onChange={(e) => { const h = [...form[lng].how]; h[i] = e.target.value; setForm({ ...form, [lng]: { ...form[lng], how: h } }); }} className="flex-1 px-3 py-2 rounded-[12px] border border-[#E6EBE8] dark:border-[#1E3327] bg-white dark:bg-[#0F1F16] text-xs text-[#0B1F14] dark:text-gray-100 placeholder:text-[#94A3B8] focus:outline-none focus:border-[#86EFAC] focus:ring-2 focus:ring-[rgba(34,197,94,0.12)]" />
                    <button type="button" onClick={() => { const h = form[lng].how.filter((_, j) => j !== i); setForm({ ...form, [lng]: { ...form[lng], how: h.length ? h : [''] } }); }} className="p-1.5 text-[#64748B] dark:text-gray-400 hover:text-red-500"><Trash2 size={12} /></button>
                  </div>
                ))}
                <button type="button" onClick={() => setForm({ ...form, [lng]: { ...form[lng], how: [...form[lng].how, ''] } })} className="text-[11px] font-bold text-[#B45309] dark:text-amber-400 hover:underline">+ Add step</button>
              </div>
              <div>
                <p className="text-[11px] font-bold text-[#0B1F14] dark:text-gray-100 mb-1">Options explained</p>
                {form[lng].options.map((o, i) => (
                  <div key={i} className="grid grid-cols-[1fr_2fr_auto] gap-2 mb-1.5">
                    <input value={o.label} onChange={(e) => { const a = [...form[lng].options]; a[i] = { ...a[i], label: e.target.value }; setForm({ ...form, [lng]: { ...form[lng], options: a } }); }} placeholder="Label" className="px-3 py-2 rounded-[12px] border border-[#E6EBE8] dark:border-[#1E3327] bg-white dark:bg-[#0F1F16] text-xs text-[#0B1F14] dark:text-gray-100 placeholder:text-[#94A3B8] focus:outline-none focus:border-[#86EFAC] focus:ring-2 focus:ring-[rgba(34,197,94,0.12)]" />
                    <input value={o.desc} onChange={(e) => { const a = [...form[lng].options]; a[i] = { ...a[i], desc: e.target.value }; setForm({ ...form, [lng]: { ...form[lng], options: a } }); }} placeholder="Description" className="px-3 py-2 rounded-[12px] border border-[#E6EBE8] dark:border-[#1E3327] bg-white dark:bg-[#0F1F16] text-xs text-[#0B1F14] dark:text-gray-100 placeholder:text-[#94A3B8] focus:outline-none focus:border-[#86EFAC] focus:ring-2 focus:ring-[rgba(34,197,94,0.12)]" />
                    <button type="button" onClick={() => { const a = form[lng].options.filter((_, j) => j !== i); setForm({ ...form, [lng]: { ...form[lng], options: a.length ? a : [{ label: '', desc: '' }] } }); }} className="p-1.5 text-[#64748B] dark:text-gray-400 hover:text-red-500"><Trash2 size={12} /></button>
                  </div>
                ))}
                <button type="button" onClick={() => setForm({ ...form, [lng]: { ...form[lng], options: [...form[lng].options, { label: '', desc: '' }] } })} className="text-[11px] font-bold text-[#B45309] dark:text-amber-400 hover:underline">+ Add option</button>
              </div>
            </div>
          ))}

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <label className="text-[11px] font-bold text-[#0B1F14] dark:text-gray-100">Video URL (EN)
              <input value={form.videoUrlEn} onChange={(e) => setForm({ ...form, videoUrlEn: e.target.value })} placeholder="https://youtube.com/watch?v=..." className="mt-1 w-full px-3 py-2 rounded-[12px] border border-[#E6EBE8] dark:border-[#1E3327] bg-white dark:bg-[#0F1F16] text-xs text-[#0B1F14] dark:text-gray-100 placeholder:text-[#94A3B8] focus:outline-none focus:border-[#86EFAC] focus:ring-2 focus:ring-[rgba(34,197,94,0.12)]" />
              {form.videoUrlEn && ytEmbedUrl(form.videoUrlEn) && <span className="text-[10px] text-emerald-600">✓ Embed OK</span>}
              {form.videoUrlEn && !ytEmbedUrl(form.videoUrlEn) && <span className="text-[10px] text-[#B45309] dark:text-amber-400">Invalid YouTube URL</span>}
            </label>
            <label className="text-[11px] font-bold text-[#0B1F14] dark:text-gray-100">Video URL (BN)
              <input value={form.videoUrlBn} onChange={(e) => setForm({ ...form, videoUrlBn: e.target.value })} placeholder="https://youtube.com/watch?v=..." className="mt-1 w-full px-3 py-2 rounded-[12px] border border-[#E6EBE8] dark:border-[#1E3327] bg-white dark:bg-[#0F1F16] text-xs text-[#0B1F14] dark:text-gray-100 placeholder:text-[#94A3B8] focus:outline-none focus:border-[#86EFAC] focus:ring-2 focus:ring-[rgba(34,197,94,0.12)]" />
              {form.videoUrlBn && ytEmbedUrl(form.videoUrlBn) && <span className="text-[10px] text-emerald-600">✓ Embed OK</span>}
              {form.videoUrlBn && !ytEmbedUrl(form.videoUrlBn) && <span className="text-[10px] text-[#B45309] dark:text-amber-400">Invalid YouTube URL</span>}
            </label>
          </div>

          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => { setEditing(null); setForm(null); }} className="px-4 py-2 rounded-[12px] border border-[#E6EBE8] dark:border-[#1E3327] text-xs font-bold text-[#0B1F14] dark:text-gray-100">Cancel</button>
            <button type="button" onClick={handleSave} disabled={saving || !form.key.trim()} className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-[12px] ${ADMIN_DISABLED_BTN} text-xs font-bold ${THEME.primaryBtn}`}>
              {saving ? <Loader2 size={12} className="animate-spin" /> : <Save size={12} />} Save
            </button>
          </div>
        </div>
      )}

      <div className="space-y-2">
        {[...guides].sort((a,b) => (a.order||0)-(b.order||0)).map((g) => (
          <div key={g.id || g.key} className="flex items-center gap-2 p-3 rounded-[20px] bg-white dark:bg-[#101F17] border border-[#E6EBE8] dark:border-[#1E3327]">
            <GripVertical size={12} className="text-gray-300 shrink-0" />
            <div className="flex-1 min-w-0">
              <p className="text-xs font-bold text-[#0B1F14] dark:text-gray-100 truncate">{g.en?.name || g.key} <span className="text-[10px] font-normal text-[#64748B] dark:text-gray-400">· {g.category}</span> <span className="text-[9px] px-1 py-0.5 rounded bg-[#F1F5F2] dark:bg-[#101F17]">{g.access}</span></p>
              <p className="text-[11px] text-[#64748B] dark:text-gray-400 truncate">{g.en?.tagline}</p>
              <p className="text-[10px] text-[#64748B] dark:text-gray-400">EN {g.en ? '✓' : '—'} · BN {g.bn?.name ? '✓' : '—'} · Video {g.videoUrlEn ? '✓' : '—'}</p>
            </div>
            <a href={g.route} target="_blank" rel="noreferrer" className="p-1.5 text-[#64748B] dark:text-gray-400 hover:text-[#B45309] dark:hover:text-amber-400"><ExternalLink size={12} /></a>
            <button type="button" onClick={() => handleEdit(g)} className="p-1.5 text-[#64748B] dark:text-gray-400 hover:text-[#B45309] dark:hover:text-amber-400"><Edit3 size={12} /></button>
            <button type="button" onClick={() => handleDelete(g.id || g.key)} className="p-1.5 text-[#64748B] dark:text-gray-400 hover:text-red-500"><Trash2 size={12} /></button>
          </div>
        ))}
        {!guides.length && <p className="text-xs text-[#64748B] dark:text-gray-400 text-center py-6">No guides yet — click “Seed defaults” or “Add guide”.</p>}
      </div>

      <ConfirmDialog
        open={confirmSeed}
        title="Seed default guides?"
        message={`Seed ${TOOL_GUIDE_SEED.length} default guides from static data? Existing keys will be merged, not deleted.`}
        confirmLabel="Seed"
        confirmClassName={THEME.primaryBtn}
        onConfirm={confirmSeedGuides}
        onCancel={() => setConfirmSeed(false)}
      />
      <ConfirmDialog
        open={!!confirmDeleteId}
        title="Delete guide?"
        message="Delete this guide?"
        confirmLabel="Delete"
        danger
        onConfirm={confirmDeleteGuide}
        onCancel={() => setConfirmDeleteId(null)}
      />
    </div>
  );
}
