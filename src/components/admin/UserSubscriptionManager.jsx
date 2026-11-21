import React, { useState, useEffect } from 'react';
import { listUserSubscriptions, createSubscription, getSubscriptionStatus } from '../../services/subscriptionService';
import { sortedPriceEntries, currencySymbolFor } from '../../utils/pricing';
import { useSiteSettings } from '../../contexts/SettingsContext';
import { useToast } from '../../contexts/ToastContext';
import { ADMIN_THEMES } from './adminTheme';

const theme = ADMIN_THEMES.money;

export default function UserSubscriptionManager({ user }) {
  const { settings } = useSiteSettings();
  const toast = useToast();
  const [subs, setSubs] = useState([]);
  const [planId, setPlanId] = useState('');
  const [duration, setDuration] = useState(30);
  const [lifetime, setLifetime] = useState(false);

  useEffect(() => { if (user?.uid) listUserSubscriptions(user.uid).then(setSubs); }, [user]);

  const tiers = sortedPriceEntries(settings?.prices || {});

  async function handleAssign() {
    if (!planId) { toast.error('Select a plan'); return; }
    const plan = settings?.prices?.[planId];
    if (!plan) { toast.error('Plan not found'); return; }
    try {
      await createSubscription({
        userId: user.uid,
        planId,
        planSnapshot: { name: plan.name, price: plan.price, currency: plan.currency || 'USD', billingType: lifetime ? 'lifetime' : 'monthly' },
        billingDurationDays: lifetime ? 0 : Number(duration) || 30,
        isLifetime: lifetime,
      });
      toast.success('Subscription assigned');
      listUserSubscriptions(user.uid).then(setSubs);
    } catch (err) {
      toast.error(err?.message || 'Failed to assign subscription.');
    }
  }

  return (
    <div className={`${theme.card} p-4`}>
      <h3 className="text-sm font-bold font-display text-[#0B1F14] dark:text-gray-100 mb-2">Manage Subscription — {user?.email}</h3>
      <div className="grid md:grid-cols-4 gap-2 mb-3">
        <select value={planId} onChange={e=>setPlanId(e.target.value)} className="w-full px-3 py-1.5 bg-white dark:bg-[#0F1F16] border border-[#E6EBE8] dark:border-[#1E3327] rounded-[12px] text-xs text-[#0B1F14] dark:text-gray-100 focus:outline-none focus:border-[#86EFAC] focus:ring-[rgba(34,197,94,0.12)]">
          <option value="">Select plan</option>
          {tiers.map(([id, p]) => <option key={id} value={id}>{p.name} — {currencySymbolFor(p.currency)}{Number(p.price || 0).toLocaleString()}</option>)}
        </select>
        <input type="number" value={duration} onChange={e=>setDuration(e.target.value)} disabled={lifetime} placeholder="Days" className="w-full px-3 py-1.5 bg-white dark:bg-[#0F1F16] border border-[#E6EBE8] dark:border-[#1E3327] rounded-[12px] text-xs tabular-nums text-[#0B1F14] dark:text-gray-100 placeholder-[#94A3B8] focus:outline-none focus:border-[#86EFAC] focus:ring-[rgba(34,197,94,0.12)]" />
        <label className="flex items-center gap-1 text-xs text-[#0B1F14] dark:text-gray-100"><input type="checkbox" checked={lifetime} onChange={e=>setLifetime(e.target.checked)} /> Lifetime</label>
        <button onClick={handleAssign} className={`px-3 py-1.5 rounded-[12px] ${theme.primaryBtn} text-xs font-bold uppercase tracking-wider`}>Assign</button>
      </div>
      <table className="w-full text-xs tabular-nums text-[#0B1F14] dark:text-gray-100">
        <thead className="bg-[#F8FAF8] dark:bg-[#0F1F16]"><tr><th className="p-2 text-left text-[10px] uppercase tracking-wider text-[#94A3B8] dark:text-gray-400">Plan</th><th className="p-2 text-[10px] uppercase tracking-wider text-[#94A3B8] dark:text-gray-400">Period</th><th className="p-2 text-[10px] uppercase tracking-wider text-[#94A3B8] dark:text-gray-400">Status</th></tr></thead>
        <tbody>
          {subs.map(s => (
            <tr key={s.id} className="border-t border-[#E6EBE8] dark:border-[#1E3327] hover:bg-[#F8FDF9] dark:hover:bg-white/5">
              <td className="p-2 text-[#0B1F14] dark:text-gray-100">{s.planName}</td>
              <td className="p-2 text-[#0B1F14] dark:text-gray-100">{s.startAt?.toDate ? s.startAt.toDate().toLocaleDateString() : ''} – {s.endAt?.toDate ? s.endAt.toDate().toLocaleDateString() : 'Lifetime'}</td>
              <td className="p-2 text-[#0B1F14] dark:text-gray-100">{getSubscriptionStatus(s)}</td>
            </tr>
          ))}
          {subs.length===0 && <tr><td colSpan={3} className="p-3 text-center text-[#64748B] dark:text-gray-400">No subscriptions</td></tr>}
        </tbody>
      </table>
    </div>
  );
}
