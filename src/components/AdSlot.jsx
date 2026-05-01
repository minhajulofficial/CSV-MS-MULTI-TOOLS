import React from 'react';
import { useSiteSettings } from '../contexts/SettingsContext';

/**
 * Generic ad slot. Configured per-position from the admin panel.
 * Three render modes:
 *   - "image": image + href (fastest, used for custom partner banners)
 *   - "html":  raw HTML (used for ad-network embed code, e.g. AdSense)
 *   - "card":  built-in title/body card with CTA
 */
export default function AdSlot({ slotId, className = '' }) {
  const { settings } = useSiteSettings();
  const slot = settings?.adSlots?.[slotId];
  if (!slot || !slot.enabled) return null;

  const label = slot.label || 'Sponsored';

  let content = null;
  if (slot.type === 'html' && slot.html) {
    // Trusted by admin only. Used for ad-network embeds.
    // eslint-disable-next-line react/no-danger
    content = <div dangerouslySetInnerHTML={{ __html: slot.html }} />;
  } else if (slot.type === 'image' && slot.imageUrl) {
    const img = (
      <img
        src={slot.imageUrl}
        alt={slot.title || label}
        loading="lazy"
        className="w-full h-auto rounded-xl"
      />
    );
    content = slot.href ? (
      <a href={slot.href} target="_blank" rel="noopener noreferrer sponsored" className="block">
        {img}
      </a>
    ) : (
      img
    );
  } else if (slot.type === 'card' && (slot.title || slot.body)) {
    const inner = (
      <div className="rounded-xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-900/50 p-4 hover:border-green-400 transition-all">
        {slot.title && <p className="text-sm font-bold text-gray-900 dark:text-white">{slot.title}</p>}
        {slot.body && <p className="text-xs text-gray-500 dark:text-gray-400 mt-0.5 leading-relaxed">{slot.body}</p>}
        {slot.cta && <p className="mt-2 text-[11px] font-bold uppercase tracking-wider text-green-500">{slot.cta} →</p>}
      </div>
    );
    content = slot.href ? (
      <a href={slot.href} target="_blank" rel="noopener noreferrer sponsored" className="block">{inner}</a>
    ) : inner;
  } else {
    return null;
  }

  return (
    <div className={`my-4 ${className}`} data-ad-slot={slotId}>
      <p className="text-[9px] font-bold uppercase tracking-[0.2em] text-gray-400 dark:text-gray-500 mb-1.5">{label}</p>
      {content}
    </div>
  );
}
