import React, { useMemo, useState } from 'react';
import {
  Plus,
  Trash2,
  GripVertical,
  Crown,
  X,
} from 'lucide-react';
import { PLAN_ICON_OPTIONS, planIconFor, isValidPlanId } from '../../utils/pricing';

// Admin-facing editor for the public pricing tiers shown on /pricing,
// /credits and the Landing teaser. Lets the admin add a new plan, remove
// an existing plan, reorder via the `order` field, and edit every visible
// field — name, description, features, price, credits, period, icon and
// the "Most popular" highlight badge.
//
// IDs are immutable because `userDoc.plan` and payment_request docs point
// at them. Display copy is fully editable.
//
// State is lifted to the parent (`AdminPanel.jsx`) so the existing
// "Save Settings" button persists the whole settings doc in one batch.
export default function PricingTiersEditor({
  freePlan,
  prices,
  onChangeFreePlan,
  onChangePrices,
}) {
  const [confirmRemoveId, setConfirmRemoveId] = useState(null);
  const [newIdDraft, setNewIdDraft] = useState('');
  const [showAdd, setShowAdd] = useState(false);

  const orderedIds = useMemo(() => {
    return Object.entries(prices || {})
      .map(([id, plan]) => ({ id, order: Number.isFinite(plan?.order) ? plan.order : 99 }))
      .sort((a, b) => a.order - b.order)
      .map(({ id }) => id);
  }, [prices]);

  function updatePlan(id, patch) {
    onChangePrices({
      ...prices,
      [id]: { ...(prices?.[id] || {}), ...patch },
    });
  }

  function updateFreePlan(patch) {
    onChangeFreePlan({ ...(freePlan || {}), ...patch });
  }

  function addPlan() {
    const id = newIdDraft.trim().toLowerCase();
    if (!isValidPlanId(id)) {
      window.alert('Plan ID must be lowercase letters / numbers / dashes / underscores, 1–32 chars, starting with a letter or number.');
      return;
    }
    if (prices?.[id]) {
      window.alert(`Plan "${id}" already exists.`);
      return;
    }
    const nextOrder = Math.max(0, ...Object.values(prices || {}).map((p) => Number(p?.order) || 0)) + 1;
    onChangePrices({
      ...prices,
      [id]: {
        name: id.charAt(0).toUpperCase() + id.slice(1),
        price: 0,
        credits: 0,
        perMonth: true,
        billingType: 'monthly',
        billingDurationDays: 30,
        currency: 'USD',
        active: true,
        description: '',
        highlight: false,
        icon: 'sparkles',
        order: nextOrder,
        features: [],
      },
    });
    setNewIdDraft('');
    setShowAdd(false);
  }

  function removePlan(id) {
    const next = { ...(prices || {}) };
    delete next[id];
    onChangePrices(next);
    setConfirmRemoveId(null);
  }

  return (
    <div className="rounded-xl bg-white dark:bg-gray-800/50 border border-gray-200 dark:border-gray-700 p-5">
      <div className="flex items-start justify-between gap-3 mb-2 flex-wrap">
        <div>
          <h2 className="text-base font-bold mb-1">Pricing tiers</h2>
          <p className="text-xs text-gray-500 dark:text-gray-400 max-w-xl">
            Add, remove and edit every plan that appears on <code className="px-1 rounded bg-gray-100 dark:bg-gray-800 font-mono text-[10px]">/pricing</code>,
            <code className="mx-1 px-1 rounded bg-gray-100 dark:bg-gray-800 font-mono text-[10px]">/credits</code>
            and the homepage teaser. The plan <strong>ID</strong> is fixed once created (it lives on every user's
            <code className="mx-1 px-1 rounded bg-gray-100 dark:bg-gray-800 font-mono text-[10px]">plan</code> field) — but
            the display name, description, features, price, credits, icon and badge are all free to change.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setShowAdd((v) => !v)}
          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-green-500 hover:bg-green-600 text-white text-[11px] font-bold uppercase tracking-wider"
        >
          <Plus size={12} /> Add plan
        </button>
      </div>

      {showAdd && (
        <div className="mb-4 mt-3 p-3 rounded-lg border border-green-300 dark:border-green-800 bg-green-50 dark:bg-green-900/20 flex flex-col sm:flex-row gap-2 items-stretch sm:items-end">
          <div className="flex-1 min-w-0">
            <label className="block text-[10px] font-bold uppercase tracking-wider text-gray-600 dark:text-gray-300 mb-1">New plan ID</label>
            <input
              type="text"
              value={newIdDraft}
              onChange={(e) => setNewIdDraft(e.target.value)}
              placeholder="e.g. team, lifetime, agency"
              className="w-full px-3 py-1.5 bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-700 rounded-lg text-sm font-mono focus:outline-none focus:border-green-500"
            />
            <p className="text-[10px] text-gray-500 dark:text-gray-400 mt-1">
              Lowercase, alphanumeric, dash or underscore. This is permanent — pick carefully.
            </p>
          </div>
          <div className="flex gap-1.5">
            <button
              type="button"
              onClick={addPlan}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-green-500 hover:bg-green-600 text-white text-[11px] font-bold uppercase tracking-wider"
            >
              Create
            </button>
            <button
              type="button"
              onClick={() => { setShowAdd(false); setNewIdDraft(''); }}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-gray-200 hover:bg-gray-300 dark:bg-gray-700 dark:hover:bg-gray-600 text-gray-700 dark:text-gray-200 text-[11px] font-bold uppercase tracking-wider"
            >
              Cancel
            </button>
          </div>
        </div>
      )}

      <div className="space-y-4">
        <FreePlanCard plan={freePlan} onChange={updateFreePlan} />

        {orderedIds.length === 0 && (
          <p className="text-xs text-gray-500 dark:text-gray-400 italic px-3 py-6 text-center border border-dashed border-gray-300 dark:border-gray-700 rounded-lg">
            No payable plans yet. Click <strong>Add plan</strong> to create the first one.
          </p>
        )}

        {orderedIds.map((id) => (
          <PlanCard
            key={id}
            id={id}
            plan={prices[id]}
            onChange={(patch) => updatePlan(id, patch)}
            onRequestRemove={() => setConfirmRemoveId(id)}
          />
        ))}
      </div>

      {confirmRemoveId && (
        <ConfirmRemoveModal
          id={confirmRemoveId}
          name={prices?.[confirmRemoveId]?.name || confirmRemoveId}
          onConfirm={() => removePlan(confirmRemoveId)}
          onCancel={() => setConfirmRemoveId(null)}
        />
      )}
    </div>
  );
}

