import React from 'react';
import { Tv } from 'lucide-react';
import EngineTool from './EngineTool';
import { buildLight, STAGE_STYLES, LIGHT_TINTS } from './lightEngine.js';

// v2: rebuilt on the vector engines, matched to stock-site references.
export default function StageFX() {
  return (
    <EngineTool
      build={buildLight}
      styles={STAGE_STYLES}
      icon={Tv}
      title="Stage FX"
      subtitle="Concert stage lighting — truss rigs, beam walls, top wash and laser shows"
      accent="from-blue-500 to-violet-600"
      fileStem="stage_fx"
      hidePalette
      fixed={{ mode: 'stage' }}
      extra={[{ key: 'tint', label: 'Light colour', options: LIGHT_TINTS, initial: 'random' }]}
    />
  );
}
