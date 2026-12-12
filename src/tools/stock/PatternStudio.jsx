import React from 'react';
import { Grid3x3 } from 'lucide-react';
import EngineTool from './EngineTool';
import { buildPatternStudio, PATTERN_STUDIO_STYLES } from './patternStudioEngine.js';

export default function PatternStudio() {
  return (
    <EngineTool
      build={buildPatternStudio}
      styles={PATTERN_STUDIO_STYLES}
      icon={Grid3x3}
      title="Pattern Studio"
      subtitle="12 classic seamless patterns — floral, botanical, polka, stripes, chevron, gingham, aztec, moroccan, scales, seigaiha, geometric, leopard"
      accent="from-pink-500 to-rose-600"
      fileStem="pattern_studio"
      extra={[{ key: 'density', label: 'Density', options: ['low', 'medium', 'high'], initial: 'medium' }]}
    />
  );
}
