import React from 'react';
import { Heart } from 'lucide-react';
import EngineTool from './EngineTool';
import { buildSeamlessPattern, HEART_STYLES } from './seamlessPatternEngine.js';

// v2: seamless heart patterns on the seamless engine.
export default function HeartPattern() {
  return (
    <EngineTool
      build={buildSeamlessPattern}
      styles={HEART_STYLES}
      icon={Heart}
      title="Heart Pattern"
      subtitle="Seamless heart patterns — scattered, grid, retro concentric and outline hearts"
      accent="from-rose-400 to-pink-600"
      fileStem="heart_pattern"
      transparentOption
      extra={[{ key: 'scale', label: 'Motif scale', options: ['small', 'medium', 'large'], initial: 'medium' }]}
    />
  );
}
