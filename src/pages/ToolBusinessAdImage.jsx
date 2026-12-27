import React from 'react';
import { ImagePlus } from 'lucide-react';
import StudioToolPage from '../components/StudioToolPage';

const load = () => import('../tools/studio/adimage');

export default function ToolBusinessAdImage() {
  return (
    <StudioToolPage
      toolKey="businessAdImage"
      title="Business Ads Image Maker"
      Icon={ImagePlus}
      load={load}
      description="Make Bangla business posters in minutes — 16 templates for food, honey/organic, combo deals, Eid offers, delivery, clothing and gadgets (including nature-background posters). Product photo with AI background removal, price and discount badges, logo, phone/WhatsApp CTA bar and AI headline options, exported as PNG/JPG (1080×1080, 1080×1350, 1080×1920, 1920×1080) — all in your browser. (বাংলা বিজনেস পোস্টার মিনিটেই।)"
    />
  );
}
