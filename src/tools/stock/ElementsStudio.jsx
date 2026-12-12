import React from 'react';
import { Sparkles } from 'lucide-react';
import EngineTool from './EngineTool';
import { buildElements, ELEMENT_STYLES } from './elementsStudioEngine.js';

export default function ElementsStudio() {
  return (
    <EngineTool
      build={buildElements}
      styles={ELEMENT_STYLES}
      icon={Sparkles}
      title="Elements Studio"
      subtitle="Frames, wreaths, corners, dividers, ribbons, labels, arrows, doodles and bursts — decorative element packs"
      accent="from-emerald-500 to-teal-600"
      fileStem="elements"
      transparentOption
    />
  );
}
