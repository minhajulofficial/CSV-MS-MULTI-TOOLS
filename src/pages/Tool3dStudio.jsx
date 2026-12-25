import React from 'react';
import { Box } from 'lucide-react';
import StudioToolPage from '../components/StudioToolPage';

const load = () => import('../tools/studio/studio3d');

export default function Tool3dStudio() {
  return (
    <StudioToolPage
      toolKey="studio3d"
      title="3D Studio"
      Icon={Box}
      load={load}
      description="Extrude any SVG logo, icon or lettering into a lit 3D object with glossy, metal, chrome, glass, clay or balloon materials. Export transparent PNG up to 6K, a GLB 3D file or a 360° turntable video."
    />
  );
}
