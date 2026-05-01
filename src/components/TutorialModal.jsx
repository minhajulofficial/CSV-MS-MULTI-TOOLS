import React, { useState } from 'react';
import { X, Upload, Wand2, Download, Settings, ChevronLeft, ChevronRight } from 'lucide-react';

const steps = [
  {
    icon: Upload,
    title: 'Upload Your Files',
    description: 'Drag and drop your images, vectors, or videos into the upload area. You can upload multiple files at once for batch processing.',
    color: 'blue',
  },
  {
    icon: Settings,
    title: 'Customize Settings',
    description: 'Use the sidebar to adjust metadata parameters: title length, keyword count, description length, and toggle options like single-word keywords or silhouette detection.',
    color: 'purple',
  },
  {
    icon: Wand2,
    title: 'Generate Metadata',
    description: 'Click "Generate" to create optimized titles, descriptions, and keywords. Our AI analyzes your images and generates platform-specific metadata.',
    color: 'pink',
  },
  {
    icon: Download,
    title: 'Export & Use',
    description: 'Copy individual fields or export all metadata as CSV. Your generation history is saved automatically for future reference.',
    color: 'emerald',
  },
];

const colorClasses = {
  blue: { bg: 'bg-blue-500/15', text: 'text-blue-400' },
  purple: { bg: 'bg-purple-500/15', text: 'text-purple-400' },
  pink: { bg: 'bg-pink-500/15', text: 'text-pink-400' },
  emerald: { bg: 'bg-emerald-500/15', text: 'text-emerald-400' },
};

export default function TutorialModal({ isOpen, onClose }) {
  const [currentStep, setCurrentStep] = useState(0);

  if (!isOpen) return null;

  const step = steps[currentStep];
  const Icon = step.icon;
  const colors = colorClasses[step.color];

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center px-4">
      <div className="absolute inset-0 bg-black/70 backdrop-blur-sm" onClick={onClose} />

      <div className="relative w-full max-w-lg rounded-2xl overflow-hidden">
        <div className="absolute inset-0 rounded-2xl p-[1px] bg-gradient-to-br from-blue-500/40 via-purple-500/20 to-pink-500/40">
          <div className="w-full h-full rounded-2xl bg-dark-800/98 backdrop-blur-sm" />
        </div>

        <div className="relative z-10 p-8">
          <button
            onClick={onClose}
            className="absolute top-4 right-4 p-1.5 rounded-lg text-slate-500 hover:text-white hover:bg-slate-700/50 transition-all"
          >
            <X size={18} />
          </button>

          <div className="text-center mb-8">
            <div className={`inline-flex items-center justify-center w-16 h-16 rounded-2xl ${colors.bg} mb-4`}>
              <Icon size={28} className={colors.text} />
            </div>
            <h2 className="text-xl font-bold text-white mb-2">{step.title}</h2>
            <p className="text-slate-400 text-sm leading-relaxed">{step.description}</p>
          </div>

          {/* Step indicators */}
          <div className="flex justify-center gap-2 mb-6">
            {steps.map((_, i) => (
              <button
                key={i}
                onClick={() => setCurrentStep(i)}
                className={`w-2.5 h-2.5 rounded-full transition-all ${
                  i === currentStep ? 'bg-blue-400 w-8' : 'bg-slate-700 hover:bg-slate-600'
                }`}
              />
            ))}
          </div>

          <div className="flex items-center justify-between">
            <button
              onClick={() => setCurrentStep((s) => Math.max(0, s - 1))}
              disabled={currentStep === 0}
              className="flex items-center gap-1 px-4 py-2 rounded-xl text-sm text-slate-400 hover:text-white disabled:opacity-30 transition-all"
            >
              <ChevronLeft size={16} />
              Back
            </button>

            {currentStep < steps.length - 1 ? (
              <button
                onClick={() => setCurrentStep((s) => s + 1)}
                className="flex items-center gap-1 px-5 py-2.5 rounded-xl text-sm font-medium bg-gradient-to-r from-blue-600 to-purple-600 text-white hover:opacity-90 transition-all"
              >
                Next
                <ChevronRight size={16} />
              </button>
            ) : (
              <button
                onClick={onClose}
                className="flex items-center gap-1 px-5 py-2.5 rounded-xl text-sm font-medium bg-gradient-to-r from-blue-600 to-purple-600 text-white hover:opacity-90 transition-all"
              >
                Get Started
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
