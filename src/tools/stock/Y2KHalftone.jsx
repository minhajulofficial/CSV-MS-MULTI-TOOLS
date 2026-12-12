import React from 'react';
import { Sparkles } from 'lucide-react';
import EngineTool from './EngineTool';
import { buildY2K, Y2K_SHAPES, Y2K_LAYOUTS } from './y2kHalftoneEngine.js';

// v2: Y2K halftone sticker sheets — sparkles, stars, hearts, spheres and
// flowers filled with real vector halftone dots (12/20-shape sheets).
export default function Y2KHalftone() {
  return (
    <EngineTool
      build={buildY2K}
      styles={Y2K_SHAPES}
      icon={Sparkles}
      title="Y2K Halftone"
      subtitle="Y2K halftone shape sheets — sparkles, stars, hearts, spheres in vector dots"
      accent="from-lime-400 to-emerald-600"
      fileStem="y2k_halftone"
      transparentOption
      extra={[
        { key: 'look', label: 'Look', options: ['black & white', 'acid colour', 'palette'], initial: 'black & white' },
        { key: 'layout', label: 'Layout', options: Y2K_LAYOUTS, initial: 'sheet 12' },
      ]}
    />
  );
}
