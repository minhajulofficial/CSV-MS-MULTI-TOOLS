// Microstock Intelligence - Asset Research view (Phase 3 leftover, built in P4).
// Pick a niche -> see which asset types our curated library points at, plus
// editorial guidance on mix/volume. No marketplace scraping: every number is
// a labelled curated signal and guidance is explicitly Curated.
import React, { useMemo, useState } from 'react';
import { Camera, PenTool, Video, Box, LayoutTemplate } from 'lucide-react';
import { useSiteSettings } from '../../../contexts/SettingsContext';
import { allNiches, MARKET_INTEL_CONFIG_DEFAULTS } from '../../../services/marketIntelService';
import { IntelCard, ProvenanceTag, BandBadge, ScoreMeter, MomentumBadge, NoteBanner, EmptyState } from '../IntelUi';

const ALL_TYPES = [
  { key: 'photo', label: 'Photo', icon: Camera },
  { key: 'vector', label: 'Vector / illustration', icon: PenTool },
  { key: 'video', label: 'Video', icon: Video },
  { key: '3d', label: '3D', icon: Box },
  { key: 'template', label: 'Template / mockup', icon: LayoutTemplate },
];

const TYPE_GUIDE = {
  photo: 'Start here in most niches - fastest to produce and the widest buyer pool. Aim for consistent light/style series.',
  'Vector / illustration': 'Good where the niche favours flat/iconic styles (AI, finance, education). Reuses well across clients.',
  video: 'Higher production cost but fewer contributors do it - strong differentiation in niches tagged video.',
  '3d': 'Slice of supply is small; wins when the niche trend is tech/AI or abstract. Higher effort per asset.',
  'Template / mockup': 'Edgy supply for resume, pitch, social templates in professional niches - steady corporate demand.',
};

function assetRows(niche) {
  const present = new Set(niche.assetTypes || []);
  return ALL_TYPES.map((t) => ({
    ...t,
    present: present.has(t.key) || (t.key === 'vector' && present.has('illustration')),
    guide: TYPE_GUIDE[t.key],
  }));
}

export default function AssetResearchView() {
  const { settings } = useSiteSettings();
  const cfg = settings?.marketIntel || MARKET_INTEL_CONFIG_DEFAULTS;
  const niches = useMemo(() => allNiches(cfg), [cfg]);
  const [nicheId, setNicheId] = useState(niches[0]?.id || '');

  const niche = niches.find((n) => n.id === nicheId) || niches[0] || null;
  const rows = niche ? assetRows(niche) : [];

  return (
    <div className="space-y-4">
      <NoteBanner tone="blue">
        Asset type presence and guidance below come from <b>our curated library</b> (labelled signals). We do not scrape
        or estimate real marketplace supply - treat the mix as editorial direction, not measured data.
      </NoteBanner>

      <IntelCard title="Choose your niche" subtitle="Signals and guidance update with the selection">
        <select
          value={nicheId}
          onChange={(e) => setNicheId(e.target.value)}
          className="w-full max-w-md text-xs font-semibold px-3 py-2 rounded-lg border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 text-gray-700 dark:text-gray-200"
        >
          {niches.map((n) => (
            <option key={n.id} value={n.id}>
              {n.name}
            </option>
          ))}
        </select>
      </IntelCard>

      {niche && (
        <>
          <IntelCard
            title={niche.name}
            subtitle={'Curated signals - ' + niche.data.source + ' (confidence ' + Math.round(niche.data.confidence * 100) + '%)'}
            action={<ProvenanceTag source={niche.data.source} />}
          >
            <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
              <ScoreMeter value={niche.signals?.demand} label="Demand" />
              <ScoreMeter value={niche.signals?.competition} label="Competition" />
              <ScoreMeter value={niche.signals?.trend} label="Trend" />
              <ScoreMeter value={niche.signals?.saturation} label="Saturation" />
              <div>
                <div className="text-[9px] font-bold uppercase tracking-widest text-gray-400 mb-1">Opportunity</div>
                <BandBadge band={niche.opportunity?.band} tone={niche.opportunity?.color} hint={'Score ' + (niche.opportunity?.score ?? '-')} />
                {niche.momentum && <MomentumBadge m={niche.momentum} />}
              </div>
            </div>
            <p className="text-[11px] text-gray-500 dark:text-gray-400 mt-3">{niche.whyMatters}</p>
          </IntelCard>

          <IntelCard title="Asset mix" subtitle="Which formats this niche favours (curated) + editorial guidance" action={<ProvenanceTag source="computed" />}>
            <div className="space-y-2.5">
              {rows.map((r) => {
                const Icon = r.icon || Camera;
                return (
                  <div key={r.key} className="flex items-start gap-3 rounded-xl border border-gray-100 dark:border-gray-800 p-3">
                    <span className={`mt-0.5 w-8 h-8 shrink-0 rounded-lg flex items-center justify-center ${r.present ? 'bg-green-50 text-green-600 dark:bg-green-900/20' : 'bg-gray-50 text-gray-400 dark:bg-gray-800'}`}>
                      <Icon size={15} />
                    </span>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-extrabold">{r.label}</span>
                        <span className={`px-1.5 py-0.5 rounded text-[9px] font-bold ${r.present ? 'bg-green-50 text-green-600 dark:bg-green-900/20' : 'bg-gray-100 text-gray-400 dark:bg-gray-800'}`}>
                          {r.present ? 'In niche mix' : 'Not highlighted'}
                        </span>
                      </div>
                      <p className="text-[10px] text-gray-500 mt-1">{r.guide}</p>
                    </div>
                  </div>
                );
              })}
            </div>
          </IntelCard>

          <IntelCard title="Gap shortlist" subtitle="Curated content-gap ideas inside this niche" action={<ProvenanceTag source="computed" />}>
            {niche.gaps?.length ? (
              <div className="space-y-2.5">
                {niche.gaps.slice(0, 4).map((g) => (
                  <div key={g.title} className="rounded-xl border border-gray-100 dark:border-gray-800 p-3">
                    <div className="text-[11px] font-extrabold">{g.title}</div>
                    <p className="text-[10px] text-gray-500 mt-0.5">Demand: {g.demandSignal} | Competition: {g.competitionSignal}</p>
                    <p className="text-[10px] text-gray-600 dark:text-gray-400 mt-1">
                      <b>Concept:</b> {g.content} <b>Style:</b> {g.style} <b>Orientation:</b> {g.orientation}
                    </p>
                    <div className="flex flex-wrap gap-1 mt-1.5">
                      {(g.keywords || []).map((k) => (
                        <span key={k} className="px-1.5 py-0.5 rounded bg-gray-50 dark:bg-gray-800 border border-gray-200 dark:border-gray-700 text-[9px] font-bold text-gray-500">
                          {k}
                        </span>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <EmptyState title="No gaps recorded" note="This niche currently has no curated gap ideas in our library." />
            )}
          </IntelCard>
        </>
      )}
    </div>
  );
}