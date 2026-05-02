import React from 'react';
import { Globe, Mail, User } from 'lucide-react';
import { Github, Twitter, Instagram, Linkedin, Youtube, Facebook } from '../icons/SocialIcons';
import { useSiteSettings } from '../../contexts/SettingsContext';
import PopoverBackdrop from './PopoverBackdrop';

const SOCIAL_ICONS = {
  github: Github,
  website: Globe,
  twitter: Twitter,
  instagram: Instagram,
  linkedin: Linkedin,
  youtube: Youtube,
  facebook: Facebook,
  email: Mail,
};

function buildHref(key, value) {
  if (!value) return null;
  if (key === 'email') return `mailto:${value}`;
  if (/^https?:\/\//i.test(value)) return value;
  return `https://${value}`;
}

export default function DeveloperBioPopup({ onClose, anchorRight = true }) {
  const { settings } = useSiteSettings();
  const dev = settings?.developer || {};
  if (dev.enabled === false) return null;

  const links = Object.entries(dev.links || {}).filter(([, v]) => !!v);

  return (
    <>
      <PopoverBackdrop onClose={onClose} />
      <div className={`absolute top-full mt-2 ${anchorRight ? 'right-0' : 'left-0'} w-80 max-w-[calc(100vw-2rem)] z-50 rounded-2xl bg-white dark:bg-gray-900 border border-gray-100 dark:border-gray-800 shadow-2xl overflow-hidden`}>
        <div className="px-5 pt-5 pb-4 text-center">
          <div className="mx-auto w-20 h-20 rounded-2xl bg-gradient-to-br from-green-100 to-blue-100 dark:from-green-900/30 dark:to-blue-900/30 ring-2 ring-green-400/40 flex items-center justify-center overflow-hidden mb-3">
            {dev.photoUrl ? (
              <img src={dev.photoUrl} alt={dev.name || 'Developer'} className="w-full h-full object-cover" />
            ) : (
              <User size={28} className="text-green-500" />
            )}
          </div>
          {dev.name && <p className="text-sm font-extrabold tracking-wide text-gray-900 dark:text-white">{dev.name}</p>}
          {dev.role && <p className="text-[11px] font-bold tracking-wider text-green-500 mt-0.5">{dev.role}</p>}
          {dev.bio && (
            <p className="text-xs text-gray-500 dark:text-gray-400 leading-relaxed mt-3 italic">
              {dev.bio}
            </p>
          )}
        </div>

        {links.length > 0 && (
          <div className="border-t border-gray-100 dark:border-gray-800 py-3 px-5 flex items-center justify-center flex-wrap gap-2">
            {links.map(([key, value]) => {
              const Icon = SOCIAL_ICONS[key] || Globe;
              const href = buildHref(key, value);
              if (!href) return null;
              return (
                <a
                  key={key}
                  href={href}
                  target={/^mailto:/.test(href) ? undefined : '_blank'}
                  rel="noopener noreferrer"
                  aria-label={key}
                  className="w-9 h-9 rounded-full bg-gray-100 dark:bg-gray-800 flex items-center justify-center text-gray-500 dark:text-gray-400 hover:text-green-500 hover:bg-green-50 dark:hover:bg-green-900/20 transition-all"
                >
                  <Icon size={14} />
                </a>
              );
            })}
          </div>
        )}
      </div>
    </>
  );
}
