import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, Key, Eye, EyeOff, Check, ExternalLink, Zap } from 'lucide-react';
import { getApiKeys, saveApiKeys, getSelectedProvider, setSelectedProvider } from '../services/aiApi';

const providers = [
  {
    id: 'groq',
    name: 'Groq',
    model: 'llama-3.2-90b-vision-preview',
    description: 'Fast inference with Llama 3.2 Vision. Free tier available.',
    docsUrl: 'https://console.groq.com/keys',
    free: true,
  },
  {
    id: 'gemini',
    name: 'Google Gemini',
    model: 'gemini-2.0-flash',
    description: 'Google AI with Gemini 2.0 Flash. Free tier available.',
    docsUrl: 'https://aistudio.google.com/app/apikey',
    free: true,
  },
  {
    id: 'chatgpt',
    name: 'ChatGPT',
    model: 'gpt-4o-mini',
    description: 'OpenAI GPT-4o Mini for accurate metadata.',
    docsUrl: 'https://platform.openai.com/api-keys',
    free: false,
  },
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
    <div className="min-h-screen bg-dark-900">
      <div className="max-w-2xl mx-auto px-4 py-8">
        <Link to="/" className="inline-flex items-center gap-2 text-slate-400 hover:text-slate-200 text-sm mb-8 transition-colors">
          <ArrowLeft size={16} /> Back to Dashboard
        </Link>

        <div className="flex items-center gap-3 mb-6">
          <div className="p-2.5 rounded-lg bg-cyan-500/15">
            <Key size={20} className="text-cyan-400" />
          </div>
          <div>
            <h1 className="text-2xl font-bold text-white">API Settings</h1>
            <p className="text-slate-500 text-sm">Configure your AI provider API keys</p>
          </div>
        </div>

        {/* Provider Selection */}
        <div className="space-y-3 mb-6">
          {providers.map((provider) => (
            <div
              key={provider.id}
              onClick={() => setSelected(provider.id)}
              className={`rounded-xl p-4 cursor-pointer border transition-all ${
                selected === provider.id
                  ? 'bg-cyan-500/10 border-cyan-500/30'
                  : 'bg-dark-800/60 border-dark-600/30 hover:border-dark-600/50'
              }`}
            >
              <div className="flex items-center justify-between mb-1">
                <div className="flex items-center gap-2">
                  <Zap size={14} className={selected === provider.id ? 'text-cyan-400' : 'text-slate-500'} />
                  <span className="text-sm font-semibold text-white">{provider.name}</span>
                  {provider.free && (
                    <span className="text-[9px] px-1.5 py-0.5 rounded bg-green-500/20 text-green-400 font-medium uppercase">Free</span>
                  )}
                </div>
                <div className={`w-4 h-4 rounded-full border-2 flex items-center justify-center ${
                  selected === provider.id ? 'border-cyan-400' : 'border-dark-600'
                }`}>
                  {selected === provider.id && <div className="w-2 h-2 rounded-full bg-cyan-400" />}
                </div>
              </div>
              <p className="text-xs text-slate-500 ml-6">{provider.description}</p>
              <p className="text-[10px] text-slate-600 ml-6 mt-0.5">Model: {provider.model}</p>
            </div>
          ))}
        </div>

        {/* API Keys */}
        <div className="rounded-xl bg-dark-800/60 border border-dark-600/30 p-5 mb-6">
          <h2 className="text-sm font-semibold text-white mb-4">API Keys</h2>
          <div className="space-y-4">
            {providers.map((provider) => (
              <div key={provider.id}>
                <div className="flex items-center justify-between mb-1.5">
                  <label className="text-xs text-slate-400">{provider.name} API Key</label>
                  <a
                    href={provider.docsUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex items-center gap-1 text-[10px] text-cyan-400 hover:text-cyan-300 transition-colors"
                  >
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
                    className="w-full pr-9 pl-3 py-2 bg-dark-700/50 border border-dark-600/30 rounded-lg text-xs text-white placeholder-slate-600 focus:outline-none focus:border-cyan-500/40 transition-all font-mono"
                  />
                  <button
                    onClick={() => setShowKey((prev) => ({ ...prev, [provider.id]: !prev[provider.id] }))}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-600 hover:text-slate-400 transition-colors"
                  >
                    {showKey[provider.id] ? <EyeOff size={13} /> : <Eye size={13} />}
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>

        <button
          onClick={handleSave}
          className="w-full py-2.5 rounded-xl text-sm font-medium bg-gradient-to-r from-cyan-600 to-blue-600 text-white hover:opacity-90 flex items-center justify-center gap-2 transition-all"
        >
          {saved ? <><Check size={14} /> Saved!</> : 'Save Settings'}
        </button>
      </div>
    </div>
  );
}
