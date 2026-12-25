import React from 'react';
import { FileStack } from 'lucide-react';
import StudioToolPage from '../components/StudioToolPage';

const load = () => import('../tools/studio/psd');

export default function ToolImageToPsd() {
  return (
    <StudioToolPage
      toolKey="imageToPsd"
      title="Image to PSD"
      Icon={FileStack}
      load={load}
      description="Split an image into editable Photoshop layers — colour separation, AI subject and background, tonal bands or line art plus colour — and download a real layered PSD."
    />
  );
}
