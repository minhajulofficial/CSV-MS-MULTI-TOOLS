import React from 'react';
import { Sliders, Type, Image as ImageIcon, Sparkles, Camera, Sun, Key, Brain } from 'lucide-react';
import { getProvider, getSelectedProvider } from '../services/aiApi';
import { AI_DISCLOSURE, DREAMSTIME_LIMITS } from '../services/dreamstimeRules';
import { PLATFORM_RULES, platformKeywordsMax } from '../services/platformRules';
import ExtensionPromoCard from './ExtensionPromoCard';

const PLATFORM_TILES = [
  { id: 'adobestock',    name: 'Adobe Stock',   icon: 'St' },
  { id: 'shutterstock',  name: 'Shutterstock',  icon: 'Sh' },
  { id: 'freepik',       name: 'Magnific (freepik)', icon: 'Mg' },
  { id: 'vecteezy',      name: 'Vecteezy',      icon: 'Vc' },
  { id: 'pond5',         name: 'Pond5',         icon: 'P5' },
  { id: 'depositphotos', name: 'Depositphotos', icon: 'Dp' },
  { id: '123rf',         name: '123RF',         icon: '12' },
  { id: 'dreamstime',    name: 'Dreamstime',    icon: 'Dr' },
  { id: 'general',       name: 'General',       icon: Sparkles },
];

