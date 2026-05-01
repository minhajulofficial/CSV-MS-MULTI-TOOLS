import React from 'react';
import { Wrench } from 'lucide-react';
import SiteBrand from './SiteBrand';
import { useSiteSettings } from '../contexts/SettingsContext';

export default function MaintenanceScreen() {
  const { settings } = useSiteSettings();
  return (
    <div className="min-h-screen flex flex-col items-center justify-center px-6 bg-gray-50 dark:bg-[#0a1a0f] text-center">
      <SiteBrand size="lg" />
      <div className="mt-8 w-14 h-14 rounded-full bg-amber-100 dark:bg-amber-900/30 text-amber-500 flex items-center justify-center">
        <Wrench size={20} />
      </div>
      <h1 className="mt-5 text-2xl font-extrabold tracking-tight text-gray-900 dark:text-white">
        We're tuning the engines
      </h1>
      <p className="mt-2 max-w-md text-sm text-gray-500 dark:text-gray-400 leading-relaxed">
        {settings?.brand?.name || 'CSV Tree'} is briefly down for maintenance. We'll be back in a few minutes — your credits and history are safe.
      </p>
      <p className="mt-6 text-[10px] uppercase tracking-[0.25em] text-gray-400 dark:text-gray-500">
        — admin team
      </p>
    </div>
  );
}
