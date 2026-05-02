import React, { useState } from 'react';
import { X, Copy, Check, Download, MessageCircle } from 'lucide-react';
import { Twitter, Facebook, Linkedin } from './icons/SocialIcons';
import useEscapeKey from '../hooks/useEscapeKey';

const DEFAULT_SHARE_URL = 'https://csvtree.app';
const SHARE_TEXT = 'I just generated metadata in seconds with CSV Tree — try it free:';

export default function SuccessModal({ open, mode = 'metadata', onClose, onDownload, count = 0 }) {
  const [copied, setCopied] = useState(false);
  const [hideForever, setHideForever] = useState(false);

  useEscapeKey(open ? onClose : undefined);

  if (!open) return null;

  const url = (typeof window !== 'undefined' && window.location?.origin) || DEFAULT_SHARE_URL;
  const shareUrl = encodeURIComponent(url);
  const shareText = encodeURIComponent(SHARE_TEXT);

  const isPrompt = mode === 'img2prompt';
  const title = isPrompt ? 'Prompts Generated!' : 'Metadata Generated!';
  const subtitle = `Successfully generated ${count} ${isPrompt ? 'prompt' : 'metadata set'}${count === 1 ? '' : 's'}.`;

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

  return (
    <div className="fixed inset-0 z-[60] bg-black/60 backdrop-blur-sm flex items-center justify-center p-4" onClick={close}>
      <div
        className="w-full max-w-md rounded-2xl bg-white dark:bg-gray-900 shadow-2xl border border-gray-200 dark:border-gray-800 overflow-hidden"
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

        <div className="px-5 pb-3">
          <p className="text-[10px] font-bold text-gray-500 dark:text-gray-400 uppercase tracking-wider mb-2">Share with your network</p>
          <div className="grid grid-cols-3 gap-2">
            <ShareButton href={`https://twitter.com/intent/tweet?text=${shareText}&url=${shareUrl}`} label="Twitter" icon={<Twitter size={16} />} />
            <ShareButton href={`https://www.facebook.com/sharer/sharer.php?u=${shareUrl}`} label="Facebook" icon={<Facebook size={16} />} />
            <ShareButton href={`https://www.linkedin.com/sharing/share-offsite/?url=${shareUrl}`} label="LinkedIn" icon={<Linkedin size={16} />} />
          </div>
        </div>

        <div className="px-5 pb-3">
          <p className="text-[10px] font-bold text-gray-500 dark:text-gray-400 uppercase tracking-wider mb-2">Share CSV Tree</p>
          <div className="flex gap-2">
            <input value={url} readOnly className="flex-1 px-3 py-2 rounded-lg bg-gray-100 dark:bg-gray-800 text-xs font-mono text-gray-600 dark:text-gray-300 border border-transparent focus:outline-none" />
            <button onClick={copyLink} className="px-3 py-2 rounded-lg bg-gray-900 dark:bg-white text-white dark:text-gray-900 text-xs font-bold uppercase tracking-wider hover:opacity-90 transition-opacity inline-flex items-center gap-1.5">
              {copied ? <Check size={13} /> : <Copy size={13} />} Copy Link
            </button>
          </div>
        </div>

        <div className="px-5 pb-3">
          <p className="text-[10px] font-bold text-gray-500 dark:text-gray-400 uppercase tracking-wider mb-2">More ways to engage</p>
          <a
            href="https://chat.whatsapp.com/"
            target="_blank"
            rel="noopener noreferrer"
            className="block w-full px-4 py-2.5 rounded-xl border border-gray-200 dark:border-gray-700 hover:bg-gray-50 dark:hover:bg-gray-800/50 transition-colors mb-2"
          >
            <div className="flex items-center gap-2">
              <MessageCircle size={14} className="text-green-500" />
              <div>
                <p className="text-sm font-semibold">Join our WhatsApp Group</p>
                <p className="text-[10px] text-gray-500 dark:text-gray-400">Get support, share tips, and connect with other users.</p>
              </div>
            </div>
          </a>
          <button
            onClick={() => { onDownload?.(); close(); }}
            className="block w-full px-4 py-2.5 rounded-xl border border-gray-200 dark:border-gray-700 hover:bg-gray-50 dark:hover:bg-gray-800/50 transition-colors text-left"
          >
            <div className="flex items-center gap-2">
              <Download size={14} className="text-blue-500" />
              <div>
                <p className="text-sm font-semibold">Download {isPrompt ? 'Prompts' : 'Metadata'} CSV</p>
                <p className="text-[10px] text-gray-500 dark:text-gray-400">Export your generated content.</p>
              </div>
            </div>
          </button>
        </div>

        <div className="px-5 py-3 flex items-center justify-between border-t border-gray-100 dark:border-gray-800">
          <label className="flex items-center gap-2 text-xs text-gray-500 dark:text-gray-400 cursor-pointer">
            <input type="checkbox" checked={hideForever} onChange={(e) => setHideForever(e.target.checked)} className="accent-green-500" />
            Don't show again
          </label>
          <button onClick={close} className="px-5 py-1.5 rounded-lg text-xs font-bold uppercase tracking-wider border border-gray-200 dark:border-gray-700 hover:bg-gray-50 dark:hover:bg-gray-800 transition-colors">
            Close
          </button>
        </div>
      </div>
    </div>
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
