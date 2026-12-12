import React from 'react';
import { Sun } from 'lucide-react';
import EngineTool from './EngineTool';
import { buildLight, FLARE_STYLES, LIGHT_TINTS } from './lightEngine.js';

// v2: rebuilt on the vector engines, matched to stock-site references.
export default function LightFlare() {
  return (
    <EngineTool
      build={buildLight}
      styles={FLARE_STYLES}
      icon={Sun}
      title="Light Flare"
      subtitle="Lens flares, starbursts, sparkles, anamorphic streaks and 6-flare sets — transparent PNG ready"
      accent="from-amber-400 to-orange-600"
      fileStem="light_flare"
      hidePalette
      transparentOption
      fixed={{ mode: 'flare' }}
      extra={[{ key: 'tint', label: 'Light colour', options: LIGHT_TINTS, initial: 'random' }]}
    />
  );
}
