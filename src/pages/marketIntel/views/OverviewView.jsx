// Microstock Intelligence - Overview dashboard (Phase 1).
// Search bar, quick actions, KPI cards with provenance, dataset basis.
import React, { useMemo, useState } from 'react';
import {
  Search,
  TrendingUp,
  ImagePlus,
  FolderOpen,
  History,
  Sparkles,
  ArrowRight,
  Upload,
} from 'lucide-react';
import { useAuth } from '../../../contexts/AuthContext';
import { useSiteSettings } from '../../../contexts/SettingsContext';
import { useToast } from '../../../contexts/ToastContext';
import { searchKeywords, findNiche, allNiches } from '../../../services/marketIntelService';
import { signalValue } from '../../../services/intelScoring';
import { INTEL_DATASET_META } from '../../../data/marketIntel/intelSeed';
import { MARKET_INTEL_DISCLAIMER } from '../../../services/intelProviders';
import {
  IntelCard,
  ProvenanceTag,
  ScoreMeter,
  BandBadge,
  MomentumBadge,
  SourceLegend,
  NoteBanner,
  EmptyState,
} from '../IntelUi';

const TONES = {
  demand: 'sky',
  competition: 'red',
  opportunity: 'green',
  trend: 'emerald',
  saturation: 'amber',
  potential: 'violet',
};

