import React, { useState, useCallback, useMemo } from 'react';
import {
  Search, Filter, Download, Eye, DollarSign, TrendingUp, TrendingDown, ArrowUpRight, ArrowDownRight,
  Copy, Check, ExternalLink, Star, BarChart3, Hash, Image, Loader2, X, ChevronDown, ChevronUp,
  Grid3x3, List, SortAsc, SortDesc, RefreshCw, Bookmark, BookmarkCheck, Info,
} from 'lucide-react';

// ── Mock Data ──

const MOCK_IMAGES = [
  { id: 1, title: 'AI Robot Working on Laptop in Modern Office', platform: 'Adobe Stock', category: 'Technology', downloads: 1247, revenue: 432.15, trend: 'up', change: 23, price: '$0.33', keywords: ['ai', 'robot', 'laptop', 'office', 'technology', 'future', 'work', 'automation'], contributor: 'TechVisuals', date: '2026-08-15', status: 'approved' },
  { id: 2, title: 'Remote Team Video Call Diversity', platform: 'Shutterstock', category: 'Business', downloads: 983, revenue: 312.45, trend: 'up', change: 18, price: '$0.25', keywords: ['remote', 'team', 'video', 'call', 'diversity', 'business', 'meeting', 'work'], contributor: 'BusinessPro', date: '2026-08-10', status: 'approved' },
  { id: 3, title: 'Sustainable Energy Sunset Landscape', platform: 'iStock', category: 'Nature', downloads: 876, revenue: 287.90, trend: 'down', change: 5, price: '$0.45', keywords: ['sustainable', 'energy', 'sunset', 'landscape', 'solar', 'green', 'nature', 'environment'], contributor: 'NatureVision', date: '2026-07-22', status: 'approved' },
  { id: 4, title: 'Diverse Team Meeting Modern Workspace', platform: 'Freepik', category: 'Business', downloads: 754, revenue: 245.30, trend: 'up', change: 12, price: '$0.15', keywords: ['diverse', 'team', 'meeting', 'workspace', 'business', 'corporate', 'office', 'people'], contributor: 'CreativeStudio', date: '2026-08-01', status: 'approved' },
  { id: 5, title: 'Cloud Computing Abstract Technology', platform: 'Adobe Stock', category: 'Technology', downloads: 698, revenue: 223.60, trend: 'up', change: 31, price: '$0.33', keywords: ['cloud', 'computing', 'abstract', 'technology', 'data', 'server', 'digital', 'network'], contributor: 'TechVisuals', date: '2026-08-12', status: 'approved' },
  { id: 6, title: 'Mindfulness Meditation Wellness', platform: 'Dreamstime', category: 'Health', downloads: 612, revenue: 198.45, trend: 'steady', change: 2, price: '$0.20', keywords: ['mindfulness', 'meditation', 'wellness', 'health', 'calm', 'peace', 'yoga', 'relaxation'], contributor: 'HealthVisuals', date: '2026-06-18', status: 'approved' },
  { id: 7, title: 'Smart City Technology Concept', platform: 'Shutterstock', category: 'Technology', downloads: 567, revenue: 182.30, trend: 'up', change: 15, price: '$0.25', keywords: ['smart', 'city', 'technology', 'concept', 'urban', 'future', 'digital', 'iot'], contributor: 'TechVisuals', date: '2026-08-05', status: 'approved' },
  { id: 8, title: 'Organic Food Market Fresh Produce', platform: 'iStock', category: 'Food', downloads: 489, revenue: 156.70, trend: 'down', change: 8, price: '$0.45', keywords: ['organic', 'food', 'market', 'fresh', 'produce', 'vegetables', 'healthy', 'nutrition'], contributor: 'FoodPhotos', date: '2026-07-10', status: 'approved' },
  { id: 9, title: 'Digital Marketing Strategy Analytics', platform: 'Adobe Stock', category: 'Business', downloads: 445, revenue: 142.85, trend: 'up', change: 19, price: '$0.33', keywords: ['digital', 'marketing', 'strategy', 'analytics', 'data', 'business', 'growth', 'seo'], contributor: 'BusinessPro', date: '2026-08-08', status: 'approved' },
  { id: 10, title: 'Cybersecurity Data Protection Concept', platform: 'Freepik', category: 'Technology', downloads: 398, revenue: 127.60, trend: 'up', change: 27, price: '$0.15', keywords: ['cybersecurity', 'data', 'protection', 'concept', 'security', 'privacy', 'lock', 'digital'], contributor: 'TechVisuals', date: '2026-08-14', status: 'approved' },
  { id: 11, title: 'E-commerce Online Shopping Concept', platform: 'Shutterstock', category: 'Business', downloads: 367, revenue: 112.45, trend: 'steady', change: 3, price: '$0.25', keywords: ['e-commerce', 'online', 'shopping', 'concept', 'business', 'retail', 'digital', 'store'], contributor: 'BusinessPro', date: '2026-07-28', status: 'approved' },
  { id: 12, title: 'Artificial Intelligence Neural Network', platform: 'Adobe Stock', category: 'Technology', downloads: 334, revenue: 108.20, trend: 'up', change: 35, price: '$0.33', keywords: ['artificial', 'intelligence', 'neural', 'network', 'ai', 'machine', 'learning', 'deep'], contributor: 'TechVisuals', date: '2026-08-16', status: 'approved' },
];

