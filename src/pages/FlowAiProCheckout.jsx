import React, { useEffect, useState } from 'react';
import { useParams, Link, useNavigate } from 'react-router-dom';
import { ArrowLeft, Shield, Check, Loader2 } from 'lucide-react';
import Topbar from '../components/Topbar';
import ToolNav from '../components/ToolNav';
import Footer from '../components/Footer';
import { useAuth } from '../contexts/AuthContext';
import { useToast } from '../contexts/ToastContext';
import { getFlowAiConfig } from '../services/flowAiProService';
import { addDoc, collection, serverTimestamp } from 'firebase/firestore';
import { db } from '../firebase/config';

export default function FlowAiProCheckout() {
  const { type, id } = useParams();
  const navigate = useNavigate();
  const { currentUser } = useAuth();
  const toast = useToast();
  const [item, setItem] = useState(null);
  const [config, setConfig] = useState(null);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [form, setForm] = useState({ name: '', email: '', whatsapp: '', method: 'bkash', senderNumber: '', trxId: '', note: '' });

  useEffect(() => {
    getFlowAiConfig().then((cfg) => {
      setConfig(cfg);
      let found = null;
      if (type === 'subscription') found = (cfg.subscriptions || []).find((s) => s.id === id);
      else if (type === 'extension') found = (cfg.extensions || []).find((e) => e.id === id);
      else if (type === 'tool') found = (cfg.externalTools || []).find((t) => t.id === id);
      setItem(found || null);
      setLoading(false);
      if (currentUser) {
        setForm((prev) => ({ ...prev, name: currentUser.displayName || '', email: currentUser.email || '' }));
      }
    });
  }, [type, id, currentUser]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!form.name.trim() || !form.email.trim() || !form.whatsapp.trim()) {
      toast.error('Please fill name, email and WhatsApp.');
      return;
    }
    if (!form.senderNumber.trim() || !form.trxId.trim()) {
      toast.error('Please fill payment details (sender number & TRX ID).');
      return;
    }
    setSubmitting(true);
    try {
      const methods = config?.checkoutConfig?.methods || {};
      const receiverNumber = methods[form.method]?.number || '';
      const payload = {
        uid: currentUser?.uid || 'guest',
        userEmail: form.email.trim(),
        userName: form.name.trim(),
        whatsapp: form.whatsapp.trim(),
        planId: `flowai-${type}-${id}`,
        planName: item.title || item.name,
        method: form.method,
        methodLabel: methods[form.method]?.label || form.method,
        receiverNumber,
        senderNumber: form.senderNumber.trim(),
        trxId: form.trxId.trim(),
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
      toast.success('Payment submitted! Admin will verify within 2 hours.');
      navigate('/tools/flow-ai-pro');
    } catch (err) {
      toast.error(err?.message || 'Failed to submit. Please try again.');
    }
    setSubmitting(false);
  };

  if (loading) {
    return (
      <div className="min-h-screen flex flex-col bg-gray-50 dark:bg-[#0a1a0f]">
        <ToolNav />
        <Topbar />
        <main className="flex-1 pt-[56px] lg:pl-[var(--toolnav-w,220px)] flex items-center justify-center">
          <div className="text-sm text-gray-500">Loading checkout...</div>
        </main>
      </div>
    );
  }

  if (!item) {
    return (
      <div className="min-h-screen flex flex-col bg-gray-50 dark:bg-[#0a1a0f]">
        <ToolNav />
        <Topbar hideSidebarToggle withToolNav />
        <main className="flex-1 pt-[56px] lg:pl-[var(--toolnav-w,220px)]">
          <div className="max-w-2xl mx-auto px-4 py-8 text-center">
            <p className="text-gray-500">Item not found.</p>
            <Link to="/tools/flow-ai-pro" className="inline-flex items-center gap-1.5 mt-4 text-sm text-green-600 hover:text-green-500">← Back</Link>
          </div>
        </main>
      </div>
    );
  }

  const methods = config?.checkoutConfig?.methods || {};
  const enabledMethods = Object.entries(methods).filter(([, v]) => v.enabled !== false);
  const instructions = config?.checkoutConfig?.instructions || 'Send money and submit your transaction ID.';

  return (
    <div className="min-h-screen flex flex-col bg-gray-50 dark:bg-[#0a1a0f]">
      <ToolNav />
      <Topbar hideSidebarToggle withToolNav />
      <main className="flex-1 pt-[56px] lg:pl-[var(--toolnav-w,220px)]">
        <div className="max-w-2xl mx-auto px-4 py-6">
          <Link to={`/tools/flow-ai-pro/${type}/${id}`} className="inline-flex items-center gap-1.5 text-xs text-gray-500 hover:text-green-600 dark:text-gray-400 mb-4">
            <ArrowLeft size={12} /> Back to Details
          </Link>

          <div className="rounded-2xl bg-white dark:bg-gray-800/50 border border-gray-200 dark:border-gray-700 p-6">
            <h1 className="text-xl font-bold">Checkout — {item.title || item.name}</h1>
            <p className="text-sm text-gray-500 dark:text-gray-400 mt-1">{type === 'subscription' ? `${item.months} months · ৳${item.price} ($${item.priceUsd})` : item.description?.slice(0, 80)}</p>

            <div className="mt-4 p-3 rounded-xl bg-amber-50 dark:bg-amber-900/20 border border-amber-200 dark:border-amber-800 text-xs text-amber-800 dark:text-amber-200">
              {instructions}
            </div>

            <form onSubmit={handleSubmit} className="mt-6 space-y-4">
              <div className="grid md:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold uppercase tracking-wider text-gray-600 dark:text-gray-400 mb-1">Full Name *</label>
                  <input type="text" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="Your name" className="w-full px-3 py-2.5 bg-gray-50 dark:bg-gray-900 border border-gray-200 dark:border-gray-700 rounded-lg text-sm focus:outline-none focus:border-green-500" required />
                </div>
                <div>
                  <label className="block text-xs font-bold uppercase tracking-wider text-gray-600 dark:text-gray-400 mb-1">Email *</label>
                  <input type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} placeholder="you@example.com" className="w-full px-3 py-2.5 bg-gray-50 dark:bg-gray-900 border border-gray-200 dark:border-gray-700 rounded-lg text-sm focus:outline-none focus:border-green-500" required />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-gray-600 dark:text-gray-400 mb-1">WhatsApp Number *</label>
                <input type="tel" value={form.whatsapp} onChange={(e) => setForm({ ...form, whatsapp: e.target.value })} placeholder="01XXXXXXXXX" className="w-full px-3 py-2.5 bg-gray-50 dark:bg-gray-900 border border-gray-200 dark:border-gray-700 rounded-lg text-sm focus:outline-none focus:border-green-500" required />
              </div>

              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-gray-600 dark:text-gray-400 mb-1">Payment Method *</label>
                <div className="flex gap-2">
                  {enabledMethods.map(([key, cfg]) => (
                    <button
                      key={key}
                      type="button"
                      onClick={() => setForm({ ...form, method: key })}
                      className={`flex-1 px-3 py-2.5 rounded-lg border text-sm font-bold capitalize transition-colors ${form.method === key ? 'bg-green-500 text-white border-green-500' : 'bg-white dark:bg-gray-900 border-gray-200 dark:border-gray-700 hover:border-green-500'}`}
                    >
                      {cfg.label || key} {cfg.number ? `· ${cfg.number}` : ''}
                    </button>
                  ))}
                  {enabledMethods.length === 0 && <p className="text-xs text-gray-500">No payment methods enabled. Contact admin.</p>}
                </div>
                {methods[form.method]?.number && (
                  <p className="text-xs text-gray-500 dark:text-gray-400 mt-2">Send <strong>৳{item.price}</strong> to <strong>{methods[form.method].number}</strong> via {methods[form.method].label || form.method} (Send Money)</p>
                )}
              </div>

              <div className="grid md:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold uppercase tracking-wider text-gray-600 dark:text-gray-400 mb-1">Sender Number *</label>
                  <input type="tel" value={form.senderNumber} onChange={(e) => setForm({ ...form, senderNumber: e.target.value })} placeholder="Your bKash/Nagad number" className="w-full px-3 py-2.5 bg-gray-50 dark:bg-gray-900 border border-gray-200 dark:border-gray-700 rounded-lg text-sm focus:outline-none focus:border-green-500" required />
                </div>
                <div>
                  <label className="block text-xs font-bold uppercase tracking-wider text-gray-600 dark:text-gray-400 mb-1">Transaction ID *</label>
                  <input type="text" value={form.trxId} onChange={(e) => setForm({ ...form, trxId: e.target.value })} placeholder="TRX ID from SMS/app" className="w-full px-3 py-2.5 bg-gray-50 dark:bg-gray-900 border border-gray-200 dark:border-gray-700 rounded-lg text-sm focus:outline-none focus:border-green-500" required />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-gray-600 dark:text-gray-400 mb-1">Note (optional)</label>
                <textarea value={form.note} onChange={(e) => setForm({ ...form, note: e.target.value })} placeholder="Any additional info..." rows={3} className="w-full px-3 py-2.5 bg-gray-50 dark:bg-gray-900 border border-gray-200 dark:border-gray-700 rounded-lg text-sm focus:outline-none focus:border-green-500 resize-none" />
              </div>

              <div className="rounded-xl bg-gray-50 dark:bg-gray-900 border border-gray-200 dark:border-gray-700 p-4">
                <div className="flex items-center justify-between">
                  <span className="text-sm font-bold">Total to Pay</span>
                  <span className="text-xl font-extrabold">৳{item.price || 0}</span>
                </div>
                <p className="text-xs text-gray-500 dark:text-gray-400 mt-1 flex items-center gap-1"><Shield size={12} className="text-green-500" /> Secure checkout · Admin verifies within 2 hours</p>
              </div>

              <button type="submit" disabled={submitting} className="w-full flex items-center justify-center gap-2 px-6 py-3 rounded-xl bg-gradient-to-r from-violet-600 to-indigo-600 hover:from-violet-500 hover:to-indigo-500 text-white text-sm font-bold disabled:opacity-40">
                {submitting ? <Loader2 size={16} className="animate-spin" /> : <Check size={16} />} Submit Payment — ৳{item.price}
              </button>

              <p className="text-[11px] text-gray-500 dark:text-gray-400 text-center">By submitting, you agree to our Terms. Admin will contact you via email/WhatsApp after verification.</p>
            </form>
          </div>
        </div>
      </main>
      <Footer />
    </div>
  );
}