export default function GeneratorControls({
  mode, setMode,
  platform, setPlatform,
  settings, updateSetting,
  onOpenApiKeys,
  successModalHidden = false,
  onShowSuccessModalAgain,
}) {
  const provider = getProvider(getSelectedProvider());
  const isDream = platform === 'dreamstime';
  const kwCap = platformKeywordsMax(platform);
  return (
    <aside className="w-full lg:w-[300px] xl:w-[320px] flex-shrink-0 space-y-5 order-2 lg:order-1">
      {/* Header card */}
      <div className="rounded-2xl bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-700 shadow-sm p-3">
        <div className="flex items-center justify-between mb-3">
          <div className="flex items-center gap-2">
            <div className="p-1.5 rounded-lg bg-gray-100 dark:bg-gray-800">
              <Sliders size={14} />
            </div>
            <div>
              <p className="text-sm font-bold leading-tight">Controls</p>
              {/* P7: the selected provider is the default used for the
                  result cache / first attempt — label it as such instead
                  of a bare name that reads as "the provider used". */}
              <p className="text-[10px] text-gray-500 dark:text-gray-400 leading-tight">Default provider: {provider.name}</p>
            </div>
          </div>
          <button
            onClick={onOpenApiKeys}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-full bg-gray-900 dark:bg-gray-800 text-white text-[10px] font-bold uppercase tracking-wider hover:bg-gray-800 dark:hover:bg-gray-700 transition-colors"
          >
            <Key size={11} className="text-green-400" />
            API Hub
          </button>
        </div>

        {/* Mode toggle */}
        <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-gray-100 dark:bg-gray-800">
          <ModeButton active={mode === 'metadata'} onClick={() => setMode('metadata')} icon={<Sparkles size={13} />} label="Metadata" />
          <ModeButton active={mode === 'img2prompt'} onClick={() => setMode('img2prompt')} icon={<Type size={13} />} label="Prompt" />
        </div>
        {/* P6: "Don't show again" has no reset anywhere else — while the
            success popup is hidden, offer to bring it back from here. */}
        {successModalHidden && (
          <button
            type="button"
            onClick={() => onShowSuccessModalAgain?.()}
            className="mt-2 text-[10px] font-bold text-gray-500 dark:text-gray-400 hover:text-green-600 dark:hover:text-green-400 underline underline-offset-2"
          >
            Success popup is hidden — show it again
          </button>
        )}
      </div>

      {/* Extension promo — only rendered in img2prompt mode so the
         Chrome extension surfaces exactly where users come to do
         prompt extraction. Admins choose which extension to feature
         here via the "Show on Image-to-Prompt tool" toggle in
         Admin → Extensions; the card self-hides if none is flagged. */}
      {mode === 'img2prompt' && (
        <ExtensionPromoCard variant="sidebar" tool="img2prompt" />
      )}

      {/* Settings card */}
      <div className="rounded-2xl bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-700 shadow-sm">
        <div className="px-4 pt-4 pb-2 flex items-center gap-2">
          <Sliders size={13} className="text-gray-500" />
          <p className="text-sm font-semibold">{mode === 'metadata' ? 'Metadata Settings' : 'Prompt Controls'}</p>
        </div>

        {mode === 'metadata' ? (
          <div className="px-4 pb-4 space-y-4">
            {/* Export platform tiles */}
            <div>
              <p className="text-[10px] font-bold text-gray-500 uppercase tracking-wider mb-2">Export Platform</p>
              <div className="grid grid-cols-2 gap-2">
                {PLATFORM_TILES.map((p) => (
                  <button
                    key={p.id}
                    onClick={() => setPlatform(p.id)}
                    className={`flex items-center gap-2 px-2.5 py-2 rounded-lg text-xs font-semibold border transition-all ${
                      platform === p.id
                        ? 'bg-gray-900 dark:bg-white text-white dark:text-gray-900 border-gray-900 dark:border-white'
                        : 'border-gray-200 dark:border-gray-700 text-gray-600 dark:text-gray-400 hover:border-green-400'
                    }`}
                  >
                    <PlatformIcon icon={p.icon} active={platform === p.id} />
                    <span className="flex-1 text-left">{p.name}</span>
                    {platform === p.id && <span className="w-1.5 h-1.5 rounded-full bg-green-400" />}
                  </button>
                ))}
              </div>
            </div>

            <RangeSlider
              label="Title length"
              min={5}
              max={250}
              step={5}
              valueMin={settings.titleLengthMin}
              valueMax={settings.titleLengthMax}
              onChangeMin={(v) => {
                // Keep at least a 5-char gap so the LLM isn't asked for
                // a single, impossible exact length.
                updateSetting('titleLengthMin', Math.min(v, settings.titleLengthMax - 5));
              }}
              onChangeMax={(v) => {
                updateSetting('titleLengthMax', Math.max(v, settings.titleLengthMin + 5));
              }}
              suffix="chars"
              hint="Title length is enforced — longer responses are truncated at a word boundary."
            />

            <RangeSlider
              label="Description length"
              min={isDream ? 50 : 5}
              max={isDream ? DREAMSTIME_LIMITS.descHardMax : 80}
              step={isDream ? 10 : 1}
              valueMin={settings.descriptionLengthMin}
              valueMax={settings.descriptionLengthMax}
              onChangeMin={(v) => {
                updateSetting('descriptionLengthMin', Math.min(v, settings.descriptionLengthMax - 1));
              }}
              onChangeMax={(v) => {
                updateSetting('descriptionLengthMax', Math.max(v, settings.descriptionLengthMin + 1));
              }}
              suffix={isDream ? 'chars' : 'words'}
              hint={isDream ? `Dreamstime measures the description in characters (up to ${DREAMSTIME_LIMITS.descHardMax}; ${DREAMSTIME_LIMITS.descMax} or less is recommended).` : 'Description length is enforced in words; longer responses are trimmed.'}
            />

            <RangeSlider
              label="Keywords count"
              min={5}
              max={kwCap || 80}
              step={1}
              valueMin={settings.keywordsCountMin}
              valueMax={settings.keywordsCountMax}
              onChangeMin={(v) => {
                updateSetting('keywordsCountMin', Math.min(v, settings.keywordsCountMax - 1));
              }}
              onChangeMax={(v) => {
                updateSetting('keywordsCountMax', Math.max(v, settings.keywordsCountMin + 1));
              }}
              suffix="keywords"
              hint={kwCap
                ? `${PLATFORM_RULES[platform]?.label || 'This platform'} accepts up to ${kwCap} keywords. Extras are dropped; if the AI returns too few we ask once more.`
                : 'Extras are dropped; if the AI returns too few we ask once more.'}
            />

            <div>
              <p className="text-[10px] font-bold text-gray-500 uppercase tracking-wider mb-2">Options</p>
              <ToggleWithInput
                label="Prefix"
                placeholder='e.g. "Premium · "'
                hint="Always added to the start of every title."
                checked={settings.usePrefix}
                onToggle={(v) => updateSetting('usePrefix', v)}
                value={settings.prefix || ''}
                onChange={(v) => updateSetting('prefix', v)}
              />
              <ToggleWithInput
                label="Suffix"
                placeholder='e.g. " · 4K"'
                hint="Always added to the end of every title."
                checked={settings.useSuffix}
                onToggle={(v) => updateSetting('useSuffix', v)}
                value={settings.suffix || ''}
                onChange={(v) => updateSetting('suffix', v)}
              />
              <ToggleWithInput
                label="Description Prefix"
                icon={<Type size={11} />}
                placeholder='e.g. "Stock image of "'
                hint="Always added to the start of every description."
                checked={settings.useDescPrefix}
                onToggle={(v) => updateSetting('useDescPrefix', v)}
                value={settings.descPrefix || ''}
                onChange={(v) => updateSetting('descPrefix', v)}
              />
              <ToggleWithInput
                label="Description Suffix"
                icon={<Type size={11} />}
                placeholder='e.g. " Ideal for print and web."'
                hint={isDream ? 'Added to the end of every description, before the AI notice.' : 'Always added to the end of every description.'}
                checked={settings.useDescSuffix}
                onToggle={(v) => updateSetting('useDescSuffix', v)}
                value={settings.descSuffix || ''}
                onChange={(v) => updateSetting('descSuffix', v)}
              />
              <ToggleWithInput
                label="Negative Title Words"
                icon={<Sparkles size={11} />}
                placeholder="comma-separated, e.g. cheap, ugly, low quality"
                hint="AI will avoid these words in the title."
                checked={settings.useNegativeTitle}
                onToggle={(v) => updateSetting('useNegativeTitle', v)}
                value={settings.negativeTitleWords || ''}
                onChange={(v) => updateSetting('negativeTitleWords', v)}
              />
              <ToggleWithInput
                label="Negative Keywords"
                icon={<Sparkles size={11} />}
                placeholder="comma-separated, e.g. nsfw, brand names, logos"
                hint="AI will avoid these as keywords."
                checked={settings.useNegativeKeywords}
                onToggle={(v) => updateSetting('useNegativeKeywords', v)}
                value={settings.negativeKeywords || ''}
                onChange={(v) => updateSetting('negativeKeywords', v)}
              />
              <ToggleWithInput
                label="Additional Keywords"
                icon={<Sparkles size={11} />}
                placeholder="comma-separated, e.g. red car, vintage, street"
                hint="Prepended to every file's keyword list (before the AI keywords)."
                checked={settings.useAdditionalKeywords}
                onToggle={(v) => updateSetting('useAdditionalKeywords', v)}
                value={settings.additionalKeywords || ''}
                onChange={(v) => updateSetting('additionalKeywords', v)}
              />
            </div>

            <div className="flex items-center gap-2 px-3 py-2 rounded-lg bg-amber-50 dark:bg-amber-900/10 border border-amber-100 dark:border-amber-900/30 text-[10px] text-amber-700 dark:text-amber-300">
              <ImageIcon size={11} />
              <span>Transparent-background wording is added automatically when a PNG/WebP actually has transparency.</span>
            </div>

            <OptionalOptions settings={settings} updateSetting={updateSetting} />

            {isDream && (
              <div className="mt-4 pt-4 border-t border-gray-200 dark:border-gray-700 space-y-2">
                <p className="text-[10px] font-bold text-gray-500 uppercase tracking-wider flex items-center gap-1.5">
                  <Brain size={11} /> Dreamstime rules
                </p>
                <Toggle
                  label="This is AI-generated"
                  icon={<Brain size={11} />}
                  checked={settings.isAIGenerated}
                  onChange={(v) => updateSetting('isAIGenerated', v)}
                />
                <p className="text-[10px] text-gray-400 dark:text-gray-500 leading-snug">
                  {settings.isAIGenerated
                    ? `Categories are detected automatically, "Illustrations & Clipart / AI generated" is added for you, and every description ends with "${AI_DISCLOSURE}"`
                    : 'Categories are detected automatically from the image (max 3).'}
                </p>
              </div>
            )}
          </div>
        ) : (
          <div className="px-4 pb-4 space-y-4">
            <Toggle icon={<Sun size={11} />}    label="White Background"   checked={settings.whiteBackground}   onChange={(v) => updateSetting('whiteBackground', v)} />
            <Toggle icon={<Camera size={11} />} label="Camera Parameters"  checked={settings.cameraParameters}  onChange={(v) => updateSetting('cameraParameters', v)} />

            <RangeSlider
              label="Prompt length"
              min={50}
              max={1500}
              step={25}
              valueMin={settings.promptLengthMin}
              valueMax={settings.promptLengthMax}
              onChangeMin={(v) => {
                // Keep at least a 50-char gap so the LLM isn't asked for
                // a single, impossible length (e.g. min=500, max=500).
                updateSetting('promptLengthMin', Math.min(v, settings.promptLengthMax - 50));
              }}
              onChangeMax={(v) => {
                updateSetting('promptLengthMax', Math.max(v, settings.promptLengthMin + 50));
              }}
              suffix="chars"
              hint="Output is guaranteed to fall in this range — short responses are re-prompted, long ones are truncated."
            />

            <div>
              <p className="text-[10px] font-bold text-gray-500 uppercase tracking-wider mb-2">Options</p>
              <ToggleWithInput
                label="Prefix"
                placeholder='Text to prepend to the prompt'
                hint="Prepended to every generated prompt."
                checked={settings.usePrefix}
                onToggle={(v) => updateSetting('usePrefix', v)}
                value={settings.prefix || ''}
                onChange={(v) => updateSetting('prefix', v)}
              />
              <ToggleWithInput
                label="Suffix"
                placeholder='Text to append to the prompt'
                hint="Appended to every generated prompt."
                checked={settings.useSuffix}
                onToggle={(v) => updateSetting('useSuffix', v)}
                value={settings.suffix || ''}
                onChange={(v) => updateSetting('suffix', v)}
              />
              <ToggleWithInput
                label="Negative Prompt Words"
                icon={<Sparkles size={11} />}
                placeholder="comma-separated, e.g. blurry, lowres, watermark"
                hint="AI will avoid these words in the prompt."
                checked={settings.useNegativePrompt}
                onToggle={(v) => updateSetting('useNegativePrompt', v)}
                value={settings.negativePromptWords || ''}
                onChange={(v) => updateSetting('negativePromptWords', v)}
              />
            </div>

            <OptionalOptions settings={settings} updateSetting={updateSetting} />
          </div>
        )}

        {/* P12: EPS/AI raster previews are also generated in prompt mode,
            so the DPI control lives in the shared section now — prompt-mode
            users can change it too. */}
        <div className="px-4 pb-4">
          <p className="text-[10px] font-bold text-gray-500 uppercase tracking-wider mb-2">EPS Preview Quality</p>
          <label className="flex items-center justify-between gap-2 px-3 py-2 rounded-lg border border-gray-200 dark:border-gray-700">
            <span className="text-[11px] font-semibold text-gray-700 dark:text-gray-200">Raster preview DPI</span>
            {/* Light-mode fix: the site theme is class-based (tailwind
                darkMode: 'class') but index.html declares
                <meta name="color-scheme" content="light dark" />, so the
                browser renders this native <select>'s option popup from
                the OS scheme while the option text follows the SITE
                theme — site-light + OS-dark (or the reverse) made the
                options unreadable. color-scheme on the select ties the
                native popup to the site theme, and the explicit option
                classes cover browsers that style options from the
                element itself. Scoped to this one control — no global
                or dark-mode change. */}
            <select
              value={settings.epsPpi || 200}
              onChange={(e) => updateSetting('epsPpi', Number(e.target.value))}
              className="bg-transparent focus:outline-none cursor-pointer text-[11px] font-bold text-gray-700 dark:text-gray-200 [color-scheme:light] dark:[color-scheme:dark]"
              title="Resolution used when rasterizing EPS/AI previews"
            >
              <option value={72} className="bg-white text-gray-900 dark:bg-gray-900 dark:text-gray-100">72 DPI</option>
              <option value={150} className="bg-white text-gray-900 dark:bg-gray-900 dark:text-gray-100">150 DPI</option>
              <option value={200} className="bg-white text-gray-900 dark:bg-gray-900 dark:text-gray-100">200 DPI (default)</option>
              <option value={300} className="bg-white text-gray-900 dark:bg-gray-900 dark:text-gray-100">300 DPI</option>
            </select>
          </label>
          <p className="text-[10px] text-gray-500 dark:text-gray-400 mt-1">Higher DPI = sharper EPS/AI previews (slower on large files).</p>
        </div>
      </div>
    </aside>
  );
}

