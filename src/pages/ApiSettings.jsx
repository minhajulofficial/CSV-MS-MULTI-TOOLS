import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, Key, Eye, EyeOff, Check, ExternalLink, Zap } from 'lucide-react';
import { getApiKeys, saveApiKeys, getSelectedProvider, setSelectedProvider } from '../services/aiApi';
import SiteMeta from '../components/SiteMeta';

const providers = [
  { id: 'groq', name: 'Groq', model: 'meta-llama/llama-4-scout-17b-16e-instruct', description: 'Fast inference with Llama 4 Scout vision. Free tier available.', docsUrl: 'https://console.groq.com/keys', free: true },
  { id: 'gemini', name: 'Google Gemini', model: 'gemini-2.0-flash', description: 'Google AI with Gemini 2.0 Flash. Free tier available.', docsUrl: 'https://aistudio.google.com/app/apikey', free: true },
  { id: 'chatgpt', name: 'ChatGPT', model: 'gpt-4o-mini', description: 'OpenAI GPT-4o Mini for accurate metadata.', docsUrl: 'https://platform.openai.com/api-keys', free: false },
];

function maskKey(key) {
  if (!key || key.length < 10) return key || '';
  return key.slice(0, 4) + '*'.repeat(key.length - 8) + key.slice(-4);
}

export default function ApiSettings() {
  const [keys, setKeys] = useState({ groq: '', gemini: '', chatgpt: '' });
  const [selected, setSelected] = useState('groq');
  const [showKey, setShowKey] = useState({});
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    setKeys(getApiKeys());
    setSelected(getSelectedProvider());
  }, []);

  function handleSave() {
    saveApiKeys(keys);
    setSelectedProvider(selected);
    setSaved(true);
    setTimeout(() => setSaved(false), 2000);
  }

  return (
    <div className="min-h-screen bg-gray-50 dark:bg-[#0a1a0f] text-gray-900 dark:text-gray-100 transition-colors">
      <SiteMeta title="API Settings" noindex />
      <div className="max-w-2xl mx-auto px-4 py-8">
        <Link to="/" className="inline-flex items-center gap-2 text-gray-500 hover:text-gray-700 dark:text-gray-400 dark:hover:text-gray-200 text-sm mb-8 transition-colors">
          <ArrowLeft size={16} /> Back to Dashboard
        </Link>

        <div className="flex items-center gap-3 mb-6">
          <div className="p-2.5 rounded-lg bg-green-100 dark:bg-green-900/30">
            <Key size={20} className="text-green-600 dark:text-green-400" />
          </div>
          <div>
            <h1 className="text-2xl font-bold">API Settings</h1>
            <p className="text-gray-500 dark:text-gray-400 text-sm">Configure your AI provider API keys</p>
          </div>
        </div>

        <div className="space-y-3 mb-6">
          {providers.map((provider) => (
            <div key={provider.id} onClick={() => setSelected(provider.id)}
              className={`rounded-xl p-4 cursor-pointer border transition-all ${
                selected === provider.id ? 'bg-green-50 dark:bg-green-900/20 border-green-300 dark:border-green-800' : 'bg-white dark:bg-gray-800/50 border-gray-200 dark:border-gray-700 hover:border-green-300'
              }`}>
              <div className="flex items-center justify-between mb-1">
                <div className="flex items-center gap-2">
                  <Zap size={14} className={selected === provider.id ? 'text-green-500' : 'text-gray-400'} />
                  <span className="text-sm font-semibold">{provider.name}</span>
                  {provider.free && <span className="text-[9px] px-1.5 py-0.5 rounded bg-green-100 dark:bg-green-900/30 text-green-600 dark:text-green-400 font-bold uppercase">Free</span>}
                </div>
                <div className={`w-4 h-4 rounded-full border-2 flex items-center justify-center ${selected === provider.id ? 'border-green-500' : 'border-gray-300 dark:border-gray-600'}`}>
                  {selected === provider.id && <div className="w-2 h-2 rounded-full bg-green-500" />}
                </div>
              </div>
              <p className="text-xs text-gray-500 ml-6">{provider.description}</p>
              <p className="text-[10px] text-gray-400 ml-6 mt-0.5">Model: {provider.model}</p>
            </div>
          ))}
        </div>

        <div className="rounded-xl bg-white dark:bg-gray-800/50 border border-gray-200 dark:border-gray-700 p-5 mb-6">
          <h2 className="text-sm font-semibold mb-4">API Keys</h2>
          <div className="space-y-4">
            {providers.map((provider) => (
              <div key={provider.id}>
                <div className="flex items-center justify-between mb-1.5">
                  <label className="text-xs text-gray-500 font-semibold uppercase tracking-wider">{provider.name} API Key</label>
                  <a href={provider.docsUrl} target="_blank" rel="noopener noreferrer" className="flex items-center gap-1 text-[10px] text-green-500 hover:text-green-600 font-semibold transition-colors">
                    Get Key <ExternalLink size={9} />
                  </a>
                </div>
                <div className="relative">
                  <input
                    type={showKey[provider.id] ? 'text' : 'password'}
                    value={showKey[provider.id] ? keys[provider.id] || '' : maskKey(keys[provider.id])}
                    onChange={(e) => setKeys((prev) => ({ ...prev, [provider.id]: e.target.value }))}
                    onFocus={() => setShowKey((prev) => ({ ...prev, [provider.id]: true }))}
                    placeholder={`Enter ${provider.name} API key`}
                    className="w-full pr-9 pl-3 py-2.5 bg-gray-50 dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-lg text-xs placeholder-gray-400 focus:outline-none focus:border-green-500 transition-all font-mono"
                  />
                  <button onClick={() => setShowKey((prev) => ({ ...prev, [provider.id]: !prev[provider.id] }))}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600 dark:hover:text-gray-300 transition-colors">
                    {showKey[provider.id] ? <EyeOff size={13} /> : <Eye size={13} />}
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>

        <button onClick={handleSave}
          className="w-full py-3 rounded-xl text-sm font-bold uppercase tracking-wider bg-green-500 hover:bg-green-600 text-white flex items-center justify-center gap-2 transition-all">
          {saved ? <><Check size={14} /> Saved!</> : 'Save Settings'}
        </button>
      </div>
    </div>
  );
}
