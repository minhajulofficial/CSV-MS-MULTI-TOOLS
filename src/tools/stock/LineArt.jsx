import React from 'react';
import { Pencil } from 'lucide-react';
import EngineTool from './EngineTool';
import { buildLineArt, LINEART_STYLES } from './moreEngines.js';

// v3: vector engine generator (Stock Builder).
export default function LineArt() {
  return (
    <EngineTool
      build={buildLineArt}
      styles={LINEART_STYLES}
      icon={Pencil}
      title="Line Art"
      subtitle="Topographic contours, mountain ridge lines, guilloche rosettes and concentric lines"
      accent="from-stone-500 to-amber-700"
      fileStem="line_art"
      transparentOption
      extra={[]}
    />
  );
}
