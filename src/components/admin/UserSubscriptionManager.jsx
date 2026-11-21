import React, { useState, useEffect } from 'react';
import { listUserSubscriptions, createSubscription, getSubscriptionStatus } from '../../services/subscriptionService';
import { sortedPriceEntries } from '../../utils/pricing';
import { useSiteSettings } from '../../contexts/SettingsContext';
import { ADMIN_THEMES } from './adminTheme';

const theme = ADMIN_THEMES.money;

export default function UserSubscriptionManager({ user }) {
  const { settings } = useSiteSettings();
  const [subs, setSubs] = useState([]);
  const [planId, setPlanId] = useState('');
  const [duration, setDuration] = useState(30);
  const [lifetime, setLifetime] = useState(false);

  useEffect(() => { if (user?.uid) listUserSubscriptions(user.uid).then(setSubs); }, [user]);

  const tiers = sortedPriceEntries(settings?.prices || {});

  async function handleAssign() {
    if (!planId) return alert('Select a plan');
    const plan = settings?.prices?.[planId];
    if (!plan) return alert('Plan not found');
    try {
      await createSubscription({
        userId: user.uid,
        planId,
        planSnapshot: { name: plan.name, price: plan.price, currency: plan.currency || 'USD', billingType: lifetime ? 'lifetime' : 'monthly' },
        billingDurationDays: lifetime ? 0 : Number(duration) || 30,
        isLifetime: lifetime,
      });
      alert('Subscription assigned');
      listUserSubscriptions(user.uid).then(setSubs);
    } catch (err) {
      alert(err?.message || 'Failed to assign subscription.');
    }
  }

  return (
    <div className={`${theme.card} p-4`}>
      <h3 className="text-sm font-bold mb-2">Manage Subscription — {user?.email}</h3>
      <div className="grid md:grid-cols-4 gap-2 mb-3">
        <select value={planId} onChange={e=>setPlanId(e.target.value)} className="input text-xs">
          <option value="">Select plan</option>
          {tiers.map(([id, p]) => <option key={id} value={id}>{p.name} — ${p.price}</option>)}
        </select>
        <input type="number" value={duration} onChange={e=>setDuration(e.target.value)} disabled={lifetime} placeholder="Days" className="input text-xs tabular-nums" />
        <label className="flex items-center gap-1 text-xs"><input type="checkbox" checked={lifetime} onChange={e=>setLifetime(e.target.checked)} /> Lifetime</label>
        <button onClick={handleAssign} className={`px-3 py-1.5 rounded ${theme.primaryBtn} text-xs font-bold`}>Assign</button>
      </div>
      <table className="w-full text-xs tabular-nums">
        <thead className="bg-gray-50 dark:bg-gray-800"><tr><th className="p-2 text-left">Plan</th><th className="p-2">Period</th><th className="p-2">Status</th></tr></thead>
        <tbody>
          {subs.map(s => (
            <tr key={s.id} className="border-t">
              <td className="p-2">{s.planName}</td>
              <td className="p-2">{s.startAt?.toDate ? s.startAt.toDate().toLocaleDateString() : ''} – {s.endAt?.toDate ? s.endAt.toDate().toLocaleDateString() : 'Lifetime'}</td>
              <td className="p-2">{getSubscriptionStatus(s)}</td>
            </tr>
          ))}
          {subs.length===0 && <tr><td colSpan={3} className="p-3 text-center text-gray-500">No subscriptions</td></tr>}
        </tbody>
      </table>
    </div>
  );
}
