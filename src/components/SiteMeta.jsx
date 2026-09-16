import React from 'react';
import { useSiteSettings } from '../contexts/SettingsContext';

/**
 * Page-level SEO metadata. Uses React 19's native support for hoisting
 * <title>, <meta>, and <link> tags from anywhere in the tree into <head>.
 *
 * Pass page-specific overrides; site-wide defaults come from admin settings.
 *
 * Props:
 *  - title           Page-specific title (suffixed with site name).
 *  - description     Page-specific description.
 *  - path            Override the canonical path (defaults to current).
 *  - image           OG / Twitter image override.
 *  - type            OG type — defaults to 'website'.
 *  - noindex         Mark the page as `noindex,nofollow`.
 *  - keywords        Page-specific keywords (string or array). Falls back
 *                    to site-wide settings.seo.keywords.
 *  - jsonLd          Optional JSON-LD object (or array of objects) injected
 *                    as <script type="application/ld+json"> tags. Useful for
 *                    SoftwareApplication / BreadcrumbList per-page schemas.
 */
export default function SiteMeta({
  title,
  description,
  path = '',
  image,
  type = 'website',
  noindex = false,
  keywords,
  jsonLd,
}) {
  const { settings } = useSiteSettings();
  const brand = settings?.brand || {};
  const seo = settings?.seo || {};

  const siteName = brand.name || 'CSV Tree';
  const finalTitle = title ? `${title} | ${siteName}` : `${siteName} | ${brand.tagline || 'AI Metadata Generator'}`;
  const finalDescription = description || brand.description || 'AI-powered metadata generator for microstock contributors.';
  const finalKeywords = Array.isArray(keywords)
    ? keywords.join(', ')
    : (keywords || seo.keywords || '');

  const origin = typeof window !== 'undefined' ? window.location.origin : '';
  const ogImage = image || seo.ogImage || (origin ? `${origin}/og-image.jpg` : '');
  const canonical = origin ? `${origin}${path || (typeof window !== 'undefined' ? window.location.pathname : '/')}` : null;

  const jsonLdEntries = jsonLd
    ? (Array.isArray(jsonLd) ? jsonLd : [jsonLd])
    : [];

  return (
    <>
      <title>{finalTitle}</title>
      <meta name="description" content={finalDescription} />
      {finalKeywords && <meta name="keywords" content={finalKeywords} />}
      {noindex && <meta name="robots" content="noindex,nofollow" />}
      {canonical && <link rel="canonical" href={canonical} />}

      {/* Open Graph */}
      <meta property="og:title" content={finalTitle} />
      <meta property="og:description" content={finalDescription} />
      <meta property="og:type" content={type} />
      <meta property="og:site_name" content={siteName} />
      {canonical && <meta property="og:url" content={canonical} />}
      {ogImage && <meta property="og:image" content={ogImage} />}

      {/* Twitter */}
      <meta name="twitter:card" content={ogImage ? 'summary_large_image' : 'summary'} />
      <meta name="twitter:title" content={finalTitle} />
      <meta name="twitter:description" content={finalDescription} />
      {seo.twitterHandle && <meta name="twitter:site" content={seo.twitterHandle} />}
      {ogImage && <meta name="twitter:image" content={ogImage} />}

      {jsonLdEntries.map((entry, idx) => (
        <script
          key={idx}
          type="application/ld+json"
          // eslint-disable-next-line react/no-danger
          dangerouslySetInnerHTML={{ __html: JSON.stringify(entry) }}
        />
      ))}
    </>
  );
}
