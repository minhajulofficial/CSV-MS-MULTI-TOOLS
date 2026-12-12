import React from 'react';
import { Sparkles } from 'lucide-react';
import EngineTool from './EngineTool';
import { buildOccasion, OCCASION_LAYOUTS, OCCASION_SIZES, occasionList } from './occasionEngine.js';

// Occasion Studio (replaces the old Seasonal Pack, same sub-tool id
// 'seasonal'). Every event from the site's microstock calendar, in 9
// output types; card/post/story/banner/poster use fixed stock artboards.
const LIST = occasionList().slice().sort((a, b) => a.days - b.days);
const LABELS = { auto: 'Auto — next upload window' };
LIST.forEach((e) => { LABELS[e.id] = `${e.date.toLocaleString('en', { month: 'short' })} ${e.day} · ${e.name}${e.halal === 'avoid' ? ' (halal: avoid)' : ''}`; });

export default function SeasonalPack() {
  return (
    <EngineTool
      build={buildOccasion}
      styles={OCCASION_LAYOUTS}
      icon={Sparkles}
      title="Occasion Studio"
      subtitle={`${LIST.length} occasions from the event calendar — cards, posts, stories, banners, posters, frames, patterns, copy-space backgrounds and sticker sets`}
      accent="from-red-500 to-amber-500"
      fileStem="occasion"
      hidePalette
      transparentOption
      forceSize={(style) => OCCASION_SIZES[style] || null}
      extra={[
        { key: 'occasion', label: 'Occasion', options: ['auto', ...LIST.map((e) => e.id)], optionLabels: LABELS, initial: 'auto' },
        { key: 'showText', label: 'Greeting text', options: ['on', 'off'], initial: 'on' },
        { key: 'text', type: 'text', label: 'Custom greeting', placeholder: 'Empty = default greeting', initial: '', maxLength: 40 },
      ]}
    />
  );
}
