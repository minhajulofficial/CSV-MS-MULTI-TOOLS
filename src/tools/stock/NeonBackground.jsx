import React from 'react';
import { Zap } from 'lucide-react';
import EngineTool from './EngineTool';
import { buildNeon, NEON_STYLES } from './neonEngine.js';

// v2: rebuilt on the vector engines, matched to stock-site references.
export default function NeonBackground() {
  return (
    <EngineTool
      build={buildNeon}
      styles={NEON_STYLES}
      icon={Zap}
      title="Neon Background"
      subtitle="Retro synthwave, glowing neon shapes, speed lines, neon frames and waves"
      accent="from-fuchsia-500 to-cyan-500"
      fileStem="neon_background"
      hidePalette
      extra={[]}
    />
  );
}
