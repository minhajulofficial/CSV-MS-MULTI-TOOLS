import { useEffect } from 'react';
import { useSiteSettings } from '../contexts/SettingsContext';

// Keeps the browser tab icon in sync with Branding → Favicon in the
// admin panel. Falls back to the bundled icon so it never breaks.
export default function SiteFavicon() {
  const { settings } = useSiteSettings();
  const href = String(settings?.brand?.favicon || '').trim() || '/favicon.png';

  useEffect(() => {
    try {
      let link = document.querySelector('link[rel="icon"][type="image/png"]');
      if (!link) {
        link = document.createElement('link');
        link.setAttribute('rel', 'icon');
        link.setAttribute('type', 'image/png');
        document.head.appendChild(link);
      }
      link.setAttribute('href', href);
    } catch {
      /* non-DOM environment */
    }
  }, [href]);

  return null;
}
