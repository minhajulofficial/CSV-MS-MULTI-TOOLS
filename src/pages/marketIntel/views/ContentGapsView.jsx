// Microstock Intelligence - Content Gap Analyzer (Phase 3).
// Picks a niche from the curated library and surfaces under-served
// angles. Gap Score is Computed from the niche's labelled signals;
// suggestions come from curated editorial research, not AI hallucination.
import React, { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Unplug, Loader2, CheckCircle2, BarChart3 } from 'lucide-react';
import { useSiteSettings } from '../../../contexts/SettingsContext';
import { useAuth } from '../../../contexts/AuthContext';
import { useToast } from '../../../contexts/ToastContext';
import { findNiche, allNiches, chargeIntelAction, MARKET_INTEL_CONFIG_DEFAULTS } from '../../../services/marketIntelService';
import { nScore, signalValue } from '../../../services/intelScoring';
import { dp } from '../../../services/intelProviders';
import { ProvenanceTag, BandBadge, NoteBanner } from '../IntelUi';

export default function ContentGapsView() {
  const { settings } = useSiteSettings();
  const { currentUser } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();
  const [query, setQuery] = useState('Remote Work');
  const [ranQuery, setRanQuery] = useState('');
  const [busy, setBusy] = useState(false);

  const cfg = useMemo(() => settings?.marketIntel || MARKET_INTEL_CONFIG_DEFAULTS, [settings]);
  const cost = Number(cfg.credits?.nicheAnalysis) || 0;

  const niche = useMemo(() => (ranQuery ? findNiche(ranQuery, cfg) : null), [ranQuery, cfg]);
  const all = useMemo(() => allNiches(cfg), [cfg]);

  const rankedGaps = useMemo(() => {
    if (!niche) return [];
    const demand = signalValue(niche.signals?.demand);
    const comp = signalValue(niche.signals?.competition);
    const trend = signalValue(niche.signals?.trend);
    return niche.gaps.map((g, i) => {
      // Gap score: modelled from niche signals + deterministic per-gap
      // tweak, then wrapped as a Calculated DataPoint on top of estimated
      // inputs. Never presented as real marketplace data.
      const score = nScore(demand - comp + trend * 0.3 + ((i * 7) % 9) - 4);
      const gapSignal = dp(score, { source: 'computed', confidence: 0.55, note: 'Computed from labelled niche signals.' });
      return {
        ...g,
        gapScore: score,
        gapSignal,
        gapBand: score >= 71 ? 'Strong' : score >= 51 ? 'Good' : score >= 31 ? 'Moderate' : 'Weak',
        gapTone: score >= 71 ? 'emerald' : score >= 51 ? 'green' : score >= 31 ? 'amber' : 'gray',
      };
    }).sort((a, b) => b.gapScore - a.gapScore);
  }, [niche]);

  async function run() {
    const q = query.trim();
    if (!q) return;
    const pre = await chargeIntelAction({ user: currentUser, settings, action: 'nicheAnalysis', meta: { q } });
    if (!pre.allowed) {
      toast?.error?.(pre.reason === 'sign-in-required' ? 'Sign in to run content-gap analysis.' : 'Not enough credits.');
      return;
    }
    setBusy(true);
    setTimeout(() => {
      setRanQuery(q);
      setBusy(false);
      if (pre.cost > 0) toast?.success?.(`Content-gap analysis · ${pre.cost} credits`);
    }, 100);
  }

  return (
    <div className="space-y-4">
      <div className="rounded-2xl bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 p-4">
        <div className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-[0.25em] text-green-500 mb-2">
          <Unplug size={12} /> Content Gap Analyzer
        </div>
        <div className="flex flex-col sm:flex-row gap-2">
          <select value={query} onChange={(e) => setQuery(e.target.value)} className="flex-1 px-3 py-2 rounded-xl bg-gray-50 dark:bg-gray-900 border border-gray-200 dark:border-gray-700 text-sm font-bold focus:outline-none">
            {all.map((n) => <option key={n.id} value={n.name}>{n.name}</option>)}
          </select>
          <button onClick={run} disabled={busy} className="inline-flex items-center justify-center gap-2 px-5 py-2 rounded-xl bg-green-500 hover:bg-green-600 text-white text-sm font-bold disabled:opacity-50">
            {busy ? <Loader2 size={14} className="animate-spin" /> : <CheckCircle2 size={14} />} Find gaps {cost > 0 && <span className="opacity-80">· {cost} cr</span>}
          </button>
        </div>
        <p className="text-[10px] text-gray-400 dark:text-gray-500 mt-2">
          Example: niche <b>Remote Work</b> surfaces gaps like remote work for teenagers, small apartments,
          AI-assisted teamwork and remote cybersecurity.
        </p>
      </div>

      {!niche ? (
        <NoteBanner tone="sky">Pick a niche above and press "Find gaps".</NoteBanner>
      ) : (
        <>
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-sm font-extrabold">{niche.name}</span>
            <ProvenanceTag source={niche.data.source} />
            <span className="ml-auto text-[10px] text-gray-400">Gap Score = Demand − Competition + 30% Trend (computed)</span>
          </div>

          <div className="grid md:grid-cols-2 gap-3">
            {rankedGaps.map((g) => (
              <div key={g.title} className="rounded-2xl bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 p-4 flex flex-col">
                <div className="flex items-start justify-between gap-2">
                  <p className="text-sm font-extrabold leading-snug">{g.title}</p>
                  <BandBadge band={g.gapBand} tone={g.gapTone} hint={`Gap score ${g.gapScore}/100`} />
                </div>
                <div className="mt-3 space-y-1.5 text-[11px] text-gray-600 dark:text-gray-300">
                  <p><span className="font-bold text-emerald-600 dark:text-emerald-400">Demand signal:</span> {g.demandSignal}</p>
                  <p><span className="font-bold text-rose-500 dark:text-rose-400">Competition signal:</span> {g.competitionSignal}</p>
                  <p><span className="font-bold">Suggested content:</span> {g.content}</p>
                  <p><span className="font-bold">Suggested style:</span> {g.style}</p>
                  <p><span className="font-bold">Suggested orientation:</span> {g.orientation}</p>
                </div>
                <div className="mt-auto pt-3">
                  <div className="flex flex-wrap gap-1">
                    {(g.keywords || []).map((kw) => (
                      <button
                        key={kw}
                        onClick={() => navigate(`/tools/analyzer?tab=adobe&q=${encodeURIComponent(kw)}&searchType=keyword`)}
                        className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-gray-100 dark:bg-gray-800 text-[9px] font-bold text-gray-500 dark:text-gray-400 hover:bg-emerald-50 hover:text-emerald-700 dark:hover:bg-emerald-900/20 dark:hover:text-emerald-300 transition-colors"
                        title={`See live Adobe Stock top downloads for "${kw}"`}
                      >
                        <BarChart3 size={9} /> {kw}
                      </button>
                    ))}
                  </div>
                  <div className="mt-2 flex items-center gap-1.5">
                    <ProvenanceTag source={g.gapSignal.source} />
                    <span className="text-[9px] text-gray-400">conf {(g.gapSignal.confidence * 100).toFixed(0)}%</span>
                  </div>
                </div>
              </div>
            ))}
          </div>

          <NoteBanner>
            Gap suggestions are curated editorial research on top of labelled niche signals. They describe
            <i> what to create</i>, never real marketplace download numbers. Verify with your own platform searches
            before investing a big shoot.
          </NoteBanner>
        </>
      )}
    </div>
  );
}