const PLATFORMS = ['All Platforms', 'Adobe Stock', 'Shutterstock', 'iStock', 'Freepik', 'Dreamstime', '123RF', 'Pond5', 'Alamy'];
const CATEGORIES = ['All Categories', 'Technology', 'Business', 'Nature', 'Health', 'Food', 'People', 'Abstract', 'Education'];
const SORT_OPTIONS = [
  { value: 'downloads', label: 'Most Downloads' },
  { value: 'revenue', label: 'Highest Revenue' },
  { value: 'trend', label: 'Trending Up' },
  { value: 'recent', label: 'Most Recent' },
  { value: 'change', label: 'Biggest Growth' },
];

// ── Components ──

function ImageCard({ image, onSelect, selected, bookmarked, onBookmark }) {
  const [copied, setCopied] = useState(null);

  function copyKeywords() {
    navigator.clipboard.writeText(image.keywords.join(', '));
    setCopied('kw');
    setTimeout(() => setCopied(null), 1200);
  }

  function copyTitle() {
    navigator.clipboard.writeText(image.title);
    setCopied('title');
    setTimeout(() => setCopied(null), 1200);
  }

  return (
    <div className={`p-3 rounded-xl border-2 transition-all cursor-pointer hover:shadow-md ${selected ? 'border-brand-500 bg-brand-50 dark:bg-brand-900/20' : 'border-gray-200 dark:border-gray-800 bg-white dark:bg-gray-900 hover:border-gray-300 dark:hover:border-gray-700'}`} onClick={() => onSelect(image)}>
      <div className="flex gap-3">
        {/* Thumbnail placeholder */}
        <div className="w-20 h-20 rounded-lg bg-gradient-to-br from-gray-200 to-gray-300 dark:from-gray-700 dark:to-gray-800 flex-shrink-0 flex items-center justify-center">
          <Image className="w-8 h-8 text-gray-400" />
        </div>

        <div className="flex-1 min-w-0">
          <div className="flex items-start justify-between gap-2 mb-1">
            <h4 className="text-sm font-bold truncate">{image.title}</h4>
            <button onClick={(e) => { e.stopPropagation(); onBookmark(image.id); }} className="flex-shrink-0 p-1 rounded hover:bg-gray-100 dark:hover:bg-gray-800">
              {bookmarked ? <BookmarkCheck className="w-4 h-4 text-brand-500" /> : <Bookmark className="w-4 h-4 text-gray-400" />}
            </button>
          </div>

          <div className="flex items-center gap-2 mb-2">
            <span className="text-[10px] font-bold px-1.5 py-0.5 rounded-full bg-blue-100 dark:bg-blue-900/30 text-blue-700 dark:text-blue-300">{image.platform}</span>
            <span className="text-[10px] text-gray-500">{image.category}</span>
            <span className="text-[10px] text-gray-400">·</span>
            <span className="text-[10px] text-gray-500">{image.contributor}</span>
          </div>

          <div className="flex items-center gap-4 text-xs">
            <span className="flex items-center gap-1 text-gray-600 dark:text-gray-400">
              <Download className="w-3 h-3" /> {image.downloads.toLocaleString()}
            </span>
            <span className="flex items-center gap-1 text-green-600 dark:text-green-400 font-bold">
              <DollarSign className="w-3 h-3" /> {image.revenue.toFixed(2)}
            </span>
            <span className={`flex items-center gap-1 font-bold ${image.trend === 'up' ? 'text-green-600' : image.trend === 'down' ? 'text-red-600' : 'text-gray-500'}`}>
              {image.trend === 'up' ? <TrendingUp className="w-3 h-3" /> : image.trend === 'down' ? <TrendingDown className="w-3 h-3" /> : <span className="w-3 h-3">→</span>}
              {image.change > 0 ? `+${image.change}%` : `${image.change}%`}
            </span>
            <span className="text-gray-500">{image.price}/dl</span>
          </div>

          <div className="flex items-center gap-1 mt-2">
            {image.keywords.slice(0, 4).map((k) => (
              <span key={k} className="text-[9px] px-1.5 py-0.5 rounded-full bg-gray-100 dark:bg-gray-800 text-gray-600 dark:text-gray-400">{k}</span>
            ))}
            {image.keywords.length > 4 && <span className="text-[9px] text-gray-400">+{image.keywords.length - 4}</span>}
          </div>
        </div>
      </div>

      {/* Action buttons */}
      <div className="flex items-center gap-2 mt-3 pt-3 border-t border-gray-100 dark:border-gray-800">
        <button onClick={(e) => { e.stopPropagation(); copyTitle(); }} className="flex items-center gap-1 px-2 py-1 rounded-lg text-[10px] font-medium bg-gray-100 dark:bg-gray-800 hover:bg-gray-200 dark:hover:bg-gray-700">
          {copied === 'title' ? <Check className="w-3 h-3 text-green-500" /> : <Copy className="w-3 h-3" />} Title
        </button>
        <button onClick={(e) => { e.stopPropagation(); copyKeywords(); }} className="flex items-center gap-1 px-2 py-1 rounded-lg text-[10px] font-medium bg-gray-100 dark:bg-gray-800 hover:bg-gray-200 dark:hover:bg-gray-700">
          {copied === 'kw' ? <Check className="w-3 h-3 text-green-500" /> : <Copy className="w-3 h-3" />} Keywords
        </button>
        <a href={`https://stock.adobe.com/search?k=${encodeURIComponent(image.keywords[0])}`} target="_blank" rel="noopener noreferrer" onClick={(e) => e.stopPropagation()} className="flex items-center gap-1 px-2 py-1 rounded-lg text-[10px] font-medium bg-brand-100 dark:bg-brand-900/20 text-brand-700 dark:text-brand-300 hover:bg-brand-200 dark:hover:bg-brand-900/40">
          <ExternalLink className="w-3 h-3" /> View on Platform
        </a>
      </div>
    </div>
  );
}

