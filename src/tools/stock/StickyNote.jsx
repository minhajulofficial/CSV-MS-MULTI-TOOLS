import React from 'react';
import { SquareStack } from 'lucide-react';
import EngineTool from './EngineTool';
import { buildSticky, STICKY_STYLES } from './stickyPosterEngine.js';

// v2: rebuilt on the vector engines, matched to stock-site references.
export default function StickyNote() {
  return (
    <EngineTool
      build={buildSticky}
      styles={STICKY_STYLES}
      icon={SquareStack}
      title="Sticky Note"
      subtitle="Sticky notes with curled corners, pins and tape — single, grid, cork board and lined sets"
      accent="from-yellow-400 to-amber-500"
      fileStem="sticky_note"
      hidePalette
      transparentOption
      extra={[]}
    />
  );
}
