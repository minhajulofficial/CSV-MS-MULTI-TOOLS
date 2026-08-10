// Microstock Intelligence - Niche Analyzer view (Phase 2).
// Analyzes a niche into demand / competition / saturation / trend /
// seasonality / gaps / sub-niches, then classifies into buckets:
// HOT / RISING / SATURATED / LOW PRIORITY.
import React, { useMemo, useState } from 'react';
import { Search, Loader2, Bookmark, Layers } from 'lucide-react';
import { useAuth } from '../../../contexts/AuthContext';
import { useSiteSettings } from '../../../contexts/SettingsContext';
import { useToast } from '../../../contexts/ToastContext';
import { findNiche, allNiches, chargeIntelAction, addResearch, MARKET_INTEL_CONFIG_DEFAULTS } from '../../../services/marketIntelService';
import { signalValue } from '../../../services/intelScoring';
import { IntelCard, ProvenanceTag, ScoreMeter, BandBadge, MomentumBadge, EmptyState, NoteBanner } from '../IntelUi';

const BUCKET_META = {
  hot: { label: 'HOT OPPORTUNITIES', cls: 'border-rose-300 text-rose-600 bg-rose-50 dark:border-rose-900/50 dark:bg-rose-900/20 dark:text-rose-300', desc: 'High demand, strong trend, low-ish friction.' },
  rising: { label: 'RISING OPPORTUNITIES', cls: 'border-amber-300 text-amber-600 bg-amber-50 dark:border-amber-900/50 dark:bg-amber-900/20 dark:text-amber-300', desc: 'Growing momentum with room to enter.' },
  saturated: { label: 'SATURATED', cls: 'border-gray-300 text-gray-500 bg-gray-50 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-400', desc: 'Supply is heavy; only fresh angles win.' },
  low: { label: 'LOW PRIORITY', cls: 'border-slate-300 text-slate-500 bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-400', desc: 'Weak signals; invest elsewhere first.' },
};

function bucketFor(n) {
  const opp = n.opportunity?.score || 0;
  const sat = signalValue(n.signals?.saturation);
  if (opp >= 71) return 'hot';
  if (opp >= 51 && n.momentum === 'rising') return 'rising';
  if (sat >= 70) return 'saturated';
  return 'low';
}

