import React from 'react';
import { Lightbulb } from 'lucide-react';
import EngineTool from './EngineTool';
import { buildLight, SPOT_STYLES, LIGHT_TINTS } from './lightEngine.js';

// v2: rebuilt on the vector engines, matched to stock-site references.
export default function StageSpotlight() {
  return (
    <EngineTool
      build={buildLight}
      styles={SPOT_STYLES}
      icon={Lightbulb}
      title="Spotlight"
      subtitle="Spotlight beam cones — single, rows, crossing beams and beam sets with floor glow"
      accent="from-sky-500 to-indigo-600"
      fileStem="spotlight"
      hidePalette
      transparentOption
      fixed={{ mode: 'spot' }}
      extra={[{ key: 'tint', label: 'Light colour', options: LIGHT_TINTS, initial: 'random' }]}
    />
  );
}
