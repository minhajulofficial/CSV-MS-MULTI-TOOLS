import React from 'react';
import { Scissors } from 'lucide-react';
import EngineTool from './EngineTool';
import { buildTornPaper, TORN_STYLES } from './tornPaperEngine.js';

// v2: rebuilt on the torn-paper engine — ripped edges with the white paper
// core, torn strips, torn notes with tape and a ripped hole, finished with a
// crumpled-paper texture on JPG/PNG (SVG/EPS stay clean vector).
export default function TornPaperSticker() {
  return (
    <EngineTool
      build={buildTornPaper}
      styles={TORN_STYLES}
      icon={Scissors}
      title="Torn Paper"
      subtitle="Ripped paper edges, torn strips, torn notes with tape and ripped holes — crumpled texture"
      accent="from-amber-500 to-orange-600"
      fileStem="torn_paper"
      transparentOption
      extra={[{ key: 'layout', label: 'Notes / strips', options: ['set', 'single'], initial: 'set' }]}
    />
  );
}
