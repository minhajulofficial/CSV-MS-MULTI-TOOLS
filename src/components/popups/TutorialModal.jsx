import React from 'react';
import { Upload, Shield, Sparkles, ImageIcon, Cpu, Settings, Zap, Layers, Download, Check, Play, X, BookOpen } from 'lucide-react';
import { useSiteSettings } from '../../contexts/SettingsContext';
import useEscapeKey from '../../hooks/useEscapeKey';

const ICONS = {
  upload: Upload,
  shield: Shield,
  sparkles: Sparkles,
  image: ImageIcon,
  cpu: Cpu,
  settings: Settings,
  zap: Zap,
  layers: Layers,
  download: Download,
  check: Check,
  play: Play,
  book: BookOpen,
};

export default function TutorialModal({ onClose }) {
  const { settings } = useSiteSettings();
  const tut = settings?.tutorial || {};
  useEscapeKey(onClose);
  if (tut.enabled === false) return null;

  const steps = (tut.steps || []).filter(Boolean);

  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center modal-overlay px-4" onClick={onClose}>
      <div className="absolute inset-0 bg-black/50 backdrop-blur-sm" />
      <div
        onClick={(e) => e.stopPropagation()}
        className="relative w-full max-w-xl rounded-2xl bg-gradient-to-b from-white to-gray-50 dark:from-gray-900 dark:to-gray-950 border border-gray-200 dark:border-gray-800 shadow-2xl overflow-hidden modal-content max-h-[90vh] flex flex-col"
      >
        <button
          onClick={onClose}
          aria-label="Close"
          className="absolute top-4 right-4 p-1.5 rounded-full bg-white/70 dark:bg-gray-800/70 text-gray-500 hover:text-gray-700 dark:hover:text-gray-200 transition-colors z-10"
        >
          <X size={16} />
        </button>

        <div className="px-7 pt-7 pb-5 flex-shrink-0">
          {tut.eyebrow && (
            <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-green-100 dark:bg-green-900/30 text-green-600 dark:text-green-400 text-[10px] font-bold uppercase tracking-[0.25em] mb-3">
              <Play size={10} /> {tut.eyebrow}
            </div>
          )}
          {tut.title && (
            <h2 className="text-2xl md:text-3xl font-extrabold uppercase italic tracking-tight text-gray-900 dark:text-white">
              {tut.title}
            </h2>
          )}
        </div>

        <div className="px-7 pb-6 space-y-3 overflow-y-auto">
          {steps.map((step, i) => {
            const Icon = ICONS[step.icon] || ICONS.sparkles;
            const num = String(i + 1).padStart(2, '0');
            return (
              <div key={step.id || i} className="flex items-start gap-3">
                <div className="w-12 h-12 rounded-xl bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 flex items-center justify-center flex-shrink-0">
                  <Icon size={18} className="text-green-500" />
                </div>
                <div className="flex-1 min-w-0 pt-0.5">
                  <div className="flex items-baseline gap-2">
                    <p className="text-sm font-extrabold uppercase tracking-wider text-gray-900 dark:text-white">{step.title || 'Step'}</p>
                    <span className="text-[10px] font-bold text-gray-300 dark:text-gray-600">#{num}</span>
                  </div>
                  {step.body && (
                    <p className="text-xs text-gray-500 dark:text-gray-400 leading-relaxed mt-0.5">
                      {step.body}
                    </p>
                  )}
                </div>
              </div>
            );
          })}
        </div>

        {tut.tip && (
          <div className="mx-7 mb-6 p-4 rounded-xl bg-green-50 dark:bg-green-900/20 border border-green-200 dark:border-green-800/60">
            <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-green-600 dark:text-green-400 mb-1 flex items-center gap-1">
              <Check size={11} /> Tip
            </p>
            <p className="text-xs text-gray-700 dark:text-gray-300 leading-relaxed">{tut.tip}</p>
          </div>
        )}

        <div className="border-t border-gray-200 dark:border-gray-800 px-7 py-4 bg-white dark:bg-gray-900">
          <button
            onClick={onClose}
            className="w-full py-3 rounded-xl bg-green-500 hover:bg-green-600 text-white text-xs font-bold uppercase tracking-wider transition-all"
          >
            Got it — let's go
          </button>
        </div>
      </div>
    </div>
  );
}
