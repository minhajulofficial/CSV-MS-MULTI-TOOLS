import React from 'react';
import { Video } from 'lucide-react';
import StudioToolPage from '../components/StudioToolPage';

const load = () => import('../tools/studio/videomaker');

export default function ToolVideoMaker() {
  return (
    <StudioToolPage
      toolKey="videoMaker"
      title="Video Maker"
      Icon={Video}
      load={load}
      description="Reels, Shorts, Stories and 16:9 videos from 22 animated templates — quotes, captions, quizzes, product promos, slideshows, greetings and more. Rendered on your device to MP4, WebM or MOV."
    />
  );
}
