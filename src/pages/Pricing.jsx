import React from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowLeft, Check, Zap, Crown, Building2 } from 'lucide-react';

const plans = [
  {
    name: 'Free',
    icon: Zap,
    price: '0',
    period: 'forever',
    description: 'Perfect for getting started',
    color: 'blue',
    features: [
      '10 images per day',
      'Basic metadata generation',
      'General platform support',
      'Standard processing speed',
      'Community support',
    ],
    cta: 'Current Plan',
    current: true,
  },
  {
    name: 'Pro',
    icon: Crown,
    price: '9.99',
    period: 'per month',
    description: 'For professional photographers',
    color: 'purple',
    popular: true,
    features: [
      'Unlimited images',
      'Advanced AI metadata',
      'All platform support',
      'Priority processing',
      'Custom prompts',
      'Batch CSV export',
      'Priority email support',
      'Image to Prompt mode',
    ],
    cta: 'Upgrade to Pro',
  },
  {
    name: 'Team',
    icon: Building2,
    price: '29.99',
    period: 'per month',
    description: 'For teams and agencies',
    color: 'emerald',
    features: [
      'Everything in Pro',
      'Up to 10 team members',
      'Shared history & templates',
      'API access',
      'Custom branding',
      'Dedicated account manager',
      'SSO & advanced security',
      'SLA guarantee',
    ],
    cta: 'Contact Sales',
  },
];

const colorClasses = {
  blue: {
    bg: 'bg-blue-500/15',
    border: 'border-blue-500/30',
    text: 'text-blue-400',
    icon: 'text-blue-400',
    btn: 'bg-blue-500/20 text-blue-400 border-blue-500/30',
    check: 'text-blue-400',
  },
  purple: {
    bg: 'bg-purple-500/15',
    border: 'border-purple-500/30',
    text: 'text-purple-400',
    icon: 'text-purple-400',
    btn: 'bg-gradient-to-r from-blue-600 to-purple-600 text-white border-transparent shadow-[0_0_20px_rgba(59,130,246,0.2)]',
    check: 'text-purple-400',
  },
  emerald: {
    bg: 'bg-emerald-500/15',
    border: 'border-emerald-500/30',
    text: 'text-emerald-400',
    icon: 'text-emerald-400',
    btn: 'bg-emerald-500/20 text-emerald-400 border-emerald-500/30',
    check: 'text-emerald-400',
  },
};

export default function Pricing() {
  const navigate = useNavigate();

  return (
    <div className="min-h-screen bg-dark-900">
      <div className="fixed inset-0 bg-gradient-to-br from-blue-950/20 via-dark-900 to-purple-950/10 pointer-events-none" />

      <div className="relative z-10 max-w-6xl mx-auto px-4 sm:px-6 py-8">
        <div className="flex items-center gap-4 mb-12">
          <button
            onClick={() => navigate('/')}
            className="p-2 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800/50 transition-all"
          >
            <ArrowLeft size={20} />
          </button>
          <div>
            <h1 className="text-3xl font-bold text-white">Pricing Plans</h1>
            <p className="text-slate-500 mt-1">Choose the plan that fits your needs</p>
          </div>
        </div>

        <div className="grid md:grid-cols-3 gap-6">
          {plans.map((plan) => {
            const colors = colorClasses[plan.color];
            const Icon = plan.icon;
            return (
              <div key={plan.name} className={`relative rounded-2xl overflow-hidden ${plan.popular ? 'md:-mt-4 md:mb-[-16px]' : ''}`}>
                {plan.popular && (
                  <div className="absolute top-0 left-0 right-0 bg-gradient-to-r from-blue-600 to-purple-600 text-center py-1.5 text-xs font-semibold text-white z-20">
                    Most Popular
                  </div>
                )}
                <div className={`absolute inset-0 rounded-2xl p-[1px] bg-gradient-to-br from-blue-500/30 via-purple-500/15 to-pink-500/30 ${plan.popular ? 'from-blue-500/60 via-purple-500/40 to-pink-500/60' : ''}`}>
                  <div className="w-full h-full rounded-2xl bg-dark-800/95 backdrop-blur-sm" />
                </div>

                <div className={`relative z-10 p-8 ${plan.popular ? 'pt-12' : ''}`}>
                  <div className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-lg ${colors.bg} ${colors.text} text-sm font-medium mb-4`}>
                    <Icon size={16} />
                    {plan.name}
                  </div>

                  <div className="mb-4">
                    <span className="text-4xl font-bold text-white">${plan.price}</span>
                    <span className="text-slate-500 text-sm ml-2">/{plan.period}</span>
                  </div>

                  <p className="text-slate-400 text-sm mb-6">{plan.description}</p>

                  <button
                    className={`w-full flex items-center justify-center gap-2 py-3 rounded-xl font-medium text-sm border transition-all hover:opacity-90 mb-8 ${colors.btn}`}
                    disabled={plan.current}
                  >
                    {plan.current ? 'Current Plan' : plan.cta}
                  </button>

                  <div className="space-y-3">
                    {plan.features.map((feature, i) => (
                      <div key={i} className="flex items-center gap-3">
                        <Check size={16} className={colors.check} />
                        <span className="text-sm text-slate-300">{feature}</span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            );
          })}
        </div>

        <div className="mt-16 text-center">
          <p className="text-slate-500 text-sm">
            All plans include SSL encryption, data privacy, and 99.9% uptime guarantee.
          </p>
        </div>
      </div>
    </div>
  );
}
