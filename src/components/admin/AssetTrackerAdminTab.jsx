// Admin panel tab - Asset Tracker module config (Phase A).
// Edits settings.assetTracker (embedded in DEFAULT_SETTINGS and deep-merged
// by AdminPanel.mergeSettings). Save flows through the panel's shared
// handleSaveSettings so the secret-guard + pricing-diff logic is reused.
// Single source of truth for the default shape:
//   src/services/assetTracker.js -> ASSET_TRACKER_CONFIG_DEFAULTS
import React from 'react';
import { Loader2, Save, Coins, ListChecks, Sparkles } from 'lucide-react';

const CREDIT_ACTIONS = [
  { key: 'perfAnalysis', label: 'AI Performance Analysis' },
];

const FEATURES = [
  { key: 'gallery', label: 'Gallery' },
  { key: 'detail', label: 'Asset Detail' },
  { key: 'leaderboards', label: 'Leaderboards' },
  { key: 'contributor', label: 'Contributor Research' },
  { key: 'collections', label: 'Collections' },
  { key: 'aiAnalysis', label: 'AI Analysis' },
];

function Section({ icon, title, hint, children }) {
  return (
    <div className="rounded-xl bg-white dark:bg-gray-800/50 border border-gray-200 dark:border-gray-700 p-5">
      <h3 className="text-sm font-bold mb-1 flex items-center gap-2">
        {icon || <Sparkles size={14} className="text-green-500" />} {title}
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

export default function AssetTrackerAdminTab({ settingsDraft, setSettingsDraft, onSave, saving }) {
  const tracker = settingsDraft.assetTracker || {};
  const credits = tracker.credits || {};

  const set = (patch) => setSettingsDraft({ ...settingsDraft, assetTracker: { ...tracker, ...patch } });
  const setCredits = (key, v) => set({ credits: { ...credits, [key]: v } });
  const setFeature = (key, v) => set({ features: { ...tracker.features, [key]: v } });

  return (
    <div className="space-y-4">
      <Section title="Asset Tracker" hint="Master switch for the module (third tab inside the Microstock Analyzer page).">
        <Toggle label="Enabled" checked={tracker.enabled !== false} onChange={(v) => set({ enabled: v })} />
      </Section>

      <Section icon={<Coins size={14} />} title="Credit costs" hint="Charged per AI action for non-admin users. 0 = free. Admins are never charged.">
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
          {CREDIT_ACTIONS.map((c) => (
            <NumField key={c.key} label={c.label} value={credits[c.key] ?? 0} onChange={(v) => setCredits(c.key, v)} />
          ))}
        </div>
      </Section>

      <Section icon={<ListChecks size={14} />} title="Feature visibility" hint="Turn Asset Tracker tabs/features on or off. Hidden tabs drop out of the module.">
        <div className="flex flex-wrap gap-1.5">
          {FEATURES.map((f) => (
            <Toggle key={f.key} label={f.label} checked={tracker.features?.[f.key] !== false} onChange={(v) => setFeature(f.key, v)} />
          ))}
        </div>
        <p className="text-[10px] text-gray-400 mt-2">
          Gallery and Asset Detail are the core experience; sample/import data, leaderboards, contributor research and
          collections are optional — but all data stays honest regardless (see sample labels).
        </p>
      </Section>

      <button
        onClick={onSave}
        disabled={saving}
        className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-xl bg-green-500 hover:bg-green-600 text-white text-xs font-bold uppercase tracking-wider transition-all disabled:opacity-40"
      >
        {saving ? <Loader2 size={12} className="animate-spin" /> : <Save size={12} />}
        Save Asset Tracker config
      </button>
      <p className="text-[10px] text-gray-400">
        Stored under <code className="font-mono">settings.assetTracker</code> (single source: ASSET_TRACKER_CONFIG_DEFAULTS).
        Firestore rules already allow public read / admin write on the settings doc.
      </p>
    </div>
  );
}