// Microstock Intelligence - Content Ideas view (Phase 6).
// Two layers: curated gap shortlist (Curated, from our library) and an
// optional AI expansion pass (AI Insight) that builds on those gaps.
import React, { useMemo, useState } from 'react';
import { Lightbulb, Loader2, Sparkles, Bookmark, Check } from 'lucide-react';
import { useAuth } from '../../../contexts/AuthContext';
import { useSiteSettings } from '../../../contexts/SettingsContext';
import { useToast } from '../../../contexts/ToastContext';
import { chargeIntelAction, addSavedIdea, MARKET_INTEL_CONFIG_DEFAULTS, allNiches } from '../../../services/marketIntelService';
import { generateContentIdeas } from '../../../services/intelAi';
import { IntelCard, ProvenanceTag, NoteBanner, EmptyState } from '../IntelUi';

function IdeaCard({ badge, badgeTone, idea, onUse, onSave, savingKey }) {
  return (
    <div className="rounded-xl border border-gray-100 dark:border-gray-800 p-3 flex flex-col gap-1.5">
      <div className="flex items-start justify-between gap-2">
        <span className="text-[11px] font-extrabold leading-snug">{idea.title}</span>
        <div className="flex items-center gap-1 shrink-0">
          <span
            className={`px-1.5 py-0.5 rounded text-[9px] font-bold ${
              badgeTone === 'green' ? 'bg-green-50 text-green-600 dark:bg-green-900/20 dark:text-green-300' : 'bg-sky-50 text-sky-600 dark:bg-sky-900/20 dark:text-sky-300'
            }`}
          >
            {badge}
          </span>
          {onSave && (
            <button onClick={() => onSave(idea)} disabled={savingKey === idea.title} title="Save to Workspace" className="p-1 rounded hover:bg-green-50 dark:hover:bg-green-900/20 text-gray-400 hover:text-green-600 transition-colors">
              {savingKey === idea.title ? <Check size={12} className="text-green-500" /> : <Bookmark size={12} />}
            </button>
          )}
        </div>
      </div>
      <p className="text-[10px] text-gray-500 leading-relaxed">{idea.angle}</p>
      <p className="text-[10px] text-gray-600 dark:text-gray-400">
        <b>Style:</b> {idea.style} <b>Orientation:</b> {idea.orientation}
      </p>
      <div className="flex flex-wrap gap-1 mt-auto pt-1">
        {(idea.keywords || []).map((k) => (
          <span key={k} className="px-1.5 py-0.5 rounded bg-gray-50 dark:bg-gray-800 border border-gray-200 dark:border-gray-700 text-[9px] font-bold text-gray-500">
            {k}
          </span>
        ))}
      </div>
      {onUse && (
        <button
          onClick={() => onUse(idea)}
          className="self-start mt-1 text-[10px] font-bold text-green-600 hover:underline"
        >
          Use in Prompt Generator
        </button>
      )}
    </div>
  );
}

