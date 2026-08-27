// Shared asset card for the Adobe Analytics family of tools (search results,
// trending-niche downloads, weekly top-downloads leaderboard). Mirrors the
// csvnest Adobe Analytics card: thumbnail, content-type + AI badge, title,
// contributor, category, keywords, downloads/date, copy/open actions.

import React from 'react';
import {
  User,
  Tags,
  Type,
  Download,
  Calendar,
  ExternalLink,
  Check,
  Image as ImageIcon,
} from 'lucide-react';

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

export function formatDate(s) {
  if (!s) return '';
  const t = s.split('-');
  if (t.length !== 3) return s;
  const [, m, d] = t;
  const month = parseInt(m, 10);
  if (month < 1 || month > 12) return s;
  const day = parseInt(d, 10);
  if (Number.isNaN(day)) return s;
  return `${day} ${MONTHS[month - 1]} ${t[0]}`;
}

function firstToken(ct) {
  if (!ct) return null;
  const tok = ct.split('/')[0];
  if (!tok) return null;
  return tok.charAt(0).toUpperCase() + tok.slice(1);
}

const RANK_STYLES = {
  1: 'bg-amber-400 text-amber-950',
  2: 'bg-gray-300 text-gray-800',
  3: 'bg-orange-400/90 text-orange-950',
};

export default function AssetCard({ asset: a, copied, onCopy, onOpen, contributorLink, rank }) {
  const ct = firstToken(a.contentType);
  const isAi = a.aiStatus && a.aiStatus.toLowerCase().includes('ai');
  return (
    <article className="rounded-2xl bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 overflow-hidden flex flex-col hover:border-green-400/60 hover:shadow-sm transition-all group">
      <div className="relative aspect-[4/3] bg-gray-100 dark:bg-gray-950">
        {a.thumbnailUrl ? (
          <img src={a.thumbnailUrl} alt={a.title} loading="lazy" className="w-full h-full object-cover" />
        ) : (
          <div className="w-full h-full flex items-center justify-center text-gray-300 dark:text-gray-600">
            <ImageIcon size={22} />
          </div>
        )}
        <div className="absolute top-2 left-2 flex flex-col gap-1">
          {rank != null && (
            <span className={`inline-flex h-6 min-w-6 items-center justify-center rounded-lg px-1.5 text-[11px] font-extrabold shadow-sm ${RANK_STYLES[rank] || 'bg-black/60 text-white'}`}>
              #{rank}
            </span>
          )}
          {ct && (
            <span className="px-1.5 py-0.5 rounded bg-black/60 text-white text-[9px] font-bold uppercase tracking-wider">
              {ct}
            </span>
          )}
        </div>
        {a.aiStatus && (
          <span className={`absolute top-2 right-2 px-1.5 py-0.5 rounded text-[9px] font-bold ${
            isAi ? 'bg-purple-500/90 text-white' : 'bg-emerald-500/90 text-white'
          }`}>
            {isAi ? 'AI Generated' : 'Human-created'}
          </span>
        )}
      </div>

      <div className="p-3 flex-1 flex flex-col">
        <p className="text-[11px] font-bold leading-snug line-clamp-2" title={a.title}>{a.title}</p>

        <div className="flex items-center gap-1.5 mt-2">
          {a.creatorId ? (
            <button
              onClick={() => window.open(contributorLink(a.creatorId), '_self')}
              title={a.creatorName ? `${a.creatorName} · Search by this Contributor` : 'Search by this Contributor'}
              className="inline-flex items-center gap-1 text-[10px] font-bold text-green-600 dark:text-green-400 hover:underline"
            >
              <User size={10} /> {a.creatorName || a.creatorId}
            </button>
          ) : (
            <span className="inline-flex items-center gap-1 text-[10px] text-gray-400">
              <User size={10} /> Contributor ID not available
            </span>
          )}
        </div>

        {a.categoryName && (
          <p className="text-[10px] text-gray-400 dark:text-gray-500 mt-1.5">{a.categoryName}</p>
        )}

        {Array.isArray(a.keywords) && a.keywords.length > 0 && (
          <div className="flex flex-wrap gap-1 mt-2">
            {a.keywords.slice(0, 12).map((k) => (
              <span key={k} className="px-1.5 py-0.5 rounded bg-gray-100 dark:bg-gray-800 text-[9px] text-gray-600 dark:text-gray-300">
                {k}
              </span>
            ))}
          </div>
        )}

        <div className="flex items-center gap-3 mt-3 text-[10px] text-gray-500 dark:text-gray-400">
          {a.downloadCount !== null && a.downloadCount !== undefined && (
            <span className="inline-flex items-center gap-1 font-bold text-gray-700 dark:text-gray-200">
              <Download size={10} className="text-green-500" /> {a.downloadCount.toLocaleString()}
            </span>
          )}
          {a.uploadDate && (
            <span className="inline-flex items-center gap-1">
              <Calendar size={10} /> {formatDate(a.uploadDate)}
            </span>
          )}
        </div>

        <div className="flex items-center gap-2 mt-3 pt-3 border-t border-gray-100 dark:border-gray-800">
          <button
            onClick={() => onCopy(a.title, `t-${a.assetId}`)}
            className="inline-flex items-center gap-1 text-[10px] font-bold text-gray-500 dark:text-gray-400 hover:text-green-600 dark:hover:text-green-400"
            title="Copy title"
          >
            {copied === `t-${a.assetId}` ? <Check size={10} className="text-green-500" /> : <Type size={10} />} Copy
          </button>
          {Array.isArray(a.keywords) && a.keywords.length > 0 && (
            <button
              onClick={() => onCopy(a.keywords.join(', '), `k-${a.assetId}`)}
              className="inline-flex items-center gap-1 text-[10px] font-bold text-gray-500 dark:text-gray-400 hover:text-green-600 dark:hover:text-green-400"
              title="Copy keywords"
            >
              {copied === `k-${a.assetId}` ? <Check size={10} className="text-green-500" /> : <Tags size={10} />} Keywords
            </button>
          )}
          <button
            onClick={() => onOpen(a)}
            className="ml-auto inline-flex items-center gap-1 px-2 py-1 rounded-md bg-gray-100 dark:bg-gray-800 text-[10px] font-bold text-gray-600 dark:text-gray-300 hover:bg-green-500 hover:text-white transition-colors"
            title={a.source === 'pexels' ? 'Open in Pexels' : 'Open in Adobe Stock'}
          >
            {a.source === 'pexels' ? 'Pexels' : 'Stock'} <ExternalLink size={9} />
          </button>
        </div>
      </div>
    </article>
  );
}