import React from 'react';
import { Grid2x2 } from 'lucide-react';
import StudioToolPage from '../components/StudioToolPage';

const load = () => import('../tools/studio/knit');

export default function ToolKnitStudio() {
  return (
    <StudioToolPage
      toolKey="knitStudio"
      title="Knit Pattern Studio"
      Icon={Grid2x2}
      load={load}
      description="Turn any image into a knitting, cross-stitch or pixel chart — reduced colours, grid, symbols, row numbers and a colour legend with stitch counts. Export SVG (vector), PNG or a CSV grid."
    />
  );
}
