import React from 'react';
import { Drama } from 'lucide-react';
import StudioToolPage from '../components/StudioToolPage';

const load = () => import('../tools/studio/cartoon');

export default function ToolCartoonStory() {
  return (
    <StudioToolPage
      toolKey="cartoonStory"
      title="Cartoon Story Maker"
      Icon={Drama}
      load={load}
      description="Bangla 2D cartoon story videos from your voice-over and SRT — build characters, auto-direct scenes, lip-sync, speech bubbles, night/horror lighting, info screens, MP4 and thumbnail."
    />
  );
}
