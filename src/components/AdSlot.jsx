import React from 'react';
import { Sparkles, ArrowRight } from 'lucide-react';
import { useSiteSettings } from '../contexts/SettingsContext';

/**
 * Generic ad slot. Configured per-position from the admin panel
 * (Site config → Ad slots).
 *
 * Render modes:
 *   - "image": image + href (fast, used for custom partner banners)
 *   - "html":  raw HTML (used for ad-network embeds, e.g. AdSense)
 *   - "card":  built-in title/body card with CTA
 *
 * Variants:
 *   - default: horizontal card / banner
 *   - "sidebar": vertical compact card with a more eye-catching frame
 *     (used in the dashboard sidebar)
 */
export default function AdSlot({ slotId, className = '', variant = 'default' }) {
  const { settings } = useSiteSettings();
  const slot = settings?.adSlots?.[slotId];
  if (!slot || slot.enabled === false) return null;

  const label = slot.label || 'Sponsored';
  const isSidebar = variant === 'sidebar';

  let inner = null;
  if (slot.type === 'html' && slot.html) {
    // Ad-network embed (Adsterra banner / native banner, AdSense, etc.).
    // Rendered in an isolated <iframe srcDoc> instead of the main
    // document on purpose:
    //  - Adsterra banner snippets use document.write, which wipes the
    //    whole page (or silently does nothing) when injected into a
    //    live SPA document. Inside an iframe document it works.
    //  - Every slot gets its own window, so multiple banners no longer
    //    overwrite each other's global `atOptions` config.
    inner = <AdHtml html={slot.html} height={slot.height} />;
  } else if (slot.type === 'image' && slot.imageUrl) {
    const img = (
      <img
        src={slot.imageUrl}
        alt={slot.title || label}
        loading="lazy"
        className="block w-full h-auto rounded-xl"
      />
    );
    inner = slot.href ? (
      <a
        href={slot.href}
        target="_blank"
        rel="noopener noreferrer sponsored"
        className="block group"
      >
        {img}
      </a>
    ) : (
      img
    );
  } else if (slot.type === 'card' && (slot.title || slot.body)) {
    const card = (
      <div
        className={`relative rounded-xl bg-gradient-to-br from-emerald-50 via-white to-cyan-50 dark:from-emerald-900/30 dark:via-gray-900 dark:to-cyan-900/30 ${
          isSidebar ? 'p-4' : 'p-5'
        } overflow-hidden`}
      >
        <div className="absolute inset-0 opacity-40 pointer-events-none bg-[radial-gradient(circle_at_top_right,rgba(16,185,129,0.18),transparent_60%)]" />
        <div className="relative">
          {slot.title && (
            <p
              className={`font-bold text-gray-900 dark:text-white leading-snug ${
                isSidebar ? 'text-sm' : 'text-base'
              }`}
            >
              {slot.title}
            </p>
          )}
          {slot.body && (
            <p
              className={`text-gray-600 dark:text-gray-300 mt-1 leading-relaxed ${
                isSidebar ? 'text-[11px]' : 'text-xs'
              }`}
            >
              {slot.body}
            </p>
          )}
          {slot.cta && (
            <span
              className={`mt-3 inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-gradient-to-r from-emerald-500 to-cyan-500 text-white font-bold uppercase tracking-wider shadow-sm group-hover:shadow-md transition-shadow ${
                isSidebar ? 'text-[10px]' : 'text-[11px]'
              }`}
            >
              {slot.cta}
              <ArrowRight size={12} className="transition-transform group-hover:translate-x-0.5" />
            </span>
          )}
        </div>
      </div>
    );
    inner = slot.href ? (
      <a
        href={slot.href}
        target="_blank"
        rel="noopener noreferrer sponsored"
        className="block group"
      >
        {card}
      </a>
    ) : (
      <div className="group">{card}</div>
    );
  } else {
    return null;
  }

  // Eye-catching cover wraps every ad slot. The sidebar variant adds a
  // gradient ring + sparkle badge so the unit doesn't get visually lost
  // next to controls. Other placements get a softer ring.
  const wrapperBase = isSidebar
    ? 'relative rounded-2xl p-[1.5px] bg-gradient-to-br from-emerald-400 via-cyan-400 to-emerald-400 shadow-[0_0_0_1px_rgba(16,185,129,0.08),0_8px_24px_-12px_rgba(16,185,129,0.4)] hover:shadow-[0_0_0_1px_rgba(16,185,129,0.15),0_12px_32px_-12px_rgba(16,185,129,0.55)] transition-shadow'
    : 'relative rounded-2xl p-[1px] bg-gradient-to-br from-emerald-200/70 via-transparent to-cyan-200/70 dark:from-emerald-700/40 dark:via-transparent dark:to-cyan-700/40';

  return (
    <div
      className={`${isSidebar ? 'my-3' : 'my-4'} ${className}`}
      data-ad-slot={slotId}
      data-ad-variant={variant}
    >
      <div className={wrapperBase}>
        <div className="rounded-[15px] bg-white dark:bg-gray-900 overflow-hidden">
          <div className="flex items-center justify-between px-3 pt-2.5">
            <span className="inline-flex items-center gap-1 text-[9px] font-bold uppercase tracking-[0.18em] text-emerald-600 dark:text-emerald-400">
              {isSidebar && (
                <Sparkles size={10} className="text-emerald-500" aria-hidden="true" />
              )}
              {label}
            </span>
            <span className="text-[9px] font-bold uppercase tracking-[0.18em] text-gray-300 dark:text-gray-600">
              Ad
            </span>
          </div>
          <div className={isSidebar ? 'p-2.5 pt-2' : 'p-3 pt-2'}>{inner}</div>
        </div>
      </div>
    </div>
  );
}

// Mounts an ad-network HTML snippet inside an isolated iframe so its
// <script> tags (including document.write-based loaders like Adsterra's
// invoke.js) actually run without touching the main page. Re-mounts
// whenever the html string changes.
function AdHtml({ html, height }) {
  const h = Number(height) > 0 ? Number(height) : 250;
  const doc = `<!DOCTYPE html><html><head><meta name="viewport" content="width=device-width,initial-scale=1"><style>html,body{margin:0;padding:0;background:transparent;}</style></head><body>${html}</body></html>`;
  return (
    <iframe
      title="Advertisement"
      srcDoc={doc}
      scrolling="no"
      frameBorder="0"
      style={{ width: '100%', height: h, border: 0, display: 'block', overflow: 'hidden' }}
    />
  );
}
