import React from 'react';
import { Blend } from 'lucide-react';
import EngineTool from './EngineTool';
import { buildMeshGradient, MESH_STYLES } from './meshGradientEngine.js';

export default function MeshGradient() {
  return (
    <EngineTool
      build={buildMeshGradient}
      styles={MESH_STYLES}
      icon={Blend}
      title="Mesh Gradient"
      subtitle="Grainy mesh, aurora and glow gradients — 2026's top-selling abstract backgrounds"
      accent="from-fuchsia-500 to-indigo-600"
      fileStem="mesh_gradient"
      grain={14}
      extra={[{ key: 'complexity', label: 'Complexity', options: ['low', 'medium', 'high'], initial: 'medium' }]}
    />
  );
}
