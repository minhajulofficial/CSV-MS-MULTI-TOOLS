import React, { useMemo, useState } from 'react';
import { ArrowRight, Check, Loader2, AlertTriangle, RefreshCw, Trash2 } from 'lucide-react';
import { useToast } from '../../contexts/ToastContext';
import { ADMIN_THEMES } from './adminTheme';
import {
  DEFAULT_SETTINGS,
  getAppSettings,
  saveAppSettingsWithPricingDiff,
  migrateUserToStudent,
  migrateUserToProKeepExpiry,
  migrateUserToFreeZero,
  migrateFreeUserZeroCredits,
} from '../../services/userService';
import {
  buildMigrationPreview,
  MIGRATION_BUCKETS,
  FREE_CREDIT_CAP,
} from '../../services/planMigration';

const theme = ADMIN_THEMES.money;

// One-time pricing migration (pricing rebuild, PLAN12 §3.5–§3.6).
//
// Three ordered steps, all admin-driven:
//   1. "Apply new plans" — writes the 8 new plan definitions into
//      settings.prices (prices-only save, live immediately) and deactivates
//      every old plan id so it vanishes from all purchase paths. The old
//      PLUS definition is kept (inactive) until its users are migrated.
//   2. "Run migration" — preview first, then batched user updates:
//      PLUS → Student, expired → Free + 0 credits, other paid → Pro (expiry
//      kept), free users over 150 credits → 0. PRO users need no change
//      (the new Pro reuses the `pro` id) and are listed as such.
//   3. "Remove Plus plan" — offered once no user is left on `plus`.
//
// The run is idempotent: re-running after a completed migration finds
// nothing to do (preview shows zeros). Writes run sequentially with a
// progress counter; a per-user failure is collected and reported, never
// aborts the batch.
const NEW_PLAN_IDS = Object.keys(DEFAULT_SETTINGS.prices || {});
const RUN_BUCKETS = ['expired-to-free', 'plus-to-student', 'other-paid-to-pro', 'free-over-150'];

