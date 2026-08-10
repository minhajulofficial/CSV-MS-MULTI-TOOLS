// Microstock Intelligence - Similarity Search view (Phase 4).
// Upload an image -> vision AI extracts concept terms -> we score overlap
// against OUR CURATED dataset of niches & keywords (honest: not the whole
// marketplace). Similarity % is Computed from token overlap.
import React, { useMemo, useRef, useState } from 'react';
import { Upload, Loader2, RefreshCw, Search } from 'lucide-react';
import { useAuth } from '../../../contexts/AuthContext';
import { useSiteSettings } from '../../../contexts/SettingsContext';
import { useToast } from '../../../contexts/ToastContext';
import { chargeIntelAction, MARKET_INTEL_CONFIG_DEFAULTS, allNiches, allKeywords } from '../../../services/marketIntelService';
import { analyzeImage } from '../../../services/intelAi';
import { IntelCard, ProvenanceTag, BandBadge, ScoreMeter, NoteBanner, EmptyState } from '../IntelUi';

const STOP = new Set(['the', 'a', 'an', 'and', 'or', 'of', 'in', 'on', 'for', 'with', 'at', 'to', 'from', 'by', 'using', 'use', 'your', 'real', 'small', 'new', 'man', 'men', 'woman', 'women', 'people']);

function tokens(text) {
  return String(text || '')
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((t) => t.length > 2 && !STOP.has(t));
}

function tokenSet(text) {
  return new Set(tokens(text));
}

function uniqueTokens(text) {
  return Array.from(tokenSet(text));
}

function buildCorpus(niches) {
  return niches.map((n) => {
    const bag = {};
    const add = (text, weight) => {
      for (const t of uniqueTokens(text)) bag[t] = (bag[t] || 0) + weight;
    };
    add(n.name, 2);
    for (const s of n.subNiches || []) add(s, 1);
    for (const g of n.gaps || []) {
      add(g.title, 1);
      for (const k of g.keywords || []) add(k, 3);
    }
    return { niche: n, bag };
  });
}

function scoreAgainst(queryTerms, corpusEntry) {
  const { bag } = corpusEntry;
  let hits = 0;
  const matched = [];
  for (const t of queryTerms) {
    const w = bag[t] || 0;
    if (w > 0) {
      hits += w;
      matched.push(t);
    }
  }
  const maxPossible = queryTerms.length * 3;
  const score = maxPossible === 0 ? 0 : Math.min(100, Math.round((hits / maxPossible) * 100));
  return { score, matched };
}

