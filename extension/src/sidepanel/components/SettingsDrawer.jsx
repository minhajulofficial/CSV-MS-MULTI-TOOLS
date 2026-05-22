import React, { useState } from 'react';
import {
  X, Trash2, Globe, ExternalLink, CheckCircle2, AlertTriangle, LogOut, Coins, BadgeCheck, KeyRound,
} from 'lucide-react';
import { PROVIDERS, maskKey } from '../../lib/providers.js';
import { setSettings, clearUserDoc } from '../../lib/storage.js';
import { signOutNative } from '../../lib/native-auth.js';
import RangeSlider from './RangeSlider.jsx';

/**
 * Side-panel Settings. Keys are NOT editable here — they're managed on
 * https://csvtree.pro.bd and mirrored into the extension by the site
 * bridge. This drawer only surfaces which providers currently have a
 * synced key, plus the same prompt-tuning knobs the site exposes
 * (length, style hints, negatives, capture-mode toggles).
 */
export default function SettingsDrawer({
  settings,
  keys,
  keysMeta = {},
  promptCount,
  onClose,
  onClearAll,
  userDoc,
}) {
  const updateSetting = (patch) => setSettings(patch);

  const syncedProviders = PROVIDERS.filter((p) => keys[p.id]);
  const hasAnySynced = syncedProviders.length > 0;
  const nativeSync = Object.values(keysMeta).some((m) => m?.source === 'native');
  const syncHeadline = nativeSync
    ? 'Synced from your CSV Tree account'
    : 'Synced from csvtree.pro.bd';

  // Restrict the active-provider dropdown to providers that actually
  // have a key. Falling through to the full list would let the user
  // pick a provider that's guaranteed to fail.
  const dropdownProviders = hasAnySynced ? syncedProviders : PROVIDERS;
  const activeIsSynced = !!keys[settings.activeProvider];

  return (
    <div className="fixed inset-0 z-50 flex flex-col bg-zinc-950">
      <header className="flex items-center justify-between border-b border-zinc-800/80 px-3 py-2.5">
        <h2 className="text-sm font-semibold text-zinc-100">Settings</h2>
        <button type="button" onClick={onClose} className="btn-ghost" aria-label="Close">
          <X size={15} />
        </button>
      </header>

      <div className="flex-1 overflow-y-auto px-3 py-4 space-y-6">
        {/* Account */}
        <AccountSection userDoc={userDoc} />

        {/* Synced from site / native account */}
        <section>
          <h3 className="field-label mb-2 flex items-center gap-1.5">
            {nativeSync ? <KeyRound size={12} /> : <Globe size={12} />}
            {syncHeadline}
          </h3>
          {hasAnySynced ? (
            <ul className="space-y-2">
              {syncedProviders.map((p) => (
                <li
                  key={p.id}
                  className="flex items-center justify-between gap-2 rounded-md border border-zinc-800/80 bg-zinc-900/40 p-2.5"
                >
                  <div className="min-w-0">
                    <div className="text-xs font-medium text-zinc-100 flex items-center gap-1.5">
                      <CheckCircle2 size={11} className="text-emerald-400" />
                      {p.name}
                    </div>
                    <code className="text-[10px] text-zinc-500 font-mono">{maskKey(keys[p.id])}</code>
                  </div>
                  <span className="text-[9px] uppercase tracking-wide text-emerald-300">
                    Synced
                  </span>
                </li>
              ))}
            </ul>
          ) : (
            <div className="rounded-md border border-amber-500/30 bg-amber-500/5 p-3 text-[11px] text-amber-200">
              <div className="flex items-center gap-1.5 font-medium mb-1">
                <AlertTriangle size={12} />
                No keys synced yet
              </div>
              <p className="text-amber-200/80 leading-relaxed">
                Sign in on the site and save at least one API key. The
                extension will pick it up automatically.
              </p>
            </div>
          )}

          <a
            href="https://csvtree.pro.bd/?mode=img2prompt&utm_source=extension"
            target="_blank"
            rel="noreferrer"
            className="btn-primary w-full justify-center mt-3 text-xs"
          >
            Manage keys on csvtree.pro.bd
            <ExternalLink size={12} />
          </a>
        </section>

        {/* Active provider */}
        <section>
          <h3 className="field-label mb-2">Active provider</h3>
          <select
            value={settings.activeProvider}
            onChange={(e) => updateSetting({ activeProvider: e.target.value })}
            className="field-input"
          >
            {dropdownProviders.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name} — {p.model}
                {keys[p.id] ? '' : '  (no key)'}
              </option>
            ))}
          </select>
          <p className="mt-1.5 text-[11px] text-zinc-500">
            {PROVIDERS.find((p) => p.id === settings.activeProvider)?.description}
          </p>
          {!activeIsSynced && hasAnySynced && (
            <p className="mt-1.5 text-[11px] text-amber-300">
              Selected provider has no synced key. Pick one with the
              green check, or add this provider's key on the site.
            </p>
          )}
        </section>

        {/* Prompt length — matches the site's RangeSlider (50–1500, step 25). */}
        <section>
          <RangeSlider
            label="Prompt length"
            min={50}
            max={1500}
            step={25}
            gap={50}
            valueMin={settings.promptMin}
            valueMax={settings.promptMax}
            onChangeMin={(v) => updateSetting({ promptMin: v })}
            onChangeMax={(v) => updateSetting({ promptMax: v })}
            suffix="chars"
            hint="Output is guaranteed to fall in this range — short responses are re-prompted, long ones are truncated. Same control as the site's Image-to-Prompt tool."
          />
        </section>

        {/* Capture behaviour */}
        <section>
          <h3 className="field-label mb-2">Capture behaviour</h3>
          <div className="space-y-2">
            <Toggle
              label="One-click capture mode"
              hint="When on, clicking any image on any tab adds it to the prompt list. Same as the Start Capture pill at the top."
              value={settings.captureMode}
              onChange={(v) => updateSetting({ captureMode: v })}
            />
            <Toggle
              label="Show wand button on hover (legacy)"
              hint="Floating ✦ wand appears on each image. Useful if one-click capture is too aggressive."
              value={settings.hoverOverlayEnabled}
              onChange={(v) => updateSetting({ hoverOverlayEnabled: v })}
            />
          </div>
        </section>

        {/* Style hints */}
        <section>
          <h3 className="field-label mb-2">Style hints</h3>
          <div className="space-y-2">
            <Toggle
              label="White background"
              hint="Hint the model the scene is on a clean white background."
              value={settings.whiteBackground}
              onChange={(v) => updateSetting({ whiteBackground: v })}
            />
            <Toggle
              label="Include camera parameters"
              hint="Ask for lens, aperture and shutter speed when relevant."
              value={settings.cameraParameters}
              onChange={(v) => updateSetting({ cameraParameters: v })}
            />
          </div>
        </section>

        {/* Negative words */}
        <section>
          <h3 className="field-label mb-2">Negative words</h3>
          <input
            type="text"
            value={settings.negativePromptWords}
            onChange={(e) => updateSetting({ negativePromptWords: e.target.value })}
            placeholder="comma, separated, words to avoid"
            className="field-input"
          />
        </section>

        {/* Danger zone */}
        <section>
          <h3 className="field-label mb-2 text-rose-400">Danger zone</h3>
          <button
            type="button"
            onClick={() => {
              if (confirm(`Delete all ${promptCount} collected prompt(s)? This cannot be undone.`)) {
                onClearAll();
              }
            }}
            disabled={promptCount === 0}
            className="btn-danger w-full justify-center border border-rose-500/30"
          >
            <Trash2 size={13} />
            Clear all collected prompts
          </button>
        </section>
      </div>
    </div>
  );
}

