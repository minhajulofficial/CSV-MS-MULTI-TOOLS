import React, { useMemo } from 'react';
import { Search, TrendingUp, BarChart3, Users, Download, Eye, DollarSign, ArrowUpRight, ArrowDownRight, ExternalLink, Copy, Check, Star } from 'lucide-react';
import {
  StatsCard, DownloadTrendChart, RevenueChart, CategoryPieChart,
  NicheHeatmap, KeywordCloud, TopAssetsTable, CompetitorCard,
  MiniLineChart, PlatformComparisonChart,
} from '../../components/charts/DashboardCharts';

// ── Mock Data (till backend API ready) ──

const MOCK_DOWNLOAD_TREND = Array.from({ length: 30 }, (_, i) => ({
  date: `Sep ${i + 1}`,
  downloads: Math.floor(80 + Math.random() * 120 + (i > 20 ? 60 : 0)),
}));

const MOCK_REVENUE = [
  { month: 'Apr', revenue: 320 }, { month: 'May', revenue: 410 },
  { month: 'Jun', revenue: 380 }, { month: 'Jul', revenue: 520 },
  { month: 'Aug', revenue: 610 }, { month: 'Sep', revenue: 580 },
];

const MOCK_CATEGORIES = [
  { name: 'Business', value: 35 }, { name: 'Nature', value: 22 },
  { name: 'Technology', value: 18 }, { name: 'People', value: 15 },
  { name: 'Abstract', value: 10 },
];

const MOCK_NICHES = [
  { name: 'AI Generated', demand: 95 }, { name: 'Remote Work', demand: 88 },
  { name: 'Sustainability', demand: 82 }, { name: 'Mental Health', demand: 76 },
  { name: 'Diversity', demand: 72 }, { name: 'Fintech', demand: 68 },
  { name: 'Healthcare', demand: 65 }, { name: 'Education', demand: 60 },
  { name: 'Food & Drink', demand: 55 }, { name: 'Travel', demand: 48 },
  { name: 'Fitness', demand: 42 }, { name: 'Real Estate', demand: 38 },
];

const MOCK_KEYWORDS = [
  { word: 'ai generated', count: 342, trend: 'up' }, { word: 'remote work', count: 280, trend: 'up' },
  { word: 'sustainability', count: 245, trend: 'up' }, { word: 'diversity', count: 198, trend: 'steady' },
  { word: 'mental health', count: 176, trend: 'up' }, { word: 'fintech', count: 165, trend: 'up' },
  { word: 'climate change', count: 142, trend: 'up' }, { word: 'metaverse', count: 98, trend: 'down' },
  { word: 'nft', count: 76, trend: 'down' }, { word: 'crypto', count: 112, trend: 'down' },
  { word: 'healthcare', count: 189, trend: 'up' }, { word: 'wellness', count: 156, trend: 'steady' },
  { word: 'drone footage', count: 134, trend: 'up' }, { word: '4k video', count: 201, trend: 'up' },
  { word: 'vintage', count: 88, trend: 'steady' }, { word: 'minimalist', count: 167, trend: 'up' },
];

const MOCK_TOP_ASSETS = [
  { title: 'AI Robot Working on Laptop', downloads: 1247, revenue: 432.15, trend: 'up', change: 23 },
  { title: 'Remote Team Video Call', downloads: 983, revenue: 312.45, trend: 'up', change: 18 },
  { title: 'Sustainable Energy Sunset', downloads: 876, revenue: 287.90, trend: 'down', change: 5 },
  { title: 'Diverse Team Meeting', downloads: 754, revenue: 245.30, trend: 'up', change: 12 },
  { title: 'Cloud Computing Abstract', downloads: 698, revenue: 223.60, trend: 'up', change: 31 },
  { title: 'Mindfulness Meditation', downloads: 612, revenue: 198.45, trend: 'steady', change: 2 },
  { title: 'Smart City Technology', downloads: 567, revenue: 182.30, trend: 'up', change: 15 },
  { title: 'Organic Food Market', downloads: 489, revenue: 156.70, trend: 'down', change: 8 },
];