function ImageDetails({ image, onClose }) {
  const [copied, setCopied] = useState(null);

  function copy(text, key) {
    navigator.clipboard.writeText(text);
    setCopied(key);
    setTimeout(() => setCopied(null), 1200);
  }

  if (!image) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4" onClick={onClose}>
      <div className="bg-white dark:bg-gray-900 rounded-2xl max-w-2xl w-full max-h-[90vh] overflow-y-auto shadow-2xl" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between p-4 border-b border-gray-200 dark:border-gray-800">
          <h3 className="font-bold text-sm">Asset Details</h3>
          <button onClick={onClose} className="p-1 rounded-lg hover:bg-gray-100 dark:hover:bg-gray-800"><X className="w-4 h-4" /></button>
        </div>
        <div className="p-4 space-y-4">
          {/* Image preview */}
          <div className="w-full h-48 rounded-xl bg-gradient-to-br from-gray-200 to-gray-300 dark:from-gray-700 dark:to-gray-800 flex items-center justify-center">
            <Image className="w-16 h-16 text-gray-400" />
          </div>

          <div>
            <h4 className="font-bold mb-1">{image.title}</h4>
            <div className="flex items-center gap-2 text-xs text-gray-500">
              <span>{image.platform}</span>·<span>{image.category}</span>·<span>{image.contributor}</span>·<span>{image.date}</span>
            </div>
          </div>

          <div className="grid grid-cols-4 gap-3">
            <div className="p-3 rounded-lg bg-gray-50 dark:bg-gray-800 text-center">
              <p className="text-lg font-extrabold">{image.downloads.toLocaleString()}</p>
              <p className="text-[9px] text-gray-500 uppercase">Downloads</p>
            </div>
            <div className="p-3 rounded-lg bg-gray-50 dark:bg-gray-800 text-center">
              <p className="text-lg font-extrabold text-green-600">${image.revenue.toFixed(2)}</p>
              <p className="text-[9px] text-gray-500 uppercase">Revenue</p>
            </div>
            <div className="p-3 rounded-lg bg-gray-50 dark:bg-gray-800 text-center">
              <p className="text-lg font-extrabold">{image.price}</p>
              <p className="text-[9px] text-gray-500 uppercase">Per Download</p>
            </div>
            <div className="p-3 rounded-lg bg-gray-50 dark:bg-gray-800 text-center">
              <p className={`text-lg font-extrabold ${image.trend === 'up' ? 'text-green-600' : 'text-red-600'}`}>{image.change > 0 ? '+' : ''}{image.change}%</p>
              <p className="text-[9px] text-gray-500 uppercase">Growth</p>
            </div>
          </div>

          <div>
            <div className="flex items-center justify-between mb-2">
              <h5 className="text-xs font-bold uppercase text-gray-400">Keywords</h5>
              <button onClick={() => copy(image.keywords.join(', '), 'allkw')} className="text-[10px] text-brand-600 hover:text-brand-700 font-medium flex items-center gap-1">
                {copied === 'allkw' ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />} Copy all
              </button>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {image.keywords.map((k, i) => (
                <button key={k} onClick={() => copy(k, `kw-${i}`)} className="text-xs px-2.5 py-1 rounded-full bg-gray-100 dark:bg-gray-800 hover:bg-gray-200 dark:hover:bg-gray-700 flex items-center gap-1">
                  {copied === `kw-${i}` ? <Check className="w-3 h-3 text-green-500" /> : null} {k}
                </button>
              ))}
            </div>
          </div>

          <div>
            <h5 className="text-xs font-bold uppercase text-gray-400 mb-2">Description</h5>
            <p className="text-sm text-gray-600 dark:text-gray-400">High-quality {image.category.toLowerCase()} content featuring {image.keywords.slice(0, 3).join(', ')}. Perfect for commercial use, editorial projects, and creative campaigns. Royalty-free licensing available on {image.platform}.</p>
          </div>

          <div className="flex gap-2">
            <button onClick={() => copy(image.title, 'dt')} className="flex-1 py-2 rounded-lg bg-brand-600 hover:bg-brand-700 text-white text-sm font-bold">
              {copied === 'dt' ? '✓ Copied!' : 'Copy Title'}
            </button>
            <button onClick={() => copy(image.keywords.join(', '), 'dk')} className="flex-1 py-2 rounded-lg bg-gray-100 dark:bg-gray-800 hover:bg-gray-200 dark:hover:bg-gray-700 text-sm font-bold">
              {copied === 'dk' ? '✓ Copied!' : 'Copy Keywords'}
            </button>
            <a href={`https://stock.adobe.com/search?k=${encodeURIComponent(image.keywords[0])}`} target="_blank" rel="noopener noreferrer" className="flex-1 py-2 rounded-lg bg-green-600 hover:bg-green-700 text-white text-sm font-bold text-center">
              View on Platform ↗
            </a>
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
  const [sortBy, setSortBy] = useState('downloads');
  const [results, setResults] = useState(MOCK_IMAGES);
  const [searching, setSearching] = useState(false);
  const [selected, setSelected] = useState(null);
  const [bookmarks, setBookmarks] = useState(new Set());
  const [viewMode, setViewMode] = useState('grid');
  const [showFilters, setShowFilters] = useState(false);

  const handleSearch = useCallback((e) => {
    e.preventDefault();
    setSearching(true);
    setTimeout(() => {
      let filtered = [...MOCK_IMAGES];
      if (query.trim()) {
        const q = query.toLowerCase();
        filtered = filtered.filter((img) =>
          img.title.toLowerCase().includes(q) ||
          img.keywords.some((k) => k.includes(q)) ||
          img.category.toLowerCase().includes(q) ||
          img.contributor.toLowerCase().includes(q)
        );
      }
      if (platform !== 'All Platforms') filtered = filtered.filter((img) => img.platform === platform);
      if (category !== 'All Categories') filtered = filtered.filter((img) => img.category === category);
      filtered.sort((a, b) => {
        if (sortBy === 'downloads') return b.downloads - a.downloads;
        if (sortBy === 'revenue') return b.revenue - a.revenue;
        if (sortBy === 'trend') return (b.trend === 'up' ? 1 : 0) - (a.trend === 'up' ? 1 : 0);
        if (sortBy === 'change') return b.change - a.change;
        return new Date(b.date) - new Date(a.date);
      });
      setResults(filtered);
      setSearching(false);
    }, 600);
  }, [query, platform, category, sortBy]);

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
        <form onSubmit={handleSearch} className="space-y-3">
          <div className="flex gap-2">
            <div className="relative flex-1">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
              <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search by keyword, title, category, contributor, or asset ID..." className="w-full pl-10 pr-4 py-2.5 rounded-lg border border-gray-300 dark:border-gray-700 bg-white dark:bg-gray-800 text-sm focus:ring-2 focus:ring-brand-500 focus:border-transparent" />
            </div>
            <button type="submit" disabled={searching} className="px-5 py-2.5 rounded-lg bg-brand-600 hover:bg-brand-700 disabled:opacity-50 text-white text-sm font-bold flex items-center gap-2">
              {searching ? <Loader2 className="w-4 h-4 animate-spin" /> : <Search className="w-4 h-4" />} Search
            </button>
            <button type="button" onClick={() => setShowFilters(!showFilters)} className="px-3 py-2.5 rounded-lg border border-gray-300 dark:border-gray-700 hover:bg-gray-100 dark:hover:bg-gray-800 flex items-center gap-1 text-sm">
              <Filter className="w-4 h-4" /> Filters {showFilters ? <ChevronUp className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />}
            </button>
          </div>

          {showFilters && (
            <div className="flex flex-wrap gap-3 pt-2 border-t border-gray-200 dark:border-gray-800">
              <select value={platform} onChange={(e) => setPlatform(e.target.value)} className="px-3 py-1.5 rounded-lg border border-gray-300 dark:border-gray-700 bg-white dark:bg-gray-800 text-xs">
                {PLATFORMS.map((p) => <option key={p}>{p}</option>)}
              </select>
              <select value={category} onChange={(e) => setCategory(e.target.value)} className="px-3 py-1.5 rounded-lg border border-gray-300 dark:border-gray-700 bg-white dark:bg-gray-800 text-xs">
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
        <span>{results.length} results found</span>
        <span>Sorted by: {SORT_OPTIONS.find((o) => o.value === sortBy)?.label}</span>
      </div>

      {/* Results */}
      {searching ? (
        <div className="flex items-center justify-center py-20">
          <Loader2 className="w-8 h-8 animate-spin text-brand-500" />
        </div>
      ) : results.length === 0 ? (
        <div className="text-center py-20">
          <Search className="w-12 h-12 text-gray-300 mx-auto mb-3" />
          <h3 className="font-bold text-gray-400">No results found</h3>
          <p className="text-sm text-gray-500 mt-1">Try different keywords or adjust filters</p>
        </div>
      ) : (
        <div className={viewMode === 'grid' ? 'grid sm:grid-cols-2 gap-3' : 'space-y-2'}>
          {results.map((img) => (
            <ImageCard key={img.id} image={img} onSelect={setSelected} selected={selected?.id === img.id} bookmarked={bookmarks.has(img.id)} onBookmark={toggleBookmark} />
          ))}
        </div>
      )}

      {/* Details modal */}
      {selected && <ImageDetails image={selected} onClose={() => setSelected(null)} />}
    </div>
  );
}
