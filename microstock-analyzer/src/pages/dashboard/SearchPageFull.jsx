import React, { useState, useCallback, useEffect, useRef } from 'react';
import {
  Search, Filter, Download, Eye, TrendingUp, TrendingDown,
  Copy, Check, ExternalLink, Image, Loader2, X, ChevronDown, ChevronUp,
  Grid3x3, List, Bookmark, BookmarkCheck, Sparkles, ShieldCheck, Upload,
} from 'lucide-react';

const API_BASE = import.meta.env.VITE_API_URL || '';

function uid() { return Math.random().toString(36).slice(2, 10); }

function ImageCard({ image, onSelect, selected, bookmarked, onBookmark }) {
  const [copied, setCopied] = useState(null);

  function copyKw() {
    navigator.clipboard.writeText((image.keywords || []).join(', '));
    setCopied('kw');
    setTimeout(() => setCopied(null), 1200);
  }
  function copyTitle() {
    navigator.clipboard.writeText(image.title || '');
    setCopied('title');
    setTimeout(() => setCopied(null), 1200);
  }

  return (
    <div className={`group p-3 rounded-2xl border-2 transition-all cursor-pointer hover:shadow-lg ${selected ? 'border-blue-500 bg-blue-50 dark:bg-blue-950/20 shadow-blue-500/10' : 'border-gray-200 dark:border-gray-800 bg-white dark:bg-gray-900 hover:border-gray-300 dark:hover:border-gray-700'}`} onClick={() => onSelect(image)}>
      <div className="flex gap-3">
        <div className="w-24 h-24 rounded-xl overflow-hidden bg-gray-200 dark:bg-gray-700 flex-shrink-0 relative">
          {image.thumbnailUrl ? (
            <img src={image.thumbnailUrl} alt={image.title} className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300" loading="lazy" onError={(e) => { e.target.style.display = 'none'; e.target.nextSibling.style.display = 'flex'; }} />
          ) : null}
          <div className={`w-full h-full items-center justify-center ${image.thumbnailUrl ? 'hidden' : 'flex'}`}>
            <Image className="w-8 h-8 text-gray-400" />
          </div>
          {image.isAi && (
            <span className="absolute top-1 left-1 px-1.5 py-0.5 rounded bg-purple-500/90 text-white text-[8px] font-bold flex items-center gap-0.5">
              <Sparkles className="w-2 h-2" /> AI
            </span>
          )}
        </div>

        <div className="flex-1 min-w-0">
          <div className="flex items-start justify-between gap-2 mb-1">
            <h4 className="text-sm font-bold truncate leading-tight group-hover:text-blue-600 dark:group-hover:text-blue-400 transition-colors">{image.title || 'Untitled'}</h4>
            <button onClick={(e) => { e.stopPropagation(); onBookmark(image.assetId); }} className="flex-shrink-0 p-1 rounded-lg hover:bg-gray-100 dark:hover:bg-gray-800 transition-colors">
              {bookmarked ? <BookmarkCheck className="w-4 h-4 text-blue-500" /> : <Bookmark className="w-4 h-4 text-gray-400" />}
            </button>
          </div>

          <div className="flex items-center gap-2 mb-2 flex-wrap">
            {image.mediaType && <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-blue-100 dark:bg-blue-900/30 text-blue-700 dark:text-blue-300 capitalize">{image.mediaType}</span>}
            {image.category && <span className="text-[10px] text-gray-500">{image.category}</span>}
          </div>

          <div className="flex items-center gap-3 text-xs flex-wrap">
            <span className="flex items-center gap-1 text-gray-600 dark:text-gray-400 font-medium">
              <Download className="w-3 h-3" /> {(image.downloads || 0).toLocaleString()}
            </span>
            {image.width > 0 && <span className="text-gray-500 text-[10px]">{image.width}x{image.height}</span>}
            {image.creatorName && <span className="text-gray-500 text-[10px] truncate max-w-[100px]">{image.creatorName}</span>}
          </div>

          {image.keywords?.length > 0 && (
            <div className="flex items-center gap-1 mt-2 flex-wrap">
              {image.keywords.slice(0, 4).map((k, i) => (
                <span key={`${k}-${i}`} className="text-[9px] px-1.5 py-0.5 rounded-full bg-gray-100 dark:bg-gray-800 text-gray-600 dark:text-gray-400">{k}</span>
              ))}
              {image.keywords.length > 4 && <span className="text-[9px] text-gray-400">+{image.keywords.length - 4}</span>}
            </div>
          )}
        </div>
      </div>

      <div className="flex items-center gap-2 mt-3 pt-3 border-t border-gray-100 dark:border-gray-800">
        <button onClick={(e) => { e.stopPropagation(); copyTitle(); }} className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[10px] font-bold bg-gray-100 dark:bg-gray-800 hover:bg-gray-200 dark:hover:bg-gray-700 transition-colors">
          {copied === 'title' ? <Check className="w-3 h-3 text-green-500" /> : <Copy className="w-3 h-3" />} Title
        </button>
        <button onClick={(e) => { e.stopPropagation(); copyKw(); }} className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[10px] font-bold bg-gray-100 dark:bg-gray-800 hover:bg-gray-200 dark:hover:bg-gray-700 transition-colors">
          {copied === 'kw' ? <Check className="w-3 h-3 text-green-500" /> : <Copy className="w-3 h-3" />} Keywords
        </button>
        {image.assetUrl && (
          <a href={image.assetUrl} target="_blank" rel="noopener noreferrer" onClick={(e) => e.stopPropagation()} className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[10px] font-bold bg-blue-100 dark:bg-blue-900/20 text-blue-700 dark:text-blue-300 hover:bg-blue-200 dark:hover:bg-blue-900/40 transition-colors ml-auto">
            <ExternalLink className="w-3 h-3" /> View on Adobe Stock
          </a>
        )}
      </div>
    </div>
  );
}

function ImageDetails({ image, onClose }) {
  const [copied, setCopied] = useState(null);
  if (!image) return null;

  function copy(text, key) {
    navigator.clipboard.writeText(text);
    setCopied(key);
    setTimeout(() => setCopied(null), 1200);
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4" onClick={onClose}>
      <div className="bg-white dark:bg-gray-900 rounded-2xl max-w-2xl w-full max-h-[90vh] overflow-y-auto shadow-2xl animate-fade-in-up" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between p-4 border-b border-gray-200 dark:border-gray-800">
          <h3 className="font-bold text-sm">Asset Details</h3>
          <button onClick={onClose} className="p-1.5 rounded-lg hover:bg-gray-100 dark:hover:bg-gray-800 transition-colors"><X className="w-4 h-4" /></button>
        </div>
        <div className="p-4 space-y-4">
          {image.thumbnailUrl ? (
            <img src={image.thumbnailUrl} alt={image.title} className="w-full h-56 object-cover rounded-xl" onError={(e) => { e.target.style.display = 'none'; }} />
          ) : (
            <div className="w-full h-56 rounded-xl bg-gradient-to-br from-gray-200 to-gray-300 dark:from-gray-700 dark:to-gray-800 flex items-center justify-center">
              <Image className="w-16 h-16 text-gray-400" />
            </div>
          )}

          <div>
            <h4 className="font-bold text-lg mb-1">{image.title}</h4>
            <div className="flex items-center gap-2 text-xs text-gray-500 flex-wrap">
              <span className="px-2 py-0.5 rounded-full bg-blue-100 dark:bg-blue-900/30 text-blue-700 dark:text-blue-300 font-bold capitalize">{image.mediaType}</span>
              <span>{image.category}</span>
              {image.creatorName && <>·<span>{image.creatorName}</span></>}
              {image.uploadDate && <>·<span>{image.uploadDate}</span></>}
            </div>
          </div>

          <div className="grid grid-cols-3 gap-3">
            <div className="p-3 rounded-xl bg-gray-50 dark:bg-gray-800 text-center">
              <p className="text-xl font-extrabold text-gray-900 dark:text-white">{(image.downloads || 0).toLocaleString()}</p>
              <p className="text-[9px] text-gray-500 uppercase font-bold">Downloads</p>
            </div>
            <div className="p-3 rounded-xl bg-gray-50 dark:bg-gray-800 text-center">
              <p className="text-sm font-extrabold text-gray-900 dark:text-white">{image.width > 0 ? `${image.width}x${image.height}` : '—'}</p>
              <p className="text-[9px] text-gray-500 uppercase font-bold">Resolution</p>
            </div>
            <div className="p-3 rounded-xl bg-gray-50 dark:bg-gray-800 text-center">
              <p className={`text-lg font-extrabold ${image.isAi ? 'text-purple-600' : 'text-green-600'}`}>{image.isAi ? 'AI' : 'Real'}</p>
              <p className="text-[9px] text-gray-500 uppercase font-bold">Content</p>
            </div>
          </div>

          {image.keywords?.length > 0 && (
            <div>
              <div className="flex items-center justify-between mb-2">
                <h5 className="text-xs font-bold uppercase text-gray-400">Keywords ({image.keywords.length})</h5>
                <button onClick={() => copy(image.keywords.join(', '), 'allkw')} className="text-[10px] text-blue-600 hover:text-blue-700 font-bold flex items-center gap-1">
                  {copied === 'allkw' ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />} Copy all
                </button>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {image.keywords.map((k, i) => (
                  <button key={`${k}-${i}`} onClick={() => copy(k, `kw-${i}`)} className="text-xs px-2.5 py-1 rounded-full bg-gray-100 dark:bg-gray-800 hover:bg-gray-200 dark:hover:bg-gray-700 flex items-center gap-1 transition-colors">
                    {copied === `kw-${i}` ? <Check className="w-3 h-3 text-green-500" /> : null} {k}
                  </button>
                ))}
              </div>
            </div>
          )}

          <div className="flex gap-2">
            <button onClick={() => copy(image.title, 'dt')} className="flex-1 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-sm font-bold transition-colors">
              {copied === 'dt' ? '✓ Copied!' : 'Copy Title'}
            </button>
            <button onClick={() => copy((image.keywords || []).join(', '), 'dk')} className="flex-1 py-2.5 rounded-xl bg-gray-100 dark:bg-gray-800 hover:bg-gray-200 dark:hover:bg-gray-700 text-sm font-bold transition-colors">
              {copied === 'dk' ? '✓ Copied!' : 'Copy Keywords'}
            </button>
            {image.assetUrl && (
              <a href={image.assetUrl} target="_blank" rel="noopener noreferrer" className="flex-1 py-2.5 rounded-xl bg-green-600 hover:bg-green-700 text-white text-sm font-bold text-center transition-colors">
                View on Adobe Stock ↗
              </a>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

export default function SearchPageFull() {
  const [query, setQuery] = useState('');
  const [searchMode, setSearchMode] = useState('keyword');
  const [sort, setSort] = useState('relevance');
  const [type, setType] = useState('all');
  const [ai, setAi] = useState('all');
  const [results, setResults] = useState([]);
  const [searching, setSearching] = useState(false);
  const [selected, setSelected] = useState(null);
  const [bookmarks, setBookmarks] = useState(() => {
    try { return new Set(JSON.parse(localStorage.getItem('tas_bm') || '[]')); } catch { return new Set(); }
  });
  const [viewMode, setViewMode] = useState('grid');
  const [dataSource, setDataSource] = useState('');
  const [total, setTotal] = useState(0);
  const [aiCount, setAiCount] = useState(0);
  const [nonAiCount, setNonAiCount] = useState(0);
  const [page, setPage] = useState(1);
  const [hasNext, setHasNext] = useState(false);
  const [suggestions, setSuggestions] = useState([]);
  const [showSuggestions, setShowSuggestions] = useState(false);
  const [showFilters, setShowFilters] = useState(false);
  const searchRef = useRef(null);
  const abortRef = useRef(null);

  useEffect(() => {
    localStorage.setItem('tas_bm', JSON.stringify([...bookmarks]));
  }, [bookmarks]);

  useEffect(() => {
    function handleClick(e) {
      if (searchRef.current && !searchRef.current.contains(e.target)) setShowSuggestions(false);
    }
    document.addEventListener('mousedown', handleClick);
    return () => document.removeEventListener('mousedown', handleClick);
  }, []);

  useEffect(() => {
    if (!query.trim() || query.length < 2) { setSuggestions([]); return; }
    const t = setTimeout(() => {
      const words = ['vector','illustration','photo','background','pattern','icon','logo','banner','template','texture','3d','abstract','minimal','modern','colorful','business','technology','nature','people','finance','medical','startup','creative','digital','ai generated','landscape','portrait','urban','abstract'];
      setSuggestions(words.filter(w => w.includes(query.toLowerCase())).slice(0, 6));
    }, 150);
    return () => clearTimeout(t);
  }, [query]);

  const doSearch = useCallback(async (q, pageNum = 1) => {
    const trimmed = (q || query).trim();
    if (!trimmed) return;
    if (abortRef.current) abortRef.current.abort();
    const ctrl = new AbortController();
    abortRef.current = ctrl;
    setSearching(true);
    setShowSuggestions(false);
    try {
      const offset = (pageNum - 1) * 100;
      const qp = searchMode === 'contributor' ? 'creator_id' : 'keyword';
      const params = new URLSearchParams({
        [qp]: trimmed,
        offset: String(offset),
        sort,
        type,
        ai,
      });

      const res = await fetch(`${API_BASE}/api/adobe-search?${params}`, { signal: ctrl.signal });
      const text = await res.text();
      let data;
      try { data = JSON.parse(text); } catch { data = null; }

      if (data && data.success && data.data) {
        setResults(data.data);
        setDataSource(data.source || 'unknown');
        setTotal(data.total_count || data.data.length);
        setAiCount(data.ai_count || 0);
        setNonAiCount(data.non_ai_count || 0);
        setPage(pageNum);
        setHasNext(data.data.length >= 100);
      } else {
        setResults([]);
        setDataSource('error');
      }
    } catch (err) {
      if (err.name === 'AbortError') return;
      console.error('Search failed:', err);
      setResults([]);
      setDataSource('error');
    } finally {
      setSearching(false);
    }
  }, [query, sort, type, ai, searchMode]);

  function handleSubmit(e) {
    e.preventDefault();
    doSearch(query, 1);
  }

  function toggleBookmark(id) {
    setBookmarks((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id); else next.add(id);
      return next;
    });
  }

  return (
    <div className="space-y-4">
      {/* Search Header - matches tastracker.com */}
      <div className="p-4 rounded-2xl bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 shadow-sm">
        {/* Mode tabs */}
        <div className="inline-flex items-center gap-1 p-1 mb-3 rounded-xl bg-gray-100 dark:bg-gray-950 border border-gray-200 dark:border-gray-800 text-[11px] font-bold">
          <button onClick={() => { setSearchMode('keyword'); setResults([]); }}
            className={`px-3 py-1.5 rounded-lg transition-colors ${searchMode === 'keyword' ? 'bg-white dark:bg-gray-800 text-blue-600 shadow-sm' : 'text-gray-500 dark:text-gray-400'}`}>
            Keyword
          </button>
          <button onClick={() => { setSearchMode('contributor'); setResults([]); }}
            className={`px-3 py-1.5 rounded-lg transition-colors ${searchMode === 'contributor' ? 'bg-white dark:bg-gray-800 text-blue-600 shadow-sm' : 'text-gray-500 dark:text-gray-400'}`}>
            Contributor ID
          </button>
          <button onClick={() => { setSearchMode('image'); setResults([]); }}
            className={`px-3 py-1.5 rounded-lg transition-colors ${searchMode === 'image' ? 'bg-white dark:bg-gray-800 text-blue-600 shadow-sm' : 'text-gray-500 dark:text-gray-400'}`}>
            Image ID
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-3">
          <div className="relative" ref={searchRef}>
            <Search className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
            <input
              value={query}
              onChange={(e) => { setQuery(e.target.value); setShowSuggestions(true); }}
              onFocus={() => suggestions.length > 0 && setShowSuggestions(true)}
              placeholder={searchMode === 'contributor' ? 'Enter Contributor ID (e.g., 211949297)...' : searchMode === 'image' ? 'Enter Adobe Stock Image ID...' : 'Search for vectors, photos, illustrations...'}
              className="w-full pl-11 pr-24 py-3 rounded-xl bg-gray-50 dark:bg-gray-950 border border-gray-200 dark:border-gray-800 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500/40 focus:border-transparent transition-all"
            />
            <button type="submit" disabled={searching}
              className="absolute right-1.5 top-1/2 -translate-y-1/2 inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white text-xs font-bold transition-colors">
              {searching ? <Loader2 size={13} className="animate-spin" /> : <Search size={13} />} Analyze
            </button>
            {showSuggestions && suggestions.length > 0 && (
              <div className="absolute top-full left-0 right-0 mt-1 bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-xl shadow-lg z-10 max-h-48 overflow-y-auto">
                {suggestions.map((s, i) => (
                  <button key={i} type="button" onClick={() => { setQuery(s); setShowSuggestions(false); doSearch(s, 1); }}
                    className="w-full text-left px-4 py-2.5 text-sm hover:bg-gray-100 dark:hover:bg-gray-700 flex items-center gap-2 transition-colors">
                    <Search className="w-3 h-3 text-gray-400" /> {s}
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Filters row */}
          <div className="flex flex-wrap items-center gap-2">
            <label className="text-[10px] font-bold uppercase tracking-wider text-gray-400 dark:text-gray-500">Sort</label>
            <select value={sort} onChange={(e) => setSort(e.target.value)} className="rounded-xl bg-gray-50 dark:bg-gray-950 border border-gray-200 dark:border-gray-800 px-2.5 py-1.5 text-xs focus:outline-none focus:ring-2 focus:ring-blue-500/40">
              <option value="relevance">Relevance</option>
              <option value="downloads">Most Downloads</option>
              <option value="newest">Newest</option>
              <option value="featured">Featured</option>
            </select>

            <label className="text-[10px] font-bold uppercase tracking-wider text-gray-400 dark:text-gray-500">Type</label>
            <select value={type} onChange={(e) => setType(e.target.value)} className="rounded-xl bg-gray-50 dark:bg-gray-950 border border-gray-200 dark:border-gray-800 px-2.5 py-1.5 text-xs focus:outline-none focus:ring-2 focus:ring-blue-500/40">
              <option value="all">All Asset Types</option>
              <option value="photo">Photos</option>
              <option value="illustration">Illustrations</option>
              <option value="vector">Vectors</option>
              <option value="video">Videos</option>
              <option value="3d">3D</option>
              <option value="template">Templates</option>
            </select>

            <label className="text-[10px] font-bold uppercase tracking-wider text-gray-400 dark:text-gray-500">AI</label>
            <select value={ai} onChange={(e) => setAi(e.target.value)} className="rounded-xl bg-gray-50 dark:bg-gray-950 border border-gray-200 dark:border-gray-800 px-2.5 py-1.5 text-xs focus:outline-none focus:ring-2 focus:ring-blue-500/40">
              <option value="all">All Content</option>
              <option value="exclude">Exclude AI</option>
              <option value="only">Only AI</option>
            </select>
          </div>
        </form>
      </div>

      {/* Result summary */}
      {!searching && results.length > 0 && (
        <div className="flex flex-wrap items-center gap-2 text-[11px]">
          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 font-bold text-gray-700 dark:text-gray-200">
            {total.toLocaleString()} assets
          </span>
          {dataSource && (
            <span className={`inline-flex items-center gap-1 px-2 py-1 rounded-full text-[9px] font-bold ${
              dataSource === 'scraped' ? 'bg-green-50 dark:bg-green-900/20 border border-green-200 dark:border-green-800/40 text-green-700 dark:text-green-300'
              : dataSource === 'adobe' ? 'bg-blue-50 dark:bg-blue-900/20 border border-blue-200 dark:border-blue-800/40 text-blue-700 dark:text-blue-300'
              : 'bg-gray-50 dark:bg-gray-900 border border-gray-200 dark:border-gray-800 text-gray-500'
            }`}>
              {dataSource === 'scraped' ? '🟢 Live Data' : dataSource === 'adobe' ? '🟢 Adobe Stock API' : dataSource}
            </span>
          )}
          {aiCount > 0 && (
            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-purple-50 dark:bg-purple-900/20 border border-purple-200 dark:border-purple-800/40 text-purple-700 dark:text-purple-300 font-bold">
              <Sparkles size={11} /> {aiCount.toLocaleString()} AI
            </span>
          )}
          {nonAiCount > 0 && (
            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-emerald-50 dark:bg-emerald-900/20 border border-emerald-200 dark:border-emerald-800/40 text-emerald-700 dark:text-emerald-300 font-bold">
              <ShieldCheck size={11} /> {nonAiCount.toLocaleString()} non-AI
            </span>
          )}
        </div>
      )}

      {/* Results */}
      {searching ? (
        <div className="flex flex-col items-center justify-center py-20 gap-3">
          <Loader2 className="w-10 h-10 animate-spin text-blue-500" />
          <p className="text-sm text-gray-500 font-medium">Searching Adobe Stock...</p>
        </div>
      ) : results.length === 0 ? (
        <div className="text-center py-20">
          <Search className="w-16 h-16 text-gray-200 dark:text-gray-700 mx-auto mb-4" />
          <h3 className="font-bold text-gray-400 text-lg">Search Adobe Stock</h3>
          <p className="text-sm text-gray-500 mt-2 max-w-md mx-auto">Enter keywords to search millions of stock photos, vectors, illustrations from Adobe Stock.</p>
          <div className="flex flex-wrap justify-center gap-2 mt-4">
            {['business meeting', 'technology', 'nature landscape', 'ai generated', 'remote work', 'sustainability', '3d abstract', 'minimal design'].map((s) => (
              <button key={s} onClick={() => { setQuery(s); doSearch(s, 1); }} className="text-xs px-3 py-1.5 rounded-full bg-gray-100 dark:bg-gray-800 hover:bg-gray-200 dark:hover:bg-gray-700 font-medium transition-colors">{s}</button>
            ))}
          </div>
        </div>
      ) : (
        <>
          <div className={viewMode === 'grid' ? 'grid sm:grid-cols-2 gap-3' : 'space-y-2'}>
            {results.map((img) => (
              <ImageCard key={img.assetId} image={img} onSelect={setSelected} selected={selected?.assetId === img.assetId} bookmarked={bookmarks.has(img.assetId)} onBookmark={toggleBookmark} />
            ))}
          </div>

          {/* Pagination */}
          <div className="flex items-center justify-between gap-2">
            <button onClick={() => doSearch(query, page - 1)} disabled={page <= 1 || searching}
              className="inline-flex items-center gap-1 px-3 py-2 rounded-xl bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 text-[11px] font-bold text-gray-600 dark:text-gray-300 hover:border-blue-400 disabled:opacity-40 transition-colors">
              ← Prev
            </button>
            <span className="text-[11px] text-gray-500 font-bold">Page {page}</span>
            <button onClick={() => doSearch(query, page + 1)} disabled={!hasNext || searching}
              className="inline-flex items-center gap-1 px-3 py-2 rounded-xl bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 text-[11px] font-bold text-gray-600 dark:text-gray-300 hover:border-blue-400 disabled:opacity-40 transition-colors">
              Next →
            </button>
          </div>
        </>
      )}

      {selected && <ImageDetails image={selected} onClose={() => setSelected(null)} />}
    </div>
  );
}
