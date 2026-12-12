import React from 'react';
import { Flame } from 'lucide-react';
import EngineTool from './EngineTool';
import { buildCircuit, CIRCUIT_STYLES } from './circuitLetterEngine.js';

// v2: rebuilt on the vector engine, matched to stock-site references.
export default function DarkArt() {
  return (
    <EngineTool
      build={buildCircuit}
      styles={CIRCUIT_STYLES}
      icon={Flame}
      title="Circuit Generator"
      subtitle="Circuit board backgrounds — dark glow, line art, gold PCB, neon traces and a central chip"
      accent="from-sky-500 to-teal-600"
      fileStem="circuit_board"
      hidePalette
      transparentOption
      extra={[{ key: 'density', label: 'Density', options: ['low', 'medium', 'high'], initial: 'medium' }]}
    />
  );
}
