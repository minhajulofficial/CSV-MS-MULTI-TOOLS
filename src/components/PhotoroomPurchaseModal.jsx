// Purchase modal for the Photoroom extension's credit packs / licenses.
//
// Mirrors the site's PaymentModal flow (bKash / Nagad "Send Money" →
// TRX submission) but for `photoroom_products` instead of the site plans.
// The request lands in /payment_requests tagged with a `pr-` plan id so
// the admin can spot it in the Payments tab and issue / top up a Photoroom
// license key.

import React, { useEffect, useMemo, useState } from 'react';
import { X, Smartphone, Copy, Check, Loader2, ShieldCheck, AlertCircle, Coins } from 'lucide-react';
import { useSiteSettings } from '../contexts/SettingsContext';
import { useAuth } from '../contexts/AuthContext';
import { useToast } from '../contexts/ToastContext';
import { submitPaymentRequest } from '../services/userService';
import useEscapeKey from '../hooks/useEscapeKey';

export default function PhotoroomPurchaseModal({ product, onClose }) {
  const { settings } = useSiteSettings();
  const { currentUser } = useAuth();
  const toast = useToast();

  useEscapeKey(onClose);

  const payments = useMemo(() => settings?.payments || {}, [settings?.payments]);
  const fxRate = Number(payments.fxRate) || 110;
  const currency = payments.currency || 'BDT';

  const availableMethods = useMemo(() => {
    return Object.entries(payments.methods || {})
      .filter(([, m]) => m && m.enabled && m.number)
      .map(([id, m]) => ({ id, ...m }));
  }, [payments.methods]);

  const [method, setMethod] = useState(availableMethods[0]?.id || '');
  const [amount, setAmount] = useState('');
  const [senderNumber, setSenderNumber] = useState('');
  const [trx, setTrx] = useState('');
  const [note, setNote] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [done, setDone] = useState(false);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!method && availableMethods[0]) setMethod(availableMethods[0].id);
  }, [availableMethods, method]);

  useEffect(() => {
    const price = Number(product?.price) || 0;
    if (price > 0 && fxRate > 0) {
      setAmount(String(Math.round(price * fxRate)));
    }
  }, [product, fxRate]);

  const selectedMethod = availableMethods.find((m) => m.id === method);

  function copyNumber() {
    if (!selectedMethod?.number) return;
    navigator.clipboard.writeText(selectedMethod.number).catch(() => {});
    setCopied(true);
    setTimeout(() => setCopied(false), 1200);
  }

  async function handleSubmit(e) {
    e.preventDefault();
    if (!currentUser) {
      toast.error('Please sign in to submit a payment.');
      return;
    }
    if (!product?.id) {
      toast.error('Please choose a product.');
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
        planId: `pr-${product.id}`,
        planName: `${product.name} (Photoroom)`,
        planCredits: Number(product.credits) || 0,
        amount: Number(amount) || 0,
        amountUsd: Number(product.price) || 0,
        currency,
        note: (note + ' ' + (product.credits ? `[${product.credits} Photoroom credits]` : '')).trim(),
      });
      setDone(true);
      toast.success('Payment submitted. Admin will issue your Photoroom credits shortly.');
    } catch (err) {
      toast.error('Could not submit. Please try again or contact support.');
    }
    setSubmitting(false);
  }

  if (!payments.enabled) {
    return (
      <Wrapper onClose={onClose}>
        <div className="px-7 py-10 text-center">
          <Coins size={28} className="mx-auto text-gray-300 dark:text-gray-700 mb-3" />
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
            Your TRX <span className="font-mono font-bold text-gray-700 dark:text-gray-300">{trx.trim().toUpperCase()}</span>{' '}
            for <span className="font-bold">{product.name}</span> has been received. The admin will verify and top up
            your Photoroom credits within a few hours.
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
          <h2 className="text-xl font-extrabold tracking-tight mt-2 text-gray-900 dark:text-white">Buy {product.name}</h2>
          <p className="text-xs text-gray-500 dark:text-gray-400 mt-1 leading-relaxed">
            {product.credits ? `${product.credits} Photoroom credits — ` : ''}
            {payments.instructions || 'Send money to the receiver number, then submit the TRX ID below.'}
          </p>
        </div>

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
              Use the <span className="font-bold">"Send Money"</span> option (not "Payment"). Send{' '}
              <span className="font-bold">{Number(amount).toLocaleString()} {currency}</span>{' '}
              (≈ ${Number(product.price || 0).toLocaleString()}).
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
      <div className="absolute inset-0 bg-black/50 backdrop-blur-sm" />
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
