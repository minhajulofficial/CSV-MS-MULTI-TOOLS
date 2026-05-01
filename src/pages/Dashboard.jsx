import React, { useState, useEffect, useCallback } from 'react';
import { doc, getDoc, setDoc, collection, addDoc, serverTimestamp } from 'firebase/firestore';
import { db } from '../firebase/config';
import { useAuth } from '../contexts/AuthContext';
import Sidebar, { SidebarToggle } from '../components/Sidebar';
import Topbar from '../components/Topbar';
import PlatformSelector from '../components/PlatformSelector';
import UploadCard from '../components/UploadCard';
import MetadataResults from '../components/MetadataResults';
import TutorialModal from '../components/TutorialModal';
import AdBanner from '../components/AdBanner';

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

const SAMPLE_WORDS = [
  'nature', 'landscape', 'beautiful', 'scenic', 'outdoor', 'travel', 'sunset', 'mountain',
  'forest', 'river', 'ocean', 'sky', 'cloud', 'flower', 'garden', 'tree', 'field', 'meadow',
  'wildlife', 'animal', 'bird', 'lake', 'waterfall', 'beach', 'tropical', 'winter', 'autumn',
  'spring', 'summer', 'sunrise', 'panoramic', 'vibrant', 'serene', 'peaceful', 'majestic',
  'dramatic', 'colorful', 'natural', 'environment', 'ecology', 'green', 'fresh', 'wild',
  'adventure', 'explore', 'journey', 'destination', 'vacation', 'holiday', 'resort',
  'abstract', 'modern', 'design', 'creative', 'artistic', 'minimal', 'elegant', 'luxury',
  'professional', 'business', 'corporate', 'technology', 'digital', 'innovation', 'concept',
  'background', 'texture', 'pattern', 'wallpaper', 'illustration', 'graphic', 'vector',
  'portrait', 'lifestyle', 'fashion', 'urban', 'city', 'architecture', 'building', 'street',
];

function generateMockMetadata(fileName, options) {
  const shuffle = (arr) => [...arr].sort(() => Math.random() - 0.5);
  const pick = (arr, n) => shuffle(arr).slice(0, n);
  const titleWordCount = options.titleMin + Math.floor(Math.random() * (options.titleMax - options.titleMin + 1));
  const kwCount = options.kwMin + Math.floor(Math.random() * (options.kwMax - options.kwMin + 1));
  const descWordCount = options.descMin + Math.floor(Math.random() * (options.descMax - options.descMin + 1));

  const baseName = fileName.replace(/\.[^.]+$/, '').replace(/[-_]/g, ' ');
  const titleWords = pick(SAMPLE_WORDS, titleWordCount);
  titleWords[0] = titleWords[0].charAt(0).toUpperCase() + titleWords[0].slice(1);
  const title = titleWords.join(' ');

  let keywords = pick(SAMPLE_WORDS, kwCount);
  if (options.singleWordKw) {
    keywords = keywords.filter((w) => !w.includes(' '));
  }
  if (keywords.length < options.kwMin) {
    const extra = pick(SAMPLE_WORDS.filter((w) => !keywords.includes(w)), options.kwMin - keywords.length);
    keywords = [...keywords, ...extra];
  }

  const descWords = pick(SAMPLE_WORDS, descWordCount);
  const description = descWords.join(' ') + '. ' + baseName + ' stock photo for commercial use.';

  return { title, keywords, description };
}

