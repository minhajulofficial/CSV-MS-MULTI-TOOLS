import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';
import { listUserSubscriptions, getSubscriptionStatus } from '../services/subscriptionService';
import PageLayout from '../components/PageLayout';

export default function DashboardSubscription() {
  const { currentUser } = useAuth();
  const [subs, setSubs] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!currentUser?.uid) return;
    listUserSubscriptions(currentUser.uid).then(setSubs).finally(() => setLoading(false));
  }, [currentUser]);

  const current = subs.find(s => ['active','expiring_soon','lifetime'].includes(getSubscriptionStatus(s)));

  return (
    <PageLayout maxWidth="max-w-5xl">
      <h1 className="text-2xl font-extrabold mb-1">Subscription</h1>
      <p className="text-sm text-gray-500 mb-6">Your plan, history and invoices.</p>

      {loading ? <div className="text-sm text-gray-500">Loading…</div> : (
        <>
          <div className="rounded-2xl border p-6 bg-white dark:bg-gray-900 mb-6">
            {current ? (
              <>
                <div className="flex items-center gap-2 mb-2">
                  <span className="text-sm font-bold">{current.planName}</span>
                  <span className={`text-[10px] px-2 py-0.5 rounded-full font-bold uppercase ${getSubscriptionStatus(current)==='lifetime' ? 'bg-purple-100 text-purple-700' : getSubscriptionStatus(current)==='expiring_soon' ? 'bg-amber-100 text-amber-700' : 'bg-green-100 text-green-700'}`}>{getSubscriptionStatus(current)}</span>
                </div>
                <div className="text-xs text-gray-500">
                  {current.isLifetime ? 'No Expiration' : `Expires: ${current.endAt?.toDate ? current.endAt.toDate().toLocaleDateString() : new Date(current.endAt).toLocaleDateString()} • ${Math.max(0, Math.ceil(( (current.endAt?.toDate ? current.endAt.toDate() : new Date(current.endAt)) - new Date())/86400000))} days left`}
                </div>
                <div className="text-xs text-gray-500 mt-1">Started: {current.startAt?.toDate ? current.startAt.toDate().toLocaleDateString() : new Date(current.startAt).toLocaleDateString()}</div>
              </>
            ) : <div className="text-sm">No active subscription — <Link to="/pricing" className="text-green-500 font-semibold">Browse plans</Link></div>}
          </div>

          <h2 className="text-sm font-bold mb-2">Subscription History</h2>
          <div className="rounded-xl border overflow-hidden bg-white dark:bg-gray-900 mb-6">
            <table className="w-full text-xs">
              <thead className="bg-gray-50 dark:bg-gray-800"><tr><th className="p-2 text-left">Plan</th><th className="p-2">Period</th><th className="p-2 text-right">Amount</th><th className="p-2">Status</th></tr></thead>
              <tbody>
                {subs.length===0 && <tr><td colSpan={4} className="p-4 text-center text-gray-500">No history yet.</td></tr>}
                {subs.map(s => (
                  <tr key={s.id} className="border-t">
                    <td className="p-2">{s.planName}</td>
                    <td className="p-2">{s.startAt?.toDate ? s.startAt.toDate().toLocaleDateString() : ''} – {s.endAt?.toDate ? s.endAt.toDate().toLocaleDateString() : 'Lifetime'}</td>
                    <td className="p-2 text-right">${s.amountPaid ?? s.planPrice ?? 0}</td>
                    <td className="p-2"><span className="text-[10px] px-1.5 py-0.5 rounded bg-gray-100 dark:bg-gray-800 font-bold uppercase">{getSubscriptionStatus(s)}</span></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <Link to="/pricing" className="text-xs text-green-500 font-semibold">View pricing →</Link>
        </>
      )}
    </PageLayout>
  );
}
