import React from 'react';
import { Map as MapIcon } from 'lucide-react';
import StudioToolPage from '../components/StudioToolPage';

const load = () => import('../tools/studio/map');

export default function ToolMapCreator() {
  return (
    <StudioToolPage
      toolKey="mapCreator"
      title="Map Creator"
      Icon={MapIcon}
      load={load}
      description="Vector world maps in six projections with flat, dotted, outline or neon styles. Highlight countries, add city markers and curved flight routes, then export SVG, PNG up to 8K or an animated video."
    />
  );
}
