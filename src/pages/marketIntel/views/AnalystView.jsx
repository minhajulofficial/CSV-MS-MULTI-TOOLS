// Microstock Intelligence - AI Market Analyst view (Phase 5).
// Chat-style structured Q&A. The user may attach a context set (curated
// signals + gap titles, labelled as DATA) which the model is instructed to
// trust over its own guessing. Every output row is an AI Insight; the
// model is required to separate dataDriven points from inferences.
import React, { useMemo, useRef, useState } from 'react';
import { Send, Loader2, Sparkles, RefreshCw } from 'lucide-react';
import { useAuth } from '../../../contexts/AuthContext';
import { useSiteSettings } from '../../../contexts/SettingsContext';
import { useToast } from '../../../contexts/ToastContext';
import { chargeIntelAction, MARKET_INTEL_CONFIG_DEFAULTS, allNiches, allKeywords, findNiche } from '../../../services/marketIntelService';
import { askMarketAnalyst } from '../../../services/intelAi';
import { IntelCard, ProvenanceTag, NoteBanner, EmptyState, InfoTip } from '../IntelUi';

const SUGGESTIONS = [
  'Which niche should a beginner with 50 photos start in?',
  'Is AI-themed content saturated for 2026, and what angle is still open?',
  'How should I split my next 100 uploads across niches?',
  'What seasonal spikes should a food photographer plan for?',
];

function contextText(cfg, nicheIds, keyword) {
  const parts = [];
  const niches = allNiches(cfg);
  for (const id of nicheIds) {
    const n = niches.find((x) => x.id === id);
    if (!n) continue;
    parts.push(
      'NICHE [' + n.name + '] demand ' + n.signals?.demand + ', competition ' + n.signals?.competition +
      ', trend ' + n.signals?.trend + ', saturation ' + n.signals?.saturation + ', source ' + n.data.source +
      ', confidence ' + Math.round(n.data.confidence * 100) + '%. Momentum: ' + (n.momentum || 'stable') +
      '. Top gap ideas: ' + (n.gaps || []).slice(0, 3).map((g) => g.title).join('; ') +
      '. Asset types: ' + (n.assetTypes || []).join(', '),
    );
  }
  const k = findNiche(keyword || '', cfg) || allKeywords(cfg).find((w) => w.word === keyword);
  if (k && !nicheIds.length) {
    parts.push(
      'KEYWORD [' + (k.word || k.name) + '] demand ' + (k.signals?.demand ?? '-') + ', competition ' +
      (k.signals?.competition ?? '-') + ', trend ' + (k.signals?.trend ?? '-') + ', source ' + (k.data?.source || 'estimated') + '.',
    );
  }
  return parts.join('\n');
}

const PromptList = ({ icon: Icon, title, items, tone = 'sky' }) => {
  if (!items || !items.length) return null;
  const tones = {
    sky: 'border-sky-200 dark:border-sky-900 bg-sky-50 dark:bg-sky-900/20 text-sky-700 dark:text-sky-300',
    green: 'border-green-200 dark:border-green-900 bg-green-50 dark:bg-green-900/20 text-green-700 dark:text-green-300',
    amber: 'border-amber-200 dark:border-amber-900 bg-amber-50 dark:bg-amber-900/20 text-amber-700 dark:text-amber-300',
    red: 'border-red-200 dark:border-red-900 bg-red-50 dark:bg-red-900/20 text-red-700 dark:text-red-300',
    zinc: 'border-gray-200 dark:border-gray-800 bg-gray-50 dark:bg-gray-800/40 text-gray-600 dark:text-gray-300',
  };
  return (
    <div className={`rounded-xl border p-3 ${tones[tone]}`}>
      <div className="flex items-center gap-1.5 text-[9px] font-bold uppercase tracking-[0.2em] opacity-80 mb-1.5">
        {Icon && <Icon size={11} />} {title}
      </div>
      <ul className="space-y-1">
        {items.map((it, i) => (
          <li key={i} className="text-[11px] leading-relaxed">{it}</li>
        ))}
      </ul>
    </div>
  );
};

