import React from 'react';
import { LayoutGrid } from 'lucide-react';
import EngineTool from './EngineTool';
import { buildSeamlessPattern, PATTERN_STYLES } from './seamlessPatternEngine.js';

export default function SeamlessPattern() {
  return (
    <EngineTool
      build={buildSeamlessPattern}
      styles={PATTERN_STYLES}
      icon={LayoutGrid}
      title="Seamless Pattern"
      subtitle="True repeat patterns — memphis, floral, terrazzo, bauhaus, gingham and more; the file tiles edge to edge"
      accent="from-emerald-500 to-teal-600"
      fileStem="seamless_pattern"
      transparentOption
      extra={[{ key: 'scale', label: 'Motif scale', options: ['small', 'medium', 'large'], initial: 'medium' }]}
    />
  );
}
