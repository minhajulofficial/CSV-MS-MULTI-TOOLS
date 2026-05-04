import React from 'react';
import { Globe, Settings2 } from 'lucide-react';

const platforms = [
  { id: 'general', label: 'General', icon: Globe },
  { id: 'adobestock', label: 'AdobeStock', icon: Settings2, activeColor: 'bg-red-500 border-red-500 text-white' },
  { id: 'freepik', label: 'Magnific (freepik)', icon: Settings2 },
  { id: 'shutterstock', label: 'Shutterstock', icon: Settings2 },
  { id: 'vecteezy', label: 'Vecteezy', icon: Settings2 },
  { id: 'depositphotos', label: 'Depositphotos', icon: Settings2 },
  { id: '123rf', label: '123RF', icon: Settings2 },
  { id: 'dreamstime', label: 'Dreamstime', icon: Settings2 },
];

export default function PlatformSelector({ selected, onSelect }) {
  return (
    <div className="mb-6">
      <p className="text-[10px] font-bold text-gray-500 dark:text-gray-400 uppercase tracking-[0.2em] text-center mb-4">Target Distribution Platform</p>
      <div className="flex items-center gap-2 overflow-x-auto scrollbar-hide pb-1 justify-center flex-wrap">
        {platforms.map((p) => {
          const active = selected === p.id;
          const Icon = p.icon;
          let cls;
          if (active && p.activeColor) {
            cls = p.activeColor;
          } else if (active) {
            cls = 'bg-green-500 border-green-500 text-white';
          } else {
            cls = 'bg-white dark:bg-gray-800 border-gray-200 dark:border-gray-700 text-gray-600 dark:text-gray-400 hover:border-green-400';
          }
          return (
            <button key={p.id} onClick={() => onSelect(p.id)}
              className={`flex items-center gap-1.5 px-4 py-2 rounded-full text-xs font-semibold border whitespace-nowrap transition-all ${cls}`}>
              <Icon size={12} />
              {p.label}
            </button>
          );
        })}
      </div>
    </div>
  );
}
