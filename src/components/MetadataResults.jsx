import React, { useState } from 'react';
import { Copy, Check, Download, ChevronDown, ChevronUp, X, FileText, Loader2 } from 'lucide-react';

function CopyButton({ text }) {
  const [copied, setCopied] = useState(false);

  function handleCopy() {
    navigator.clipboard.writeText(text);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }

  return (
    <button
      onClick={handleCopy}
      className="p-1.5 rounded-md text-slate-500 hover:text-blue-400 hover:bg-blue-500/10 transition-all"
      title="Copy"
    >
      {copied ? <Check size={14} className="text-emerald-400" /> : <Copy size={14} />}
    </button>
  );
}

function ResultCard({ result, onRemove }) {
  const [expanded, setExpanded] = useState(true);

  const keywordsStr = Array.isArray(result.keywords) ? result.keywords.join(', ') : result.keywords || '';

  return (
    <div className="relative rounded-xl overflow-hidden">
      <div className="absolute inset-0 rounded-xl p-[1px] bg-gradient-to-br from-blue-500/30 via-purple-500/15 to-pink-500/30">
        <div className="w-full h-full rounded-xl bg-dark-800/95" />
      </div>

      <div className="relative z-10">
        {/* Header */}
        <div className="flex items-center justify-between p-4 border-b border-slate-700/50">
          <div className="flex items-center gap-3 min-w-0">
            {result.previewUrl ? (
              <img src={result.previewUrl} alt="" className="w-10 h-10 rounded-lg object-cover flex-shrink-0 border border-slate-700/50" />
            ) : (
              <div className="w-10 h-10 rounded-lg bg-slate-800 flex items-center justify-center flex-shrink-0 border border-slate-700/50">
                <FileText size={16} className="text-slate-600" />
              </div>
            )}
            <div className="min-w-0">
              <p className="text-sm font-medium text-white truncate">{result.fileName}</p>
              <p className="text-xs text-slate-500">{result.platform || 'General'}</p>
            </div>
          </div>

          <div className="flex items-center gap-1">
            <button
              onClick={() => setExpanded(!expanded)}
              className="p-1.5 rounded-md text-slate-500 hover:text-white hover:bg-slate-700/50 transition-all"
            >
              {expanded ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
            </button>
            <button
              onClick={() => onRemove(result.id)}
              className="p-1.5 rounded-md text-slate-500 hover:text-red-400 hover:bg-red-500/10 transition-all"
            >
              <X size={16} />
            </button>
          </div>
        </div>

        {/* Content */}
        {expanded && (
          <div className="p-4 space-y-4">
            {/* Title */}
            <div>
              <div className="flex items-center justify-between mb-1">
                <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider">Title</span>
                <CopyButton text={result.title || ''} />
              </div>
              <p className="text-sm text-slate-200">{result.title || 'No title generated'}</p>
            </div>

            {/* Description */}
            <div>
              <div className="flex items-center justify-between mb-1">
                <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider">Description</span>
                <CopyButton text={result.description || ''} />
              </div>
              <p className="text-sm text-slate-300">{result.description || 'No description generated'}</p>
            </div>

            {/* Keywords */}
            <div>
              <div className="flex items-center justify-between mb-2">
                <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider">
                  Keywords ({Array.isArray(result.keywords) ? result.keywords.length : 0})
                </span>
                <CopyButton text={keywordsStr} />
              </div>
              <div className="flex flex-wrap gap-1.5">
                {(Array.isArray(result.keywords) ? result.keywords : []).map((kw, i) => (
                  <span
                    key={i}
                    className="px-2.5 py-1 bg-slate-800/80 rounded-lg text-xs text-slate-300 border border-slate-700/50 hover:border-blue-500/30 hover:text-blue-300 transition-all cursor-default"
                  >
                    {kw}
                  </span>
                ))}
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

export default function MetadataResults({ results, onRemove, onClearAll, loading }) {
  if (loading) {
    return (
      <div className="w-full max-w-4xl mx-auto mt-8 px-4">
        <div className="relative rounded-2xl overflow-hidden">
          <div className="absolute inset-0 rounded-2xl p-[1px] bg-gradient-to-br from-blue-500/30 via-purple-500/15 to-pink-500/30">
            <div className="w-full h-full rounded-2xl bg-dark-800/95" />
          </div>
          <div className="relative z-10 flex flex-col items-center justify-center py-16">
            <Loader2 size={40} className="text-blue-400 animate-spin mb-4" />
            <p className="text-slate-400 text-sm font-medium">Generating metadata...</p>
            <p className="text-slate-600 text-xs mt-1">Analyzing your files with AI</p>
          </div>
        </div>
      </div>
    );
  }

  if (!results || results.length === 0) return null;

  function handleExportCSV() {
    const headers = ['File Name', 'Title', 'Description', 'Keywords', 'Platform'];
    const rows = results.map((r) => [
      r.fileName || '',
      r.title || '',
      r.description || '',
      Array.isArray(r.keywords) ? r.keywords.join('; ') : '',
      r.platform || '',
    ]);
    const csv = [headers, ...rows].map((r) => r.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(',')).join('\n');
    const blob = new Blob([csv], { type: 'text/csv' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `metadata-${new Date().toISOString().split('T')[0]}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  function handleCopyAll() {
    const text = results
      .map((r) => {
        return [
          `--- ${r.fileName} ---`,
          `Title: ${r.title || ''}`,
          `Description: ${r.description || ''}`,
          `Keywords: ${Array.isArray(r.keywords) ? r.keywords.join(', ') : ''}`,
        ].join('\n');
      })
      .join('\n\n');
    navigator.clipboard.writeText(text);
  }

  return (
    <div className="w-full max-w-4xl mx-auto mt-8 px-4">
      {/* Results header */}
      <div className="flex items-center justify-between mb-4">
        <h3 className="text-lg font-bold text-white">
          Generated Metadata
          <span className="text-sm font-normal text-slate-500 ml-2">({results.length} files)</span>
        </h3>
        <div className="flex items-center gap-2">
          <button
            onClick={handleCopyAll}
            className="flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-medium text-slate-400 hover:text-white hover:bg-slate-800/50 transition-all"
          >
            <Copy size={14} />
            Copy All
          </button>
          <button
            onClick={handleExportCSV}
            className="flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-medium bg-emerald-500/15 text-emerald-400 border border-emerald-500/30 hover:bg-emerald-500/25 transition-all"
          >
            <Download size={14} />
            Export CSV
          </button>
          <button
            onClick={onClearAll}
            className="flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-medium text-slate-500 hover:text-red-400 hover:bg-red-500/10 transition-all"
          >
            <X size={14} />
            Clear
          </button>
        </div>
      </div>

      {/* Results grid */}
      <div className="space-y-4">
        {results.map((result) => (
          <ResultCard key={result.id} result={result} onRemove={onRemove} />
        ))}
      </div>
    </div>
  );
}
