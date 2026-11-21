import React from 'react';

// Shared themed section header for admin tabs (round 9 design).
// Props: { theme, icon: Icon, title, tagline, actions }.
// Renders an icon chip + title + tagline + optional right-side
// actions, underlined in the group's accent color. Presentational
// only — no state, no data fetching, no behavior.
export default function AdminSectionHeader({ theme, icon: Icon, title, tagline, actions }) {
  return (
    <div className={`mb-5 pb-4 border-b-2 ${theme.accentBorder} flex items-start gap-3 flex-wrap`}>
      {Icon && (
        <div className={`p-2.5 rounded-xl ${theme.iconChip} shrink-0`}>
          <Icon size={18} />
        </div>
      )}
      <div className="flex-1 min-w-0">
        <h2 className={theme.headerTitle}>{title}</h2>
        {tagline && <p className="text-sm text-gray-500 dark:text-gray-400 mt-0.5">{tagline}</p>}
      </div>
      {actions && <div className="flex items-center gap-2 shrink-0">{actions}</div>}
    </div>
  );
}
