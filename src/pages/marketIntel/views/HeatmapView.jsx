// Microstock Intelligence - Market Heatmap (Phase 3).
// Demand (x) vs Competition (y) positioning grid for every curated niche,
// with Gold / Competitive / Small Market / Avoid quadrants, filters for
// asset type and AI tag. Honestly: signals are Estimated.
import React, { useMemo, useState } from 'react';
import { Grid3x3, Info } from 'lucide-react';
import { useSiteSettings } from '../../../contexts/SettingsContext';
import { allNiches, MARKET_INTEL_CONFIG_DEFAULTS } from '../../../services/marketIntelService';
import { signalValue } from '../../../services/intelScoring';
import { IntelCard, ProvenanceTag, NoteBanner, ScoreMeter } from '../IntelUi';

const QUADRANTS = {
  gold: { label: 'GOLD OPPORTUNITY', cls: 'text-emerald-600 dark:text-emerald-400', desc: 'High demand + low competition' },
  competitive: { label: 'COMPETITIVE', cls: 'text-rose-500 dark:text-rose-400', desc: 'High demand + high competition' },
  small: { label: 'SMALL MARKET', cls: 'text-sky-600 dark:text-sky-400', desc: 'Low demand + low competition' },
  avoid: { label: 'AVOID / LOW PRIORITY', cls: 'text-slate-500 dark:text-slate-400', desc: 'Low demand + high competition' },
};

function quadrantFor(demand, comp) {
  if (demand >= 50 && comp < 50) return 'gold';
  if (demand >= 50 && comp >= 50) return 'competitive';
  if (demand < 50 && comp < 50) return 'small';
  return 'avoid';
}

