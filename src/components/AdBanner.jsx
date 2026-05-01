import React from 'react';
import { Megaphone } from 'lucide-react';

const AD_VARIANTS = {
  sidebar: { width: 'w-full', height: 'h-[250px]', label: 'Sidebar Ad (250x250)' },
  banner: { width: 'w-full', height: 'h-[90px]', label: 'Banner Ad (728x90)' },
  rectangle: { width: 'w-full', height: 'h-[250px]', label: 'Rectangle Ad (300x250)' },
  leaderboard: { width: 'w-full', height: 'h-[90px]', label: 'Leaderboard Ad (970x90)' },
};

export default function AdBanner({ variant = 'banner', className = '', adSlot = '' }) {
  const config = AD_VARIANTS[variant] || AD_VARIANTS.banner;

  return (
    <div className={`relative ${config.width} ${className}`}>
      <div
        className={`${config.height} rounded-xl border border-dashed border-slate-700/50 bg-dark-800/50 flex flex-col items-center justify-center gap-2 overflow-hidden`}
        data-ad-slot={adSlot}
        data-ad-variant={variant}
      >
        {/* Ad content placeholder - replace with actual ad code */}
        <div id={`ad-slot-${adSlot || variant}`} className="w-full h-full flex flex-col items-center justify-center">
          <Megaphone size={20} className="text-slate-700" />
          <p className="text-[10px] text-slate-700 mt-1.5 font-medium">{config.label}</p>
          <p className="text-[9px] text-slate-800 mt-0.5">Ad Space</p>
        </div>
      </div>
    </div>
  );
}
