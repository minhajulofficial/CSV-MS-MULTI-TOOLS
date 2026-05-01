import React from 'react';
import { Link } from 'react-router-dom';
import { useSiteSettings } from '../contexts/SettingsContext';

export default function SiteBrand({ size = 'md', as = Link, to = '/', className = '' }) {
  const { settings } = useSiteSettings();
  const brand = settings?.brand || {};
  const Component = as || Link;

  const textSize = size === 'lg' ? 'text-2xl' : size === 'sm' ? 'text-base' : 'text-lg';
  const imgSize = size === 'lg' ? 32 : size === 'sm' ? 18 : 22;

  const accent = brand.nameAccent || (brand.name ? brand.name.split(' ')[0] : 'CSV');
  const rest = brand.nameRest || (brand.name ? brand.name.split(' ').slice(1).join(' ') : 'TREE');

  const props = Component === Link ? { to } : { href: to };

  return (
    <Component {...props} className={`flex items-center gap-2 ${textSize} font-extrabold tracking-tight ${className}`}>
      {brand.logoUrl ? (
        <img
          src={brand.logoUrl}
          alt={brand.name || 'Logo'}
          width={imgSize}
          height={imgSize}
          className="rounded object-contain"
          style={{ width: imgSize, height: imgSize }}
          onError={(e) => { e.currentTarget.style.display = 'none'; }}
        />
      ) : null}
      <span>
        <span className="text-green-500">{accent}</span>
        {rest ? <span className="text-gray-900 dark:text-white"> {rest}</span> : null}
      </span>
    </Component>
  );
}
