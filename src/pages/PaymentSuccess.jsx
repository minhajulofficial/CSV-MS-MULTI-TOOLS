import React, { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { CheckCircle2, XCircle, Loader2, ArrowRight } from 'lucide-react';
import Topbar from '../components/Topbar';
import Footer from '../components/Footer';
import SiteMeta from '../components/SiteMeta';

export default function PaymentSuccess() {
  const [params] = useSearchParams();
  const ppId = params.get('pp_id') || params.get('ppId') || '';
  const [state, setState] = useState({ loading: !!ppId, ok: false, status: '', credits: 0 });

  useEffect(() => {
    if (!ppId) {
      setState({ loading: false, ok: false, status: 'missing', credits: 0 });
      return;
    }
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch(`/api/piprapay-verify?pp_id=${encodeURIComponent(ppId)}`);
        const data = await res.json().catch(() => ({}));
        if (cancelled) return;
        if (data.ok && (data.status === 'approved' || data.status === 'paid-no-order')) {
          setState({ loading: false, ok: true, status: data.status, credits: Number(data.credits) || 0 });
        } else {
          setState({ loading: false, ok: false, status: String(data.status || 'pending'), credits: 0 });
        }
      } catch {
        if (!cancelled) setState({ loading: false, ok: false, status: 'error', credits: 0 });
      }
    })();
    return () => { cancelled = true; };
  }, [ppId]);

  return (
    <div className="min-h-screen flex flex-col bg-gray-50 dark:bg-[#0a1a0f] text-gray-900 dark:text-gray-100">
      <SiteMeta title="Payment result" noindex />
      <Topbar sidebarCollapsed onToggleSidebar={() => {}} hideSidebarToggle />
      <main className="flex-1 pt-[56px] flex items-center justify-center px-4">
        <div className="w-full max-w-md rounded-2xl border border-gray-200 dark:border-gray-800 bg-white dark:bg-gray-900 p-8 text-center">
          {state.loading ? (
            <>
              <Loader2 size={40} className="mx-auto text-green-500 animate-spin" />
              <h1 className="text-xl font-extrabold mt-4">Verifying payment…</h1>
              <p className="text-sm text-gray-500 dark:text-gray-400 mt-2">Please wait while we confirm with PipraPay.</p>
            </>
          ) : state.ok ? (
            <>
              <CheckCircle2 size={48} className="mx-auto text-green-500" />
              <h1 className="text-xl font-extrabold mt-4">Payment successful!</h1>
              <p className="text-sm text-gray-500 dark:text-gray-400 mt-2">
                Your plan is now active{state.credits > 0 ? ` with ${state.credits.toLocaleString()} credits` : ''}.
              </p>
              <Link to="/tools/generator" className="mt-6 inline-flex items-center gap-2 px-6 py-3 rounded-full bg-green-500 hover:bg-green-600 text-white text-xs font-bold uppercase tracking-wider">
                Open workspace <ArrowRight size={12} />
              </Link>
            </>
          ) : (
            <>
              <XCircle size={48} className="mx-auto text-amber-500" />
              <h1 className="text-xl font-extrabold mt-4">Payment not confirmed</h1>
              <p className="text-sm text-gray-500 dark:text-gray-400 mt-2">
                {state.status === 'missing'
                  ? 'No payment reference found. If you just paid, contact support with your TRX ID.'
                  : `Status: ${state.status || 'pending'}. If money was deducted, it will auto-activate shortly or contact support.`}
              </p>
              <Link to="/pricing" className="mt-6 inline-flex items-center gap-2 px-6 py-3 rounded-full border border-gray-300 dark:border-gray-700 text-xs font-bold uppercase tracking-wider hover:border-green-500">
                Back to pricing
              </Link>
            </>
          )}
        </div>
      </main>
      <Footer />
    </div>
  );
}
