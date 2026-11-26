import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Search, Download, RefreshCw, X, ExternalLink, TrendingUp,
  User, Tag, Calendar, Ruler, FolderOpen, Sparkles, ChevronDown,
  Copy, Heart, Bookmark, Key,
} from 'lucide-react';
import Topbar from '../components/Topbar';
import ToolNav from '../components/ToolNav';
import AdSlot from '../components/AdSlot';
import Footer from '../components/Footer';
import SiteMeta from '../components/SiteMeta';
import PageLoader from '../components/PageLoader';
import { useAuth } from '../contexts/AuthContext';
import { useToast } from '../contexts/ToastContext';
import { useSiteSettings } from '../contexts/SettingsContext';
import { useToolGate } from '../hooks/useToolGate';
import ToolGateBanner from '../components/ToolGateBanner';
import { getToolSeo } from '../data/toolSeo';
import { searchAdobeTracker, getTrackerApiStatus, getTrackerQuota, saveTrackerKey, removeTrackerKey, contributeTrackerBackfill, uncontributeTrackerKey, formatCount, ageFromDate, formatDate, generateTrackerPrompt, buildTrackerCsv, buildTrackerZip, downloadBlob, MAX_CONTRIBUTOR_TABS, createKeywordTab, createEmptyContributorTab, openContributorTab, closeTrackerTab, closeOtherContributorTabs, TRACKER_POOL_UNREADABLE_NOTE, isTrackerTimeoutError } from '../services/adobeTrackerService';

const MOOD_KEY = 'adobeTrackerMoodboard';
const TYPES = [
  { id: 'all', label: 'All Asset Types' },
  { id: 'photo', label: 'Photos' },
  { id: 'vector', label: 'Vectors' },
  { id: 'illustration', label: 'Illustrations' },
  { id: 'video', label: 'Videos' },
];
const SORTS = [
  { id: 'downloads', label: 'Most Downloads' },
  { id: 'relevance', label: 'Relevance' },
  { id: 'newest', label: 'Newest' },
];
const AI_FILTERS = [
  { id: 'all', label: 'All Content (Include AI)' },
  { id: 'exclude', label: 'Exclude AI' },
  { id: 'only', label: 'AI Only' },
];

async function copyText(text, label, toast) {
  try {
    await navigator.clipboard.writeText(text);
    toast.success(`${label} copied!`);
  } catch {
    try {
      const ta = document.createElement('textarea');
      ta.value = text;
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      document.body.removeChild(ta);
      toast.success(`${label} copied!`);
    } catch {
      toast.error('Copy failed.');
    }
  }
}

function loadSaved() {
  try {
    const v = JSON.parse(localStorage.getItem(MOOD_KEY));
    return Array.isArray(v) ? v : [];
  } catch {
    return [];
  }
}

