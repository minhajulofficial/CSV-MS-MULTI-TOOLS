import React from 'react';

/**
 * Twin-slider min/max range. Visual + behavioural twin of the site's
 * RangeSlider (`src/components/GeneratorControls.jsx`) so the extension's
 * Prompt-length control feels identical to the site's tool.
 *
 * Both sliders are stacked. The min slider gets a hard upper bound of
 * (valueMax - step) and vice versa, so the textboxes can't be used to
 * collapse the range to a single impossible length.
 */
export default function RangeSlider({
  label,
  min,
  max,
  step = 1,
  gap = 0,
  valueMin,
  valueMax,
  onChangeMin,
  onChangeMax,
  suffix,
  hint,
}) {
  const clamp = (v) => Math.max(min, Math.min(max, v));
  const handleMin = (v) => {
    const next = clamp(v);
    onChangeMin(Math.min(next, valueMax - gap));
  };
  const handleMax = (v) => {
    const next = clamp(v);
    onChangeMax(Math.max(next, valueMin + gap));
  };

  return (
    <div>
      <div className="flex items-end justify-between gap-2 mb-2">
        <span className="field-label">{label}</span>
        <div className="flex items-center gap-1.5 text-[11px] text-zinc-300">
          <NumberBox value={valueMin} min={min} max={max} step={step} onChange={handleMin} />
          <span className="text-zinc-600">to</span>
          <NumberBox value={valueMax} min={min} max={max} step={step} onChange={handleMax} />
          {suffix && <span className="text-[10px] text-zinc-500 ml-0.5">{suffix}</span>}
        </div>
      </div>

      <div className="space-y-1.5">
        <input
          type="range"
          min={min}
          max={max}
          step={step}
          value={valueMin}
          onChange={(e) => handleMin(Number(e.target.value))}
          className="range-orange w-full"
          aria-label={`${label} minimum`}
        />
        <input
          type="range"
          min={min}
          max={max}
          step={step}
          value={valueMax}
          onChange={(e) => handleMax(Number(e.target.value))}
          className="range-orange w-full"
          aria-label={`${label} maximum`}
        />
      </div>

      {hint && <p className="mt-1.5 text-[10px] text-zinc-500 leading-relaxed">{hint}</p>}
    </div>
  );
}

function NumberBox({ value, min, max, step, onChange }) {
  return (
    <input
      type="number"
      value={value}
      min={min}
      max={max}
      step={step}
      onChange={(e) => onChange(Number(e.target.value) || min)}
      className="w-[58px] text-center rounded-md border border-zinc-700 bg-zinc-900 px-1 py-0.5 text-[11px] font-mono text-zinc-100 focus:border-orange-500 focus:outline-none"
    />
  );
}
