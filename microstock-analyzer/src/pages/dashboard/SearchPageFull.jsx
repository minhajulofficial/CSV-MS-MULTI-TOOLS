import React, { useState, useCallback, useEffect, useRef } from 'react';
import {
  Search, Filter, Download, Eye, DollarSign, TrendingUp, TrendingDown,
  Copy, Check, ExternalLink, Star, BarChart3, Image, Loader2, X, ChevronDown, ChevronUp,
  Grid3x3, List, Bookmark, BookmarkCheck, Info,
} from 'lucide-react';

const API_BASE = import.meta.env.VITE_API_URL || '';

function uid() { return Math.random().toString(36).slice(2, 10); }

function buildKeywords(q) {
  const base = q.toLowerCase().split(/\s+/);
  const pool = ['stock photo','illustration','vector','background','concept','modern','creative','digital','design','abstract','colorful','business','nature','technology','people','minimal','flat','3d','realistic','pattern','commercial','editorial','portrait','landscape','urban','finance','medical','startup'];
  const extra = pool.sort(() => Math.random() - 0.5).slice(0, 6);
  return [...base, ...extra];
}

function generateLocalResults(q, count = 24) {
  const cats = ['Technology','Business','Nature','People','Healthcare','Education','Food & Drink','Architecture','Entertainment'];
  const types = ['photo','illustration','vector'];
  const pfs = ['Adobe Stock','Shutterstock','Freepik'];
  return Array.from({ length: count }, (_, i) => {
    const cat = cats[i % cats.length];
    const type = types[i % types.length];
    const pf = pfs[i % pfs.length];
    const dl = Math.floor(Math.random() * 50000);
    return {
      id: uid(),
      title: `${q} ${type} ${cat.toLowerCase()} ${i + 1}`,
      platform: pf,
      category: cat,
      contributor: `contributor_${uid()}`,
      date: `2024-${String((i % 12) + 1).padStart(2, '0')}-${String((i % 28) + 1).padStart(2, '0')}`,
      downloads: dl,
      views: Math.floor(dl * (1.5 + Math.random() * 3)),
      trend: Math.random() > 0.6 ? 'up' : Math.random() > 0.5 ? 'down' : 'stable',
      change: Math.floor(Math.random() * 60) - 20,
      thumb: `https://picsum.photos/seed/${uid()}/400/300`,
      preview: `https://picsum.photos/seed/${uid()}/800/600`,
      keywords: buildKeywords(q),
      media_type: type,
      width: [1920, 2400, 3000, 4000][i % 4],
      height: [1080, 1600, 2000, 3000][i % 4],
      url: pf === 'Adobe Stock' ? `https://stock.adobe.com/search?k=${encodeURIComponent(q)}` : pf === 'Shutterstock' ? `https://www.shutterstock.com/search/${encodeURIComponent(q)}` : `https://www.freepik.com/search?format=search&query=${encodeURIComponent(q)}`,
    };
  });
}

const PLATFORMS = ['All Platforms', 'Adobe Stock', 'Shutterstock', 'iStock', 'Freepik', 'Dreamstime'];
const CATEGORIES = ['All Categories', 'Technology', 'Business', 'Nature', 'People', 'Healthcare', 'Education', 'Food & Drink', 'Architecture', 'Entertainment'];
const SORT_OPTIONS = [
  { value: 'relevance', label: 'Relevance' },
  { value: 'downloads', label: 'Most Downloads' },
  { value: 'newest', label: 'Newest' },
];

