// Admin panel tab - Market Intelligence module config.
// Edits settings.marketIntel (embedded in DEFAULT_SETTINGS and deep-merged
// by AdminPanel.mergeSettings). Save flows through the panel's shared
// handleSaveSettings so the secret-guard + pricing-diff logic is reused.
// Single source of truth for the default shape:
//   src/services/intelProviders.js -> MARKET_INTEL_CONFIG_DEFAULTS
import React from 'react';
import { Loader2, Save, Coins, Sliders, ListChecks, Sparkles } from 'lucide-react';

const CREDIT_ACTIONS = [
  { key: 'keywordResearch', label: 'Keyword Research' },
  { key: 'nicheAnalysis', label: 'Niche Analysis' },
  { key: 'imageAnalysis', label: 'Image Analysis' },
  { key: 'aiAnalyst', label: 'AI Market Analyst' },
  { key: 'contentIdeas', label: 'Content Ideas' },
  { key: 'promptGeneration', label: 'Prompt Generator' },
  { key: 'metadataGeneration', label: 'Metadata Generator' },
  { key: 'pdfReport', label: 'PDF Report' },
];

const WEIGHTS = [
  { key: 'demand', label: 'Demand' },
  { key: 'trend', label: 'Trend' },
  { key: 'contentGap', label: 'Content gap' },
  { key: 'seasonality', label: 'Seasonality' },
  { key: 'competition', label: 'Competition' },
  { key: 'saturation', label: 'Saturation' },
];

const THRESHOLDS = ['weak', 'moderate', 'good', 'strong'];

const FEATURES = [
  { key: 'keywordResearch', label: 'Keyword Research' },
  { key: 'nicheAnalyzer', label: 'Niche Analyzer' },
  { key: 'heatmap', label: 'Market Heatmap' },
  { key: 'trendAnalyzer', label: 'Trend Analyzer' },
  { key: 'contentGaps', label: 'Content Gaps' },
  { key: 'imageAnalyzer', label: 'Image Analyzer' },
  { key: 'similaritySearch', label: 'Similarity Search' },
  { key: 'portfolioResearch', label: 'Portfolio Research' },
  { key: 'assetResearch', label: 'Asset Research' },
  { key: 'compare', label: 'Compare' },
  { key: 'aiAnalyst', label: 'AI Market Analyst' },
  { key: 'contentIdeas', label: 'Content Ideas' },
  { key: 'promptGenerator', label: 'Prompt Generator' },
  { key: 'metadataGenerator', label: 'Metadata Generator' },
  { key: 'workspace', label: 'Workspace' },
];

function Section({ icon: Icon, title, hint, children }) {
  return (
    <div className="rounded-xl bg-white dark:bg-gray-800/50 border border-gray-200 dark:border-gray-700 p-5">
      <h3 className="text-sm font-bold mb-1 flex items-center gap-2">
        {Icon ? <Icon size={14} className="text-green-500" /> : <Sparkles size={14} className="text-green-500" />} {title}
      </h3>
      {hint && <p className="text-xs text-gray-500 dark:text-gray-400 mb-3">{hint}</p>}
      {children}
    </div>
  );
}

function NumField({ label, value, onChange, step = 1, min = 0, w = 'w-20' }) {
  return (
    <label className="block">
      <span className="text-[10px] font-bold uppercase tracking-wider text-gray-500 dark:text-gray-400">{label}</span>
      <input
        type="number"
        step={step}
        min={min}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className={`${w} mt-1 px-2.5 py-1.5 rounded-lg bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 text-sm focus:outline-none focus:border-green-500`}
      />
    </label>
  );
}

function Toggle({ label, checked, onChange }) {
  return (
    <button
      type="button"
      onClick={() => onChange(!checked)}
      className={`px-2.5 py-1 rounded-lg border text-[10px] font-bold transition-colors ${
        checked
          ? 'bg-green-50 dark:bg-green-900/20 border-green-300 dark:border-green-700 text-green-600 dark:text-green-300'
          : 'bg-gray-50 dark:bg-gray-800 border-gray-200 dark:border-gray-700 text-gray-500 dark:text-gray-400 opacity-70'
      }`}
    >
      {checked ? 'On' : 'Off'}
    </button>
  );
}

