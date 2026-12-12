import React from 'react';
import { Waves } from 'lucide-react';
import EngineTool from './EngineTool';
import { buildWaves, WAVE_STYLES } from './waveEngine.js';

export default function FluidWaves() {
  return (
    <EngineTool
      build={buildWaves}
      styles={WAVE_STYLES}
      icon={Waves}
      title="Fluid Waves"
      subtitle="Layered wave, flowing line-art and ribbon backgrounds — clean editable vector"
      accent="from-cyan-500 to-blue-600"
      fileStem="fluid_waves"
      extra={[{ key: 'layers', label: 'Layers', options: ['4', '6', '8', '10'], initial: '6' }]}
    />
  );
}
