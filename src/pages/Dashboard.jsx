import React, { useState, useEffect, useCallback } from 'react';
import { doc, getDoc, setDoc } from 'firebase/firestore';
import { db } from '../firebase/config';
import { useAuth } from '../contexts/AuthContext';
import Sidebar, { SidebarToggle } from '../components/Sidebar';
import Topbar from '../components/Topbar';
import PlatformSelector from '../components/PlatformSelector';
import UploadCard from '../components/UploadCard';
import { AdBannerHorizontal } from '../components/AdBanner';

const DEFAULT_OPTIONS = {
  mode: 'metadata',
  platform: 'general',
  titleMin: 8,
  titleMax: 22,
  kwMin: 40,
  kwMax: 50,
  descMin: 10,
  descMax: 30,
  singleWordKw: true,
  silhouette: true,
  transparent: true,
  customPrompt: '',
  _customPromptEnabled: false,
};

export default function Dashboard() {
  const { currentUser } = useAuth();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [options, setOptions] = useState(DEFAULT_OPTIONS);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    async function loadSettings() {
      if (!currentUser) return;
      try {
        const snap = await getDoc(doc(db, 'users', currentUser.uid, 'settings', 'generator'));
        if (snap.exists()) {
          setOptions((prev) => ({ ...prev, ...snap.data() }));
        }
      } catch (err) {
        console.error('Failed to load settings:', err);
      }
      setLoaded(true);
    }
    loadSettings();
  }, [currentUser]);

  const saveSettings = useCallback(
    (newOptions) => {
      if (!currentUser || !loaded) return;
      const { _customPromptEnabled, ...toSave } = newOptions;
      setDoc(doc(db, 'users', currentUser.uid, 'settings', 'generator'), toSave, { merge: true }).catch((err) =>
        console.error('Failed to save settings:', err)
      );
    },
    [currentUser, loaded]
  );

  function handleSetOptions(updater) {
    setOptions((prev) => {
      const next = typeof updater === 'function' ? updater(prev) : updater;
      saveSettings(next);
      return next;
    });
  }

  return (
    <div className="min-h-screen bg-dark-900">
      <div className="fixed inset-0 bg-gradient-to-br from-blue-950/20 via-dark-900 to-purple-950/10 pointer-events-none" />

      <SidebarToggle onClick={() => setSidebarOpen(true)} />

      <Sidebar
        isOpen={sidebarOpen}
        onClose={() => setSidebarOpen(false)}
        options={options}
        setOptions={handleSetOptions}
      />

      <Topbar />

      <main className="lg:ml-[280px] pt-[70px] relative z-10">
        <div className="flex flex-col items-center justify-center min-h-[calc(100vh-70px)] py-8">
          <div className="w-full max-w-4xl mb-4">
            <PlatformSelector
              active={options.platform}
              onChange={(p) => handleSetOptions((prev) => ({ ...prev, platform: p }))}
            />
          </div>

          <AdBannerHorizontal />

          <UploadCard options={options} />

          <AdBannerHorizontal />
        </div>
      </main>
    </div>
  );
}
