import React from 'react';
import { Palette } from 'lucide-react';
import EngineTool from './EngineTool';
import { buildShapesSet, SHAPES_STYLES } from './moreEngines.js';

// v3: vector engine generator (Stock Builder).
export default function ShapesSet() {
  return (
    <EngineTool
      build={buildShapesSet}
      styles={SHAPES_STYLES}
      icon={Palette}
      title="Abstract Shapes"
      subtitle="Sheets of liquid blobs, memphis elements, boho shapes and line doodles"
      accent="from-teal-400 to-violet-500"
      fileStem="shapes_set"
      transparentOption
      extra={[{ key: 'layout', label: 'Layout', options: ['sheet 12', 'sheet 20'], initial: 'sheet 12' }]}
    />
  );
}