export default function NicheAnalyzerView() {
  const { settings } = useSiteSettings();
  const { currentUser } = useAuth();
  const toast = useToast();
  const [query, setQuery] = useState('AI healthcare');
  const [ranQuery, setRanQuery] = useState('');
  const [busy, setBusy] = useState(false);
  const [saving, setSaving] = useState(false);
  const cfg = useMemo(() => settings?.marketIntel || MARKET_INTEL_CONFIG_DEFAULTS, [settings]);
  const cost = Number(cfg.credits?.nicheAnalysis) || 0;

  const niche = useMemo(() => {
    if (!ranQuery) return null;
    return findNiche(ranQuery, cfg);
  }, [ranQuery, cfg]);

  const neighbors = useMemo(() => {
    if (!ranQuery) return [];
    const n = niche;
    return allNiches(cfg)
      .filter((x) => x.id !== n?.id)
      .sort((a, b) => (b.opportunity?.score || 0) - (a.opportunity?.score || 0))
      .slice(0, 4);
  }, [ranQuery, niche, cfg]);

  async function run() {
    const q = query.trim();
    if (!q) return;
    const pre = await chargeIntelAction({ user: currentUser, settings, action: 'nicheAnalysis', meta: { q } });
    if (!pre.allowed) {
      toast?.error?.(pre.reason === 'sign-in-required' ? 'Sign in to run niche analysis (2 credits).' : 'Not enough credits for niche analysis.');
      return;
    }
    setBusy(true);
    setTimeout(() => {
      setRanQuery(q);
      setBusy(false);
      if (pre.cost > 0) toast?.success?.(`Niche analysis · ${pre.cost} credits`);
      if (currentUser) addResearch(currentUser.uid, { type: 'niche', query: q }).catch(() => {});
    }, 120);
  }

  async function save() {
    if (!currentUser) {
      toast?.warn?.('Sign in to save.');
      return;
    }
    setSaving(true);
    try {
      await addResearch(currentUser.uid, {
        type: 'niche',
        query: ranQuery,
        summary: `${niche?.name || ranQuery} · ${niche?.opportunity?.band || ''} (${niche?.opportunity?.score ?? '-'}) · ${bucketFor(niche)}`,
      });
      toast?.success?.('Saved to Research History.');
    } catch {
      toast?.error?.('Save failed.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-4">
      <div className="rounded-2xl bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 p-4">
        <div className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-[0.25em] text-green-500 mb-2">
          <Layers size={12} /> Niche Analyzer
        </div>
        <div className="flex flex-col sm:flex-row gap-2">
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && run()}
            placeholder="e.g. AI healthcare, remote work…"
            className="flex-1 px-3 py-2 rounded-xl bg-gray-50 dark:bg-gray-900 border border-gray-200 dark:border-gray-700 text-sm focus:outline-none focus:border-green-500"
          />
          <button onClick={run} disabled={busy} className="inline-flex items-center justify-center gap-2 px-5 py-2 rounded-xl bg-green-500 hover:bg-green-600 text-white text-sm font-bold disabled:opacity-50">
            {busy ? <Loader2 size={14} className="animate-spin" /> : <Search size={14} />} Analyze {cost > 0 && <span className="opacity-80">· {cost} cr</span>}
          </button>
        </div>
      </div>

      {!niche ? (
        <IntelCard>
          <EmptyState
            title={ranQuery ? `No curated signal yet for "${ranQuery}"` : 'Run a niche analysis'}
            note={ranQuery
              ? 'The curated library covers 12 niches. Try "AI healthcare", "remote work", "personal finance", "wellness" or "smart home".'
              : 'Type a niche and press Analyze. The system returns demand, competition, saturation, trend, gaps and a priority bucket.'}
          />
        </IntelCard>
      ) : (
        <>
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-sm font-extrabold">{niche.name}</span>
            <MomentumBadge m={niche.momentum} />
            <BandBadge band={niche.opportunity.band} tone={niche.opportunity.bandTone} hint={niche.opportunity.bandHint} />
            <ProvenanceTag source={niche.data.source} />
            <button onClick={save} disabled={saving} className="ml-auto inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-gray-200 dark:border-gray-700 text-[11px] font-bold hover:bg-gray-50 dark:hover:bg-gray-800">
              {saving ? <Loader2 size={11} className="animate-spin" /> : <Bookmark size={11} />} Save
            </button>
          </div>

          <div className={`rounded-xl border px-3 py-2 text-[11px] font-bold ${BUCKET_META[bucketFor(niche)].cls}`}>
            {BUCKET_META[bucketFor(niche)].label} — {BUCKET_META[bucketFor(niche)].desc}
          </div>

          {niche.whyMatters && <NoteBanner tone="sky">{niche.whyMatters}</NoteBanner>}

          <div className="grid grid-cols-2 md:grid-cols-4 gap-2">
            {['demand', 'competition', 'saturation', 'trend'].map((k) => (
              <div key={k} className="rounded-xl bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 p-3">
                <div className="flex items-center gap-1 text-[9px] font-bold uppercase tracking-wider text-gray-400 dark:text-gray-500">
                  {k} <ProvenanceTag source={niche.signals[k]?.source} />
                </div>
                <div className="mt-1.5"><ScoreMeter value={signalValue(niche.signals[k])} tone={k === 'competition' ? 'red' : k === 'saturation' ? 'amber' : k === 'trend' ? 'emerald' : 'sky'} /></div>
              </div>
            ))}
          </div>

          <div className="grid md:grid-cols-2 gap-4">
            <IntelCard title="Sub-niches" subtitle="Entry angles within this niche">
              <ul className="space-y-1.5">
                {niche.subNiches.map((s) => (
                  <li key={s} className="text-xs text-gray-600 dark:text-gray-300 flex gap-2">
                    <span className="text-green-500">›</span>{s}
                  </li>
                ))}
              </ul>
            </IntelCard>

            <IntelCard title="Recommended asset types" subtitle={`${niche.aiNonAi === 'ai' ? 'AI-generated enabled' : niche.aiNonAi === 'non-ai' ? 'Classic (non-AI) capture' : 'Both AI + classic work well'}`}>
              <div className="flex flex-wrap gap-1.5">
                {niche.assetTypes.map((t) => (
                  <span key={t} className="px-2 py-1 rounded-full border border-green-200 dark:border-green-900/50 bg-green-50 dark:bg-green-900/20 text-green-700 dark:text-green-300 text-[10px] font-bold">{t}</span>
                ))}
              </div>
              <p className="text-[10px] text-gray-400 dark:text-gray-500 mt-2">Asset-type mix is editorial guidance, not a marketplace ranking.</p>
            </IntelCard>
          </div>

          {niche.gaps.length > 0 && (
            <IntelCard title="Content gaps" subtitle="Under-served angles found by the curated research">
              <div className="grid md:grid-cols-2 gap-3">
                {niche.gaps.map((g) => (
                  <div key={g.title} className="rounded-xl border border-gray-100 dark:border-gray-800 p-3 bg-gray-50/50 dark:bg-gray-800/40">
                    <p className="text-xs font-extrabold">{g.title}</p>
                    <div className="mt-1.5 space-y-0.5 text-[10px] text-gray-500 dark:text-gray-400">
                      <p><span className="font-bold text-emerald-600 dark:text-emerald-400">Demand:</span> {g.demandSignal}</p>
                      <p><span className="font-bold text-rose-500 dark:text-rose-400">Competition:</span> {g.competitionSignal}</p>
                      <p><span className="font-bold">Create:</span> {g.content}</p>
                      <p><span className="font-bold">Style:</span> {g.style} · <span className="font-bold">Orientation:</span> {g.orientation}</p>
                    </div>
                    <div className="flex flex-wrap gap-1 mt-2">
                      {(g.keywords || []).slice(0, 4).map((kw) => (
                        <span key={kw} className="px-1.5 py-0.5 rounded bg-gray-100 dark:bg-gray-800 text-[9px] font-bold text-gray-500 dark:text-gray-400">{kw}</span>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            </IntelCard>
          )}

          <IntelCard title="Close neighbors" subtitle="Other niches worth comparing (by opportunity)">
            <div className="grid md:grid-cols-4 gap-2">
              {neighbors.map((n) => (
                <div key={n.id} className="rounded-xl border border-gray-100 dark:border-gray-800 p-3">
                  <p className="text-xs font-bold truncate">{n.name}</p>
                  <div className="mt-1 flex items-center gap-1.5">
                    <ScoreMeter value={n.opportunity?.score || 0} tone="green" />
                    <span className="text-[10px] font-extrabold tabular-nums">{n.opportunity?.score}</span>
                  </div>
                  <MomentumBadge m={n.momentum} />
                </div>
              ))}
            </div>
          </IntelCard>
        </>
      )}
      <NoteBanner tone="amber">
        Every figure here is an Estimated signal from the curated library or a Computed score — never real download counts. Content-gap suggestions are editorial research, not marketplace guarantees.
      </NoteBanner>
    </div>
  );
}