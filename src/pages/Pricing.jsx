import React, { useState } from 'react';
import PageLayout from '../components/PageLayout';
import AdSlot from '../components/AdSlot';
import SiteMeta from '../components/SiteMeta';
import PaymentModal from '../components/PaymentModal';
import PricingSection from '../components/PricingSection';
import { useAuth } from '../contexts/AuthContext';
import { useToast } from '../contexts/ToastContext';
import { useSiteSettings } from '../contexts/SettingsContext';
import { isAdmin } from '../services/userService';
import { normalizeFreePlan, buildPricingTiers } from '../utils/pricing';

export default function Pricing() {
  const { currentUser, userDoc } = useAuth();
  const toast = useToast();
  // SettingsProvider blocks render until the first settings load resolves,
  // so by the time this component renders `settings` reflects Firestore.
  const { settings } = useSiteSettings();
  const [paymentPlan, setPaymentPlan] = useState(null);

  const prices = settings?.prices;
  const freePlan = normalizeFreePlan(settings?.freePlan);

  // Normalize the user's current plan. Anonymous users have no plan; logged-in
  // users default to "free" if their userDoc doesn't have a plan set.
  const userPlan = currentUser ? (userDoc?.plan || 'free').toLowerCase() : null;
  // Students-only plans (Student package) are visible only to students
  // (userDoc.category === 'student') or the admin.
  const isStudent = (userDoc?.category || '').toLowerCase() === 'student';
  const isAdminUser = isAdmin(currentUser);

  function handleSelect(planId) {
    if (planId === 'free') {
      if (!currentUser) {
        toast.info('Sign in to claim your free credits.');
      } else if (userPlan === 'free') {
        toast.info('You are already on the free plan. Upgrade any time.');
      } else {
        toast.info('Contact support to downgrade to the free plan.');
      }
      return;
    }
    if (!currentUser) {
      toast.info('Sign in to choose a plan.');
      return;
    }
    if (isAdmin(currentUser)) {
      toast.info('You are the admin — unlimited access.');
      return;
    }
    if (userPlan === planId) {
      toast.info('This is your current plan.');
      return;
    }
    setPaymentPlan(planId);
  }

  // Pricing rebuild (PLAN12 §3.8, shared section PLAN13 §3): tiers come from
  // the admin-configurable settings — no hardcoded prices or names. The
  // shared PricingSection renders the cards, FAQ and CTA band; this page
  // only owns the selection behaviour (PaymentModal) around it.
  const tiers = buildPricingTiers({
    prices,
    freePlan: settings?.freePlan,
    isStudent,
    isAdmin: isAdminUser,
    currentPlanId: userPlan,
    loggedIn: !!currentUser,
  });

  return (
    <PageLayout hideToolNav maxWidth="max-w-6xl">
      <SiteMeta
        title="Pricing"
        description="Simple, transparent credits for AI metadata generation. Pick a plan that fits your microstock workflow — bKash and Nagad accepted from Bangladesh."
        keywords={['csv tree pricing', 'ai credits price', 'microstock tools subscription', 'bkash ai subscription', 'cheap ai credits bangladesh']}
      />
      <AdSlot slotId="pricing-top" />
      <PricingSection
        tiers={tiers}
        currentPlanId={userPlan}
        onSelect={handleSelect}
        headingTag="h1"
        showCta
        showRedeemTrial
        loggedIn={!!currentUser}
        freeCredits={freePlan.credits}
      />
      {paymentPlan && (
        <PaymentModal planId={paymentPlan} onClose={() => setPaymentPlan(null)} />
      )}
    </PageLayout>
  );
}
