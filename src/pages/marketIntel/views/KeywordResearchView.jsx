// Microstock Intelligence - Keyword Research view (Phase 2).
// Primary keyword -> related / long-tail / commercial / seasonal /
// emerging / low-competition clusters. Rows carry labelled signals;
// cluster words that are not in the curated library are modelled from
// the parent keyword (clearly marked Estimated + low confidence).
import React, { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Search, Download, Bookmark, Loader2, ChevronDown, ChevronUp, BarChart3 } from 'lucide-react';
import { useAuth } from '../../../contexts/AuthContext';
import { useSiteSettings } from '../../../contexts/SettingsContext';
import { useToast } from '../../../contexts/ToastContext';
import { searchKeywords, chargeIntelAction, addResearch, MARKET_INTEL_CONFIG_DEFAULTS } from '../../../services/marketIntelService';
import { computeOpportunity, signalValue } from '../../../services/intelScoring';
import { dp } from '../../../services/intelProviders';
import { IntelCard, ProvenanceTag, ScoreMeter, BandBadge, MomentumBadge, EmptyState, NoteBanner } from '../IntelUi';

const CATEGORY_META = {
  related: { label: 'Related', tone: '#2563eb', desc: 'Synonym and adjacent terms buyers also use.' },
  longTail: { label: 'Long-tail', tone: '#7c3aed', desc: 'Specific phrases with lower volume but clearer intent.' },
  commercial: { label: 'Commercial', tone: '#059669', desc: 'High buyer-intent terms ad/print customers search.' },
  seasonal: { label: 'Seasonal', tone: '#ea580c', desc: 'Peaks at a known time of year.' },
  emerging: { label: 'Emerging', tone: '#0d9488', desc: 'Fresh terms trending up; little supply yet.' },
  lowCompetition: { label: 'Low-comp', tone: '#dc2626', desc: 'Healthy demand with thin supply — best entry points.' },
};

const CONTENT_TYPES = ['photo', 'vector', 'illustration', 'video', 'template', '3d'];

function hashWord(w) {
  let h = 7;
  for (let i = 0; i < w.length; i++) h = (h * 31 + w.charCodeAt(i)) >>> 0;
  return h;
}

function clamp(v) {
  return Math.max(0, Math.min(100, Math.round(v)));
}

function aiTag(word) {
  const w = word.toLowerCase();
  return /(\bai\b|robot|neural|chatbot|agent|copilot)/.test(w) ? 'ai' : 'non-ai';
}

function downloadCsv(filename, rows) {
  const csv = rows.map((r) => r.map((c) => `"${String(c ?? '').replace(/"/g, '""')}"`).join(',')).join('\n');
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = filename;
  a.click();
  URL.revokeObjectURL(a.href);
}