export default function OverviewView({ go }) {
  const { settings } = useSiteSettings();
  const { currentUser } = useAuth();
  const toast = useToast();
  const [query, setQuery] = useState('');
  const [ranQuery, setRanQuery] = useState('');

  const cfg = useMemo(() => {
    const raw = settings?.marketIntel || {};
    return raw;
  }, [settings]);

  const results = useMemo(() => {
    if (!ranQuery.trim()) return null;
    const kw = searchKeywords(ranQuery, cfg)[0] || null;
    const niche = findNiche(ranQuery, cfg) || allNiches(cfg)[0];
    return { kw, niche };
  }, [ranQuery, cfg]);

  const active = results && (results.kw || results.niche);

  function research() {
    const q = query.trim();
    if (!q) {
      toast?.warn?.('Type a keyword, topic or niche first.');
      return;
    }
    setRanQuery(q);
  }

  const kpis = useMemo(() => {
    if (!active) return [];
    const sig = active.signals || {};
    const potential = Math.round((signalValue(sig.demand) + signalValue(sig.trend)) / 2);
    return [
      { label: 'Demand Score', value: signalValue(sig.demand), source: sig.demand?.source, tone: TONES.demand },
      { label: 'Competition Score', value: signalValue(sig.competition), source: sig.competition?.source, tone: TONES.competition },
      { label: 'Opportunity Score', value: active.opportunity?.score ?? 0, source: 'computed', tone: TONES.opportunity, band: active.opportunity?.band },
      { label: 'Trend Score', value: signalValue(sig.trend), source: sig.trend?.source, tone: TONES.trend },
      { label: 'Saturation Level', value: signalValue(sig.saturation), source: sig.saturation?.source, tone: TONES.saturation },
      { label: 'Estimated Content Potential', value: potential, source: 'computed', tone: TONES.potential },
    ];
  }, [active]);

  const quickActions = [
    { icon: <Upload size={15} />, label: 'Upload Image', sub: 'Analyze an image for stock potential', go: 'image', soon: false },
    { icon: <ImagePlus size={15} />, label: 'Analyze Image', sub: 'Vision AI: subject, style, keywords', go: 'image', soon: false },
    { icon: <FolderOpen size={15} />, label: 'Saved Research', sub: 'Projects & saved ideas', go: 'saved', soon: false },
    { icon: <History size={15} />, label: 'Research History', sub: 'Reopen past research', go: 'history', soon: false },
  ];

  return (
    <div className="space-y-4">
      {/* Hero search */}
      <div className="rounded-2xl bg-gradient-to-br from-green-500/10 via-transparent to-sky-500/10 border border-gray-200 dark:border-gray-800 p-5">
        <div className="inline-flex items-center gap-1.5 text-green-500 text-[10px] font-bold uppercase tracking-[0.25em] mb-2">
          <Sparkles size={12} /> Market Intelligence
        </div>
        <h2 className="text-lg md:text-xl font-extrabold tracking-tight">
          Research. Analyze. Find the opportunity. Create.
        </h2>
        <p className="text-xs text-gray-500 dark:text-gray-400 mt-1 max-w-2xl">
          Search a keyword, topic or niche and get demand, competition, trend and opportunity signals —
          every figure clearly labelled by source. AI insights are separated from data.
        </p>
        <div className="flex flex-col sm:flex-row gap-2 mt-4">
          <div className="relative flex-1 max-w-xl">
            <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && research()}
              placeholder="e.g. business meeting, AI healthcare, remote work…"
              className="w-full pl-9 pr-3 py-2.5 rounded-xl bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-700 text-sm focus:outline-none focus:border-green-500"
            />
          </div>
          <button
            onClick={research}
            className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-green-500 hover:bg-green-600 text-white text-sm font-bold transition-colors"
          >
            <TrendingUp size={14} /> Research
          </button>
        </div>
        {quickActions.length > 0 && (
          <div className="grid grid-cols-2 md:grid-cols-4 gap-2 mt-4">
            {quickActions.map((a) => (
              <button
                key={a.label}
                onClick={() => go(a.go)}
                className="group text-left rounded-xl bg-white/70 dark:bg-gray-900/60 border border-gray-200 dark:border-gray-700 px-3 py-2.5 hover:border-green-400 transition-colors"
              >
                <div className="flex items-center gap-1.5 text-xs font-bold text-gray-800 dark:text-gray-200">
                  <span className="text-green-500">{a.icon}</span> {a.label}
                  <ArrowRight size={11} className="ml-auto opacity-0 group-hover:opacity-100 transition-opacity" />
                </div>
                <p className="text-[10px] text-gray-400 dark:text-gray-500 mt-0.5">{a.sub}</p>
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Research results / empty */}
      {!active ? (
        <IntelCard>
          <EmptyState
            icon={<Search size={20} />}
            title="Run your first research"
            note="Try 'business meeting', 'AI healthcare' or 'remote work'. The module returns directional demand, competition and opportunity signals from the curated signal library."
          />
        </IntelCard>
      ) : (
        <>
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-sm font-extrabold capitalize">{ranQuery}</span>
            {active.momentum && <MomentumBadge m={active.momentum} />}
            {active.opportunity && <BandBadge band={active.opportunity.band} tone={active.opportunity.bandTone} hint={active.opportunity.bandHint} />}
            <span className="ml-auto text-[10px] text-gray-400 dark:text-gray-500">
              dataset reviewed {INTEL_DATASET_META.reviewed} · v{INTEL_DATASET_META.version}
            </span>
          </div>

          {/* KPI cards */}
          <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-2">
            {kpis.map((k) => (
              <div key={k.label} className="rounded-xl bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 p-3">
                <div className="flex items-center gap-1 text-[9px] font-bold uppercase tracking-wider text-gray-400 dark:text-gray-500">
                  {k.label}
                  <ProvenanceTag source={k.source} />
                </div>
                <div className="mt-1 text-xl font-extrabold tabular-nums">{k.value}</div>
                {k.band ? (
                  <div className="mt-1"><BandBadge band={k.band} tone={k.tone} /></div>
                ) : (
                  <div className="mt-1.5"><ScoreMeter value={k.value} tone={k.tone} /></div>
                )}
              </div>
            ))}
          </div>

          {/* Signals breakdown */}
          <div className="grid md:grid-cols-2 gap-4">
            <IntelCard title="Signal breakdown" subtitle="How opportunity is derived from labelled inputs">
              {active.signals && (
                <div className="space-y-2.5">
                  {Object.entries(active.signals).map(([key, s]) => (
                    <div key={key} className="flex items-center gap-2">
                      <div className="w-28 shrink-0 text-[11px] font-bold capitalize text-gray-500 dark:text-gray-400">{key}</div>
                      <div className="flex-1"><ScoreMeter value={signalValue(s)} tone={TONES[key] || 'sky'} /></div>
                      <ProvenanceTag source={s?.source} />
                    </div>
                  ))}
                </div>
              )}
            </IntelCard>

            <IntelCard title="Opportunity engine" subtitle="Transparent formula - not any marketplace's ranking">
              {active.opportunity && (
                <div className="space-y-2 text-[11px] text-gray-500 dark:text-gray-400">
                  <p className="font-mono text-[10px] bg-gray-50 dark:bg-gray-800 border border-gray-100 dark:border-gray-700 rounded-md p-2">
                    (demand + trend + gap + seasonality) - (competition + saturation)
                  </p>
                  <div className="flex items-center gap-2">
                    <ScoreMeter value={active.opportunity.score} tone={TONES.opportunity} label="Opportunity" />
                    <BandBadge band={active.opportunity.band} tone={active.opportunity.bandTone} hint={active.opportunity.bandHint} />
                  </div>
                  <p className="text-[10px]">{active.opportunity.bandHint}</p>
                  <p className="text-[10px] text-gray-400">Confidence {(active.opportunity.confidence * 100).toFixed(0)}% · computed from {active.data?.source === 'observed' ? 'observed + estimated' : 'estimated'} signals</p>
                </div>
              )}
            </IntelCard>
          </div>

          {/* Opportunity actions (wire in later phases) */}
          <NoteBanner tone="sky">
            Next steps are being wired in: keyword clusters, content gaps, content ideas, prompt & metadata generation will open from this result in the following phases.
          </NoteBanner>
        </>
      )}

      {/* Provenance legend + disclaimer */}
      <IntelCard title="Data transparency" subtitle="What each source label means">
        <SourceLegend />
        <p className="text-[10px] text-gray-400 dark:text-gray-500 mt-3 leading-relaxed">
          {MARKET_INTEL_DISCLAIMER}
        </p>
        {!currentUser && (
          <p className="text-[10px] text-amber-600 dark:text-amber-400 mt-2">
            You are browsing as a guest. Sign in to save research, build projects and unlock AI features (credits-based).
          </p>
        )}
      </IntelCard>
    </div>
  );
}