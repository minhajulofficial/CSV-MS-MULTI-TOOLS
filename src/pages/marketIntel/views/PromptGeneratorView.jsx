// Microstock Intelligence - Prompt Generator view (Phase 6).
// Builds a detailed image-generation prompt from a niche gap (or custom
// spec). The template composition is Computed; the optional AI polish pass
// is an AI Insight. Copy-ready output with negative prompt + ratio.
import React, { useMemo, useState } from 'react';
import { Copy, Check, Loader2, RefreshCw, Wand2 } from 'lucide-react';
import { useAuth } from '../../../contexts/AuthContext';
import { useSiteSettings } from '../../../contexts/SettingsContext';
import { useToast } from '../../../contexts/ToastContext';
import { chargeIntelAction, MARKET_INTEL_CONFIG_DEFAULTS, allNiches } from '../../../services/marketIntelService';
import { generateAiPrompt } from '../../../services/intelAi';
import { IntelCard, ProvenanceTag, NoteBanner, EmptyState } from '../IntelUi';

function buildTemplate({ concept, style, orientation, keywords }) {
  const kw = (keywords || []).slice(0, 6).join(', ');
  return {
    prompt:
      'Professional stock photograph, ' +
      (style || 'clean realistic style') +
      '. Scene: ' +
      (concept || 'main subject') +
      '. Captured with natural light, sharp focus, balanced composition, shallow depth of field, high detail, ' +
      'commercial-quality result. Straight-on framing, space for text overlay. Keywords implied: ' +
      (kw || 'versatile concept'),
    negativePrompt: 'blurry, low resolution, watermark, text artifacts, deformed hands, extra fingers, oversaturated, trademarked characters, brand logos',
    ratio: '4:5',
  };
}