export default function KeywordResearchView() {
  const { settings } = useSiteSettings();
  const { currentUser } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();
  const [query, setQuery] = useState('business meeting');
  const [ranQuery, setRanQuery] = useState('');
  const [sortBy, setSortBy] = useState('opportunity');
  const [types, setTypes] = useState(() => new Set(CONTENT_TYPES));
  const [aiFilter, setAiFilter] = useState('all');
  const [busy, setBusy] = useState(false);
  const [saving, setSaving] = useState(false);

  const cfg = useMemo(() => settings?.marketIntel || MARKET_INTEL_CONFIG_DEFAULTS, [settings]);
  const cost = Number(cfg.credits?.keywordResearch) || 0;

  const results = useMemo(() => {
    if (!ranQuery) return null;
    return searchKeywords(ranQuery, cfg);
  }, [ranQuery, cfg]);

  const parent = results?.[0] || null;

  // Build rows: primary + every cluster word, with labelled signals.
  const rows = useMemo(() => {
    if (!parent) return [];
    const out = [{ ...parent, category: 'primary' }];
    for (const [cat, words] of Object.entries(parent.clusters || {})) {
      for (const word of words) {
        out.push({ ...parent, word, category: cat });
      }
    }
    return out;
  }, [parent]);

  const enriched = useMemo(() => {
    return rows.map((row) => {
      if (row.category === 'primary') return row;
      // Derive signals from parent deterministically (labelled estimated).
      const h = hashWord(row.word);
      const demand = clamp(signalValue(parent.signals.demand) + ((h % 15) - 7));
      const competition = clamp(signalValue(parent.signals.competition) + ((h % 17) - 8));
      const trend = clamp(signalValue(parent.signals.trend) + ((h % 13) - 6));
      const seasonality = clamp(signalValue(parent.signals.seasonality) + ((h % 11) - 5));
      const gap = clamp(demand - competition + ((h % 9) - 4));
      const signals = {
        demand: dp(demand, { source: 'estimated', confidence: 0.5, note: 'Modelled from parent keyword signals.' }),
        competition: dp(competition, { source: 'estimated', confidence: 0.5, note: 'Modelled from parent keyword signals.' }),
        trend: dp(trend, { source: 'estimated', confidence: 0.5, note: 'Modelled from parent keyword signals.' }),
        contentGap: dp(gap, { source: 'estimated', confidence: 0.5, note: 'Modelled from parent keyword signals.' }),
        seasonality: dp(seasonality, { source: 'estimated', confidence: 0.5, note: 'Modelled from parent keyword signals.' }),
        saturation: parent.signals.saturation,
      };
      const opportunity = computeOpportunity(signals, cfg?.scoring);
      return {
        ...row,
        signals,
        opportunity,
        types: parent.contentTypes || ['photo'],
        aiTag: aiTag(row.word),
        relevance: Math.abs(hashWord(row.word) % 40),
      };
    });
  }, [rows, parent, cfg]);

  const filtered = useMemo(() => {
    let list = enriched;
    if (!Array.from(types).some(Boolean) || types.size !== CONTENT_TYPES.length) {
      if (types.size === 0) return [];
      list = list.filter((r) => r.types.some((t) => types.has(t)));
    }
    if (aiFilter === 'ai') list = list.filter((r) => r.aiTag === 'ai');
    if (aiFilter === 'non-ai') list = list.filter((r) => r.aiTag === 'non-ai');

    const by = sortBy;
    return [...list].sort((a, b) => {
      if (by === 'opportunity') return (b.opportunity?.score || 0) - (a.opportunity?.score || 0);
      if (by === 'demand') return signalValue(b.signals?.demand) - signalValue(a.signals?.demand);
      if (by === 'competition') return signalValue(b.signals?.competition) - signalValue(a.signals?.competition);
      if (by === 'trend') return signalValue(b.signals?.trend) - signalValue(a.signals?.trend);
      return (a.relevance || 0) - (b.relevance || 0);
    });
  }, [enriched, types, aiFilter, sortBy]);

  const [openCat, setOpenCat] = useState(null);

  async function run() {
    const q = query.trim();
    if (!q) return;
    const pre = await chargeIntelAction({ user: currentUser, settings, action: 'keywordResearch', meta: { q } });
    if (!pre.allowed) {
      toast?.error?.(pre.reason === 'sign-in-required' ? 'Sign in to run keyword research (1 credit).' : 'Not enough credits for keyword research.');
      return;
    }
    setBusy(true);
    setTimeout(() => {
      setRanQuery(q);
      setBusy(false);
      if (pre.cost > 0) toast?.success?.(`Keyword research · ${pre.cost} credit${pre.cost === 1 ? '' : 's'}`);
      if (currentUser) {
        addResearch(currentUser.uid, { type: 'keyword', query: q, resultCount: filtered.length }).catch(() => {});
      }
    }, 120);
  }

  async function saveResearch() {
    if (!currentUser) {
      toast?.warn?.('Sign in to save research.');
      return;
    }
    setSaving(true);
    try {
      await addResearch(currentUser.uid, {
        type: 'keyword',
        query: ranQuery,
        resultCount: filtered.length,
        summary: `Top: ${parent?.word || ''} · Opportunity ${parent?.opportunity?.score ?? '-'} (${parent?.opportunity?.band || ''})`,
      });
      toast?.success?.('Saved to Research History.');
    } catch {
      toast?.error?.('Save failed.');
    } finally {
      setSaving(false);
    }
  }

  function exportRows() {
    const head = ['Keyword', 'Niche', 'Demand', 'Competition', 'Trend', 'Opportunity', 'Content Type', 'Recommended Concept', 'Category'];
    const body = filtered.map((r) => [
      r.word,
      ranQuery,
      signalValue(r.signals?.demand),
      signalValue(r.signals?.competition),
      signalValue(r.signals?.trend),
      r.opportunity?.score ?? '',
      (r.types || []).join('|'),
      r.concept || '',
      r.category,
    ]);
    downloadCsv(`keywords-${ranQuery.replace(/\s+/g, '-')}.csv`, [head, ...body]);
    toast?.success?.(`${filtered.length} rows exported`);
  }

  const toggleType = (t) => {
    const next = new Set(types);
    if (next.has(t)) next.delete(t);
    else next.add(t);
    setTypes(next);
  };

  return (
    <div className="space-y-4">
      <div className="rounded-2xl bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 p-4">
        <div className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-[0.25em] text-green-500 mb-2">
          <Search size={12} /> Keyword Research
        </div>
        <div className="flex flex-col sm:flex-row gap-2">
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && run()}
            placeholder="e.g. business meeting"
            className="flex-1 px-3 py-2 rounded-xl bg-gray-50 dark:bg-gray-900 border border-gray-200 dark:border-gray-700 text-sm focus:outline-none focus:border-green-500"
          />
          <button onClick={run} disabled={busy} className="inline-flex items-center justify-center gap-2 px-5 py-2 rounded-xl bg-green-500 hover:bg-green-600 text-white text-sm font-bold disabled:opacity-50">
            {busy ? <Loader2 size={14} className="animate-spin" /> : <Search size={14} />} Research {cost > 0 && <span className="opacity-80">· {cost} cr</span>}
          </button>
        </div>
        <div className="flex flex-wrap items-center gap-2 mt-3 text-[10px]">
          <span className="text-gray-400 dark:text-gray-500 font-bold uppercase tracking-wider">Content:</span>
          {CONTENT_TYPES.map((t) => (
            <button key={t} onClick={() => toggleType(t)}
              className={`px-2 py-0.5 rounded-full border font-bold ${types.has(t) ? 'bg-green-50 text-green-700 border-green-300 dark:bg-green-900/20 dark:text-green-300 dark:border-green-800' : 'text-gray-400 border-gray-200 dark:border-gray-700'}`}>
              {t}
            </button>
          ))}
          <span className="ml-2 text-gray-400 dark:text-gray-500 font-bold uppercase tracking-wider">AI:</span>
          {['all', 'ai', 'non-ai'].map((k) => (
            <button key={k} onClick={() => setAiFilter(k)}
              className={`px-2 py-0.5 rounded-full border font-bold ${aiFilter === k ? 'bg-violet-50 text-violet-700 border-violet-300 dark:bg-violet-900/20 dark:text-violet-300 dark:border-violet-800' : 'text-gray-400 border-gray-200 dark:border-gray-700'}`}>
              {k}
            </button>
          ))}
          <select value={sortBy} onChange={(e) => setSortBy(e.target.value)}
            className="ml-auto px-2 py-1 rounded-lg bg-gray-50 dark:bg-gray-900 border border-gray-200 dark:border-gray-700 text-[10px] font-bold focus:outline-none">
            <option value="opportunity">Sort: Opportunity</option>
            <option value="demand">Sort: Demand</option>
            <option value="competition">Sort: Competition</option>
            <option value="trend">Sort: Trend</option>
            <option value="relevance">Sort: Relevance</option>
          </select>
        </div>
      </div>

      {!parent ? (
        <IntelCard>
          <EmptyState title="Run a keyword research" note="Type a keyword and press Research. 'business meeting' is a good starting point." />
        </IntelCard>
      ) : (
        <>
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-sm font-extrabold capitalize">{parent.word}</span>
            <MomentumBadge m={parent.momentum} />
            <BandBadge band={parent.opportunity.band} tone={parent.opportunity.bandTone} hint={parent.opportunity.bandHint} />
            <ProvenanceTag source={parent.data.source} />
            <div className="ml-auto flex gap-2">
              <button onClick={saveResearch} disabled={saving} className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-gray-200 dark:border-gray-700 text-[11px] font-bold hover:bg-gray-50 dark:hover:bg-gray-800">
                {saving ? <Loader2 size={11} className="animate-spin" /> : <Bookmark size={11} />} Save
              </button>
              <button onClick={exportRows} className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-gray-200 dark:border-gray-700 text-[11px] font-bold hover:bg-gray-50 dark:hover:bg-gray-800">
                <Download size={11} /> CSV
              </button>
            </div>
          </div>

          {parent.concept && (
            <NoteBanner tone="sky">Recommended concept: {parent.concept}</NoteBanner>
          )}

          <IntelCard title={`${filtered.length} keywords`} subtitle="Signals are Estimated (curated library or modelled from the parent keyword)">
            <div className="hidden md:grid grid-cols-[1fr_90px_90px_80px_90px_1.2fr] gap-2 px-3 py-2 text-[9px] font-bold uppercase tracking-wider text-gray-400 dark:text-gray-500">
              <span>Keyword</span><span>Demand</span><span>Competition</span><span>Trend</span><span>Opportunity</span><span>Concept / Type</span>
            </div>
            <div className="space-y-1">
              {filtered.map((r) => (
                <div key={r.category + r.word}
                  className={`md:grid md:grid-cols-[1fr_90px_90px_80px_90px_1.2fr] md:gap-2 items-center px-3 py-2 rounded-lg border ${r.category === 'primary' ? 'bg-green-50/50 dark:bg-green-900/10 border-green-200/60 dark:border-green-900/50' : 'border-gray-100 dark:border-gray-800 hover:bg-gray-50 dark:hover:bg-gray-800/60'}`}>
                  <div className="min-w-0">
                    <button onClick={() => setOpenCat(openCat === r.word ? null : r.word)}
                      className="flex items-center gap-1 text-left text-xs font-bold hover:text-green-500">
                      {r.word}
                      {r.category === 'primary' ? (
                        <span className="px-1.5 py-0.5 rounded bg-green-500 text-white text-[8px] font-extrabold uppercase">Primary</span>
                      ) : (
                        <span className="ml-0.5" style={{ color: CATEGORY_META[r.category].tone }}>{CATEGORY_META[r.category].label}</span>
                      )}
                      {r.category !== 'primary' && (openCat === r.word ? <ChevronUp size={10} /> : <ChevronDown size={10} />)}
                    </button>
                    {openCat === r.word && r.category !== 'primary' && (
                      <p className="text-[9px] text-gray-400 mt-0.5">{CATEGORY_META[r.category].desc}</p>
                    )}
                    <div className="flex flex-wrap gap-1 mt-0.5">
                      {(r.types || []).slice(0, 3).map((t) => (
                        <span key={t} className="px-1 py-px rounded bg-gray-100 dark:bg-gray-800 text-[8px] font-bold text-gray-500 dark:text-gray-400">{t}</span>
                      ))}
                      <span className={`px-1 py-px rounded text-[8px] font-bold ${r.aiTag === 'ai' ? 'bg-violet-50 text-violet-600 dark:bg-violet-900/20 dark:text-violet-300' : 'bg-gray-100 text-gray-500 dark:bg-gray-800 dark:text-gray-400'}`}>{r.aiTag}</span>
                      <button
                        onClick={() => navigate(`/tools/analyzer?tab=adobe&q=${encodeURIComponent(r.word)}&searchType=keyword`)}
                        className="inline-flex items-center gap-1 px-1.5 py-px rounded bg-emerald-50 dark:bg-emerald-900/20 text-emerald-700 dark:text-emerald-300 text-[8px] font-bold hover:bg-emerald-100 dark:hover:bg-emerald-900/40 transition-colors"
                        title={`See live Adobe Stock top downloads for "${r.word}"`}
                      >
                        <BarChart3 size={9} /> Top downloads
                      </button>
                    </div>
                  </div>
                  <div className="hidden md:block"><ScoreMeter value={signalValue(r.signals?.demand)} tone="sky" /></div>
                  <div className="hidden md:block"><ScoreMeter value={signalValue(r.signals?.competition)} tone="red" /></div>
                  <div className="hidden md:block"><ScoreMeter value={signalValue(r.signals?.trend)} tone="emerald" /></div>
                  <div className="hidden md:flex items-center gap-1">
                    <ScoreMeter value={r.opportunity?.score || 0} tone="green" />
                    <BandBadge band={r.opportunity?.band} tone={r.opportunity?.bandTone} hint={r.opportunity?.bandHint} />
                  </div>
                  <div className="hidden md:block text-[10px] text-gray-500 dark:text-gray-400 leading-snug truncate">
                    {r.category === 'primary' ? parent.concept : `Create: ${r.word} (${r.aiTag})`}
                  </div>
                </div>
              ))}
              {filtered.length === 0 && <EmptyState title="No keywords match the filters" />}
            </div>
          </IntelCard>

          <NoteBanner>
            For every keyword we show Search/Interest Signal (Demand), Competition, Trend, Opportunity Score, Content Type and Recommended Concept. Cluster words outside the curated library are modelled from the parent keyword and marked Estimated with lower confidence.
          </NoteBanner>
        </>
      )}
    </div>
  );
}