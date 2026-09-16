import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { useSiteSettings } from '../contexts/SettingsContext';

const DEFAULT_LOGO = '/logo.png';
const DEFAULT_LOGO_DARK = '/logo-white.png';

const HEIGHTS = { sm: 'h-5', md: 'h-7', lg: 'h-9' };

export default function SiteBrand({ size = 'md', as = Link, to = '/', className = '', variant = 'auto' }) {
  const { settings } = useSiteSettings();
  const [imgBroken, setImgBroken] = useState(false);
  const brand = settings?.brand || {};
  const Component = as || Link;

  const textSize = size === 'lg' ? 'text-2xl' : size === 'sm' ? 'text-base' : 'text-lg';
  const imgH = HEIGHTS[size] || HEIGHTS.md;

  const accent = brand.nameAccent || (brand.name ? brand.name.split(' ')[0] : 'CSV');
  const rest = brand.nameRest || (brand.name ? brand.name.split(' ').slice(1).join(' ') : 'TREE');

  // Admin custom logo wins; empty (never configured) falls back to the
  // bundled wordmark so the header can never render broken/empty.
  const customLogo = String(brand.logoUrl || '').trim();
  const showImage = !imgBroken;

  const props = Component === Link ? { to } : { href: to };
  const onError = () => setImgBroken(true);

  return (
    <Component {...props} className={`flex items-center gap-2 ${textSize} font-extrabold tracking-tight shrink-0 ${className}`}>
      {showImage ? (
        customLogo ? (
          <img
            src={customLogo}
            alt={brand.name || 'Logo'}
            className={`${imgH} w-auto object-contain`}
            onError={onError}
          />
        ) : variant === 'dark' ? (
          <img
            src={DEFAULT_LOGO_DARK}
            alt={brand.name || 'CSV Tree'}
            className={`${imgH} w-auto object-contain`}
            onError={onError}
          />
        ) : variant === 'light' ? (
          <img
            src={DEFAULT_LOGO}
            alt={brand.name || 'CSV Tree'}
            className={`${imgH} w-auto object-contain`}
            onError={onError}
          />
        ) : (
          <>
            <img
              src={DEFAULT_LOGO}
              alt={brand.name || 'CSV Tree'}
              className={`${imgH} w-auto object-contain dark:hidden`}
              onError={onError}
            />
            <img
              src={DEFAULT_LOGO_DARK}
              alt=""
              aria-hidden="true"
              className={`${imgH} w-auto object-contain hidden dark:block`}
              onError={onError}
            />
          </>
        )
      ) : (
        <span>
          <span className="text-green-500">{accent}</span>
          {rest ? <span className="text-gray-900 dark:text-white"> {rest}</span> : null}
        </span>
      )}
    </Component>
  );
}
