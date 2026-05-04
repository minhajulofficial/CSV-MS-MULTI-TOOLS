import React, { useState } from 'react';
import { X, ExternalLink, BookOpen, AlertTriangle, Languages, Sparkles } from 'lucide-react';
import useEscapeKey from '../hooks/useEscapeKey';
import { getProviderTutorial } from '../data/providerTutorials';

const LANG_LABELS = {
  en: 'English',
  bn: 'বাংলা',
};

const COPY = {
  en: {
    title: 'How to get your API key',
    summaryHeading: 'Overview',
    stepsHeading: 'Step-by-step',
    notesHeading: 'Good to know',
    keyFormatHeading: 'Key format',
    openDashboard: 'Open dashboard',
    openDocs: 'Read docs',
    close: 'Close',
    noTutorial: 'No tutorial available for this provider yet — see the official docs.',
  },
  bn: {
    title: 'API Key kivabe paben',
    summaryHeading: 'Sankhep',
    stepsHeading: 'Step-by-step',
    notesHeading: 'Mone rakhar moto',
    keyFormatHeading: 'Key format',
    openDashboard: 'Dashboard khulun',
    openDocs: 'Docs porun',
    close: 'Bondho',
    noTutorial: 'Ei provider er jonno tutorial ekhono nei — official docs dekhun.',
  },
};

