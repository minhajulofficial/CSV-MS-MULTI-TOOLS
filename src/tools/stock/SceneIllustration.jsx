import React from 'react';
import { Image as ImageIcon } from 'lucide-react';
import EngineTool from './EngineTool';
import { buildScene, SCENE_STYLES } from './sceneEngine.js';

export default function SceneIllustration() {
  return (
    <EngineTool
      build={buildScene}
      styles={SCENE_STYLES}
      icon={ImageIcon}
      title="Scene Illustrations"
      subtitle="Layered flat landscapes — mountains, sea, forest, desert, city, hills, winter and lake in day, sunset or night"
      accent="from-sky-500 to-blue-700"
      fileStem="scene"
      hidePalette
      extra={[{ key: 'time', label: 'Time of day', options: ['random', 'day', 'sunset', 'night'], initial: 'random' }]}
    />
  );
}
