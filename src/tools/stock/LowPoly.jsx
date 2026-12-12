import React from 'react';
import { Grid3x3 } from 'lucide-react';
import EngineTool from './EngineTool';
import { buildLowPoly, LOWPOLY_STYLES } from './moreEngines.js';

// v3: vector engine generator (Stock Builder).
export default function LowPoly() {
  return (
    <EngineTool
      build={buildLowPoly}
      styles={LOWPOLY_STYLES}
      icon={Grid3x3}
      title="Low Poly"
      subtitle="Low-poly triangles, hexagons, diamonds and isometric cubes in trend palettes"
      accent="from-indigo-500 to-pink-500"
      fileStem="low_poly"
      extra={[{ key: 'scale', label: 'Cell size', options: ['small', 'medium', 'large'], initial: 'medium' }]}
    />
  );
}
