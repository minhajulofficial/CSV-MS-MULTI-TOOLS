import React from 'react';
import { Layers } from 'lucide-react';
import EngineTool from './EngineTool';
import { buildPaperCut, PAPERCUT_STYLES } from './moreEngines.js';

// v3: vector engine generator (Stock Builder).
export default function PaperCut() {
  return (
    <EngineTool
      build={buildPaperCut}
      styles={PAPERCUT_STYLES}
      icon={Layers}
      title="Paper Cut"
      subtitle="Layered paper-cut hills, ocean waves, mountains and tunnel frames with soft shadows"
      accent="from-orange-400 to-rose-500"
      fileStem="paper_cut"
      extra={[]}
    />
  );
}
