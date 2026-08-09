import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Coins, Sparkles, Crown, Loader2, ArrowRight, Receipt, Clock, RefreshCw } from 'lucide-react';
import { sortedPriceEntries } from '../utils/pricing';
import PageLayout from '../components/PageLayout';
import SiteMeta from '../components/SiteMeta';
import PaymentModal from '../components/PaymentModal';
import { useAuth } from '../contexts/AuthContext';
import { useSiteSettings } from '../contexts/SettingsContext';
import { getAppSettings, listMyPaymentRequests } from '../services/userService';

export default function Credits() {
  const { currentUser, userDoc, loading } = useAuth();
  const { settings } = useSiteSettings();
  const [packs, setPacks] = useState(null);
  const [paymentPlan, setPaymentPlan] = useState(null);
  const [history, setHistory] = useState([]);

  useEffect(() => {
    getAppSettings().then((s) => setPacks(s.prices)).catch(() => {});
  }, []);

  useEffect(() => {
    if (!currentUser) return;
    listMyPaymentRequests(currentUser.uid).then(setHistory).catch(() => {});
  }, [currentUser, paymentPlan]);

  if (loading) {
    return (
      <PageLayout>
        <div className="flex items-center justify-center py-20">
          <Loader2 size={24} className="text-green-500 animate-spin" />
        </div>
      </PageLayout>
    );
  }

  if (!currentUser) {
    return (
      <PageLayout>
        <div className="text-center py-20">
          <Coins size={40} className="mx-auto text-gray-300 dark:text-gray-700 mb-3" />
          <h1 className="text-xl font-bold mb-1">Sign in to see your credits</h1>
          <p className="text-xs text-gray-500 dark:text-gray-400 mb-6">Track usage, top up, and unlock premium features.</p>
          <Link to="/" className="inline-block px-5 py-2.5 rounded-xl bg-green-500 hover:bg-green-600 text-white text-xs font-bold uppercase tracking-wider transition-all">
            Back to Dashboard
          </Link>
        </div>
      </PageLayout>
    );
  }

  const credits = userDoc?.credits ?? 0;
  const used = userDoc?.creditsUsed ?? 0;
  const lifetime = userDoc?.creditsLifetime ?? 0;
  const plan = userDoc?.plan || 'free';

  return (
    <PageLayout>
      <SiteMeta title="Credits & Plans" noindex />
      <div className="flex items-center gap-3 mb-6">
        <div className="p-2.5 rounded-lg bg-green-100 dark:bg-green-900/30">
          <Coins size={20} className="text-green-600 dark:text-green-400" />
        </div>
        <div>
          <h1 className="text-2xl font-bold">Your credits</h1>
          <p className="text-xs text-gray-500 dark:text-gray-400">Credits power AI tools across the site and the extension</p>
        </div>
      </div>

      <div className="rounded-2xl border border-green-200 dark:border-green-900 bg-gradient-to-br from-green-50 to-white dark:from-green-900/20 dark:to-gray-900/50 p-6 mb-6">
        <div className="flex items-center justify-between mb-3 flex-wrap gap-3">
          <div>
            <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-green-600 dark:text-green-400">Available balance</p>
            <p className="text-4xl font-extrabold mt-1">{credits.toLocaleString()}</p>
            <p className="text-xs text-gray-500 dark:text-gray-400 mt-1">credits</p>
          </div>
          <div className="text-right">
            <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-[10px] font-bold uppercase tracking-wider bg-white dark:bg-gray-900 border border-green-200 dark:border-green-800 text-green-600 dark:text-green-400">
              <Crown size={11} /> {plan} plan
            </span>
          </div>
        </div>
        <div className="grid grid-cols-2 gap-3 mt-4 pt-4 border-t border-green-200 dark:border-green-900">
          <Stat label="Generations used" value={used.toLocaleString()} />
          <Stat label="Lifetime credits" value={lifetime.toLocaleString()} />
        </div>
        <ResetHint policy={settings?.creditReset} plan={plan} />
      </div>

      <h2 className="text-base font-bold mb-3 flex items-center gap-2"><Sparkles size={14} className="text-green-500" /> Top up</h2>
      <div className="flex flex-wrap justify-center gap-3 mb-8">
        {packs && sortedPriceEntries(packs).map(([id, pack]) => (
          <div key={id} className="rounded-xl border border-gray-200 dark:border-gray-800 bg-white dark:bg-gray-900/50 p-4 w-full sm:w-64 md:flex-1 md:max-w-xs">
            <p className="text-[10px] font-bold uppercase tracking-wider text-gray-500 dark:text-gray-400">{pack.name}</p>
            <p className="text-2xl font-extrabold mt-1">${pack.price}{pack.perMonth !== false && <span className="text-xs text-gray-400 font-normal">/mo</span>}</p>
            <p className="text-xs text-green-500 font-semibold mt-1">{Number(pack.credits || 0).toLocaleString()} credits</p>
            <button
              onClick={() => setPaymentPlan(id)}
              className="mt-4 w-full py-2 rounded-lg bg-green-500 hover:bg-green-600 text-white text-xs font-bold uppercase tracking-wider transition-all flex items-center justify-center gap-1.5">
              Get {pack.name}
              <ArrowRight size={11} />
            </button>
          </div>
        ))}
      </div>

      {history.length > 0 && (
        <div className="mb-8">
          <h2 className="text-base font-bold mb-3 flex items-center gap-2"><Receipt size={14} className="text-green-500" /> Recent payments</h2>
          <div className="rounded-xl border border-gray-200 dark:border-gray-800 bg-white dark:bg-gray-900/50 divide-y divide-gray-100 dark:divide-gray-800">
            {history.slice(0, 5).map((p) => {
              const dt = p.createdAt?.toDate?.() || null;
              const cls = p.status === 'approved'
                ? 'bg-green-100 dark:bg-green-900/30 text-green-700 dark:text-green-400'
                : p.status === 'rejected'
                  ? 'bg-red-100 dark:bg-red-900/30 text-red-700 dark:text-red-400'
                  : 'bg-amber-100 dark:bg-amber-900/30 text-amber-700 dark:text-amber-400';
              return (
                <div key={p.id} className="flex items-center justify-between gap-3 px-4 py-3 text-xs">
                  <div className="min-w-0">
                    <p className="font-bold truncate">{p.planName || p.planId} · {p.methodLabel || p.method}</p>
                    <p className="text-[10px] text-gray-500 dark:text-gray-400 mt-0.5">
                      TRX <span className="font-mono">{p.trxId}</span> · {p.amount} {p.currency || 'BDT'}
                      {dt && <> · <Clock size={10} className="inline -mt-0.5" /> {dt.toLocaleString()}</>}
                    </p>
                  </div>
                  <span className={`px-2 py-1 rounded-full text-[10px] font-bold uppercase tracking-wider ${cls}`}>
                    {p.status || 'pending'}
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      )}

      <div className="text-xs text-gray-500 dark:text-gray-400">
        Need a custom amount? <Link to="/contact" className="text-green-500 hover:text-green-600 font-semibold">Contact us</Link>{' '}
        or compare full plans on the <Link to="/pricing" className="text-green-500 hover:text-green-600 font-semibold">pricing page</Link>.
      </div>

      {paymentPlan && (
        <PaymentModal planId={paymentPlan} onClose={() => setPaymentPlan(null)} />
      )}
    </PageLayout>
  );
}

function Stat({ label, value }) {
  return (
    <div>
      <p className="text-[10px] font-bold uppercase tracking-wider text-gray-500 dark:text-gray-400">{label}</p>
      <p className="text-lg font-bold mt-0.5">{value}</p>
    </div>
  );
}

function ResetHint({ policy, plan }) {
  if (!policy || policy.mode === 'off') return null;
  const isPremium = plan && plan !== 'free';
  const amount = Number(isPremium ? policy.premiumAmount : policy.freeAmount) || 0;
  if (amount <= 0) return null;
  const cadence = policy.mode === 'daily' ? 'daily' : 'monthly';
  const verb = policy.strategy === 'add' ? 'add' : 'top up to';
  return (
    <div className="mt-4 pt-4 border-t border-green-200 dark:border-green-900 flex items-start gap-2 text-[11px] text-gray-600 dark:text-gray-300">
      <RefreshCw size={12} className="text-green-500 shrink-0 mt-0.5" />
      <p className="leading-relaxed">
        Auto-reset is <strong>{cadence}</strong> — we&apos;ll {verb} <strong>{amount}</strong> credits the next time you sign in {policy.mode === 'monthly' ? 'in a new month' : 'on a new day'}.
      </p>
    </div>
  );
}
