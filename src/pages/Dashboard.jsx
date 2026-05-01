import React, { useState } from 'react';
import Topbar from '../components/Topbar';
import Sidebar from '../components/Sidebar';
import PlatformSelector from '../components/PlatformSelector';
import UploadCard from '../components/UploadCard';
import Footer from '../components/Footer';
import AnnouncementBanner from '../components/AnnouncementBanner';
import LandingHero from '../components/LandingHero';
import AuthModal from '../components/AuthModal';
import { useAuth } from '../contexts/AuthContext';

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
  const [mode, setMode] = useState('metadata');
  const [platform, setPlatform] = useState('adobestock');
  const [showAuth, setShowAuth] = useState(false);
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

  return (
    <div className="min-h-screen flex flex-col bg-gray-50 dark:bg-[#0a1a0f] text-gray-900 dark:text-gray-100 transition-colors">
      <Topbar sidebarCollapsed={sidebarCollapsed} onToggleSidebar={() => setSidebarCollapsed(!sidebarCollapsed)} />
      <Sidebar mode={mode} setMode={setMode} settings={settings} updateSetting={updateSetting} collapsed={sidebarCollapsed} onToggle={() => setSidebarCollapsed(!sidebarCollapsed)} />

      <main className={`flex-1 pt-[56px] transition-all duration-300 ${sidebarCollapsed ? 'lg:ml-0' : 'lg:ml-[200px]'}`}>
        <div className="max-w-4xl mx-auto px-4 py-6">
          <AnnouncementBanner />

          {!currentUser ? (
            <LandingHero onSignIn={() => setShowAuth(true)} />
          ) : (
            <div className="w-full h-24 md:h-32 rounded-2xl overflow-hidden mb-6 bg-gradient-to-r from-green-400 via-cyan-400 to-blue-400 relative">
              <div className="absolute inset-0 bg-gradient-to-t from-black/10 to-transparent" />
              <div className="absolute inset-0 opacity-30" style={{ backgroundImage: 'url("data:image/svg+xml,%3Csvg width=\'60\' height=\'60\' viewBox=\'0 0 60 60\' xmlns=\'http://www.w3.org/2000/svg\'%3E%3Cg fill=\'none\' fill-rule=\'evenodd\'%3E%3Cg fill=\'%23fff\' fill-opacity=\'0.15\'%3E%3Cpath d=\'M36 34v-4h-2v4h-4v2h4v4h2v-4h4v-2h-4zm0-30V0h-2v4h-4v2h4v4h2V6h4V4h-4zM6 34v-4H4v4H0v2h4v4h2v-4h4v-2H6zM6 4V0H4v4H0v2h4v4h2V6h4V4H6z\'/%3E%3C/g%3E%3C/g%3E%3C/svg%3E")' }} />
            </div>
          )}

          {mode === 'metadata' && <PlatformSelector selected={platform} onSelect={setPlatform} />}

          <UploadCard mode={mode} settings={settings} platform={platform} />
        </div>

        <Footer />
      </main>

      {showAuth && <AuthModal onClose={() => setShowAuth(false)} initialMode="signup" />}
    </div>
  );
}
