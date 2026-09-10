// Generic admin-managed content page rendered at /p/:slug.
//
// The full page list lives in `settings.pages.items` and is edited via
// `Admin → Site config → Pages`. Each slot has a slug, title, optional
// banner image and a Markdown body. Disabled slots and missing slugs
// fall through to the existing 404 page.
//
// This file is intentionally tiny — most of the work lives in the admin
// editor. The render path just looks up the matching enabled slot and
// pipes its Markdown body through `marked` into the standard PageLayout.

import React from 'react';
import { useParams } from 'react-router-dom';
import { marked } from 'marked';
import PageLayout from '../components/PageLayout';
import SiteMeta from '../components/SiteMeta';
import NotFound from './NotFound';
import { useSiteSettings } from '../contexts/SettingsContext';

// Configure once at module load — GFM support (tables, strikethrough,
// task lists) and treat single newlines as <br>, which matches what
// non-technical admins expect when typing into a textarea.
marked.setOptions({ gfm: true, breaks: true });

export default function CustomPage() {
  const { slug } = useParams();
  const { settings } = useSiteSettings();

  const items = settings?.pages?.items || [];
  const page = items.find(
    (p) => p && p.enabled && (p.slug || '').trim().toLowerCase() === (slug || '').trim().toLowerCase(),
  );

  if (!page) return <NotFound />;

  // marked returns a string; we need to pass it through
  // dangerouslySetInnerHTML. Page content is editable only by the admin
  // (Firestore rules), so we trust the source.
  const html = marked.parse(page.body || '');

  return (
    <PageLayout hideToolNav>
      <SiteMeta
        title={page.title || 'Page'}
        description={page.subtitle || ''}
        image={page.bannerImage}
        noindex={!!page.noindex}
        path={`/p/${page.slug}`}
      />

      {page.bannerImage && (
        <div className="mb-6 overflow-hidden rounded-2xl border border-gray-200 dark:border-gray-800">
          <img
            src={page.bannerImage}
            alt={page.title || ''}
            className="w-full h-auto object-cover"
            loading="lazy"
          />
        </div>
      )}

      <div className="mb-6">
        <h1 className="text-3xl font-extrabold mb-2">{page.title || 'Untitled'}</h1>
        {page.subtitle && (
          <p className="text-sm text-gray-500 dark:text-gray-400 leading-relaxed max-w-2xl">
            {page.subtitle}
          </p>
        )}
      </div>

      <article
        className="custom-page-body text-sm leading-relaxed text-gray-700 dark:text-gray-300"
        // eslint-disable-next-line react/no-danger
        dangerouslySetInnerHTML={{ __html: html }}
      />
    </PageLayout>
  );
}
