import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Coins, Sparkles, Crown, Loader2, ArrowRight } from 'lucide-react';
import PageLayout from '../components/PageLayout';
import { useAuth } from '../contexts/AuthContext';
import { useToast } from '../contexts/ToastContext';
import { getAppSettings } from '../services/userService';

export default function Credits() {
  const { currentUser, userDoc, loading } = useAuth();
  const toast = useToast();
  const [packs, setPacks] = useState(null);

  useEffect(() => {
    getAppSettings().then((s) => setPacks(s.prices)).catch(() => {});
  }, []);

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
      <div className="flex items-center gap-3 mb-6">
        <div className="p-2.5 rounded-lg bg-green-100 dark:bg-green-900/30">
          <Coins size={20} className="text-green-600 dark:text-green-400" />
        </div>
        <div>
          <h1 className="text-2xl font-bold">Your credits</h1>
          <p className="text-xs text-gray-500 dark:text-gray-400">1 credit = 1 generation</p>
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
      </div>

      <h2 className="text-base font-bold mb-3 flex items-center gap-2"><Sparkles size={14} className="text-green-500" /> Top up</h2>
      <div className="grid md:grid-cols-3 gap-3 mb-8">
        {packs && Object.entries(packs).map(([id, pack]) => (
          <div key={id} className="rounded-xl border border-gray-200 dark:border-gray-800 bg-white dark:bg-gray-900/50 p-4">
            <p className="text-[10px] font-bold uppercase tracking-wider text-gray-500 dark:text-gray-400">{pack.name}</p>
            <p className="text-2xl font-extrabold mt-1">${pack.price}<span className="text-xs text-gray-400 font-normal">/mo</span></p>
            <p className="text-xs text-green-500 font-semibold mt-1">{pack.credits.toLocaleString()} credits</p>
            <button
              onClick={() => toast.info('Payment integration is coming soon. Email support@csvtree.app for early access.')}
              className="mt-4 w-full py-2 rounded-lg border border-gray-200 dark:border-gray-700 hover:border-green-500 hover:text-green-500 text-xs font-bold uppercase tracking-wider transition-all flex items-center justify-center gap-1.5">
              Get {pack.name}
              <ArrowRight size={11} />
            </button>
          </div>
        ))}
      </div>

      <div className="text-xs text-gray-500 dark:text-gray-400">
        Need a custom amount? <Link to="/contact" className="text-green-500 hover:text-green-600 font-semibold">Contact us</Link>{' '}
        or compare full plans on the <Link to="/pricing" className="text-green-500 hover:text-green-600 font-semibold">pricing page</Link>.
      </div>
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
