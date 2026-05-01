import React, { useState } from 'react';
import Topbar from '../components/Topbar';
import Sidebar from '../components/Sidebar';
import PlatformSelector from '../components/PlatformSelector';
import UploadCard from '../components/UploadCard';
import Footer from '../components/Footer';
import AnnouncementBanner from '../components/AnnouncementBanner';
import BannerSlider from '../components/BannerSlider';
import AdSlot from '../components/AdSlot';
import SiteMeta from '../components/SiteMeta';
import Landing from './Landing';
import MaintenanceScreen from '../components/MaintenanceScreen';
import { useAuth } from '../contexts/AuthContext';
import { useSiteSettings } from '../contexts/SettingsContext';
import { isAdmin } from '../services/userService';

const defaultSettings = {
  titleMin: 8, titleMax: 22,
  kwMin: 43, kwMax: 48,
  descMin: 12, descMax: 30,
  singleWordKw: false, silhouette: false,
  useCustomPrompt: false, customPrompt: '',
  transparent: false, prohibitedWords: false,
};

export default function Dashboard() {
  const { currentUser } = useAuth();
  const { settings: siteSettings } = useSiteSettings();
  const [mode, setMode] = useState('metadata');
  const [platform, setPlatform] = useState('adobestock');
  const [settings, setSettings] = useState(() => {
    try {
      const saved = localStorage.getItem('csvtree_settings');
      return saved ? { ...defaultSettings, ...JSON.parse(saved) } : defaultSettings;
    } catch { return defaultSettings; }
  });
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);

  function updateSetting(key, value) {
    setSettings((prev) => {
      const next = { ...prev, [key]: value };
      localStorage.setItem('csvtree_settings', JSON.stringify(next));
      return next;
    });
  }

  // Logged-out users see the public marketing landing page rather than the
  // workbench. Admins always have access to keep diagnostics easy.
  if (!currentUser) {
    return <Landing />;
  }

  // Maintenance mode locks out non-admin users with a friendly message.
  // We keep the Topbar mounted so admin can still sign in / navigate to /admin
  // and disable maintenance mode without being trapped on a dead-end screen.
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
      <Topbar sidebarCollapsed={sidebarCollapsed} onToggleSidebar={() => setSidebarCollapsed(!sidebarCollapsed)} />
      <Sidebar mode={mode} setMode={setMode} settings={settings} updateSetting={updateSetting} collapsed={sidebarCollapsed} onToggle={() => setSidebarCollapsed(!sidebarCollapsed)} />

      <main className={`flex-1 pt-[56px] transition-all duration-300 ${sidebarCollapsed ? 'lg:ml-0' : 'lg:ml-[200px]'}`}>
        <div className="max-w-4xl mx-auto px-4 py-6">
          <AnnouncementBanner />
          <BannerSlider />

          {mode === 'metadata' && <PlatformSelector selected={platform} onSelect={setPlatform} />}

          <UploadCard mode={mode} settings={settings} platform={platform} />

          <AdSlot slotId="dashboard-mid" />

          <AdSlot slotId="dashboard-bottom" />
        </div>

        <Footer />
      </main>
    </div>
  );
}
