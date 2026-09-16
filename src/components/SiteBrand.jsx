import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useSiteSettings } from '../contexts/SettingsContext';

const DEFAULT_LOGO = '/logo.png';
const DEFAULT_LOGO_DARK = '/logo-white.png';

const HEIGHTS = { sm: 'h-6', md: 'h-9', lg: 'h-10' };

// `blob:` object URLs die on reload (the legacy uploader stored them in
// Firestore) — treat them as unset so the bundled logo shows instead.
function cleanUrl(v) {
  const s = String(v || '').trim();
  return s.startsWith('blob:') ? '' : s;
}

export default function SiteBrand({
  size = 'md',
  as = Link,
  to = '/',
  className = '',
  variant = 'auto',
  slot = 'header',
}) {
  const { settings } = useSiteSettings();
  const [imgBroken, setImgBroken] = useState(false);
  const brand = settings?.brand || {};
  const Component = as || Link;

  const textSize = size === 'lg' ? 'text-2xl' : size === 'sm' ? 'text-base' : 'text-lg';
  const imgH = HEIGHTS[size] || HEIGHTS.md;

  const accent = brand.nameAccent || (brand.name ? brand.name.split(' ')[0] : 'CSV');
  const rest = brand.nameRest || (brand.name ? brand.name.split(' ').slice(1).join(' ') : 'TREE');

  // Admin uploads win; anything missing falls back to the bundled
  // wordmark so the brand can never render broken/empty.
  const customLight = cleanUrl(brand.logoUrl);
  const customDark = cleanUrl(brand.logoUrlDark);
  const customFooter = cleanUrl(brand.footerLogoUrl);

  const lightSrc = customLight || DEFAULT_LOGO;
  const darkSrc = customDark || DEFAULT_LOGO_DARK;
  // Footer sits on a dark band — prefer the dark logo chain.
  const footerSrc = customFooter || customDark || DEFAULT_LOGO_DARK;

  useEffect(() => {
    setImgBroken(false);
  }, [customLight, customDark, customFooter, variant, slot]);

  const props = Component === Link ? { to } : { href: to };
  const onError = () => setImgBroken(true);

  let visual = null;
  if (slot === 'footer') {
    visual = (
      <img
        src={footerSrc}
        alt={brand.name || 'CSV Tree'}
        className={`${imgH} w-auto object-contain`}
        onError={onError}
      />
    );
  } else if (variant === 'light') {
    visual = (
      <img
        src={lightSrc}
        alt={brand.name || 'CSV Tree'}
        className={`${imgH} w-auto object-contain`}
        onError={onError}
      />
    );
  } else if (variant === 'dark') {
    visual = (
      <img
        src={darkSrc}
        alt={brand.name || 'CSV Tree'}
        className={`${imgH} w-auto object-contain`}
        onError={onError}
      />
    );
  } else {
    visual = (
      <>
        <img
          src={lightSrc}
          alt={brand.name || 'CSV Tree'}
          className={`${imgH} w-auto object-contain dark:hidden`}
          onError={onError}
        />
        <img
          src={darkSrc}
          alt=""
          aria-hidden="true"
          className={`${imgH} w-auto object-contain hidden dark:block`}
          onError={onError}
        />
      </>
    );
  }

  return (
    <Component {...props} className={`flex items-center gap-2 ${textSize} font-extrabold tracking-tight shrink-0 ${className}`}>
      {imgBroken ? (
        <span>
          <span className="text-green-500">{accent}</span>
          {rest ? <span className="text-gray-900 dark:text-white"> {rest}</span> : null}
        </span>
      ) : (
        visual
      )}
    </Component>
  );
}