export default function ContentIdeasView() {
  const { currentUser } = useAuth();
  const { settings } = useSiteSettings();
  const toast = useToast();

  const cfg = settings?.marketIntel || MARKET_INTEL_CONFIG_DEFAULTS;
  const cost = Number(cfg.credits?.contentIdeas) || 0;
  const niches = useMemo(() => allNiches(cfg), [cfg]);

  const [nicheId, setNicheId] = useState(niches[0]?.id || '');
  const [busy, setBusy] = useState(false);
  const [aiIdeas, setAiIdeas] = useState(null);
  const [onUseIdea, setOnUseIdea] = useState(null);

  const niche = niches.find((n) => n.id === nicheId) || niches[0] || null;
  const gapContext = niche ? (niche.gaps || []).slice(0, 4).map((g) => g.title + ' - ' + g.content).join('\n') : '';

  const [savingKey, setSavingKey] = useState(null);

  async function saveIdea(idea) {
    if (!currentUser?.uid) {
      toast.error('Sign in to save ideas.');
      return;
    }
    setSavingKey(idea.title);
    try {
      await addSavedIdea(currentUser.uid, { ...idea, nicheName: niche?.name || null });
      toast.success('Idea saved to Workspace.');
    } catch {
      toast.error('Save failed.');
    } finally {
      setTimeout(() => setSavingKey(null), 1200);
    }
  }

  function switchNiche(id) {
    setNicheId(id);
    setAiIdeas(null);
    setOnUseIdea(null);
  }

  async function expand() {
    if (!niche || busy) return;
    const charge = await chargeIntelAction({ user: currentUser, settings, action: 'contentIdeas', meta: { niche: niche.name } });
    if (!charge.allowed) {
      toast.error(charge.reason === 'sign-in-required' ? 'Sign in to use AI idea expansion (costs credits).' : 'Not enough credits - this action costs ' + charge.cost + ' credit(s).');
      return;
    }
    setBusy(true);
    try {
      const res = await generateContentIdeas(niche.name, gapContext, 6, {
        onFallback: (f) => toast.warn('Falling back from ' + f.from + ' to ' + f.to + ' (' + f.reason + ')'),
      });
      setAiIdeas(res);
      toast.success('6 AI ideas generated - grounded on the curated gaps.');
    } catch (err) {
      toast.error(err.message || 'Generation failed.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-4">
      <NoteBanner tone="blue">
        Curated ideas come from our labelled gap library. <b>AI expansion</b> is an AI Insight pass that builds
        on those gaps - it never fabricates marketplace numbers.
      </NoteBanner>

      <IntelCard title="Niche" subtitle="Curated gap ideas update with the selection">
        <select
          value={nicheId}
          onChange={(e) => switchNiche(e.target.value)}
          className="w-full max-w-md text-xs font-semibold px-3 py-2 rounded-lg border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 text-gray-700 dark:text-gray-200"
        >
          {niches.map((n) => (
            <option key={n.id} value={n.id}>{n.name}</option>
          ))}
        </select>
      </IntelCard>

      {niche && (
        <IntelCard title="Curated gap ideas" subtitle={niche.name + ' - from our library'} action={<ProvenanceTag source="curated" />}>
          {niche.gaps?.length ? (
            <div className="grid md:grid-cols-2 gap-3">
              {niche.gaps.map((g) => (
                <IdeaCard
                  key={g.title}
                  badge="Curated"
                  badgeTone="green"
                  idea={{ title: g.title, angle: g.demandSignal + '. ' + g.content, style: g.style, orientation: g.orientation, keywords: g.keywords }}
                  onSave={saveIdea}
                  savingKey={savingKey}
                />
              ))}
            </div>
          ) : (
            <EmptyState title="No curated gaps" note="This niche has no gap ideas in our library yet." />
          )}
        </IntelCard>
      )}

      {niche && (
        <IntelCard
          title="AI idea expansion"
          subtitle={'Costs ' + cost + ' credit(s) - builds on the curated gaps above'}
          action={
            <button
              disabled={busy}
              onClick={expand}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-green-500 hover:bg-green-600 disabled:opacity-50 text-white text-[11px] font-bold transition-colors"
            >
              {busy ? <Loader2 size={13} className="animate-spin" /> : <Sparkles size={13} />}
              {aiIdeas ? 'Regenerate' : 'Generate 6 ideas'}
            </button>
          }
        >
          {busy ? (
            <div className="flex items-center justify-center gap-2 py-10 text-gray-400">
              <Loader2 size={16} className="animate-spin text-green-500" /> Expanding gaps into ideas...
            </div>
          ) : aiIdeas ? (
            <div>
              <p className="text-[10px] text-gray-400 mb-2">via {aiIdeas.provider}{aiIdeas.fallback ? ' (fallback)' : ''}</p>
              <div className="grid md:grid-cols-2 gap-3">
                {aiIdeas.ideas.map((idea, i) => (
                  <IdeaCard
                    key={i}
                    badge="AI Insight"
                    badgeTone="sky"
                    idea={idea}
                    onUse={(idea) => setOnUseIdea({ ...idea, nicheName: niche.name, nicheId: niche.id })}
                    onSave={saveIdea}
                    savingKey={savingKey}
                  />
                ))}
              </div>
              {onUseIdea && (
                <p className="mt-3 text-[10px] text-green-600 font-bold">
                  Selected: {onUseIdea.title} - open Prompt Generator and pick "{onUseIdea.nicheName}" to start from it.
                </p>
              )}
            </div>
          ) : (
            <EmptyState icon={<Lightbulb size={20} />} title="Add AI-generated angles" note="Press Generate 6 ideas to expand the curated gaps into concrete, sellable concepts." />
          )}
        </IntelCard>
      )}
    </div>
  );
}