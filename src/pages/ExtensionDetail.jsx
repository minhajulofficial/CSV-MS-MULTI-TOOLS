// Public extension detail page.
//
// Three sections, top to bottom:
//   1. Hero: icon, name, version, featured badge, download button
//   2. About + screenshots + how-to-use (markdown rendered to JSX)
//   3. Install guide (side-load via chrome://extensions)

import React, { useEffect, useState } from 'react';
import { useParams, Link, useNavigate } from 'react-router-dom';
import {
  Puzzle,
  Download,
  Star,
  Loader2,
  Tag,
  Globe,
  Shield,
  ChevronDown,
  ChevronUp,
  ExternalLink,
  AlertTriangle,
} from 'lucide-react';
import PageLayout from '../components/PageLayout';
import SiteMeta from '../components/SiteMeta';
import {
  getExtension,
  incrementDownloadCount,
  formatExtSize,
} from '../services/extensionsService';

export default function ExtensionDetail() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [ext, setExt] = useState(null);
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState('');
  const [installOpen, setInstallOpen] = useState(true);

  useEffect(() => {
    let alive = true;
    setLoading(true);
    setErr('');
    (async () => {
      try {
        const e = await getExtension(id);
        if (!alive) return;
        if (!e) {
          setErr('Extension not found.');
        } else {
          setExt(e);
        }
      } catch (e) {
        if (alive) setErr(e?.message || 'Failed to load extension.');
      }
      if (alive) setLoading(false);
    })();
    return () => {
      alive = false;
    };
  }, [id]);

  function handleDownload() {
    if (!ext?.downloadUrl) return;
    // Best-effort counter — never blocks the download.
    incrementDownloadCount(ext.id).catch(() => {});
    // For static + external URLs, just open the link; the browser
    // handles the file download via the anchor's `download` attribute
    // on same-origin assets, or via the proxy on Firebase Storage
    // (Storage adds Content-Disposition: attachment by default for
    // unknown content-types — we set application/zip so it's served
    // inline; the anchor's `download` attr forces save-as).
  }

  if (loading) {
    return (
      <PageLayout hideToolNav maxWidth="max-w-4xl" backTo="/extensions" backLabel="Back to Extensions">
        <div className="py-20 flex items-center justify-center text-gray-400 dark:text-gray-500 text-sm">
          <Loader2 size={18} className="animate-spin mr-2" />
          Loading…
        </div>
      </PageLayout>
    );
  }

  if (err || !ext) {
    return (
      <PageLayout hideToolNav maxWidth="max-w-4xl" backTo="/extensions" backLabel="Back to Extensions">
        <div className="py-20 text-center text-gray-500 dark:text-gray-400">
          <AlertTriangle size={36} className="mx-auto mb-3 text-amber-500 opacity-60" />
          <p className="text-sm mb-4">{err || 'Extension not found.'}</p>
          <button
            type="button"
            onClick={() => navigate('/extensions')}
            className="text-xs font-bold text-green-600 dark:text-green-400 hover:underline"
          >
            Back to extensions
          </button>
        </div>
      </PageLayout>
    );
  }

  const targets = Array.isArray(ext.targetSites) ? ext.targetSites : [];
  const screenshots = Array.isArray(ext.screenshots) ? ext.screenshots : [];

  return (
    <PageLayout hideToolNav maxWidth="max-w-4xl" backTo="/extensions" backLabel="Back to Extensions">
      <SiteMeta
        title={`${ext.name} — CSV Tree Extensions`}
        description={ext.shortDescription || ext.description || ''}
      />

      {/* Hero */}
      <div className="bg-white dark:bg-gray-900 border border-gray-100 dark:border-gray-800 rounded-2xl p-6 mb-6">
        <div className="flex items-start gap-5">
          <div className="w-20 h-20 rounded-2xl bg-gray-100 dark:bg-gray-800 overflow-hidden shrink-0 flex items-center justify-center">
            {ext.iconUrl ? (
              <img
                src={ext.iconUrl}
                alt={`${ext.name} icon`}
                className="w-full h-full object-contain"
                onError={(e) => {
                  e.currentTarget.style.display = 'none';
                }}
              />
            ) : (
              <Puzzle size={32} className="text-gray-400" />
            )}
          </div>
          <div className="flex-1 min-w-0">
            <h1 className="text-xl sm:text-2xl font-extrabold tracking-tight text-gray-900 dark:text-white">
              {ext.name}
            </h1>
            <div className="mt-1 flex items-center gap-3 flex-wrap text-xs text-gray-500 dark:text-gray-400">
              <span>v{ext.version || '1.0.0'}</span>
              {ext.author && <span>by {ext.author}</span>}
              {ext.featured && (
                <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-amber-100 dark:bg-amber-900/30 text-amber-700 dark:text-amber-300 text-[10px] font-bold uppercase tracking-wider">
                  <Star size={10} className="fill-current" /> Featured
                </span>
              )}
            </div>
            <p className="mt-3 text-sm text-gray-600 dark:text-gray-400 leading-relaxed">
              {ext.shortDescription}
            </p>
            <div className="mt-4 flex items-center gap-2 flex-wrap">
              {ext.downloadUrl && (
                <a
                  href={ext.downloadUrl}
                  download={ext.fileName || `${ext.id}.zip`}
                  onClick={handleDownload}
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-green-500 hover:bg-green-600 text-white text-xs font-bold transition-colors shadow-sm"
                >
                  <Download size={14} />
                  Download .zip
                  {ext.fileSize ? (
                    <span className="opacity-75 font-normal">
                      · {formatExtSize(ext.fileSize)}
                    </span>
                  ) : null}
                </a>
              )}
              <a
                href="#install-guide"
                className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-gray-100 dark:bg-gray-800 hover:bg-gray-200 dark:hover:bg-gray-700 text-gray-700 dark:text-gray-200 text-xs font-bold transition-colors"
              >
                Install guide
              </a>
            </div>
          </div>
        </div>

        <div className="mt-5 pt-5 border-t border-gray-100 dark:border-gray-800 flex items-center gap-2 flex-wrap text-[11px]">
          {ext.category && (
            <span className="inline-flex items-center gap-1 px-2 py-1 rounded bg-gray-100 dark:bg-gray-800 text-gray-600 dark:text-gray-300">
              <Tag size={11} /> {ext.category}
            </span>
          )}
          {targets.map((t) => (
            <span
              key={t}
              className="inline-flex items-center gap-1 px-2 py-1 rounded bg-green-50 dark:bg-green-900/20 text-green-700 dark:text-green-400 font-mono"
            >
              <Globe size={11} /> {t}
            </span>
          ))}
        </div>
      </div>

      {/* About */}
      {ext.description && ext.description !== ext.shortDescription && (
        <div className="bg-white dark:bg-gray-900 border border-gray-100 dark:border-gray-800 rounded-2xl p-6 mb-6">
          <h2 className="text-sm font-bold uppercase tracking-wider text-gray-500 dark:text-gray-400 mb-3">
            About
          </h2>
          <p className="text-sm text-gray-700 dark:text-gray-300 leading-relaxed whitespace-pre-wrap">
            {ext.description}
          </p>
        </div>
      )}

      {/* Screenshots */}
      {screenshots.length > 0 && (
        <div className="bg-white dark:bg-gray-900 border border-gray-100 dark:border-gray-800 rounded-2xl p-6 mb-6">
          <h2 className="text-sm font-bold uppercase tracking-wider text-gray-500 dark:text-gray-400 mb-3">
            Screenshots
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {screenshots.map((src, i) => (
              <a
                key={`${src}-${i}`}
                href={src}
                target="_blank"
                rel="noreferrer"
                className="block rounded-xl overflow-hidden bg-gray-100 dark:bg-gray-800 hover:opacity-90 transition-opacity"
              >
                <img src={src} alt={`Screenshot ${i + 1}`} className="w-full h-auto" />
              </a>
            ))}
          </div>
        </div>
      )}

      {/* How to use */}
      {ext.howToUse && (
        <div className="bg-white dark:bg-gray-900 border border-gray-100 dark:border-gray-800 rounded-2xl p-6 mb-6">
          <h2 className="text-sm font-bold uppercase tracking-wider text-gray-500 dark:text-gray-400 mb-3">
            How to use
          </h2>
          <SimpleMarkdown text={ext.howToUse} />
        </div>
      )}

      {/* Install guide */}
      <div
        id="install-guide"
        className="bg-white dark:bg-gray-900 border border-gray-100 dark:border-gray-800 rounded-2xl mb-6 overflow-hidden"
      >
        <button
          type="button"
          onClick={() => setInstallOpen((v) => !v)}
          className="w-full px-6 py-4 flex items-center justify-between hover:bg-gray-50 dark:hover:bg-gray-800/50 transition-colors"
        >
          <div className="flex items-center gap-2">
            <Shield size={16} className="text-green-500" />
            <h2 className="text-sm font-bold uppercase tracking-wider text-gray-700 dark:text-gray-200">
              Install guide (side-load)
            </h2>
          </div>
          {installOpen ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
        </button>
        {installOpen && (
          <div className="px-6 pb-6">
            <div className="rounded-lg bg-amber-50 dark:bg-amber-900/20 border border-amber-200 dark:border-amber-900/40 px-3 py-2 text-xs text-amber-800 dark:text-amber-300 mb-4 flex items-start gap-2">
              <AlertTriangle size={14} className="shrink-0 mt-0.5" />
              <span>
                Chrome no longer allows arbitrary websites to install extensions
                directly. You'll need to side-load via Developer mode — takes
                ~30 seconds. Same procedure used by every dev-channel and
                pre-release extension.
              </span>
            </div>
            <InstallSteps ext={ext} />
          </div>
        )}
      </div>

      <div className="text-center mb-12">
        <Link
          to="/extensions"
          className="text-xs font-bold text-gray-500 dark:text-gray-400 hover:text-gray-700 dark:hover:text-gray-200 transition-colors"
        >
          ← Browse all extensions
        </Link>
      </div>
    </PageLayout>
  );
}