export default function PlanMigrationCard({
  users,
  settingsDraft,
  setSettingsDraft,
  originalPlanIds,
  onPricesSaved,
  refreshUsers,
}) {
  const toast = useToast();
  const [seeding, setSeeding] = useState(false);
  const [running, setRunning] = useState(false);
  const [confirmRun, setConfirmRun] = useState(false);
  const [confirmRemovePlus, setConfirmRemovePlus] = useState(false);
  const [removingPlus, setRemovingPlus] = useState(false);
  const [progress, setProgress] = useState(null);
  const [results, setResults] = useState(null);

  // Recomputed on every render from the users list (335 rows — cheap);
  // after a run, refreshUsers() replaces the list and the preview updates.
  const preview = buildMigrationPreview(users || []);

  const draftPrices = useMemo(() => settingsDraft?.prices || {}, [settingsDraft]);
  const seeded = useMemo(
    () => NEW_PLAN_IDS.every((id) => !!draftPrices[id]),
    [draftPrices],
  );
  const plusUsersLeft = useMemo(
    () => (users || []).filter((u) => String(u?.plan || '').toLowerCase() === 'plus').length,
    [users],
  );
  const plusDefExists = !!draftPrices.plus;

  async function savePrices(next) {
    await saveAppSettingsWithPricingDiff({ prices: next }, originalPlanIds);
    setSettingsDraft((prev) => ({ ...(prev || {}), prices: next }));
    if (typeof onPricesSaved === 'function') onPricesSaved(Object.keys(next));
  }

  async function handleSeed() {
    setSeeding(true);
    try {
      const next = { ...(draftPrices || {}) };
      // New definitions win over any same-id live definition (notably `pro`).
      for (const [id, def] of Object.entries(DEFAULT_SETTINGS.prices || {})) {
        next[id] = { ...(next[id] || {}), ...def };
      }
      // Every old plan id leaves the purchase paths at once — deactivated,
      // not deleted, so existing users on those plans still resolve until
      // the migration moves them.
      for (const id of Object.keys(next)) {
        if (!NEW_PLAN_IDS.includes(id)) next[id] = { ...next[id], active: false };
      }
      await savePrices(next);
      toast.success('New plans applied — old plans deactivated.');
    } catch {
      toast.error('Failed to apply new plans.');
    }
    setSeeding(false);
  }

  async function handleRun() {
    if (!confirmRun) {
      setConfirmRun(true);
      return;
    }
    setConfirmRun(false);
    // Live guard: the Student definition must exist in the SAVED settings,
    // not just in the draft — setUserPlan reads live settings.
    try {
      const live = await getAppSettings();
      if (!live?.prices?.student) {
        toast.error('Student plan is not saved yet — apply the new plans first.');
        return;
      }
    } catch {
      toast.error('Could not read live settings. Try again.');
      return;
    }
    const tasks = [];
    for (const bucket of RUN_BUCKETS) {
      for (const u of preview.buckets[bucket].users) tasks.push({ bucket, user: u });
    }
    if (!tasks.length) {
      toast.info('Nothing to migrate.');
      return;
    }
    setRunning(true);
    setResults(null);
    setProgress({ done: 0, total: tasks.length });
    let succeeded = 0;
    const failed = [];
    for (const task of tasks) {
      try {
        if (task.bucket === 'expired-to-free') await migrateUserToFreeZero(task.user.uid);
        else if (task.bucket === 'plus-to-student') await migrateUserToStudent(task.user.uid);
        else if (task.bucket === 'other-paid-to-pro') await migrateUserToProKeepExpiry(task.user.uid);
        else if (task.bucket === 'free-over-150') await migrateFreeUserZeroCredits(task.user.uid);
        succeeded += 1;
      } catch (err) {
        failed.push({ email: task.user.email || task.user.uid, error: err?.message || 'Failed' });
      }
      setProgress((p) => (p ? { ...p, done: p.done + 1 } : p));
    }
    setRunning(false);
    setProgress(null);
    setResults({ succeeded, failed });
    if (failed.length === 0) toast.success(`Migration complete — ${succeeded} users updated.`);
    else toast.error(`Migration finished with ${failed.length} failure(s) — ${succeeded} updated.`);
    if (typeof refreshUsers === 'function') await refreshUsers();
  }

  async function handleRemovePlus() {
    if (!confirmRemovePlus) {
      setConfirmRemovePlus(true);
      return;
    }
    setConfirmRemovePlus(false);
    setRemovingPlus(true);
    try {
      const next = { ...(draftPrices || {}) };
      delete next.plus;
      await savePrices(next);
      toast.success('Plus plan removed.');
    } catch {
      toast.error('Failed to remove the Plus plan.');
    }
    setRemovingPlus(false);
  }

  return (
    <div className={`${theme.cardStrong} p-5`}>
      <div className="flex items-start justify-between gap-3 mb-2 flex-wrap">
        <div>
          <h2 className={theme.headerTitle}>2026 plan migration</h2>
          <p className="text-xs text-[#64748B] dark:text-gray-400 max-w-2xl leading-relaxed">
            One-time move to the new BDT plans. Step 1 applies the 8 new plan definitions and
            deactivates every old plan (PRO is redefined in place; Lifetime / PLUS is kept
            inactive until its users move). Step 2 migrates users — preview first, then run.
            Re-running after a completed migration finds nothing to do.
          </p>
        </div>
      </div>

      {/* Step 1 — seed */}
      <div className={`mt-3 p-4 ${theme.inner}`}>
        <div className="flex items-center justify-between gap-3 flex-wrap">
          <div>
            <p className="text-sm font-bold text-[#0B1F14] dark:text-gray-100">Step 1 — Apply new plans</p>
            <p className="text-[11px] text-[#64748B] dark:text-gray-400 mt-0.5">
              {seeded
                ? 'All 8 new plans are in the settings (Starter, Pro, Growth, Scale 6/12/18/24, Student).'
                : `Missing ${NEW_PLAN_IDS.filter((id) => !draftPrices[id]).join(', ') || 'new plans'} — apply to write them to the live settings now.`}
            </p>
          </div>
          <button
            type="button"
            onClick={handleSeed}
            disabled={seeding}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[12px] ${theme.primaryBtn} text-[11px] font-bold uppercase tracking-wider disabled:opacity-40`}
          >
            {seeding ? <Loader2 size={12} className="animate-spin" /> : <Check size={12} />}
            {seeded ? 'Re-apply new plans' : 'Apply new plans'}
          </button>
        </div>
      </div>

      {/* Step 2 — preview + run */}
      <div className={`mt-3 p-4 ${theme.inner}`}>
        <div className="flex items-center justify-between gap-3 flex-wrap">
          <div>
            <p className="text-sm font-bold text-[#0B1F14] dark:text-gray-100">Step 2 — Migrate users</p>
            <p className="text-[11px] text-[#64748B] dark:text-gray-400 mt-0.5">
              Preview from {preview.total} users · {preview.actionable} need a change.
              Free users over {FREE_CREDIT_CAP} credits go to 0 ({FREE_CREDIT_CAP} = 50 signup + 100 quest bonus).
            </p>
          </div>
          <button
            type="button"
            onClick={handleRun}
            disabled={running || !seeded || preview.actionable === 0}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[12px] ${confirmRun ? 'bg-[#DC2626] hover:bg-[#B91C1C] text-white' : theme.primaryBtn} text-[11px] font-bold uppercase tracking-wider disabled:opacity-40`}
          >
            {running ? <Loader2 size={12} className="animate-spin" /> : <ArrowRight size={12} />}
            {running
              ? `Migrating… ${progress ? `${progress.done}/${progress.total}` : ''}`
              : confirmRun
                ? 'Click again to confirm'
                : preview.actionable === 0
                  ? 'Nothing to migrate'
                  : `Run migration (${preview.actionable})`}
          </button>
        </div>
        {!seeded && (
          <p className="mt-2 text-[11px] text-amber-600 dark:text-amber-400 flex items-center gap-1">
            <AlertTriangle size={11} /> Apply the new plans first — the migration needs the Student definition saved.
          </p>
        )}
        <div className="mt-3 space-y-1.5">
          {Object.keys(MIGRATION_BUCKETS).map((id) => (
            <div key={id} className="flex items-center justify-between gap-3 text-xs">
              <span className="text-[#0B1F14] dark:text-gray-100">{MIGRATION_BUCKETS[id].label}</span>
              <span className="font-mono font-bold text-[#0B1F14] dark:text-gray-100 tabular-nums">
                {preview.buckets[id].count}
              </span>
            </div>
          ))}
        </div>
        {preview.buckets['plus-to-student'].users.length > 0 && (
          <details className="mt-3 text-[11px] text-[#64748B] dark:text-gray-400">
            <summary className="cursor-pointer font-bold text-[#0B1F14] dark:text-gray-100">
              PLUS users moving to Student ({preview.buckets['plus-to-student'].users.length})
            </summary>
            <ul className="mt-1.5 space-y-0.5 max-h-32 overflow-y-auto">
              {preview.buckets['plus-to-student'].users.slice(0, 50).map((u) => (
                <li key={u.uid} className="font-mono truncate">{u.email || u.uid} · {u.credits} credits</li>
              ))}
              {preview.buckets['plus-to-student'].users.length > 50 && (
                <li>…and {preview.buckets['plus-to-student'].users.length - 50} more</li>
              )}
            </ul>
          </details>
        )}
        {results && (
          <div className="mt-3 text-xs">
            <p className="font-bold text-[#0B1F14] dark:text-gray-100">
              {results.succeeded} updated{results.failed.length > 0 && ` · ${results.failed.length} failed`}
            </p>
            {results.failed.length > 0 && (
              <ul className="mt-1.5 space-y-0.5 text-[#DC2626] max-h-32 overflow-y-auto">
                {results.failed.map((f) => (
                  <li key={f.email} className="font-mono truncate">{f.email} — {f.error}</li>
                ))}
              </ul>
            )}
          </div>
        )}
      </div>

      {/* Step 3 — remove Plus once empty */}
      {plusDefExists && (
        <div className={`mt-3 p-4 ${theme.inner}`}>
          <div className="flex items-center justify-between gap-3 flex-wrap">
            <div>
              <p className="text-sm font-bold text-[#0B1F14] dark:text-gray-100">Step 3 — Remove the Plus plan</p>
              <p className="text-[11px] text-[#64748B] dark:text-gray-400 mt-0.5">
                {plusUsersLeft > 0
                  ? `${plusUsersLeft} user(s) still on PLUS — migrate them first.`
                  : 'No user is left on PLUS — the definition can be deleted.'}
              </p>
            </div>
            <button
              type="button"
              onClick={handleRemovePlus}
              disabled={removingPlus || plusUsersLeft > 0}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[12px] ${confirmRemovePlus ? 'bg-[#DC2626] hover:bg-[#B91C1C] text-white' : 'bg-[#F1F5F2] hover:bg-[#E6EBE8] dark:bg-white/5 dark:hover:bg-white/10 text-[#0B1F14] dark:text-gray-100'} text-[11px] font-bold uppercase tracking-wider disabled:opacity-40`}
            >
              {removingPlus ? <Loader2 size={12} className="animate-spin" /> : <Trash2 size={12} />}
              {confirmRemovePlus ? 'Click again to confirm' : 'Remove Plus plan'}
            </button>
          </div>
        </div>
      )}

      <p className="mt-3 text-[11px] text-[#64748B] dark:text-gray-400 leading-relaxed flex items-start gap-1.5">
        <RefreshCw size={11} className="shrink-0 mt-0.5" />
        <span>
          Notes: PRO users keep their current expiry (the new Pro reuses the <code className="px-1 py-0.5 rounded bg-[#052E22] text-[#A7F3C7] font-mono text-[10px]">pro</code> id).
          PLUS users keep their balance at migration — the Student monthly reset normalises it to 5,000 at the next
          month boundary (below 5,000 they are topped up immediately). Expired users go to Free with 0 credits.
        </span>
      </p>
    </div>
  );
}