function ModeButton({ active, onClick, icon, label }) {
  return (
    <button
      onClick={onClick}
      className={`flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg text-xs font-bold uppercase tracking-wider transition-all ${
        active ? 'bg-gray-900 dark:bg-white text-white dark:text-gray-900 shadow' : 'text-gray-500 dark:text-gray-400 hover:text-gray-700 dark:hover:text-gray-200'
      }`}
    >
      {icon}{label}
    </button>
  );
}

// Min/max range control. Two stacked sliders + small number inputs so the
// user can either drag or type an exact value. Parent enforces the
// min < max invariant on every change so the textbox can't be used to
// produce an impossible interval.
function RangeSlider({ label, min, max, step = 1, valueMin, valueMax, onChangeMin, onChangeMax, suffix, hint }) {
  function clampMin(v) {
    if (!Number.isFinite(v)) return valueMin;
    return Math.max(min, Math.min(v, max));
  }
  function clampMax(v) {
    if (!Number.isFinite(v)) return valueMax;
    return Math.max(min, Math.min(v, max));
  }
  return (
    <div>
      <div className="flex items-center justify-between mb-1.5">
        <span className="text-[10px] font-bold text-gray-500 uppercase tracking-wider flex items-center gap-1">
          <Sliders size={9} /> {label}
        </span>
        <span className="text-[11px] font-bold text-gray-900 dark:text-white">
          {valueMin}–{valueMax} {suffix}
        </span>
      </div>
      <div className="space-y-2">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <span className="text-[9px] font-bold text-gray-400 uppercase tracking-wider w-7">Min</span>
            <input
              type="range"
              min={min}
              max={max}
              step={step}
              value={valueMin}
              onChange={(e) => onChangeMin(clampMin(Number(e.target.value)))}
              className="flex-1 accent-green-500"
            />
            <input
              type="number"
              min={min}
              max={max}
              step={step}
              value={valueMin}
              onChange={(e) => onChangeMin(clampMin(Number(e.target.value)))}
              className="w-16 px-1.5 py-0.5 rounded border border-gray-200 dark:border-gray-700 bg-gray-50 dark:bg-gray-800/40 text-[10px] font-bold text-right focus:outline-none focus:border-green-500"
            />
          </div>
        </div>
        <div>
          <div className="flex items-center gap-2">
            <span className="text-[9px] font-bold text-gray-400 uppercase tracking-wider w-7">Max</span>
            <input
              type="range"
              min={min}
              max={max}
              step={step}
              value={valueMax}
              onChange={(e) => onChangeMax(clampMax(Number(e.target.value)))}
              className="flex-1 accent-green-500"
            />
            <input
              type="number"
              min={min}
              max={max}
              step={step}
              value={valueMax}
              onChange={(e) => onChangeMax(clampMax(Number(e.target.value)))}
              className="w-16 px-1.5 py-0.5 rounded border border-gray-200 dark:border-gray-700 bg-gray-50 dark:bg-gray-800/40 text-[10px] font-bold text-right focus:outline-none focus:border-green-500"
            />
          </div>
        </div>
      </div>
      {hint && <p className="text-[10px] text-gray-400 mt-1.5 leading-snug">{hint}</p>}
    </div>
  );
}

