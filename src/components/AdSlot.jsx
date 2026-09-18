import React, { useEffect, useRef, useState } from 'react';
import { ArrowRight } from 'lucide-react';
import { useSiteSettings } from '../contexts/SettingsContext';
import { useAuth } from '../contexts/AuthContext';

/**
 * Generic ad slot, styled as native site content — a site-style
 * rounded card that hugs the creative edge-to-edge (100% fit, no
 * inner gaps), with a tiny translucent "Ad" badge overlaid in the
 * corner for ad-policy compliance.
 *
 * Render modes:
 *   - "image": image + href fills the frame (fast, custom banners)
 *   - "html":  raw HTML (ad-network embeds, e.g. Adstra) rendered in
 *              an isolated iframe so document.write loaders work and
 *              multiple banners can't clash over globals. Fixed
 *              Width × Height frames the creative exactly and scales
 *              down on narrow screens instead of cropping; empty
 *              width = fluid full-width.
 *   - "card":  built-in title/body card with CTA
 *   - "wide":   full-width gradient-ring card, fluid creative fills
 *              100% (no hug frame, no gaps) — different style.
 *   - "duo":   728×90 leaderboard + up to two 320×50 banners.
 *              2 banners → side-by-side row. 3 banners → 2-column
 *              layout (728 left, two 320s stacked right). Stacked on
 *              mobile, each in its own iframe.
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

  const w = Number(slot?.width) > 0 ? Number(slot.width) : 0;
  const h = Number(slot?.height) > 0 ? Number(slot.height) : 250;
  const isFixedHtml = !!slot && slot.type === 'html' && !!slot.html && w > 0;

  // Available content width (for scaling fixed-size creatives down on
  // narrow screens). Measured on the full-width outer row, never on
  // the shrunk frame itself.
  const measureRef = useRef(null);
  const [avail, setAvail] = useState(0);
  useEffect(() => {
    if (!isFixedHtml || !measureRef.current) return undefined;
    const el = measureRef.current;
    const update = () => setAvail(el.clientWidth || 0);
    update();
    if (typeof ResizeObserver !== 'undefined') {
      const ro = new ResizeObserver(update);
      ro.observe(el);
      return () => ro.disconnect();
    }
    window.addEventListener('resize', update);
    return () => window.removeEventListener('resize', update);
  }, [isFixedHtml]);

  if (!slot || slot.enabled === false) return null;

  const aud = slot.audience || 'all';
  const plan = String(userDoc?.plan || 'free').toLowerCase();
  if (aud === 'guests' && currentUser) return null;
  if (aud === 'paid' && (!currentUser || plan === 'free')) return null;
  if (aud === 'free' && currentUser && plan !== 'free') return null;

  if (slot.type === 'wide' && slot.html) {
    const doc = `<!DOCTYPE html><html><head><meta name="viewport" content="width=device-width,initial-scale=1"><style>html,body{margin:0;padding:0;background:transparent;}body{text-align:center;}</style></head><body>${slot.html}</body></html>`;
    return (
      <div className={`my-5 ${className}`} data-slot={slotId}>
        <div className="relative overflow-hidden rounded-2xl bg-gradient-to-r from-emerald-500 via-teal-500 to-cyan-500 p-[1.5px] dark:from-emerald-600 dark:via-teal-600 dark:to-cyan-600">
          <div className="overflow-hidden rounded-[14px] bg-white dark:bg-gray-900">
            <iframe
              title="Advertisement"
              srcDoc={doc}
              scrolling="no"
              frameBorder="0"
              style={{ width: '100%', height: h, border: 0, display: 'block', overflow: 'hidden' }}
            />
          </div>
          <span className="pointer-events-none absolute right-2 top-2 rounded-md bg-black/45 px-1.5 py-0.5 text-[8px] font-bold uppercase tracking-[0.14em] text-white/90">
            Ad
          </span>
        </div>
      </div>
    );
  }

  if (slot.type === 'duo' && (slot.html || slot.html2 || slot.html3)) {
    return (
      <div className={`my-5 ${className}`} data-slot={slotId}>
        <div className="relative overflow-hidden rounded-2xl border border-gray-200/80 dark:border-gray-800 bg-white dark:bg-gray-900 p-3">
          <DuoAd left={slot.html} right={slot.html2} third={slot.html3} />
          <span className="pointer-events-none absolute right-2 top-2 rounded-md bg-black/45 px-1.5 py-0.5 text-[8px] font-bold uppercase tracking-[0.14em] text-white/90">
            Ad
          </span>
        </div>
      </div>
    );
  }

  const scale = isFixedHtml && avail > 0 ? Math.min(1, avail / w) : 1;

  let inner = null;
  if (slot.type === 'html' && slot.html) {
    // Isolated <iframe srcDoc>: Adsterra-style document.write loaders
    // run during iframe parsing, and every slot gets its own window
    // so banners never overwrite each other's globals.
    const doc = `<!DOCTYPE html><html><head><meta name="viewport" content="width=device-width,initial-scale=1"><style>html,body{margin:0;padding:0;background:transparent;}body{text-align:center;}</style></head><body>${slot.html}</body></html>`;
    inner = (
      <iframe
        title="Advertisement"
        srcDoc={doc}
        scrolling="no"
        frameBorder="0"
        style={
          isFixedHtml
            ? { width: w, height: h, border: 0, display: 'block', overflow: 'hidden', transform: scale < 1 ? `scale(${scale})` : undefined, transformOrigin: 'top left' }
            : { width: '100%', height: h, border: 0, display: 'block', overflow: 'hidden' }
        }
      />
    );
  } else if (slot.type === 'image' && slot.imageUrl) {
    const img = (
      <img
        src={slot.imageUrl}
        alt={slot.title || 'Sponsored'}
        loading="lazy"
        className="block w-full h-auto"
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
      <div className="relative bg-gradient-to-br from-emerald-50 via-white to-cyan-50 dark:from-emerald-900/30 dark:via-gray-900 dark:to-cyan-900/30 p-5 overflow-hidden">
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
    <div ref={measureRef} className={`my-5 ${className}`} data-slot={slotId}>
      <div className="flex justify-center">
        <div
          className="relative max-w-full overflow-hidden rounded-2xl border border-gray-200/80 dark:border-gray-800 bg-white dark:bg-gray-900"
          style={isFixedHtml ? { width: w * scale, height: h * scale, flexShrink: 0 } : { width: '100%' }}
        >
          {inner}
          <span className="pointer-events-none absolute right-2 top-2 rounded-md bg-black/45 px-1.5 py-0.5 text-[8px] font-bold uppercase tracking-[0.14em] text-white/90">
            Ad
          </span>
        </div>
      </div>
    </div>
  );
}

// Duo/trio banner unit: 728×90 leaderboard + up to two 320×50 mobile
// banners in one site-styled strip. Each side renders in its own
// isolated iframe (separate windows = no atOptions conflicts). Desktop
// shows them side by side scaled to fit the row; mobile stacks them,
// each scaled to fit the screen.
const DUO_GAP = 12;
const DUO_ROW_H = 90;
// Trio 2-column row: right stack height (50 + gap + 50).
const TRIO_ROW_H = 50 + DUO_GAP + 50;

function duoDoc(html) {
  return `<!DOCTYPE html><html><head><meta name="viewport" content="width=device-width,initial-scale=1"><style>html,body{margin:0;padding:0;background:transparent;}body{text-align:center;}</style></head><body>${html}</body></html>`;
}

function DuoFrame({ html, w, h, scale }) {
  return (
    <div
      className="overflow-hidden rounded-xl border border-gray-200/80 dark:border-gray-700 bg-white"
      style={{ width: w * scale, height: h * scale, flexShrink: 0 }}
    >
      <iframe
        title="Advertisement"
        srcDoc={duoDoc(html)}
        scrolling="no"
        frameBorder="0"
        style={{ width: w, height: h, border: 0, display: 'block', overflow: 'hidden', transform: scale < 1 ? `scale(${scale})` : undefined, transformOrigin: 'top left' }}
      />
    </div>
  );
}

function DuoAd({ left, right, third }) {
  const ref = useRef(null);
  const [avail, setAvail] = useState(0);
  useEffect(() => {
    if (!ref.current) return undefined;
    const el = ref.current;
    const update = () => setAvail(el.clientWidth || 0);
    update();
    if (typeof ResizeObserver !== 'undefined') {
      const ro = new ResizeObserver(update);
      ro.observe(el);
      return () => ro.disconnect();
    }
    window.addEventListener('resize', update);
    return () => window.removeEventListener('resize', update);
  }, []);

  const L = left ? { html: left, w: 728, h: 90 } : null;
  const R1 = right ? { html: right, w: 320, h: 50 } : null;
  const R2 = third ? { html: third, w: 320, h: 50 } : null;
  const sides = [L, R1, R2].filter(Boolean);
  if (!sides.length) return null;

  const sideBySide = avail >= 768;
  const isTrio = !!(L && R1 && R2);

  if (!sideBySide) {
    return (
      <div ref={ref} className="flex w-full flex-col items-center justify-center gap-3">
        {sides.map((s, i) => {
          const sc = avail > 0 ? Math.min(1, avail / s.w) : 1;
          return <DuoFrame key={i} html={s.html} w={s.w} h={s.h} scale={sc} />;
        })}
      </div>
    );
  }

  // Trio: 728 leaderboard left (full row height), two 320 banners
  // stacked top-bottom on the right — one row, two columns.
  if (sideBySide && isTrio) {
    const trioW = 728 + DUO_GAP + 320;
    const trioScale = avail > 0 ? Math.min(1, avail / trioW) : 1;
    return (
      <div ref={ref} className="w-full">
        <div className="flex items-center justify-center overflow-hidden" style={{ height: TRIO_ROW_H * trioScale }}>
          <div className="flex items-center" style={{ gap: DUO_GAP, height: TRIO_ROW_H, transform: trioScale < 1 ? `scale(${trioScale})` : undefined, transformOrigin: 'top center' }}>
            <DuoFrame html={L.html} w={728} h={90} scale={1} />
            <div className="flex flex-col" style={{ gap: DUO_GAP }}>
              <DuoFrame html={R1.html} w={320} h={50} scale={1} />
              <DuoFrame html={R2.html} w={320} h={50} scale={1} />
            </div>
          </div>
        </div>
      </div>
    );
  }

  const totalW = sides.reduce((a, s) => a + s.w, 0) + DUO_GAP * Math.max(0, sides.length - 1);
  const rowScale = sideBySide && avail > 0 && totalW > 0 ? Math.min(1, avail / totalW) : 1;

  return (
    <div ref={ref} className="w-full">
      <div className="flex items-center justify-center overflow-hidden" style={{ height: DUO_ROW_H * rowScale }}>
        <div className="flex items-center" style={{ gap: DUO_GAP, height: DUO_ROW_H, transform: rowScale < 1 ? `scale(${rowScale})` : undefined, transformOrigin: 'top center' }}>
          {sides.map((s, i) => (
            <DuoFrame key={i} html={s.html} w={s.w} h={s.h} scale={1} />
          ))}
        </div>
      </div>
    </div>
  );
}
