// Public "Useful Links" tool. Renders a grid of link cards (site logo,
// short description, link) that the admin manages from /admin → Useful
// Links tab. Anyone (logged-in or anonymous) can view the grid.
//
// This is a free public directory: no credits, no sign-in, no gate.
// Its route (/tools/useful-links) deliberately has no ToolGateGuard
// and this page reads no useToolGate property.

import React, { useEffect, useState } from 'react';
import { Link2, Loader2, ExternalLink, Tag, Star } from 'lucide-react';
import PageLayout from '../components/PageLayout';
import SiteMeta from '../components/SiteMeta';
import {
  listPublishedUsefulLinks,
  toSafeHttpUrl,
} from '../services/usefulLinksService';

export default function ToolUsefulLinks() {
  const [links, setLinks] = useState(null);
  const [err, setErr] = useState('');

  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const list = await listPublishedUsefulLinks();
        if (alive) setLinks(list);
      } catch (e) {
        if (alive) setErr(e?.message || 'Failed to load links.');
      }
    })();
    return () => {
      alive = false;
    };
  }, []);

  return (
    <PageLayout maxWidth="max-w-6xl">
      <SiteMeta
        title="Useful Links — Curated resources for creators | CSV Tree"
        description="Hand-picked links to research, resources, automation and tools the CSV Tree community finds useful."
        keywords={['creator resources', 'microstock resources', 'design resources directory', 'free tools for creators']}
      />

      <div className="mb-8">
        <div className="flex items-center gap-3 mb-2">
          <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-green-400 to-emerald-600 text-white flex items-center justify-center shadow-md">
            <Link2 size={18} />
          </div>
          <h1 className="text-2xl font-extrabold tracking-tight">Useful Links</h1>
        </div>
        <p className="text-sm text-gray-500 dark:text-gray-400 max-w-2xl">
          Curated links to sites, tools and downloads the CSV Tree community finds useful.
          Click any card to open it in a new tab.
        </p>
      </div>

      {err && (
        <div className="mb-6 px-4 py-3 rounded-lg bg-red-50 dark:bg-red-900/20 text-red-700 dark:text-red-300 text-sm">
          {err}
        </div>
      )}

      {!links && !err && (
        <div className="py-20 flex items-center justify-center text-gray-400 dark:text-gray-500 text-sm">
          <Loader2 size={18} className="animate-spin mr-2" />
          Loading links…
        </div>
      )}

      {links && links.length === 0 && !err && (
        <div className="py-20 text-center text-gray-500 dark:text-gray-400">
          <Link2 size={36} className="mx-auto mb-3 opacity-50" />
          <p className="text-sm">No links yet. Check back soon.</p>
          <a
            href="/tools"
            className="mt-5 inline-flex items-center rounded-xl px-4 py-2.5 text-sm font-semibold bg-gray-900 text-white dark:bg-white dark:text-gray-900 hover:opacity-90"
          >
            Browse all tools
          </a>
        </div>
      )}

      {links && links.length > 0 && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {links.map((link) => (
            <UsefulLinkCard key={link.id} link={link} />
          ))}
        </div>
      )}
    </PageLayout>
  );
}

function UsefulLinkCard({ link }) {
  const [logoFailed, setLogoFailed] = useState(false);
  // Defence in depth: the service already filters unsafe URLs, but never
  // render a raw Firestore url into an href here either.
  const safeUrl = toSafeHttpUrl(link.url);
  if (!safeUrl) return null;
  const host = safeUrl.replace(/^https?:\/\//, '').replace(/\/.*/, '');

  return (
    <a
      href={safeUrl}
      target="_blank"
      rel="noopener noreferrer"
      className="group block bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-700 rounded-2xl p-5 sm:p-6 shadow-sm hover:shadow-lg hover:border-green-200 dark:hover:border-green-900 transition-all"
    >
      <div className="flex items-start gap-3 mb-3">
        <div className="w-12 h-12 rounded-xl bg-gray-100 dark:bg-gray-800 overflow-hidden shrink-0 flex items-center justify-center">
          {link.logoUrl && !logoFailed ? (
            <img
              src={link.logoUrl}
              alt={`${link.name} icon`}
              className="w-full h-full object-contain"
              onError={() => setLogoFailed(true)}
            />
          ) : (
            <Link2 size={20} className="text-gray-400" />
          )}
        </div>
        <div className="flex-1 min-w-0">
          <h3 className="text-sm font-bold text-gray-900 dark:text-white truncate group-hover:text-green-600 dark:group-hover:text-green-400 transition-colors">
            {link.name}
          </h3>
          {link.category && (
            <p className="text-[11px] text-gray-400 dark:text-gray-500 mt-0.5">
              {link.category}
            </p>
          )}
        </div>
        <ExternalLink
          size={13}
          className="shrink-0 text-gray-300 dark:text-gray-600 group-hover:text-green-500 transition-colors"
        />
      </div>

      <p className="text-xs text-gray-600 dark:text-gray-400 leading-relaxed mb-3 line-clamp-3 min-h-[3rem]">
        {link.shortDescription || link.description || ''}
      </p>

      <div className="flex items-center justify-between text-[10px] text-gray-400 dark:text-gray-500">
        <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-gray-100 dark:bg-gray-800">
          {link.featured ? (
            <>
              <Star size={8} className="text-amber-500 fill-current" /> Featured
            </>
          ) : (
            <>
              <Tag size={8} /> {link.category || 'Link'}
            </>
          )}
        </span>
        <span className="inline-flex items-center gap-1 truncate max-w-[60%]">
          <ExternalLink size={10} />
          <span className="truncate">{host}</span>
        </span>
      </div>
    </a>
  );
}
