import React, { useState } from 'react';
import Topbar from '../components/Topbar';
import Footer from '../components/Footer';
import AnnouncementBanner from '../components/AnnouncementBanner';
import BannerSlider from '../components/BannerSlider';
import AdSlot from '../components/AdSlot';
import SiteMeta from '../components/SiteMeta';
import GeneratorWorkbench from '../components/GeneratorWorkbench';
import Landing from './Landing';
import MaintenanceScreen from '../components/MaintenanceScreen';
import { useAuth } from '../contexts/AuthContext';
import { useSiteSettings } from '../contexts/SettingsContext';
import { isAdmin } from '../services/userService';

export default function Dashboard() {
  const { currentUser } = useAuth();
  const { settings: siteSettings } = useSiteSettings();
  const [, setSidebarCollapsed] = useState(true);

  // Logged-out users see the public marketing landing page.
  if (!currentUser) {
    return <Landing />;
  }

  // Maintenance mode locks out non-admin users.
  if (siteSettings?.maintenanceMode && !isAdmin(currentUser)) {
    return (
      <div className="min-h-screen flex flex-col bg-gray-50 dark:bg-[#0a1a0f] text-gray-900 dark:text-gray-100 transition-colors">
        <Topbar hideSidebarToggle sidebarCollapsed onToggleSidebar={() => {}} />
        <main className="flex-1 pt-[56px] flex items-center justify-center">
          <MaintenanceScreen />
        </main>
        <Footer />
      </div>
    );
  }

  return (
    <div className="min-h-screen flex flex-col bg-gray-50 dark:bg-[#0a1a0f] text-gray-900 dark:text-gray-100 transition-colors">
      <SiteMeta />
      <Topbar hideSidebarToggle sidebarCollapsed onToggleSidebar={() => setSidebarCollapsed((v) => !v)} />

      <main className="flex-1 pt-[56px]">
        <div className="max-w-[1400px] mx-auto px-3 md:px-5 py-5">
          <AnnouncementBanner />
          <BannerSlider />
          <GeneratorWorkbench />
          <AdSlot slotId="dashboard-mid" />
        </div>
        <Footer />
      </main>
    </div>
  );
}
