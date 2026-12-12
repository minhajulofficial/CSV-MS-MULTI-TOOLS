import React from 'react';
import { Sparkles } from 'lucide-react';
import EngineTool from './EngineTool';
import { buildSeasonal, SEASON_IDS, SEASON_LAYOUTS } from './seasonBrushEngine.js';

// v3: vector engine generator (Stock Builder).
export default function SeasonalPack() {
  return (
    <EngineTool
      build={buildSeasonal}
      styles={SEASON_IDS}
      icon={Sparkles}
      title="Seasonal Pack"
      subtitle="Christmas, New Year, Valentine, Eid, Diwali, Halloween and Easter frames, patterns and banners"
      accent="from-red-500 to-amber-500"
      fileStem="seasonal"
      hidePalette
      transparentOption
      extra={[{ key: 'layout', label: 'Layout', options: SEASON_LAYOUTS, initial: 'frame border' },
        { key: 'text', type: 'text', label: 'Greeting text', placeholder: 'Empty = default greeting', initial: '', maxLength: 32 }]}
    />
  );
}
