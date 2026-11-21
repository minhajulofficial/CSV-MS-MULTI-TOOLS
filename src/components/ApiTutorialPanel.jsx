import React from 'react';
import { BookOpen, ExternalLink } from 'lucide-react';

// Inline "How to get" panel for one API Hub step — the tutorial that used
// to live in the deleted HowToGetApiModal, rendered inline instead of a
// popup. Data comes from `src/data/providerTutorials.js` (all 16 providers
// + the Apify service); this component only renders it. No key/token
// values ever pass through here — only public tutorial text.
const COPY = {
  en: {
    title: 'How to get it',
    summaryHeading: 'Overview',
    stepsHeading: 'Step-by-step',
    notesHeading: 'Good to know',
    keyFormatHeading: 'Key format',
    openDashboard: 'Open dashboard',
    openDocs: 'Read docs',
    noTutorial: 'No tutorial available for this API yet — see the official docs.',
  },
  bn: {
    title: 'কীভাবে পাবেন',
    summaryHeading: 'সংক্ষেপ',
    stepsHeading: 'ধাপে ধাপে',
    notesHeading: 'মনে রাখার মতো',
    keyFormatHeading: 'কী-র ফরম্যাট',
    openDashboard: 'ড্যাশবোর্ড খুলুন',
    openDocs: 'ডকস পড়ুন',
    noTutorial: 'এই API-র জন্য এখনো টিউটোরিয়াল নেই — অফিসিয়াল ডকস দেখুন।',
  },
};

export default function ApiTutorialPanel({ tutorial, docsUrl, docsLabel, lang, onLangChange }) {
  const copy = COPY[lang] || COPY.en;
  const content = tutorial?.[lang];
  return (
    <div className="mt-2.5 rounded-xl border border-emerald-100 dark:border-emerald-900/50 bg-emerald-50/50 dark:bg-emerald-900/10 p-3.5 space-y-3">
      <div className="flex items-center justify-between gap-2">
        <p className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-emerald-700 dark:text-emerald-300">
          <BookOpen size={12} /> {tutorial?.name ? `${copy.title} — ${tutorial.name}` : copy.title}
        </p>
        <div className="inline-flex rounded-lg overflow-hidden border border-gray-200 dark:border-gray-700 shrink-0">
          <button
            type="button"
            onClick={() => onLangChange && onLangChange('en')}
            className={`px-2 py-0.5 text-[10px] font-bold ${lang === 'en' ? 'bg-emerald-500 text-white' : 'bg-white dark:bg-gray-800 text-gray-500'}`}
          >
            EN
          </button>
          <button
            type="button"
            onClick={() => onLangChange && onLangChange('bn')}
            className={`px-2 py-0.5 text-[10px] font-bold ${lang === 'bn' ? 'bg-emerald-500 text-white' : 'bg-white dark:bg-gray-800 text-gray-500'}`}
          >
            বাংলা
          </button>
        </div>
      </div>

      {!content ? (
        <p className="text-[11px] text-gray-500 dark:text-gray-400">{copy.noTutorial}</p>
      ) : (
        <>
          {content.summary && (
            <p className="text-[11px] leading-relaxed text-gray-600 dark:text-gray-300">{content.summary}</p>
          )}
          {Array.isArray(content.steps) && content.steps.length > 0 && (
            <ol className="space-y-2">
              {content.steps.map((step, i) => (
                <li key={i} className="flex gap-2">
                  <span className="w-5 h-5 rounded-full bg-emerald-500 text-white text-[10px] font-bold flex items-center justify-center shrink-0 mt-0.5">
                    {i + 1}
                  </span>
                  <div className="min-w-0">
                    <p className="text-xs font-bold text-gray-800 dark:text-gray-100">{step.title}</p>
                    <p className="text-[11px] leading-relaxed text-gray-600 dark:text-gray-300">{step.body}</p>
                    {step.external && (
                      <a href={step.external.url} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-[11px] font-semibold text-green-600 dark:text-green-400 hover:underline">
                        {step.external.label} <ExternalLink size={10} />
                      </a>
                    )}
                  </div>
                </li>
              ))}
            </ol>
          )}
          {Array.isArray(content.notes) && content.notes.length > 0 && (
            <div>
              <p className="text-[10px] font-bold uppercase tracking-wider text-gray-400 mb-1">{copy.notesHeading}</p>
              <ul className="space-y-1">
                {content.notes.map((note, i) => (
                  <li key={i} className="text-[11px] leading-relaxed text-gray-600 dark:text-gray-300 list-disc ml-4">{note}</li>
                ))}
              </ul>
            </div>
          )}
          {content.keyHint && (
            <p className="text-[11px] text-gray-600 dark:text-gray-300">
              <span className="font-bold">{copy.keyFormatHeading}: </span>
              <code className="px-1.5 py-0.5 rounded bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 font-mono text-[11px]">{content.keyHint}</code>
            </p>
          )}
        </>
      )}

      <div className="flex items-center gap-3 pt-1 border-t border-emerald-100 dark:border-emerald-900/50">
        {tutorial?.dashUrl && (
          <a href={tutorial.dashUrl} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-[11px] font-semibold text-green-600 dark:text-green-400 hover:underline">
            {copy.openDashboard} <ExternalLink size={10} />
          </a>
        )}
        {docsUrl && (
          <a href={docsUrl} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-[11px] font-semibold text-green-600 dark:text-green-400 hover:underline">
            {docsLabel || copy.openDocs} <ExternalLink size={10} />
          </a>
        )}
      </div>
    </div>
  );
}