export default function IntelAdminTab({ settingsDraft, setSettingsDraft, onSave, saving }) {
  const intel = settingsDraft.marketIntel || {};
  const credits = intel.credits || {};
  const scoring = intel.scoring || {};

  const set = (patch) => setSettingsDraft({ ...settingsDraft, marketIntel: { ...intel, ...patch } });
  const setCredits = (key, v) => set({ credits: { ...credits, [key]: v } });
  const setWeights = (key, v) => set({ scoring: { ...scoring, weights: { ...scoring.weights, [key]: v } } });
  const setThreshold = (key, v) => set({ scoring: { ...scoring, thresholds: { ...scoring.thresholds, [key]: v } } });
  const setFeature = (key, v) => set({ features: { ...intel.features, [key]: v } });

  const weightSum = WEIGHTS.reduce((s, w) => s + (Number(scoring.weights?.[w.key]) || 0), 0);

  return (
    <div className="space-y-4">
      <Section title="Market Intelligence" hint="Master switch for the whole module (tab lives inside the Microstock Analyzer page).">
        <Toggle label="Enabled" checked={intel.enabled !== false} onChange={(v) => set({ enabled: v })} />
      </Section>

      <Section icon={<Coins size={14} />} title="Credit costs" hint="Charged per action for non-admin users. 0 = free. Admins are never charged.">
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
          {CREDIT_ACTIONS.map((c) => (
            <NumField key={c.key} label={c.label} value={credits[c.key] ?? 0} onChange={(v) => setCredits(c.key, v)} />
          ))}
        </div>
      </Section>

      <Section icon={<Sliders size={14} />} title="Scoring weights" hint={'Weights combine into the opportunity score (0-100). Current sum: ' + weightSum.toFixed(2) + ' (an even 1.00 is clean).'}>
        <div className="grid grid-cols-2 md:grid-cols-3 gap-3">
          {WEIGHTS.map((w) => (
            <NumField key={w.key} label={w.label} value={scoring.weights?.[w.key] ?? 0} onChange={(v) => setWeights(w.key, v)} step={0.05} />
          ))}
        </div>
        <div className="mt-4 grid grid-cols-2 md:grid-cols-4 gap-3">
          {THRESHOLDS.map((t) => (
            <NumField key={t} label={'Band threshold: ' + t} value={scoring.thresholds?.[t] ?? 0} onChange={(v) => setThreshold(t, v)} />
          ))}
        </div>
      </Section>

      <Section icon={<ListChecks size={14} />} title="Feature visibility" hint="Turn individual views on or off. Hidden views drop out of the module sidebar.">
        <div className="flex flex-wrap gap-1.5">
          {FEATURES.map((f) => (
            <Toggle key={f.key} label={f.label} checked={intel.features?.[f.key] !== false} onChange={(v) => setFeature(f.key, v)} />
          ))}
        </div>
        <p className="text-[10px] text-gray-400 mt-2">Note: toggling features merely hides views today - it does not restrict the underlying data or credit rules.</p>
      </Section>

      <button
        onClick={onSave}
        disabled={saving}
        className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-xl bg-green-500 hover:bg-green-600 text-white text-xs font-bold uppercase tracking-wider transition-all disabled:opacity-40"
      >
        {saving ? <Loader2 size={12} className="animate-spin" /> : <Save size={12} />}
        Save Market Intelligence config
      </button>
      <p className="text-[10px] text-gray-400">
        Stored under <code className="font-mono">settings.marketIntel</code> (single source: MARKET_INTEL_CONFIG_DEFAULTS).
        Firestore rules already allow public read / admin write on the settings doc.
      </p>
    </div>
  );
}