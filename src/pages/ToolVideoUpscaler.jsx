import React from 'react';
import { Film } from 'lucide-react';
import StudioToolPage from '../components/StudioToolPage';

const load = () => import('../tools/studio/videoupscale');

export default function ToolVideoUpscaler() {
  return (
    <StudioToolPage
      toolKey="videoUpscaler"
      title="Video Upscaler"
      Icon={Film}
      load={load}
      description="Upscale videos to 1080p, 2K or 4K on your GPU with bicubic scaling and adaptive sharpening, keeping the original audio. Everything runs in your browser."
    />
  );
}