function FreePlanCard({ plan, onChange }) {
  const safe = plan || {};
  return (
    <PlanShell
      titleBadge={<span className="text-[9px] px-1.5 py-0.5 rounded font-bold bg-blue-100 dark:bg-blue-900/40 text-blue-700 dark:text-blue-300">free</span>}
      title={safe.name || 'Free'}
      subtitle="Sign-up tier — not payable. Shown on /pricing and the Landing teaser."
      iconValue={safe.icon || 'sparkles'}
      onIconChange={(icon) => onChange({ icon })}
    >
      <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
        <Field label="Display name">
          <input
            type="text"
            value={safe.name || ''}
            onChange={(e) => onChange({ name: e.target.value })}
            className="input"
          />
        </Field>
        <Field label="Credits at signup">
          <input
            type="number"
            value={Number.isFinite(safe.credits) ? safe.credits : 0}
            onChange={(e) => onChange({ credits: Number(e.target.value) || 0 })}
            className="input"
          />
        </Field>
        <Field label="Display order">
          <input
            type="number"
            value={Number.isFinite(safe.order) ? safe.order : 0}
            onChange={(e) => onChange({ order: Number(e.target.value) || 0 })}
            className="input"
          />
        </Field>
      </div>
      <Field label="Short description / tagline" hint={`${(safe.description || '').length}/200 chars`} className="mt-3">
        <input
          type="text"
          maxLength={200}
          value={safe.description || ''}
          onChange={(e) => onChange({ description: e.target.value })}
          className="input"
          placeholder="Try every feature, no card required."
        />
      </Field>
      <FeaturesEditor
        features={safe.features || []}
        onChange={(features) => onChange({ features })}
      />
      <div className="mt-3 pt-3 border-t border-gray-200 dark:border-gray-700">
        <p className="text-[10px] font-bold uppercase tracking-wider text-gray-500 dark:text-gray-400 mb-2">Credit reset</p>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          <Field label="Monthly credit reset">
            <label className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-700 cursor-pointer">
              <input type="checkbox" checked={safe.creditResetEnabled !== false} onChange={(e) => onChange({ creditResetEnabled: e.target.checked })} className="rounded" />
              <span className="text-xs">Enable monthly reset</span>
            </label>
          </Field>
          <Field label="Reset amount">
            <input
              type="number"
              min={0}
              value={Number.isFinite(safe.creditResetAmount) ? safe.creditResetAmount : 0}
              onChange={(e) => onChange({ creditResetAmount: Number(e.target.value) || 0 })}
              disabled={safe.creditResetEnabled === false}
              className="input"
            />
          </Field>
          <Field label="Reset strategy">
            <select
              value={safe.creditResetStrategy || 'set'}
              onChange={(e) => onChange({ creditResetStrategy: e.target.value })}
              disabled={safe.creditResetEnabled === false}
              className="input"
            >
              <option value="set">Set to amount</option>
              <option value="add">Add to balance</option>
            </select>
          </Field>
        </div>
      </div>
    </PlanShell>
  );
}