function Toggle({ label, icon, checked, onChange, hint }) {
  return (
    <div className="py-2">
      <div className="flex items-center justify-between">
        <span className="text-xs font-semibold text-gray-700 dark:text-gray-300 flex items-center gap-1.5">
          {icon}{label}
        </span>
        <button
          onClick={() => onChange(!checked)}
          className={`w-9 h-5 rounded-full flex items-center transition-colors ${checked ? 'bg-green-500 justify-end' : 'bg-gray-200 dark:bg-gray-700 justify-start'}`}
        >
          <div className="w-4 h-4 rounded-full bg-white shadow-sm mx-0.5" />
        </button>
      </div>
      {hint && <p className="text-[10px] text-gray-400 mt-1 leading-snug">{hint}</p>}
    </div>
  );
}

// Toggle paired with an input that becomes editable when the toggle is on.
// Without this, flipping the switch did nothing because the underlying
// value (prefix / suffix / negative-list) was always empty.
function ToggleWithInput({ label, icon, checked, onToggle, value, onChange, placeholder, hint }) {
  return (
    <div className="py-1.5">
      <div className="flex items-center justify-between">
        <span className="text-xs font-semibold text-gray-700 dark:text-gray-300 flex items-center gap-1.5">
          {icon}{label}
        </span>
        <button
          type="button"
          onClick={() => onToggle(!checked)}
          className={`w-9 h-5 rounded-full flex items-center transition-colors ${checked ? 'bg-green-500 justify-end' : 'bg-gray-200 dark:bg-gray-700 justify-start'}`}
        >
          <div className="w-4 h-4 rounded-full bg-white shadow-sm mx-0.5" />
        </button>
      </div>
      {checked && (
        <div className="mt-1.5">
          <input
            type="text"
            value={value}
            onChange={(e) => onChange(e.target.value)}
            placeholder={placeholder}
            className="w-full px-2.5 py-1.5 rounded-lg border border-gray-200 dark:border-gray-700 bg-gray-50 dark:bg-gray-800/40 text-[11px] focus:outline-none focus:border-green-500 placeholder:text-gray-400"
          />
          {hint && <p className="text-[10px] text-gray-400 mt-1 leading-snug">{hint}</p>}
        </div>
      )}
    </div>
  );
}