export default function AnalystView() {
  const { currentUser } = useAuth();
  const { settings } = useSiteSettings();
  const toast = useToast();
  const bottomRef = useRef(null);

  const cfg = settings?.marketIntel || MARKET_INTEL_CONFIG_DEFAULTS;
  const cost = Number(cfg.credits?.aiAnalyst) || 0;
  const niches = useMemo(() => allNiches(cfg), [cfg]);

  const [question, setQuestion] = useState('');
  const [contextNiche, setContextNiche] = useState('');
  const [withContext, setWithContext] = useState(false);
  const [busy, setBusy] = useState(false);
  const [convo, setConvo] = useState([]);

  function scrollBottom() {
    setTimeout(() => bottomRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' }), 100);
  }

  async function ask(q) {
    const text = (q ?? question).trim();
    if (!text || busy) return;
    const context = withContext ? contextText(cfg, contextNiche ? [contextNiche] : [], '') : '';
    const charge = await chargeIntelAction({ user: currentUser, settings, action: 'aiAnalyst', meta: { question: text.slice(0, 120), contextNiche: contextNiche || null } });
    if (!charge.allowed) {
      toast.error(charge.reason === 'sign-in-required' ? 'Sign in to use the AI Market Analyst (costs credits).' : 'Not enough credits - this action costs ' + charge.cost + ' credit(s).');
      return;
    }
    setBusy(true);
    setConvo((prev) => [...prev, { role: 'user', text }]);
    setQuestion('');
    scrollBottom();
    try {
      const res = await askMarketAnalyst(text, context, {
        onFallback: (f) => toast.warn('Falling back from ' + f.from + ' to ' + f.to + ' (' + f.reason + ')'),
      });
      setConvo((prev) => [...prev, { role: 'ai', res }]);
      scrollBottom();
    } catch (err) {
      setConvo((prev) => prev.slice(0, -1));
      toast.error(err.message || 'Analysis failed.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-4">
      <NoteBanner tone="blue">
        Answers are <b>AI Insights</b> - the model trusts attached DATA (curated signals, labelled) and clearly marks
        its own inferences. It never claims real marketplace numbers and does not speak for Adobe or any vendor.
      </NoteBanner>

      <IntelCard
        title="AI Market Analyst"
        subtitle={'Costs ' + cost + ' credit(s) per question'}
        action={<ProvenanceTag source="ai_insight" />}
      >
        <div className="flex flex-wrap items-center gap-3 mb-3">
          <label className="flex items-center gap-1.5 text-[11px] font-bold text-gray-600 dark:text-gray-300">
            <input type="checkbox" checked={withContext} onChange={(e) => setWithContext(e.target.checked)} className="accent-green-500" />
            Attach curated DATA context
            <InfoTip text="Appends the niche's labelled signals (demand, competition, trend, gaps) so the model answers from data, not guessing." />
          </label>
          {withContext && (
            <select
              value={contextNiche}
              onChange={(e) => setContextNiche(e.target.value)}
              className="text-[11px] font-semibold px-2 py-1 rounded-lg border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 text-gray-700 dark:text-gray-200"
            >
              <option value="">Choose a niche…</option>
              {niches.map((n) => (
                <option key={n.id} value={n.id}>{n.name}</option>
              ))}
            </select>
          )}
        </div>

        <div className="space-y-3 max-h-[26rem] overflow-y-auto pr-1">
          {!convo.length && (
            <EmptyState
              icon={<Sparkles size={20} />}
              title="Ask your first research question"
              note={'Each question costs ' + cost + ' credit(s) and answers stay structured: data points, inferences, recommendations and what to avoid.'}
            />
          )}
          {convo.map((msg, i) =>
            msg.role === 'user' ? (
              <div key={i} className="flex justify-end">
                <div className="max-w-[85%] rounded-2xl rounded-br-sm bg-gray-100 dark:bg-gray-800 px-3 py-2 text-[11px] font-semibold text-gray-700 dark:text-gray-200">
                  {msg.text}
                </div>
              </div>
            ) : (
              <div key={i} className="space-y-2">
                <div className="flex items-center gap-1.5 text-[9px] font-bold uppercase tracking-[0.2em] text-gray-400">
                  <Sparkles size={11} className="text-green-500" />
                  AI Market Analyst
                  <span className="normal-case font-semibold tracking-normal text-gray-400">
                    via {msg.res.provider}{msg.res.fallback ? ' (fallback)' : ''}
                  </span>
                </div>
                <div className="rounded-2xl rounded-tl-sm border border-gray-100 dark:border-gray-800 px-3 py-2.5">
                  <p className="text-[12px] leading-relaxed text-gray-700 dark:text-gray-300">{msg.res.answer}</p>
                </div>
                <div className="grid md:grid-cols-2 gap-2">
                  <PromptList icon={Sparkles} title="From your data" items={msg.res.dataDriven} tone="green" />
                  <PromptList icon={Sparkles} title="AI inferences" items={msg.res.inferences} tone="amber" />
                  <PromptList icon={Sparkles} title="Recommendations" items={msg.res.recommendations} tone="sky" />
                  <PromptList icon={Sparkles} title="Avoid" items={msg.res.avoid} tone="red" />
                </div>
              </div>
            ),
          )}
          <div ref={bottomRef} />
        </div>

        <div className="mt-3 flex gap-2">
          <input
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && ask()}
            placeholder="Ask about niches, timing, asset mix, pricing trends…"
            disabled={busy}
            className="flex-1 text-xs font-semibold px-3 py-2 rounded-lg border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 text-gray-700 dark:text-gray-200 focus:border-green-400 outline-none"
          />
          <button
            disabled={busy || !question.trim()}
            onClick={() => ask()}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-green-500 hover:bg-green-600 disabled:opacity-50 text-white text-xs font-bold transition-colors"
          >
            {busy ? <Loader2 size={13} className="animate-spin" /> : <Send size={13} />}
            Ask
          </button>
        </div>

        {!convo.length && (
          <div className="mt-3 flex flex-wrap gap-1.5">
            {SUGGESTIONS.map((s) => (
              <button
                key={s}
                onClick={() => {
                  setQuestion(s);
                  ask(s);
                }}
                className="px-2.5 py-1 rounded-full border border-gray-200 dark:border-gray-700 text-[10px] font-bold text-gray-500 dark:text-gray-400 hover:border-green-300 hover:text-green-600 transition-colors"
              >
                {s}
              </button>
            ))}
          </div>
        )}
      </IntelCard>
    </div>
  );
}