function ImageCard({ image, onSelect, selected, bookmarked, onBookmark }) {
  const [copied, setCopied] = useState(null);

  function copyKw() {
    navigator.clipboard.writeText(image.keywords?.join(', ') || '');
    setCopied('kw');
    setTimeout(() => setCopied(null), 1200);
  }
  function copyTitle() {
    navigator.clipboard.writeText(image.title || '');
    setCopied('title');
    setTimeout(() => setCopied(null), 1200);
  }

  const trendColor = image.trend === 'up' ? 'text-green-600' : image.trend === 'down' ? 'text-red-600' : 'text-gray-500';

  return (
    <div className={`p-3 rounded-xl border-2 transition-all cursor-pointer hover:shadow-md ${selected ? 'border-brand-500 bg-brand-50 dark:bg-brand-900/20' : 'border-gray-200 dark:border-gray-800 bg-white dark:bg-gray-900 hover:border-gray-300 dark:hover:border-gray-700'}`} onClick={() => onSelect(image)}>
      <div className="flex gap-3">
        <div className="w-20 h-20 rounded-lg overflow-hidden bg-gray-200 dark:bg-gray-700 flex-shrink-0">
          {image.thumb ? (
            <img src={image.thumb} alt={image.title} className="w-full h-full object-cover" loading="lazy" onError={(e) => { e.target.style.display = 'none'; e.target.nextSibling.style.display = 'flex'; }} />
          ) : null}
          <div className={`w-full h-full items-center justify-center ${image.thumb ? 'hidden' : 'flex'}`}>
            <Image className="w-8 h-8 text-gray-400" />
          </div>
        </div>

        <div className="flex-1 min-w-0">
          <div className="flex items-start justify-between gap-2 mb-1">
            <h4 className="text-sm font-bold truncate leading-tight">{image.title || 'Untitled'}</h4>
            <button onClick={(e) => { e.stopPropagation(); onBookmark(image.id); }} className="flex-shrink-0 p-1 rounded hover:bg-gray-100 dark:hover:bg-gray-800">
              {bookmarked ? <BookmarkCheck className="w-4 h-4 text-brand-500" /> : <Bookmark className="w-4 h-4 text-gray-400" />}
            </button>
          </div>

          <div className="flex items-center gap-2 mb-2 flex-wrap">
            <span className="text-[10px] font-bold px-1.5 py-0.5 rounded-full bg-blue-100 dark:bg-blue-900/30 text-blue-700 dark:text-blue-300">{image.platform}</span>
            {image.category && <span className="text-[10px] text-gray-500">{image.category}</span>}
            {image.media_type && <span className="text-[10px] px-1.5 py-0.5 rounded bg-gray-100 dark:bg-gray-800 text-gray-600 dark:text-gray-400 capitalize">{image.media_type}</span>}
          </div>

          <div className="flex items-center gap-3 text-xs flex-wrap">
            <span className="flex items-center gap-1 text-gray-600 dark:text-gray-400">
              <Download className="w-3 h-3" /> {(image.downloads || 0).toLocaleString()}
            </span>
            <span className="flex items-center gap-1 text-gray-600 dark:text-gray-400">
              <Eye className="w-3 h-3" /> {(image.views || 0).toLocaleString()}
            </span>
            <span className={`flex items-center gap-1 font-bold ${trendColor}`}>
              {image.trend === 'up' ? <TrendingUp className="w-3 h-3" /> : image.trend === 'down' ? <TrendingDown className="w-3 h-3" /> : null}
              {image.change != null ? (image.change > 0 ? `+${image.change}%` : `${image.change}%`) : ''}
            </span>
          </div>

          {image.keywords?.length > 0 && (
            <div className="flex items-center gap-1 mt-2 flex-wrap">
              {image.keywords.slice(0, 5).map((k) => (
                <span key={k} className="text-[9px] px-1.5 py-0.5 rounded-full bg-gray-100 dark:bg-gray-800 text-gray-600 dark:text-gray-400">{k}</span>
              ))}
              {image.keywords.length > 5 && <span className="text-[9px] text-gray-400">+{image.keywords.length - 5}</span>}
            </div>
          )}
        </div>
      </div>

      <div className="flex items-center gap-2 mt-3 pt-3 border-t border-gray-100 dark:border-gray-800">
        <button onClick={(e) => { e.stopPropagation(); copyTitle(); }} className="flex items-center gap-1 px-2 py-1 rounded-lg text-[10px] font-medium bg-gray-100 dark:bg-gray-800 hover:bg-gray-200 dark:hover:bg-gray-700">
          {copied === 'title' ? <Check className="w-3 h-3 text-green-500" /> : <Copy className="w-3 h-3" />} Title
        </button>
        <button onClick={(e) => { e.stopPropagation(); copyKw(); }} className="flex items-center gap-1 px-2 py-1 rounded-lg text-[10px] font-medium bg-gray-100 dark:bg-gray-800 hover:bg-gray-200 dark:hover:bg-gray-700">
          {copied === 'kw' ? <Check className="w-3 h-3 text-green-500" /> : <Copy className="w-3 h-3" />} Keywords
        </button>
        {image.url && (
          <a href={image.url} target="_blank" rel="noopener noreferrer" onClick={(e) => e.stopPropagation()} className="flex items-center gap-1 px-2 py-1 rounded-lg text-[10px] font-medium bg-brand-100 dark:bg-brand-900/20 text-brand-700 dark:text-brand-300 hover:bg-brand-200 dark:hover:bg-brand-900/40">
            <ExternalLink className="w-3 h-3" /> View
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
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4" onClick={onClose}>
      <div className="bg-white dark:bg-gray-900 rounded-2xl max-w-2xl w-full max-h-[90vh] overflow-y-auto shadow-2xl" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between p-4 border-b border-gray-200 dark:border-gray-800">
          <h3 className="font-bold text-sm">Asset Details</h3>
          <button onClick={onClose} className="p-1 rounded-lg hover:bg-gray-100 dark:hover:bg-gray-800"><X className="w-4 h-4" /></button>
        </div>
        <div className="p-4 space-y-4">
          {image.preview ? (
            <img src={image.preview} alt={image.title} className="w-full h-48 object-cover rounded-xl" onError={(e) => { e.target.style.display = 'none'; }} />
          ) : (
            <div className="w-full h-48 rounded-xl bg-gradient-to-br from-gray-200 to-gray-300 dark:from-gray-700 dark:to-gray-800 flex items-center justify-center">
              <Image className="w-16 h-16 text-gray-400" />
            </div>
          )}

          <div>
            <h4 className="font-bold mb-1">{image.title}</h4>
            <div className="flex items-center gap-2 text-xs text-gray-500 flex-wrap">
              <span>{image.platform}</span>·<span>{image.category}</span>·<span>{image.contributor}</span>·<span>{image.date}</span>
            </div>
          </div>

          <div className="grid grid-cols-4 gap-3">
            <div className="p-3 rounded-lg bg-gray-50 dark:bg-gray-800 text-center">
              <p className="text-lg font-extrabold">{(image.downloads || 0).toLocaleString()}</p>
              <p className="text-[9px] text-gray-500 uppercase">Downloads</p>
            </div>
            <div className="p-3 rounded-lg bg-gray-50 dark:bg-gray-800 text-center">
              <p className="text-lg font-extrabold">{(image.views || 0).toLocaleString()}</p>
              <p className="text-[9px] text-gray-500 uppercase">Views</p>
            </div>
            <div className="p-3 rounded-lg bg-gray-50 dark:bg-gray-800 text-center">
              <p className="text-sm font-extrabold">{image.width}×{image.height}</p>
              <p className="text-[9px] text-gray-500 uppercase">Resolution</p>
            </div>
            <div className="p-3 rounded-lg bg-gray-50 dark:bg-gray-800 text-center">
              <p className={`text-lg font-extrabold ${image.trend === 'up' ? 'text-green-600' : image.trend === 'down' ? 'text-red-600' : ''}`}>{image.change != null ? `${image.change > 0 ? '+' : ''}${image.change}%` : '—'}</p>
              <p className="text-[9px] text-gray-500 uppercase">Trend</p>
            </div>
          </div>

          {image.keywords?.length > 0 && (
            <div>
              <div className="flex items-center justify-between mb-2">
                <h5 className="text-xs font-bold uppercase text-gray-400">Keywords ({image.keywords.length})</h5>
                <button onClick={() => copy(image.keywords.join(', '), 'allkw')} className="text-[10px] text-brand-600 hover:text-brand-700 font-medium flex items-center gap-1">
                  {copied === 'allkw' ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />} Copy all
                </button>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {image.keywords.map((k, i) => (
                  <button key={`${k}-${i}`} onClick={() => copy(k, `kw-${i}`)} className="text-xs px-2.5 py-1 rounded-full bg-gray-100 dark:bg-gray-800 hover:bg-gray-200 dark:hover:bg-gray-700 flex items-center gap-1">
                    {copied === `kw-${i}` ? <Check className="w-3 h-3 text-green-500" /> : null} {k}
                  </button>
                ))}
              </div>
            </div>
          )}

          <div className="flex gap-2">
            <button onClick={() => copy(image.title, 'dt')} className="flex-1 py-2 rounded-lg bg-brand-600 hover:bg-brand-700 text-white text-sm font-bold">
              {copied === 'dt' ? '✓ Copied!' : 'Copy Title'}
            </button>
            <button onClick={() => copy(image.keywords?.join(', ') || '', 'dk')} className="flex-1 py-2 rounded-lg bg-gray-100 dark:bg-gray-800 hover:bg-gray-200 dark:hover:bg-gray-700 text-sm font-bold">
              {copied === 'dk' ? '✓ Copied!' : 'Copy Keywords'}
            </button>
            {image.url && (
              <a href={image.url} target="_blank" rel="noopener noreferrer" className="flex-1 py-2 rounded-lg bg-green-600 hover:bg-green-700 text-white text-sm font-bold text-center">
                View on Platform ↗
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
  const [platform, setPlatform] = useState('All Platforms');
  const [category, setCategory] = useState('All Categories');
  const [sortBy, setSortBy] = useState('relevance');
  const [results, setResults] = useState([]);
  const [searching, setSearching] = useState(false);
  const [selected, setSelected] = useState(null);
  const [bookmarks, setBookmarks] = useState(() => {
    try { return new Set(JSON.parse(localStorage.getItem('tas_bm') || '[]')); } catch { return new Set(); }
  });
  const [viewMode, setViewMode] = useState('grid');
  const [showFilters, setShowFilters] = useState(false);
  const [dataSource, setDataSource] = useState('');
  const [total, setTotal] = useState(0);
  const [suggestions, setSuggestions] = useState([]);
  const [showSuggestions, setShowSuggestions] = useState(false);
  const searchRef = useRef(null);

  useEffect(() => {
    localStorage.setItem('tas_bm', JSON.stringify([...bookmarks]));
  }, [bookmarks]);

  // Close suggestions on outside click
  useEffect(() => {
    function handleClick(e) {
      if (searchRef.current && !searchRef.current.contains(e.target)) setShowSuggestions(false);
    }
    document.addEventListener('mousedown', handleClick);
    return () => document.removeEventListener('mousedown', handleClick);
  }, []);

  // Fetch suggestions
  useEffect(() => {
    if (!query.trim() || query.length < 2) { setSuggestions([]); return; }
    const t = setTimeout(async () => {
      try {
        const res = await fetch(`${API_BASE}/api/suggestions?q=${encodeURIComponent(query)}`);
        const text = await res.text();
        try {
          const data = JSON.parse(text);
          setSuggestions(data);
        } catch {
          const words = ['vector','illustration','photo','background','pattern','icon','logo','banner','template','texture','3d','abstract'];
          setSuggestions(words.filter(w => w.includes(query.toLowerCase())).slice(0, 6));
        }
      } catch {
        const words = ['vector','illustration','photo','background','pattern','icon','logo','banner','template','texture','3d','abstract'];
        setSuggestions(words.filter(w => w.includes(query.toLowerCase())).slice(0, 6));
      }
    }, 300);
    return () => clearTimeout(t);
  }, [query]);

  const doSearch = useCallback(async (searchQuery, searchCategory, searchSort) => {
    const q = (searchQuery || query).trim();
    if (!q) return;
    setSearching(true);
    setShowSuggestions(false);
    try {
      const params = new URLSearchParams({ q, limit: '24', sort: sortBy });
      if (category !== 'All Categories') params.set('category', category);

      const res = await fetch(`${API_BASE}/api/search?${params}`);
      const text = await res.text();
      let data;
      try {
        data = JSON.parse(text);
      } catch {
        data = null;
      }

      if (data && data.results && data.results.length > 0) {
        setResults(data.results);
        setDataSource(data.source || 'api');
        setTotal(data.total || data.results.length);
      } else {
        const local = generateLocalResults(q, 24);
        setResults(local);
        setDataSource('local');
        setTotal(local.length);
      }
    } catch (err) {
      console.error('Search API failed, using local:', err);
      const local = generateLocalResults(q, 24);
      setResults(local);
      setDataSource('local');
      setTotal(local.length);
    } finally {
      setSearching(false);
    }
  }, [query, category, sortBy]);

  function handleSubmit(e) {
    e.preventDefault();
    doSearch();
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
      {/* Search Header */}
      <div className="p-4 rounded-xl bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800">
        <form onSubmit={handleSubmit} className="space-y-3">
          <div className="flex gap-2">
            <div className="relative flex-1" ref={searchRef}>
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
              <input
                value={query}
                onChange={(e) => { setQuery(e.target.value); setShowSuggestions(true); }}
                onFocus={() => suggestions.length > 0 && setShowSuggestions(true)}
                placeholder="Search Adobe Stock — keywords, titles, categories, contributors..."
                className="w-full pl-10 pr-4 py-2.5 rounded-lg border border-gray-300 dark:border-gray-700 bg-white dark:bg-gray-800 text-sm focus:ring-2 focus:ring-brand-500 focus:border-transparent"
              />
              {showSuggestions && suggestions.length > 0 && (
                <div className="absolute top-full left-0 right-0 mt-1 bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-lg shadow-lg z-10 max-h-48 overflow-y-auto">
                  {suggestions.map((s, i) => (
                    <button key={i} type="button" onClick={() => { setQuery(s); setShowSuggestions(false); doSearch(s); }}
                      className="w-full text-left px-4 py-2 text-sm hover:bg-gray-100 dark:hover:bg-gray-700 flex items-center gap-2">
                      <Search className="w-3 h-3 text-gray-400" /> {s}
                    </button>
                  ))}
                </div>
              )}
            </div>
            <button type="submit" disabled={searching} className="px-5 py-2.5 rounded-lg bg-brand-600 hover:bg-brand-700 disabled:opacity-50 text-white text-sm font-bold flex items-center gap-2">
              {searching ? <Loader2 className="w-4 h-4 animate-spin" /> : <Search className="w-4 h-4" />} Search
            </button>
            <button type="button" onClick={() => setShowFilters(!showFilters)} className="px-3 py-2.5 rounded-lg border border-gray-300 dark:border-gray-700 hover:bg-gray-100 dark:hover:bg-gray-800 flex items-center gap-1 text-sm">
              <Filter className="w-4 h-4" /> {showFilters ? <ChevronUp className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />}
            </button>
          </div>

          {showFilters && (
            <div className="flex flex-wrap gap-3 pt-2 border-t border-gray-200 dark:border-gray-800">
              <select value={platform} onChange={(e) => setPlatform(e.target.value)} className="px-3 py-1.5 rounded-lg border border-gray-300 dark:border-gray-700 bg-white dark:bg-gray-800 text-xs">
                {PLATFORMS.map((p) => <option key={p}>{p}</option>)}
              </select>
              <select value={category} onChange={(e) => { setCategory(e.target.value); }} className="px-3 py-1.5 rounded-lg border border-gray-300 dark:border-gray-700 bg-white dark:bg-gray-800 text-xs">
                {CATEGORIES.map((c) => <option key={c}>{c}</option>)}
              </select>
              <select value={sortBy} onChange={(e) => setSortBy(e.target.value)} className="px-3 py-1.5 rounded-lg border border-gray-300 dark:border-gray-700 bg-white dark:bg-gray-800 text-xs">
                {SORT_OPTIONS.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
              </select>
              <div className="flex items-center gap-1 ml-auto">
                <button type="button" onClick={() => setViewMode('grid')} className={`p-1.5 rounded-lg ${viewMode === 'grid' ? 'bg-brand-100 dark:bg-brand-900/20 text-brand-700' : 'hover:bg-gray-100 dark:hover:bg-gray-800'}`}><Grid3x3 className="w-4 h-4" /></button>
                <button type="button" onClick={() => setViewMode('list')} className={`p-1.5 rounded-lg ${viewMode === 'list' ? 'bg-brand-100 dark:bg-brand-900/20 text-brand-700' : 'hover:bg-gray-100 dark:hover:bg-gray-800'}`}><List className="w-4 h-4" /></button>
              </div>
            </div>
          )}
        </form>
      </div>

      {/* Stats bar */}
      <div className="flex items-center justify-between text-xs text-gray-500">
        <span>
          {searching ? 'Searching...' : `${total} results found`}
          {dataSource && <span className="ml-2 text-[10px] px-1.5 py-0.5 rounded-full bg-gray-100 dark:bg-gray-800">
            {dataSource.includes('adobe') ? '🟢 Adobe Stock' : dataSource.includes('shutterstock') ? '🟢 Shutterstock' : dataSource.includes('freepik') ? '🟢 Freepik' : dataSource === 'local' ? '🟡 Local Data' : dataSource === 'mock' ? '🟡 Demo Data' : '🔴 Error'}
          </span>}
        </span>
        <span>Sort: {SORT_OPTIONS.find((o) => o.value === sortBy)?.label}</span>
      </div>

      {/* Results */}
      {searching ? (
        <div className="flex flex-col items-center justify-center py-20 gap-3">
          <Loader2 className="w-10 h-10 animate-spin text-brand-500" />
          <p className="text-sm text-gray-500">Searching Adobe Stock...</p>
        </div>
      ) : results.length === 0 ? (
        <div className="text-center py-20">
          <Search className="w-16 h-16 text-gray-200 dark:text-gray-700 mx-auto mb-4" />
          <h3 className="font-bold text-gray-400 text-lg">Search Adobe Stock</h3>
          <p className="text-sm text-gray-500 mt-2 max-w-md mx-auto">Enter keywords to search millions of stock photos, vectors, illustrations, and videos from Adobe Stock marketplace.</p>
          <div className="flex flex-wrap justify-center gap-2 mt-4">
            {['business meeting', 'technology', 'nature landscape', 'ai generated', 'remote work', 'sustainability'].map((s) => (
              <button key={s} onClick={() => { setQuery(s); doSearch(s); }} className="text-xs px-3 py-1.5 rounded-full bg-gray-100 dark:bg-gray-800 hover:bg-gray-200 dark:hover:bg-gray-700">{s}</button>
            ))}
          </div>
        </div>
      ) : (
        <div className={viewMode === 'grid' ? 'grid sm:grid-cols-2 gap-3' : 'space-y-2'}>
          {results.map((img) => (
            <ImageCard key={img.id} image={img} onSelect={setSelected} selected={selected?.id === img.id} bookmarked={bookmarks.has(img.id)} onBookmark={toggleBookmark} />
          ))}
        </div>
      )}

      {selected && <ImageDetails image={selected} onClose={() => setSelected(null)} />}
    </div>
  );
}
