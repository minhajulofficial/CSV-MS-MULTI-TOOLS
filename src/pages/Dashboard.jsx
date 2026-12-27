import React from 'react';
import Topbar from '../components/Topbar';
import ToolNav from '../components/ToolNav';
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
import { getToolSeo } from '../data/toolSeo';
import { useToolGate } from '../hooks/useToolGate';
import ToolGateBanner from '../components/ToolGateBanner';

export default function Dashboard() {
  const { currentUser } = useAuth();
  const { settings: siteSettings } = useSiteSettings();

  const generatorMeta = getToolSeo('generator') || {};
  const gate = useToolGate('generator');

  // Logged-out users see the public marketing landing page.
  if (!currentUser) {
    return <Landing />;
  }

  // Maintenance mode locks out non-admin users.
  if (siteSettings?.maintenanceMode && !isAdmin(currentUser)) {
    return (
      <div className="min-h-screen flex flex-col bg-gray-50 dark:bg-[#0a1a0f] text-gray-900 dark:text-gray-100 transition-colors">
        <ToolNav />
        <Topbar hideSidebarToggle withToolNav onToggleSidebar={() => {}} />
        <main className="flex-1 pt-[56px] lg:pl-[var(--toolnav-w,220px)] flex items-center justify-center">
          <MaintenanceScreen />
        </main>
        <Footer />
      </div>
    );
  }

  return (
    <div className="min-h-screen flex flex-col bg-gray-50 dark:bg-[#0a1a0f] text-gray-900 dark:text-gray-100 transition-colors">
      <SiteMeta {...generatorMeta} />
      <ToolNav />
      <Topbar hideSidebarToggle withToolNav onToggleSidebar={() => {}} />

      <main className="flex-1 pt-[56px] lg:pl-[var(--toolnav-w,220px)]">
        <AdSlot slotId="tools-top" />
        <div className="max-w-[1400px] mx-auto px-3 md:px-5 py-5 page-enter">
          <AnnouncementBanner />
          <BannerSlider />
          {gate.reason === 'api-onboarding-required' ? (
            <div className="max-w-[720px] mx-auto py-10">
              <ToolGateBanner gate={gate} toolLabel="Metadata Generator" />
            </div>
          ) : (
            <GeneratorWorkbench />
          )}
          <AdSlot slotId="dashboard-mid" />
        </div>
        <AdSlot slotId="tools-bottom" />
        <Footer />
      </main>
    </div>
  );
}
