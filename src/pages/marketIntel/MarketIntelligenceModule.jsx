// Microstock Intelligence - module host (Phase 1: Overview + full nav).
// Lives inside the Microstock Analyzer page. Sections:
//   Overview | Market Intelligence | AI Lab | Workspace
import React, { Suspense, lazy, useEffect, useMemo, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { LayoutGrid, Search as SearchIcon, Sparkles, FolderOpen } from 'lucide-react';
import { useSiteSettings } from '../../contexts/SettingsContext';
import { MARKET_INTEL_DISCLAIMER } from '../../services/intelProviders';
import { LoadingBlock } from './IntelUi';

const OverviewView = lazy(() => import('./views/OverviewView'));
const KeywordResearchView = lazy(() => import('./views/KeywordResearchView'));
const NicheAnalyzerView = lazy(() => import('./views/NicheAnalyzerView'));
const HeatmapView = lazy(() => import('./views/HeatmapView'));
const TrendsView = lazy(() => import('./views/TrendsView'));
const ContentGapsView = lazy(() => import('./views/ContentGapsView'));
const CompareView = lazy(() => import('./views/CompareView'));
const AssetResearchView = lazy(() => import('./views/AssetResearchView'));
const ImageAnalyzerView = lazy(() => import('./views/ImageAnalyzerView'));
const SimilarityView = lazy(() => import('./views/SimilarityView'));
const PortfolioResearchView = lazy(() => import('./views/PortfolioResearchView'));
const AnalystView = lazy(() => import('./views/AnalystView'));
const ContentIdeasView = lazy(() => import('./views/ContentIdeasView'));
const PromptGeneratorView = lazy(() => import('./views/PromptGeneratorView'));
const MetadataGeneratorView = lazy(() => import('./views/MetadataGeneratorView'));
const SavedIdeasView = lazy(() => import('./views/SavedIdeasView'));
const ProjectsView = lazy(() => import('./views/ProjectsView'));
const HistoryView = lazy(() => import('./views/HistoryView'));
const ExportsView = lazy(() => import('./views/ExportsView'));

const NAV = {
  overview: { icon: 'grid', label: 'Overview' },
  sectionMarket: { icon: 'search', label: 'Market Intelligence' },
  keywords: { icon: 'search', label: 'Keyword Research' },
  niche: { icon: 'search', label: 'Niche Analyzer' },
  heatmap: { icon: 'search', label: 'Market Heatmap' },
  trends: { icon: 'search', label: 'Trend Analyzer' },
  gaps: { icon: 'search', label: 'Content Gaps' },
  asset: { icon: 'search', label: 'Asset Research' },
  image: { icon: 'search', label: 'Image Analyzer' },
  similarity: { icon: 'search', label: 'Similarity Search' },
  portfolio: { icon: 'search', label: 'Portfolio Research' },
  compare: { icon: 'search', label: 'Compare' },
  sectionAilab: { icon: 'sparkles', label: 'AI Lab' },
  analyst: { icon: 'sparkles', label: 'AI Market Analyst' },
  ideas: { icon: 'sparkles', label: 'Content Ideas' },
  prompt: { icon: 'sparkles', label: 'Prompt Generator' },
  metadata: { icon: 'sparkles', label: 'Metadata Generator' },
  sectionWorkspace: { icon: 'folder', label: 'Workspace' },
  saved: { icon: 'folder', label: 'Saved Research' },
  projects: { icon: 'folder', label: 'Projects' },
  history: { icon: 'folder', label: 'History' },
  exports: { icon: 'folder', label: 'Exports' },
};

const SECTIONS = [
  { key: 'overview', navId: 'overview', items: [] },
  { key: 'market', navId: 'sectionMarket', items: ['keywords', 'niche', 'heatmap', 'trends', 'gaps', 'asset', 'image', 'similarity', 'portfolio', 'compare'] },
  { key: 'ailab', navId: 'sectionAilab', items: ['analyst', 'ideas', 'prompt', 'metadata'] },
  { key: 'workspace', navId: 'sectionWorkspace', items: ['saved', 'projects', 'history', 'exports'] },
];

// Maps each view to its admin feature flag (settings.marketIntel.features).
const VIEW_FEATURE = {
  keywords: 'keywordResearch',
  niche: 'nicheAnalyzer',
  heatmap: 'heatmap',
  trends: 'trendAnalyzer',
  gaps: 'contentGaps',
  image: 'imageAnalyzer',
  similarity: 'similaritySearch',
  portfolio: 'portfolioResearch',
  asset: 'assetResearch',
  compare: 'compare',
  analyst: 'aiAnalyst',
  ideas: 'contentIdeas',
  prompt: 'promptGenerator',
  metadata: 'metadataGenerator',
  saved: 'workspace',
  projects: 'workspace',
  history: 'workspace',
  exports: 'workspace',
};

function viewEnabled(view, cfg) {
  const f = VIEW_FEATURE[view];
  return !f || cfg.features?.[f] !== false;
}

function viewSection(view) {
  const s = SECTIONS.find((sec) => sec.items.includes(view));
  return s ? s.key : 'overview';
}

const PHASE_NOTE = {
  keywords: 2, niche: 2, heatmap: 3, trends: 3, gaps: 3,
  image: 4, similarity: 4,
  analyst: 5,
  ideas: 6, prompt: 6,
  metadata: 7,
  saved: 8, projects: 8, history: 8, exports: 8,
  asset: 3, portfolio: 4, compare: 3,
};

function PlaceholderView({ view, cfg }) {
  const phase = PHASE_NOTE[view] || 2;
  return (
    <div className="rounded-2xl bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 p-6">
      <div className="inline-flex items-center gap-1.5 text-green-500 text-[10px] font-bold uppercase tracking-[0.25em] mb-2">
        <Sparkles size={12} /> {NAV[view]?.label}
      </div>
      <h3 className="text-lg font-extrabold">Being built in Phase {phase}</h3>
      <p className="text-xs text-gray-500 dark:text-gray-400 mt-1 max-w-xl">
        This view is part of the planned Market Intelligence workflow and will light up as the phased build
        progresses (keyword &amp; niche research after Overview, then scoring/heatmap/trends, image &amp; similarity,
        AI Market Analyst, ideas/prompts, metadata/export, workspace and admin controls).
      </p>
      <p className="text-[10px] text-gray-400 mt-3">Feature enabled in settings: config ready, UI pending.</p>
    </div>
  );
}

export default function MarketIntelligenceModule() {
  const { settings } = useSiteSettings();
  const location = useLocation();
  const navigate = useNavigate();
  const [view, setView] = useState(() => {
    const sp = new URLSearchParams(window.location.search);
    const v = sp.get('view');
    return v && NAV[v] ? v : 'overview';
  });

  // Sync the active view with the URL (?view=...) so Market Intelligence can
  // be deep-linked (e.g. ?tab=intel&view=keywords) from other tools.
  useEffect(() => {
    const v = new URLSearchParams(location.search).get('view');
    if (v && NAV[v]) setView((prev) => (prev === v ? prev : v));
  }, [location.search]);

  const goView = (v) => {
    setView(v);
    navigate({ search: `?tab=intel&view=${v}` }, { replace: true });
  };

  const moduleCfg = useMemo(() => settings?.marketIntel || {}, [settings]);

  const Icon = ({ id }) => (
    <span className="text-green-500">
      {id === 'grid' ? <LayoutGrid size={13} /> : id === 'sparkles' ? <Sparkles size={13} /> : id === 'folder' ? <FolderOpen size={13} /> : <SearchIcon size={13} />}
    </span>
  );

  const section = viewSection(view);

  // Hide admin-disabled views from the sidebar; fall back to Overview if
  // the current view gets disabled while someone is on it.
  const visible = useMemo(
    () =>
      SECTIONS.map((sec) => ({ ...sec, items: sec.items.filter((it) => viewEnabled(it, moduleCfg)) })).filter(
        (sec) => sec.key === 'overview' || sec.items.length > 0,
      ),
    [moduleCfg],
  );
  const effectiveView = section === 'overview' || visible.some((s) => s.items.includes(view)) ? view : 'overview';

  if (moduleCfg.enabled === false) {
    return (
      <div className="rounded-2xl bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 p-6">
        <p className="text-xs text-gray-500 dark:text-gray-400">
          <b>Market Intelligence is disabled</b> by the site admin. Ask the admin to re-enable it in
          Admin Panel → Content → Market Intel.
        </p>
      </div>
    );
  }

  const renderView = () => {
    if (view === 'overview' || effectiveView !== view) {
      return (
        <Suspense fallback={<LoadingBlock label="Loading dashboard…" />}>
          <OverviewView go={setView} />
        </Suspense>
      );
    }
    if (view === 'keywords') {
      return (
        <Suspense fallback={<LoadingBlock label="Loading keyword research…" />}>
          <KeywordResearchView />
        </Suspense>
      );
    }
    if (view === 'niche') {
      return (
        <Suspense fallback={<LoadingBlock label="Loading niche analyzer…" />}>
          <NicheAnalyzerView />
        </Suspense>
      );
    }
    if (view === 'heatmap') {
      return (
        <Suspense fallback={<LoadingBlock label="Loading heatmap…" />}>
          <HeatmapView />
        </Suspense>
      );
    }
    if (view === 'trends') {
      return (
        <Suspense fallback={<LoadingBlock label="Loading trend analyzer…" />}>
          <TrendsView />
        </Suspense>
      );
    }
    if (view === 'gaps') {
      return (
        <Suspense fallback={<LoadingBlock label="Loading content gaps…" />}>
          <ContentGapsView />
        </Suspense>
      );
    }
    if (view === 'compare') {
      return (
        <Suspense fallback={<LoadingBlock label="Loading compare…" />}>
          <CompareView />
        </Suspense>
      );
    }
    if (view === 'asset') {
      return (
        <Suspense fallback={<LoadingBlock label="Loading asset research…" />}>
          <AssetResearchView />
        </Suspense>
      );
    }
    if (view === 'image') {
      return (
        <Suspense fallback={<LoadingBlock label="Loading image analyzer…" />}>
          <ImageAnalyzerView />
        </Suspense>
      );
    }
    if (view === 'similarity') {
      return (
        <Suspense fallback={<LoadingBlock label="Loading similarity search…" />}>
          <SimilarityView />
        </Suspense>
      );
    }
    if (view === 'portfolio') {
      return (
        <Suspense fallback={<LoadingBlock label="Loading portfolio research…" />}>
          <PortfolioResearchView />
        </Suspense>
      );
    }
    if (view === 'analyst') {
      return (
        <Suspense fallback={<LoadingBlock label="Loading AI Market Analyst…" />}>
          <AnalystView />
        </Suspense>
      );
    }
    if (view === 'ideas') {
      return (
        <Suspense fallback={<LoadingBlock label="Loading content ideas…" />}>
          <ContentIdeasView />
        </Suspense>
      );
    }
    if (view === 'prompt') {
      return (
        <Suspense fallback={<LoadingBlock label="Loading prompt generator…" />}>
          <PromptGeneratorView />
        </Suspense>
      );
    }
    if (view === 'metadata') {
      return (
        <Suspense fallback={<LoadingBlock label="Loading metadata generator…" />}>
          <MetadataGeneratorView />
        </Suspense>
      );
    }
    if (view === 'saved') {
      return (
        <Suspense fallback={<LoadingBlock label="Loading saved ideas…" />}>
          <SavedIdeasView />
        </Suspense>
      );
    }
    if (view === 'projects') {
      return (
        <Suspense fallback={<LoadingBlock label="Loading projects…" />}>
          <ProjectsView />
        </Suspense>
      );
    }
    if (view === 'history') {
      return (
        <Suspense fallback={<LoadingBlock label="Loading history…" />}>
          <HistoryView />
        </Suspense>
      );
    }
    if (view === 'exports') {
      return (
        <Suspense fallback={<LoadingBlock label="Loading exports…" />}>
          <ExportsView />
        </Suspense>
      );
    }
    return <PlaceholderView view={view} cfg={moduleCfg} />;
  };

  return (
    <div className="flex gap-4 mt-6">
      {/* Sidebar nav */}
      <nav className="hidden lg:block w-52 shrink-0">
        <div className="sticky top-[72px] space-y-0.5">
          {visible.map((sec) => (
            <div key={sec.key} className="mb-2">
              <div className="px-2 py-1 text-[9px] font-bold uppercase tracking-[0.2em] text-gray-400 dark:text-gray-500">
                {NAV[sec.navId].label}
              </div>
              <button
onClick={() => goView(sec.navId === 'overview' ? 'overview' : sec.items[0])}
                className={`w-full flex items-center gap-2 px-2 py-1.5 rounded-lg text-[11px] font-bold transition-colors ${
                  section === sec.key ? 'bg-green-50 dark:bg-green-900/20 text-green-600' : 'text-gray-600 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-gray-800'
                }`}
              >
                <Icon id={NAV[sec.navId].icon} />
                {NAV[sec.navId].label}
              </button>
              {sec.items.map((it) => (
                <button
                  key={it}
                  onClick={() => goView(it)}
                  className={`w-full flex items-center gap-2 pl-6 pr-2 py-1.5 rounded-lg text-[10px] transition-colors ${
                    view === it ? 'bg-green-50 dark:bg-green-900/20 text-green-600 font-bold' : 'text-gray-500 dark:text-gray-400 hover:bg-gray-50 dark:hover:bg-gray-800'
                  }`}
                >
                  <Icon id={NAV[it].icon} />
                  {NAV[it].label}
                </button>
              ))}
            </div>
          ))}
        </div>
      </nav>

      {/* Mobile section chips */}
      <div className="lg:hidden mb-1 flex gap-1.5 overflow-x-auto pb-2">
        {visible.map((sec) => (
          <button
            key={sec.key}
            onClick={() => goView(sec.navId === 'overview' ? 'overview' : sec.items[0])}
            className={`shrink-0 px-3 py-1.5 rounded-full border text-[10px] font-bold transition-colors ${
              section === sec.key ? 'bg-green-50 dark:bg-green-900/20 text-green-600 border-green-300 dark:border-green-800' : 'text-gray-500 border-gray-200 dark:border-gray-700'
            }`}
          >
            {NAV[sec.navId].label}
          </button>
        ))}
      </div>

      {/* Content */}
      <div className="flex-1 min-w-0 space-y-4">
        {renderView()}
        <p className="text-[9px] text-gray-400 dark:text-gray-600 text-center leading-relaxed mt-6">
          {MARKET_INTEL_DISCLAIMER}
        </p>
      </div>
    </div>
  );
}