import React from 'react';
import { Globe, Camera, Palette, Aperture, Layers, Archive, Hash, Cloud } from 'lucide-react';

const platforms = [
  { id: 'general', label: 'General', icon: Globe },
  { id: 'adobestock', label: 'AdobeStock', icon: Camera, prefix: 'St' },
  { id: 'freepik', label: 'Freepik', icon: Palette },
  { id: 'shutterstock', label: 'Shutterstock', icon: Aperture },
  { id: 'vecteezy', label: 'Vecteezy', icon: Layers },
  { id: 'depositphotos', label: 'Depositphotos', icon: Archive },
  { id: '123rf', label: '123RF', icon: Hash },
  { id: 'dreamstime', label: 'Dreamstime', icon: Cloud },
];

export default function PlatformSelector({ active = 'general', onChange }) {
  return (
    <div className="w-full">
      <p className="text-center text-xs font-semibold text-cyan-400 uppercase tracking-[0.2em] mb-3">
        Platforms
      </p>
      <div className="w-full overflow-x-auto scrollbar-hide">
        <div className="flex items-center gap-2 min-w-max justify-center px-2">
          {platforms.map((platform) => {
            const Icon = platform.icon;
            const isActive = active === platform.id;
            return (
              <button
                key={platform.id}
                onClick={() => onChange && onChange(platform.id)}
                className={`flex items-center gap-1.5 px-3 py-2 rounded-full text-xs font-medium whitespace-nowrap transition-all ${
                  isActive
                    ? 'bg-cyan-500/20 text-cyan-400 border border-cyan-500/40'
                    : 'bg-transparent text-slate-400 border border-transparent hover:text-slate-300'
                }`}
              >
                {platform.prefix ? (
                  <span className={`text-[10px] font-bold ${isActive ? 'text-cyan-400' : 'text-slate-500'}`}>
                    {platform.prefix}
                  </span>
                ) : (
                  <Icon size={13} className={isActive ? 'text-cyan-400' : 'text-slate-500'} />
                )}
                {platform.label}
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
