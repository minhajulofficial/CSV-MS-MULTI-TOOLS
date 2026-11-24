import React, { useState } from 'react';
import { createPortal } from 'react-dom';
import { X, Copy, Check, Download, MessageCircle } from 'lucide-react';
import { Twitter, Facebook, Linkedin } from './icons/SocialIcons';
import useEscapeKey from '../hooks/useEscapeKey';
import { useSiteSettings } from '../contexts/SettingsContext';
import { isWhatsAppInviteUrl, shareTextForMode } from '../services/generatorUiHelpers';

// P15: the live site is csvtree.pro.bd — the old csvtree.app fallback was
// wrong (harmless live, where window.location.origin wins, but wrong).
const DEFAULT_SHARE_URL = 'https://csvtree.pro.bd';

function interpolate(template, vars) {
  if (typeof template !== 'string') return '';
  return template.replace(/\{(\w+)\}/g, (_, key) =>
    Object.prototype.hasOwnProperty.call(vars, key) ? String(vars[key]) : `{${key}}`
  );
}

export default function SuccessModal({ open, mode = 'metadata', onClose, onDownload, onDownloadZip, zipDisabledReason = null, count = 0 }) {
  const [copied, setCopied] = useState(false);
  const [hideForever, setHideForever] = useState(false);
  const { settings } = useSiteSettings();
  const cfg = settings?.successModal || {};

  useEscapeKey(open ? onClose : undefined);

  if (!open) return null;
  if (typeof document === 'undefined') return null;

  const isPrompt = mode === 'img2prompt';
  const url =
    (cfg.shareUrl && cfg.shareUrl.trim()) ||
    (typeof window !== 'undefined' && window.location?.origin) ||
    DEFAULT_SHARE_URL;
  const shareUrl = encodeURIComponent(url);
  // F5: the share text is mode-aware — prompt-mode shares no longer claim
  // "generated metadata". An admin-set shareText still wins for both modes.
  const shareText = encodeURIComponent(shareTextForMode(cfg.shareText, isPrompt));

  const title = isPrompt
    ? (cfg.promptTitle || 'Prompts Generated!')
    : (cfg.title || 'Metadata Generated!');
  const subtitleTemplate = isPrompt
    ? (cfg.promptSubtitleTemplate || `Successfully generated {count} prompt${count === 1 ? '' : 's'}.`)
    : (cfg.subtitleTemplate || `Successfully generated {count} metadata set${count === 1 ? '' : 's'}.`);
  const subtitle = interpolate(subtitleTemplate, { count });

  const showSocialShare = cfg.showSocialShare !== false;
  const showShareLink = cfg.showShareLink !== false;
  const showWhatsApp = cfg.showWhatsApp !== false;
  const showDownload = cfg.showDownload !== false;
  const showDontShowAgain = cfg.showDontShowAgain !== false;
  // F6: a bare https://chat.whatsapp.com/ root (the old shipped default)
  // is not a real invite — hide the row unless the URL carries a code.
  const whatsappUrl = cfg.whatsappUrl || '';
  const hasWhatsAppInvite = isWhatsAppInviteUrl(whatsappUrl);
  const showEngageSection = (showWhatsApp && hasWhatsAppInvite) || showDownload;

  const shareSectionTitle = cfg.shareSectionTitle || 'Share with your network';
  const shareLinkSectionTitle = cfg.shareLinkSectionTitle || 'Share CSV Tree';
  const engageSectionTitle = cfg.engageSectionTitle || 'More ways to engage';
  const whatsappTitle = cfg.whatsappTitle || 'Join our WhatsApp Group';
  const whatsappDescription = cfg.whatsappDescription || 'Get support, share tips, and connect with other users.';
  const downloadDescription = cfg.downloadDescription || 'Export your generated content.';

  function copyLink() {
    navigator.clipboard.writeText(url);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  }

  function close() {
    if (hideForever) {
      try { localStorage.setItem('csvtree_hide_success_modal', '1'); } catch {}
    }
    onClose();
  }

  // Render via a portal to document.body so the fixed-position overlay is
  // not contained inside any ancestor that establishes a transform/filter
  // stacking context (e.g. `.page-enter` whose final keyframe leaves a
  // `transform: translateY(0)` on the parent and would otherwise turn this
  // `fixed` element into an `absolute`-positioned one — making the modal
  // appear far below the viewport when the page has many results.
  return createPortal(
    <div className="fixed inset-0 z-[60] bg-black/60 flex items-center justify-center p-4 modal-overlay" onClick={close}>
      <div
        className="w-full max-w-md rounded-2xl bg-white dark:bg-gray-900 shadow-2xl border border-gray-200 dark:border-gray-800 overflow-hidden modal-content max-h-[calc(100vh-2rem)] overflow-y-auto"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-5 pt-5 pb-3 flex items-start justify-between">
          <div>
            <h2 className="text-xl font-bold">{title}</h2>
            <p className="text-xs text-gray-500 dark:text-gray-400 mt-1">{subtitle}</p>
          </div>
          <button onClick={close} className="p-1 -mr-1 rounded-lg text-gray-400 hover:text-gray-700 dark:hover:text-gray-200 transition-colors">
            <X size={18} />
          </button>
        </div>

        {showSocialShare && (
          <div className="px-5 pb-3">
            <p className="text-[10px] font-bold text-gray-500 dark:text-gray-400 uppercase tracking-wider mb-2">{shareSectionTitle}</p>
            <div className="grid grid-cols-3 gap-2">
              <ShareButton href={`https://twitter.com/intent/tweet?text=${shareText}&url=${shareUrl}`} label="X" icon={<Twitter size={16} />} />
              <ShareButton href={`https://www.facebook.com/sharer/sharer.php?u=${shareUrl}`} label="Facebook" icon={<Facebook size={16} />} />
              <ShareButton href={`https://www.linkedin.com/sharing/share-offsite/?url=${shareUrl}`} label="LinkedIn" icon={<Linkedin size={16} />} />
            </div>
          </div>
        )}

        {showShareLink && (
          <div className="px-5 pb-3">
            <p className="text-[10px] font-bold text-gray-500 dark:text-gray-400 uppercase tracking-wider mb-2">{shareLinkSectionTitle}</p>
            <div className="flex gap-2">
              <input value={url} readOnly className="flex-1 px-3 py-2 rounded-lg bg-gray-100 dark:bg-gray-800 text-xs font-mono text-gray-600 dark:text-gray-300 border border-transparent focus:outline-none" />
              <button onClick={copyLink} className="px-3 py-2 rounded-lg bg-gray-900 dark:bg-white text-white dark:text-gray-900 text-xs font-bold uppercase tracking-wider hover:opacity-90 transition-opacity inline-flex items-center gap-1.5">
                {copied ? <Check size={13} /> : <Copy size={13} />} Copy Link
              </button>
            </div>
          </div>
        )}

        {showEngageSection && (
          <div className="px-5 pb-3">
            <p className="text-[10px] font-bold text-gray-500 dark:text-gray-400 uppercase tracking-wider mb-2">{engageSectionTitle}</p>
            {showWhatsApp && hasWhatsAppInvite && (
              <a
                href={whatsappUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="block w-full px-4 py-2.5 rounded-xl border border-gray-200 dark:border-gray-700 hover:bg-gray-50 dark:hover:bg-gray-800/50 transition-colors mb-2"
              >
                <div className="flex items-center gap-2">
                  <MessageCircle size={14} className="text-green-500" />
                  <div>
                    <p className="text-sm font-semibold">{whatsappTitle}</p>
                    <p className="text-[10px] text-gray-500 dark:text-gray-400">{whatsappDescription}</p>
                  </div>
                </div>
              </a>
            )}
            {showDownload && (
              <button
                type="button"
                onClick={() => {
                  try { onDownload?.(); } catch {}
                  close();
                }}
                className="w-full px-4 py-3 rounded-xl bg-gradient-to-r from-green-500 to-emerald-600 text-white shadow-sm hover:opacity-95 active:scale-[0.99] transition-all text-left"
              >
                <div className="flex items-center gap-2">
                  <Download size={16} className="text-white" />
                  <div>
                    {/* F1: prompt mode exports prompts.txt, not a CSV. */}
                    <p className="text-sm font-bold">Download {isPrompt ? 'Prompts TXT' : 'Metadata CSV'}</p>
                    <p className="text-[10px] text-green-100">{downloadDescription}</p>
                  </div>
                </div>
              </button>
            )}
            {/* F2: embedded-files download, beside the CSV/TXT button.
                Shown in metadata mode only (the workbench passes
                onDownloadZip only then); disabled with the reason when
                nothing in this batch can be embedded. */}
            {showDownload && onDownloadZip && (
              <button
                type="button"
                disabled={!!zipDisabledReason}
                onClick={() => {
                  if (zipDisabledReason) return;
                  try { onDownloadZip?.(); } catch {}
                  close();
                }}
                title={zipDisabledReason || 'Download the original files with metadata embedded'}
                className="w-full px-4 py-3 mt-2 rounded-xl border border-green-500 dark:border-green-600 text-green-700 dark:text-green-300 hover:bg-green-50 dark:hover:bg-green-900/20 disabled:opacity-40 disabled:cursor-not-allowed transition-all text-left"
              >
                <div className="flex items-center gap-2">
                  <Download size={16} />
                  <div>
                    <p className="text-sm font-bold">Download embedded ZIP</p>
                    <p className="text-[10px] text-gray-500 dark:text-gray-400">{zipDisabledReason || 'Original files with metadata embedded.'}</p>
                  </div>
                </div>
              </button>
            )}
          </div>
        )}

        <div className="px-5 py-3 flex items-center justify-between border-t border-gray-100 dark:border-gray-800">
          {showDontShowAgain ? (
            <label className="flex items-center gap-2 text-xs text-gray-500 dark:text-gray-400 cursor-pointer">
              <input type="checkbox" checked={hideForever} onChange={(e) => setHideForever(e.target.checked)} className="accent-green-500" />
              Don't show again
            </label>
          ) : <span />}
          <button onClick={close} className="px-5 py-1.5 rounded-lg text-xs font-bold uppercase tracking-wider border border-gray-200 dark:border-gray-700 hover:bg-gray-50 dark:hover:bg-gray-800 transition-colors">
            Close
          </button>
        </div>
      </div>
    </div>,
    document.body,
  );
}

function ShareButton({ href, label, icon }) {
  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      className="flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl border border-gray-200 dark:border-gray-700 hover:bg-gray-50 dark:hover:bg-gray-800/50 transition-colors text-sm font-semibold"
    >
      {icon}
      {label}
    </a>
  );
}
