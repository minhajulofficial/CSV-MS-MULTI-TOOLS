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
      description="বাংলা বিজনেস পোস্টার বানান মিনিটেই — খাবার, মধু/অর্গানিক, কম্বো ডিল, ঈদ অফার, ডেলিভারি, পোশাক ও গ্যাজেটের ১৬টি টেমপ্লেট (প্রকৃতির ব্যাকগ্রাউন্ডসহ nature পোস্টারও)। প্রোডাক্টের ছবি (AI ব্যাকগ্রাউন্ড রিমুভসহ), দাম ও ছাড়ের ব্যাজ, লোগো, ফোন/WhatsApp CTA বার আর AI হেডলাইন অপশনসহ PNG/JPG এক্সপোর্ট (1080×1080, 1080×1350, 1080×1920, 1920×1080) — সব আপনার ব্রাউজারেই।"
    />
  );
}
