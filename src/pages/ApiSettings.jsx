import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, Key, Check, Eye, EyeOff, Zap, Sparkles, Bot, ExternalLink } from 'lucide-react';
import { getApiKeys, saveApiKeys, getSelectedProvider, setSelectedProvider } from '../services/aiApi';

const PROVIDERS = [
  {
    id: 'groq',
    name: 'Groq',
    icon: Zap,
    color: 'orange',
    description: 'Fast inference with Llama 3.2 Vision',
    model: 'llama-3.2-90b-vision-preview',
    docsUrl: 'https://console.groq.com/keys',
    free: true,
  },
  {
    id: 'gemini',
    name: 'Google Gemini',
    icon: Sparkles,
    color: 'blue',
    description: 'Google AI with Gemini 2.0 Flash',
    model: 'gemini-2.0-flash',
    docsUrl: 'https://aistudio.google.com/apikey',
    free: true,
  },
  {
    id: 'chatgpt',
    name: 'ChatGPT',
    icon: Bot,
    color: 'green',
    description: 'OpenAI GPT-4o Mini vision',
    model: 'gpt-4o-mini',
    docsUrl: 'https://platform.openai.com/api-keys',
    free: false,
  },
];

const colorMap = {
  orange: {
    bg: 'bg-orange-500/15',
    text: 'text-orange-400',
    border: 'border-orange-500/30',
    activeBorder: 'border-orange-500/60',
    glow: 'shadow-[0_0_15px_rgba(249,115,22,0.15)]',
  },
  blue: {
    bg: 'bg-blue-500/15',
    text: 'text-blue-400',
    border: 'border-blue-500/30',
    activeBorder: 'border-blue-500/60',
    glow: 'shadow-[0_0_15px_rgba(59,130,246,0.15)]',
  },
  green: {
    bg: 'bg-emerald-500/15',
    text: 'text-emerald-400',
    border: 'border-emerald-500/30',
    activeBorder: 'border-emerald-500/60',
    glow: 'shadow-[0_0_15px_rgba(16,185,129,0.15)]',
  },
};

export default function ApiSettings() {
  const [keys, setKeys] = useState({});
  const [selected, setSelected] = useState('groq');
  const [showKeys, setShowKeys] = useState({});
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

  function maskKey(key) {
    if (!key) return '';
    if (key.length <= 8) return '****';
    return key.slice(0, 4) + '****' + key.slice(-4);
  }

  return (
    <div className="min-h-screen bg-dark-900 relative">
      <div className="fixed inset-0 bg-gradient-to-br from-blue-950/20 via-dark-900 to-purple-950/10 pointer-events-none" />

      <div className="relative z-10 max-w-2xl mx-auto px-4 py-8">
        <Link
          to="/"
          className="inline-flex items-center gap-2 text-slate-400 hover:text-slate-200 text-sm mb-8 transition-colors"
        >
          <ArrowLeft size={16} />
          Back to Dashboard
        </Link>

        <div className="mb-8">
          <h1 className="text-2xl font-bold text-white mb-2">API Settings</h1>
          <p className="text-slate-500 text-sm">Configure your AI provider keys for metadata generation</p>
        </div>

        {/* Provider Selection */}
        <div className="mb-8">
          <h2 className="text-sm font-semibold text-slate-400 uppercase tracking-wider mb-4">Select Provider</h2>
          <div className="grid gap-3">
            {PROVIDERS.map((provider) => {
              const Icon = provider.icon;
              const c = colorMap[provider.color];
              const isActive = selected === provider.id;
              return (
                <button
                  key={provider.id}
                  onClick={() => setSelected(provider.id)}
                  className={`w-full flex items-center gap-4 p-4 rounded-xl border transition-all duration-200 text-left ${
                    isActive
                      ? `${c.bg} ${c.activeBorder} ${c.glow} border`
                      : 'bg-dark-800/50 border-slate-700/30 hover:border-slate-600/50'
                  }`}
                >
                  <div className={`p-2.5 rounded-lg ${c.bg}`}>
                    <Icon size={20} className={c.text} />
                  </div>
                  <div className="flex-1">
                    <div className="flex items-center gap-2">
                      <span className={`font-medium ${isActive ? c.text : 'text-slate-300'}`}>
                        {provider.name}
                      </span>
                      {provider.free && (
                        <span className="text-[10px] px-1.5 py-0.5 rounded bg-emerald-500/20 text-emerald-400 font-medium uppercase">
                          Free Tier
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-slate-500 mt-0.5">{provider.description}</p>
                    <p className="text-[10px] text-slate-600 mt-1">Model: {provider.model}</p>
                  </div>
                  {isActive && (
                    <div className={`p-1 rounded-full ${c.bg}`}>
                      <Check size={14} className={c.text} />
                    </div>
                  )}
                </button>
              );
            })}
          </div>
        </div>

        {/* API Keys */}
        <div className="mb-8">
          <h2 className="text-sm font-semibold text-slate-400 uppercase tracking-wider mb-4">API Keys</h2>
          <div className="space-y-4">
            {PROVIDERS.map((provider) => {
              const c = colorMap[provider.color];
              return (
                <div key={provider.id} className="rounded-xl bg-dark-800/50 border border-slate-700/30 p-4">
                  <div className="flex items-center justify-between mb-3">
                    <span className="text-sm font-medium text-slate-300">{provider.name} API Key</span>
                    <a
                      href={provider.docsUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className={`flex items-center gap-1 text-xs ${c.text} hover:underline`}
                    >
                      Get Key <ExternalLink size={10} />
                    </a>
                  </div>
                  <div className="relative">
                    <Key size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-600" />
                    <input
                      type={showKeys[provider.id] ? 'text' : 'password'}
                      value={keys[provider.id] || ''}
                      onChange={(e) => setKeys({ ...keys, [provider.id]: e.target.value })}
                      placeholder={`Enter your ${provider.name} API key`}
                      className="w-full pl-9 pr-10 py-2.5 bg-dark-700/50 border border-slate-700/50 rounded-lg text-sm text-white placeholder-slate-600 focus:outline-none focus:border-blue-500/50 transition-all"
                    />
                    <button
                      type="button"
                      onClick={() => setShowKeys({ ...showKeys, [provider.id]: !showKeys[provider.id] })}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-600 hover:text-slate-400 transition-colors"
                    >
                      {showKeys[provider.id] ? <EyeOff size={14} /> : <Eye size={14} />}
                    </button>
                  </div>
                  {keys[provider.id] && !showKeys[provider.id] && (
                    <p className="text-xs text-slate-600 mt-2">Saved: {maskKey(keys[provider.id])}</p>
                  )}
                </div>
              );
            })}
          </div>
        </div>

        {/* Save Button */}
        <button
          onClick={handleSave}
          className={`w-full flex items-center justify-center gap-2 py-3 rounded-xl font-medium text-sm transition-all duration-200 ${
            saved
              ? 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/30'
              : 'bg-gradient-to-r from-blue-600 to-purple-600 text-white hover:opacity-90 shadow-[0_0_20px_rgba(59,130,246,0.2)]'
          }`}
        >
          {saved ? (
            <>
              <Check size={16} />
              Settings Saved!
            </>
          ) : (
            'Save Settings'
          )}
        </button>
      </div>
    </div>
  );
}