function InstallSteps({ ext }) {
  const target = (ext.targetSites && ext.targetSites[0]) || 'the target website';
  const targetUrl = target.startsWith('http') ? target : `https://${target}`;
  const fileName = ext.fileName || `${ext.id}.zip`;
  return (
    <ol className="space-y-3 text-sm text-gray-700 dark:text-gray-300">
      <Step n={1}>
        Click <strong>Download .zip</strong> above. The file{' '}
        <code className="px-1 py-0.5 rounded bg-gray-100 dark:bg-gray-800 font-mono text-[11px]">
          {fileName}
        </code>{' '}
        will save to your Downloads folder.
      </Step>
      <Step n={2}>
        <span>Unzip the downloaded file. </span>
        <span className="text-xs text-gray-500 dark:text-gray-500">
          (Right-click → Extract all on Windows; double-click on macOS.)
        </span>
      </Step>
      <Step n={3}>
        Open Chrome and navigate to{' '}
        <code className="px-1.5 py-0.5 rounded bg-gray-100 dark:bg-gray-800 font-mono text-[11px]">
          chrome://extensions
        </code>
        .
      </Step>
      <Step n={4}>
        Toggle <strong>Developer mode</strong> ON (top-right corner of the
        extensions page).
      </Step>
      <Step n={5}>
        Click <strong>Load unpacked</strong> and select the folder you unzipped
        in step 2.
      </Step>
      <Step n={6}>
        Pin the extension via the puzzle-piece icon in Chrome's toolbar (so
        you can find it easily).
      </Step>
      <Step n={7}>
        Visit{' '}
        <a
          href={targetUrl}
          target="_blank"
          rel="noreferrer"
          className="inline-flex items-center gap-1 text-green-600 dark:text-green-400 hover:underline font-mono text-[12px]"
        >
          {target} <ExternalLink size={11} />
        </a>{' '}
        and click the extension icon to open the side panel.
      </Step>
    </ol>
  );
}

