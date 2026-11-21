import React, { useEffect, useMemo, useState } from 'react';
import { X, CreditCard, Smartphone, Copy, Check, Loader2, ShieldCheck, AlertCircle } from 'lucide-react';
import { useSiteSettings } from '../contexts/SettingsContext';
import { useAuth } from '../contexts/AuthContext';
import { useToast } from '../contexts/ToastContext';
import { submitPaymentRequest } from '../services/userService';
import { visiblePriceEntries, currencySymbolFor } from '../utils/pricing';
import useEscapeKey from '../hooks/useEscapeKey';

/**
 * Manual mobile-money payment flow tailored for Bangladeshi users.
 * The user selects a method (bKash / Nagad), sends money to the admin
 * number using the platform's "Send Money" feature, and submits the
 * sender number + TRX ID + plan they want activated. The request lands
 * in /payment_requests and the admin reviews it from the admin panel.
 */

// Amount to send in the settlement currency: BDT plans are priced in taka
// already (no FX conversion); USD plans convert at the admin's fx rate
// (pricing rebuild, PLAN12 §3.8).
function amountForPlan(plan, fxRate) {
  if (!plan) return 0;
  if (String(plan.currency || 'USD').toUpperCase() === 'BDT') return Math.round(Number(plan.price) || 0);
  return Math.round((Number(plan.price) || 0) * (Number(fxRate) || 0));
}

