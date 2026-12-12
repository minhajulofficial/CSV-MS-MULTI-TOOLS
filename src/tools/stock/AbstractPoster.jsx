import React from 'react';
import { Layers } from 'lucide-react';
import EngineTool from './EngineTool';
import { buildPoster, POSTER_STYLES } from './stickyPosterEngine.js';

// v2: rebuilt on the vector engines, matched to stock-site references.
export default function AbstractPoster() {
  return (
    <EngineTool
      build={buildPoster}
      styles={POSTER_STYLES}
      icon={Layers}
      title="Abstract Poster"
      subtitle="Retro curves, corporate waves, gradient flows, bauhaus blocks and swooshes"
      accent="from-orange-500 to-rose-600"
      fileStem="abstract_poster"
      extra={[]}
    />
  );
}