function Step({ n, children }) {
  return (
    <li className="flex items-start gap-3">
      <span className="shrink-0 w-6 h-6 rounded-full bg-green-500 text-white text-xs font-bold flex items-center justify-center">
        {n}
      </span>
      <div className="flex-1 leading-relaxed pt-0.5">{children}</div>
    </li>
  );
}

// Bare-bones markdown renderer for the howToUse field. Handles:
// - `## Heading` lines  →  <h3>
// - `- item` lines  →  <ul><li>
// - `1. item` lines  →  <ol><li>
// - Blank lines split paragraphs
// - `**bold**` and `\`code\`` inline
// We deliberately avoid pulling in react-markdown (~80KB) for one field;
// the howToUse content is admin-authored so security risk is minimal.
function SimpleMarkdown({ text }) {
  if (!text) return null;
  const lines = String(text).split(/\r?\n/);
  const blocks = [];
  let cur = null;

  function flush() {
    if (cur) {
      blocks.push(cur);
      cur = null;
    }
  }

  for (const line of lines) {
    if (line.startsWith('## ')) {
      flush();
      blocks.push({ type: 'h3', text: line.slice(3) });
    } else if (/^- /.test(line)) {
      if (!cur || cur.type !== 'ul') {
        flush();
        cur = { type: 'ul', items: [] };
      }
      cur.items.push(line.slice(2));
    } else if (/^\d+\.\s/.test(line)) {
      if (!cur || cur.type !== 'ol') {
        flush();
        cur = { type: 'ol', items: [] };
      }
      cur.items.push(line.replace(/^\d+\.\s/, ''));
    } else if (line.trim() === '') {
      flush();
    } else {
      if (!cur || cur.type !== 'p') {
        flush();
        cur = { type: 'p', text: '' };
      }
      cur.text = cur.text ? `${cur.text} ${line}` : line;
    }
  }
  flush();

  return (
    <div className="prose-sm max-w-none text-sm text-gray-700 dark:text-gray-300 leading-relaxed space-y-3">
      {blocks.map((b, i) => {
        if (b.type === 'h3') {
          return (
            <h3
              key={i}
              className="text-sm font-bold text-gray-900 dark:text-white mt-4 mb-1"
            >
              {renderInline(b.text)}
            </h3>
          );
        }
        if (b.type === 'p') {
          return <p key={i}>{renderInline(b.text)}</p>;
        }
        if (b.type === 'ul') {
          return (
            <ul key={i} className="list-disc pl-5 space-y-1">
              {b.items.map((it, j) => (
                <li key={j}>{renderInline(it)}</li>
              ))}
            </ul>
          );
        }
        if (b.type === 'ol') {
          return (
            <ol key={i} className="list-decimal pl-5 space-y-1">
              {b.items.map((it, j) => (
                <li key={j}>{renderInline(it)}</li>
              ))}
            </ol>
          );
        }
        return null;
      })}
    </div>
  );
}

// Inline-format **bold** and `code` spans for SimpleMarkdown.
function renderInline(text) {
  if (!text) return null;
  const parts = [];
  const re = /(\*\*[^*]+\*\*|`[^`]+`)/g;
  let lastIdx = 0;
  let m;
  let key = 0;
  while ((m = re.exec(text)) !== null) {
    if (m.index > lastIdx) parts.push(text.slice(lastIdx, m.index));
    const tok = m[0];
    if (tok.startsWith('**')) {
      parts.push(
        <strong key={`b${key++}`} className="font-bold">
          {tok.slice(2, -2)}
        </strong>
      );
    } else if (tok.startsWith('`')) {
      parts.push(
        <code
          key={`c${key++}`}
          className="px-1 py-0.5 rounded bg-gray-100 dark:bg-gray-800 font-mono text-[12px]"
        >
          {tok.slice(1, -1)}
        </code>
      );
    }
    lastIdx = m.index + tok.length;
  }
  if (lastIdx < text.length) parts.push(text.slice(lastIdx));
  return parts;
}
