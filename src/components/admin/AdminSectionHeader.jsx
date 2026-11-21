import React from 'react';

// Shared themed section header for admin tabs (round 10 demo design).
// Props: { theme, icon: Icon, title, tagline, actions }.
// Demo view-head: group pastel icon chip + font-display title in
// #0B1F14 + muted desc (#64748B, never lighter). No underline —
// the demo separates sections with space and cards, not rules.
// Presentational only — no state, no data fetching, no behavior.
export default function AdminSectionHeader({ theme, icon: Icon, title, tagline, actions }) {
  return (
    <div className="mb-5 flex items-start gap-3 flex-wrap">
      {Icon && (
        <div className={`p-2.5 rounded-[12px] ${theme.iconChip} shrink-0`}>
          <Icon size={18} />
        </div>
      )}
      <div className="flex-1 min-w-0">
        <h2 className={theme.headerTitle}>{title}</h2>
        {tagline && <p className="text-[13.5px] text-[#64748B] dark:text-gray-400 mt-0.5">{tagline}</p>}
      </div>
      {actions && <div className="flex items-center gap-2 shrink-0">{actions}</div>}
    </div>
  );
}