const MOCK_COMPETITORS = [
  { name: 'AdobeStockTop', specialty: 'AI & Technology', assets: 12500, downloads: 89000, revenue: 31200 },
  { name: 'NatureVision', specialty: 'Landscape & Nature', assets: 8900, downloads: 67000, revenue: 24500 },
  { name: 'BusinessPro', specialty: 'Corporate & Business', assets: 6700, downloads: 54000, revenue: 19800 },
  { name: 'CreativeStudio', specialty: 'Illustration & Vector', assets: 15200, downloads: 78000, revenue: 28900 },
  { name: 'VideoMaster', specialty: 'Stock Footage', assets: 3400, downloads: 45000, revenue: 22100 },
  { name: 'HealthVisuals', specialty: 'Medical & Health', assets: 4200, downloads: 32000, revenue: 15600 },
];

const MOCK_PLATFORM_STATS = [
  { name: 'Adobe Stock', downloads: 1247, revenue: 432 }, { name: 'Shutterstock', downloads: 983, revenue: 312 },
  { name: 'iStock', downloads: 876, revenue: 287 }, { name: 'Freepik', downloads: 754, revenue: 245 },
  { name: 'Dreamstime', downloads: 489, revenue: 156 }, { name: '123RF', downloads: 367, revenue: 112 },
];

const MOCK_WEEKLY = [
  { day: 'Mon', downloads: 45, views: 320 }, { day: 'Tue', downloads: 52, views: 380 },
  { day: 'Wed', downloads: 61, views: 410 }, { day: 'Thu', downloads: 48, views: 350 },
  { day: 'Fri', downloads: 67, views: 420 }, { day: 'Sat', downloads: 38, views: 280 },
  { day: 'Sun', downloads: 29, views: 210 },
];

// ── Pages ──

export function OverviewPage() {
  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <StatsCard label="Total Downloads" value="12,847" change="+12.5% vs last month" changeType="up" icon={Download} color="brand" />
        <StatsCard label="Total Revenue" value="$4,328" change="+8.3% vs last month" changeType="up" icon={DollarSign} color="green" />
        <StatsCard label="Active Assets" value="1,247" change="+24 new this week" changeType="up" icon={BarChart3} color="blue" />
        <StatsCard label="Portfolio Views" value="89,432" change="-2.1% vs last month" changeType="down" icon={Eye} color="amber" />
      </div>
      <div className="grid lg:grid-cols-2 gap-4">
        <DownloadTrendChart data={MOCK_DOWNLOAD_TREND} />
        <RevenueChart data={MOCK_REVENUE} />
      </div>
      <div className="grid lg:grid-cols-3 gap-4">
        <div className="lg:col-span-2">
          <TopAssetsTable assets={MOCK_TOP_ASSETS} />
        </div>
        <CategoryPieChart data={MOCK_CATEGORIES} />
      </div>
    </div>
  );
}

