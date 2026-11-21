/* eslint-disable no-unused-vars, react-hooks/exhaustive-deps */
import React, { useEffect, useState } from 'react';
import { Pencil, Trash2, Save, Loader2, Star, Crown, Puzzle, ExternalLink, ShoppingCart, Users, Settings } from 'lucide-react';
import { useToast } from '../../contexts/ToastContext';
import ConfirmDialog from './ConfirmDialog';
import { ADMIN_THEMES, ADMIN_DISABLED_BTN } from './adminTheme';
import { getFlowAiConfig, saveFlowAiConfig, uploadFlowAiImage } from '../../services/flowAiProService';
import { collection, getDocs, query, orderBy, limit, doc, updateDoc, deleteDoc } from 'firebase/firestore';
import { db } from '../../firebase/config';

const TABS = [
  { id: 'subscriptions', label: 'Subscriptions', icon: Crown },
  { id: 'extensions', label: 'Extensions', icon: Puzzle },
  { id: 'external', label: 'External Tools', icon: ExternalLink },
  { id: 'orders', label: 'Orders', icon: ShoppingCart },
  { id: 'customers', label: 'Customers', icon: Users },
  { id: 'settings', label: 'Settings', icon: Settings },
];

const EMPTY_SUB = { id: '', title: '', months: 12, price: 1990, originalPrice: '', discountPrice: '', currency: 'BDT', priceUsd: 18, featuresText: '', benefits: '', requirements: '', terms: '', faqText: '', description: '', videoUrl: '', logoUrl: '', enabled: true, featured: false, free: false, order: 1 };
const EMPTY_EXT = { id: '', name: '', description: '', fullDescription: '', featuresText: '', benefits: '', howToUse: '', requirements: '', price: '', originalPrice: '', free: true, enabled: true, externalLink: '', buttonText: 'Get Access', videoUrl: '', logoUrl: '', screenshotsText: '', faqText: '', order: 1 };
const EMPTY_TOOL = { id: '', name: '', url: '', description: '', fullDescription: '', featuresText: '', howToUse: '', requirements: '', price: '', free: true, enabled: true, externalLink: '', buttonText: 'Visit Tool', videoUrl: '', logoUrl: '', screenshotsText: '', faqText: '', order: 1 };

function parseList(text) { return text.split('\n').map((s) => s.trim()).filter(Boolean); }
function stringifyList(arr) { return Array.isArray(arr) ? arr.join('\n') : ''; }

