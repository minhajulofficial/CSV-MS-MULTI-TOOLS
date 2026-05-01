import React, { useState } from 'react';
import { Globe, Camera, Palette, Aperture, Layers, Archive, Hash, Cloud } from 'lucide-react';

const platforms = [
  { id: 'general', label: 'General', icon: Globe },
  { id: 'adobestock', label: 'AdobeStock', icon: Camera },
  { id: 'freepik', label: 'Freepik', icon: Palette },
  { id: 'shutterstock', label: 'Shutterstock', icon: Aperture },
  { id: 'vecteezy', label: 'Vecteezy', icon: Layers },
  { id: 'depositphotos', label: 'Depositphotos', icon: Archive },
  { id: '123rf', label: '123RF', icon: Hash },
  { id: 'dreamstime', label: 'Dreamstime', icon: Cloud },
];

export default function PlatformSelector() {
  const [active, setActive] = useState('general');

  return (
    <div className="w-full overflow-x-auto py-4 px-2 scrollbar-hide">
      <div className="flex items-center gap-2.5 min-w-max justify-center">
        {platforms.map((platform) => {
          const Icon = platform.icon;
          const isActive = active === platform.id;
          return (
            <button
              key={platform.id}
              onClick={() => setActive(platform.id)}
              className={`flex items-center gap-2 px-4 py-2.5 rounded-full text-sm font-medium whitespace-nowrap transition-all duration-200 ${
                isActive
                  ? 'bg-blue-500/15 text-blue-400 border border-blue-500/40 shadow-[0_0_15px_rgba(59,130,246,0.15)]'
                  : 'bg-slate-800/40 text-slate-400 border border-slate-700/30 hover:bg-slate-700/40 hover:text-slate-300 hover:border-slate-600/50'
              }`}
            >
              <Icon size={15} />
              {platform.label}
            </button>
          );
        })}
      </div>
    </div>
  );
}
