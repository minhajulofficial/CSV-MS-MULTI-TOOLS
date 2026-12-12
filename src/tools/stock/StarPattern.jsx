import React from 'react';
import { Star } from 'lucide-react';
import EngineTool from './EngineTool';
import { buildSeamlessPattern, STAR_STYLES } from './seamlessPatternEngine.js';

// v2: seamless star patterns (scattered, classic grid, outline, sparkles,
// confetti) on the seamless engine — the file tiles edge to edge.
export default function StarPattern() {
  return (
    <EngineTool
      build={buildSeamlessPattern}
      styles={STAR_STYLES}
      icon={Star}
      title="Star Pattern"
      subtitle="Seamless star patterns — scattered, classic grid, outline stars and sparkles"
      accent="from-yellow-400 to-amber-600"
      fileStem="star_pattern"
      transparentOption
      extra={[{ key: 'scale', label: 'Motif scale', options: ['small', 'medium', 'large'], initial: 'medium' }]}
    />
  );
}
