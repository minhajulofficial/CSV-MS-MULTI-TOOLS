import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight } from 'lucide-react';
import { useSiteSettings } from '../contexts/SettingsContext';

/**
 * Multi-slide banner area. Replaces the static gradient. Admin can configure
 * an arbitrary list of slides in the admin panel — image, gradient fallback,
 * title, subtitle, CTA and target href.
 */
export default function BannerSlider({ className = '', autoplayMs }) {
  const { settings } = useSiteSettings();
  const slides = (settings?.banners || []).filter(Boolean);
  const interval = autoplayMs ?? settings?.bannerAutoplayMs ?? 5000;

  const [active, setActive] = useState(0);

  useEffect(() => {
    if (slides.length <= 1 || !interval) return undefined;
    const id = setInterval(() => {
      setActive((prev) => (prev + 1) % slides.length);
    }, interval);
    return () => clearInterval(id);
  }, [slides.length, interval]);

  if (!slides.length) return null;

  const current = slides[Math.min(active, slides.length - 1)] || slides[0];

  return (
    <div
      className={`relative w-full rounded-xl sm:rounded-2xl overflow-hidden mb-4 sm:mb-6 ${className}`}
      // Aspect-ratio scales the banner height with viewport width on mobile so
      // copy never overflows the artwork. Min/max heights keep it readable on
      // very small phones and prevent it from dominating widescreen layouts.
      style={{ aspectRatio: '5 / 2', minHeight: '120px', maxHeight: '180px' }}
    >
      {slides.map((slide, i) => (
        <Slide
          key={slide.id || i}
          slide={slide}
          active={i === active}
        />
      ))}

      <div className="absolute inset-0 flex flex-col justify-center px-4 sm:px-5 md:px-7 pointer-events-none">
        <div className="max-w-[80%] sm:max-w-[70%] pointer-events-auto">
          {current.title && (
            <h2 className="text-sm sm:text-base md:text-xl font-extrabold text-white drop-shadow-sm leading-tight line-clamp-2">
              {current.title}
            </h2>
          )}
          {current.subtitle && (
            <p className="hidden sm:block mt-1 text-[11px] md:text-xs text-white/90 leading-snug line-clamp-2">
              {current.subtitle}
            </p>
          )}
          {current.cta && current.href && current.href !== '#' && (
            <BannerCTA href={current.href}>
              {current.cta} <ArrowRight size={11} />
            </BannerCTA>
          )}
        </div>
      </div>

      {slides.length > 1 && (
        <div className="absolute bottom-1.5 sm:bottom-2 right-2 sm:right-3 flex items-center gap-1 sm:gap-1.5 z-10">
          {slides.map((_, i) => (
            <button
              key={i}
              onClick={() => setActive(i)}
              aria-label={`Slide ${i + 1}`}
              className={`h-1 sm:h-1.5 rounded-full transition-all ${
                i === active ? 'w-4 sm:w-5 bg-white' : 'w-1 sm:w-1.5 bg-white/50 hover:bg-white/80'
              }`}
            />
          ))}
        </div>
      )}
    </div>
  );
}

function BannerCTA({ href, children }) {
  const isExternal = /^https?:\/\//i.test(href);
  const cls = 'inline-flex items-center gap-1 mt-2 px-3 py-1.5 rounded-full bg-white text-green-600 hover:bg-green-50 text-[11px] font-bold uppercase tracking-wider transition-all';
  if (isExternal) {
    return <a href={href} target="_blank" rel="noopener noreferrer" className={cls}>{children}</a>;
  }
  return <Link to={href} className={cls}>{children}</Link>;
}

// Default banner artwork served from /public. Used when a slide has no
// custom imageUrl so the banner row never falls back to a flat gradient.
const DEFAULT_BANNER_BG = `${process.env.PUBLIC_URL || ''}/banner-bg.jpg`;

function Slide({ slide, active }) {
  const imageUrl = slide.imageUrl || DEFAULT_BANNER_BG;
  return (
    <div
      aria-hidden={!active}
      className={`absolute inset-0 transition-opacity duration-700 ${active ? 'opacity-100' : 'opacity-0'}`}
    >
      <img
        src={imageUrl}
        alt={slide.title || 'Banner'}
        className="w-full h-full object-cover"
        loading="lazy"
      />
      <div className="absolute inset-0 bg-gradient-to-r from-black/45 via-black/20 to-transparent" />
      <div className="absolute inset-0 opacity-20" style={{ backgroundImage: 'url("data:image/svg+xml,%3Csvg width=\'60\' height=\'60\' viewBox=\'0 0 60 60\' xmlns=\'http://www.w3.org/2000/svg\'%3E%3Cg fill=\'none\' fill-rule=\'evenodd\'%3E%3Cg fill=\'%23fff\' fill-opacity=\'0.15\'%3E%3Cpath d=\'M36 34v-4h-2v4h-4v2h4v4h2v-4h4v-2h-4zm0-30V0h-2v4h-4v2h4v4h2V6h4V4h-4zM6 34v-4H4v4H0v2h4v4h2v-4h4v-2H6zM6 4V0H4v4H0v2h4v4h2V6h4V4H6z\'/%3E%3C/g%3E%3C/g%3E%3C/svg%3E")' }} />
    </div>
  );
}
