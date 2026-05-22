// Admin card that lets the CSV Tree admin configure whether the
// Chrome extension charges credits per generation, and if so how many.
//
// The config doc lives at `settings/extension` in Firestore. The
// Chrome extension SW subscribes via onSnapshot so toggling this card
// takes effect in every running extension within a second — no rebuild
// required.

import React, { useEffect, useState } from 'react';
import {
  Coins, Save, Loader2, ToggleLeft, ToggleRight, Info, Sparkles,
} from 'lucide-react';
import { useToast } from '../../contexts/ToastContext';
import { useAuth } from '../../contexts/AuthContext';
import {
  DEFAULT_EXTENSION_CONFIG,
  subscribeToExtensionConfig,
  updateExtensionConfig,
} from '../../services/extensionConfigService';

export default function ExtensionCreditPolicyCard() {
  const toast = useToast();
  const { currentUser } = useAuth();
  const [config, setConfig] = useState(DEFAULT_EXTENSION_CONFIG);
  const [draft, setDraft] = useState(DEFAULT_EXTENSION_CONFIG);
  const [saving, setSaving] = useState(false);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    const unsub = subscribeToExtensionConfig((next) => {
      setConfig(next);
      // Only re-seed the draft from the remote doc when the user
      // hasn't started editing locally. Otherwise we'd clobber their
      // in-flight tweaks every time the listener refires.
      setDraft((d) => {
        const untouched = (
          d.chargeCredits === config.chargeCredits &&
          d.creditsPerGeneration === config.creditsPerGeneration
        );
        return untouched ? next : d;
      });
      setReady(true);
    });
    return unsub;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const dirty = (
    draft.chargeCredits !== config.chargeCredits ||
    Number(draft.creditsPerGeneration) !== Number(config.creditsPerGeneration)
  );

  async function handleSave() {
    setSaving(true);
    try {
      await updateExtensionConfig(
        {
          chargeCredits: !!draft.chargeCredits,
          creditsPerGeneration: Math.max(0, Number(draft.creditsPerGeneration) || 0),
        },
        currentUser,
      );
      toast.success('Extension credit policy updated.');
    } catch (e) {
      toast.error(e?.message || 'Failed to save credit policy.');
    }
    setSaving(false);
  }

  const charging = !!draft.chargeCredits;

  return (
    <div className="rounded-xl border border-amber-200 dark:border-amber-800/60 bg-gradient-to-br from-amber-50 to-orange-50 dark:from-amber-950/30 dark:to-orange-950/30 p-4">
      <div className="flex items-start gap-3 mb-3">
        <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-amber-400 to-orange-600 text-white flex items-center justify-center flex-shrink-0">
          <Coins size={16} />
        </div>
        <div className="flex-1 min-w-0">
          <h3 className="text-sm font-extrabold tracking-tight text-gray-900 dark:text-gray-100">
            Chrome extension credit policy
          </h3>
          <p className="text-[11px] text-gray-600 dark:text-gray-400 leading-relaxed mt-0.5">
            Controls whether every prompt generated inside the CSV Tree Chrome
            extension deducts credits from the user's account, and how many.
            Changes propagate to every running extension via Firestore
            <code className="text-[10px] mx-1">settings/extension</code> within a second.
          </p>
        </div>
      </div>

      <div className="space-y-3">
        {/* Toggle: charge or free */}
        <button
          type="button"
          onClick={() => setDraft((d) => ({ ...d, chargeCredits: !d.chargeCredits }))}
          className="w-full flex items-center gap-3 p-3 rounded-lg bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 hover:border-amber-300 dark:hover:border-amber-700 transition-colors text-left"
        >
          {charging ? (
            <ToggleRight size={32} className="text-amber-500 flex-shrink-0" />
          ) : (
            <ToggleLeft size={32} className="text-gray-400 flex-shrink-0" />
          )}
          <div className="min-w-0 flex-1">
            <div className="text-xs font-bold text-gray-900 dark:text-gray-100">
              {charging ? 'Charging credits' : 'Free for everyone'}
            </div>
            <div className="text-[10.5px] text-gray-600 dark:text-gray-400 leading-relaxed">
              {charging
                ? 'Each successful extension generation debits the configured amount from the user\u2019s credit balance \u2014 same accounting as the site\u2019s Image-to-Prompt tool.'
                : 'The extension shows a soft \u201CFree for now\u201D badge in its header. No credits are deducted on success; the user\u2019s balance stays at whatever the site assigned.'}
            </div>
          </div>
        </button>

        {/* Credit cost — only meaningful when charging is on */}
        <label
          className={`block p-3 rounded-lg border transition-colors ${
            charging
              ? 'border-gray-200 dark:border-gray-800 bg-white dark:bg-gray-900'
              : 'border-gray-200/60 dark:border-gray-800/60 bg-white/40 dark:bg-gray-900/40'
          }`}
        >
          <div className="flex items-center justify-between gap-2 mb-1.5">
            <span className={`text-[11px] font-bold uppercase tracking-wide ${
              charging ? 'text-gray-700 dark:text-gray-200' : 'text-gray-400 dark:text-gray-600'
            }`}>
              Credits per generation
            </span>
            {!charging && (
              <span className="text-[10px] text-gray-400">disabled while free</span>
            )}
          </div>
          <input
            type="number"
            min="0"
            step="0.25"
            value={draft.creditsPerGeneration}
            disabled={!charging || saving}
            onChange={(e) => setDraft((d) => ({ ...d, creditsPerGeneration: e.target.value }))}
            className="w-full px-2.5 py-1.5 rounded-md text-sm font-semibold tabular-nums bg-gray-50 dark:bg-gray-800 border border-gray-200 dark:border-gray-700 text-gray-900 dark:text-gray-100 focus:outline-none focus:ring-2 focus:ring-amber-400/40 disabled:opacity-50"
          />
          <p className="mt-1.5 text-[10.5px] text-gray-500 dark:text-gray-500 leading-relaxed flex items-start gap-1">
            <Info size={10} className="mt-0.5 flex-shrink-0" />
            <span>
              Use any non-negative number. Fractional cost (e.g. <code>0.5</code>) is supported and stored to 2 decimal places. The site&rsquo;s own
              Image-to-Prompt tool stays on its own pricing &mdash; only the extension reads this value.
            </span>
          </p>
        </label>

        {/* Saved-at audit */}
        <div className="flex items-center justify-between gap-2 flex-wrap">
          <div className="text-[10px] text-gray-500 dark:text-gray-500 leading-snug">
            {!ready ? (
              <span className="inline-flex items-center gap-1"><Loader2 size={10} className="animate-spin" /> Loading current policy&hellip;</span>
            ) : config.updatedAt ? (
              <>
                Currently: <strong className="text-gray-700 dark:text-gray-300">
                  {config.chargeCredits
                    ? `${config.creditsPerGeneration} credit${Number(config.creditsPerGeneration) === 1 ? '' : 's'} per generation`
                    : 'Free for everyone'}
                </strong>
                {config.updatedBy?.email && (
                  <> &middot; last edit by <code className="text-[9.5px]">{config.updatedBy.email}</code></>
                )}
              </>
            ) : (
              <>
                <Sparkles size={10} className="inline mb-0.5 mr-0.5" /> No policy saved yet &mdash; the extension is treating this as
                <strong className="ml-1 text-gray-700 dark:text-gray-300">{DEFAULT_EXTENSION_CONFIG.chargeCredits ? 'charging' : 'free'}</strong>.
              </>
            )}
          </div>
          <button
            type="button"
            onClick={handleSave}
            disabled={!ready || !dirty || saving}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold text-white bg-gradient-to-r from-amber-500 to-orange-500 hover:from-amber-600 hover:to-orange-600 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {saving ? <Loader2 size={12} className="animate-spin" /> : <Save size={12} />}
            {saving ? 'Saving\u2026' : dirty ? 'Save policy' : 'Saved'}
          </button>
        </div>
      </div>
    </div>
  );
}