function downloadFile(name, content, mime) {
  const blob = new Blob([content], { type: `${mime};charset=utf-8` });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function LabeledSelect({ label, value, onChange, options }) {
  return (
    <label className="block min-w-0">
      <span className="mb-1 block text-[10px] font-bold uppercase tracking-wider text-gray-400 dark:text-gray-500">{label}</span>
      <span className="relative block">
        <select
          value={value}
          onChange={(e) => onChange(e.target.value)}
          className="w-full appearance-none rounded-xl bg-gray-50 dark:bg-gray-800 border border-gray-200 dark:border-gray-700 pl-3 pr-8 py-2.5 text-sm font-semibold focus:outline-none focus:border-green-500 cursor-pointer"
        >
          {options.map((o) => (
            <option key={o.id} value={o.id}>{o.label}</option>
          ))}
        </select>
        <ChevronDown size={14} className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 text-gray-400" />
      </span>
    </label>
  );
}

export default function ToolAdobeTracker() {
  const { currentUser, userDoc } = useAuth();
  const toast = useToast();
  const { settings } = useSiteSettings();
  const gate = useToolGate('adobeTracker');
  const meta = getToolSeo('adobeTracker') || {};
  const adCfg = settings?.adTracker || {};
  const byoEnabled = adCfg.byoEnabled !== false;

  // U1: multi-search tabs. One `tabs[]` array whose items are shaped
  // exactly like the old single-search state, so switching tabs restores
  // each search instantly instead of wiping it. Keyword tab first
  // (unclosable); one tab per contributor (max 8). Memory-only for V1 —
  // a reload starts fresh, as before. The derived consts below (mode,
  // input, query, assets, …) always describe the ACTIVE tab, so the
  // rest of the page reads them unchanged.
  const [tabs, setTabs] = useState(() => [createKeywordTab()]);
  const [activeTabId, setActiveTabId] = useState('keyword');
  const activeTab = tabs.find((t) => t.id === activeTabId) || tabs[0];
  const mode = activeTab.mode;
  const input = activeTab.input;
  const query = activeTab.query;
  const sort = activeTab.sort;
  const type = activeTab.type;
  const ai = activeTab.ai;
  const assets = activeTab.assets;
  const total = activeTab.total;
  const resp = activeTab.resp;
  const loading = activeTab.loading;
  const loadingMore = activeTab.loadingMore;
  const error = activeTab.error;
  const patchTab = useCallback((id, patch) => {
    setTabs((prev) => prev.map((t) => (t.id === id ? { ...t, ...patch } : t)));
  }, []);
  function setInput(v) {
    patchTab(activeTabId, { input: v });
  }
  const [showTabsMenu, setShowTabsMenu] = useState(false);
  const [zipBusy, setZipBusy] = useState(false);
  // S2: per-asset prompt generation — one generation at a time; the
  // loading asset shows its own spinner and its button is disabled.
  const [promptingId, setPromptingId] = useState(null);
  const [promptModal, setPromptModal] = useState(null);
  const [promptCopied, setPromptCopied] = useState(false);
  const [selected, setSelected] = useState(null);
  const [showExport, setShowExport] = useState(false);
  const [showSaved, setShowSaved] = useState(false);
  const [showByo, setShowByo] = useState(false);
  const [showApi, setShowApi] = useState(false);
  const [apiStatus, setApiStatus] = useState(null);
  const [apiStatusLoading, setApiStatusLoading] = useState(false);
  const [byoKey, setByoKey] = useState('');
  const [byoSaving, setByoSaving] = useState(false);
  const [quotaData, setQuotaData] = useState(null);
  // V7 contribution status (from the quota response): whether the
  // caller's key is shared with the site pool, its health, today's
  // served count vs the cap, and whether the bonus was earned.
  const [contribution, setContribution] = useState(null);
  const [sharingBusy, setSharingBusy] = useState(false);
  const chipQuota = resp.quota || quotaData;
  const [saved, setSaved] = useState(loadSaved);
  // Own key presence only — the value is AES-encrypted server-side
  // (trackerKeys.apifyEnc); legacy plaintext (trackerKeys.apify) is
  // still honoured until the server migrates it on first use.
  const ownKey = String(userDoc?.trackerKeys?.apifyEnc || userDoc?.trackerKeys?.apify || '').trim();
  const plan = String(userDoc?.plan || 'free').toLowerCase();
  const isPaidPlan = plan !== 'free';
  // Own-key system access (popup + in-tool panel) per plan.
  const ownKeyAllowed = adCfg.byoEnabled !== false && (isPaidPlan ? adCfg.byoPro !== false : adCfg.byoFree === true);
  const apiPanelVisible = adCfg.apiPanelEnabled !== false && (gate.isAdmin || ownKeyAllowed);
  const contributorAllowed = gate.isAdmin || (isPaidPlan ? adCfg.contributorPro !== false : adCfg.contributorFree !== false);

  // Results per page follow the admin quota (free vs paid plan) so the
  // Admin → Tools setting actually changes the page size.
  const pageSize = Math.min(
    50,
    Math.max(1, Number(isPaidPlan ? adCfg.proResultsPerSearch : adCfg.freeResultsPerSearch) || (isPaidPlan ? 50 : 20))
  );

  useEffect(() => {
    try {
      localStorage.setItem(MOOD_KEY, JSON.stringify(saved));
    } catch {
      /* ignore */
    }
  }, [saved]);

  // Deep-link compat: ?mode=&q= / ?creator= — opens the matching tab.
  useEffect(() => {
    try {
      const p = new URLSearchParams(window.location.search);
      const m = p.get('mode');
      const q = p.get('q') || p.get('creator') || '';
      if (q) {
        if (m === 'contributor') {
          const r = openContributorTab([createKeywordTab()], q);
          setTabs(r.tabs);
          setActiveTabId(r.activeTabId);
          runSearch(r.activeTabId, 'contributor', q, 0, false, 'downloads', 'all', 'all');
        } else {
          patchTab('keyword', { input: q });
          runSearch('keyword', 'search', q, 0, false, 'downloads', 'all', 'all');
        }
      }
    } catch {
      /* ignore */
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // U1: every search runs inside one tab — the tab keeps its own
  // assets, page, totals, filters, loading and error state. A tab's
  // FIRST search charges quota exactly as before (gate.charge on
  // offset 0, after a successful response).
  const runSearch = useCallback(async (tabId, m, q, offset, refresh, s, t, a) => {
    const value = String(q || '').trim();
    if (!value) {
      toast.error(m === 'contributor' ? 'Enter a creator ID.' : 'Enter a keyword.');
      return;
    }
    if (!currentUser) {
      toast.error('Sign in to use Adobe Tracker.');
      return;
    }
    const first = offset === 0;
    if (first) {
      patchTab(tabId, { loading: true, error: '' });
    } else {
      patchTab(tabId, { loadingMore: true });
    }
    try {
      const idToken = await currentUser.getIdToken();
      const data = await searchAdobeTracker({ mode: m, query: value, limit: pageSize, offset, refresh, sort: s, type: t, ai: a, idToken });
      setTabs((prev) => prev.map((tab) => {
        if (tab.id !== tabId) return tab;
        const nextAssets = first ? (data.assets || []) : [...tab.assets, ...(data.assets || [])];
        // Contributor tab title becomes the creator name from the first
        // asset (the profile card already has it — reuse it).
        const title = tab.mode === 'contributor' && first && data.assets?.[0]?.creator
          ? data.assets[0].creator
          : tab.title;
        return {
          ...tab,
          assets: nextAssets,
          total: Number(data.total) || 0,
          resp: { cached: !!data.cached, provider: data.provider || '', approximate: !!data.approximate, updatedAt: data.updatedAt || 0, stats: data.stats || null, quota: data.quota || null, byo: !!data.byo, hasMore: !!data.hasMore, totalExact: !!data.totalExact },
          query: value,
          ...(first ? { input: value } : {}),
          title,
          loading: false,
          loadingMore: false,
        };
      }));
      if (first && gate.charge) gate.charge({ mode: m, query: value }).catch(() => {});
      if (refresh) toast.success('Fresh data loaded.');
      if (data.byo) toast.success('Searching with your own API key.');
    } catch (e) {
      // T-1: a search timeout shows the vault-unreadable note instead
      // of the bare provider-timeout text — the note names the step
      // that stalls when the pool cannot be read, and retrying shortly
      // is the fix either way. Other errors keep their message.
      const timeoutMessage = isTrackerTimeoutError(e)
        ? `The search timed out. ${TRACKER_POOL_UNREADABLE_NOTE}`
        : null;
      if (first) {
        if (e.byoRequired && byoEnabled) {
          setShowByo(true);
        }
        patchTab(tabId, { error: timeoutMessage || e.message || 'Tracker request failed.', assets: [], loading: false, loadingMore: false });
      } else {
        patchTab(tabId, { loadingMore: false });
        toast.error(timeoutMessage || e.message || 'Could not load more.');
      }
    }
  }, [currentUser, toast, gate, byoEnabled, pageSize, patchTab]);

  function handleSubmit(e) {
    e.preventDefault();
    if (activeTab.mode === 'contributor') {
      const cid = String(activeTab.input || '').trim();
      if (!cid) {
        toast.error('Enter a creator ID.');
        return;
      }
      // A blank "+ Contributor" tab takes its canonical c-<id> on the
      // first search; if that creator already has a tab, the search
      // runs there and the blank tab is dropped.
      const targetId = resolveContributorTabId(activeTab.id, cid);
      const target = tabs.find((t) => t.id === targetId) || activeTab;
      runSearch(targetId, 'contributor', cid, 0, false, target.sort, target.type, target.ai);
    } else {
      runSearch(activeTab.id, 'search', activeTab.input, 0, false, activeTab.sort, activeTab.type, activeTab.ai);
    }
  }

  function handleRefresh() {
    if (query) runSearch(activeTab.id, mode, query, 0, true, sort, type, ai);
  }

  function handleLoadMore() {
    if (query) runSearch(activeTab.id, mode, query, assets.length, false, sort, type, ai);
  }

  function resolveContributorTabId(tabId, creatorId) {
    const targetId = `c-${String(creatorId).trim()}`;
    if (tabId === targetId) return targetId;
    const existing = tabs.find((t) => t.id === targetId);
    if (existing) {
      setTabs((prev) => prev.filter((t) => t.id !== tabId));
      setActiveTabId(targetId);
      return targetId;
    }
    setTabs((prev) => prev.map((t) => (t.id === tabId ? { ...t, id: targetId, title: String(creatorId).trim() } : t)));
    setActiveTabId(targetId);
    return targetId;
  }

  function handleAddContributorTab() {
    if (tabs.filter((t) => t.mode === 'contributor').length >= MAX_CONTRIBUTOR_TABS) {
      toast.error('Close a contributor tab to open another (max 8).');
      return;
    }
    const tab = createEmptyContributorTab();
    setTabs((prev) => [...prev, tab]);
    setActiveTabId(tab.id);
  }

  function handleCloseTab(tabId) {
    const r = closeTrackerTab(tabs, activeTabId, tabId);
    setTabs(r.tabs);
    setActiveTabId(r.activeTabId);
  }

  function handleCloseOthers() {
    const r = closeOtherContributorTabs(tabs, activeTabId);
    setTabs(r.tabs);
    setActiveTabId(r.activeTabId);
    setShowTabsMenu(false);
  }

  function refetchWith(patch) {
    const s = patch.sort !== undefined ? patch.sort : sort;
    const t = patch.type !== undefined ? patch.type : type;
    const a = patch.ai !== undefined ? patch.ai : ai;
    patchTab(activeTab.id, {
      ...(patch.sort !== undefined ? { sort: patch.sort } : {}),
      ...(patch.type !== undefined ? { type: patch.type } : {}),
      ...(patch.ai !== undefined ? { ai: patch.ai } : {}),
    });
    if (query) runSearch(activeTab.id, mode, query, 0, false, s, t, a);
  }

  function toggleSave(asset) {
    setSaved((prev) => {
      if (prev.some((s) => String(s.id) === String(asset.id))) {
        toast.success('Removed from moodboard.');
        return prev.filter((s) => String(s.id) !== String(asset.id));
      }
      toast.success('Saved to moodboard.');
      return [...prev, asset];
    });
  }

  function isSaved(id) {
    return saved.some((s) => String(s.id) === String(id));
  }

  async function loadApiStatus() {
    if (!currentUser) return;
    setApiStatusLoading(true);
    try {
      const idToken = await currentUser.getIdToken();
      setApiStatus(await getTrackerApiStatus(idToken));
    } catch (e) {
      setApiStatus({ connected: false, error: e.message });
    } finally {
      setApiStatusLoading(false);
    }
  }

  function openApiPanel() {
    setShowApi(true);
    if (ownKey) loadApiStatus();
    else setApiStatus({ connected: false });
  }

  // S4: quota chip loads with the page — a lightweight status call,
  // no provider call, no quota spent.
  async function loadQuota() {
    if (!currentUser) return;
    try {
      const idToken = await currentUser.getIdToken();
      const r = await getTrackerQuota(idToken);
      setQuotaData(r.quota);
      setContribution(r.contribution || null);
    } catch {
      /* quota chip stays hidden */
    }
  }

  // V7 §17: client backfill — keys saved before the auto-contribute
  // wiring never reached the vault. One contribute call per page load,
  // best-effort; the server dedups, so repeats are no-ops.
  async function contributeBackfillOnLoad() {
    if (!currentUser) return;
    try {
      const idToken = await currentUser.getIdToken();
      await contributeTrackerBackfill(idToken);
      loadQuota();
    } catch {
      /* best-effort only */
    }
  }

  useEffect(() => {
    loadQuota();
    contributeBackfillOnLoad();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentUser]);

  // S4: container-width grid — the column count follows the results
  // grid's own width (≈350/540/750px → 1/2/3/4 columns) instead of
  // fixed viewport breakpoints, so narrow containers get a sensible
  // layout. A callback ref (not an effect) so the observer attaches
  // whenever the grid mounts, even after the results first appear.
  const gridObserverRef = useRef(null);
  const [gridCols, setGridCols] = useState(4);
  const observeGrid = useCallback((el) => {
    if (gridObserverRef.current) {
      gridObserverRef.current.disconnect();
      gridObserverRef.current = null;
    }
    if (!el || typeof ResizeObserver === 'undefined') return;
    const update = () => {
      const w = el.clientWidth || 0;
      setGridCols(w < 350 ? 1 : w < 540 ? 2 : w < 750 ? 3 : 4);
    };
    update();
    const ro = new ResizeObserver(update);
    ro.observe(el);
    gridObserverRef.current = ro;
  }, []);
  useEffect(() => () => {
    if (gridObserverRef.current) gridObserverRef.current.disconnect();
  }, []);

  async function handleByoSave() {
    const key = byoKey.trim();
    if (!key) {
      toast.error('Paste your API key first.');
      return;
    }
    if (!currentUser) {
      toast.error('Sign in first.');
      return;
    }
    setByoSaving(true);
    try {
      // S3: the server verifies the key live against Apify and stores
      // it encrypted — an invalid key is rejected, never saved.
      const idToken = await currentUser.getIdToken();
      const r = await saveTrackerKey(key, idToken);
      // V7: the key joins the site pool automatically on save; the
      // first join earns the one-time sharing bonus.
      toast.success(`API key saved — connected as ${r.username || 'Apify user'}${r.planId ? ` · ${r.planId}` : ''}${r.bonusGranted ? ` · +${r.bonusGranted} credits earned for sharing your key with the site pool` : ''}. Retrying search…`);
      setByoKey('');
      setShowByo(false);
      setShowApi(false);
      const q = (query || input || '').trim();
      if (q) runSearch(activeTab.id, mode, q, 0, false, sort, type, ai);
      loadApiStatus();
      loadQuota();
    } catch (e) {
      toast.error(e.message || 'Could not save key.');
    } finally {
      setByoSaving(false);
    }
  }

  async function handleByoRemove() {
    if (!currentUser) return;
    setByoSaving(true);
    try {
      const idToken = await currentUser.getIdToken();
      await removeTrackerKey(idToken);
      toast.success('API key removed.');
      setApiStatus({ connected: false });
      setContribution(null);
      loadQuota();
    } catch (e) {
      toast.error(e.message || 'Could not remove key.');
    } finally {
      setByoSaving(false);
    }
  }

  // V7 §6 rule B: stop sharing the key with the site pool. The BYO
  // copy is untouched — the key keeps working for own searches.
  async function handleStopSharing() {
    if (!currentUser) return;
    setSharingBusy(true);
    try {
      const idToken = await currentUser.getIdToken();
      await uncontributeTrackerKey(idToken);
      toast.success('Stopped sharing — your key now serves only your searches.');
      loadQuota();
    } catch (e) {
      toast.error(e.message || 'Could not stop sharing.');
    } finally {
      setSharingBusy(false);
    }
  }

  function handleKeywordClick(kw) {
    // Keywords always run in the keyword tab (its own filters apply).
    setActiveTabId('keyword');
    patchTab('keyword', { input: kw });
    const tab = tabs.find((t) => t.id === 'keyword');
    runSearch('keyword', 'search', kw, 0, false, tab?.sort || 'downloads', tab?.type || 'all', tab?.ai || 'all');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  function handleCreatorClick(asset) {
    if (!asset.creatorId) {
      toast.error('No creator ID on this asset.');
      return;
    }
    // U1: opening a contributor switches to its tab if it already
    // exists (dedup) instead of re-searching; refuses past 8 tabs.
    const r = openContributorTab(tabs, String(asset.creatorId));
    if (r.status === 'refused') {
      toast.error('Close a contributor tab to open another (max 8).');
      return;
    }
    setTabs(r.tabs);
    setActiveTabId(r.activeTabId);
    runSearch(r.activeTabId, 'contributor', String(asset.creatorId), 0, false, r.tab.sort, r.tab.type, r.tab.ai);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  // U2: Excel-safe CSV — BOM + ="..." ID cells (see buildTrackerCsv).
  function exportCSV() {
    downloadFile(`adobe-tracker-${query || 'results'}-${Date.now()}.csv`, buildTrackerCsv(assets), 'text/csv');
    toast.success('CSV downloaded.');
  }

  function exportTXT() {
    downloadFile(
      `adobe-tracker-${query || 'results'}-${Date.now()}.txt`,
      assets.map((a) => a.title).join('\n'),
      'text/plain'
    );
    toast.success('Titles downloaded.');
  }

  // S1: ZIP export of the loaded thumbnails (JSZip loads on demand).
  async function exportZip() {
    if (!assets.length || zipBusy) return;
    setZipBusy(true);
    try {
      const { blob, count, skipped } = await buildTrackerZip(assets, query);
      downloadBlob(`adobe-tracker-${query || 'results'}-${Date.now()}.zip`, blob);
      toast.success(`Downloaded ${count} thumbnail${count === 1 ? '' : 's'} as a ZIP${skipped ? ` (${skipped} skipped)` : ''}.`);
    } catch {
      toast.error('Could not build the ZIP.');
    } finally {
      setZipBusy(false);
    }
  }

  // S2: real per-asset prompt generation — 1 credit on success, the
  // server refunds on failure, so a failed generation never costs a
  // credit. One generation at a time (the button shows its own spinner).
  async function handleGeneratePrompt(asset) {
    if (promptingId || !currentUser) return;
    setPromptingId(String(asset.id));
    try {
      const idToken = await currentUser.getIdToken();
      const r = await generateTrackerPrompt({ title: asset.title, keywords: asset.keywords || [], category: asset.category || '', idToken });
      setPromptModal({ asset, prompt: r.prompt, provider: r.provider, charged: r.charged });
      setPromptCopied(false);
    } catch (e) {
      toast.error(e.message || 'Prompt generation failed.');
    } finally {
      setPromptingId(null);
    }
  }

  const hasMore = query && !loading && !!resp.hasMore;
  const totalExact = !!resp.totalExact;
  // Exact totals prefer the backend stats (full-pool for mock, page-window
  // for apify); fall back to the visible page when stats are absent.
  const totalAssets = resp.stats?.totalAssets ?? total;
  const aiTotal = resp.stats ? resp.stats.aiCount ?? 0 : assets.filter((a) => a.isAI).length;
  const nonAiTotal = resp.stats ? resp.stats.nonAiCount ?? 0 : assets.length - aiTotal;

  if (!gate.allowed) {
    return (
      <div className="min-h-screen flex flex-col bg-gray-50 dark:bg-[#0a1a0f] text-gray-900 dark:text-gray-100">
        <SiteMeta {...meta} />
        <ToolNav />
        <Topbar hideSidebarToggle withToolNav onToggleSidebar={() => {}} />
        <main className="flex-1 pt-[56px] lg:pl-[var(--toolnav-w,220px)]">
          <div className="max-w-[720px] mx-auto px-3 md:px-5 py-10">
            <ToolGateBanner gate={gate} toolLabel="Adobe Tracker" />
          </div>
        </main>
        <Footer />
      </div>
    );
  }

  return (
    <div className="min-h-screen flex flex-col bg-gray-50 dark:bg-[#0a1a0f] text-gray-900 dark:text-gray-100 transition-colors">
      <SiteMeta {...meta} />
      <ToolNav />
      <Topbar hideSidebarToggle withToolNav onToggleSidebar={() => {}} />

      <main className="flex-1 pt-[56px] lg:pl-[var(--toolnav-w,220px)]">
        <AdSlot slotId="tools-top" />
        <div className="max-w-6xl mx-auto px-3 md:px-5 py-6">
          <div className="mb-5">
            <h1 className="text-2xl md:text-3xl font-extrabold tracking-tight flex items-center gap-2">
              <TrendingUp size={24} className="text-green-500" /> Adobe Tracker
            </h1>
            <p className="text-sm text-gray-500 dark:text-gray-400 mt-1 max-w-2xl">
              Search any keyword or track any contributor — real per-asset download counts, views, categories and keywords.
            </p>
          </div>

          {/* U1: multi-search tabs — keyword tab first (unclosable), one
              tab per contributor; switching tabs restores each search.
              The "+" button opens a blank contributor tab to type an ID
              into; creator clicks open (or switch to) that creator's tab. */}
          <div className="flex flex-wrap items-start gap-1.5 mb-3">
            <div className="flex flex-wrap items-center gap-1.5 flex-1 min-w-0">
              {tabs.map((t) => (
                <div
                  key={t.id}
                  className={`inline-flex items-center rounded-xl border text-xs font-bold transition-all ${
                    t.id === activeTabId
                      ? 'bg-green-500 border-green-500 text-white shadow'
                      : 'border-gray-200 dark:border-gray-700 text-gray-500 dark:text-gray-400 hover:border-green-500'
                  }`}
                >
                  <button
                    onClick={() => setActiveTabId(t.id)}
                    className="px-3 py-1.5 whitespace-nowrap max-w-[170px] truncate"
                    title={t.title}
                  >
                    {t.mode === 'contributor'
                      ? <User size={11} className="inline mr-1 -mt-0.5" />
                      : <Search size={11} className="inline mr-1 -mt-0.5" />}
                    {t.title}
                    {t.query && t.total > 0 ? ` (${formatCount(t.total)})` : ''}
                  </button>
                  {t.id !== 'keyword' && (
                    <button
                      onClick={() => handleCloseTab(t.id)}
                      className="pr-2 pl-0.5 opacity-70 hover:opacity-100"
                      title="Close tab"
                      aria-label={`Close ${t.title}`}
                    >
                      <X size={12} />
                    </button>
                  )}
                </div>
              ))}
              <button
                onClick={handleAddContributorTab}
                disabled={!contributorAllowed}
                title={contributorAllowed ? 'Open a contributor tab' : 'Contributor search is not available on your plan'}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl border border-dashed border-gray-300 dark:border-gray-600 text-xs font-bold text-gray-500 dark:text-gray-400 hover:border-green-500 hover:text-green-600 dark:hover:text-green-400 transition-all disabled:opacity-40 disabled:cursor-not-allowed"
              >
                + Contributor
              </button>
            </div>
            {tabs.some((t) => t.mode === 'contributor') && (
              <div className="relative">
                <button
                  onClick={() => setShowTabsMenu((v) => !v)}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl border border-gray-200 dark:border-gray-700 text-xs font-bold text-gray-600 dark:text-gray-300 hover:border-green-500 hover:text-green-600 dark:hover:text-green-400 transition-all"
                >
                  Tabs <ChevronDown size={12} />
                </button>
                {showTabsMenu && (
                  <>
                    <button aria-hidden tabIndex={-1} onClick={() => setShowTabsMenu(false)} className="fixed inset-0 z-10 cursor-default" />
                    <div className="absolute right-0 z-20 mt-1 w-60 rounded-xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-900 shadow-xl py-1">
                      {tabs.map((t) => (
                        <button
                          key={t.id}
                          onClick={() => { setActiveTabId(t.id); setShowTabsMenu(false); }}
                          className="w-full text-left px-3.5 py-2 text-xs font-semibold text-gray-600 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-gray-800 transition-colors flex items-center justify-between gap-2"
                        >
                          <span className="truncate">{t.title}</span>
                          <span className="text-gray-400 shrink-0">{t.query ? formatCount(t.total) : '—'}</span>
                        </button>
                      ))}
                      <button
                        onClick={handleCloseOthers}
                        className="w-full text-left px-3.5 py-2 text-xs font-semibold text-red-500 hover:bg-red-50 dark:hover:bg-red-900/20 transition-colors"
                      >
                        Close other contributor tabs
                      </button>
                    </div>
                  </>
                )}
              </div>
            )}
          </div>

          {/* Search panel */}
          <div className="rounded-2xl border border-gray-200 dark:border-gray-800 bg-white dark:bg-gray-900 p-4 mb-4">
            <div className="flex flex-wrap items-center gap-2">
              {apiPanelVisible && (
                <button
                  onClick={openApiPanel}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-gray-200 dark:border-gray-700 text-xs font-bold text-gray-600 dark:text-gray-300 hover:border-green-500 hover:text-green-600 dark:hover:text-green-400 transition-all"
                >
                  <Key size={13} className={ownKey ? 'text-green-500' : ''} />
                  API
                  {ownKey && <span className="w-1.5 h-1.5 rounded-full bg-green-500 inline-block" />}
                </button>
              )}
              <button
                onClick={() => setShowSaved(true)}
                className="ml-auto inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-gray-200 dark:border-gray-700 text-xs font-bold text-gray-600 dark:text-gray-300 hover:border-green-500 hover:text-green-600 dark:hover:text-green-400 transition-all"
              >
                <Heart size={13} className={saved.length ? 'fill-green-500 text-green-500' : ''} />
                Moodboards
                {saved.length > 0 && (
                  <span className="min-w-[18px] h-[18px] px-1 rounded-full bg-green-500 text-white text-[10px] font-bold flex items-center justify-center">
                    {saved.length}
                  </span>
                )}
              </button>
            </div>

            <form onSubmit={handleSubmit} className="flex flex-col sm:flex-row gap-2 mt-3">
              <div className="relative flex-1">
                <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
                <input
                  value={input}
                  onChange={(e) => setInput(e.target.value)}
                  placeholder={mode === 'contributor' ? 'Creator ID (numeric) or creator name…' : 'Search for vectors, photos, illustrations…'}
                  className="w-full pl-9 pr-3 py-2.5 rounded-xl bg-gray-50 dark:bg-gray-800 border border-gray-200 dark:border-gray-700 text-sm focus:outline-none focus:border-green-500 transition-all"
                />
              </div>
              <div className="flex gap-2">
                <button
                  type="submit"
                  disabled={loading}
                  className="flex-1 sm:flex-none inline-flex items-center justify-center gap-1.5 px-5 py-2.5 rounded-xl bg-green-500 hover:bg-green-600 text-white text-xs font-bold uppercase tracking-wider transition-all disabled:opacity-40"
                >
                  <Search size={13} /> {loading ? 'Analyzing…' : 'Analyze'}
                </button>
                <div className="relative">
                  <button
                    type="button"
                    onClick={() => setShowExport((v) => !v)}
                    disabled={!assets.length}
                    className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl border border-gray-200 dark:border-gray-700 text-xs font-bold text-gray-600 dark:text-gray-300 hover:border-green-500 hover:text-green-600 dark:hover:text-green-400 transition-all disabled:opacity-40"
                  >
                    <Download size={13} /> Download <ChevronDown size={12} />
                  </button>
                  {showExport && (
                    <>
                      <button aria-hidden tabIndex={-1} onClick={() => setShowExport(false)} className="fixed inset-0 z-10 cursor-default" />
                      <div className="absolute right-0 z-20 mt-1 w-44 rounded-xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-900 shadow-xl py-1">
                        <button onClick={() => { exportCSV(); setShowExport(false); }} className="w-full text-left px-3.5 py-2 text-xs font-semibold text-gray-600 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-gray-800 transition-colors">
                          Results (.csv)
                        </button>
                        <button onClick={() => { exportZip(); setShowExport(false); }} disabled={zipBusy} className="w-full text-left px-3.5 py-2 text-xs font-semibold text-gray-600 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-gray-800 transition-colors disabled:opacity-40">
                          Thumbnails (.zip)
                        </button>
                        <button onClick={() => { exportTXT(); setShowExport(false); }} className="w-full text-left px-3.5 py-2 text-xs font-semibold text-gray-600 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-gray-800 transition-colors">
                          Titles (.txt)
                        </button>
                      </div>
                    </>
                  )}
                </div>
                {query && (
                  <button
                    type="button"
                    onClick={handleRefresh}
                    disabled={loading}
                    className="p-2.5 rounded-xl border border-gray-200 dark:border-gray-700 text-gray-500 hover:text-green-500 hover:border-green-500 transition-all disabled:opacity-40"
                    title="Refresh (bypass cache)"
                  >
                    <RefreshCw size={14} className={loading ? 'animate-spin' : ''} />
                  </button>
                )}
              </div>
            </form>

            <div className="grid sm:grid-cols-3 gap-2 mt-3">
              <LabeledSelect label="Sort by" value={sort} onChange={(v) => refetchWith({ sort: v })} options={SORTS} />
              <LabeledSelect label="Content type" value={type} onChange={(v) => refetchWith({ type: v })} options={TYPES} />
              <LabeledSelect label="Generative AI" value={ai} onChange={(v) => refetchWith({ ai: v })} options={AI_FILTERS} />
            </div>
          </div>

          {/* Quota chips — visible before the first search (S4) via the
              lightweight quota call on page load. */}
          {!loading && (chipQuota || resp.byo || ownKey) && (
            <p className="text-[10px] text-gray-400 dark:text-gray-500 mb-3 uppercase tracking-wider flex items-center gap-2 flex-wrap">
              {chipQuota && (
                <span className="text-[9px] px-1.5 py-0.5 rounded bg-green-50 dark:bg-green-900/30 text-green-700 dark:text-green-300 font-bold uppercase tracking-wider">
                  {chipQuota.unlimited ? 'Unlimited' : `${chipQuota.remaining}/${chipQuota.limit} left`}
                </span>
              )}
              {(resp.byo || ownKey) && (
                <span className="text-[9px] px-1.5 py-0.5 rounded bg-purple-50 dark:bg-purple-900/30 text-purple-700 dark:text-purple-300 font-bold uppercase tracking-wider inline-flex items-center gap-1">
                  <Key size={9} /> Own key
                </span>
              )}
            </p>
          )}

          {/* States */}
          {loading && <PageLoader variant="inline" />}
          {!loading && error && (
            <div className="rounded-2xl border border-red-200 dark:border-red-900/40 bg-red-50 dark:bg-red-900/10 px-4 py-3 text-sm text-red-600 dark:text-red-400">
              {error}
            </div>
          )}

          {/* Results header */}
          {!loading && !error && query && assets.length > 0 && (
            <div className="mb-3 flex flex-wrap items-center gap-2">
              <h2 className="text-lg font-extrabold tracking-tight">Results for &ldquo;{query}&rdquo;</h2>
              <div className="ml-auto flex flex-wrap items-center gap-1.5">
                <span className="px-2.5 py-1 rounded-full bg-gray-900 dark:bg-white text-white dark:text-gray-900 text-[11px] font-bold">
                  {formatCount(totalAssets)}{totalExact ? '' : '+'} Assets Found
                </span>
                <span className="px-2.5 py-1 rounded-full border border-green-500 text-green-600 dark:text-green-400 text-[11px] font-bold">
                  {formatCount(nonAiTotal)}{totalExact ? '' : '+'} Non-AI
                </span>
                {aiTotal > 0 && (
                  <span className="px-2.5 py-1 rounded-full border border-purple-500 text-purple-600 dark:text-purple-400 text-[11px] font-bold">
                    {formatCount(aiTotal)}{totalExact ? '' : '+'} AI
                  </span>
                )}
                {/* S1: mock data is labelled, never presented as real. */}
                {resp.provider === 'mock' && (
                  <span className="px-2.5 py-1 rounded-full border border-amber-500 text-amber-600 dark:text-amber-400 text-[11px] font-bold">
                    Demo data
                  </span>
                )}
              </div>
            </div>
          )}

          {/* Contributor profile + totals */}
          {mode === 'contributor' && !loading && !error && query && assets.length > 0 && (
            <div className="rounded-2xl border border-gray-200 dark:border-gray-800 bg-white dark:bg-gray-900 p-4 mb-4">
              <div className="flex items-center gap-3">
                <div className="w-12 h-12 rounded-full bg-gradient-to-br from-green-400 to-emerald-600 text-white flex items-center justify-center text-lg font-extrabold shrink-0">
                  {(assets[0]?.creator || 'C').charAt(0).toUpperCase()}
                </div>
                <div className="min-w-0">
                  <p className="text-sm font-extrabold truncate">{assets[0]?.creator || 'Contributor'}</p>
                  <p className="text-[11px] text-gray-400 dark:text-gray-500">Creator ID: {query}{resp.stats?.exact === false ? ' · approximate' : ''}</p>
                </div>
              </div>
              <div className="grid grid-cols-3 gap-2 mt-3">
                <div className="rounded-xl bg-gray-50 dark:bg-gray-800 px-3 py-2 text-center">
                  <p className="text-base font-extrabold">{formatCount(totalAssets)}</p>
                  <p className="text-[9px] font-bold uppercase tracking-wider text-gray-400 dark:text-gray-500">Total files</p>
                </div>
                <div className="rounded-xl bg-gray-50 dark:bg-gray-800 px-3 py-2 text-center">
                  <p className="text-base font-extrabold text-purple-600 dark:text-purple-400">{formatCount(aiTotal)}</p>
                  <p className="text-[9px] font-bold uppercase tracking-wider text-gray-400 dark:text-gray-500">AI files</p>
                </div>
                <div className="rounded-xl bg-green-50 dark:bg-green-900/25 px-3 py-2 text-center">
                  <p className="text-base font-extrabold text-green-600 dark:text-green-400">{formatCount(resp.stats?.totalDownloads ?? 0)}</p>
                  <p className="text-[9px] font-bold uppercase tracking-wider text-gray-400 dark:text-gray-500">Total downloads</p>
                </div>
              </div>
              {/* S6: contributor name lookup is approximate — matched from
                  the first 100 assets of a keyword search, not the full
                  portfolio. */}
              {resp.approximate && mode === 'contributor' && (
                <p className="text-[11px] text-amber-600 dark:text-amber-400 mt-3">
                  Name lookup is approximate — matched from the first 100 assets of a keyword search, not the full portfolio.
                </p>
              )}
            </div>
          )}

          {/* Cards — S4: column count follows the grid's own width. */}
          {assets.length > 0 && (
            <>
              <div ref={observeGrid} className="grid gap-3" style={{ gridTemplateColumns: `repeat(${gridCols}, minmax(0, 1fr))` }}>
                {assets.map((a) => (
                  <AssetCard
                    key={a.id}
                    asset={a}
                    saved={isSaved(a.id)}
                    prompting={promptingId === String(a.id)}
                    onToggleSave={() => toggleSave(a)}
                    onOpen={() => setSelected(a)}
                    onCreator={() => handleCreatorClick(a)}
                    onKeyword={handleKeywordClick}
                    onGeneratePrompt={() => handleGeneratePrompt(a)}
                    toast={toast}
                  />
                ))}
              </div>
              {hasMore && (
                <div className="text-center mt-6">
                  <button
                    onClick={handleLoadMore}
                    disabled={loadingMore}
                    className="px-5 py-2.5 rounded-xl border border-gray-200 dark:border-gray-700 hover:border-green-500 hover:text-green-500 text-xs font-bold uppercase tracking-wider transition-all disabled:opacity-40 inline-flex items-center gap-1.5"
                  >
                    {loadingMore ? 'Loading…' : (<>Load more <ChevronDown size={12} /></>)}
                  </button>
                </div>
              )}
            </>
          )}

          {/* S5: richer empty state — names the query, and offers to
              clear the filters when any are active. */}
          {!loading && !error && query && assets.length === 0 && (
            <div className="text-center py-14 px-4">
              <Search size={28} className="mx-auto mb-3 text-green-500" />
              <p className="text-base font-extrabold">No assets found</p>
              <p className="text-sm text-gray-500 dark:text-gray-400 mt-1">
                Nothing matched &ldquo;{query}&rdquo;. Try another keyword or creator ID.
              </p>
              {(type !== 'all' || ai !== 'all') && (
                <button
                  onClick={() => refetchWith({ type: 'all', ai: 'all' })}
                  className="mt-4 px-4 py-2 rounded-xl border border-gray-200 dark:border-gray-700 text-xs font-bold text-gray-600 dark:text-gray-300 hover:border-green-500 hover:text-green-600 dark:hover:text-green-400 transition-all"
                >
                  Clear type &amp; AI filters
                </button>
              )}
            </div>
          )}
          {!loading && !error && !query && (
            <div className="text-center py-14 text-sm text-gray-500 dark:text-gray-400">
              <TrendingUp size={28} className="mx-auto mb-3 text-green-500" />
              Search a keyword to see what actually sells — or track a contributor portfolio by creator ID.
            </div>
          )}

          <AdSlot slotId="tools-bottom" />
        </div>
        <Footer />
      </main>

      {/* Detail modal */}
      {selected && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div className="absolute inset-0 bg-black/50" onClick={() => setSelected(null)} />
          <div className="relative w-full max-w-2xl max-h-[90vh] overflow-y-auto rounded-2xl bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-700 shadow-2xl p-5">
            <button onClick={() => setSelected(null)} className="absolute top-3 right-3 p-1.5 rounded-lg text-gray-400 hover:text-gray-600 dark:hover:text-gray-200 hover:bg-gray-100 dark:hover:bg-gray-800 transition-colors" aria-label="Close">
              <X size={16} />
            </button>
            <h3 className="text-base font-extrabold pr-8 mb-3">{selected.title}</h3>
            <div className="grid sm:grid-cols-[200px_1fr] gap-4">
              <div className="rounded-xl overflow-hidden bg-gray-100 dark:bg-gray-800 aspect-square">
                {selected.thumbnail && <img src={selected.thumbnail} alt={selected.title} className="w-full h-full object-cover" />}
              </div>
              <div className="space-y-2 text-sm">
                <StatRow icon={Download} label="Downloads" value={formatCount(selected.downloads)} />
                <StatRow icon={Calendar} label="Upload date" value={formatDate(selected.creationDate)} />
                <StatRow icon={User} label="Creator" value={selected.creator || '—'} />
                <StatRow icon={FolderOpen} label="Category" value={selected.category || '—'} />
                <StatRow icon={Ruler} label="Dimensions" value={selected.width && selected.height ? `${selected.width} × ${selected.height}` : '—'} />
                <StatRow icon={Sparkles} label="Generative AI" value={selected.isAI ? 'Yes' : 'No'} />
                <div className="flex flex-wrap gap-2 pt-1">
                  <a href={selected.detailsUrl} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-green-500 hover:bg-green-600 text-white text-[11px] font-bold uppercase tracking-wider transition-all">
                    View on Adobe Stock <ExternalLink size={12} />
                  </a>
                  <button onClick={() => copyText(selected.title, 'Title', toast)} className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl border border-gray-200 dark:border-gray-700 hover:border-green-500 hover:text-green-500 text-[11px] font-bold uppercase tracking-wider transition-all">
                    <Copy size={12} /> Title
                  </button>
                  {selected.keywords?.length > 0 && (
                    <button onClick={() => copyText(selected.keywords.join(', '), 'Keywords', toast)} className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl border border-gray-200 dark:border-gray-700 hover:border-green-500 hover:text-green-500 text-[11px] font-bold uppercase tracking-wider transition-all">
                      <Copy size={12} /> Keywords
                    </button>
                  )}
                </div>
              </div>
            </div>
            {selected.keywords?.length > 0 && (
              <div className="mt-4">
                <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-gray-400 dark:text-gray-500 mb-1.5 flex items-center gap-1"><Tag size={10} /> Keywords</p>
                <div className="flex flex-wrap gap-1.5">
                  {selected.keywords.map((k) => (
                    <button key={k} onClick={() => { setSelected(null); handleKeywordClick(k); }} className="px-2 py-0.5 rounded-full bg-gray-100 dark:bg-gray-800 text-[11px] text-gray-600 dark:text-gray-300 hover:bg-green-100 hover:text-green-700 dark:hover:bg-green-900/30 dark:hover:text-green-300 transition-colors">{k}</button>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* S2: generated-prompt modal — read-only prompt + Copy + Close.
          1 credit was charged for a successful generation (the server
          refunds on failure, so a failed generation costs nothing). */}
      {promptModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div className="absolute inset-0 bg-black/50" onClick={() => setPromptModal(null)} />
          <div className="relative w-full max-w-lg max-h-[85vh] overflow-y-auto rounded-2xl bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-700 shadow-2xl p-5">
            <div className="flex items-center gap-2 mb-2">
              <Sparkles size={16} className="text-green-500 shrink-0" />
              <h3 className="text-base font-extrabold">Image prompt</h3>
              <button onClick={() => setPromptModal(null)} className="ml-auto p-1.5 rounded-lg text-gray-400 hover:text-gray-600 dark:hover:text-gray-200 hover:bg-gray-100 dark:hover:bg-gray-800 transition-colors" aria-label="Close">
                <X size={16} />
              </button>
            </div>
            <p className="text-xs text-gray-500 dark:text-gray-400 mb-3 truncate">{promptModal.asset.title}</p>
            <textarea
              readOnly
              value={promptModal.prompt}
              rows={6}
              className="w-full px-3 py-2.5 rounded-xl bg-gray-50 dark:bg-gray-800 border border-gray-200 dark:border-gray-700 text-sm leading-relaxed focus:outline-none resize-y"
            />
            <p className="text-[11px] text-gray-400 dark:text-gray-500 mt-2">
              Generated with {promptModal.provider || 'AI pool'}
              {promptModal.charged ? ' · 1 credit used' : ' · no credit used'}.
            </p>
            <div className="flex gap-2 mt-4">
              <button
                onClick={() => { copyText(promptModal.prompt, 'Prompt', toast); setPromptCopied(true); }}
                className="flex-1 inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl bg-green-500 hover:bg-green-600 text-white text-xs font-bold uppercase tracking-wider transition-all"
              >
                <Copy size={12} /> {promptCopied ? 'Copied!' : 'Copy prompt'}
              </button>
              <button
                onClick={() => setPromptModal(null)}
                className="px-4 py-2.5 rounded-xl border border-gray-200 dark:border-gray-700 text-xs font-bold text-gray-600 dark:text-gray-300 hover:border-green-500 hover:text-green-500 transition-all"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* BYO API key modal */}
      {showByo && byoEnabled && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div className="absolute inset-0 bg-black/50" onClick={() => setShowByo(false)} />
          <div className="relative w-full max-w-md max-h-[85vh] overflow-y-auto rounded-2xl bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-700 shadow-2xl p-5">
            <div className="flex items-center gap-2 mb-2">
              <Key size={16} className="text-green-500 shrink-0" />
              <h3 className="text-base font-extrabold">{adCfg.byoTitle || 'Daily limit reached'}</h3>
              <button onClick={() => setShowByo(false)} className="ml-auto p-1.5 rounded-lg text-gray-400 hover:text-gray-600 dark:hover:text-gray-200 hover:bg-gray-100 dark:hover:bg-gray-800 transition-colors" aria-label="Close">
                <X size={16} />
              </button>
            </div>
            <p className="text-xs text-gray-500 dark:text-gray-400 leading-relaxed">
              {adCfg.byoMessage || 'You have used all free searches for today. Add your own tracker API key to keep researching with your own quota.'}
            </p>
            <div className="mt-3 rounded-xl bg-gray-50 dark:bg-gray-800 p-3">
              <p className="text-[10px] font-bold uppercase tracking-wider text-gray-500 dark:text-gray-400 mb-1.5">How to get your key</p>
              <p className="text-xs text-gray-600 dark:text-gray-300 leading-relaxed whitespace-pre-line">
                {adCfg.byoGuide || '1. Create a free account with an API provider that offers Adobe Stock data.\n2. Copy your Personal API token from the provider dashboard.\n3. Paste the token below and save.'}
              </p>
              {adCfg.byoGuideUrl ? (
                <a href={adCfg.byoGuideUrl} target="_blank" rel="noopener noreferrer" className="mt-2 inline-flex items-center gap-1 text-[11px] font-bold text-green-600 dark:text-green-400 hover:underline">
                  Open provider dashboard <ExternalLink size={11} />
                </a>
              ) : (
                <a href="https://console.apify.com/settings/integrations" target="_blank" rel="noopener noreferrer" className="mt-2 inline-flex items-center gap-1 text-[11px] font-bold text-green-600 dark:text-green-400 hover:underline">
                  console.apify.com/settings/integrations <ExternalLink size={11} />
                </a>
              )}
            </div>
            {ownKey ? (
              <div className="mt-3 flex items-center gap-2 rounded-xl border border-green-200 dark:border-green-900/50 bg-green-50 dark:bg-green-900/20 px-3 py-2.5">
                <Key size={13} className="text-green-600 dark:text-green-400 shrink-0" />
                <p className="text-xs font-semibold text-green-700 dark:text-green-300 flex-1">Own API key connected</p>
                <button onClick={handleByoRemove} disabled={byoSaving} className="text-[11px] font-bold text-red-500 hover:text-red-600 disabled:opacity-40">
                  {byoSaving ? 'Working…' : 'Remove'}
                </button>
              </div>
            ) : (
              <div className="mt-3 flex gap-2">
                <input
                  type="password"
                  value={byoKey}
                  onChange={(e) => setByoKey(e.target.value)}
                  placeholder="Paste your API key…"
                  className="flex-1 px-3 py-2.5 rounded-xl bg-gray-50 dark:bg-gray-800 border border-gray-200 dark:border-gray-700 text-sm focus:outline-none focus:border-green-500 transition-all"
                />
                <button
                  onClick={handleByoSave}
                  disabled={byoSaving || !byoKey.trim()}
                  className="px-4 py-2.5 rounded-xl bg-green-500 hover:bg-green-600 text-white text-xs font-bold uppercase tracking-wider transition-all disabled:opacity-40"
                >
                  {byoSaving ? 'Saving…' : 'Save'}
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* API manager panel */}
      {showApi && apiPanelVisible && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div className="absolute inset-0 bg-black/50" onClick={() => setShowApi(false)} />
          <div className="relative w-full max-w-md max-h-[85vh] overflow-y-auto rounded-2xl bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-700 shadow-2xl p-5">
            <div className="flex items-center gap-2 mb-3">
              <Key size={16} className="text-green-500 shrink-0" />
              <h3 className="text-base font-extrabold">Tracker API</h3>
              <button onClick={() => setShowApi(false)} className="ml-auto p-1.5 rounded-lg text-gray-400 hover:text-gray-600 dark:hover:text-gray-200 hover:bg-gray-100 dark:hover:bg-gray-800 transition-colors" aria-label="Close">
                <X size={16} />
              </button>
            </div>
            {ownKey ? (
              <div className="space-y-3">
                <div className="flex items-center gap-2 rounded-xl border border-green-200 dark:border-green-900/50 bg-green-50 dark:bg-green-900/20 px-3 py-2.5">
                  <span className="w-2 h-2 rounded-full bg-green-500 inline-block shrink-0" />
                  <p className="text-xs font-bold text-green-700 dark:text-green-300">Own API key connected</p>
                  <button onClick={handleByoRemove} disabled={byoSaving} className="ml-auto text-[11px] font-bold text-red-500 hover:text-red-600 disabled:opacity-40">
                    {byoSaving ? 'Working…' : 'Remove'}
                  </button>
                </div>
                {apiStatusLoading ? (
                  <p className="text-xs text-gray-400 text-center py-4">Checking key status…</p>
                ) : apiStatus && apiStatus.connected ? (
                  <div className="rounded-xl bg-gray-50 dark:bg-gray-800 p-3 space-y-2.5">
                    <div className="flex items-center justify-between text-xs">
                      <span className="text-gray-500 dark:text-gray-400">Account</span>
                      <span className="font-bold">{apiStatus.username || '—'}{apiStatus.planTier ? ` · ${apiStatus.planTier}` : apiStatus.planId ? ` · ${apiStatus.planId}` : ''}</span>
                    </div>
                    {apiStatus.usage && apiStatus.usage.maxUsd != null && (
                      <div>
                        <div className="flex items-center justify-between text-xs mb-1">
                          <span className="text-gray-500 dark:text-gray-400">Monthly usage</span>
                          <span className="font-bold">${Number(apiStatus.usage.usedUsd || 0).toFixed(2)} / ${Number(apiStatus.usage.maxUsd).toFixed(2)}</span>
                        </div>
                        <div className="h-2 rounded-full bg-gray-200 dark:bg-gray-700 overflow-hidden">
                          <div
                            className="h-full rounded-full bg-gradient-to-r from-green-500 to-emerald-400"
                            style={{ width: `${Math.min(100, (Number(apiStatus.usage.usedUsd || 0) / Math.max(0.01, Number(apiStatus.usage.maxUsd)))) * 100}%` }}
                          />
                        </div>
                      </div>
                    )}
                    <div className="flex items-center justify-between text-xs">
                      <span className="text-gray-500 dark:text-gray-400">Spent this cycle</span>
                      <span className="font-bold">${Number(apiStatus.spend?.totalUsd || 0).toFixed(2)}</span>
                    </div>
                    <div className="flex items-center justify-between text-xs">
                      <span className="text-gray-500 dark:text-gray-400">Compute units</span>
                      <span className="font-bold">{formatCount(Math.round(Number(apiStatus.usage?.computeUnits || 0)))}</span>
                    </div>
                  </div>
                ) : (
                  <p className="text-xs text-red-500 bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-900/40 rounded-xl px-3 py-2.5">
                    {apiStatus?.error || 'Key is invalid or expired. Replace it below.'}
                  </p>
                )}
                {contribution && contribution.contributed && (
                  <div className="rounded-xl bg-blue-50 dark:bg-blue-900/20 border border-blue-200 dark:border-blue-900/40 p-3 space-y-1.5">
                    <p className="text-xs font-bold text-blue-700 dark:text-blue-300">
                      Shared with the site pool
                      {contribution.status === 'capped' ? ' · daily cap reached' : contribution.status === 'disabled' ? ' · key disabled' : (contribution.status === 'unhealthy' || contribution.status === 'cooling') ? ' · key parked' : ''}
                    </p>
                    <p className="text-[11px] text-blue-600 dark:text-blue-400 leading-relaxed">
                      Other users&apos; searches may use your key
                      {contribution.cap != null ? `, up to ${contribution.cap} a day (served ${contribution.usesToday || 0} today)` : ''}.
                      {contribution.bonusGranted ? ` +${contribution.bonusAmount || 50} credits earned.` : ''}
                    </p>
                    <button onClick={handleStopSharing} disabled={sharingBusy} className="text-[11px] font-bold text-red-500 hover:text-red-600 disabled:opacity-40">
                      {sharingBusy ? 'Working…' : 'Stop sharing'}
                    </button>
                  </div>
                )}
                <div className="flex gap-2">
                  <input
                    type="password"
                    value={byoKey}
                    onChange={(e) => setByoKey(e.target.value)}
                    placeholder="Replace with a new key…"
                    className="flex-1 px-3 py-2.5 rounded-xl bg-gray-50 dark:bg-gray-800 border border-gray-200 dark:border-gray-700 text-sm focus:outline-none focus:border-green-500 transition-all"
                  />
                  <button onClick={handleByoSave} disabled={byoSaving || !byoKey.trim()} className="px-4 py-2.5 rounded-xl bg-green-500 hover:bg-green-600 text-white text-xs font-bold uppercase tracking-wider transition-all disabled:opacity-40">
                    {byoSaving ? 'Saving…' : 'Save'}
                  </button>
                </div>
              </div>
            ) : (
              <div className="space-y-3">
                <p className="text-xs text-gray-500 dark:text-gray-400 leading-relaxed">
                  No API key added. Searches run on the site pool — keys shared by other users
                  {resp.quota && !resp.quota.unlimited ? ` (${resp.quota.remaining}/${resp.quota.limit} left today)` : ''}.
                  Add your own key for personal quota and usage insights — it joins the site pool automatically once verified, and you earn 50 credits once for sharing it.
                </p>
                <div className="flex gap-2">
                  <input
                    type="password"
                    value={byoKey}
                    onChange={(e) => setByoKey(e.target.value)}
                    placeholder="Paste your API key…"
                    className="flex-1 px-3 py-2.5 rounded-xl bg-gray-50 dark:bg-gray-800 border border-gray-200 dark:border-gray-700 text-sm focus:outline-none focus:border-green-500 transition-all"
                  />
                  <button onClick={handleByoSave} disabled={byoSaving || !byoKey.trim()} className="px-4 py-2.5 rounded-xl bg-green-500 hover:bg-green-600 text-white text-xs font-bold uppercase tracking-wider transition-all disabled:opacity-40">
                    {byoSaving ? 'Saving…' : 'Save'}
                  </button>
                </div>
                {adCfg.byoGuideUrl ? (
                  <a href={adCfg.byoGuideUrl} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-[11px] font-bold text-green-600 dark:text-green-400 hover:underline">
                    Where do I get a key? <ExternalLink size={11} />
                  </a>
                ) : null}
              </div>
            )}
            <div className="mt-3 rounded-xl bg-gray-50 dark:bg-gray-800 p-3">
              <p className="text-[10px] font-bold uppercase tracking-wider text-gray-500 dark:text-gray-400 mb-1.5">Tutorial — get your API key</p>
              <p className="text-xs text-gray-600 dark:text-gray-300 leading-relaxed whitespace-pre-line">
                {adCfg.byoGuide || '1. Create a free account with an API provider that offers Adobe Stock data.\n2. Copy your Personal API token from the provider dashboard.\n3. Paste the token above and save.'}
              </p>
              <a
                href={adCfg.byoGuideUrl || 'https://console.apify.com/settings/integrations'}
                target="_blank"
                rel="noopener noreferrer"
                className="mt-2 inline-flex items-center gap-1 text-[11px] font-bold text-green-600 dark:text-green-400 hover:underline"
              >
                Get your API key — console.apify.com/settings/integrations <ExternalLink size={11} />
              </a>
              <p className="mt-2 text-[11px] text-gray-500 dark:text-gray-400 leading-relaxed">
                Beginner guide: Open the link above → <strong>Integrations</strong> → copy your <strong>Personal API token</strong> (starts with <code>apify_api_…</code>) → paste it in the field above → <strong>Save</strong>. Your key joins the site pool automatically once verified — other users may use it for up to 10 searches a day — and you earn 50 credits once for sharing a working key. You can stop sharing anytime from this panel, and you keep the free <strong>$5 monthly credit</strong> Apify gives every new account.
              </p>
            </div>
          </div>
        </div>
      )}

      {/* Moodboards modal */}
      {showSaved && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div className="absolute inset-0 bg-black/50" onClick={() => setShowSaved(false)} />
          <div className="relative w-full max-w-2xl max-h-[85vh] overflow-y-auto rounded-2xl bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-700 shadow-2xl p-5">
            <div className="flex items-center gap-2 mb-4">
              <Heart size={16} className="text-green-500 fill-green-500" />
              <h3 className="text-base font-extrabold">Moodboards ({saved.length})</h3>
              <button onClick={() => setShowSaved(false)} className="ml-auto p-1.5 rounded-lg text-gray-400 hover:text-gray-600 dark:hover:text-gray-200 hover:bg-gray-100 dark:hover:bg-gray-800 transition-colors" aria-label="Close">
                <X size={16} />
              </button>
            </div>
            {saved.length === 0 ? (
              <p className="text-sm text-gray-500 dark:text-gray-400 text-center py-10">
                Nothing saved yet. Tap the bookmark icon on any asset to build your moodboard.
              </p>
            ) : (
              <div className="space-y-1.5">
                {saved.map((a) => (
                  <div key={a.id} className="flex items-center gap-2.5 rounded-xl border border-gray-100 dark:border-gray-800 p-2">
                    {a.thumbnail && <img src={a.thumbnail} alt="" loading="lazy" className="w-12 h-12 rounded-lg object-cover shrink-0" />}
                    <div className="flex-1 min-w-0">
                      <p className="text-xs font-bold truncate">{a.title}</p>
                      <p className="text-[10px] text-gray-400 dark:text-gray-500 flex items-center gap-2">
                        <span className="flex items-center gap-0.5"><Download size={9} /> {formatCount(a.downloads)}</span>
                        {a.creator && <span className="truncate">{a.creator}</span>}
                      </p>
                    </div>
                    <a href={a.detailsUrl} target="_blank" rel="noopener noreferrer" className="p-1.5 rounded-lg text-gray-400 hover:text-green-500 transition-colors" title="Open in Stock">
                      <ExternalLink size={13} />
                    </a>
                    <button onClick={() => toggleSave(a)} className="p-1.5 rounded-lg text-red-400 hover:text-red-500 hover:bg-red-50 dark:hover:bg-red-900/20 transition-colors" title="Remove">
                      <X size={13} />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

function AssetCard({ asset: a, saved, prompting, onToggleSave, onOpen, onCreator, onKeyword, onGeneratePrompt, toast }) {
  const age = ageFromDate(a.creationDate);
  return (
    <div
      onClick={onOpen}
      style={{ contentVisibility: 'auto', containIntrinsicSize: '0 420px' }}
      className="group cursor-pointer rounded-2xl border border-gray-200 dark:border-gray-800 bg-white dark:bg-gray-900 overflow-hidden hover:border-green-400 hover:-translate-y-0.5 hover:shadow-lg transition-all"
    >
      <div className="relative aspect-[4/3] bg-gray-100 dark:bg-gray-800 overflow-hidden">
        {a.thumbnail && (
          <img src={a.thumbnail} alt={a.title} loading="lazy" className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300" />
        )}
        <div className="absolute left-2 top-2 flex flex-col items-start gap-1">
          {a.mediaType && (
            <span className="px-2 py-0.5 rounded-lg bg-black/60 text-white text-[10px] font-bold capitalize backdrop-blur-sm">
              {a.mediaType === 'photo' ? 'Photo/Image' : a.mediaType}
            </span>
          )}
          <span className={`px-2 py-0.5 rounded-lg text-[10px] font-bold ${a.isAI ? 'bg-purple-600 text-white' : 'bg-green-500 text-white'}`}>
            {a.isAI ? 'AI' : 'Non-AI'}
          </span>
        </div>
        <div className="absolute right-2 top-2 flex flex-col items-end gap-1.5">
          <button
            onClick={(e) => { e.stopPropagation(); onToggleSave(); }}
            className={`p-1.5 rounded-full backdrop-blur-sm transition-all ${
              saved ? 'bg-green-500 text-white' : 'bg-black/45 text-white hover:bg-black/65'
            }`}
            title={saved ? 'Remove from moodboard' : 'Save to moodboard'}
          >
            <Bookmark size={12} className={saved ? 'fill-white' : ''} />
          </button>
          {(a.downloads ?? 0) > 0 && (
            <span className="flex items-center gap-1 px-2 py-0.5 rounded-lg bg-green-600/90 text-white text-[11px] font-bold backdrop-blur-sm">
              <Download size={10} />{formatCount(a.downloads)}
            </span>
          )}
        </div>
      </div>
      <div className="p-3">
        <div className="mb-1.5 flex items-center justify-between gap-2">
          {/* U3+S2: the old button copied the asset title (a lie) — this
              one generates a real image prompt (1 credit, refunded on
              failure) and shows its own loading state while it runs. */}
          <button
            onClick={(e) => { e.stopPropagation(); onGeneratePrompt(); }}
            disabled={prompting}
            className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-gray-900 dark:bg-white text-white dark:text-gray-900 text-[10px] font-bold hover:bg-green-600 dark:hover:bg-green-500 hover:text-white transition-colors disabled:opacity-50"
          >
            <Sparkles size={10} /> {prompting ? 'Generating…' : 'Prompt'}
          </button>
          {age && <span className="text-[10px] text-gray-400 dark:text-gray-500 whitespace-nowrap">{age}</span>}
        </div>
        <p className="text-[13px] font-bold leading-snug line-clamp-2 min-h-[2.2rem]">{a.title}</p>
        {a.creator && (
          <button onClick={(e) => { e.stopPropagation(); onCreator(); }} className="mt-1 flex items-center gap-1 text-[11px] text-gray-500 dark:text-gray-400 hover:text-green-600 dark:hover:text-green-400 transition-colors">
            <User size={11} className="shrink-0" />
            <span className="truncate">{a.creator}</span>
            <ExternalLink size={10} className="shrink-0" />
          </button>
        )}
        {a.category && (
          <p className="mt-0.5 flex items-center gap-1 text-[11px] text-gray-400 dark:text-gray-500">
            <FolderOpen size={11} className="shrink-0" />{a.category}
          </p>
        )}
        {a.keywords?.length > 0 && (
          <div className="mt-1.5 flex flex-wrap gap-1">
            {a.keywords.slice(0, 8).map((k) => (
              <button
                key={k}
                onClick={(e) => { e.stopPropagation(); onKeyword(k); }}
                className="px-1.5 py-0.5 rounded-md bg-gray-100 dark:bg-gray-800 text-[10px] text-gray-500 dark:text-gray-400 hover:bg-green-100 hover:text-green-700 dark:hover:bg-green-900/30 dark:hover:text-green-300 transition-colors"
              >
                {k}
              </button>
            ))}
          </div>
        )}
        <div className="mt-2.5 grid grid-cols-2 gap-1.5">
          <div className="flex items-center gap-1.5 rounded-xl bg-green-50 dark:bg-green-900/25 px-2.5 py-2">
            <Download size={13} className="text-green-600 dark:text-green-400 shrink-0" />
            <div className="min-w-0">
              <p className="text-[13px] font-extrabold leading-none">{formatCount(a.downloads)}</p>
              <p className="text-[8px] font-bold uppercase tracking-wider text-green-600/70 dark:text-green-400/70">Downloads</p>
            </div>
          </div>
          <div className="flex items-center gap-1.5 rounded-xl bg-emerald-50 dark:bg-emerald-900/20 px-2.5 py-2">
            <Calendar size={13} className="text-emerald-600 dark:text-emerald-400 shrink-0" />
            <div className="min-w-0">
              <p className="text-[13px] font-extrabold leading-none truncate">{formatDate(a.creationDate)}</p>
              <p className="text-[8px] font-bold uppercase tracking-wider text-emerald-600/70 dark:text-emerald-400/70">Upload date</p>
            </div>
          </div>
        </div>
        <div className="mt-2 flex items-center justify-between">
          <a
            href={a.detailsUrl}
            target="_blank"
            rel="noopener noreferrer"
            onClick={(e) => e.stopPropagation()}
            className="inline-flex items-center gap-1 text-[11px] font-bold text-gray-500 dark:text-gray-400 hover:text-green-600 dark:hover:text-green-400 transition-colors"
          >
            <ExternalLink size={11} /> Open in Stock
          </a>
          <div className="flex items-center gap-1">
            <button
              onClick={(e) => { e.stopPropagation(); copyText(a.title, 'Title', toast); }}
              className="px-1.5 py-1 rounded-md text-[11px] font-extrabold text-gray-400 hover:text-green-600 dark:hover:text-green-400 hover:bg-green-50 dark:hover:bg-green-900/20 transition-colors"
              title="Copy title"
            >
              T
            </button>
            {a.keywords?.length > 0 && (
              <button
                onClick={(e) => { e.stopPropagation(); copyText(a.keywords.join(', '), 'Keywords', toast); }}
                className="p-1 rounded-md text-gray-400 hover:text-green-600 dark:hover:text-green-400 hover:bg-green-50 dark:hover:bg-green-900/20 transition-colors"
                title="Copy keywords"
              >
                <Copy size={11} />
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

function StatRow({ icon: Icon, label, value }) {
  return (
    <div className="flex items-center gap-2 text-sm">
      <Icon size={14} className="shrink-0 text-gray-400" />
      <span className="text-gray-500 dark:text-gray-400">{label}</span>
      <span className="ml-auto font-bold">{value}</span>
    </div>
  );
}
