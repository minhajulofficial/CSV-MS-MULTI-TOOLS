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
      description="Reels, Shorts, Stories and 16:9 videos from 38 animated templates — 16 Bangla Business Ad templates (ঈদ/পূজা অফার, ফ্ল্যাশ সেল, রেস্টুরেন্ট, কোচিং…) with AI ad copy, plus quotes, captions, quizzes, product promos, slideshows, greetings and more. AI voice (Gemini/Azure Bangla), generated background music and SRT export for voicing separately. Rendered on your device to MP4, WebM or MOV."
    />
  );
}