function PlanCard({ id, plan, onChange, onRequestRemove }) {
  const safe = plan || {};
  return (
    <PlanShell
      titleBadge={<span className="text-[9px] px-1.5 py-0.5 rounded font-bold bg-purple-100 dark:bg-purple-900/40 text-purple-700 dark:text-purple-300 font-mono">{id}</span>}
      title={safe.name || id}
      subtitle={`Payable plan. ID is permanent — referenced by every user with plan="${id}".`}
      iconValue={safe.icon || 'sparkles'}
      onIconChange={(icon) => onChange({ icon })}
      onRequestRemove={onRequestRemove}
    >
      <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
        <Field label="Display name">
          <input
            type="text"
            value={safe.name || ''}
            onChange={(e) => onChange({ name: e.target.value })}
            className="input"
          />
        </Field>
        <Field label="Price (USD)">
          <input
            type="number"
            min={0}
            value={Number.isFinite(safe.price) ? safe.price : 0}
            onChange={(e) => onChange({ price: Number(e.target.value) || 0 })}
            className="input"
          />
        </Field>
        <Field label="Credits">
          <input
            type="number"
            min={0}
            value={Number.isFinite(safe.credits) ? safe.credits : 0}
            onChange={(e) => onChange({ credits: Number(e.target.value) || 0 })}
            className="input"
          />
        </Field>
        <Field label="Display order">
          <input
            type="number"
            value={Number.isFinite(safe.order) ? safe.order : 0}
            onChange={(e) => onChange({ order: Number(e.target.value) || 0 })}
            className="input"
          />
        </Field>
      </div>
      <div className="grid grid-cols-1 md:grid-cols-3 gap-3 mt-3">
        <Field label="Billing type">
          <select
            value={safe.billingType || (safe.perMonth === false ? 'lifetime' : 'monthly')}
            onChange={(e) => {
              const v = e.target.value;
              onChange({ billingType: v, perMonth: v !== 'lifetime', billingDurationDays: v === 'lifetime' ? 0 : v === 'yearly' ? 365 : v === 'monthly' ? 30 : (safe.billingDurationDays || 30) });
            }}
            className="input"
          >
            <option value="monthly">Monthly (30 days)</option>
            <option value="yearly">Yearly (365 days)</option>
            <option value="lifetime">Lifetime (no expiry)</option>
            <option value="custom">Custom days</option>
          </select>
        </Field>
        <Field label="Duration (days)" hint="0 = lifetime">
          <input
            type="number"
            min={0}
            value={Number.isFinite(safe.billingDurationDays) ? safe.billingDurationDays : (safe.billingType === 'yearly' ? 365 : safe.billingType === 'lifetime' ? 0 : 30)}
            onChange={(e) => onChange({ billingDurationDays: Number(e.target.value) || 0 })}
            className="input"
            disabled={safe.billingType === 'lifetime' || (safe.billingType || (safe.perMonth === false ? 'lifetime' : 'monthly')) === 'lifetime'}
          />
        </Field>
        <Field label="Currency">
          <select value={safe.currency || 'USD'} onChange={(e) => onChange({ currency: e.target.value })} className="input">
            <option value="USD">USD</option>
            <option value="BDT">BDT</option>
            <option value="EUR">EUR</option>
          </select>
        </Field>
      </div>
      <div className="grid grid-cols-1 md:grid-cols-3 gap-3 mt-3">
        <Field label="Active">
          <label className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-700 cursor-pointer">
            <input type="checkbox" checked={safe.active !== false} onChange={(e) => onChange({ active: e.target.checked })} className="rounded" />
            <span className="text-xs">Active (visible on Pricing)</span>
          </label>
        </Field>
        <Field label="Custom CTA label" hint='Defaults to "Choose {name}"'>
          <input
            type="text"
            value={safe.cta || ''}
            onChange={(e) => onChange({ cta: e.target.value })}
            className="input"
            placeholder={safe.name ? `Choose ${safe.name}` : 'Choose plan'}
          />
        </Field>
        <Field label="Most popular badge">
          <label className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-700 cursor-pointer">
            <input
              type="checkbox"
              checked={!!safe.highlight}
              onChange={(e) => onChange({ highlight: e.target.checked })}
              className="rounded"
            />
            <span className="text-xs flex items-center gap-1">
              <Crown size={11} className="text-amber-500" /> Show "Most popular"
            </span>
          </label>
        </Field>
      </div>
      <Field label="Short description / tagline" hint={`${(safe.description || '').length}/200 chars`} className="mt-3">
        <input
          type="text"
          maxLength={200}
          value={safe.description || ''}
          onChange={(e) => onChange({ description: e.target.value })}
          className="input"
          placeholder="e.g. For active contributors uploading weekly."
        />
      </Field>
      <FeaturesEditor
        features={safe.features || []}
        onChange={(features) => onChange({ features })}
      />
      <div className="mt-3 pt-3 border-t border-gray-200 dark:border-gray-700">
        <p className="text-[10px] font-bold uppercase tracking-wider text-gray-500 dark:text-gray-400 mb-2">Credit reset &amp; expiry</p>
        <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
          <Field label="Monthly credit reset">
            <label className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-700 cursor-pointer">
              <input type="checkbox" checked={safe.creditResetEnabled !== false} onChange={(e) => onChange({ creditResetEnabled: e.target.checked })} className="rounded" />
              <span className="text-xs">Enable monthly reset</span>
            </label>
          </Field>
          <Field label="Reset amount">
            <input
              type="number"
              min={0}
              value={Number.isFinite(safe.creditResetAmount) ? safe.creditResetAmount : 0}
              onChange={(e) => onChange({ creditResetAmount: Number(e.target.value) || 0 })}
              disabled={safe.creditResetEnabled === false}
              className="input"
            />
          </Field>
          <Field label="Reset strategy">
            <select
              value={safe.creditResetStrategy || 'set'}
              onChange={(e) => onChange({ creditResetStrategy: e.target.value })}
              disabled={safe.creditResetEnabled === false}
              className="input"
            >
              <option value="set">Set to amount</option>
              <option value="add">Add to balance</option>
            </select>
          </Field>
          <Field label="Expiry (days)" hint="0 = never expires">
            <input
              type="number"
              min={0}
              value={Number.isFinite(safe.expiryDays) ? safe.expiryDays : 0}
              onChange={(e) => onChange({ expiryDays: Number(e.target.value) || 0 })}
              className="input"
            />
          </Field>
        </div>
        {safe.expiryDays > 0 && (
          <div className="mt-2">
            <Field label="Renewal">
              <label className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-700 cursor-pointer">
                <input type="checkbox" checked={!!safe.renewalRequired} onChange={(e) => onChange({ renewalRequired: e.target.checked })} className="rounded" />
                <span className="text-xs">Show renew button after expiry</span>
              </label>
            </Field>
          </div>
        )}
      </div>
    </PlanShell>
  );
}

