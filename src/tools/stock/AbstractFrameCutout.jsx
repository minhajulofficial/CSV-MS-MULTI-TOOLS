import React from 'react';
import { Grid3x3 } from 'lucide-react';
import EngineTool from './EngineTool';
import { buildFrame, FRAME_STYLES } from './frameEngine.js';

// v2: rebuilt on the frame engine — wavy cut-out, memphis border, organic
// blob corners, scalloped and 6-frame sets, blank centre for copy space.
export default function AbstractFrameCutout() {
  return (
    <EngineTool
      build={buildFrame}
      styles={FRAME_STYLES}
      icon={Grid3x3}
      title="Frame Cutout"
      subtitle="Wavy cut-out, memphis, organic blob and scalloped frames with blank copy space — single or 6-frame sets"
      accent="from-violet-500 to-fuchsia-600"
      fileStem="abstract_frame"
      transparentOption
    />
  );
}
