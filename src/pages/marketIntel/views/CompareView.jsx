// Microstock Intelligence - Compare mode (Phase 3).
// Compare up to 3 keywords across demand / competition / trend /
// saturation / opportunity / content gap with a clean table + bars.
import React, { useMemo, useState } from 'react';
import { GitCompare, X } from 'lucide-react';
import { useSiteSettings } from '../../../contexts/SettingsContext';
import { allKeywords, MARKET_INTEL_CONFIG_DEFAULTS } from '../../../services/marketIntelService';
import { signalValue } from '../../../services/intelScoring';
import { IntelCard, ProvenanceTag, ScoreMeter, NoteBanner } from '../IntelUi';

const ROWS = [
  { key: 'demand', label: 'Demand', tone: 'sky' },
  { key: 'competition', label: 'Competition', tone: 'red' },
  { key: 'trend', label: 'Trend', tone: 'emerald' },
  { key: 'saturation', label: 'Saturation', tone: 'amber' },
  { key: 'contentGap', label: 'Content Gap', tone: 'teal' },
];

export default function CompareView() {
  const { settings } = useSiteSettings();
  const [picked, setPicked] = useState([]);
  const [search, setSearch] = useState('');

  const cfg = useMemo(() => settings?.marketIntel || MARKET_INTEL_CONFIG_DEFAULTS, [settings]);
  const all = useMemo(() => allKeywords(cfg), [cfg]);

  const candidates = useMemo(() => {
    const s = search.trim().toLowerCase();
    const list = s ? all.filter((k) => k.word.toLowerCase().includes(s)) : all;
    return list.filter((k) => !picked.includes(k.word)).slice(0, 12);
  }, [all, search, picked]);

  function toggle(word) {
    setPicked((prev) =>
      prev.includes(word) ? prev.filter((w) => w !== word) : prev.length >= 3 ? prev : [...prev, word],
    );
  }

  const rows = useMemo(() => {
    const sel = all.filter((k) => picked.includes(k.word));
    return ROWS.map((r) => ({
      ...r,
      values: sel.map((k) => signalValue(k.signals?.[r.key])),
    }));
  }, [all, picked]);

  const oppRow = useMemo(() => {
    const sel = all.filter((k) => picked.includes(k.word));
    return {
      label: 'Opportunity',
      tone: 'green',
      values: sel.map((k) => k.opportunity?.score || 0),
      bands: sel.map((k) => k.opportunity?.band || ''),
    };
  }, [all, picked]);

  return (
    <div className="space-y-4">
      <div className="rounded-2xl bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 p-4">
        <div className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-[0.25em] text-green-500 mb-2">
          <GitCompare size={12} /> Compare
        </div>
        <input
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search keywords to compare (max 3)…"
          className="w-full px-3 py-2 rounded-xl bg-gray-50 dark:bg-gray-900 border border-gray-200 dark:border-gray-700 text-sm focus:outline-none focus:border-green-500"
        />
        <div className="flex flex-wrap gap-1.5 mt-2">
          {candidates.map((k) => (
            <button key={k.word} onClick={() => toggle(k.word)}
              className={`px-2 py-1 rounded-full border text-[10px] font-bold transition-colors ${picked.includes(k.word) ? 'bg-green-50 text-green-700 border-green-300 dark:bg-green-900/20 dark:text-green-300 dark:border-green-800' : 'text-gray-500 border-gray-200 dark:border-gray-700 hover:border-green-300'}`}>
              {k.word}
            </button>
          ))}
        </div>
      </div>

      {picked.length === 0 ? (
        <NoteBanner tone="sky">Pick 2–3 keywords above to compare signals side by side.</NoteBanner>
      ) : (
        <>
          <div className="flex flex-wrap gap-2 items-center">
            {picked.map((w) => (
              <span key={w} className="inline-flex items-center gap-1 px-2 py-1 rounded-lg border border-green-200 dark:border-green-900/50 bg-green-50 dark:bg-green-900/20 text-green-700 dark:text-green-300 text-xs font-bold">
                {w}
                <button onClick={() => toggle(w)}><X size={11} /></button>
              </span>
            ))}
            <span className="ml-auto text-[10px] text-gray-400">All signals Estimated / Computed</span>
          </div>

          <div className="overflow-x-auto rounded-2xl bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800">
            <table className="w-full text-xs">
              <thead>
                <tr className="border-b border-gray-100 dark:border-gray-800 text-[9px] uppercase tracking-wider text-gray-400">
                  <th className="text-left px-3 py-2 font-bold">Signal</th>
                  {picked.map((w) => <th key={w} className="px-3 py-2 font-bold">{w}</th>)}
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.key} className="border-b border-gray-50 dark:border-gray-800/60">
                    <td className="px-3 py-2.5 font-bold text-gray-500 dark:text-gray-400">{r.label}</td>
                    {r.values.map((v, i) => (
                      <td key={i} className="px-3 py-2.5 min-w-[140px]">
                        <ScoreMeter value={v} tone={r.tone} />
                      </td>
                    ))}
                  </tr>
                ))}
                <tr>
                  <td className="px-3 py-2.5 font-bold text-gray-500 dark:text-gray-400">Opportunity</td>
                  {oppRow.values.map((v, i) => (
                    <td key={i} className="px-3 py-2.5">
                      <div className="flex items-center gap-2">
                        <ScoreMeter value={v} tone="green" />
                        <span className="text-[10px] font-extrabold text-gray-700 dark:text-gray-200 tabular-nums">{v}</span>
                      </div>
                    </td>
                  ))}
                </tr>
                <tr className="border-t border-gray-100 dark:border-gray-800">
                  <td className="px-3 py-2 text-[10px] text-gray-400" colSpan={picked.length + 1}>
                    Read as: higher Demand/Trend/Gap good; higher Competition/Saturation bad. <ProvenanceTag source="computed" />
                  </td>
                </tr>
              </tbody>
            </table>
          </div>

          <IntelCard title="Bar comparison" subtitle="Demand vs Competition vs Opportunity (0–100)">
            <div className="space-y-3">
              {['demand', 'competition', 'contentGap'].map((m) => (
                <div key={m}>
                  <p className="text-[9px] font-bold uppercase tracking-wider text-gray-400 mb-1">{m}</p>
                  <div className="flex gap-4 items-end h-16">
                    {picked.map((w) => {
                      const k = all.find((x) => x.word === w);
                      const v = signalValue(k?.signals?.[m]);
                      return (
                        <div key={w} className="flex-1 flex flex-col items-center gap-1">
                          <span className="text-[10px] font-extrabold tabular-nums">{v}</span>
                          <div className="w-full rounded-t-md bg-gradient-to-t from-green-500 to-emerald-400 dark:from-green-600 dark:to-emerald-500" style={{ height: `${Math.max(4, v)}%` }} />
                          <span className="text-[8px] font-bold text-gray-400 truncate max-w-full">{w}</span>
                        </div>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>
          </IntelCard>
        </>
      )}
    </div>
  );
}