export default function PromptGeneratorView() {
  const { currentUser } = useAuth();
  const { settings } = useSiteSettings();
  const toast = useToast();

  const cfg = settings?.marketIntel || MARKET_INTEL_CONFIG_DEFAULTS;
  const cost = Number(cfg.credits?.promptGeneration) || 0;
  const niches = useMemo(() => allNiches(cfg), [cfg]);

  const [mode, setMode] = useState('gap');
  const [nicheId, setNicheId] = useState(niches[0]?.id || '');
  const [gapIdx, setGapIdx] = useState(0);
  const [custom, setCustom] = useState('');
  const [polish, setPolish] = useState(false);
  const [busy, setBusy] = useState(false);
  const [out, setOut] = useState(null);
  const [copied, setCopied] = useState(false);

  const niche = niches.find((n) => n.id === nicheId) || niches[0] || null;
  const gap = niche?.gaps?.[gapIdx] || null;

  const spec = useMemo(() => {
    if (mode === 'custom') {
      return { concept: custom, style: 'clean realistic style', orientation: 'landscape', keywords: [] };
    }
    return gap
      ? { concept: gap.content, style: gap.style, orientation: gap.orientation || 'landscape', keywords: gap.keywords }
      : { concept: 'versatile main subject', style: 'clean realistic style', orientation: 'landscape', keywords: [] };
  }, [mode, custom, gap]);

  const template = useMemo(() => buildTemplate(spec), [spec]);

  async function run() {
    if (busy) return;
    if (mode === 'custom' && !custom.trim()) {
      toast.error('Describe your concept first (or switch to a niche gap).');
      return;
    }
    const charge = await chargeIntelAction({ user: currentUser, settings, action: 'promptGeneration', meta: { polish, niche: niche?.name || null } });
    if (!charge.allowed) {
      toast.error(charge.reason === 'sign-in-required' ? 'Sign in to use the prompt generator (costs credits).' : 'Not enough credits - this action costs ' + charge.cost + ' credit(s).');
      return;
    }
    setBusy(true);
    try {
      if (polish) {
        const specText =
          'Niche: ' + (niche?.name || 'custom') + '\nConcept: ' + spec.concept + '\nStyle: ' + spec.style +
          '\nOrientation: ' + spec.orientation + '\nBasis: ' + template.prompt + '\nNegative basis: ' + template.negativePrompt;
        const res = await generateAiPrompt(specText, {
          onFallback: (f) => toast.warn('Falling back from ' + f.from + ' to ' + f.to + ' (' + f.reason + ')'),
        });
        setOut({ prompt: res.prompt, negative: res.negativePrompt, ratio: res.ratio, provider: res.provider, fallback: res.fallback, polished: true });
      } else {
        setOut({ ...template, provider: null, fallback: false, polished: false });
      }
      toast.success(polish ? 'Prompt polished by AI (AI Insight).' : 'Template prompt ready (Computed).');
    } catch (err) {
      toast.error(err.message || 'Generation failed.');
    } finally {
      setBusy(false);
      setCopied(false);
    }
  }

  async function copy(text) {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      toast.error('Copy failed.');
    }
  }

  return (
    <div className="space-y-4">
      <NoteBanner tone="blue">
        The template part is <b>Computed</b> from your selection. The <b>AI polish</b> pass (0 credit) rewrites wording -
        both are safe to use in any image generator; keep your model's license rules in mind.
      </NoteBanner>

      <div className="grid lg:grid-cols-2 gap-4">
        <IntelCard title="Source" subtitle="Pick a curated gap or describe a custom concept">
          <div className="flex gap-1.5 mb-3">
            {[
              { key: 'gap', label: 'From niche gap' },
              { key: 'custom', label: 'Custom concept' },
            ].map((m) => (
              <button
                key={m.key}
                onClick={() => setMode(m.key)}
                className={`px-3 py-1.5 rounded-lg text-[11px] font-bold transition-colors ${
                  mode === m.key ? 'bg-green-50 dark:bg-green-900/20 text-green-600 border border-green-300 dark:border-green-800' : 'text-gray-500 border border-gray-200 dark:border-gray-700 hover:border-gray-300'
                }`}
              >
                {m.label}
              </button>
            ))}
          </div>

          {mode === 'gap' ? (
            <div className="space-y-3">
              <select
                value={nicheId}
                onChange={(e) => {
                  setNicheId(e.target.value);
                  setGapIdx(0);
                  setOut(null);
                }}
                className="w-full text-xs font-semibold px-3 py-2 rounded-lg border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 text-gray-700 dark:text-gray-200"
              >
                {niches.map((n) => (
                  <option key={n.id} value={n.id}>{n.name}</option>
                ))}
              </select>
              {niche?.gaps?.length ? (
                <select
                  value={gapIdx}
                  onChange={(e) => {
                    setGapIdx(Number(e.target.value));
                    setOut(null);
                  }}
                  className="w-full text-xs font-semibold px-3 py-2 rounded-lg border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 text-gray-700 dark:text-gray-200"
                >
                  {niche.gaps.map((g, i) => (
                    <option key={i} value={i}>{g.title}</option>
                  ))}
                </select>
              ) : (
                <p className="text-[11px] text-gray-400">No curated gaps in this niche - switch to Custom concept.</p>
              )}
            </div>
          ) : (
            <textarea
              value={custom}
              onChange={(e) => {
                setCustom(e.target.value);
                setOut(null);
              }}
              placeholder="e.g. A young professional hosting a remote team call from a tiny balcony office, warm morning light, laptop with document on screen"
              rows={4}
              className="w-full text-xs font-semibold px-3 py-2 rounded-lg border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 text-gray-700 dark:text-gray-200 focus:border-green-400 outline-none"
            />
          )}

          <label className="flex items-center gap-1.5 mt-3 text-[11px] font-bold text-gray-600 dark:text-gray-300 cursor-pointer">
            <input type="checkbox" checked={polish} onChange={(e) => setPolish(e.target.checked)} className="accent-green-500" />
            AI polish pass
            <span className="text-[9px] font-semibold text-gray-400">(rewrites wording - marked AI Insight)</span>
          </label>

          <button
            disabled={busy}
            onClick={run}
            className="mt-3 inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-green-500 hover:bg-green-600 disabled:opacity-50 text-white text-xs font-bold transition-colors"
          >
            {busy ? <Loader2 size={13} className="animate-spin" /> : polish ? <Wand2 size={13} /> : <RefreshCw size={13} />}
            {polish ? 'Polish with AI' : 'Build prompt'}
          </button>
          {polish && <p className="text-[10px] text-gray-400 mt-2">Costs {cost} credit(s) - the template itself is free.</p>}
        </IntelCard>

        <IntelCard
          title="Generated prompt"
          subtitle={
            out
              ? (out.polished ? 'AI Insight - via ' + out.provider + (out.fallback ? ' (fallback)' : '') : 'Computed - template build')
              : 'Output appears here'
          }
          action={out ? <ProvenanceTag source={out.polished ? 'ai_insight' : 'computed'} /> : undefined}
        >
          {out ? (
            <div className="space-y-3">
              <div className="rounded-xl border border-gray-100 dark:border-gray-800 p-3">
                <div className="flex items-center justify-between mb-1.5">
                  <span className="text-[9px] font-bold uppercase tracking-[0.2em] text-gray-400">Prompt</span>
                  <button onClick={() => copy(out.prompt)} className="inline-flex items-center gap-1 text-[10px] font-bold text-green-600 hover:underline">
                    {copied ? <Check size={11} /> : <Copy size={11} />} Copy
                  </button>
                </div>
                <p className="text-[11px] leading-relaxed text-gray-700 dark:text-gray-300">{out.prompt}</p>
                <div className="flex flex-wrap gap-1.5 mt-2">
                  <span className="px-1.5 py-0.5 rounded bg-gray-50 dark:bg-gray-800 border border-gray-200 dark:border-gray-700 text-[9px] font-bold text-gray-500">Ratio {out.ratio}</span>
                </div>
              </div>
              <div className="rounded-xl border border-amber-200 dark:border-amber-900 bg-amber-50/50 dark:bg-amber-900/10 p-3">
                <div className="text-[9px] font-bold uppercase tracking-[0.2em] text-amber-600 dark:text-amber-400 mb-1.5">Negative prompt</div>
                <p className="text-[11px] leading-relaxed text-gray-700 dark:text-gray-300">{out.negative}</p>
              </div>
            </div>
          ) : (
            <EmptyState title="No prompt yet" note="Pick a gap or custom concept and press Build prompt. The template is free; AI polish costs credits." />
          )}
        </IntelCard>
      </div>
    </div>
  );
}