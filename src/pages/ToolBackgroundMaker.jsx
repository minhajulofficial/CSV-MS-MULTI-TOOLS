import React from 'react';
import { Layers } from 'lucide-react';
import StudioToolPage from '../components/StudioToolPage';

const load = () => import('../tools/studio/background');

export default function ToolBackgroundMaker() {
  return (
    <StudioToolPage
      toolKey="backgroundMaker"
      title="Background Maker"
      Icon={Layers}
      load={load}
      description="Procedural vector backgrounds — seamless patterns, abstract, geometric, halftone, tech, terrazzo, gradient, 3D mesh, luxury and more. Endless variations by seed, SVG / PNG / JPG up to 8K, and batch ZIPs of 10, 25 or 50 variations."
    />
  );
}