function PlanShell({ titleBadge, title, subtitle, iconValue, onIconChange, onRequestRemove, children }) {
  const Icon = planIconFor(iconValue);
  return (
    <div className="rounded-lg border border-gray-200 dark:border-gray-700 bg-gray-50 dark:bg-gray-800/40 p-4">
      <div className="flex items-start justify-between gap-3 mb-3 flex-wrap">
        <div className="flex items-center gap-2 min-w-0">
          <div className="p-2 rounded-md bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-700">
            <Icon size={16} className="text-green-500" />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-1.5 flex-wrap">
              {titleBadge}
              <p className="text-sm font-bold truncate">{title}</p>
            </div>
            <p className="text-[10px] text-gray-500 dark:text-gray-400 leading-tight mt-0.5">{subtitle}</p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <Field label="Icon" className="!mb-0" hideLabel>
            <select
              value={iconValue}
              onChange={(e) => onIconChange(e.target.value)}
              className="input text-xs"
            >
              {PLAN_ICON_OPTIONS.map((opt) => (
                <option key={opt.id} value={opt.id}>{opt.label}</option>
              ))}
            </select>
          </Field>
          {onRequestRemove && (
            <button
              type="button"
              onClick={onRequestRemove}
              title="Remove plan"
              className="p-1.5 rounded-md text-red-500 hover:bg-red-50 dark:hover:bg-red-900/30 transition-colors"
            >
              <Trash2 size={14} />
            </button>
          )}
        </div>
      </div>
      {children}
      <style>{`
        .input { width: 100%; padding: 0.4rem 0.625rem; background: white; border: 1px solid rgb(229 231 235); border-radius: 0.5rem; font-size: 0.75rem; outline: none; }
        .input:focus { border-color: rgb(34 197 94); }
        .dark .input { background: rgb(17 24 39); border-color: rgb(55 65 81); color: rgb(229 231 235); }
      `}</style>
    </div>
  );
}