export function SearchPage() {
  const [query, setQuery] = React.useState('');
  const [results, setResults] = React.useState([]);
  const [searching, setSearching] = React.useState(false);

  function handleSearch(e) {
    e.preventDefault();
    if (!query.trim()) return;
    setSearching(true);
    setTimeout(() => {
      setResults([
        { id: 1, title: `${query} - Stock Photo`, platform: 'Adobe Stock', downloads: 1247, price: '$0.33', trend: 'up' },
        { id: 2, title: `${query} - Vector Illustration`, platform: 'Shutterstock', downloads: 876, price: '$0.25', trend: 'up' },
        { id: 3, title: `${query} - HD Video`, platform: 'iStock', downloads: 654, price: '$0.45', trend: 'steady' },
        { id: 4, title: `${query} - AI Generated`, platform: 'Freepik', downloads: 2100, price: '$0.15', trend: 'up' },
        { id: 5, title: `${query} - Editorial`, platform: 'Alamy', downloads: 345, price: '$0.50', trend: 'down' },
      ]);
      setSearching(false);
    }, 800);
  }

  return (
    <div className="space-y-6">
      <div className="p-4 rounded-xl bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800">
        <h2 className="text-sm font-bold mb-3">Search Adobe Stock Analytics</h2>
        <form onSubmit={handleSearch} className="flex gap-2">
          <div className="relative flex-1">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
            <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search keywords, categories, contributors..." className="w-full pl-10 pr-4 py-2.5 rounded-lg border border-gray-300 dark:border-gray-700 bg-white dark:bg-gray-800 text-sm" />
          </div>
          <button type="submit" disabled={searching} className="px-4 py-2.5 rounded-lg bg-brand-600 hover:bg-brand-700 disabled:opacity-50 text-white text-sm font-bold">
            {searching ? 'Searching...' : 'Search'}
          </button>
        </form>
      </div>

      {results.length > 0 && (
        <div className="p-4 rounded-xl bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800">
          <h3 className="text-sm font-bold mb-3">Search Results ({results.length})</h3>
          <div className="space-y-2">
            {results.map((r) => (
              <div key={r.id} className="flex items-center justify-between p-3 rounded-lg border border-gray-200 dark:border-gray-700 hover:bg-gray-50 dark:hover:bg-gray-800/50">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded bg-gray-200 dark:bg-gray-700" />
                  <div>
                    <p className="text-sm font-medium">{r.title}</p>
                    <p className="text-[10px] text-gray-500">{r.platform} · {r.downloads.toLocaleString()} downloads · {r.price}/download</p>
                  </div>
                </div>
                <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${r.trend === 'up' ? 'bg-green-100 text-green-700' : r.trend === 'down' ? 'bg-red-100 text-red-700' : 'bg-gray-100 text-gray-600'}`}>
                  {r.trend === 'up' ? '↑ Rising' : r.trend === 'down' ? '↓ Falling' : '→ Steady'}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}

      <div className="grid lg:grid-cols-2 gap-4">
        <KeywordCloud keywords={MOCK_KEYWORDS} />
        <NicheHeatmap niches={MOCK_NICHES} />
      </div>
    </div>
  );
}

export function CompetitorsPage() {
  return (
    <div className="space-y-6">
      <div className="p-4 rounded-xl bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800">
        <h2 className="text-sm font-bold mb-1">Competitor Analysis</h2>
        <p className="text-xs text-gray-500">Track top Adobe Stock contributors and their performance</p>
      </div>
      <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
        {MOCK_COMPETITORS.map((c) => <CompetitorCard key={c.name} competitor={c} />)}
      </div>
      <PlatformComparisonChart platforms={MOCK_PLATFORM_STATS} />
    </div>
  );
}

export function NichesPage() {
  const topNiches = MOCK_NICHES.filter((n) => n.demand >= 70);
  const emergingNiches = MOCK_NICHES.filter((n) => n.demand >= 40 && n.demand < 70);
  return (
    <div className="space-y-6">
      <div className="p-4 rounded-xl bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800">
        <h2 className="text-sm font-bold mb-1">Niche Finder</h2>
        <p className="text-xs text-gray-500">Discover the best-selling niches and find gaps in the market</p>
      </div>
      <NicheHeatmap niches={MOCK_NICHES} />
      <div className="grid lg:grid-cols-2 gap-4">
        <div className="p-4 rounded-xl bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800">
          <h3 className="text-sm font-bold mb-3 flex items-center gap-2"><TrendingUp className="w-4 h-4 text-green-500" /> Hot Niches (High Demand)</h3>
          <div className="space-y-2">
            {topNiches.map((n) => (
              <div key={n.name} className="flex items-center justify-between p-2 rounded-lg bg-green-50 dark:bg-green-900/10">
                <span className="text-sm font-medium">{n.name}</span>
                <span className="text-xs font-bold text-green-600">{n.demand}%</span>
              </div>
            ))}
          </div>
        </div>
        <div className="p-4 rounded-xl bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800">
          <h3 className="text-sm font-bold mb-3 flex items-center gap-2"><ArrowUpRight className="w-4 h-4 text-blue-500" /> Emerging Niches (Growth)</h3>
          <div className="space-y-2">
            {emergingNiches.map((n) => (
              <div key={n.name} className="flex items-center justify-between p-2 rounded-lg bg-blue-50 dark:bg-blue-900/10">
                <span className="text-sm font-medium">{n.name}</span>
                <span className="text-xs font-bold text-blue-600">{n.demand}%</span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

export function KeywordsPage() {
  const [copied, setCopied] = React.useState(null);
  function copy(text, key) {
    navigator.clipboard.writeText(text);
    setCopied(key);
    setTimeout(() => setCopied(null), 1200);
  }
  return (
    <div className="space-y-6">
      <div className="p-4 rounded-xl bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800">
        <div className="flex items-center justify-between mb-1">
          <h2 className="text-sm font-bold">Keyword Analysis</h2>
          <button onClick={() => copy(MOCK_KEYWORDS.map((k) => k.word).join(', '), 'all')} className="text-xs text-brand-600 hover:text-brand-700 font-medium flex items-center gap-1">
            {copied === 'all' ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />} Copy all
          </button>
        </div>
        <p className="text-xs text-gray-500">Trending keywords across Adobe Stock marketplace</p>
      </div>
      <KeywordCloud keywords={MOCK_KEYWORDS} />
      <div className="p-4 rounded-xl bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800">
        <h3 className="text-sm font-bold mb-3">Top Keywords by Volume</h3>
        <div className="space-y-2">
          {MOCK_KEYWORDS.sort((a, b) => b.count - a.count).slice(0, 10).map((k, i) => (
            <div key={k.word} className="flex items-center gap-3">
              <span className="text-xs text-gray-400 w-4">{i + 1}.</span>
              <div className="flex-1">
                <div className="flex items-center justify-between mb-1">
                  <span className="text-sm font-medium">{k.word}</span>
                  <span className="text-xs font-bold text-gray-500">{k.count.toLocaleString()} searches</span>
                </div>
                <div className="w-full bg-gray-200 dark:bg-gray-700 rounded-full h-1.5">
                  <div className="bg-brand-500 h-1.5 rounded-full" style={{ width: `${(k.count / 350) * 100}%` }} />
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

export function DownloadsPage() {
  return (
    <div className="space-y-6">
      <div className="p-4 rounded-xl bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800">
        <h2 className="text-sm font-bold mb-1">Download Analytics</h2>
        <p className="text-xs text-gray-500">Track download performance across all platforms</p>
      </div>
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <StatsCard label="Today" value="67" change="+15% vs yesterday" changeType="up" icon={Download} color="brand" />
        <StatsCard label="This Week" value="340" change="+8% vs last week" changeType="up" icon={TrendingUp} color="green" />
        <StatsCard label="This Month" value="1,247" change="+12% vs last month" changeType="up" icon={BarChart3} color="blue" />
        <StatsCard label="Avg/Day" value="42" change="+5% improvement" changeType="up" icon={Star} color="amber" />
      </div>
      <DownloadTrendChart data={MOCK_DOWNLOAD_TREND} />
      <div className="p-4 rounded-xl bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800">
        <h3 className="text-sm font-bold mb-3">Weekly Breakdown</h3>
        <div className="grid grid-cols-7 gap-2">
          {MOCK_WEEKLY.map((d) => (
            <div key={d.day} className="text-center p-2 rounded-lg bg-gray-50 dark:bg-gray-800">
              <p className="text-[10px] text-gray-500 mb-1">{d.day}</p>
              <p className="text-lg font-extrabold">{d.downloads}</p>
              <p className="text-[9px] text-gray-400">views: {d.views}</p>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

export function PortfolioPage() {
  return (
    <div className="space-y-6">
      <div className="p-4 rounded-xl bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800">
        <h2 className="text-sm font-bold mb-1">Portfolio Analysis</h2>
        <p className="text-xs text-gray-500">Analyze your asset portfolio performance</p>
      </div>
      <div className="grid grid-cols-2 lg:grid-cols-3 gap-4">
        <StatsCard label="Total Assets" value="1,247" change="12 new this week" changeType="up" icon={BarChart3} color="brand" />
        <StatsCard label="Avg Downloads" value="10.3" change="+2.1 vs last month" changeType="up" icon={Download} color="green" />
        <StatsCard label="Top Performer" value="AI Robot" change="1,247 downloads" changeType="up" icon={Star} color="amber" />
      </div>
      <TopAssetsTable assets={MOCK_TOP_ASSETS} />
      <div className="grid lg:grid-cols-2 gap-4">
        <CategoryPieChart data={MOCK_CATEGORIES} />
        <div className="p-4 rounded-xl bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800">
          <h3 className="text-sm font-bold mb-3">Portfolio Health</h3>
          <div className="space-y-3">
            {[
              { label: 'Keyword Coverage', value: 78, color: 'bg-brand-500' },
              { label: 'Category Diversity', value: 65, color: 'bg-green-500' },
              { label: 'Freshness Score', value: 82, color: 'bg-blue-500' },
              { label: 'SEO Optimization', value: 71, color: 'bg-amber-500' },
            ].map((m) => (
              <div key={m.label}>
                <div className="flex items-center justify-between mb-1">
                  <span className="text-xs font-medium">{m.label}</span>
                  <span className="text-xs font-bold">{m.value}%</span>
                </div>
                <div className="w-full bg-gray-200 dark:bg-gray-700 rounded-full h-2">
                  <div className={`${m.color} h-2 rounded-full transition-all`} style={{ width: `${m.value}%` }} />
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
