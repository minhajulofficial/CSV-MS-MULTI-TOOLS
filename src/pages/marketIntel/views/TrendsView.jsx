// Microstock Intelligence - Trend Analyzer (Phase 3).
// Rising / Stable / Declining topics with direction + basis, seasonal
// calendar, and an honest "Insufficient historical data" state instead of
// a fabricated time-series chart.
import React, { useMemo, useState } from 'react';
import { TrendingUp } from 'lucide-react';
import { INTEL_TREND_TOPICS, INTEL_SEASONAL, INTEL_DATASET_META } from '../../../data/marketIntel/intelSeed';
import { IntelCard, ProvenanceTag, MomentumBadge, NoteBanner } from '../IntelUi';

const RANGES = ['7 days', '30 days', '90 days', '6 months', '1 year'];

const MONTH_NAMES = ['', 'January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

export default function TrendsView() {
  const [range, setRange] = useState('30 days');
  const [group, setGroup] = useState('all');

  const topics = useMemo(() => {
    const list = [...INTEL_TREND_TOPICS];
    if (group === 'rising' || group === 'stable' || group === 'declining') {
      return list.filter((t) => t.mom === group);
    }
    return list;
  }, [group]);

  const now = new Date();
  const upcoming = [0, 1, 2].map((i) => {
    const d = new Date(now.getFullYear(), now.getMonth() + i, 1);
    return { month: d.getMonth() + 1, name: MONTH_NAMES[d.getMonth()], themes: INTEL_SEASONAL[d.getMonth() + 1] || [] };
  });

  return (
    <div className="space-y-4">
      <div className="rounded-2xl bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 p-4">
        <div className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-[0.25em] text-green-500 mb-2">
          <TrendingUp size={12} /> Trend Analyzer
        </div>
        <div className="flex flex-wrap items-center gap-2 text-[10px]">
          <span className="text-gray-400 font-bold uppercase tracking-wider">Direction:</span>
          {['all', 'rising', 'stable', 'declining'].map((k) => (
            <button key={k} onClick={() => setGroup(k)}
              className={`px-2 py-0.5 rounded-full border font-bold ${group === k ? 'bg-green-50 text-green-700 border-green-300 dark:bg-green-900/20 dark:text-green-300 dark:border-green-800' : 'text-gray-400 border-gray-200 dark:border-gray-700'}`}>
              {k}
            </button>
          ))}
          <span className="ml-auto text-gray-400 font-bold uppercase tracking-wider">Range:</span>
          <select value={range} onChange={(e) => setRange(e.target.value)} className="px-2 py-1 rounded-lg bg-gray-50 dark:bg-gray-900 border border-gray-200 dark:border-gray-700 font-bold focus:outline-none">
            {RANGES.map((r) => <option key={r} value={r}>{r}</option>)}
          </select>
        </div>
      </div>

      <IntelCard title={`Topics (${topics.length})`} subtitle={`Direction + basis · dataset reviewed ${INTEL_DATASET_META.reviewed}`}>
        <div className="grid md:grid-cols-2 gap-2">
          {topics.map((t) => (
            <div key={t.topic} className="rounded-xl border border-gray-100 dark:border-gray-800 p-3 flex flex-col gap-1.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-extrabold">{t.topic}</span>
                <MomentumBadge m={t.mom} />
              </div>
              <div className="flex flex-wrap items-center gap-1.5 text-[9px] text-gray-400 dark:text-gray-500">
                <ProvenanceTag source={t.src === 'observed' ? 'observed' : 'estimated'} />
                <span>{t.basis}</span>
                <span>· {t.reviewed}</span>
              </div>
              {t.note && <p className="text-[10px] text-gray-500 dark:text-gray-400 leading-snug">{t.note}</p>}
              <div className="mt-auto pt-1 text-[9px] font-bold text-amber-600 dark:text-amber-400/80">
                Trend Score: Estimated · Momentum: {t.mom} · Seasonal potential: {seasonInfo(t.topic)}
              </div>
            </div>
          ))}
        </div>
      </IntelCard>

      <NoteBanner tone="amber">
        <b>Insufficient historical data</b> — we do not fabricate time-series graphs. The curated library holds a
        single labelled snapshot (reviewed {INTEL_DATASET_META.reviewed}); {range} historical charts will appear here
        once real observed series accumulate. Direction and basis are shown above; seasonal calendar below is an
        editorial estimate.
      </NoteBanner>

      <IntelCard title="Seasonal calendar" subtitle="Editorial estimate — month-level demand spikes">
        <div className="grid md:grid-cols-3 gap-3">
          {upcoming.map((u) => (
            <div key={u.month} className="rounded-xl border border-gray-100 dark:border-gray-800 p-3">
              <p className="text-[10px] font-extrabold uppercase tracking-wider text-green-600 dark:text-green-400">{u.name}</p>
              <div className="flex flex-wrap gap-1 mt-2">
                {(u.themes || []).map((th) => (
                  <span key={th} className="px-1.5 py-0.5 rounded bg-gray-100 dark:bg-gray-800 text-[9px] font-bold text-gray-500 dark:text-gray-400">{th}</span>
                ))}
              </div>
            </div>
          ))}
        </div>
        <p className="text-[10px] text-gray-400 mt-2">Seasonal themes are marked <ProvenanceTag source="estimated" />; they guide timing, not volume.</p>
      </IntelCard>
    </div>
  );
}

function seasonInfo(topic) {
  const t = topic.toLowerCase();
  if (/(budget|wellness|detox|finance)/.test(t)) return 'Q1 peak';
  if (/(street food|festival|summer)/.test(t)) return 'Q2-Q3 peak';
  if (/(back to school|education|smart home)/.test(t)) return 'Q3 peak';
  if (/(holiday|retail|winter)/.test(t)) return 'Q4 peak';
  return 'Year-round';
}