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
      description="Reels, Shorts, Stories and 16:9 videos from 41 animated templates — 19 Bangla Business Ad templates (ঈদ/পূজা অফার, ফ্ল্যাশ সেল, রেস্টুরেন্ট, কোচিং, plus chapter/step-slide tool-access, order-flow and product-card ads with checklist ticks and an Order Now end frame) with AI ad copy, plus quotes, captions, quizzes, product promos, slideshows, greetings and more. AI voice (Gemini/Azure Bangla) with optional karaoke word-highlight subtitles, generated background music, SRT export, plus ad-style transitions, kinetic text animation and synthesized whoosh/pop/ding SFX on every template. Rendered on your device to MP4, WebM or MOV."
    />
  );
}
