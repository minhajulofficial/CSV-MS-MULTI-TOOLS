import React, { useEffect, useState } from 'react';
import { useParams, Link, useNavigate } from 'react-router-dom';
import { ArrowLeft, Shield, Check, Loader2, Copy, Smartphone, User, Mail, MessageCircle, Receipt, ChevronRight } from 'lucide-react';
import Topbar from '../components/Topbar';
import AdSlot from '../components/AdSlot';
import ToolNav from '../components/ToolNav';
import Footer from '../components/Footer';
import SiteMeta from '../components/SiteMeta';
import { getToolSeo } from '../data/toolSeo';
import { useAuth } from '../contexts/AuthContext';
import { useToast } from '../contexts/ToastContext';
import { getFlowAiConfig } from '../services/flowAiProService';
import { addDoc, collection, serverTimestamp } from 'firebase/firestore';
import { db } from '../firebase/config';

const METHOD_BRAND = {
 bkash: { bg: 'bg-[#E2136E]', ring: 'ring-[#E2136E]/30', soft: 'bg-[#E2136E]/10 text-[#E2136E]', label: 'bKash' },
 nagad: { bg: 'bg-[#F6921E]', ring: 'ring-[#F6921E]/30', soft: 'bg-[#F6921E]/10 text-[#F6921E]', label: 'Nagad' },
 rocket: { bg: 'bg-[#8C3494]', ring: 'ring-[#8C3494]/30', soft: 'bg-[#8C3494]/10 text-[#8C3494]', label: 'Rocket' },
};

const inputCls = 'w-full px-3 py-2.5 bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-700 rounded-xl text-sm text-gray-900 dark:text-white placeholder-gray-400 focus:outline-none focus:border-green-500 focus:ring-2 focus:ring-green-500/20 transition-all';
const labelCls = 'block text-[11px] font-bold uppercase tracking-wider text-gray-500 dark:text-gray-400 mb-1.5';