function Field({ label, hint, children, className, hideLabel }) {
  return (
    <div className={className || ''}>
      {!hideLabel && (
        <label className="block text-[10px] font-bold uppercase tracking-wider text-gray-500 dark:text-gray-400 mb-1">
          {label}
          {hint && <span className="ml-1 font-normal text-gray-400 normal-case">· {hint}</span>}
        </label>
      )}
      {children}
    </div>
  );
}

function FeaturesEditor({ features, onChange }) {
  const list = Array.isArray(features) ? features : [];

  function updateAt(idx, value) {
    const next = list.slice();
    next[idx] = value;
    onChange(next);
  }
  function removeAt(idx) {
    const next = list.slice();
    next.splice(idx, 1);
    onChange(next);
  }
  function addFeature() {
    onChange([...list, '']);
  }
  function moveUp(idx) {
    if (idx === 0) return;
    const next = list.slice();
    [next[idx - 1], next[idx]] = [next[idx], next[idx - 1]];
    onChange(next);
  }
  function moveDown(idx) {
    if (idx === list.length - 1) return;
    const next = list.slice();
    [next[idx], next[idx + 1]] = [next[idx + 1], next[idx]];
    onChange(next);
  }

  return (
    <div className="mt-3">
      <div className="flex items-center justify-between mb-1.5">
        <label className="block text-[10px] font-bold uppercase tracking-wider text-gray-500 dark:text-gray-400">
          Features <span className="ml-1 font-normal text-gray-400 normal-case">· bullet list shown under the price</span>
        </label>
        <button
          type="button"
          onClick={addFeature}
          className="inline-flex items-center gap-1 px-2 py-1 rounded-md bg-green-100 hover:bg-green-200 dark:bg-green-900/30 dark:hover:bg-green-900/60 text-green-700 dark:text-green-300 text-[10px] font-bold uppercase tracking-wider"
        >
          <Plus size={10} /> Add
        </button>
      </div>
      {list.length === 0 ? (
        <p className="text-[11px] text-gray-500 dark:text-gray-400 italic px-3 py-3 text-center border border-dashed border-gray-300 dark:border-gray-700 rounded-md">
          No features yet. Click <strong>Add</strong> to create the first bullet.
        </p>
      ) : (
        <div className="space-y-1.5">
          {list.map((feat, idx) => (
            <div key={idx} className="flex items-center gap-1">
              <div className="flex flex-col">
                <button
                  type="button"
                  onClick={() => moveUp(idx)}
                  disabled={idx === 0}
                  className="text-gray-400 hover:text-gray-700 dark:hover:text-gray-200 disabled:opacity-20 disabled:cursor-not-allowed text-[10px] leading-none px-1"
                  title="Move up"
                >
                  ▲
                </button>
                <button
                  type="button"
                  onClick={() => moveDown(idx)}
                  disabled={idx === list.length - 1}
                  className="text-gray-400 hover:text-gray-700 dark:hover:text-gray-200 disabled:opacity-20 disabled:cursor-not-allowed text-[10px] leading-none px-1"
                  title="Move down"
                >
                  ▼
                </button>
              </div>
              <GripVertical size={12} className="text-gray-300 dark:text-gray-600 flex-shrink-0" />
              <input
                type="text"
                value={feat}
                onChange={(e) => updateAt(idx, e.target.value)}
                placeholder="e.g. Priority generation queue"
                className="flex-1 px-2.5 py-1.5 bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-700 rounded-md text-xs focus:outline-none focus:border-green-500"
              />
              <button
                type="button"
                onClick={() => removeAt(idx)}
                title="Remove feature"
                className="p-1 rounded-md text-red-500 hover:bg-red-50 dark:hover:bg-red-900/30"
              >
                <X size={12} />
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

function ConfirmRemoveModal({ id, name, onConfirm, onCancel }) {
  return (
    <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
      <div className="bg-white dark:bg-gray-900 rounded-2xl shadow-2xl max-w-md w-full p-5">
        <h3 className="text-base font-bold mb-1.5 flex items-center gap-1.5">
          <Trash2 size={14} className="text-red-500" /> Remove plan "{name}"?
        </h3>
        <p className="text-xs text-gray-500 dark:text-gray-400 leading-relaxed mb-3">
          This deletes plan <code className="px-1 rounded bg-gray-100 dark:bg-gray-800 font-mono text-[10px]">{id}</code> from <code className="px-1 rounded bg-gray-100 dark:bg-gray-800 font-mono text-[10px]">settings.prices</code>. Users
          whose <code className="px-1 rounded bg-gray-100 dark:bg-gray-800 font-mono text-[10px]">plan</code> field
          equals <code className="px-1 rounded bg-gray-100 dark:bg-gray-800 font-mono text-[10px]">{id}</code> will still keep their existing credits, but new payments referencing this plan ID will no longer work.
        </p>
        <p className="text-[11px] text-gray-500 dark:text-gray-400 leading-relaxed mb-4">
          <strong>Tip:</strong> Press <em>Save Settings</em> after this change to persist the removal.
        </p>
        <div className="flex justify-end gap-2">
          <button
            type="button"
            onClick={onCancel}
            className="px-3 py-1.5 rounded-lg bg-gray-200 dark:bg-gray-700 text-gray-700 dark:text-gray-200 text-xs font-bold uppercase tracking-wider hover:bg-gray-300 dark:hover:bg-gray-600"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={onConfirm}
            className="px-3 py-1.5 rounded-lg bg-red-500 hover:bg-red-600 text-white text-xs font-bold uppercase tracking-wider inline-flex items-center gap-1"
          >
            <Trash2 size={11} /> Remove
          </button>
        </div>
      </div>
    </div>
  );
}

