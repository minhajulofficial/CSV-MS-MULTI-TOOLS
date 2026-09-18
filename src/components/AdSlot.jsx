import React, { useEffect, useRef, useState } from 'react';
import { ArrowRight } from 'lucide-react';
import { useSiteSettings } from '../contexts/SettingsContext';
import { useAuth } from '../contexts/AuthContext';

/**
 * Generic ad slot, styled to blend in as native site content — a quiet
 * bordered card with a tiny "Advertisement" tag (kept for ad-policy
 * compliance) instead of a loud promo frame.
 *
 * Render modes:
 *   - "image": image + href (fast, used for custom partner banners)
 *   - "html":  raw HTML (ad-network embeds, e.g. Adsterra) rendered in
 *              an isolated iframe so document.write loaders work and
 *              multiple banners can't clash over globals.
 *   - "card":  built-in title/body card with CTA
 *
 * Audience targeting (admin-controlled per slot):
 *   - "all":    everyone (default)
 *   - "free":   free-plan members + logged-out guests
 *   - "paid":   paying members only
 *   - "guests": logged-out visitors only
 */

export const AD_AUDIENCES = [
  { id: 'all', label: 'Everyone' },
  { id: 'free', label: 'Free plan + guests' },
  { id: 'paid', label: 'Paid plans only' },
  { id: 'guests', label: 'Guests only (logged out)' },
];

export default function AdSlot({ slotId, className = '' }) {
  const { settings } = useSiteSettings();
  const { currentUser, userDoc } = useAuth();
  const slot = settings?.adSlots?.[slotId];
  if (!slot || slot.enabled === false) return null;

  const aud = slot.audience || 'all';
  const plan = String(userDoc?.plan || 'free').toLowerCase();
  if (aud === 'guests' && currentUser) return null;
  if (aud === 'paid' && (!currentUser || plan === 'free')) return null;
  if (aud === 'free' && currentUser && plan !== 'free') return null;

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
    inner = <AdHtml html={slot.html} height={slot.height} width={slot.width} />;
  } else if (slot.type === 'image' && slot.imageUrl) {
    const img = (
      <img
        src={slot.imageUrl}
        alt={slot.title || 'Sponsored'}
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
      <div className="relative rounded-xl bg-gradient-to-br from-emerald-50 via-white to-cyan-50 dark:from-emerald-900/30 dark:via-gray-900 dark:to-cyan-900/30 p-5 overflow-hidden">
        <div className="absolute inset-0 opacity-40 pointer-events-none bg-[radial-gradient(circle_at_top_right,rgba(16,185,129,0.18),transparent_60%)]" />
        <div className="relative">
          {slot.title && (
            <p className="font-bold text-gray-900 dark:text-white leading-snug text-base">
              {slot.title}
            </p>
          )}
          {slot.body && (
            <p className="text-gray-600 dark:text-gray-300 mt-1 leading-relaxed text-xs">
              {slot.body}
            </p>
          )}
          {slot.cta && (
            <span className="mt-3 inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-gradient-to-r from-emerald-500 to-cyan-500 text-white font-bold uppercase tracking-wider shadow-sm group-hover:shadow-md transition-shadow text-[11px]">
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

  return (
    <div className={`my-5 ${className}`} data-slot={slotId}>
      <div className="rounded-2xl border border-gray-200/80 dark:border-gray-800 bg-white dark:bg-gray-900 overflow-hidden">
        <div className="flex items-center justify-end px-4 pt-2">
          <span className="text-[9px] font-semibold uppercase tracking-[0.18em] text-gray-300 dark:text-gray-600">
            Advertisement
          </span>
        </div>
        <div className="px-4 pb-4 pt-1">{inner}</div>
      </div>
    </div>
  );
}

// Mounts an ad-network HTML snippet inside an isolated iframe so its
// <script> tags (including document.write-based loaders like Adsterra's
// invoke.js) actually run without touching the main page. Re-mounts
// whenever the html string changes.
//
// Sizing: when the admin sets a fixed Width (e.g. 728 leaderboard,
// 468 banner) the frame is exactly that wide and centered — no more
// left-aligned creative with dead whitespace. On narrow screens the
// frame scales down proportionally instead of cropping the creative.
// Empty width = fluid full-width (for responsive / native units).
function AdHtml({ html, height, width }) {
  const h = Number(height) > 0 ? Number(height) : 250;
  const w = Number(width) > 0 ? Number(width) : 0;
  const wrapRef = useRef(null);
  const [scale, setScale] = useState(1);

  useEffect(() => {
    if (!w || !wrapRef.current) {
      setScale(1);
      return undefined;
    }
    const el = wrapRef.current;
    const update = () => {
      const avail = el.clientWidth || 0;
      setScale(avail > 0 ? Math.min(1, avail / w) : 1);
    };
    update();
    if (typeof ResizeObserver !== 'undefined') {
      const ro = new ResizeObserver(update);
      ro.observe(el);
      return () => ro.disconnect();
    }
    window.addEventListener('resize', update);
    return () => window.removeEventListener('resize', update);
  }, [w]);

  const doc = `<!DOCTYPE html><html><head><meta name="viewport" content="width=device-width,initial-scale=1"><style>html,body{margin:0;padding:0;background:transparent;}body{text-align:center;}</style></head><body>${html}</body></html>`;
  return (
    <div ref={wrapRef} style={{ width: '100%', overflow: 'hidden', height: w > 0 ? h * scale : h }}>
      <iframe
        title="Advertisement"
        srcDoc={doc}
        scrolling="no"
        frameBorder="0"
        style={{
          width: w > 0 ? w : '100%',
          height: h,
          border: 0,
          display: 'block',
          overflow: 'hidden',
          margin: '0 auto',
          transform: scale < 1 ? `scale(${scale})` : undefined,
          transformOrigin: 'top center',
        }}
      />
    </div>
  );
}