function PlatformIcon({ icon, active }) {
  if (typeof icon === 'string') {
    return (
      <span className={`w-5 h-5 rounded text-[8px] font-bold flex items-center justify-center ${active ? 'bg-white/20 text-white' : 'bg-gray-100 dark:bg-gray-800 text-gray-600 dark:text-gray-300'}`}>
        {icon}
      </span>
    );
  }
  const Icon = icon;
  return <Icon size={12} className={active ? 'text-white dark:text-gray-900' : 'text-gray-400'} />;
}

// Shared "Optional" block. These five options are wired through the
// generator engine so they actually affect the generated title /
// description / keywords (metadata) or prompt (img2prompt):
//   · Single Word Keywords — prefer 1-word keywords where possible
//   · Silhouette           — prioritise silhouette-related keywords
//   · Custom Prompt        — append free-form instructions to the model
//   · Transparent Background — mention transparent/white bg in metadata
//   · Prohibited Words     — comma-separated list the model must avoid
// The block shows in both Metadata and Prompt modes.
function OptionalOptions({ settings, updateSetting }) {
  return (
    <div>
      <p className="text-[10px] font-bold text-gray-500 uppercase tracking-wider mb-1">Optional</p>
      <Toggle
        icon={<Sparkles size={11} />}
        label="Single Word Keywords"
        checked={settings.singleWordKw}
        onChange={(v) => updateSetting('singleWordKw', v)}
      />
      <Toggle
        icon={<ImageIcon size={11} />}
        label="Silhouette"
        checked={settings.silhouette}
        onChange={(v) => updateSetting('silhouette', v)}
      />
      <Toggle
        icon={<ImageIcon size={11} />}
        label="Transparent Background"
        checked={settings.transparent}
        onChange={(v) => updateSetting('transparent', v)}
        hint="Forces the wording for every file — otherwise it is added only when a PNG/WebP actually has transparency."
      />
      <ToggleWithInput
        label="Custom Prompt"
        icon={<Type size={11} />}
        placeholder="Extra instructions for the AI..."
        hint="Appended to the generation instructions."
        checked={settings.useCustomPrompt}
        onToggle={(v) => updateSetting('useCustomPrompt', v)}
        value={settings.customPrompt || ''}
        onChange={(v) => updateSetting('customPrompt', v)}
      />
      <ToggleWithInput
        label="Prohibited Words"
        icon={<Sparkles size={11} />}
        placeholder="comma-separated, e.g. brand names, logos, generic"
        hint="The AI will never use these in the title, description, keywords or prompt."
        checked={settings.useProhibitedWords}
        onToggle={(v) => updateSetting('useProhibitedWords', v)}
        value={settings.prohibitedWords || ''}
        onChange={(v) => updateSetting('prohibitedWords', v)}
      />
    </div>
  );
}