export default function FlowAiProAdminTab() {
  const THEME = ADMIN_THEMES.content;
  const toast = useToast();
  const [active, setActive] = useState('subscriptions');
  const [config, setConfig] = useState(null);
  const [settingsDraft, setSettingsDraft] = useState(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [orders, setOrders] = useState([]);
  const [ordersLoading, setOrdersLoading] = useState(false);

  // Forms
  const [subForm, setSubForm] = useState(EMPTY_SUB);
  const [editingSub, setEditingSub] = useState(null);
  const [extForm, setExtForm] = useState(EMPTY_EXT);
  const [editingExt, setEditingExt] = useState(null);
  const [toolForm, setToolForm] = useState(EMPTY_TOOL);
  const [editingTool, setEditingTool] = useState(null);
  // Pending delete awaiting confirmation: { type: 'sub' | 'ext' | 'tool', id } or null.
  const [confirmDelete, setConfirmDelete] = useState(null);

  const load = async () => {
    setLoading(true);
    try {
      const cfg = await getFlowAiConfig();
      setConfig(cfg);
    } catch (e) { toast.error('Failed to load Flow AI Pro config'); }
    setLoading(false);
  };

  useEffect(() => { load(); }, []);
  // Initialise the Settings draft once the config loads; the Save
  // button below merges only the settings-owned keys back, so edits
  // made in other tabs are never clobbered by a stale draft.
  useEffect(() => { if (config && !settingsDraft) setSettingsDraft(config); }, [config]);

  const loadOrders = async () => {
    setOrdersLoading(true);
    try {
      const q = query(collection(db, 'payment_requests'), orderBy('createdAt', 'desc'), limit(100));
      const snap = await getDocs(q);
      const list = [];
      snap.forEach((d) => {
        const data = d.data();
        if (String(data.planId || '').startsWith('flowai-')) list.push({ id: d.id, ...data });
      });
      setOrders(list);
    } catch (e) { toast.error('Failed to load orders: ' + (e?.message || 'unknown error')); }
    setOrdersLoading(false);
  };

  useEffect(() => { if (active === 'orders' || active === 'customers') loadOrders(); }, [active]);

  const [uploading, setUploading] = useState(null);

  const save = async (patch) => {
    setSaving(true);
    try {
      const cfg = await getFlowAiConfig();
      const next = { ...cfg, ...patch };
      await saveFlowAiConfig(next);
      setConfig(next);
      toast.success('Saved');
    } catch (err) {
      console.error('Flow AI Pro save failed:', err);
      toast.error('Save failed: ' + (err?.message || 'check Firestore rules — run: firebase deploy --only firestore:rules'));
    }
    setSaving(false);
  };

  const handleLogoUpload = async (file, onUrl) => {
    if (!file || !file.type.startsWith('image/')) { toast.error('Please select an image file'); return; }
    setUploading(file.name);
    try {
      const url = await uploadFlowAiImage(file, 'flowai');
      onUrl(url);
      toast.success('Image uploaded');
    } catch (err) {
      toast.error(err.message || 'Upload failed — check Supabase bucket and RLS');
    }
    setUploading(null);
  };

  // Subscriptions
  const handleSubSave = async () => {
    if (!subForm.title.trim()) { toast.error('Title required'); return; }
    const id = editingSub || subForm.id.trim() || subForm.title.toLowerCase().replace(/[^a-z0-9]+/g, '-');
    const entry = {
      id,
      title: subForm.title.trim(),
      months: Number(subForm.months) || 12,
      price: Number(subForm.price) || 0,
      originalPrice: subForm.originalPrice ? Number(subForm.originalPrice) : null,
      discountPrice: subForm.discountPrice ? Number(subForm.discountPrice) : null,
      currency: 'BDT',
      priceUsd: Number(subForm.priceUsd) || 0,
      features: parseList(subForm.featuresText),
      benefits: subForm.benefits.trim(),
      requirements: subForm.requirements.trim(),
      terms: subForm.terms.trim(),
      faq: parseList(subForm.faqText).map((q) => ({ q })),
      description: subForm.description.trim(),
      videoUrl: subForm.videoUrl.trim(),
      logoUrl: subForm.logoUrl?.trim() || '',
      enabled: !!subForm.enabled,
      featured: !!subForm.featured,
      free: !!subForm.free,
      order: Number(subForm.order) || 1,
    };
    const list = [...(config.subscriptions || [])];
    const idx = list.findIndex((s) => s.id === id);
    if (idx >= 0) list[idx] = entry; else list.push(entry);
    await save({ subscriptions: list });
    setSubForm(EMPTY_SUB); setEditingSub(null);
  };

  const deleteSub = async (id) => {
    setConfirmDelete({ type: 'sub', id });
  };

  const deleteExt = async (id) => {
    setConfirmDelete({ type: 'ext', id });
  };

  const deleteTool = async (id) => {
    setConfirmDelete({ type: 'tool', id });
  };

  const confirmDeleteItem = async () => {
    const pending = confirmDelete;
    setConfirmDelete(null);
    if (!pending) return;
    if (pending.type === 'sub') {
      const list = (config.subscriptions || []).filter((s) => s.id !== pending.id);
      await save({ subscriptions: list });
    } else if (pending.type === 'ext') {
      const list = (config.extensions || []).filter((e) => e.id !== pending.id);
      await save({ extensions: list });
    } else {
      const list = (config.externalTools || []).filter((t) => t.id !== pending.id);
      await save({ externalTools: list });
    }
  };

  const confirmDeleteMessage =
    confirmDelete?.type === 'sub'
      ? 'Delete this subscription?'
      : confirmDelete?.type === 'ext'
        ? 'Delete this extension?'
        : 'Delete this tool?';

  // Extensions
  const handleExtSave = async () => {
    if (!extForm.name.trim()) { toast.error('Name required'); return; }
    const id = editingExt || extForm.id.trim() || extForm.name.toLowerCase().replace(/[^a-z0-9]+/g, '-');
    const entry = {
      id,
      name: extForm.name.trim(),
      description: extForm.description.trim(),
      fullDescription: extForm.fullDescription.trim(),
      features: parseList(extForm.featuresText),
      benefits: extForm.benefits.trim(),
      howToUse: extForm.howToUse.trim(),
      requirements: extForm.requirements.trim(),
      price: extForm.price ? Number(extForm.price) : 0,
      originalPrice: extForm.originalPrice ? Number(extForm.originalPrice) : null,
      free: !!extForm.free,
      enabled: !!extForm.enabled,
      externalLink: extForm.externalLink.trim(),
      buttonText: extForm.buttonText.trim() || 'Get Access',
      videoUrl: extForm.videoUrl.trim(),
      logoUrl: extForm.logoUrl.trim(),
      screenshots: parseList(extForm.screenshotsText),
      faq: parseList(extForm.faqText).map((q) => ({ q })),
      order: Number(extForm.order) || 1,
    };
    const list = [...(config.extensions || [])];
    const idx = list.findIndex((e) => e.id === id);
    if (idx >= 0) list[idx] = entry; else list.push(entry);
    await save({ extensions: list });
    setExtForm(EMPTY_EXT); setEditingExt(null);
  };

  // External Tools
  const handleToolSave = async () => {
    if (!toolForm.name.trim()) { toast.error('Name required'); return; }
    const id = editingTool || toolForm.id.trim() || toolForm.name.toLowerCase().replace(/[^a-z0-9]+/g, '-');
    const entry = {
      id,
      name: toolForm.name.trim(),
      url: toolForm.url.trim(),
      description: toolForm.description.trim(),
      fullDescription: toolForm.fullDescription.trim(),
      features: parseList(toolForm.featuresText),
      howToUse: toolForm.howToUse.trim(),
      requirements: toolForm.requirements.trim(),
      price: toolForm.price ? Number(toolForm.price) : 0,
      free: !!toolForm.free,
      enabled: !!toolForm.enabled,
      externalLink: toolForm.externalLink.trim() || toolForm.url.trim(),
      buttonText: toolForm.buttonText.trim() || 'Visit Tool',
      videoUrl: toolForm.videoUrl.trim(),
      logoUrl: toolForm.logoUrl.trim(),
      screenshots: parseList(toolForm.screenshotsText),
      faq: parseList(toolForm.faqText).map((q) => ({ q })),
      order: Number(toolForm.order) || 1,
    };
    const list = [...(config.externalTools || [])];
    const idx = list.findIndex((t) => t.id === id);
    if (idx >= 0) list[idx] = entry; else list.push(entry);
    await save({ externalTools: list });
    setToolForm(EMPTY_TOOL); setEditingTool(null);
  };

  const updateOrderStatus = async (orderId, status) => {
    try {
      await updateDoc(doc(db, 'payment_requests', orderId), { status });
      setOrders((prev) => prev.map((o) => o.id === orderId ? { ...o, status } : o));
      toast.success(`Order ${status}`);
    } catch { toast.error('Failed to update'); }
  };

  if (loading || !config) {
    return <div className="flex items-center justify-center py-16"><Loader2 size={24} className="animate-spin text-[#22C55E]" /></div>;
  }

  const customers = Object.values(
    orders.reduce((acc, o) => {
      const key = o.userEmail || o.uid;
      if (!acc[key]) acc[key] = { email: o.userEmail, name: o.userName, whatsapp: o.whatsapp, orders: [], total: 0 };
      acc[key].orders.push(o);
      acc[key].total += Number(o.amount) || 0;
      return acc;
    }, {})
  );

  return (
    <div className="space-y-4">
      <div className="flex gap-1 rounded-[20px] border border-[#E6EBE8] dark:border-[#1E3327] bg-white dark:bg-[#101F17] shadow-sm p-1 overflow-x-auto">
        {TABS.map((t) => {
          const Icon = t.icon;
          const activeTab = active === t.id;
          return (
            <button key={t.id} onClick={() => setActive(t.id)} className={`flex items-center gap-1.5 px-3 py-2 rounded-[12px] text-xs font-bold uppercase tracking-wider whitespace-nowrap transition-colors ${activeTab ? THEME.pillActive : 'text-[#64748B] dark:text-gray-400 hover:bg-[#F8FAF8] dark:hover:bg-[#0F1F16] hover:text-[#0B1F14] dark:hover:text-gray-100'}`}>
              <Icon size={12} />{t.label}
            </button>
          );
        })}
      </div>

      {active === 'subscriptions' && (
        <div className="space-y-4">
          <div className="rounded-[20px] bg-white dark:bg-[#101F17] border border-[#E6EBE8] dark:border-[#1E3327] p-4 flex items-center justify-between">
            <div>
              <h3 className="font-display font-bold text-[#0B1F14] dark:text-gray-100">Subscriptions Section</h3>
              <p className="text-xs text-[#64748B] dark:text-gray-400">Show/hide the entire subscriptions block on the site</p>
            </div>
            <button onClick={() => save({ sections: { ...config.sections, subscriptions: !config.sections?.subscriptions } })} className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors ${config.sections?.subscriptions !== false ? 'bg-[#22C55E]' : 'bg-[#DDE6DF] dark:bg-[#1E3327]'}`}>
              <span className={`inline-block h-4 w-4 rounded-full bg-white shadow transition-transform ${config.sections?.subscriptions !== false ? 'translate-x-6' : 'translate-x-1'}`} />
            </button>
          </div>

          <div className="rounded-[20px] bg-white dark:bg-[#101F17] border border-[#E6EBE8] dark:border-[#1E3327] p-5">
            <h3 className="font-display font-bold text-[#0B1F14] dark:text-gray-100 mb-3">{editingSub ? 'Edit Subscription' : 'Add Subscription'}</h3>
            <div className="grid md:grid-cols-2 gap-3">
              <input type="text" placeholder="ID (auto if empty)" value={subForm.id} onChange={(e) => setSubForm({ ...subForm, id: e.target.value })} className="px-3 py-2 bg-white dark:bg-[#0F1F16] border border-[#E6EBE8] dark:border-[#1E3327] rounded-[12px] text-sm text-[#0B1F14] dark:text-gray-100 placeholder:text-[#94A3B8] focus:border-[#86EFAC] focus:ring-2 focus:ring-[rgba(34,197,94,0.12)] focus:outline-none" />
              <input type="text" placeholder="Title *" value={subForm.title} onChange={(e) => setSubForm({ ...subForm, title: e.target.value })} className="px-3 py-2 bg-white dark:bg-[#0F1F16] border border-[#E6EBE8] dark:border-[#1E3327] rounded-[12px] text-sm text-[#0B1F14] dark:text-gray-100 placeholder:text-[#94A3B8] focus:border-[#86EFAC] focus:ring-2 focus:ring-[rgba(34,197,94,0.12)] focus:outline-none" />
              <input type="number" placeholder="Months" value={subForm.months} onChange={(e) => setSubForm({ ...subForm, months: e.target.value })} className="px-3 py-2 bg-white dark:bg-[#0F1F16] border border-[#E6EBE8] dark:border-[#1E3327] rounded-[12px] text-sm text-[#0B1F14] dark:text-gray-100 placeholder:text-[#94A3B8] focus:border-[#86EFAC] focus:ring-2 focus:ring-[rgba(34,197,94,0.12)] focus:outline-none" />
              <input type="number" placeholder="Price BDT *" value={subForm.price} onChange={(e) => setSubForm({ ...subForm, price: e.target.value })} className="px-3 py-2 bg-white dark:bg-[#0F1F16] border border-[#E6EBE8] dark:border-[#1E3327] rounded-[12px] text-sm text-[#0B1F14] dark:text-gray-100 placeholder:text-[#94A3B8] focus:border-[#86EFAC] focus:ring-2 focus:ring-[rgba(34,197,94,0.12)] focus:outline-none" />
              <input type="number" placeholder="Original Price (optional)" value={subForm.originalPrice} onChange={(e) => setSubForm({ ...subForm, originalPrice: e.target.value })} className="px-3 py-2 bg-white dark:bg-[#0F1F16] border border-[#E6EBE8] dark:border-[#1E3327] rounded-[12px] text-sm text-[#0B1F14] dark:text-gray-100 placeholder:text-[#94A3B8] focus:border-[#86EFAC] focus:ring-2 focus:ring-[rgba(34,197,94,0.12)] focus:outline-none" />
              <input type="number" placeholder="Discount Price" value={subForm.discountPrice} onChange={(e) => setSubForm({ ...subForm, discountPrice: e.target.value })} className="px-3 py-2 bg-white dark:bg-[#0F1F16] border border-[#E6EBE8] dark:border-[#1E3327] rounded-[12px] text-sm text-[#0B1F14] dark:text-gray-100 placeholder:text-[#94A3B8] focus:border-[#86EFAC] focus:ring-2 focus:ring-[rgba(34,197,94,0.12)] focus:outline-none" />
              <input type="number" placeholder="Price USD" value={subForm.priceUsd} onChange={(e) => setSubForm({ ...subForm, priceUsd: e.target.value })} className="px-3 py-2 bg-white dark:bg-[#0F1F16] border border-[#E6EBE8] dark:border-[#1E3327] rounded-[12px] text-sm text-[#0B1F14] dark:text-gray-100 placeholder:text-[#94A3B8] focus:border-[#86EFAC] focus:ring-2 focus:ring-[rgba(34,197,94,0.12)] focus:outline-none" />
              <input type="number" placeholder="Order" value={subForm.order} onChange={(e) => setSubForm({ ...subForm, order: e.target.value })} className="px-3 py-2 bg-white dark:bg-[#0F1F16] border border-[#E6EBE8] dark:border-[#1E3327] rounded-[12px] text-sm text-[#0B1F14] dark:text-gray-100 placeholder:text-[#94A3B8] focus:border-[#86EFAC] focus:ring-2 focus:ring-[rgba(34,197,94,0.12)] focus:outline-none" />
              <div className="md:col-span-2">
                <label className="block text-xs font-bold uppercase tracking-wider text-[#64748B] dark:text-gray-400 mb-1">Logo</label>
                <div className="flex gap-2">
                  <input type="text" placeholder="Logo URL or upload" value={subForm.logoUrl || ''} onChange={(e) => setSubForm({ ...subForm, logoUrl: e.target.value })} className="flex-1 px-3 py-2 bg-white dark:bg-[#0F1F16] border border-[#E6EBE8] dark:border-[#1E3327] rounded-[12px] text-sm text-[#0B1F14] dark:text-gray-100 placeholder:text-[#94A3B8] focus:border-[#86EFAC] focus:ring-2 focus:ring-[rgba(34,197,94,0.12)] focus:outline-none" />
                  <label className="px-3 py-2 rounded-[12px] bg-[#F1F5F2] dark:bg-[#101F17] border border-[#E6EBE8] dark:border-[#1E3327] text-xs font-bold cursor-pointer hover:bg-[#F8FAF8] dark:hover:bg-[#0F1F16]">
                    {uploading ? 'Uploading...' : 'Upload'}
                    <input type="file" accept="image/*" className="hidden" onChange={(e) => { const f = e.target.files?.[0]; if (f) handleLogoUpload(f, (url) => setSubForm({ ...subForm, logoUrl: url })); }} />
                  </label>
                </div>
                {subForm.logoUrl && <img src={subForm.logoUrl} alt="Logo" className="mt-2 h-12 w-auto rounded-[12px] border border-[#E6EBE8] dark:border-[#1E3327]" />}
              </div>
              <input type="text" placeholder="Video URL (YouTube embed)" value={subForm.videoUrl} onChange={(e) => setSubForm({ ...subForm, videoUrl: e.target.value })} className="md:col-span-2 px-3 py-2 bg-white dark:bg-[#0F1F16] border border-[#E6EBE8] dark:border-[#1E3327] rounded-[12px] text-sm text-[#0B1F14] dark:text-gray-100 placeholder:text-[#94A3B8] focus:border-[#86EFAC] focus:ring-2 focus:ring-[rgba(34,197,94,0.12)] focus:outline-none" />
              <textarea placeholder="Description" value={subForm.description} onChange={(e) => setSubForm({ ...subForm, description: e.target.value })} rows={2} className="md:col-span-2 px-3 py-2 bg-white dark:bg-[#0F1F16] border border-[#E6EBE8] dark:border-[#1E3327] rounded-[12px] text-sm text-[#0B1F14] dark:text-gray-100 placeholder:text-[#94A3B8] focus:border-[#86EFAC] focus:ring-2 focus:ring-[rgba(34,197,94,0.12)] focus:outline-none" />
              <textarea placeholder="Features (one per line)" value={subForm.featuresText} onChange={(e) => setSubForm({ ...subForm, featuresText: e.target.value })} rows={3} className="px-3 py-2 bg-white dark:bg-[#0F1F16] border border-[#E6EBE8] dark:border-[#1E3327] rounded-[12px] text-sm text-[#0B1F14] dark:text-gray-100 placeholder:text-[#94A3B8] focus:border-[#86EFAC] focus:ring-2 focus:ring-[rgba(34,197,94,0.12)] focus:outline-none" />
              <textarea placeholder="Benefits" value={subForm.benefits} onChange={(e) => setSubForm({ ...subForm, benefits: e.target.value })} rows={3} className="px-3 py-2 bg-white dark:bg-[#0F1F16] border border-[#E6EBE8] dark:border-[#1E3327] rounded-[12px] text-sm text-[#0B1F14] dark:text-gray-100 placeholder:text-[#94A3B8] focus:border-[#86EFAC] focus:ring-2 focus:ring-[rgba(34,197,94,0.12)] focus:outline-none" />
              <textarea placeholder="Requirements" value={subForm.requirements} onChange={(e) => setSubForm({ ...subForm, requirements: e.target.value })} rows={2} className="px-3 py-2 bg-white dark:bg-[#0F1F16] border border-[#E6EBE8] dark:border-[#1E3327] rounded-[12px] text-sm text-[#0B1F14] dark:text-gray-100 placeholder:text-[#94A3B8] focus:border-[#86EFAC] focus:ring-2 focus:ring-[rgba(34,197,94,0.12)] focus:outline-none" />
              <textarea placeholder="Terms & Conditions" value={subForm.terms} onChange={(e) => setSubForm({ ...subForm, terms: e.target.value })} rows={2} className="px-3 py-2 bg-white dark:bg-[#0F1F16] border border-[#E6EBE8] dark:border-[#1E3327] rounded-[12px] text-sm text-[#0B1F14] dark:text-gray-100 placeholder:text-[#94A3B8] focus:border-[#86EFAC] focus:ring-2 focus:ring-[rgba(34,197,94,0.12)] focus:outline-none" />
              <textarea placeholder="FAQ (one per line)" value={subForm.faqText} onChange={(e) => setSubForm({ ...subForm, faqText: e.target.value })} rows={2} className="px-3 py-2 bg-white dark:bg-[#0F1F16] border border-[#E6EBE8] dark:border-[#1E3327] rounded-[12px] text-sm text-[#0B1F14] dark:text-gray-100 placeholder:text-[#94A3B8] focus:border-[#86EFAC] focus:ring-2 focus:ring-[rgba(34,197,94,0.12)] focus:outline-none" />
              <div className="flex items-center gap-4 md:col-span-2">
                <label className="flex items-center gap-1.5 text-xs text-[#0B1F14] dark:text-gray-100"><input type="checkbox" checked={!!subForm.enabled} onChange={(e) => setSubForm({ ...subForm, enabled: e.target.checked })} /> Enabled</label>
                <label className="flex items-center gap-1.5 text-xs text-[#0B1F14] dark:text-gray-100"><input type="checkbox" checked={!!subForm.featured} onChange={(e) => setSubForm({ ...subForm, featured: e.target.checked })} /> Featured</label>
                <label className="flex items-center gap-1.5 text-xs text-[#0B1F14] dark:text-gray-100"><input type="checkbox" checked={!!subForm.free} onChange={(e) => setSubForm({ ...subForm, free: e.target.checked })} /> Free</label>
              </div>
            </div>
            <div className="mt-4 flex gap-2">
              <button onClick={handleSubSave} disabled={saving} className={`px-4 py-2 rounded-[12px] text-xs font-bold inline-flex items-center gap-1 ${THEME.primaryBtn}`}><Save size={12} /> {editingSub ? 'Update' : 'Add'}</button>
              {editingSub && <button onClick={() => { setEditingSub(null); setSubForm(EMPTY_SUB); }} className="px-4 py-2 rounded-[12px] border border-[#E6EBE8] dark:border-[#1E3327] text-xs font-bold">Cancel</button>}
            </div>
          </div>

          <div className="rounded-[20px] bg-white dark:bg-[#101F17] border border-[#E6EBE8] dark:border-[#1E3327] shadow-sm overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="bg-[#F8FAF8] dark:bg-[#0F1F16] text-left text-[10.5px] uppercase tracking-wider text-[#94A3B8] dark:text-gray-400">
                  <tr><th className="px-4 py-3">Plan</th><th className="px-4 py-3">Price</th><th className="px-4 py-3">Status</th><th className="px-4 py-3">Actions</th></tr>
                </thead>
                <tbody>
                  {(config.subscriptions || []).map((s) => (
                    <tr key={s.id} className="border-t border-[#E6EBE8] dark:border-[#1E3327]">
                      <td className="px-4 py-3"><div className="font-bold">{s.title}</div><div className="text-xs text-[#64748B] dark:text-gray-400">{s.months} months · <span className="font-mono bg-[#F0FDF4] dark:bg-[#0F1F16] text-[#15803D] dark:text-[#86EFAC] rounded px-1 py-0.5">{s.id}</span></div></td>
                      <td className="px-4 py-3">৳{s.price} {s.free && <span className="text-xs bg-green-100 dark:bg-green-900/30 text-green-600 px-1.5 py-0.5 rounded font-bold">FREE</span>}</td>
                      <td className="px-4 py-3"><span className={`text-[10px] px-2 py-1 rounded-full font-bold uppercase ${s.enabled !== false ? 'bg-green-100 dark:bg-green-900/30 text-green-600' : 'bg-[#F1F5F2] dark:bg-[#1E3327] text-[#64748B] dark:text-gray-400'}`}>{s.enabled !== false ? 'Enabled' : 'Disabled'}</span> {s.featured && <Star size={12} className="inline text-amber-500" />}</td>
                      <td className="px-4 py-3 flex gap-1">
                        <button onClick={() => { setEditingSub(s.id); setSubForm({ id: s.id, title: s.title, months: s.months, price: s.price, originalPrice: s.originalPrice || '', discountPrice: s.discountPrice || '', priceUsd: s.priceUsd || '', featuresText: stringifyList(s.features), benefits: s.benefits || '', requirements: s.requirements || '', terms: s.terms || '', faqText: stringifyList((s.faq || []).map((f) => f.q || f)), description: s.description || '', videoUrl: s.videoUrl || '', logoUrl: s.logoUrl || '', enabled: s.enabled !== false, featured: !!s.featured, free: !!s.free, order: s.order || 1 }); }} className="p-1.5 rounded-[12px] text-blue-600 hover:bg-blue-50 dark:hover:bg-blue-900/20"><Pencil size={14} /></button>
                        <button onClick={() => deleteSub(s.id)} className="p-1.5 rounded-[12px] text-red-500 hover:bg-red-50 dark:hover:bg-red-900/20"><Trash2 size={14} /></button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {active === 'extensions' && (
        <div className="space-y-4">
          <div className="rounded-[20px] bg-white dark:bg-[#101F17] border border-[#E6EBE8] dark:border-[#1E3327] p-4 flex items-center justify-between">
            <div>
              <h3 className="font-display font-bold text-[#0B1F14] dark:text-gray-100">Extensions Section</h3>
              <p className="text-xs text-[#64748B] dark:text-gray-400">Show/hide the entire extensions block</p>
            </div>
            <button onClick={() => save({ sections: { ...config.sections, extensions: !config.sections?.extensions } })} className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors ${config.sections?.extensions !== false ? 'bg-[#22C55E]' : 'bg-[#DDE6DF] dark:bg-[#1E3327]'}`}>
              <span className={`inline-block h-4 w-4 rounded-full bg-white shadow transition-transform ${config.sections?.extensions !== false ? 'translate-x-6' : 'translate-x-1'}`} />
            </button>
          </div>

          <div className="rounded-[20px] bg-white dark:bg-[#101F17] border border-[#E6EBE8] dark:border-[#1E3327] p-5">
            <h3 className="font-display font-bold text-[#0B1F14] dark:text-gray-100 mb-3">{editingExt ? 'Edit Extension' : 'Add Extension'}</h3>
            <div className="grid md:grid-cols-2 gap-3">
              <input type="text" placeholder="ID" value={extForm.id} onChange={(e) => setExtForm({ ...extForm, id: e.target.value })} className="px-3 py-2 bg-white dark:bg-[#0F1F16] border border-[#E6EBE8] dark:border-[#1E3327] rounded-[12px] text-sm text-[#0B1F14] dark:text-gray-100 placeholder:text-[#94A3B8] focus:border-[#86EFAC] focus:ring-2 focus:ring-[rgba(34,197,94,0.12)] focus:outline-none" />
              <input type="text" placeholder="Name *" value={extForm.name} onChange={(e) => setExtForm({ ...extForm, name: e.target.value })} className="px-3 py-2 bg-white dark:bg-[#0F1F16] border border-[#E6EBE8] dark:border-[#1E3327] rounded-[12px] text-sm text-[#0B1F14] dark:text-gray-100 placeholder:text-[#94A3B8] focus:border-[#86EFAC] focus:ring-2 focus:ring-[rgba(34,197,94,0.12)] focus:outline-none" />
              <input type="text" placeholder="Price (0 for free)" value={extForm.price} onChange={(e) => setExtForm({ ...extForm, price: e.target.value })} className="px-3 py-2 bg-white dark:bg-[#0F1F16] border border-[#E6EBE8] dark:border-[#1E3327] rounded-[12px] text-sm text-[#0B1F14] dark:text-gray-100 placeholder:text-[#94A3B8] focus:border-[#86EFAC] focus:ring-2 focus:ring-[rgba(34,197,94,0.12)] focus:outline-none" />
              <input type="text" placeholder="Original Price" value={extForm.originalPrice} onChange={(e) => setExtForm({ ...extForm, originalPrice: e.target.value })} className="px-3 py-2 bg-white dark:bg-[#0F1F16] border border-[#E6EBE8] dark:border-[#1E3327] rounded-[12px] text-sm text-[#0B1F14] dark:text-gray-100 placeholder:text-[#94A3B8] focus:border-[#86EFAC] focus:ring-2 focus:ring-[rgba(34,197,94,0.12)] focus:outline-none" />
              <input type="text" placeholder="External Link" value={extForm.externalLink} onChange={(e) => setExtForm({ ...extForm, externalLink: e.target.value })} className="px-3 py-2 bg-white dark:bg-[#0F1F16] border border-[#E6EBE8] dark:border-[#1E3327] rounded-[12px] text-sm text-[#0B1F14] dark:text-gray-100 placeholder:text-[#94A3B8] focus:border-[#86EFAC] focus:ring-2 focus:ring-[rgba(34,197,94,0.12)] focus:outline-none" />
              <input type="text" placeholder="Button Text" value={extForm.buttonText} onChange={(e) => setExtForm({ ...extForm, buttonText: e.target.value })} className="px-3 py-2 bg-white dark:bg-[#0F1F16] border border-[#E6EBE8] dark:border-[#1E3327] rounded-[12px] text-sm text-[#0B1F14] dark:text-gray-100 placeholder:text-[#94A3B8] focus:border-[#86EFAC] focus:ring-2 focus:ring-[rgba(34,197,94,0.12)] focus:outline-none" />
              <div className="flex gap-2">
                <input type="text" placeholder="Logo URL" value={extForm.logoUrl} onChange={(e) => setExtForm({ ...extForm, logoUrl: e.target.value })} className="flex-1 px-3 py-2 bg-white dark:bg-[#0F1F16] border border-[#E6EBE8] dark:border-[#1E3327] rounded-[12px] text-sm text-[#0B1F14] dark:text-gray-100 placeholder:text-[#94A3B8] focus:border-[#86EFAC] focus:ring-2 focus:ring-[rgba(34,197,94,0.12)] focus:outline-none" />
                <label className="px-3 py-2 rounded-[12px] bg-[#F1F5F2] dark:bg-[#101F17] border border-[#E6EBE8] dark:border-[#1E3327] text-xs font-bold cursor-pointer hover:bg-[#F8FAF8] dark:hover:bg-[#0F1F16]">
                  {uploading ? '...' : 'Upload'}
                  <input type="file" accept="image/*" className="hidden" onChange={(e) => { const f = e.target.files?.[0]; if (f) handleLogoUpload(f, (url) => setExtForm({ ...extForm, logoUrl: url })); }} />
                </label>
              </div>
              {extForm.logoUrl && <img src={extForm.logoUrl} alt="Logo" className="h-10 w-auto rounded-[12px] border border-[#E6EBE8] dark:border-[#1E3327]" />}
              <input type="text" placeholder="Video URL" value={extForm.videoUrl} onChange={(e) => setExtForm({ ...extForm, videoUrl: e.target.value })} className="px-3 py-2 bg-white dark:bg-[#0F1F16] border border-[#E6EBE8] dark:border-[#1E3327] rounded-[12px] text-sm text-[#0B1F14] dark:text-gray-100 placeholder:text-[#94A3B8] focus:border-[#86EFAC] focus:ring-2 focus:ring-[rgba(34,197,94,0.12)] focus:outline-none" />
              <input type="number" placeholder="Order" value={extForm.order} onChange={(e) => setExtForm({ ...extForm, order: e.target.value })} className="px-3 py-2 bg-white dark:bg-[#0F1F16] border border-[#E6EBE8] dark:border-[#1E3327] rounded-[12px] text-sm text-[#0B1F14] dark:text-gray-100 placeholder:text-[#94A3B8] focus:border-[#86EFAC] focus:ring-2 focus:ring-[rgba(34,197,94,0.12)] focus:outline-none" />
              <textarea placeholder="Short Description" value={extForm.description} onChange={(e) => setExtForm({ ...extForm, description: e.target.value })} rows={2} className="md:col-span-2 px-3 py-2 bg-white dark:bg-[#0F1F16] border border-[#E6EBE8] dark:border-[#1E3327] rounded-[12px] text-sm text-[#0B1F14] dark:text-gray-100 placeholder:text-[#94A3B8] focus:border-[#86EFAC] focus:ring-2 focus:ring-[rgba(34,197,94,0.12)] focus:outline-none" />
              <textarea placeholder="Full Description" value={extForm.fullDescription} onChange={(e) => setExtForm({ ...extForm, fullDescription: e.target.value })} rows={2} className="md:col-span-2 px-3 py-2 bg-white dark:bg-[#0F1F16] border border-[#E6EBE8] dark:border-[#1E3327] rounded-[12px] text-sm text-[#0B1F14] dark:text-gray-100 placeholder:text-[#94A3B8] focus:border-[#86EFAC] focus:ring-2 focus:ring-[rgba(34,197,94,0.12)] focus:outline-none" />
              <textarea placeholder="Features (one per line)" value={extForm.featuresText} onChange={(e) => setExtForm({ ...extForm, featuresText: e.target.value })} rows={3} className="px-3 py-2 bg-white dark:bg-[#0F1F16] border border-[#E6EBE8] dark:border-[#1E3327] rounded-[12px] text-sm text-[#0B1F14] dark:text-gray-100 placeholder:text-[#94A3B8] focus:border-[#86EFAC] focus:ring-2 focus:ring-[rgba(34,197,94,0.12)] focus:outline-none" />
              <textarea placeholder="Benefits" value={extForm.benefits} onChange={(e) => setExtForm({ ...extForm, benefits: e.target.value })} rows={3} className="px-3 py-2 bg-white dark:bg-[#0F1F16] border border-[#E6EBE8] dark:border-[#1E3327] rounded-[12px] text-sm text-[#0B1F14] dark:text-gray-100 placeholder:text-[#94A3B8] focus:border-[#86EFAC] focus:ring-2 focus:ring-[rgba(34,197,94,0.12)] focus:outline-none" />
              <textarea placeholder="How to Use" value={extForm.howToUse} onChange={(e) => setExtForm({ ...extForm, howToUse: e.target.value })} rows={2} className="md:col-span-2 px-3 py-2 bg-white dark:bg-[#0F1F16] border border-[#E6EBE8] dark:border-[#1E3327] rounded-[12px] text-sm text-[#0B1F14] dark:text-gray-100 placeholder:text-[#94A3B8] focus:border-[#86EFAC] focus:ring-2 focus:ring-[rgba(34,197,94,0.12)] focus:outline-none" />
              <textarea placeholder="Requirements" value={extForm.requirements} onChange={(e) => setExtForm({ ...extForm, requirements: e.target.value })} rows={2} className="md:col-span-2 px-3 py-2 bg-white dark:bg-[#0F1F16] border border-[#E6EBE8] dark:border-[#1E3327] rounded-[12px] text-sm text-[#0B1F14] dark:text-gray-100 placeholder:text-[#94A3B8] focus:border-[#86EFAC] focus:ring-2 focus:ring-[rgba(34,197,94,0.12)] focus:outline-none" />
              <textarea placeholder="Screenshots (one URL per line)" value={extForm.screenshotsText} onChange={(e) => setExtForm({ ...extForm, screenshotsText: e.target.value })} rows={2} className="px-3 py-2 bg-white dark:bg-[#0F1F16] border border-[#E6EBE8] dark:border-[#1E3327] rounded-[12px] text-sm text-[#0B1F14] dark:text-gray-100 placeholder:text-[#94A3B8] focus:border-[#86EFAC] focus:ring-2 focus:ring-[rgba(34,197,94,0.12)] focus:outline-none" />
              <textarea placeholder="FAQ (one per line)" value={extForm.faqText} onChange={(e) => setExtForm({ ...extForm, faqText: e.target.value })} rows={2} className="px-3 py-2 bg-white dark:bg-[#0F1F16] border border-[#E6EBE8] dark:border-[#1E3327] rounded-[12px] text-sm text-[#0B1F14] dark:text-gray-100 placeholder:text-[#94A3B8] focus:border-[#86EFAC] focus:ring-2 focus:ring-[rgba(34,197,94,0.12)] focus:outline-none" />
              <div className="flex items-center gap-4 md:col-span-2">
                <label className="flex items-center gap-1.5 text-xs text-[#0B1F14] dark:text-gray-100"><input type="checkbox" checked={!!extForm.enabled} onChange={(e) => setExtForm({ ...extForm, enabled: e.target.checked })} /> Enabled</label>
                <label className="flex items-center gap-1.5 text-xs text-[#0B1F14] dark:text-gray-100"><input type="checkbox" checked={!!extForm.free} onChange={(e) => setExtForm({ ...extForm, free: e.target.checked })} /> Free</label>
              </div>
            </div>
            <div className="mt-4 flex gap-2">
              <button onClick={handleExtSave} disabled={saving} className={`px-4 py-2 rounded-[12px] text-xs font-bold inline-flex items-center gap-1 ${THEME.primaryBtn}`}><Save size={12} /> {editingExt ? 'Update' : 'Add'}</button>
              {editingExt && <button onClick={() => { setEditingExt(null); setExtForm(EMPTY_EXT); }} className="px-4 py-2 rounded-[12px] border border-[#E6EBE8] dark:border-[#1E3327] text-xs font-bold">Cancel</button>}
            </div>
          </div>

          <div className="rounded-[20px] bg-white dark:bg-[#101F17] border border-[#E6EBE8] dark:border-[#1E3327] shadow-sm overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="bg-[#F8FAF8] dark:bg-[#0F1F16] text-left text-[10.5px] uppercase tracking-wider text-[#94A3B8] dark:text-gray-400"><tr><th className="px-4 py-3">Extension</th><th className="px-4 py-3">Price</th><th className="px-4 py-3">Status</th><th className="px-4 py-3">Actions</th></tr></thead>
                <tbody>
                  {(config.extensions || []).map((e) => (
                    <tr key={e.id} className="border-t border-[#E6EBE8] dark:border-[#1E3327]">
                      <td className="px-4 py-3"><div className="font-bold">{e.name}</div><div className="text-xs"><span className="font-mono bg-[#F0FDF4] dark:bg-[#0F1F16] text-[#15803D] dark:text-[#86EFAC] rounded px-1 py-0.5">{e.id}</span></div></td>
                      <td className="px-4 py-3">{e.free ? <span className="text-xs bg-green-100 dark:bg-green-900/30 text-green-600 px-1.5 py-0.5 rounded font-bold">FREE</span> : `৳${e.price}`}</td>
                      <td className="px-4 py-3"><span className={`text-[10px] px-2 py-1 rounded-full font-bold uppercase ${e.enabled !== false ? 'bg-green-100 dark:bg-green-900/30 text-green-600' : 'bg-[#F1F5F2] dark:bg-[#1E3327] text-[#64748B] dark:text-gray-400'}`}>{e.enabled !== false ? 'Enabled' : 'Disabled'}</span></td>
                      <td className="px-4 py-3 flex gap-1">
                        <button onClick={() => { setEditingExt(e.id); setExtForm({ id: e.id, name: e.name, description: e.description || '', fullDescription: e.fullDescription || '', featuresText: stringifyList(e.features), benefits: e.benefits || '', howToUse: e.howToUse || '', requirements: e.requirements || '', price: e.price || '', originalPrice: e.originalPrice || '', free: !!e.free, enabled: e.enabled !== false, externalLink: e.externalLink || '', buttonText: e.buttonText || 'Get Access', videoUrl: e.videoUrl || '', logoUrl: e.logoUrl || '', screenshotsText: stringifyList(e.screenshots), faqText: stringifyList((e.faq || []).map((f) => f.q || f)), order: e.order || 1 }); }} className="p-1.5 rounded-[12px] text-blue-600 hover:bg-blue-50 dark:hover:bg-blue-900/20"><Pencil size={14} /></button>
                        <button onClick={() => deleteExt(e.id)} className="p-1.5 rounded-[12px] text-red-500 hover:bg-red-50 dark:hover:bg-red-900/20"><Trash2 size={14} /></button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {active === 'external' && (
        <div className="space-y-4">
          <div className="rounded-[20px] bg-white dark:bg-[#101F17] border border-[#E6EBE8] dark:border-[#1E3327] p-4 flex items-center justify-between">
            <div>
              <h3 className="font-display font-bold text-[#0B1F14] dark:text-gray-100">External Tools Section</h3>
              <p className="text-xs text-[#64748B] dark:text-gray-400">Show/hide the entire external tools block</p>
            </div>
            <button onClick={() => save({ sections: { ...config.sections, externalTools: !config.sections?.externalTools } })} className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors ${config.sections?.externalTools !== false ? 'bg-[#22C55E]' : 'bg-[#DDE6DF] dark:bg-[#1E3327]'}`}>
              <span className={`inline-block h-4 w-4 rounded-full bg-white shadow transition-transform ${config.sections?.externalTools !== false ? 'translate-x-6' : 'translate-x-1'}`} />
            </button>
          </div>

          <div className="rounded-[20px] bg-white dark:bg-[#101F17] border border-[#E6EBE8] dark:border-[#1E3327] p-5">
            <h3 className="font-display font-bold text-[#0B1F14] dark:text-gray-100 mb-3">{editingTool ? 'Edit External Tool' : 'Add External Tool'}</h3>
            <div className="grid md:grid-cols-2 gap-3">
              <input type="text" placeholder="ID" value={toolForm.id} onChange={(e) => setToolForm({ ...toolForm, id: e.target.value })} className="px-3 py-2 bg-white dark:bg-[#0F1F16] border border-[#E6EBE8] dark:border-[#1E3327] rounded-[12px] text-sm text-[#0B1F14] dark:text-gray-100 placeholder:text-[#94A3B8] focus:border-[#86EFAC] focus:ring-2 focus:ring-[rgba(34,197,94,0.12)] focus:outline-none" />
              <input type="text" placeholder="Name *" value={toolForm.name} onChange={(e) => setToolForm({ ...toolForm, name: e.target.value })} className="px-3 py-2 bg-white dark:bg-[#0F1F16] border border-[#E6EBE8] dark:border-[#1E3327] rounded-[12px] text-sm text-[#0B1F14] dark:text-gray-100 placeholder:text-[#94A3B8] focus:border-[#86EFAC] focus:ring-2 focus:ring-[rgba(34,197,94,0.12)] focus:outline-none" />
              <input type="text" placeholder="External URL *" value={toolForm.url} onChange={(e) => setToolForm({ ...toolForm, url: e.target.value })} className="px-3 py-2 bg-white dark:bg-[#0F1F16] border border-[#E6EBE8] dark:border-[#1E3327] rounded-[12px] text-sm text-[#0B1F14] dark:text-gray-100 placeholder:text-[#94A3B8] focus:border-[#86EFAC] focus:ring-2 focus:ring-[rgba(34,197,94,0.12)] focus:outline-none" />
              <input type="text" placeholder="Button Text" value={toolForm.buttonText} onChange={(e) => setToolForm({ ...toolForm, buttonText: e.target.value })} className="px-3 py-2 bg-white dark:bg-[#0F1F16] border border-[#E6EBE8] dark:border-[#1E3327] rounded-[12px] text-sm text-[#0B1F14] dark:text-gray-100 placeholder:text-[#94A3B8] focus:border-[#86EFAC] focus:ring-2 focus:ring-[rgba(34,197,94,0.12)] focus:outline-none" />
              <input type="text" placeholder="Price (0 for free)" value={toolForm.price} onChange={(e) => setToolForm({ ...toolForm, price: e.target.value })} className="px-3 py-2 bg-white dark:bg-[#0F1F16] border border-[#E6EBE8] dark:border-[#1E3327] rounded-[12px] text-sm text-[#0B1F14] dark:text-gray-100 placeholder:text-[#94A3B8] focus:border-[#86EFAC] focus:ring-2 focus:ring-[rgba(34,197,94,0.12)] focus:outline-none" />
              <div className="flex gap-2">
                <input type="text" placeholder="Logo URL" value={toolForm.logoUrl} onChange={(e) => setToolForm({ ...toolForm, logoUrl: e.target.value })} className="flex-1 px-3 py-2 bg-white dark:bg-[#0F1F16] border border-[#E6EBE8] dark:border-[#1E3327] rounded-[12px] text-sm text-[#0B1F14] dark:text-gray-100 placeholder:text-[#94A3B8] focus:border-[#86EFAC] focus:ring-2 focus:ring-[rgba(34,197,94,0.12)] focus:outline-none" />
                <label className="px-3 py-2 rounded-[12px] bg-[#F1F5F2] dark:bg-[#101F17] border border-[#E6EBE8] dark:border-[#1E3327] text-xs font-bold cursor-pointer hover:bg-[#F8FAF8] dark:hover:bg-[#0F1F16]">
                  {uploading ? '...' : 'Upload'}
                  <input type="file" accept="image/*" className="hidden" onChange={(e) => { const f = e.target.files?.[0]; if (f) handleLogoUpload(f, (url) => setToolForm({ ...toolForm, logoUrl: url })); }} />
                </label>
              </div>
              {toolForm.logoUrl && <img src={toolForm.logoUrl} alt="Logo" className="h-10 w-auto rounded-[12px] border border-[#E6EBE8] dark:border-[#1E3327]" />}
              <input type="text" placeholder="Video URL" value={toolForm.videoUrl} onChange={(e) => setToolForm({ ...toolForm, videoUrl: e.target.value })} className="px-3 py-2 bg-white dark:bg-[#0F1F16] border border-[#E6EBE8] dark:border-[#1E3327] rounded-[12px] text-sm text-[#0B1F14] dark:text-gray-100 placeholder:text-[#94A3B8] focus:border-[#86EFAC] focus:ring-2 focus:ring-[rgba(34,197,94,0.12)] focus:outline-none" />
              <input type="number" placeholder="Order" value={toolForm.order} onChange={(e) => setToolForm({ ...toolForm, order: e.target.value })} className="px-3 py-2 bg-white dark:bg-[#0F1F16] border border-[#E6EBE8] dark:border-[#1E3327] rounded-[12px] text-sm text-[#0B1F14] dark:text-gray-100 placeholder:text-[#94A3B8] focus:border-[#86EFAC] focus:ring-2 focus:ring-[rgba(34,197,94,0.12)] focus:outline-none" />
              <textarea placeholder="Short Description" value={toolForm.description} onChange={(e) => setToolForm({ ...toolForm, description: e.target.value })} rows={2} className="md:col-span-2 px-3 py-2 bg-white dark:bg-[#0F1F16] border border-[#E6EBE8] dark:border-[#1E3327] rounded-[12px] text-sm text-[#0B1F14] dark:text-gray-100 placeholder:text-[#94A3B8] focus:border-[#86EFAC] focus:ring-2 focus:ring-[rgba(34,197,94,0.12)] focus:outline-none" />
              <textarea placeholder="Full Description" value={toolForm.fullDescription} onChange={(e) => setToolForm({ ...toolForm, fullDescription: e.target.value })} rows={2} className="md:col-span-2 px-3 py-2 bg-white dark:bg-[#0F1F16] border border-[#E6EBE8] dark:border-[#1E3327] rounded-[12px] text-sm text-[#0B1F14] dark:text-gray-100 placeholder:text-[#94A3B8] focus:border-[#86EFAC] focus:ring-2 focus:ring-[rgba(34,197,94,0.12)] focus:outline-none" />
              <textarea placeholder="Features (one per line)" value={toolForm.featuresText} onChange={(e) => setToolForm({ ...toolForm, featuresText: e.target.value })} rows={3} className="px-3 py-2 bg-white dark:bg-[#0F1F16] border border-[#E6EBE8] dark:border-[#1E3327] rounded-[12px] text-sm text-[#0B1F14] dark:text-gray-100 placeholder:text-[#94A3B8] focus:border-[#86EFAC] focus:ring-2 focus:ring-[rgba(34,197,94,0.12)] focus:outline-none" />
              <textarea placeholder="How to Use" value={toolForm.howToUse} onChange={(e) => setToolForm({ ...toolForm, howToUse: e.target.value })} rows={2} className="md:col-span-2 px-3 py-2 bg-white dark:bg-[#0F1F16] border border-[#E6EBE8] dark:border-[#1E3327] rounded-[12px] text-sm text-[#0B1F14] dark:text-gray-100 placeholder:text-[#94A3B8] focus:border-[#86EFAC] focus:ring-2 focus:ring-[rgba(34,197,94,0.12)] focus:outline-none" />
              <textarea placeholder="Requirements" value={toolForm.requirements} onChange={(e) => setToolForm({ ...toolForm, requirements: e.target.value })} rows={2} className="md:col-span-2 px-3 py-2 bg-white dark:bg-[#0F1F16] border border-[#E6EBE8] dark:border-[#1E3327] rounded-[12px] text-sm text-[#0B1F14] dark:text-gray-100 placeholder:text-[#94A3B8] focus:border-[#86EFAC] focus:ring-2 focus:ring-[rgba(34,197,94,0.12)] focus:outline-none" />
              <textarea placeholder="Screenshots (one URL per line)" value={toolForm.screenshotsText} onChange={(e) => setToolForm({ ...toolForm, screenshotsText: e.target.value })} rows={2} className="px-3 py-2 bg-white dark:bg-[#0F1F16] border border-[#E6EBE8] dark:border-[#1E3327] rounded-[12px] text-sm text-[#0B1F14] dark:text-gray-100 placeholder:text-[#94A3B8] focus:border-[#86EFAC] focus:ring-2 focus:ring-[rgba(34,197,94,0.12)] focus:outline-none" />
              <textarea placeholder="FAQ (one per line)" value={toolForm.faqText} onChange={(e) => setToolForm({ ...toolForm, faqText: e.target.value })} rows={2} className="px-3 py-2 bg-white dark:bg-[#0F1F16] border border-[#E6EBE8] dark:border-[#1E3327] rounded-[12px] text-sm text-[#0B1F14] dark:text-gray-100 placeholder:text-[#94A3B8] focus:border-[#86EFAC] focus:ring-2 focus:ring-[rgba(34,197,94,0.12)] focus:outline-none" />
              <div className="flex items-center gap-4 md:col-span-2">
                <label className="flex items-center gap-1.5 text-xs text-[#0B1F14] dark:text-gray-100"><input type="checkbox" checked={!!toolForm.enabled} onChange={(e) => setToolForm({ ...toolForm, enabled: e.target.checked })} /> Enabled</label>
                <label className="flex items-center gap-1.5 text-xs text-[#0B1F14] dark:text-gray-100"><input type="checkbox" checked={!!toolForm.free} onChange={(e) => setToolForm({ ...toolForm, free: e.target.checked })} /> Free</label>
              </div>
            </div>
            <div className="mt-4 flex gap-2">
              <button onClick={handleToolSave} disabled={saving} className={`px-4 py-2 rounded-[12px] text-xs font-bold inline-flex items-center gap-1 ${THEME.primaryBtn}`}><Save size={12} /> {editingTool ? 'Update' : 'Add'}</button>
              {editingTool && <button onClick={() => { setEditingTool(null); setToolForm(EMPTY_TOOL); }} className="px-4 py-2 rounded-[12px] border border-[#E6EBE8] dark:border-[#1E3327] text-xs font-bold">Cancel</button>}
            </div>
          </div>

          <div className="rounded-[20px] bg-white dark:bg-[#101F17] border border-[#E6EBE8] dark:border-[#1E3327] shadow-sm overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="bg-[#F8FAF8] dark:bg-[#0F1F16] text-left text-[10.5px] uppercase tracking-wider text-[#94A3B8] dark:text-gray-400"><tr><th className="px-4 py-3">Tool</th><th className="px-4 py-3">Price</th><th className="px-4 py-3">Status</th><th className="px-4 py-3">Actions</th></tr></thead>
                <tbody>
                  {(config.externalTools || []).map((t) => (
                    <tr key={t.id} className="border-t border-[#E6EBE8] dark:border-[#1E3327]">
                      <td className="px-4 py-3"><div className="font-bold">{t.name}</div><div className="text-xs text-[#64748B] dark:text-gray-400 truncate max-w-[200px]">{t.url}</div></td>
                      <td className="px-4 py-3">{t.free ? <span className="text-xs bg-green-100 dark:bg-green-900/30 text-green-600 px-1.5 py-0.5 rounded font-bold">FREE</span> : `৳${t.price}`}</td>
                      <td className="px-4 py-3"><span className={`text-[10px] px-2 py-1 rounded-full font-bold uppercase ${t.enabled !== false ? 'bg-green-100 dark:bg-green-900/30 text-green-600' : 'bg-[#F1F5F2] dark:bg-[#1E3327] text-[#64748B] dark:text-gray-400'}`}>{t.enabled !== false ? 'Enabled' : 'Disabled'}</span></td>
                      <td className="px-4 py-3 flex gap-1">
                        <button onClick={() => { setEditingTool(t.id); setToolForm({ id: t.id, name: t.name, url: t.url, description: t.description || '', fullDescription: t.fullDescription || '', featuresText: stringifyList(t.features), howToUse: t.howToUse || '', requirements: t.requirements || '', price: t.price || '', free: !!t.free, enabled: t.enabled !== false, externalLink: t.externalLink || t.url, buttonText: t.buttonText || 'Visit Tool', videoUrl: t.videoUrl || '', logoUrl: t.logoUrl || '', screenshotsText: stringifyList(t.screenshots), faqText: stringifyList((t.faq || []).map((f) => f.q || f)), order: t.order || 1 }); }} className="p-1.5 rounded-[12px] text-blue-600 hover:bg-blue-50 dark:hover:bg-blue-900/20"><Pencil size={14} /></button>
                        <button onClick={() => deleteTool(t.id)} className="p-1.5 rounded-[12px] text-red-500 hover:bg-red-50 dark:hover:bg-red-900/20"><Trash2 size={14} /></button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {active === 'orders' && (
        <div className="rounded-[20px] bg-white dark:bg-[#101F17] border border-[#E6EBE8] dark:border-[#1E3327] shadow-sm overflow-hidden">
          <div className="p-4 border-b border-[#E6EBE8] dark:border-[#1E3327] flex items-center justify-between">
            <h3 className="font-display font-bold text-[#0B1F14] dark:text-gray-100">Flow AI Pro Orders</h3>
<p className="text-[11px] text-[#64748B] dark:text-gray-400">Changing an order&apos;s status here only records the payment — it does not grant Flow AI Pro access. Access is granted when the payment is approved from the Payments tab.</p>
                        <button onClick={loadOrders} className="px-3 py-1.5 rounded-[12px] border border-[#E6EBE8] dark:border-[#1E3327] text-xs font-bold">Refresh</button>
          </div>
          {ordersLoading ? (
            <div className="flex items-center justify-center py-16"><Loader2 size={24} className="animate-spin text-[#22C55E]" /></div>
          ) : orders.length === 0 ? (
            <p className="text-sm text-[#64748B] dark:text-gray-400 text-center py-12">No orders yet.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="bg-[#F8FAF8] dark:bg-[#0F1F16] text-left text-[10.5px] uppercase tracking-wider text-[#94A3B8] dark:text-gray-400"><tr><th className="px-4 py-3">Customer</th><th className="px-4 py-3">Product</th><th className="px-4 py-3">Amount</th><th className="px-4 py-3">Method</th><th className="px-4 py-3">Status</th><th className="px-4 py-3">Actions</th></tr></thead>
                <tbody>
                  {orders.map((o) => (
                    <tr key={o.id} className="border-t border-[#E6EBE8] dark:border-[#1E3327]">
                      <td className="px-4 py-3"><div className="font-medium">{o.userName || o.userEmail}</div><div className="text-xs text-[#64748B] dark:text-gray-400">{o.userEmail} · {o.whatsapp || ''}</div></td>
                      <td className="px-4 py-3">{o.planName}</td>
                      <td className="px-4 py-3">৳{o.amount}</td>
                      <td className="px-4 py-3">{o.method} · {o.senderNumber}</td>
                      <td className="px-4 py-3"><span className={`text-[10px] px-2 py-1 rounded-full font-bold uppercase ${o.status === 'approved' || o.status === 'completed' ? 'bg-green-100 dark:bg-green-900/30 text-green-600' : o.status === 'pending' ? 'bg-amber-100 dark:bg-amber-900/30 text-[#B45309] dark:text-amber-400' : 'bg-red-100 dark:bg-red-900/30 text-red-600'}`}>{o.status}</span></td>
                      <td className="px-4 py-3 flex gap-1 flex-wrap">
                        <select value={o.status} onChange={(e) => updateOrderStatus(o.id, e.target.value)} className="px-2 py-1 rounded-[12px] border border-[#E6EBE8] dark:border-[#1E3327] bg-white dark:bg-[#0F1F16] text-xs text-[#0B1F14] dark:text-gray-100 placeholder:text-[#94A3B8] focus:outline-none focus:border-[#86EFAC] focus:ring-2 focus:ring-[rgba(34,197,94,0.12)]">
                          <option value="pending">Pending</option>
                          <option value="processing">Processing</option>
                          <option value="paid">Paid</option>
                          <option value="completed">Completed</option>
                          <option value="cancelled">Cancelled</option>
                          <option value="refunded">Refunded</option>
                        </select>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {active === 'customers' && (
        <div className="rounded-[20px] bg-white dark:bg-[#101F17] border border-[#E6EBE8] dark:border-[#1E3327] shadow-sm overflow-hidden">
          <div className="p-4 border-b border-[#E6EBE8] dark:border-[#1E3327]">
            <h3 className="font-display font-bold text-[#0B1F14] dark:text-gray-100">Customers</h3>
          </div>
          {ordersLoading ? (
            <div className="flex items-center justify-center py-16"><Loader2 size={24} className="animate-spin text-[#22C55E]" /></div>
          ) : customers.length === 0 ? (
            <p className="text-sm text-[#64748B] dark:text-gray-400 text-center py-12">No customers yet.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="bg-[#F8FAF8] dark:bg-[#0F1F16] text-left text-[10.5px] uppercase tracking-wider text-[#94A3B8] dark:text-gray-400"><tr><th className="px-4 py-3">Customer</th><th className="px-4 py-3">Orders</th><th className="px-4 py-3">Total Spent</th><th className="px-4 py-3">Last Purchase</th></tr></thead>
                <tbody>
                  {customers.map((c) => (
                    <tr key={c.email} className="border-t border-[#E6EBE8] dark:border-[#1E3327]">
                      <td className="px-4 py-3"><div className="font-medium">{c.name || c.email}</div><div className="text-xs text-[#64748B] dark:text-gray-400">{c.email} · {c.whatsapp || ''}</div></td>
                      <td className="px-4 py-3">{c.orders.length}</td>
                      <td className="px-4 py-3">৳{c.total}</td>
                      <td className="px-4 py-3 text-xs text-[#64748B] dark:text-gray-400">{c.orders[0]?.createdAt?.toDate?.()?.toLocaleDateString?.() || ''}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {active === 'settings' && (
        <div className="space-y-4">
          <div className="rounded-[20px] bg-white dark:bg-[#101F17] border border-[#E6EBE8] dark:border-[#1E3327] p-5">
            <h3 className="font-display font-bold text-[#0B1F14] dark:text-gray-100 mb-3">Flow AI Pro Settings</h3>
            <div className="space-y-3">
              <label className="flex items-center justify-between"><span className="text-sm font-medium text-[#0B1F14] dark:text-gray-100">Enable Flow AI Pro</span><input type="checkbox" checked={settingsDraft?.enabled !== false} onChange={(e) => setSettingsDraft({ ...settingsDraft, enabled: e.target.checked })} className="w-5 h-5" /></label>
              <label className="flex items-center justify-between"><span className="text-sm font-medium text-[#0B1F14] dark:text-gray-100">Access Level (free/premium)</span>
                <select value={settingsDraft?.accessLevel || 'free'} onChange={(e) => setSettingsDraft({ ...settingsDraft, accessLevel: e.target.value })} className="px-3 py-1.5 rounded-[12px] border border-[#E6EBE8] dark:border-[#1E3327] bg-white dark:bg-[#0F1F16] text-sm text-[#0B1F14] dark:text-gray-100 placeholder:text-[#94A3B8] focus:outline-none focus:border-[#86EFAC] focus:ring-2 focus:ring-[rgba(34,197,94,0.12)]">
                  <option value="free">Free</option>
                  <option value="premium">Premium</option>
                  <option value="disabled">Disabled</option>
                </select>
              </label>
              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-[#64748B] dark:text-gray-400 mb-1">Checkout Instructions</label>
                <textarea value={settingsDraft?.checkoutConfig?.instructions || ''} onChange={(e) => setSettingsDraft({ ...settingsDraft, checkoutConfig: { ...settingsDraft?.checkoutConfig, instructions: e.target.value } })} rows={3} className="w-full px-3 py-2 bg-white dark:bg-[#0F1F16] border border-[#E6EBE8] dark:border-[#1E3327] rounded-[12px] text-sm text-[#0B1F14] dark:text-gray-100 placeholder:text-[#94A3B8] focus:border-[#86EFAC] focus:ring-2 focus:ring-[rgba(34,197,94,0.12)] focus:outline-none" />
              </div>
              <div className="grid md:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold uppercase tracking-wider text-[#64748B] dark:text-gray-400 mb-1">bKash Number</label>
                  <input type="text" value={settingsDraft?.checkoutConfig?.methods?.bkash?.number || ''} onChange={(e) => setSettingsDraft({ ...settingsDraft, checkoutConfig: { ...settingsDraft?.checkoutConfig, methods: { ...settingsDraft?.checkoutConfig?.methods, bkash: { ...settingsDraft?.checkoutConfig?.methods?.bkash, number: e.target.value } } } })} className="w-full px-3 py-2 bg-white dark:bg-[#0F1F16] border border-[#E6EBE8] dark:border-[#1E3327] rounded-[12px] text-sm text-[#0B1F14] dark:text-gray-100 placeholder:text-[#94A3B8] focus:border-[#86EFAC] focus:ring-2 focus:ring-[rgba(34,197,94,0.12)] focus:outline-none" />
                </div>
                <div>
                  <label className="block text-xs font-bold uppercase tracking-wider text-[#64748B] dark:text-gray-400 mb-1">Nagad Number</label>
                  <input type="text" value={settingsDraft?.checkoutConfig?.methods?.nagad?.number || ''} onChange={(e) => setSettingsDraft({ ...settingsDraft, checkoutConfig: { ...settingsDraft?.checkoutConfig, methods: { ...settingsDraft?.checkoutConfig?.methods, nagad: { ...settingsDraft?.checkoutConfig?.methods?.nagad, number: e.target.value } } } })} className="w-full px-3 py-2 bg-white dark:bg-[#0F1F16] border border-[#E6EBE8] dark:border-[#1E3327] rounded-[12px] text-sm text-[#0B1F14] dark:text-gray-100 placeholder:text-[#94A3B8] focus:border-[#86EFAC] focus:ring-2 focus:ring-[rgba(34,197,94,0.12)] focus:outline-none" />
                </div>
              </div>
              <button onClick={() => save({ enabled: settingsDraft?.enabled, accessLevel: settingsDraft?.accessLevel, checkoutConfig: settingsDraft?.checkoutConfig })} disabled={saving || !settingsDraft} className={`px-4 py-2 rounded-[12px] ${ADMIN_DISABLED_BTN} text-xs font-bold uppercase tracking-wider inline-flex items-center gap-1 ${THEME.primaryBtn}`}><Save size={12} /> Save settings</button>
            </div>
          </div>
        </div>
      )}

      <ConfirmDialog
        open={!!confirmDelete}
        title="Delete?"
        message={confirmDeleteMessage}
        confirmLabel="Delete"
        danger
        onConfirm={confirmDeleteItem}
        onCancel={() => setConfirmDelete(null)}
      />
    </div>
  );
}
