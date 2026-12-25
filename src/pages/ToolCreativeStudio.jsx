import React from 'react';
import { Aperture } from 'lucide-react';
import StudioToolPage from '../components/StudioToolPage';

const load = () => import('../tools/studio/creative');

export default function ToolCreativeStudio() {
  return (
    <StudioToolPage
      toolKey="creativeStudio"
      title="Creative Studio"
      Icon={Aperture}
      load={load}
      description="GPU shader backgrounds — liquid gradients, aurora, plasma, marble, voronoi, kaleidoscope, metaballs and more. Export 6K stills or record seamless looping videos in Full HD or 4K."
    />
  );
}