export default function SimilarityView() {
  const { currentUser } = useAuth();
  const { settings } = useSiteSettings();
  const toast = useToast();
  const inputRef = useRef(null);

  const [file, setFile] = useState(null);
  const [preview, setPreview] = useState('');
  const [busy, setBusy] = useState(false);
  const [matches, setMatches] = useState(null);

  const cfg = settings?.marketIntel || MARKET_INTEL_CONFIG_DEFAULTS;
  const cost = Number(cfg.credits?.imageAnalysis) || 0;

  const corpus = useMemo(() => buildCorpus(allNiches(cfg)), [cfg]);
  const kwCorpus = useMemo(() => allKeywords(cfg), [cfg]);

  async function pick(f) {
    if (!f) return;
    if (!f.type.startsWith('image/')) {
      toast.error('Please choose an image file.');
      return;
    }
    if (f.size > 10 * 1024 * 1024) {
      toast.error('Image is larger than 10MB.');
      return;
    }
    const url = await new Promise((resolve) => {
      const fr = new FileReader();
      fr.onload = () => resolve(fr.result);
      fr.readAsDataURL(f);
    });
    setFile(f);
    setPreview(url);
    setMatches(null);
  }

  async function run() {
    if (!file || busy) return;
    const charge = await chargeIntelAction({ user: currentUser, settings, action: 'imageAnalysis', meta: { kind: 'similarity', fileName: file.name } });
    if (!charge.allowed) {
      toast.error(charge.reason === 'sign-in-required' ? 'Sign in to use AI analysis (costs credits).' : 'Not enough credits - this action costs ' + charge.cost + ' credit(s).');
      return;
    }
    setBusy(true);
    try {
      const { analysis, provider, fallback } = await analyzeImage(file, {
        onFallback: (f) => toast.warn('Falling back from ' + f.from + ' to ' + f.to + ' (' + f.reason + ')'),
      });
      const queryTerms = [
        ...tokens(analysis.concept),
        ...(analysis.keywords || []).flatMap(tokens),
        ...(analysis.possibleStockCategories || []).flatMap(tokens),
      ].slice(0, 24);

      const scored = corpus
        .map((c) => ({ ...scoreAgainst(queryTerms, c), niche: c.niche }))
        .sort((x, y) => y.score - x.score)
        .slice(0, 6);
      const top = scored.find((s) => s.score > 0);
      const kwMatches = (kwCorpus || [])
        .filter((k) => {
          const set = tokenSet(k.word + ' ' + (k.concept || ''));
          const clusterWords = k.clusters ? Object.values(k.clusters).flat() : [];
          return queryTerms.some((t) => set.has(t) || clusterWords.some((w) => tokenSet(w).has(t)));
        })
        .slice(0, 8);

      setMatches({ queryTerms, nicheHits: scored.filter((s) => s.score > 0), noHits: !top, kwMatches, provider, fallback });
      if (!top) toast.info('No strong niche match in our curated dataset - keyword matches shown instead.');
    } catch (err) {
      toast.error(err.message || 'Analysis failed.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-4">
      <NoteBanner tone="blue">
        Similarity is computed against <b>our curated dataset of 12 niches and 10 keyword clusters</b> (labelled
        signals) - not the whole marketplace. A low match here does not mean the image is bad; it means it differs
        from our dataset.
      </NoteBanner>

      <div className="grid lg:grid-cols-3 gap-4">
        <IntelCard title="Upload" subtitle={file ? file.name : 'PNG / JPG up to 10MB'} action={<span className="text-[10px] font-bold text-green-600">Costs {cost} credit</span>}>
          {!preview ? (
            <button
              onClick={() => inputRef.current?.click()}
              className="w-full h-48 border-2 border-dashed border-gray-300 dark:border-gray-700 rounded-xl flex flex-col items-center justify-center gap-2 text-gray-400 hover:border-green-400 hover:text-green-500 transition-colors"
            >
              <Upload size={24} />
              <span className="text-xs font-semibold">Click to choose an image</span>
            </button>
          ) : (
            <div className="space-y-3">
              <img src={preview} alt="Uploaded" className="w-full max-h-44 object-contain rounded-xl border border-gray-200 dark:border-gray-800 bg-gray-50 dark:bg-gray-950" />
              <div className="flex gap-2">
                <button
                  disabled={busy}
                  onClick={run}
                  className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg bg-green-500 hover:bg-green-600 disabled:opacity-50 text-white text-xs font-bold transition-colors"
                >
                  {busy ? <Loader2 size={13} className="animate-spin" /> : <Search size={13} />}
                  Find similar
                </button>
                <button
                  onClick={() => inputRef.current?.click()}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-gray-200 dark:border-gray-700 text-gray-600 dark:text-gray-300 text-xs font-bold hover:bg-gray-50 dark:hover:bg-gray-800 transition-colors"
                >
                  <RefreshCw size={13} />
                </button>
              </div>
            </div>
          )}
          <input ref={inputRef} type="file" accept="image/*" className="hidden" onChange={(e) => pick(e.target.files?.[0])} />
        </IntelCard>

        <div className="lg:col-span-2 space-y-4">
          <IntelCard
            title="Niche matches"
            subtitle={matches ? 'via ' + matches.provider + (matches.fallback ? ' (fallback)' : '') : 'Against our curated dataset only'}
            action={<ProvenanceTag source="computed" />}
          >
            {busy ? (
              <div className="flex items-center justify-center gap-2 py-10 text-gray-400">
                <Loader2 size={16} className="animate-spin text-green-500" /> Reading image and scoring...
              </div>
            ) : matches ? (
              matches.noHits ? (
                <EmptyState title="No strong niche match" note="The concept terms extracted from your image did not overlap our curated niches (see keyword matches below)." />
              ) : (
                <div className="space-y-3">
                  {matches.nicheHits.map((m) => (
                    <div key={m.niche.id} className="flex items-center gap-3 rounded-xl border border-gray-100 dark:border-gray-800 p-3">
                      <div className="w-24 shrink-0">
                        <ScoreMeter value={m.score} label="Similarity" suffix="%" />
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="text-xs font-extrabold">{m.niche.name}</span>
                          <BandBadge band={m.niche.opportunity?.band} tone={m.niche.opportunity?.color} />
                        </div>
                        <p className="text-[10px] text-gray-500 mt-0.5">
                          Demand {m.niche.signals?.demand} | Competition {m.niche.signals?.competition} | Opportunity {m.niche.opportunity?.score ?? '-'}
                          <span className="text-gray-400"> (labelled {m.niche.data?.source})</span>
                        </p>
                        {m.matched.length > 0 && (
                          <div className="flex flex-wrap gap-1 mt-1.5">
                            {m.matched.map((t) => (
                              <span key={t} className="px-1.5 py-0.5 rounded bg-green-50 dark:bg-green-900/20 text-[9px] font-bold text-green-600">
                                {t}
                              </span>
                            ))}
                          </div>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )
            ) : (
              <EmptyState title="No comparison yet" note="Upload an image and press Find similar to see which curated niches and keyword clusters it overlaps." />
            )}
          </IntelCard>

          <IntelCard title="Keyword cluster matches" subtitle={matches ? 'From your concept terms' : 'Concept terms extracted by vision AI'} action={<ProvenanceTag source="computed" />}>
            {matches ? (
              matches.kwMatches.length ? (
                <div className="flex flex-wrap gap-1.5">
                  {matches.kwMatches.map((k) => (
                    <span key={k.word} className="px-2 py-1 rounded-lg bg-gray-50 dark:bg-gray-800 border border-gray-200 dark:border-gray-700 text-[10px] font-bold text-gray-700 dark:text-gray-300">
                      {k.word}
                    </span>
                  ))}
                </div>
              ) : (
                <p className="text-[11px] text-gray-400">No cluster words in our dataset overlapped the extracted terms.</p>
              )
            ) : (
              <p className="text-[11px] text-gray-400">Keyword matches appear after an analysis run.</p>
            )}
          </IntelCard>
        </div>
      </div>
    </div>
  );
}
