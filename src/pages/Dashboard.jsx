import React, { useState, useEffect, useCallback } from 'react';
import { doc, getDoc, setDoc } from 'firebase/firestore';
import { db } from '../firebase/config';
import { useAuth } from '../contexts/AuthContext';
import { getApiKeys, getSelectedProvider } from '../services/aiApi';
import Sidebar, { SidebarToggle } from '../components/Sidebar';
import Topbar from '../components/Topbar';
import PlatformSelector from '../components/PlatformSelector';
import UploadCard from '../components/UploadCard';
import { AdBannerHorizontal } from '../components/AdBanner';
import { AlertCircle } from 'lucide-react';

const DEFAULT_OPTIONS = {
  mode: 'metadata',
  platform: 'general',
  titleMin: 8,
  titleMax: 22,
  kwMin: 43,
  kwMax: 48,
  descMin: 12,
  descMax: 30,
  singleWordKw: true,
  silhouette: true,
  transparent: true,
  customPrompt: '',
  _customPromptEnabled: true,
  prohibitedWords: true,
};

export default function Dashboard() {
  const { currentUser } = useAuth();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [options, setOptions] = useState(DEFAULT_OPTIONS);
  const [loaded, setLoaded] = useState(false);
  const [toast, setToast] = useState('');

  useEffect(() => {
    const keys = getApiKeys();
    const provider = getSelectedProvider();
    if (!keys[provider]) {
      setToast(`Please set your ${provider.charAt(0).toUpperCase() + provider.slice(1)} API key to use the application`);
    }
  }, []);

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
      <SidebarToggle onClick={() => setSidebarOpen(true)} />

      {!sidebarCollapsed && (
        <Sidebar
          isOpen={sidebarOpen}
          onClose={() => setSidebarOpen(false)}
          options={options}
          setOptions={handleSetOptions}
        />
      )}

      <Topbar
        sidebarCollapsed={sidebarCollapsed}
        onToggleSidebar={() => setSidebarCollapsed(!sidebarCollapsed)}
      />

      <main className={`${sidebarCollapsed ? '' : 'lg:ml-[210px]'} pt-[60px] relative transition-all duration-300`}>
        <div className="flex flex-col items-center justify-center min-h-[calc(100vh-60px)] py-6">
          <div className="w-full max-w-3xl mb-3">
            <PlatformSelector
              active={options.platform}
              onChange={(p) => handleSetOptions((prev) => ({ ...prev, platform: p }))}
            />
          </div>

          <UploadCard options={options} />

          <AdBannerHorizontal />

          <p className="text-sm text-slate-500 font-medium text-center mt-2">
            Process Unlimited images in a Single Action
          </p>
        </div>
      </main>

      {/* Toast notification */}
      {toast && (
        <div className="fixed bottom-6 right-6 z-50 toast">
          <div className="flex items-center gap-2 px-4 py-3 rounded-xl bg-dark-700 border border-dark-600/30 shadow-xl max-w-sm">
            <AlertCircle size={16} className="text-slate-400 flex-shrink-0" />
            <p className="text-sm text-slate-300">{toast}</p>
            <button
              onClick={() => setToast('')}
              className="text-slate-500 hover:text-slate-300 ml-2 text-lg leading-none"
            >
              &times;
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
