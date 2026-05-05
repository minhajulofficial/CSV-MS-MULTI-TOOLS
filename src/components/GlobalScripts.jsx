// Mounts admin-configured site-wide <script> / <meta> snippets into
// document.head and document.body. Used for ad-network embeds that
// must load once per page (Adsterra Social Bar / Popunder, GTM,
// AdSense pagead, search-console verification meta tags, etc.).
//
// The snippets pasted into Admin → Site config → Site-wide scripts are
// run through the same `injectHtmlWithScripts` helper used by AdSlot,
// which programmatically re-creates <script> elements so they actually
// execute (the browser refuses to run scripts inserted via innerHTML).

import { useEffect } from 'react';
import { useSiteSettings } from '../contexts/SettingsContext';
import { injectHtmlWithScripts } from '../utils/injectHtmlScripts';

export default function GlobalScripts() {
  const { settings } = useSiteSettings();
  const cfg = settings?.globalScripts;
  const enabled = cfg?.enabled === true;
  const headHtml = cfg?.head || '';
  const bodyHtml = cfg?.body || '';

  useEffect(() => {
    if (!enabled || !headHtml) return undefined;
    const host = document.createElement('div');
    host.dataset.csvtreeGlobalScripts = 'head';
    document.head.appendChild(host);
    const cleanup = injectHtmlWithScripts(host, headHtml);
    return () => {
      cleanup();
      if (host.parentNode) host.parentNode.removeChild(host);
    };
  }, [enabled, headHtml]);

  useEffect(() => {
    if (!enabled || !bodyHtml) return undefined;
    const host = document.createElement('div');
    host.dataset.csvtreeGlobalScripts = 'body';
    document.body.appendChild(host);
    const cleanup = injectHtmlWithScripts(host, bodyHtml);
    return () => {
      cleanup();
      if (host.parentNode) host.parentNode.removeChild(host);
    };
  }, [enabled, bodyHtml]);

  return null;
}