export default function FlowAiProCheckout() {
 const { type, id } = useParams();
 const navigate = useNavigate();
 const { currentUser } = useAuth();
 const toast = useToast();
 const [item, setItem] = useState(null);
 const [config, setConfig] = useState(null);
 const [loading, setLoading] = useState(true);
 const [unavailable, setUnavailable] = useState(false);
 const [submitting, setSubmitting] = useState(false);
 const [copied, setCopied] = useState(false);
 const [form, setForm] = useState({ name: '', email: '', whatsapp: '', method: 'bkash', senderNumber: '', trxId: '', note: '' });

 useEffect(() => {
  getFlowAiConfig().then((cfg) => {
   setConfig(cfg);
   let found = null;
   if (type === 'subscription') found = (cfg.subscriptions || []).find((s) => s.id === id);
   else if (type === 'extension') found = (cfg.extensions || []).find((e) => e.id === id);
   else if (type === 'tool') found = (cfg.externalTools || []).find((t) => t.id === id);
   // D2: a disabled item (or one in a hidden section) must not stay
   // orderable via its direct URL — the hub filters these out, so the
   // checkout page has to enforce the same rule.
   let isUnavailable = false;
   if (found) {
    const sectionOn = type === 'subscription'
     ? cfg.sections?.subscriptions !== false
     : type === 'extension'
      ? cfg.sections?.extensions !== false
      : cfg.sections?.externalTools !== false;
    if (found.enabled === false || !sectionOn) {
     isUnavailable = true;
     found = null;
    }
   }
   setItem(found || null);
   setUnavailable(isUnavailable);
   const methods = Object.entries(cfg?.checkoutConfig?.methods || {}).filter(([, v]) => v.enabled !== false);
   const enabledKeys = methods.map(([k]) => k);
   // Prefill only empty fields and keep the user's chosen method when
   // it is still enabled — this effect re-runs when auth resolves, and
   // it used to overwrite typed name/email and reset the method.
   setForm((prev) => ({
    ...prev,
    method: enabledKeys.includes(prev.method) ? prev.method : (enabledKeys[0] || prev.method),
    name: prev.name || (currentUser?.displayName || ''),
    email: prev.email || (currentUser?.email || ''),
   }));
   setLoading(false);
  });
 }, [type, id, currentUser]);

 // D1: free items (free flag or ৳0 price) are claimed, not paid for —
 // no payment method, no sender number, no TRX ID.
 const isFree = !!item && (!!item.free || Number(item.price || 0) === 0);

 const handleSubmit = async (e) => {
  e.preventDefault();
  if (!form.name.trim() || !form.email.trim() || !form.whatsapp.trim()) {
   toast.error('Please fill name, email and WhatsApp.');
   return;
  }
  if (!isFree && (!form.senderNumber.trim() || !form.trxId.trim())) {
   toast.error('Please fill payment details (sender number & TRX ID).');
   return;
  }
  setSubmitting(true);
  try {
   const methods = config?.checkoutConfig?.methods || {};
   const receiverNumber = isFree ? '' : (methods[form.method]?.number || '');
   const payload = {
    uid: currentUser?.uid || 'guest',
    userEmail: form.email.trim(),
    userName: form.name.trim(),
    whatsapp: form.whatsapp.trim(),
    planId: `flowai-${type}-${id}`,
    planName: item.title || item.name,
    method: isFree ? 'free' : form.method,
    methodLabel: isFree ? 'Free' : (methods[form.method]?.label || form.method),
    receiverNumber,
    senderNumber: isFree ? '' : form.senderNumber.trim(),
    trxId: isFree ? '' : form.trxId.trim().toUpperCase(),
    amount: item.price || 0,
    currency: item.currency || config?.checkoutConfig?.currency || 'BDT',
    amountUsd: item.priceUsd || null,
    note: form.note.trim(),
    type: `flowai-${type}`,
    flowaiType: type,
    flowaiId: id,
    status: 'pending',
    createdAt: serverTimestamp(),
   };
   await addDoc(collection(db, 'payment_requests'), payload);
   toast.success(isFree ? 'Free plan claimed! Admin will deliver access soon.' : 'Payment submitted! Admin will verify within 2 hours.');
   navigate('/tools/flow-ai-pro');
  } catch (err) {
   toast.error(err?.message || 'Failed to submit. Please try again.');
  }
  setSubmitting(false);
 };

 const copyNumber = (num) => {
  if (!num) return;
  try {
   const p = navigator.clipboard?.writeText?.(num);
   if (p && typeof p.catch === 'function') p.catch(() => {});
  } catch {
   // Clipboard unavailable (e.g. non-secure context) — copy just does nothing.
  }
  setCopied(true);
  setTimeout(() => setCopied(false), 1200);
 };

 if (loading) {
  return (
   <div className="min-h-screen flex flex-col bg-gray-50 dark:bg-[#0a1a0f]">
    <SiteMeta {...getToolSeo('flowAiPro')} />
    <ToolNav />
    <Topbar hideSidebarToggle withToolNav />
    <main className="flex-1 pt-[56px] lg:pl-[var(--toolnav-w,220px)]">
     <div className="max-w-3xl mx-auto px-4 py-6 animate-pulse">
      <div className="h-4 w-32 rounded bg-gray-200 dark:bg-gray-800 mb-4" />
      <div className="rounded-2xl bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-700 p-6">
       <div className="h-7 w-64 rounded-lg bg-gray-200 dark:bg-gray-800 mb-2" />
       <div className="h-4 w-48 rounded bg-gray-200 dark:bg-gray-800 mb-6" />
       <div className="grid md:grid-cols-2 gap-4">
        {[0, 1, 2, 3].map((i) => <div key={i} className="h-11 rounded-xl bg-gray-200 dark:bg-gray-800" />)}
       </div>
      </div>
     </div>
    </main>
    <Footer />
   </div>
  );
 }

 if (!item) {
  return (
   <div className="min-h-screen flex flex-col bg-gray-50 dark:bg-[#0a1a0f]">
    <SiteMeta {...getToolSeo('flowAiPro')} />
    <ToolNav />
    <Topbar hideSidebarToggle withToolNav />
    <main className="flex-1 pt-[56px] lg:pl-[var(--toolnav-w,220px)]">
     <div className="max-w-2xl mx-auto px-4 py-8 text-center">
      <p className="text-gray-500 dark:text-gray-400">{unavailable ? 'This item is currently unavailable.' : 'Item not found.'}</p>
      <Link to="/tools/flow-ai-pro" className="inline-flex items-center gap-1.5 mt-4 text-sm font-bold text-green-600 hover:text-green-500">← Back to Flow AI Pro</Link>
     </div>
    </main>
    <Footer />
   </div>
  );
 }

 const methods = config?.checkoutConfig?.methods || {};
 const enabledMethods = Object.entries(methods).filter(([, v]) => v.enabled !== false);
 const instructions = isFree
  ? 'This plan is free — no payment needed. Submit your details and admin will deliver access.'
  : (config?.checkoutConfig?.instructions || 'Send money and submit your transaction ID.');
 const activeMethod = methods[form.method] || {};
 const brand = METHOD_BRAND[form.method] || { bg: 'bg-green-600', ring: 'ring-green-500/30', soft: 'bg-green-500/10 text-green-600', label: form.method };
 const title = item.title || item.name;

 return (
  <div className="min-h-screen flex flex-col bg-gray-50 dark:bg-[#0a1a0f]">
   <SiteMeta title={`Checkout — ${title} · Flow AI Pro`} description={item.description} />
   <ToolNav />
   <Topbar hideSidebarToggle withToolNav />
   <main className="flex-1 pt-[56px] lg:pl-[var(--toolnav-w,220px)]">
     <AdSlot slotId="site-top" />
    <div className="max-w-3xl mx-auto px-4 py-6">
     <Link to={`/tools/flow-ai-pro/${type}/${id}`} className="inline-flex items-center gap-1.5 text-xs font-bold text-gray-500 hover:text-green-600 dark:text-gray-400 dark:hover:text-green-400 mb-4">
      <ArrowLeft size={12} /> Back to Details
     </Link>

     {/* Order summary — Plan → Duration → Price → Features → Total */}
     <div className="rounded-2xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-900 p-5 md:p-6 mb-5 shadow-sm">
      <div className="flex items-center gap-2 mb-4">
       <Receipt size={16} className="text-violet-500" />
       <h2 className="text-sm font-bold uppercase tracking-wider text-gray-500 dark:text-gray-400">Order Summary</h2>
      </div>
      <div className="flex items-start gap-4">
       {item.logoUrl ? (
        <img src={item.logoUrl} alt="" loading="lazy" className="w-14 h-14 rounded-2xl object-cover border border-gray-200 dark:border-gray-700 shrink-0" />
       ) : (
        <div className="w-14 h-14 rounded-2xl bg-gradient-to-br from-violet-500 to-indigo-600 flex items-center justify-center text-white text-xl font-extrabold shrink-0">
         {(title || 'F').charAt(0)}
        </div>
       )}
       <div className="flex-1 min-w-0">
        <h1 className="text-xl md:text-2xl font-extrabold text-gray-900 dark:text-white leading-tight">{title}</h1>
        <p className="text-xs text-gray-500 dark:text-gray-400 mt-1">
         {type === 'subscription' ? (item.months ? `${item.months} months plan` : 'Subscription') : type === 'extension' ? 'Extension' : 'External tool'}
         {item.priceUsd != null ? ` · $${item.priceUsd}` : ''}
        </p>
       </div>
       <div className="text-right shrink-0">
        {item.originalPrice ? <p className="text-xs line-through text-gray-400">৳{item.originalPrice}</p> : null}
        <p className="text-2xl md:text-3xl font-extrabold text-gray-900 dark:text-white">{isFree ? 'FREE' : `৳${item.price || 0}`}</p>
        {item.free ? <span className="text-[10px] bg-green-100 dark:bg-green-900/30 text-green-600 dark:text-green-400 px-2 py-0.5 rounded-full font-bold">FREE</span> : null}
       </div>
      </div>
      {(item.features || []).length > 0 && (
       <ul className="mt-4 pt-4 border-t border-gray-100 dark:border-gray-800 grid sm:grid-cols-2 gap-x-4 gap-y-1.5">
        {(item.features || []).slice(0, 6).map((f, i) => (
         <li key={i} className="flex items-start gap-1.5 text-xs text-gray-700 dark:text-gray-300">
          <Check size={12} className="text-green-500 mt-0.5 shrink-0" />{f}</li>
        ))}
       </ul>
      )}
      <div className="mt-4 pt-3 border-t border-gray-100 dark:border-gray-800 flex items-center justify-between">
       <span className="text-sm font-bold text-gray-900 dark:text-white">Final payable amount</span>
       <span className="text-xl font-extrabold text-violet-600 dark:text-violet-400">{isFree ? 'FREE' : `৳${item.price || 0}`}</span>
      </div>
     </div>

     <div className="rounded-2xl bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-700 p-5 md:p-6 shadow-sm">
      <h2 className="text-lg font-extrabold text-gray-900 dark:text-white">Checkout</h2>
      <p className="text-xs text-gray-500 dark:text-gray-400 mt-1 mb-5">{isFree ? 'Claim this free plan — admin will deliver access after you submit.' : 'Complete the 3 steps below — plan activates after admin verification.'}</p>

      <div className="mb-5 p-3 rounded-xl bg-amber-50 dark:bg-amber-900/20 border border-amber-200 dark:border-amber-800 text-xs text-amber-800 dark:text-amber-200 leading-relaxed">
       {instructions}
      </div>

      <form onSubmit={handleSubmit} className="space-y-6">
       {/* Step 1 — info */}
       <div>
        <div className="flex items-center gap-2 mb-3">
         <span className="flex h-6 w-6 items-center justify-center rounded-full bg-violet-600 text-white text-[11px] font-extrabold">1</span>
         <h3 className="text-sm font-bold text-gray-900 dark:text-white">Your information</h3>
        </div>
        <div className="grid md:grid-cols-2 gap-3">
         <div>
          <label className={labelCls}>Full Name *</label>
          <div className="relative">
           <User size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
           <input type="text" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="Your name" className={`${inputCls} pl-9`} required />
          </div>
         </div>
         <div>
          <label className={labelCls}>Email *</label>
          <div className="relative">
           <Mail size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
           <input type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} placeholder="you@example.com" className={`${inputCls} pl-9`} required />
          </div>
         </div>
        </div>
        <div className="mt-3">
         <label className={labelCls}>WhatsApp Number *</label>
         <div className="relative">
          <MessageCircle size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
          <input type="tel" value={form.whatsapp} onChange={(e) => setForm({ ...form, whatsapp: e.target.value })} placeholder="01XXXXXXXXX" className={`${inputCls} pl-9`} required />
         </div>
        </div>
       </div>

       {/* Step 2 — method (paid orders only) */}
       {!isFree && (
       <div>
        <div className="flex items-center gap-2 mb-3">
         <span className="flex h-6 w-6 items-center justify-center rounded-full bg-violet-600 text-white text-[11px] font-extrabold">2</span>
         <h3 className="text-sm font-bold text-gray-900 dark:text-white">Payment method</h3>
        </div>
        {enabledMethods.length === 0 && (
         <p className="text-xs text-amber-600 dark:text-amber-400 bg-amber-50 dark:bg-amber-900/20 border border-amber-200 dark:border-amber-800 rounded-xl p-3">No payment methods enabled. Please contact admin.</p>
        )}
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
         {enabledMethods.map(([key, cfg]) => {
          const b = METHOD_BRAND[key] || { bg: 'bg-gray-500', ring: 'ring-gray-500/30', label: cfg.label || key };
          const selected = form.method === key;
          return (
           <button
            key={key}
            type="button"
            onClick={() => setForm({ ...form, method: key })}
            className={`relative flex flex-col items-center gap-1 px-3 py-3 rounded-xl border-2 text-sm font-extrabold transition-all ${selected ? `border-transparent ${b.bg} text-white shadow-lg ring-4 ${b.ring}` : 'border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 text-gray-700 dark:text-gray-200 hover:border-gray-300 dark:hover:border-gray-600'}`}
           >
            {selected && <span className="absolute -top-2 -right-2 flex h-5 w-5 items-center justify-center rounded-full bg-green-500 text-white"><Check size={12} /></span>}
            {b.label}
            <span className={`text-[10px] font-semibold ${selected ? 'text-white/80' : 'text-gray-400'}`}>{cfg.label && cfg.label !== b.label ? cfg.label : 'Send Money'}</span>
           </button>
          );
         })}
        </div>
        {activeMethod.number && (
         <div className={`mt-3 rounded-xl border-2 border-dashed p-4 ${brand.soft} border-current`}>
          <p className="text-[10px] font-bold uppercase tracking-[0.2em] opacity-80">Send ৳{item.price || 0} to this {activeMethod.label || form.method} number</p>
          <div className="flex items-center justify-between mt-1.5 gap-2">
           <p className="text-2xl font-extrabold tracking-wider font-mono text-gray-900 dark:text-white">{activeMethod.number}</p>
           <button
            type="button"
            onClick={() => copyNumber(activeMethod.number)}
            className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-gray-900 dark:bg-white text-white dark:text-gray-900 text-xs font-bold hover:opacity-90 shrink-0 disabled:opacity-40 disabled:cursor-not-allowed"
           >
            {copied ? <Check size={13} /> : <Copy size={13} />} {copied ? 'Copied' : 'Copy'}
           </button>
          </div>
          <p className="text-[11px] mt-2 opacity-80">Use <strong>“Send Money”</strong> (not Payment/Cash Out), then submit the TRX ID below.</p>
         </div>
        )}
       </div>
       )}

       {/* Step 3 — TRX (paid orders only) */}
       {!isFree && (
       <div>
        <div className="flex items-center gap-2 mb-3">
         <span className="flex h-6 w-6 items-center justify-center rounded-full bg-violet-600 text-white text-[11px] font-extrabold">3</span>
         <h3 className="text-sm font-bold text-gray-900 dark:text-white">Transaction details</h3>
        </div>
        <div className="grid md:grid-cols-2 gap-3">
         <div>
          <label className={labelCls}>Your Sender Number *</label>
          <div className="relative">
           <Smartphone size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
           <input type="tel" value={form.senderNumber} onChange={(e) => setForm({ ...form, senderNumber: e.target.value })} placeholder="The number you sent from" className={`${inputCls} pl-9`} required />
          </div>
         </div>
         <div>
          <label className={labelCls}>Transaction ID (TRX) *</label>
          <input type="text" value={form.trxId} onChange={(e) => setForm({ ...form, trxId: e.target.value.toUpperCase() })} placeholder="e.g. 8N9A4P21XX" required className={`${inputCls} font-mono tracking-wider`} />
         </div>
        </div>
        <p className="text-[11px] text-gray-400 dark:text-gray-500 mt-1.5">Find this in your bKash/Nagad confirmation SMS or app history.</p>
        <div className="mt-3">
         <label className={labelCls}>Note (optional)</label>
         <textarea value={form.note} onChange={(e) => setForm({ ...form, note: e.target.value })} placeholder="Any additional info..." rows={2} className={`${inputCls} resize-none`} />
        </div>
       </div>
       )}

       {isFree && (
       <div>
        <label className={labelCls}>Note (optional)</label>
        <textarea value={form.note} onChange={(e) => setForm({ ...form, note: e.target.value })} placeholder="Any additional info..." rows={2} className={`${inputCls} resize-none`} />
       </div>
       )}

       <div className="rounded-xl bg-gray-50 dark:bg-gray-800 border border-gray-200 dark:border-gray-700 p-4">
        <div className="flex items-center justify-between">
         <span className="text-sm font-bold text-gray-900 dark:text-white">Total to Pay</span>
         <span className="text-2xl font-extrabold text-gray-900 dark:text-white">{isFree ? 'FREE' : `৳${item.price || 0}`}</span>
        </div>
        <p className="text-xs text-gray-500 dark:text-gray-400 mt-1 flex items-center gap-1"><Shield size={12} className="text-green-500" /> Secure checkout · Admin verifies within 2 hours</p>
       </div>

       <button type="submit" disabled={submitting || (!isFree && enabledMethods.length === 0)} className="w-full flex items-center justify-center gap-2 px-6 py-3.5 rounded-xl bg-gradient-to-r from-violet-600 to-indigo-600 hover:from-violet-500 hover:to-indigo-500 text-white text-sm font-bold shadow-lg shadow-violet-500/25 disabled:opacity-40 disabled:cursor-not-allowed transition-all">
        {submitting ? <Loader2 size={16} className="animate-spin" /> : <Check size={16} />} {submitting ? 'Submitting…' : isFree ? 'Claim Free' : `Submit Payment — ৳${item.price || 0}`} <ChevronRight size={14} />
       </button>

       <p className="text-[11px] text-gray-500 dark:text-gray-400 text-center">By submitting, you agree to our Terms. Admin will contact you via email/WhatsApp after verification.</p>
      </form>
     </div>
    </div>
     <AdSlot slotId="site-bottom" />
   </main>
   <Footer />
  </div>
 );
}
