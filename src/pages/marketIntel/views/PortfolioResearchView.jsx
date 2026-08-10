// Microstock Intelligence - Portfolio Research view (Phase 4).
// We NEVER access the contributor's vendor accounts - every input is
// user-entered. Outputs are labelled Computed (from entered numbers) or
// Curated (editorial guidance from our library). No marketplace numbers.
import React, { useMemo, useState } from 'react';
import { ShieldCheck, TrendingUp } from 'lucide-react';
import { useSiteSettings } from '../../../contexts/SettingsContext';
import { allNiches, MARKET_INTEL_CONFIG_DEFAULTS } from '../../../services/marketIntelService';
import { IntelCard, ProvenanceTag, BandBadge, ScoreMeter, NoteBanner, EmptyState } from '../IntelUi';

const VENDORS = ['Adobe Stock', 'Shutterstock', 'iStock', 'Dreamstime', 'Depositphotos', 'Alamy', 'Freepik', 'Other'];

const num = (v) => {
  const n = Number(String(v || '').replace(/,/g, ''));
  return Number.isFinite(n) ? Math.max(0, n) : 0;
};

export default function PortfolioResearchView() {
  const { settings } = useSiteSettings();
  const cfg = settings?.marketIntel || MARKET_INTEL_CONFIG_DEFAULTS;
  const niches = useMemo(() => allNiches(cfg), [cfg]);

  const [vendors, setVendors] = useState(() => new Set(['Adobe Stock']));
  const [assets, setAssets] = useState('');
  const [monthly, setMonthly] = useState('');
  const [nicheIds, setNicheIds] = useState([]);

  const focused = nicheIds.map((id) => niches.find((n) => n.id === id)).filter(Boolean);
  const avgOpp = focused.length ? Math.round(focused.reduce((s, n) => s + (n.opportunity?.score || 0), 0) / focused.length) : 0;

  const tiers = [
    { min: 0, label: 'Starting out', note: 'Build a consistent first 50-100 assets in ONE niche before diversifying.' },
    { min: 100, label: 'Building catalog', note: 'Deepen the winning niche and reach 200-300 assets; series beat singles.' },
    { min: 300, label: 'Grown catalog', note: 'Add a second niche that shares style/branding so work reuses.' },
    { min: 1000, label: 'Large catalog', note: 'Focus on gap shortlists and seasonal refreshes; retire underperformers.' },
  ];
  const tier = assets >= 1000 ? tiers[3] : assets >= 300 ? tiers[2] : assets >= 100 ? tiers[1] : tiers[0];

  function toggleVendor(v) {
    setVendors((prev) => {
      const next = new Set(prev);
      if (next.has(v)) next.delete(v);
      else next.add(v);
      return next;
    });
  }

  function toggleNiche(id) {
    setNicheIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  }

  return (
    <div className="space-y-4">
      <NoteBanner tone="blue">
        <b>Privacy first:</b> we never log in to, scrape or connect to your vendor accounts. Everything below is
        computed from what YOU enter and guidance from our curated library.
      </NoteBanner>

      <div className="grid lg:grid-cols-2 gap-4">
        <IntelCard title="Your portfolio" subtitle="Optional fields - enter what you are comfortable sharing">
          <div className="space-y-3">
            <div>
              <div className="text-[9px] font-bold uppercase tracking-[0.2em] text-gray-400 mb-1.5">Vendors you sell on</div>
              <div className="flex flex-wrap gap-1.5">
                {VENDORS.map((v) => (
                  <button
                    key={v}
                    onClick={() => toggleVendor(v)}
                    className={`px-2.5 py-1 rounded-full border text-[10px] font-bold transition-colors ${
                      vendors.has(v)
                        ? 'bg-green-50 dark:bg-green-900/20 text-green-600 border-green-300 dark:border-green-800'
                        : 'text-gray-500 border-gray-200 dark:border-gray-700 hover:border-gray-300'
                    }`}
                  >
                    {v}
                  </button>
                ))}
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <label className="block">
                <span className="text-[9px] font-bold uppercase tracking-[0.2em] text-gray-400">Active assets</span>
                <input
                  type="number" min="0"
                  value={assets}
                  onChange={(e) => setAssets(e.target.value)}
                  placeholder="e.g. 250"
                  className="mt-1 w-full text-xs font-semibold px-3 py-2 rounded-lg border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 text-gray-700 dark:text-gray-200"
                />
              </label>
              <label className="block">
                <span className="text-[9px] font-bold uppercase tracking-[0.2em] text-gray-400">Avg. downloads / month</span>
                <input
                  type="number" min="0"
                  value={monthly}
                  onChange={(e) => setMonthly(e.target.value)}
                  placeholder="e.g. 40"
                  className="mt-1 w-full text-xs font-semibold px-3 py-2 rounded-lg border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 text-gray-700 dark:text-gray-200"
                />
              </label>
            </div>
            <div>
              <div className="text-[9px] font-bold uppercase tracking-[0.2em] text-gray-400 mb-1.5">Niches you work in (up to 3)</div>
              <div className="flex flex-wrap gap-1.5">
                {niches.slice(0, 12).map((n) => {
                  const on = nicheIds.includes(n.id);
                  return (
                    <button
                      key={n.id}
                      onClick={() => toggleNiche(n.id)}
                      className={`px-2.5 py-1 rounded-full border text-[10px] font-bold transition-colors ${
                        on
                          ? 'bg-green-50 dark:bg-green-900/20 text-green-600 border-green-300 dark:border-green-800'
                          : 'text-gray-500 border-gray-200 dark:border-gray-700 hover:border-gray-300'
                      }`}
                    >
                      {n.name}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        </IntelCard>

        <div className="space-y-4">
          <IntelCard title="Snapshot" subtitle="Computed from the numbers you entered" action={<ProvenanceTag source="observed" />}>
            <div className="grid grid-cols-3 gap-3 text-center">
              <div className="rounded-xl border border-gray-100 dark:border-gray-800 p-3">
                <div className="text-lg font-extrabold">{num(assets).toLocaleString()}</div>
                <div className="text-[9px] font-bold uppercase tracking-widest text-gray-400">Assets</div>
              </div>
              <div className="rounded-xl border border-gray-100 dark:border-gray-800 p-3">
                <div className="text-lg font-extrabold">{num(monthly).toLocaleString()}</div>
                <div className="text-[9px] font-bold uppercase tracking-widest text-gray-400">DL / month</div>
              </div>
              <div className="rounded-xl border border-gray-100 dark:border-gray-800 p-3">
                <div className="text-lg font-extrabold">{vendors.size}</div>
                <div className="text-[9px] font-bold uppercase tracking-widest text-gray-400">Vendors</div>
              </div>
            </div>
            {num(monthly) > 0 && (
              <div className="mt-3 flex items-center gap-2 text-[11px] text-gray-600 dark:text-gray-300">
                <TrendingUp size={13} className="text-green-500" />
                Approx. {num(monthly) / Math.max(1, num(assets))} downloads per asset per month - a directional health
                gauge, not a marketplace claim.
              </div>
            )}
          </IntelCard>

          <IntelCard title="Focus fit" subtitle={'On your selected niches - avg opportunity of ' + (focused.length ? focused.length : '0') + ' niche(s)'} action={<ProvenanceTag source="computed" />}>
            {focused.length ? (
              <div className="space-y-2.5">
                <div className="flex items-center gap-3">
                  <div className="w-28"><ScoreMeter value={avgOpp} label="Avg opportunity" suffix="" /></div>
                  <p className="text-[10px] text-gray-500 flex-1">
                    Derived from your chosen niches' curated signals (labelled data). Compare niches to shift focus
                    toward higher opportunity scores.
                  </p>
                </div>
                {focused.map((n) => (
                  <div key={n.id} className="flex items-center justify-between rounded-lg border border-gray-100 dark:border-gray-800 px-3 py-2">
                    <span className="text-[11px] font-bold">{n.name}</span>
                    <div className="flex items-center gap-2">
                      <BandBadge band={n.opportunity?.band} tone={n.opportunity?.color} />
                      <span className="text-[9px] text-gray-400">{n.data.source}</span>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <EmptyState title="No niches selected" note="Pick 1-3 niches above to see your average opportunity fit and next-step guidance." />
            )}
          </IntelCard>

          <IntelCard title="Next steps" subtitle="Curated editorial guidance" action={<ProvenanceTag source="curated" />}>
            <div className="flex items-start gap-2">
              <ShieldCheck size={14} className="text-green-500 mt-0.5 shrink-0" />
              <div>
                <div className="text-[11px] font-extrabold">{tier.label}</div>
                <p className="text-[10px] text-gray-500 mt-0.5">{tier.note}</p>
                {focused.length > 0 && (
                  <p className="text-[10px] text-gray-500 mt-1">
                    Highest opportunity niche you picked: <b>{focused.sort((a, b) => (b.opportunity?.score || 0) - (a.opportunity?.score || 0))[0].name}</b> -
                    check its gap shortlist in Asset Research for concrete ideas.
                  </p>
                )}
              </div>
            </div>
          </IntelCard>
        </div>
      </div>
    </div>
  );
}