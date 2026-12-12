import React from 'react';
import { Brush } from 'lucide-react';
import EngineTool from './EngineTool';
import { buildBrush, BRUSH_STYLES } from './seasonBrushEngine.js';

// v3: vector engine generator (Stock Builder).
export default function BrushGrunge() {
  return (
    <EngineTool
      build={buildBrush}
      styles={BRUSH_STYLES}
      icon={Brush}
      title="Brush & Grunge"
      subtitle="Vector brush strokes, ink splatter, grunge frames and paint swashes"
      accent="from-neutral-600 to-neutral-900"
      fileStem="brush_grunge"
      hidePalette
      transparentOption
      extra={[{ key: 'ink', label: 'Ink', options: ['black', 'colour', 'gold'], initial: 'black' }]}
    />
  );
}
