import React from 'react';
import { Tags } from 'lucide-react';
import EngineTool from './EngineTool';
import { buildLetters, LETTER_STYLES } from './circuitLetterEngine.js';

// v2: rebuilt on the vector engine, matched to stock-site references.
export default function CutoutLetter() {
  return (
    <EngineTool
      build={buildLetters}
      styles={LETTER_STYLES}
      icon={Tags}
      title="Cutout Letter"
      subtitle="Ransom-note cut-out letters — full A–Z alphabet sets, numbers, words and single letters"
      accent="from-rose-500 to-amber-500"
      fileStem="cutout_letters"
      hidePalette
      transparentOption
      extra={[{ key: 'look', label: 'Look', options: ['colourful', 'vintage', 'mono'], initial: 'colourful' },
        { key: 'text', type: 'text', label: 'Text (word / single)', placeholder: 'Empty = random', initial: '', maxLength: 24 }]}
    />
  );
}