export default function PaymentModal({ onClose, planId: initialPlanId }) {
  const { settings } = useSiteSettings();
  const { currentUser, userDoc } = useAuth();
  const toast = useToast();

  useEscapeKey(onClose);

  const payments = useMemo(() => settings?.payments || {}, [settings?.payments]);
  const prices = useMemo(() => settings?.prices || {}, [settings?.prices]);
  const fxRate = Number(payments.fxRate) || 110;
  const currency = payments.currency || 'BDT';
  // Students-only plans (Student package) are offered only to students
  // (userDoc.category === 'student') — everyone else never sees the option.
  const isStudent = (userDoc?.category || '').toLowerCase() === 'student';
  const visiblePlans = useMemo(
    () => visiblePriceEntries(prices, undefined, { isStudent }),
    [prices, isStudent],
  );

  const availableMethods = useMemo(() => {
    return Object.entries(payments.methods || {})
      .filter(([, m]) => m && m.enabled && m.number)
      .map(([id, m]) => ({ id, ...m }));
  }, [payments.methods]);

  const [method, setMethod] = useState(availableMethods[0]?.id || '');
  const [planId, setPlanId] = useState(initialPlanId || Object.keys(prices)[0] || '');

  // If the requested plan is not buyable for this viewer (e.g. a
  // students-only plan opened by a non-student, or a plan deactivated
  // after the page loaded), fall back to the first visible plan.
  useEffect(() => {
    if (planId && !visiblePlans.some(([id]) => id === planId)) {
      setPlanId(visiblePlans[0]?.[0] || '');
    }
  }, [planId, visiblePlans]);
  const [trx, setTrx] = useState('');
  const [senderNumber, setSenderNumber] = useState('');
  const [amount, setAmount] = useState('');
  const [note, setNote] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [done, setDone] = useState(false);
  const [copied, setCopied] = useState(false);

  // PipraPay online gateway (admin-toggleable via settings.payments.gateways).
  const gateways = payments.gateways || { manual: true, piprapay: false };
  const piprapayOn = gateways.piprapay === true;
  const manualOn = gateways.manual !== false;
  const [gateway, setGateway] = useState(piprapayOn && !manualOn ? 'piprapay' : 'manual');
  const [ppName, setPpName] = useState(currentUser?.displayName || '');
  const [ppEmail, setPpEmail] = useState(currentUser?.email || '');
  const [ppPhone, setPpPhone] = useState('');

  useEffect(() => {
    if (!method && availableMethods[0]) setMethod(availableMethods[0].id);
  }, [availableMethods, method]);

  useEffect(() => {
    // Auto-fill the amount from the chosen plan: BDT plans are already in
    // taka; USD plans convert at the admin's fx rate (pricing rebuild).
    const plan = prices[planId];
    if (!plan) return;
    setAmount(String(amountForPlan(plan, fxRate)));
  }, [planId, prices, fxRate]);

  const selectedMethod = availableMethods.find((m) => m.id === method);
  const selectedPlan = prices[planId];

  function copyNumber() {
    if (!selectedMethod?.number) return;
    navigator.clipboard.writeText(selectedMethod.number).catch(() => {});
    setCopied(true);
    setTimeout(() => setCopied(false), 1200);
  }

  async function handlePipraPay() {
    if (!currentUser) {
      toast.error('Please sign in to pay online.');
      return;
    }
    if (!planId) {
      toast.error('Please choose a plan.');
      return;
    }
    if (!ppName.trim() || !ppEmail.trim() || !ppPhone.trim()) {
      toast.error('Please fill name, email and WhatsApp number.');
      return;
    }
    setSubmitting(true);
    try {
      const idToken = await currentUser.getIdToken();
      const res = await fetch('/api/piprapay-create', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          idToken,
          planId,
          name: ppName.trim(),
          email: ppEmail.trim(),
          whatsapp: ppPhone.trim(),
          origin: window.location.origin,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.ok || !data.pp_url) {
        toast.error([data.message, data.detail].filter(Boolean).join(' ') || 'Could not start online checkout.');
        setSubmitting(false);
        return;
      }
      window.location.href = data.pp_url;
    } catch {
      toast.error('Could not start online checkout. Please try again.');
      setSubmitting(false);
    }
  }

  async function handleSubmit(e) {
    e.preventDefault();
    if (!currentUser) {
      toast.error('Please sign in to submit a payment.');
      return;
    }
    if (!planId) {
      toast.error('Please choose a plan.');
      return;
    }
    if (!method) {
      toast.error('Please choose a payment method.');
      return;
    }
    const cleanedTrx = trx.trim().toUpperCase();
    if (!cleanedTrx || cleanedTrx.length < 6) {
      toast.error('Please enter a valid Transaction ID (TRX).');
      return;
    }
    setSubmitting(true);
    try {
      await submitPaymentRequest({
        uid: currentUser.uid,
        email: currentUser.email || '',
        displayName: currentUser.displayName || '',
        method,
        methodLabel: selectedMethod?.label || method,
        receiverNumber: selectedMethod?.number || '',
        senderNumber: senderNumber.trim(),
        trxId: cleanedTrx,
        planId,
        planName: selectedPlan?.name || planId,
        planCredits: Number(selectedPlan?.credits) || 0,
        amount: Number(amount) || 0,
        // amountUsd is only meaningful for USD-priced plans; BDT plans
        // settle in taka (pricing rebuild).
        amountUsd: String(selectedPlan?.currency || 'USD').toUpperCase() === 'USD' ? (Number(selectedPlan?.price) || 0) : 0,
        currency,
        note: note.trim(),
      });
      setDone(true);
      toast.success('Payment submitted. Admin will activate your plan shortly.');
    } catch (err) {
      toast.error('Could not submit. Please try again or contact support.');
    }
    setSubmitting(false);
  }

  if (!payments.enabled) {
    return (
      <Wrapper onClose={onClose}>
        <div className="px-7 py-10 text-center">
          <CreditCard size={28} className="mx-auto text-gray-300 dark:text-gray-700 mb-3" />
          <p className="text-sm font-bold text-gray-900 dark:text-white">Payments are temporarily unavailable.</p>
          <p className="text-xs text-gray-500 dark:text-gray-400 mt-1">Please check back soon or contact support.</p>
        </div>
      </Wrapper>
    );
  }

  if (done) {
    return (
      <Wrapper onClose={onClose}>
        <div className="px-7 py-10 text-center">
          <div className="mx-auto w-12 h-12 rounded-full bg-green-100 dark:bg-green-900/30 text-green-600 dark:text-green-400 flex items-center justify-center mb-3">
            <ShieldCheck size={20} />
          </div>
          <p className="text-base font-extrabold text-gray-900 dark:text-white">Payment submitted</p>
          <p className="text-xs text-gray-500 dark:text-gray-400 mt-2 leading-relaxed">
            Your TRX <span className="font-mono font-bold text-gray-700 dark:text-gray-300">{trx.trim().toUpperCase()}</span> for the {selectedPlan?.name || planId} plan
            has been received. The admin will verify and activate your plan within a few hours.
          </p>
          <button
            onClick={onClose}
            className="mt-5 w-full py-2.5 rounded-xl bg-green-500 hover:bg-green-600 text-white text-xs font-bold uppercase tracking-wider transition-all"
          >
            Close
          </button>
        </div>
      </Wrapper>
    );
  }

  return (
    <Wrapper onClose={onClose}>
      <form onSubmit={handleSubmit} className="px-7 pt-7 pb-6 space-y-5">
        <div>
          <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-green-100 dark:bg-green-900/30 text-green-600 dark:text-green-400 text-[10px] font-bold uppercase tracking-[0.25em]">
            <Smartphone size={11} /> Mobile Money
          </div>
          <h2 className="text-xl font-extrabold tracking-tight mt-2 text-gray-900 dark:text-white">Activate your plan</h2>
          <p className="text-xs text-gray-500 dark:text-gray-400 mt-1 leading-relaxed">
            {payments.instructions || "Send money to the receiver number, then submit the TRX ID below."}
          </p>
        </div>

        {piprapayOn && manualOn && (
          <div className="grid grid-cols-2 gap-2 p-1 rounded-xl bg-gray-100 dark:bg-gray-800">
            <button
              type="button"
              onClick={() => setGateway('manual')}
              className={`py-2 rounded-lg text-[11px] font-bold uppercase tracking-wider transition-all ${gateway === 'manual' ? 'bg-white dark:bg-gray-900 shadow text-gray-900 dark:text-white' : 'text-gray-500 dark:text-gray-400'}`}
            >
              Manual
            </button>
            <button
              type="button"
              onClick={() => setGateway('piprapay')}
              className={`py-2 rounded-lg text-[11px] font-bold uppercase tracking-wider transition-all ${gateway === 'piprapay' ? 'bg-green-500 text-white shadow' : 'text-gray-500 dark:text-gray-400'}`}
            >
              Online ⚡
            </button>
          </div>
        )}

        {gateway === 'piprapay' ? (
          <div className="space-y-4">
            <Field label="Plan">
              <select value={planId} onChange={(e) => setPlanId(e.target.value)} className="input">
                {visiblePlans.map(([id, p]) => (
                  <option key={id} value={id}>
                    {p.name || id} — {currencySymbolFor(p.currency)}{Number(p.price || 0).toLocaleString()} ({Number(p.credits || 0).toLocaleString()} credits)
                  </option>
                ))}
              </select>
            </Field>
            <div className="rounded-xl border border-green-200 dark:border-green-900 bg-green-50/70 dark:bg-green-900/20 p-4 text-center">
              <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-green-700 dark:text-green-400">Pay securely online</p>
              <p className="text-2xl font-extrabold text-gray-900 dark:text-white mt-1">
                {selectedPlan ? `${amountForPlan(selectedPlan, fxRate).toLocaleString()} ${currency}` : ''}
              </p>
              <p className="text-[11px] text-green-700 dark:text-green-400 mt-1">bKash · Nagad · Rocket · Cards via PipraPay</p>
            </div>
            <Field label="Full name">
              <input type="text" value={ppName} onChange={(e) => setPpName(e.target.value)} placeholder="Your name" className="input" />
            </Field>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <Field label="Email">
                <input type="email" value={ppEmail} onChange={(e) => setPpEmail(e.target.value)} placeholder="you@example.com" className="input" />
              </Field>
              <Field label="WhatsApp number">
                <input type="tel" value={ppPhone} onChange={(e) => setPpPhone(e.target.value)} placeholder="01XXXXXXXXX" className="input" />
              </Field>
            </div>
            <button
              type="button"
              onClick={handlePipraPay}
              disabled={submitting}
              className="w-full py-3 rounded-xl bg-green-500 hover:bg-green-600 text-white text-xs font-bold uppercase tracking-wider transition-all flex items-center justify-center gap-2 disabled:opacity-40"
            >
              {submitting ? <Loader2 size={14} className="animate-spin" /> : <ShieldCheck size={14} />}
              {submitting ? 'Redirecting…' : 'Pay Now'}
            </button>
            <p className="text-[10px] text-gray-400 dark:text-gray-500 text-center">You'll be redirected to PipraPay to complete payment. Plan activates automatically.</p>
          </div>
        ) : (
        <>
        <Field label="Plan">
          <select
            value={planId}
            onChange={(e) => setPlanId(e.target.value)}
            className="input"
          >
            {visiblePlans.map(([id, p]) => (
              <option key={id} value={id}>
                {p.name || id} — {currencySymbolFor(p.currency)}{Number(p.price || 0).toLocaleString()} ({Number(p.credits || 0).toLocaleString()} credits)
              </option>
            ))}
          </select>
        </Field>

        <Field label="Payment method">
          <div className="grid grid-cols-2 gap-2">
            {availableMethods.map((m) => (
              <button
                type="button"
                key={m.id}
                onClick={() => setMethod(m.id)}
                className={`px-3 py-2.5 rounded-xl border text-xs font-bold uppercase tracking-wider transition-all ${
                  method === m.id
                    ? 'bg-green-500 border-green-500 text-white'
                    : 'bg-white dark:bg-gray-800 border-gray-200 dark:border-gray-700 text-gray-700 dark:text-gray-200 hover:border-green-400'
                }`}
              >
                {m.label}
              </button>
            ))}
          </div>
          {!availableMethods.length && (
            <p className="mt-2 text-[11px] text-amber-600 flex items-center gap-1">
              <AlertCircle size={11} /> No methods configured. Contact admin.
            </p>
          )}
        </Field>

        {selectedMethod && (
          <div className="rounded-xl border border-green-200 dark:border-green-900 bg-green-50/70 dark:bg-green-900/20 p-4">
            <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-green-700 dark:text-green-400">
              Send Money to ({selectedMethod.label})
            </p>
            <div className="flex items-center justify-between mt-1.5">
              <p className="text-xl font-extrabold tracking-wide text-gray-900 dark:text-white font-mono">
                {selectedMethod.number}
              </p>
              <button
                type="button"
                onClick={copyNumber}
                className="p-2 rounded-lg bg-white dark:bg-gray-800 border border-green-200 dark:border-green-800 text-green-600 hover:bg-green-50 dark:hover:bg-green-900/30 transition-colors"
              >
                {copied ? <Check size={14} /> : <Copy size={14} />}
              </button>
            </div>
            <p className="text-[11px] text-green-700 dark:text-green-400 mt-2">
              Use the <span className="font-bold">"Send Money"</span> option (not "Payment").
              {selectedPlan && (
                <> Send <span className="font-bold">{Number(amount).toLocaleString()} {currency}</span>
                {String(selectedPlan.currency || 'USD').toUpperCase() === 'USD' && fxRate > 0 && (
                  <> (≈ ${Number(selectedPlan.price || 0).toLocaleString()})</>
                )}.</>
              )}
            </p>
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <Field label={`Amount (${currency})`}>
            <input
              type="number"
              min={0}
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              className="input"
            />
          </Field>
          <Field label="Your sender number">
            <input
              type="tel"
              value={senderNumber}
              onChange={(e) => setSenderNumber(e.target.value)}
              placeholder="01XXXXXXXXX"
              className="input"
            />
          </Field>
        </div>

        <Field label="Transaction ID (TRX)">
          <input
            type="text"
            value={trx}
            onChange={(e) => setTrx(e.target.value.toUpperCase())}
            placeholder="e.g. 8N9A4P21XX"
            required
            className="input font-mono tracking-wider"
          />
          <p className="text-[10px] text-gray-400 dark:text-gray-500 mt-1">
            Find this in your bKash/Nagad confirmation SMS.
          </p>
        </Field>

        <Field label="Note (optional)">
          <textarea
            value={note}
            onChange={(e) => setNote(e.target.value)}
            rows={2}
            placeholder="Anything we should know?"
            className="input resize-none"
          />
        </Field>

        <button
          type="submit"
          disabled={submitting || !availableMethods.length}
          className="w-full py-3 rounded-xl bg-green-500 hover:bg-green-600 text-white text-xs font-bold uppercase tracking-wider transition-all flex items-center justify-center gap-2 disabled:opacity-40"
        >
          {submitting ? <Loader2 size={14} className="animate-spin" /> : <ShieldCheck size={14} />}
          {submitting ? 'Submitting…' : 'Submit Payment'}
        </button>
        </>
        )}
      </form>

      <style>{`
        .input { width: 100%; padding: 0.625rem 0.875rem; border-radius: 0.625rem; font-size: 0.875rem;
                 background: rgb(249 250 251); border: 1px solid rgb(229 231 235); outline: none;
                 transition: border-color 0.2s, box-shadow 0.2s; }
        .dark .input { background: rgb(31 41 55); border-color: rgb(55 65 81); color: white; }
        .input:focus { border-color: rgb(34 197 94); box-shadow: 0 0 0 3px rgba(34, 197, 94, 0.12); }
      `}</style>
    </Wrapper>
  );
}

function Wrapper({ children, onClose }) {
  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center modal-overlay px-4" onClick={onClose}>
      <div className="absolute inset-0 bg-black/50" />
      <div
        className="relative w-full max-w-md rounded-2xl bg-white dark:bg-gray-900 shadow-2xl modal-content max-h-[90vh] overflow-y-auto"
        onClick={(e) => e.stopPropagation()}
      >
        <button
          onClick={onClose}
          aria-label="Close"
          className="absolute top-4 right-4 p-1.5 rounded-full bg-gray-100 dark:bg-gray-800 text-gray-400 hover:text-gray-600 dark:hover:text-gray-300 transition-colors z-10"
        >
          <X size={14} />
        </button>
        {children}
      </div>
    </div>
  );
}

function Field({ label, children }) {
  return (
    <div>
      <label className="block text-[10px] font-bold uppercase tracking-wider text-gray-600 dark:text-gray-400 mb-1.5">
        {label}
      </label>
      {children}
    </div>
  );
}
