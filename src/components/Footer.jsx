import React from 'react';
import { Link, useLocation } from 'react-router-dom';
import { Mail, Globe } from 'lucide-react';
import { Twitter, Instagram, Youtube, Facebook, Linkedin, Github } from './icons/SocialIcons';
import SiteBrand from './SiteBrand';
import { useSiteSettings } from '../contexts/SettingsContext';

const SOCIAL_ICONS = {
  twitter: Twitter,
  instagram: Instagram,
  youtube: Youtube,
  facebook: Facebook,
  linkedin: Linkedin,
  github: Github,
  email: Mail,
  website: Globe,
};

function FooterLink({ to, children }) {
  const isExternal = /^https?:\/\//i.test(to || '');
  const cls = "text-xs text-gray-500 dark:text-gray-400 hover:text-green-500 transition-colors uppercase tracking-wider";
  if (isExternal) {
    return <li><a href={to} target="_blank" rel="noopener noreferrer" className={cls}>{children}</a></li>;
  }
  return <li><Link to={to} className={cls}>{children}</Link></li>;
}

function buildSocialHref(key, value) {
  if (!value) return null;
  if (key === 'email') return `mailto:${value}`;
  if (/^https?:\/\//i.test(value) || /^mailto:/i.test(value)) return value;
  return `https://${value}`;
}

export default function Footer() {
  const { pathname } = useLocation();
  const { settings } = useSiteSettings();

  // Hide footer on all /tools/* pages
  if (pathname.startsWith('/tools')) return null;

  const footer = settings?.footer || {};
  const brand = settings?.brand || {};
  const socials = footer.socials || {};

  return (
    <footer className="mt-auto pt-12 pb-6 px-4">
      <div className="max-w-4xl mx-auto">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-8 mb-8">
          <div>
            <SiteBrand size="lg" className="mb-2" />
            <p className="text-xs text-gray-500 dark:text-gray-400 leading-relaxed mb-3">
              {footer.blurb || 'The most advanced AI-powered metadata tool for microstock contributors.'}
            </p>
            <div className="flex items-center gap-2 flex-wrap">
              {Object.entries(socials).map(([key, value]) => {
                const href = buildSocialHref(key, value);
                const Icon = SOCIAL_ICONS[key];
                if (!href || !Icon) return null;
                return (
                  <a
                    key={key}
                    href={href}
                    target={/^mailto:/.test(href) ? undefined : '_blank'}
                    rel="noopener noreferrer"
                    aria-label={key}
                    className="w-7 h-7 rounded-full bg-gray-100 dark:bg-gray-800 flex items-center justify-center text-gray-500 dark:text-gray-400 hover:text-green-500 hover:bg-green-50 dark:hover:bg-green-900/20 transition-all"
                  >
                    <Icon size={13} />
                  </a>
                );
              })}
            </div>
          </div>
          <div>
            <h4 className="text-[10px] font-bold text-gray-900 dark:text-white uppercase tracking-[0.2em] mb-3">Platform</h4>
            <ul className="space-y-2">
              <FooterLink to="/about">About Us</FooterLink>
              <FooterLink to="/pricing">Pricing</FooterLink>
              <FooterLink to="/credits">Credits</FooterLink>
              <FooterLink to="/settings">API Settings</FooterLink>
            </ul>
          </div>
          <div>
            <h4 className="text-[10px] font-bold text-gray-900 dark:text-white uppercase tracking-[0.2em] mb-3">Resources</h4>
            <ul className="space-y-2">
              <FooterLink to="/privacy">Privacy Protocol</FooterLink>
              <FooterLink to="/terms">Usage Terms</FooterLink>
              <FooterLink to="/contact">Command Support</FooterLink>
              {settings?.header?.sourceUrl && (
                <FooterLink to={settings.header.sourceUrl}>{settings.header.sourceLabel || 'Source'}</FooterLink>
              )}
            </ul>
          </div>
        </div>
        <div className="border-t border-gray-200 dark:border-gray-800 pt-4 flex items-center justify-between flex-wrap gap-2">
          <p className="text-[10px] text-gray-400 dark:text-gray-500 uppercase tracking-wider">
            © {new Date().getFullYear()} {footer.copyright || brand.name || 'CSV Tree'}.
            {footer.creditLine ? <> {footer.creditLine}</> : null}
          </p>
          {footer.showVersion !== false && (
            <p className="text-[10px] text-gray-400 dark:text-gray-500 uppercase tracking-wider">
              {footer.version || 'v3.1.0'} · Operational
            </p>
          )}
        </div>
      </div>
    </footer>
  );
}
