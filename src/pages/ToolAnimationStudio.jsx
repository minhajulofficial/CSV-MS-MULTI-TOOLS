import React from 'react';
import { Clapperboard } from 'lucide-react';
import StudioToolPage from '../components/StudioToolPage';

const load = () => import('../tools/studio/animation');

export default function ToolAnimationStudio() {
  return (
    <StudioToolPage
      toolKey="animationStudio"
      title="Animation Studio"
      Icon={Clapperboard}
      load={load}
      description="Animate any SVG element by element — line draw, fade, pop, slide, spin or drop with stagger, easing and an idle loop. Export MP4 / WebM video, animated SVG or an HTML5 page."
    />
  );
}