export default function HowToGetApiModal({ open, providerId, providerName, onClose }) {
  const [lang, setLang] = useState('en');
  useEscapeKey(open ? onClose : undefined);

  if (!open) return null;
  const tutorial = providerId ? getProviderTutorial(providerId) : null;
  const copy = COPY[lang];
  const content = tutorial?.[lang];

  return (
    <div
      className="fixed inset-0 z-[80] bg-black/60 backdrop-blur-sm flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-2xl rounded-2xl bg-white dark:bg-gray-900 shadow-2xl border border-gray-200 dark:border-gray-800 overflow-hidden flex flex-col max-h-[90vh]"
      >
        <div className="flex items-center justify-between px-5 py-4 border-b border-gray-100 dark:border-gray-800 bg-gradient-to-r from-green-50 to-emerald-50 dark:from-green-900/20 dark:to-emerald-900/10">
          <div className="flex items-center gap-2 min-w-0">
            <div className="p-1.5 rounded-lg bg-green-100 dark:bg-green-900/40 shrink-0">
              <BookOpen size={16} className="text-green-600 dark:text-green-400" />
            </div>
            <div className="min-w-0">
              <p className="text-[10px] font-bold uppercase tracking-wider text-green-700 dark:text-green-400 truncate">{copy.title}</p>
              <h2 className="text-base font-bold truncate flex items-center gap-1.5">
                {tutorial?.name || providerName}
                {providerId === 'cloudflare' && (
                  <span className="inline-flex items-center gap-1 text-[9px] px-1.5 py-0.5 rounded bg-amber-100 dark:bg-amber-900/40 text-amber-700 dark:text-amber-300 font-bold uppercase tracking-wider">
                    <Sparkles size={9} /> Top AI
                  </span>
                )}
              </h2>
            </div>
          </div>
          <div className="flex items-center gap-1 shrink-0">
            <div className="hidden sm:flex items-center gap-0.5 mr-2 p-0.5 rounded-lg bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700">
              {Object.keys(LANG_LABELS).map((l) => (
                <button
                  key={l}
                  onClick={() => setLang(l)}
                  className={`px-2.5 py-1 rounded-md text-[11px] font-bold transition-colors ${
                    lang === l
                      ? 'bg-green-500 text-white'
                      : 'text-gray-500 hover:text-gray-800 dark:hover:text-gray-200'
                  }`}
                >
                  {LANG_LABELS[l]}
                </button>
              ))}
            </div>
            <button
              onClick={onClose}
              className="p-1.5 rounded-lg text-gray-400 hover:text-gray-700 dark:hover:text-gray-200 hover:bg-gray-100 dark:hover:bg-gray-800 transition-colors"
              title={copy.close}
            >
              <X size={18} />
            </button>
          </div>
        </div>

        {/* Mobile language switcher */}
        <div className="sm:hidden px-5 py-2 border-b border-gray-100 dark:border-gray-800 flex items-center gap-1">
          <Languages size={12} className="text-gray-400" />
          {Object.keys(LANG_LABELS).map((l) => (
            <button
              key={l}
              onClick={() => setLang(l)}
              className={`px-2 py-0.5 rounded text-[11px] font-bold transition-colors ${
                lang === l
                  ? 'bg-green-500 text-white'
                  : 'text-gray-500 hover:text-gray-800 dark:hover:text-gray-200'
              }`}
            >
              {LANG_LABELS[l]}
            </button>
          ))}
        </div>

        {!content && (
          <div className="p-8 text-center text-sm text-gray-500 dark:text-gray-400">
            <AlertTriangle size={28} className="mx-auto mb-2 text-amber-500" />
            <p>{copy.noTutorial}</p>
            {tutorial?.docsUrl && (
              <a
                href={tutorial.docsUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 mt-3 px-3 py-1.5 rounded-lg border border-gray-200 dark:border-gray-700 text-xs font-bold hover:bg-gray-50 dark:hover:bg-gray-800"
              >
                <ExternalLink size={12} /> {copy.openDocs}
              </a>
            )}
          </div>
        )}

        {content && (
          <div className="flex-1 overflow-y-auto px-5 py-4 space-y-5">
            {/* Tagline + summary */}
            <div>
              <p className="text-sm font-semibold text-gray-700 dark:text-gray-200">{content.tagline}</p>
              <p className="text-[13px] text-gray-600 dark:text-gray-300 leading-relaxed mt-2">{content.summary}</p>
            </div>

            {content.keyHint && (
              <div className="rounded-lg border border-green-200 dark:border-green-900/40 bg-green-50/50 dark:bg-green-900/10 px-3 py-2">
                <p className="text-[10px] font-bold uppercase tracking-wider text-green-700 dark:text-green-400 mb-1">{copy.keyFormatHeading}</p>
                <code className="text-xs font-mono text-gray-800 dark:text-gray-100 break-all">{content.keyHint}</code>
              </div>
            )}

            {/* Steps */}
            <div>
              <p className="text-[10px] font-bold uppercase tracking-wider text-gray-500 dark:text-gray-400 mb-2">{copy.stepsHeading}</p>
              <ol className="space-y-2.5">
                {content.steps.map((step, idx) => (
                  <li key={idx} className="flex gap-3 items-start">
                    <span className="flex items-center justify-center w-6 h-6 rounded-full bg-green-500 text-white text-[11px] font-bold shrink-0">
                      {idx + 1}
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-bold text-gray-800 dark:text-gray-100">{step.title}</p>
                      <p className="text-[13px] text-gray-600 dark:text-gray-300 leading-relaxed mt-0.5">{step.body}</p>
                      {step.external && (
                        <a
                          href={step.external.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 mt-1 text-[11px] font-mono text-green-600 dark:text-green-400 hover:underline break-all"
                        >
                          <ExternalLink size={10} /> {step.external.label}
                        </a>
                      )}
                    </div>
                  </li>
                ))}
              </ol>
            </div>

            {content.notes?.length > 0 && (
              <div className="rounded-lg border border-gray-200 dark:border-gray-700 bg-gray-50 dark:bg-gray-800/40 p-3">
                <p className="text-[10px] font-bold uppercase tracking-wider text-gray-500 dark:text-gray-400 mb-1.5 flex items-center gap-1">
                  <AlertTriangle size={10} className="text-amber-500" /> {copy.notesHeading}
                </p>
                <ul className="space-y-1 list-disc pl-4 marker:text-gray-400">
                  {content.notes.map((note, i) => (
                    <li key={i} className="text-[12px] text-gray-600 dark:text-gray-300 leading-snug">{note}</li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        )}

        <div className="px-5 py-3 border-t border-gray-100 dark:border-gray-800 flex items-center justify-between gap-2 bg-gray-50/50 dark:bg-gray-900/50">
          <div className="flex items-center gap-2 min-w-0">
            {tutorial?.dashUrl && (
              <a
                href={tutorial.dashUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-green-500 hover:bg-green-600 text-white text-xs font-bold transition-colors"
              >
                <ExternalLink size={12} /> {copy.openDashboard}
              </a>
            )}
            {tutorial?.docsUrl && (
              <a
                href={tutorial.docsUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-gray-200 dark:border-gray-700 text-xs font-bold hover:bg-gray-100 dark:hover:bg-gray-800 transition-colors"
              >
                <BookOpen size={12} /> {copy.openDocs}
              </a>
            )}
          </div>
          <button
            onClick={onClose}
            className="px-4 py-1.5 rounded-lg text-xs font-bold text-gray-500 hover:text-gray-700 dark:hover:text-gray-200 uppercase tracking-wider transition-colors"
          >
            {copy.close}
          </button>
        </div>
      </div>
    </div>
  );
}
