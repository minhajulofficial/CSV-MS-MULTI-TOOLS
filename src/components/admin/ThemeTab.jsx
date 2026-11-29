// Admin → Theme tab (redesign round 1, 2026-11-28).
//
// Edits the site theme in the shared settings draft (same draft object
// the Tools tab uses, so there is one source of truth): preset, custom
// colours, branding and tool on/off switches. Nothing is persisted until
// the admin clicks Save — the live preview below recolours instantly from
// the DRAFT tokens only, never from documentElement, so unsaved changes
// cannot leak onto the live site.
//
// The Metadata Generator keeps its current layout — only its colours
// follow the theme (see Sidebar.jsx); the workbench itself is untouched.

import React, { useMemo } from 'react';
import {
  Palette, Save, Loader2, RotateCcw, Check,
} from 'lucide-react';
import {
  THEME_PRESETS,
  CUSTOM_COLOUR_TOKENS,
  DEFAULT_SITE_THEME,
  resolveSiteTheme,
  themeCssVars,
} from '../../services/siteTheme.js';
import { DEFAULT_TOOLS, TOOL_KEYS } from '../../services/userService';
import { ADMIN_DISABLED_BTN } from './adminTheme';
import AdminSectionHeader from './AdminSectionHeader';

const CUSTOM_LABELS = {
  primary: 'Primary',
  primaryDark: 'Primary dark',
  primaryLight: 'Primary light',
  shell: 'Sidebar',
  tint: 'Soft tint',
};

