import React from 'react';
import { Layers } from 'lucide-react';
import EngineTool from './EngineTool';
import { buildTexture, TEXTURE_STYLES } from './textureEngine.js';

// Texture Studio: bokeh, marble, watercolor, terrazzo, liquid, glitter,
// grunge, paper, concrete, memphis, gradient and geometric backgrounds.
export default function TextureStudio() {
  return (
    <EngineTool
      build={buildTexture}
      styles={TEXTURE_STYLES}
      icon={Layers}
      title="Texture Studio"
      subtitle="12 evergreen texture backgrounds — marble, watercolor, bokeh, terrazzo, liquid, glitter, paper, concrete and more"
      accent="from-stone-500 to-amber-600"
      fileStem="texture"
      extra={[{ key: 'intensity', label: 'Intensity', options: ['low', 'medium', 'high'], initial: 'medium' }]}
    />
  );
}
