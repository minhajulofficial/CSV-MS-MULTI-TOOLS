import React from 'react';
import { Sun } from 'lucide-react';
import EngineTool from './EngineTool';
import { buildSunburst, SUNBURST_STYLES } from './moreEngines.js';

// v3: vector engine generator (Stock Builder).
export default function Sunburst() {
  return (
    <EngineTool
      build={buildSunburst}
      styles={SUNBURST_STYLES}
      icon={Sun}
      title="Sunburst"
      subtitle="Retro sunburst ray backgrounds — centre, rising sun, twist and vintage badge"
      accent="from-yellow-400 to-orange-600"
      fileStem="sunburst"
      extra={[{ key: 'rays', label: 'Rays', options: ['16', '24', '32', '48'], initial: '24' }]}
    />
  );
}