export default function HeatmapView() {
  const { settings } = useSiteSettings();
  const [aiFilter, setAiFilter] = useState('all');
  const [typeFilter, setTypeFilter] = useState('all');

  const cfg = useMemo(() => settings?.marketIntel || MARKET_INTEL_CONFIG_DEFAULTS, [settings]);
  const niches = useMemo(() => allNiches(cfg), [cfg]);

  const filtered = useMemo(() => {
    return niches.filter((n) => {
      if (aiFilter !== 'all' && n.aiNonAi !== aiFilter && n.aiNonAi !== 'both') return false;
      if (typeFilter !== 'all' && !n.assetTypes.includes(typeFilter)) return false;
      return true;
    });
  }, [niches, aiFilter, typeFilter]);

  const assetTypes = useMemo(() => [...new Set(niches.flatMap((n) => n.assetTypes))], [niches]);

  const points = useMemo(() => {
    return filtered.map((n) => {
      const demand = signalValue(n.signals?.demand);
      const comp = signalValue(n.signals?.competition);
      return {
        niche: n,
        x: demand,
        y: comp,
        quadrant: quadrantFor(demand, comp),
        opp: n.opportunity?.score || 0,
      };
    });
  }, [filtered]);

  return (
    <div className="space-y-4">
      <div className="rounded-2xl bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 p-4">
        <div className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-[0.25em] text-green-500 mb-2">
          <Grid3x3 size={12} /> Market Heatmap
        </div>
        <div className="flex flex-wrap items-center gap-2 text-[10px]">
          <span className="text-gray-400 font-bold uppercase tracking-wider">Content:</span>
          <select value={typeFilter} onChange={(e) => setTypeFilter(e.target.value)} className="px-2 py-1 rounded-lg bg-gray-50 dark:bg-gray-900 border border-gray-200 dark:border-gray-700 font-bold focus:outline-none">
            <option value="all">All types</option>
            {assetTypes.map((t) => <option key={t} value={t}>{t}</option>)}
          </select>
          <span className="text-gray-400 font-bold uppercase tracking-wider">AI:</span>
          {['all', 'ai', 'non-ai'].map((k) => (
            <button key={k} onClick={() => setAiFilter(k)}
              className={`px-2 py-0.5 rounded-full border font-bold ${aiFilter === k ? 'bg-violet-50 text-violet-700 border-violet-300 dark:bg-violet-900/20 dark:text-violet-300 dark:border-violet-800' : 'text-gray-400 border-gray-200 dark:border-gray-700'}`}>
              {k}
            </button>
          ))}
          <span className="ml-auto text-gray-300 dark:text-gray-600" title="We do not fabricate historical time series; date-range filtering is not meaningful on a single labelled snapshot.">
            <Info size={11} /> Date range: single dataset snapshot
          </span>
        </div>
      </div>

      <IntelCard title={`Demand vs Competition — ${points.length} niches`} subtitle="Positioning is Estimated from the curated signal library">
        <div className="relative rounded-xl border border-gray-200 dark:border-gray-800 bg-gray-50/50 dark:bg-gray-900 p-4" style={{ minHeight: 420 }}>
          {/* Axes */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3 h-full">
            {['gold', 'competitive', 'small', 'avoid'].map((q) => (
              <div key={q} className={`rounded-xl border ${q === 'gold' ? 'border-emerald-200 dark:border-emerald-900/50 bg-emerald-50/40 dark:bg-emerald-900/10' : q === 'competitive' ? 'border-rose-200 dark:border-rose-900/50 bg-rose-50/40 dark:bg-rose-900/10' : q === 'small' ? 'border-sky-200 dark:border-sky-900/50 bg-sky-50/40 dark:bg-sky-900/10' : 'border-slate-200 dark:border-slate-700 bg-slate-50/40 dark:bg-slate-800/30'} p-3 min-h-[150px]`}>
                <div className={`text-[9px] font-extrabold uppercase tracking-wider ${QUADRANTS[q].cls}`}>
                  {QUADRANTS[q].label}
                </div>
                <div className="text-[9px] text-gray-400 dark:text-gray-500 mb-2">{QUADRANTS[q].desc}</div>
                <div className="flex flex-wrap gap-1.5">
                  {points.filter((p) => p.quadrant === q).map((p) => (
                    <div key={p.niche.id} title={`${p.niche.name} · Demand ${p.x} / Competition ${p.y}`}
                      className="group px-2 py-1.5 rounded-lg border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 cursor-default">
                      <div className="text-[10px] font-extrabold truncate max-w-[160px]">{p.niche.name}</div>
                      <div className="flex items-center gap-1 text-[8px] text-gray-400 dark:text-gray-500">
                        <span>D <b className="text-sky-600 dark:text-sky-400">{p.x}</b></span>
                        <span>· C <b className="text-rose-500 dark:text-rose-400">{p.y}</b></span>
                        <span>· Opp <b className="text-green-600 dark:text-green-400">{p.opp}</b></span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>
          <p className="text-[10px] text-gray-400 dark:text-gray-500 mt-3 text-center">
            Quadrant split at Demand ≥ 50 / Competition &lt; 50. Positioning is directional.
          </p>
        </div>
      </IntelCard>

      <div className="grid md:grid-cols-2 gap-4">
        <IntelCard title="Top opportunities by quadrant" subtitle="Gold zone is the entry point">
          <div className="space-y-2">
            {points.filter((p) => p.quadrant === 'gold').sort((a, b) => b.opp - a.opp).slice(0, 5).map((p) => (
              <div key={p.niche.id} className="flex items-center gap-2 text-xs">
                <span className="flex-1 font-bold truncate">{p.niche.name}</span>
                <ScoreMeter value={p.opp} tone="green" label="Opp" />
                <ProvenanceTag source="computed" />
              </div>
            ))}
          </div>
        </IntelCard>
        <IntelCard title="Signals worth avoiding" subtitle="High friction, low payoff right now">
          <div className="space-y-2">
            {points.filter((p) => p.quadrant !== 'gold' && p.quadrant !== 'small').sort((a, b) => a.opp - b.opp).slice(0, 5).map((p) => (
              <div key={p.niche.id} className="flex items-center gap-2 text-xs">
                <span className="flex-1 font-bold truncate">{p.niche.name}</span>
                <ScoreMeter value={p.opp} tone="red" label="Opp" />
              </div>
            ))}
          </div>
        </IntelCard>
      </div>

      <NoteBanner tone="amber">
        The heatmap positions our curated niches on estimated Demand vs Competition. It is a strategy aid for
        choosing where to invest effort — not a live marketplace chart. Resize your window: the grid is responsive.
      </NoteBanner>
    </div>
  );
}