function AccountSection({ userDoc }) {
  const [photoErrored, setPhotoErrored] = useState(false);
  const [signingOut, setSigningOut] = useState(false);
  if (!userDoc) {
    return (
      <section>
        <h3 className="field-label mb-2">Account</h3>
        <div className="rounded-md border border-zinc-800/80 bg-zinc-900/40 p-3 text-[11px] text-zinc-400">
          <p className="mb-2">No CSV Tree account signed in.</p>
          <a
            href="https://csvtree.pro.bd/?signin=1&utm_source=extension"
            target="_blank"
            rel="noreferrer"
            className="btn-primary w-full justify-center text-xs"
          >
            Open csvtree.pro.bd to sign in
            <ExternalLink size={12} />
          </a>
        </div>
      </section>
    );
  }

  const isPremium = userDoc.plan && userDoc.plan !== 'free';
  const credits = Number(userDoc.credits) || 0;
  const lowCredits = credits <= 5;
  const initials = ((userDoc.displayName || userDoc.email || '?').match(/[a-zA-Z0-9]/g) || ['?'])
    .slice(0, 2)
    .join('')
    .toUpperCase();
  const showPhoto = !!userDoc.photoURL && !photoErrored;

  const handleSignOut = async () => {
    if (signingOut) return;
    setSigningOut(true);
    try {
      // Tear down the native Firebase session first — the
      // attachNativeSync onAuthStateChanged listener will clear
      // chrome.storage.local.authMode + drop native-sourced keys.
      await signOutNative();
    } catch {
      // Even if signOutNative throws (e.g. Firebase user already
      // gone), continue clearing the local mirror so the UI snaps to
      // the signed-out hero.
    }
    // Optimistically clear the local mirror so the side panel snaps
    // to the signed-out hero. The site bridge may overwrite this if
    // the user is still signed in on a csvtree.pro.bd tab — that's
    // intentional, the bridge becomes the authority again.
    await clearUserDoc();
    setSigningOut(false);
  };

  return (
    <section>
      <h3 className="field-label mb-2">Account</h3>
      <div className="rounded-lg border border-zinc-800/80 bg-zinc-900/40 p-3 space-y-3">
        <div className="flex items-center gap-3">
          <span className="flex h-10 w-10 items-center justify-center overflow-hidden rounded-full bg-gradient-to-br from-amber-400 to-orange-600 text-zinc-900 text-sm font-bold">
            {showPhoto ? (
              <img
                src={userDoc.photoURL}
                alt=""
                referrerPolicy="no-referrer"
                onError={() => setPhotoErrored(true)}
                className="h-full w-full object-cover"
              />
            ) : initials}
          </span>
          <div className="min-w-0 flex-1">
            <div className="text-sm font-semibold text-zinc-100 truncate">
              {userDoc.displayName || userDoc.email || 'Account'}
            </div>
            <div className="text-[11px] text-zinc-500 truncate">{userDoc.email}</div>
          </div>
          <span
            className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase ${
              isPremium
                ? 'bg-amber-500/20 text-amber-200'
                : 'bg-zinc-800 text-zinc-400'
            }`}
          >
            <BadgeCheck size={10} /> {isPremium ? userDoc.plan : 'Free'}
          </span>
        </div>

        <div className="grid grid-cols-3 gap-2 text-center">
          <Stat label="Credits" value={credits} highlight={lowCredits ? 'rose' : 'emerald'} icon={<Coins size={11} />} />
          <Stat label="Lifetime" value={Number(userDoc.creditsLifetime) || 0} />
          <Stat label="Generations" value={Number(userDoc.generations) || 0} />
        </div>

        <div className="flex gap-2">
          <a
            href="https://csvtree.pro.bd/credits?utm_source=extension"
            target="_blank"
            rel="noreferrer"
            className="btn-primary flex-1 justify-center text-xs"
          >
            Buy credits <ExternalLink size={11} />
          </a>
          <button
            type="button"
            onClick={handleSignOut}
            disabled={signingOut}
            className="btn-ghost text-xs gap-1.5 disabled:opacity-50"
            title="Sign out from this extension"
          >
            <LogOut size={12} /> {signingOut ? 'Signing out…' : 'Sign out'}
          </button>
        </div>
        {lowCredits && (
          <p className="text-[10px] text-rose-300 leading-snug">
            Running low on credits &mdash; the next {credits} prompt{credits === 1 ? '' : 's'} will work, then
            new captures will fail until you top up.
          </p>
        )}
      </div>
    </section>
  );
}

function Stat({ label, value, highlight, icon }) {
  const tone = highlight === 'rose'
    ? 'text-rose-300'
    : highlight === 'emerald'
      ? 'text-emerald-300'
      : 'text-zinc-100';
  return (
    <div className="rounded-md border border-zinc-800/80 bg-zinc-950/60 py-1.5">
      <div className={`text-sm font-semibold tabular-nums flex items-center justify-center gap-1 ${tone}`}>
        {icon} {value}
      </div>
      <div className="text-[9px] uppercase tracking-wider text-zinc-500 mt-0.5">{label}</div>
    </div>
  );
}

function Toggle({ label, hint, value, onChange }) {
  return (
    <label className="flex items-start gap-2.5 cursor-pointer rounded-md p-2 -mx-2 hover:bg-zinc-900/40">
      <input
        type="checkbox"
        checked={!!value}
        onChange={(e) => onChange(e.target.checked)}
        className="mt-0.5 h-3.5 w-3.5 rounded border-zinc-600 bg-zinc-900 text-orange-500 focus:ring-orange-500"
      />
      <span className="min-w-0">
        <span className="block text-xs font-medium text-zinc-200">{label}</span>
        {hint && <span className="block text-[11px] text-zinc-500 mt-0.5 leading-snug">{hint}</span>}
      </span>
    </label>
  );
}