// <input type="color"> needs a 6-digit hex; expand #rgb and fall back to
// the preset value for anything that is not a hex at all.
function toSixHex(value, fallback) {
  if (typeof value === 'string') {
    const v = value.trim();
    if (/^#[0-9a-fA-F]{6}$/.test(v)) return v;
    const short = /^#([0-9a-fA-F])([0-9a-fA-F])([0-9a-fA-F])$/.exec(v);
    if (short) return `#${short[1]}${short[1]}${short[2]}${short[2]}${short[3]}${short[3]}`;
  }
  return fallback;
}

export default function ThemeTab({ settingsDraft, setSettingsDraft, onSave, saving, theme }) {
  const draftTheme = settingsDraft.theme || DEFAULT_SITE_THEME;
  const resolved = useMemo(() => resolveSiteTheme(draftTheme), [draftTheme]);
  const previewVars = useMemo(() => themeCssVars(resolved.tokens), [resolved]);
  const brand = settingsDraft.brand || {};

  function patchTheme(patch) {
    setSettingsDraft((prev) => ({
      ...prev,
      theme: { ...(prev.theme || DEFAULT_SITE_THEME), ...patch },
    }));
  }

  function patchCustom(token, value) {
    setSettingsDraft((prev) => {
      const prevTheme = prev.theme || DEFAULT_SITE_THEME;
      return {
        ...prev,
        theme: { ...prevTheme, custom: { ...(prevTheme.custom || {}), [token]: value } },
      };
    });
  }

  function patchBrand(field, value) {
    setSettingsDraft((prev) => ({ ...prev, brand: { ...(prev.brand || {}), [field]: value } }));
  }

  function patchToolEnabled(key, enabled) {
    setSettingsDraft((prev) => ({
      ...prev,
      tools: {
        ...(prev.tools || {}),
        [key]: { ...((prev.tools || {})[key] || {}), enabled },
      },
    }));
  }

  const hasCustom = Object.keys(draftTheme.custom || {}).length > 0;
  // Round-3 guard: when a custom Sidebar colour would have made the
  // preset text unreadable, resolveSiteTheme() flips the sidebar text
  // automatically — say so, so the admin is not surprised by the change.
  const shellTextDerived = Boolean(
    resolved.derived && (resolved.derived.shellText || resolved.derived.shellTextMuted),
  );

  return (
    <div className="space-y-4">
      <div className={theme.card + ' p-5'}>
        <AdminSectionHeader
          theme={theme}
          icon={Palette}
          title="Theme"
          tagline="Site colours, presets, branding and tool visibility. Applies site-wide when you save — the Metadata Generator keeps its current layout, only its colours follow the theme."
        />

        {/* ── Presets ── */}
        <h3 className="text-xs font-bold uppercase tracking-wider text-[#64748B] dark:text-gray-400 mt-4 mb-2">Theme presets</h3>
        <div className="grid grid-cols-2 md:grid-cols-3 gap-3">
          {THEME_PRESETS.map((preset) => {
            const selected = resolved.presetId === preset.id && !hasCustom;
            const t = preset.tokens;
            return (
              <button
                key={preset.id}
                type="button"
                onClick={() => patchTheme({ preset: preset.id, custom: {} })}
                className={`text-left rounded-[14px] border p-3 transition-all ${selected ? '' : 'border-[#E6EBE8] dark:border-[#1E3327] hover:border-[#94A3B8] dark:hover:border-gray-600'}`}
                style={selected ? { borderColor: t.primary, boxShadow: `0 0 0 2px ${t.ring}` } : undefined}
              >
                <span className="flex items-center gap-1.5 mb-2">
                  <span className="w-5 h-5 rounded-full border border-black/10" style={{ backgroundColor: t.primary }} />
                  <span className="w-5 h-5 rounded-full border border-black/10" style={{ backgroundColor: t.primaryDark }} />
                  <span className="w-5 h-5 rounded-full border border-black/10" style={{ backgroundColor: t.shell }} />
                  <span className="w-5 h-5 rounded-full border border-black/10" style={{ backgroundColor: t.tint }} />
                  {selected && <Check size={14} className="ml-auto" style={{ color: t.primary }} />}
                </span>
                <span className="block text-sm font-bold text-[#0B1F14] dark:text-white">{preset.label}</span>
                <span className="block text-[11px] text-[#64748B] dark:text-gray-400">{preset.tagline}</span>
              </button>
            );
          })}
        </div>
        <p className="text-[11px] text-[#64748B] dark:text-gray-400 mt-2">
          Emerald is the live site&apos;s own theme colour. Picking a preset clears any custom colours below.
        </p>

        {/* ── Custom colours ── */}
        <h3 className="text-xs font-bold uppercase tracking-wider text-[#64748B] dark:text-gray-400 mt-5 mb-2">Custom colours</h3>
        <div className="grid sm:grid-cols-2 md:grid-cols-3 gap-3">
          {CUSTOM_COLOUR_TOKENS.map((token) => {
            const preset = THEME_PRESETS.find((p) => p.id === resolved.presetId) || THEME_PRESETS[0];
            const hex = toSixHex(resolved.tokens[token], preset.tokens[token]);
            return (
              <label key={token} className="block">
                <span className="block text-[11px] font-bold uppercase tracking-wider text-[#64748B] dark:text-gray-400 mb-1">
                  {CUSTOM_LABELS[token] || token}
                </span>
                <span className={`flex items-center gap-2 ${theme.input} px-2 py-1.5`}>
                  <input
                    type="color"
                    value={hex}
                    onChange={(e) => patchCustom(token, e.target.value)}
                    className="w-8 h-8 rounded-lg cursor-pointer bg-transparent shrink-0"
                    aria-label={`${CUSTOM_LABELS[token] || token} colour`}
                  />
                  <input
                    type="text"
                    value={(draftTheme.custom || {})[token] || ''}
                    placeholder={preset.tokens[token]}
                    onChange={(e) => patchCustom(token, e.target.value)}
                    className="w-full bg-transparent text-sm focus:outline-none uppercase"
                    aria-label={`${CUSTOM_LABELS[token] || token} hex value`}
                  />
                </span>
              </label>
            );
          })}
        </div>
        {shellTextDerived && (
          <p className="text-[11px] font-semibold text-[#64748B] dark:text-gray-400 mt-2">
            Sidebar text derived automatically — your custom Sidebar colour would have made the preset text unreadable, so the text flipped to stay readable. Picking a preset clears it.
          </p>
        )}
        {hasCustom && (
          <button
            type="button"
            onClick={() => patchTheme({ custom: {} })}
            className="mt-2 inline-flex items-center gap-1.5 text-[11px] font-bold text-[#64748B] dark:text-gray-400 hover:text-[#0B1F14] dark:hover:text-white transition-colors"
          >
            <RotateCcw size={12} /> Reset custom colours to the preset
          </button>
        )}

        {/* ── Live preview (draft tokens only) ── */}
        <h3 className="text-xs font-bold uppercase tracking-wider text-[#64748B] dark:text-gray-400 mt-5 mb-2">Live preview — unsaved draft</h3>
        <div className="rounded-[14px] border border-[#E6EBE8] dark:border-[#1E3327] overflow-hidden" style={previewVars}>
          <div className="flex h-36">
            <div className="w-28 shrink-0 flex flex-col gap-1.5 p-2.5" style={{ backgroundColor: 'var(--th-shell)' }}>
              <span className="text-[10px] font-bold uppercase tracking-widest" style={{ color: 'var(--th-shell-text-muted)' }}>Menu</span>
              <span className="px-2 py-1.5 rounded-lg text-[11px] font-semibold text-white" style={{ backgroundColor: 'var(--th-primary)' }}>Generator</span>
              <span className="px-2 py-1.5 rounded-lg text-[11px] font-semibold" style={{ color: 'var(--th-shell-text-muted)' }}>BG Remover</span>
              <span className="px-2 py-1.5 rounded-lg text-[11px] font-semibold" style={{ color: 'var(--th-shell-text-muted)' }}>Upscaler</span>
            </div>
            <div className="flex-1 flex flex-col bg-white dark:bg-[#101F17]">
              <div className="h-9 flex items-center gap-2 px-3 border-b border-gray-100 dark:border-[#1E3327]">
                <span className="w-24 h-5 rounded-full bg-gray-100 dark:bg-gray-800 flex items-center px-2 text-[10px] text-gray-400">Search tools…</span>
                <span className="ml-auto px-2 py-1 rounded-full text-[10px] font-bold text-white" style={{ backgroundColor: 'var(--th-primary)' }}>5,000 credits</span>
              </div>
              <div className="flex-1 p-3 flex items-center gap-2">
                <span className="px-3 py-1.5 rounded-lg text-[11px] font-bold text-white" style={{ backgroundColor: 'var(--th-primary)' }}>Generate</span>
                <span className="px-3 py-1.5 rounded-lg text-[11px] font-semibold" style={{ backgroundColor: 'var(--th-tint)', color: 'var(--th-primary-dark)' }}>Preset card</span>
              </div>
            </div>
          </div>
        </div>

        {/* ── Branding ── */}
        <h3 className="text-xs font-bold uppercase tracking-wider text-[#64748B] dark:text-gray-400 mt-5 mb-2">Branding</h3>
        <div className="grid sm:grid-cols-2 gap-3">
          <label className="block">
            <span className="block text-[11px] font-bold uppercase tracking-wider text-[#64748B] dark:text-gray-400 mb-1">Site name</span>
            <input
              type="text"
              value={brand.name || ''}
              onChange={(e) => patchBrand('name', e.target.value)}
              placeholder="CSV Tree"
              className={`w-full px-3 py-2 ${theme.input} text-sm focus:outline-none`}
            />
          </label>
          <label className="block">
            <span className="block text-[11px] font-bold uppercase tracking-wider text-[#64748B] dark:text-gray-400 mb-1">Tagline</span>
            <input
              type="text"
              value={brand.tagline || ''}
              onChange={(e) => patchBrand('tagline', e.target.value)}
              placeholder="AI Metadata Generator"
              className={`w-full px-3 py-2 ${theme.input} text-sm focus:outline-none`}
            />
          </label>
        </div>

        {/* ── Tool on/off ── */}
        <h3 className="text-xs font-bold uppercase tracking-wider text-[#64748B] dark:text-gray-400 mt-5 mb-2">Tools on / off</h3>
        <p className="text-[11px] text-[#64748B] dark:text-gray-400 mb-2">
          Same switches as the Tools tab — one shared setting, edited here for convenience. Off tools hide from non-admin users.
        </p>
        <div className="grid sm:grid-cols-2 gap-2">
          {TOOL_KEYS.map((key) => {
            const cfg = (settingsDraft.tools || {})[key] || {};
            const enabled = cfg.enabled !== false;
            const label = (DEFAULT_TOOLS[key] && DEFAULT_TOOLS[key].label) || key;
            return (
              <div key={key} className={`flex items-center justify-between px-3 py-2 ${theme.inner}`}>
                <span className="text-xs font-semibold text-[#0B1F14] dark:text-gray-100">{label}</span>
                <button
                  type="button"
                  onClick={() => patchToolEnabled(key, !enabled)}
                  title={enabled ? 'Turn tool off (hides it from non-admin users)' : 'Turn tool back on'}
                  className={`w-10 h-5 rounded-full flex items-center transition-colors ${enabled ? `${theme.toggleOn} justify-end` : 'bg-[#DDE6DF] dark:bg-gray-700 justify-start'}`}
                >
                  <div className="w-4 h-4 rounded-full bg-white shadow-sm mx-0.5" />
                </button>
              </div>
            );
          })}
        </div>

        <div className="flex justify-end mt-5">
          <button
            type="button"
            onClick={onSave}
            disabled={saving}
            className={`inline-flex items-center gap-1.5 px-5 py-2.5 rounded-xl ${theme.primaryBtn} text-white text-xs font-bold uppercase tracking-wider transition-all ${ADMIN_DISABLED_BTN}`}
          >
            {saving ? <Loader2 size={14} className="animate-spin" /> : <Save size={14} />}
            {saving ? 'Saving…' : 'Save theme'}
          </button>
        </div>
      </div>
    </div>
  );
}
