// Shared UI skeleton for a Stock Builder sub-tool panel.
// Each tool component renders inside this card so every generator shares
// the same consistent layout (controls left, canvas preview right).

import React from 'react';
import { Wand2 } from 'lucide-react';

export default function ToolPanel({ icon: Icon = Wand2, title, accent = 'from-green-400 to-emerald-600', tagline, subtitle, children }) {
  return (
    <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_340px] gap-5">
      <div className="bg-white dark:bg-gray-900 rounded-2xl border border-gray-200 dark:border-gray-800 p-4 md:p-5">
        <div className="flex items-center gap-3 mb-4">
          <div className={`w-10 h-10 rounded-xl bg-gradient-to-br ${accent} text-white flex items-center justify-center shadow-md shrink-0`}>
            <Icon size={18} />
          </div>
          <div>
            <h2 className="text-base font-bold leading-tight">{title}</h2>
            {subtitle && <p className="text-[10px] text-gray-500 dark:text-gray-400">{subtitle}</p>}
          </div>
        </div>
        {children}
      </div>
      {tagline && (
        <aside className="bg-white dark:bg-gray-900 rounded-2xl border border-gray-200 dark:border-gray-800 p-4 md:p-5 h-fit lg:sticky lg:top-[72px]">
          <p className="text-xs text-gray-600 dark:text-gray-300 leading-relaxed">{tagline}</p>
          <p className="text-[10px] text-gray-400 dark:text-gray-500 mt-3">
            Runs 100% in your browser — no upload, no signup needed.
          </p>
        </aside>
      )}
    </div>
  );
}