export default function Dashboard() {
  const { currentUser, credits, isAdmin, spendCredits } = useAuth();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [options, setOptions] = useState(DEFAULT_OPTIONS);
  const [loaded, setLoaded] = useState(false);
  const [files, setFiles] = useState([]);
  const [results, setResults] = useState([]);
  const [generating, setGenerating] = useState(false);
  const [tutorialOpen, setTutorialOpen] = useState(false);
  const [creditError, setCreditError] = useState('');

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

  function handleFilesSelected(newFiles) {
    setFiles((prev) => [...prev, ...newFiles]);
    setCreditError('');
  }

  function handleRemoveFile(fileToRemove) {
    setFiles((prev) => prev.filter((f) => f !== fileToRemove));
  }

  async function handleGenerate() {
    if (files.length === 0) return;
    setCreditError('');

    const cost = files.length;
    if (!isAdmin && credits < cost) {
      setCreditError(`Not enough credits. You need ${cost} credit${cost !== 1 ? 's' : ''} but have ${credits}. Upgrade your plan or wait for daily refresh.`);
      return;
    }

    setGenerating(true);

    const hasCredits = await spendCredits(cost);
    if (!hasCredits) {
      setCreditError('Not enough credits to generate metadata.');
      setGenerating(false);
      return;
    }

    await new Promise((r) => setTimeout(r, 1500 + Math.random() * 1000));

    const newResults = files.map((file, i) => {
      const metadata = generateMockMetadata(file.name, options);
      const previewUrl = file.type.startsWith('image/') ? URL.createObjectURL(file) : null;

      return {
        id: `${Date.now()}-${i}`,
        fileName: file.name,
        platform: options.platform,
        previewUrl,
        ...metadata,
      };
    });

    setResults(newResults);
    setGenerating(false);

    if (currentUser) {
      for (const result of newResults) {
        try {
          const { previewUrl, id, ...toSave } = result;
          await addDoc(collection(db, 'users', currentUser.uid, 'history'), {
            ...toSave,
            createdAt: serverTimestamp(),
          });
        } catch (err) {
          console.error('Failed to save to history:', err);
        }
      }
    }
  }

  function handleRemoveResult(resultId) {
    setResults((prev) => prev.filter((r) => r.id !== resultId));
  }

  function handleClearResults() {
    setResults([]);
    setFiles([]);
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

      <Topbar onTutorialOpen={() => setTutorialOpen(true)} />
      <TutorialModal isOpen={tutorialOpen} onClose={() => setTutorialOpen(false)} />

      <main className="lg:ml-[280px] pt-[70px] relative z-10">
        <div className="flex flex-col items-center justify-center min-h-[calc(100vh-70px)] py-8">
          {/* Top Ad Banner */}
          <div className="w-full max-w-4xl mb-4 px-4">
            <AdBanner variant="leaderboard" adSlot="dashboard-top" />
          </div>

          <div className="w-full max-w-4xl mb-8">
            <PlatformSelector
              active={options.platform}
              onChange={(p) => handleSetOptions((prev) => ({ ...prev, platform: p }))}
            />
          </div>

          {/* Credit cost info */}
          {files.length > 0 && !isAdmin && (
            <div className="w-full max-w-[700px] mx-auto px-4 mb-4">
              <div className="flex items-center justify-center gap-2 text-xs text-slate-500">
                <span>Cost: {files.length} credit{files.length !== 1 ? 's' : ''}</span>
                <span>&middot;</span>
                <span>Available: {credits} credits</span>
              </div>
            </div>
          )}

          {creditError && (
            <div className="w-full max-w-[700px] mx-auto px-4 mb-4">
              <div className="px-4 py-3 rounded-xl bg-red-500/10 border border-red-500/30 text-red-400 text-sm text-center">
                {creditError}
              </div>
            </div>
          )}

          <UploadCard
            onFilesSelected={handleFilesSelected}
            files={files}
            onRemoveFile={handleRemoveFile}
            onGenerate={handleGenerate}
            generating={generating}
          />
          <MetadataResults
            results={results}
            onRemove={handleRemoveResult}
            onClearAll={handleClearResults}
            loading={generating}
          />

          {/* Bottom Ad Banner */}
          <div className="w-full max-w-4xl mt-8 px-4">
            <AdBanner variant="banner" adSlot="dashboard-bottom" />
          </div>
        </div>
      </main>
    </div>
  );
}
