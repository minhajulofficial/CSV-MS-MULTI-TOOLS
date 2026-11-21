import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, Navigate } from 'react-router-dom';
import {
  Shield,
  Users as UsersIcon,
  Crown,
  Ban,
  Search,
  Loader2,
  Trash2,
  UserCheck,
  UserX,
  BarChart3,
  Database,
  Megaphone,
  Sliders,
  Mail,
  Save,
  Sparkles,
  Coins,
  RefreshCw,
  Wallet,
  Palette,
  Check,
  X,
  Wrench,
  Wand2,
  BookOpen,
  AlertTriangle,
  KeyRound,
  Key,
  StickyNote,
  Tag as TagIcon,
  ChevronDown,
  ChevronUp,
  Clock,
  Cpu,
  MessageCircle,
  PanelLeftClose,
  PanelLeftOpen,
  Puzzle,
  Activity,
  Link2,
  Bell,
  ExternalLink,
  Settings,
  Monitor,
  FileImage,
  TrendingUp,
} from 'lucide-react';
import { collection, getDocs, orderBy, query, limit, deleteDoc, updateDoc, doc as fdoc } from 'firebase/firestore';
import { db } from '../firebase/config';
import PageLayout from '../components/PageLayout';
import { useAuth } from '../contexts/AuthContext';
import { useToast } from '../contexts/ToastContext';
import {
  isAdmin,
  listAllUsers,
  setUserPlan,
  renewUserPlan,
  setUserBlocked,
  deleteUserDoc,
  grantCredits,
  setUserCredits,
  setUserNote,
  setUserCategory,
  getAppSettings,
  updateAppSettings,
  saveAppSettingsWithPricingDiff,
  listPaymentRequests,
  updatePaymentRequest,
  deletePaymentRequest,
  DEFAULT_SETTINGS,
} from '../services/userService';
import { PROVIDERS } from '../services/aiApi';
import { buildProviderRows, summarizeDailyStats, getLatestDailyStats } from '../services/apiAnalytics';
import SiteConfigEditor from '../components/admin/SiteConfigEditor';
import ToolsConfigTab from '../components/admin/ToolsConfigTab';
import PricingTiersEditor from '../components/admin/PricingTiersEditor';
import PlanMigrationCard from '../components/admin/PlanMigrationCard';
import UserSubscriptionManager from '../components/admin/UserSubscriptionManager';
import ExtensionsTab from '../components/admin/ExtensionsTab';
import ReportsTab from '../components/admin/ReportsTab';
import UsefulLinksTab from '../components/admin/UsefulLinksTab';
import PhotoroomAdminTab from '../components/admin/PhotoroomAdminTab';
import NotificationsTab from '../components/admin/NotificationsTab';
import { savePhotoroomLicense, makeLicenseKey, listPhotoroomLicenses } from '../services/photoroomAdminService';
import FlowAiProAdminTab from '../components/admin/FlowAiProAdminTab';
import MasterPromptsTab from '../components/admin/MasterPromptsTab';
import ToolGuidesAdminTab from '../components/admin/ToolGuidesAdminTab';
import AdobeTrackerTab from '../components/admin/AdobeTrackerTab';
import SiteMeta from '../components/SiteMeta';
import ErrorBoundary from '../components/ErrorBoundary';
import { findSecretInTree } from '../utils/secretGuard';
import { sortedPriceEntries } from '../utils/pricing';
import { countPaidUsers, planBreakdown, filterUsersByPlan } from '../services/adminPanelHelpers';
import TierApiKeysCard from '../components/admin/TierApiKeysCard';
import { ADMIN_THEMES, ADMIN_DISABLED_BTN, groupOfTab, themeForTab } from '../components/admin/adminTheme';
import AdminSectionHeader from '../components/admin/AdminSectionHeader';
import ConfirmDialog from '../components/admin/ConfirmDialog';

// Admin Panel structure — five flat groups, one place per concern.
// (Round 8 redesign: the old sidebar had ~150 lines of children /
// grandchildren machinery, but TAB_GROUPS never had any children —
// every item is a leaf. The sidebar now renders flat groups only.)
const TAB_GROUPS = [
  {
    label: 'Overview',
    icon: BarChart3,
    items: [
      { id: 'overview', label: 'Overview', icon: BarChart3 },
      { id: 'reports', label: 'Reports', icon: Activity },
      { id: 'messages', label: 'Messages', icon: Mail },
      { id: 'announcements', label: 'Announcements', icon: Megaphone },
      { id: 'notifications', label: 'Notifications', icon: Bell },
    ],
  },
  {
    label: 'Users & Money',
    icon: UsersIcon,
    items: [
      { id: 'users', label: 'Users', icon: UsersIcon },
      { id: 'payments', label: 'Payments', icon: Wallet },
      { id: 'pricing-tiers', label: 'Pricing Tiers', icon: Coins },
    ],
  },
  {
    label: 'AI & API',
    icon: Cpu,
    items: [
      { id: 'ai-providers', label: 'AI Providers', icon: Cpu },
      { id: 'tools', label: 'Tools', icon: Wrench },
      { id: 'credits-alignment', label: 'Credits & Costs', icon: Coins },
    ],
  },
  {
    label: 'Adobe Tracker',
    icon: TrendingUp,
    items: [
      { id: 'adobe-tracker', label: 'Adobe Tracker', icon: TrendingUp },
    ],
  },
  {
    label: 'Content & Tools',
    icon: Wrench,
    items: [
      { id: 'usefullinks', label: 'Useful Links', icon: Link2 },
      { id: 'photoroom', label: 'Photoroom', icon: Sparkles },
      { id: 'flow-ai-pro', label: 'Flow AI Pro', icon: Crown },
      { id: 'master-prompts', label: 'Master Prompts', icon: Wand2 },
      { id: 'tool-guides', label: 'Tools Guide', icon: BookOpen },
      { id: 'embed', label: 'Embed', icon: FileImage },
      { id: 'chatbot', label: 'Chatbot', icon: MessageCircle },
    ],
  },
  {
    label: 'Extensions',
    icon: Puzzle,
    items: [
      { id: 'extensions', label: 'Extensions', icon: Puzzle },
    ],
  },
  {
    label: 'System',
    icon: Monitor,
    items: [
      { id: 'system-status', label: 'System Status', icon: Monitor },
    ],
  },
];

function mergeSettings(s) {
  const tools = { ...DEFAULT_SETTINGS.tools };
  if (s?.tools) {
    for (const key of Object.keys(tools)) {
      tools[key] = { ...tools[key], ...(s.tools[key] || {}) };
    }
  }
  return {
    ...DEFAULT_SETTINGS,
    ...s,
    brand: { ...DEFAULT_SETTINGS.brand, ...(s?.brand || {}) },
    header: { ...DEFAULT_SETTINGS.header, ...(s?.header || {}) },
    footer: { ...DEFAULT_SETTINGS.footer, ...(s?.footer || {}), socials: { ...(DEFAULT_SETTINGS.footer?.socials || {}), ...(s?.footer?.socials || {}) } },
    tutorial: { ...DEFAULT_SETTINGS.tutorial, ...(s?.tutorial || {}) },
    successModal: { ...DEFAULT_SETTINGS.successModal, ...(s?.successModal || {}) },
    developer: { ...DEFAULT_SETTINGS.developer, ...(s?.developer || {}), links: { ...(DEFAULT_SETTINGS.developer?.links || {}), ...(s?.developer?.links || {}) } },
    payments: { ...DEFAULT_SETTINGS.payments, ...(s?.payments || {}), methods: { ...(DEFAULT_SETTINGS.payments?.methods || {}), ...(s?.payments?.methods || {}) }, gateways: { ...((DEFAULT_SETTINGS.payments || {}).gateways || {}), ...((s?.payments || {}).gateways || {}) }, piprapay: { ...((DEFAULT_SETTINGS.payments || {}).piprapay || {}), ...((s?.payments || {}).piprapay || {}) } },
    seo: { ...DEFAULT_SETTINGS.seo, ...(s?.seo || {}) },
    banners: s?.banners || DEFAULT_SETTINGS.banners,
    adSlots: s?.adSlots || DEFAULT_SETTINGS.adSlots,
    notifications: Array.isArray(s?.notifications) ? s.notifications : DEFAULT_SETTINGS.notifications,
    notificationSettings: s?.notificationSettings || (s?.notifications && typeof s.notifications === 'object' && !Array.isArray(s.notifications) ? s.notifications : { enabled: true, emailEnabled: false, pushEnabled: false }),
    // Plan IDs are authoritative on the saved doc (so admin deletions
    // stick), but per-plan fields fall back to defaults so old short-shape
    // entries still get description/features/icon copy.
    prices: (() => {
      if (!s?.prices) return DEFAULT_SETTINGS.prices;
      const out = {};
      for (const [id, plan] of Object.entries(s.prices)) {
        const def = DEFAULT_SETTINGS.prices[id];
        out[id] = def ? { ...def, ...plan } : plan;
      }
      return out;
    })(),
    freePlan: { ...(DEFAULT_SETTINGS.freePlan || {}), ...(s?.freePlan || {}) },
    aiProviders: { ...DEFAULT_SETTINGS.aiProviders, ...(s?.aiProviders || {}) },
    // API onboarding (API rebuild): deep-merge so a partially-saved
    // apiOnboarding/api object still picks up the defaults for the
    // fields the admin hasn't touched yet.
    apiOnboarding: { ...DEFAULT_SETTINGS.apiOnboarding, ...(s?.apiOnboarding || {}) },
    api: { ...DEFAULT_SETTINGS.api, ...(s?.api || {}) },
    chatbot: { ...DEFAULT_SETTINGS.chatbot, ...(s?.chatbot || {}) },
    adTracker: { ...DEFAULT_SETTINGS.adTracker, ...(s?.adTracker || {}) },
    tools,
    creditReset: { ...DEFAULT_SETTINGS.creditReset, ...(s?.creditReset || {}) },
    globalScripts: { ...DEFAULT_SETTINGS.globalScripts, ...(s?.globalScripts || {}) },
    auth: { ...DEFAULT_SETTINGS.auth, ...(s?.auth || {}) },
    pages: {
      ...DEFAULT_SETTINGS.pages,
      ...(s?.pages || {}),
      // Always normalise to exactly 20 slots so the editor has stable
      // indexes even if the saved doc has fewer / extra entries.
      items: Array.from({ length: 20 }, (_, i) => {
        const def = DEFAULT_SETTINGS.pages.items[i];
        const saved = (s?.pages?.items || [])[i];
        return { ...def, ...(saved || {}) };
      }),
    },
  };
}

const SIDEBAR_STORAGE_KEY = 'csvtree_admin_sidebar_collapsed';
const GLOBAL_NAV_STORAGE_KEY = 'csvtree_admin_global_nav_hidden';

function readInitialSidebarState() {
  if (typeof window === 'undefined') return true;
  try {
    const v = window.localStorage.getItem(SIDEBAR_STORAGE_KEY);
    if (v === '1') return true;
    if (v === '0') return false;
  } catch { /* ignore */ }
  // Default to collapsed on first visit so the main content gets the
  // full canvas. Admins who prefer the expanded sidebar can flip it
  // and the choice is remembered in localStorage from then on.
  return true;
}

function readInitialGlobalNavHidden() {
  if (typeof window === 'undefined') return true;
  try {
    const v = window.localStorage.getItem(GLOBAL_NAV_STORAGE_KEY);
    if (v === '1') return true;
    if (v === '0') return false;
  } catch { /* ignore */ }
  // Default to hidden — admins want the full canvas for tables, payments,
  // settings, etc. They can re-show it from the toggle in the admin
  // sidebar header at any time.
  return true;
}

export default function AdminPanel() {
  const { currentUser } = useAuth();
  const toast = useToast();
  const [tab, setTab] = useState('overview');
  // Settings live in their own view (gear icon), not in the tab list.
  const [settingsView, setSettingsView] = useState(false);
  const [settingsSection, setSettingsSection] = useState('settings');
  // In-app confirm dialog (replaces window.confirm/prompt, which the
  // cloud browser auto-dismisses). One shared pending-action state:
  // { kind, user?, message?, payment?, leak? } — see confirmDialogProps.
  const [confirm, setConfirm] = useState(null);
  const [creditsInput, setCreditsInput] = useState('');
  const [rejectReason, setRejectReason] = useState('');
  const [sidebarCollapsed, setSidebarCollapsed] = useState(readInitialSidebarState);
  const [globalNavHidden, setGlobalNavHidden] = useState(readInitialGlobalNavHidden);
  // Keep the parent nav item highlighted when one of its inner
  // sub-tabs is active (sub-tabs live inside the content area).
  const isItemActive = (item) => {
    if (tab === item.id) return true;
    if (item.id === 'users' && tab.startsWith('users-')) return true;
    if (item.id === 'payments' && tab === 'payment-methods') return true;
    if (item.id === 'tools' && tab.startsWith('tools-')) return true;
    if (item.id === 'ai-providers' && tab.startsWith('ai-')) return true;
    if (item.id === 'notifications' && tab === 'notification-settings') return true;
    return false;
  };
  const [users, setUsers] = useState([]);
  const [usersLoading, setUsersLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [planFilter, setPlanFilter] = useState('all');

  const [settingsDraft, setSettingsDraft] = useState(null);
  // API pool stats (API rebuild): per-provider healthy/total key counts
  // + whitelisted per-key metadata from the `apiPoolKeys` collection.
  // Key VALUES are never copied into state, rendered or logged — only
  // providerId / status / usage counters. Null = not loaded yet.
  const [poolStats, setPoolStats] = useState(null);
  const [poolLoading, setPoolLoading] = useState(false);
  const [poolError, setPoolError] = useState('');
  // API daily stats (PLAN2): last 14 `apiDailyStats` docs (pool
  // executions only — direct browser calls never reach the server).
  // Null = not loaded yet.
  const [dailyStats, setDailyStats] = useState(null);
  const [dailyStatsLoading, setDailyStatsLoading] = useState(false);
  const [dailyStatsError, setDailyStatsError] = useState('');
  // Vault backfill (PLAN2): last run's server-reported counts, and
  // whether a run is in flight. Counts only — never key material.
  const [backfillResult, setBackfillResult] = useState(null);
  const [backfillRunning, setBackfillRunning] = useState(false);
  // Bumped after a backfill so the pool + daily-stats loaders re-run.
  const [poolRefreshTick, setPoolRefreshTick] = useState(0);
  // Plan IDs the last loaded snapshot had — used at save-time so removed
  // plans are explicitly wiped from Firestore (setDoc merge: true keeps
  // old map keys otherwise).
  const [originalPlanIds, setOriginalPlanIds] = useState([]);
  const [savingSettings, setSavingSettings] = useState(false);
  const [messages, setMessages] = useState([]);
  const [messagesLoading, setMessagesLoading] = useState(false);
  const [paymentReqs, setPaymentReqs] = useState([]);
  const [paymentsLoading, setPaymentsLoading] = useState(false);
  const [expandedUid, setExpandedUid] = useState(null);
  const [openPlanDropdown, setOpenPlanDropdown] = useState(null);
  const planDropdownRefs = React.useRef({});

  const admin = isAdmin(currentUser);
  // Round 9 design: the active tab's group theme drives the shell.
  const activeGroup = groupOfTab(tab);
  const theme = themeForTab(tab);
  const settingsTheme = themeForTab('settings');
  const cardRadius = activeGroup === 'content' ? 'rounded-2xl' : activeGroup === 'system' ? 'rounded-md' : 'rounded-xl';

  const refreshUsers = useCallback(async () => {
    setUsersLoading(true);
    try {
      const data = await listAllUsers();
      setUsers(data);
    } catch (err) {
      toast.error('Failed to load users.');
    }
    setUsersLoading(false);
  }, [toast]);

  const refreshSettings = useCallback(async () => {
    try {
      const s = await getAppSettings();
      setSettingsDraft(mergeSettings(s));
      setOriginalPlanIds(Object.keys(s?.prices || {}));
    } catch {
      toast.error('Failed to load settings.');
    }
  }, [toast]);

  const refreshPayments = useCallback(async () => {
    setPaymentsLoading(true);
    try {
      const list = await listPaymentRequests();
      setPaymentReqs(list);
    } catch {
      toast.error('Failed to load payment requests.');
    }
    setPaymentsLoading(false);
  }, [toast]);

  const refreshMessages = useCallback(async () => {
    setMessagesLoading(true);
    try {
      const q = query(collection(db, 'contact_messages'), orderBy('createdAt', 'desc'), limit(100));
      const snap = await getDocs(q);
      const list = [];
      snap.forEach((d) => list.push({ id: d.id, ...d.data() }));
      setMessages(list);
    } catch {
      toast.info('No messages yet (or rules block read).');
    }
    setMessagesLoading(false);
  }, [toast]);

  useEffect(() => {
    if (!admin) return;
    refreshUsers();
    refreshSettings();
  }, [admin, refreshUsers, refreshSettings]);

  useEffect(() => {
    if (admin && tab === 'messages') refreshMessages();
    // Overview's "Total Earn" card reads paymentReqs, so payments must
    // load there too — previously it showed ৳0 until the Payments tab
    // was opened once.
    if (admin && (tab === 'payments' || tab === 'overview')) refreshPayments();
  }, [admin, tab, refreshMessages, refreshPayments]);

  // Load API pool stats + daily execution stats lazily when the admin
  // opens the API Onboarding sub-tab. If the collections do not exist
  // yet (pool endpoints not deployed) the queries return empty snapshots
  // and the card shows zeros; a rules denial is caught and shown as a
  // note. Re-runs when poolRefreshTick bumps (after a vault backfill).
  useEffect(() => {
    if (!admin || tab !== 'ai-onboarding') return;
    let cancelled = false;
    setPoolLoading(true);
    setPoolError('');
    setDailyStatsLoading(true);
    setDailyStatsError('');
    (async () => {
      try {
        const snap = await getDocs(query(collection(db, 'apiPoolKeys'), limit(500)));
        if (cancelled) return;
        const byProvider = {};
        const keys = [];
        snap.forEach((d) => {
          const data = d.data() || {};
          const providerId = String(data.providerId || 'unknown');
          const status = String(data.status || 'active');
          const cooling = data.cooldownUntil && typeof data.cooldownUntil.toDate === 'function'
            ? data.cooldownUntil.toDate() > new Date()
            : false;
          const healthy = status === 'active' && !cooling;
          const entry = byProvider[providerId] || (byProvider[providerId] = { total: 0, healthy: 0, uses: 0 });
          entry.total += 1;
          if (healthy) entry.healthy += 1;
          entry.uses += Number(data.uses) || 0;
          // Whitelist only: never copy keyValue / encrypted key material
          // into state (it must never reach the browser UI at all).
          keys.push({
            id: d.id,
            providerId,
            status: cooling && status === 'active' ? 'cooling' : status,
            uses: Number(data.uses) || 0,
            successes: Number(data.successes) || 0,
            failures: Number(data.failures) || 0,
          });
        });
        setPoolStats({ byProvider, keys });
      } catch {
        if (!cancelled) {
          setPoolError('Pool stats unavailable — the pool collection does not exist yet or the read is blocked. Showing zeros.');
          setPoolStats({ byProvider: {}, keys: [] });
        }
      } finally {
        if (!cancelled) setPoolLoading(false);
      }
      // Daily stats (PLAN2): last 14 days of pool executions, newest
      // first. Same failure handling as the pool stats above.
      try {
        const dsnap = await getDocs(query(collection(db, 'apiDailyStats'), orderBy('date', 'desc'), limit(14)));
        if (cancelled) return;
        const days = [];
        dsnap.forEach((d) => {
          const data = d.data() || {};
          days.push({
            date: String(data.date || d.id),
            totalRequests: Number(data.totalRequests) || 0,
            totalSuccess: Number(data.totalSuccess) || 0,
            totalFail: Number(data.totalFail) || 0,
            totalNoKey: Number(data.totalNoKey) || 0,
            providers: data.providers && typeof data.providers === 'object' ? data.providers : {},
          });
        });
        setDailyStats(days);
      } catch {
        if (!cancelled) {
          setDailyStatsError('Daily stats unavailable — the apiDailyStats collection does not exist yet or the read is blocked.');
          setDailyStats([]);
        }
      } finally {
        if (!cancelled) setDailyStatsLoading(false);
      }
    })();
    return () => { cancelled = true; };
  }, [admin, tab, poolRefreshTick]);

  useEffect(() => {
    try {
      window.localStorage.setItem(SIDEBAR_STORAGE_KEY, sidebarCollapsed ? '1' : '0');
    } catch { /* ignore */ }
  }, [sidebarCollapsed]);

  useEffect(() => {
    try {
      window.localStorage.setItem(GLOBAL_NAV_STORAGE_KEY, globalNavHidden ? '1' : '0');
    } catch { /* ignore */ }
  }, [globalNavHidden]);

  useEffect(() => {
    if (!openPlanDropdown) return;
    function handleClick(e) {
      const ref = planDropdownRefs.current?.[openPlanDropdown];
      if (ref && !ref.contains(e.target)) setOpenPlanDropdown(null);
    }
    document.addEventListener('mousedown', handleClick);
    return () => document.removeEventListener('mousedown', handleClick);
  }, [openPlanDropdown]);

  // Users-tab filtering: a plan sub-tab (users-free / users-<planId>)
  // filters by plan; the All tab uses the plan dropdown instead.
  // Plan ids come from settings, never from a hardcoded list.
  const planFilteredUsers = tab === 'users'
    ? (planFilter === 'all' ? users : users.filter((u) => u.plan === planFilter))
    : filterUsersByPlan(users, tab);
  const filteredUsers = planFilteredUsers.filter((u) => {
    const q = search.toLowerCase();
    return !q || (u.email || '').toLowerCase().includes(q) || (u.displayName || '').toLowerCase().includes(q);
  });

  const stats = useMemo(() => {
    const total = users.length;
    const paid = countPaidUsers(users);
    const blocked = users.filter((u) => u.blocked).length;
    const totalCredits = users.reduce((sum, u) => sum + (Number(u.credits) || 0), 0);
    const totalUsed = users.reduce((sum, u) => sum + (Number(u.creditsUsed) || 0), 0);
    const totalGen = users.reduce((sum, u) => sum + (Number(u.generations) || 0), 0);
    const totalEarnBDT = paymentReqs.filter((p) => p.status === 'approved').reduce((sum, p) => sum + (Number(p.amount) || 0), 0);
    const totalEarnUSD = paymentReqs.filter((p) => p.status === 'approved').reduce((sum, p) => sum + (Number(p.amountUsd) || 0), 0);
    return { total, paid, blocked, totalCredits, totalUsed, totalGen, totalEarnBDT, totalEarnUSD };
  }, [users, paymentReqs]);

  const allPlanIds = useMemo(() => ['free', ...sortedPriceEntries(settingsDraft?.prices || {}, DEFAULT_SETTINGS.prices).map(([id]) => id)], [settingsDraft]);

  // "2 Starter · 5 Pro" sub-label for the Paid Users card — derived
  // from the plans that actually exist in settings.
  const paidSub = useMemo(() => planBreakdown(users, allPlanIds.filter((id) => id !== 'free'))
    .map(({ id, count }) => `${count} ${settingsDraft?.prices?.[id]?.name || id}`)
    .join(' · '), [users, allPlanIds, settingsDraft]);

  if (!admin) return <Navigate to="/" replace />;

  async function handleRenewPlan(user) {
    try {
      await renewUserPlan(user.id, user.plan);
      setUsers((prev) => prev.map((u) => (u.id === user.id ? { ...u, planRenewalReminderSent: false } : u)));
      toast.success(`${user.email}: plan renewed!`);
    } catch {
      toast.error('Failed to renew plan.');
    }
  }

  function togglePlanDropdown(uid) {
    setOpenPlanDropdown((prev) => prev === uid ? null : uid);
  }

  async function assignPlan(user, planId) {
    try {
      await setUserPlan(user.id, planId);
      setUsers((prev) => prev.map((u) => (u.id === user.id ? { ...u, plan: planId } : u)));
      toast.success(`${user.email}: ${planId}`);
    } catch {
      toast.error('Failed to update plan.');
    }
  }

  async function toggleBlock(user) {
    try {
      await setUserBlocked(user.id, !user.blocked);
      setUsers((prev) => prev.map((u) => (u.id === user.id ? { ...u, blocked: !user.blocked } : u)));
      toast.success(user.blocked ? 'User unblocked.' : 'User blocked.');
    } catch {
      toast.error('Failed to update block status.');
    }
  }

  async function handleActivatePhotoroom(user) {
    if (!user?.email) return;
    try {
      const existing = await listPhotoroomLicenses();
      const found = existing.find((l) => l.issuedTo === user.email && l.status === 'active');
      if (found) {
        toast.success(`PhotoRoom license already exists for ${user.email}: ${found.key || found.id}`);
        return;
      }
      const appSettings = await getAppSettings();
      const defaultCredits = Number(appSettings?.photoroom?.defaultCredits) || 500;
      const key = makeLicenseKey();
      const now = new Date();
      const expires = new Date(now);
      expires.setMonth(expires.getMonth() + 1);
      await savePhotoroomLicense(key, {
        key,
        status: 'active',
        plan: user.plan || 'pro',
        issuedTo: user.email,
        expiresOn: expires.toISOString().slice(0, 10),
        creditsTotal: defaultCredits,
        creditsRemaining: defaultCredits,
        creditPerImage: 1,
        usedCredits: 0,
        createdAt: new Date().toISOString(),
      });
      toast.success(`PhotoRoom license created for ${user.email}: ${key}`);
    } catch (e) {
      toast.error(`Failed: ${e?.message || String(e)}`);
    }
  }

  function handleDeleteUser(user) {
    setConfirm({ kind: 'delete-user', user });
  }

  function handleSetCredits(user) {
    setCreditsInput(String(user.credits ?? 0));
    setConfirm({ kind: 'set-credits', user });
  }

  async function handleSaveNote(user, note) {
    try {
      await setUserNote(user.id, note);
      setUsers((prev) => prev.map((u) => (u.id === user.id ? { ...u, adminNote: note } : u)));
      toast.success('Note saved.');
    } catch {
      toast.error('Failed to save note.');
    }
  }

  async function handleSaveCategory(user, category) {
    try {
      await setUserCategory(user.id, category);
      setUsers((prev) => prev.map((u) => (u.id === user.id ? { ...u, category } : u)));
      toast.success('Category saved.');
    } catch {
      toast.error('Failed to save category.');
    }
  }

  async function handleSaveSettings() {
    if (!settingsDraft) return;
    // Site config is publicly readable. Refuse to save anything that looks
    // like an API key / token unless the admin explicitly confirms.
    // The chatbot API key is stored in this document on purpose (the panel
    // itself provides the field), so exclude it from the scan — otherwise it
    // vetoes every save, including unrelated ones like the provider toggles.
    // Same for the developer photo URL: it is a public image URL stored here
    // on purpose, but its long token-like segment trips the high-entropy
    // heuristic. Only photoUrl is excluded — the rest of developer is still
    // scanned.
    const { chatbot, ...scannable } = settingsDraft;
    const { photoUrl, ...developerRest } = scannable.developer || {};
    const leak = findSecretInTree({ ...scannable, developer: developerRest });
    if (leak) {
      setConfirm({ kind: 'save-settings', leak });
      return;
    }
    await doSaveSettings();
  }

  async function doSaveSettings() {
    if (!settingsDraft) return;
    setSavingSettings(true);
    try {
      await saveAppSettingsWithPricingDiff(settingsDraft, originalPlanIds);
      setOriginalPlanIds(Object.keys(settingsDraft?.prices || {}));
      toast.success('Settings saved.');
    } catch {
      toast.error('Failed to save settings.');
    } finally {
      setSavingSettings(false);
    }
  }

  // Disable one contributed pool key (API rebuild). Sets status =
  // 'disabled' so the pool proxy stops serving it; the key row stays in
  // the collection for audit. Updates the local stats optimistically.
  async function handleDisablePoolKey(keyId) {
    if (!keyId) return;
    try {
      await updateDoc(fdoc(db, 'apiPoolKeys', keyId), { status: 'disabled' });
      setPoolStats((prev) => {
        if (!prev) return prev;
        const keys = prev.keys.map((k) => (k.id === keyId ? { ...k, status: 'disabled' } : k));
        const byProvider = {};
        keys.forEach((k) => {
          const e = byProvider[k.providerId] || (byProvider[k.providerId] = { total: 0, healthy: 0, uses: 0 });
          e.total += 1;
          e.uses += k.uses;
          if (k.status === 'active') e.healthy += 1;
        });
        return { byProvider, keys };
      });
      toast.success('Pool key disabled.');
    } catch {
      toast.error('Failed to disable pool key.');
    }
  }

  // Vault backfill (PLAN2): ask the server to copy every key in the
  // users/{uid}.apiKeys mirrors into the shared pool. Admin-only on the
  // server (email check); the response is counts only — never key
  // material. On success the pool + daily-stats loaders re-run.
  async function handleRunBackfill() {
    if (backfillRunning) return;
    setBackfillRunning(true);
    setBackfillResult(null);
    try {
      const idToken = await currentUser?.getIdToken?.();
      if (!idToken) throw new Error('Sign in again to run the backfill.');
      const res = await fetch('/api/ai-pool', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${idToken}` },
        body: JSON.stringify({ op: 'backfill', idToken }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || data.ok === false) {
        throw new Error(data.error || `Backfill failed (${res.status}).`);
      }
      setBackfillResult(data);
      setPoolRefreshTick((t) => t + 1);
      toast.success(`Vault backfill done — ${data.added || 0} new keys added, ${data.already || 0} already in the vault.`);
    } catch (err) {
      toast.error(err?.message || 'Backfill failed.');
    }
    setBackfillRunning(false);
  }

  async function handleDisableMaintenance() {
    if (!settingsDraft) return;
    setSavingSettings(true);
    try {
      await updateAppSettings({ maintenanceMode: false });
      setSettingsDraft({ ...settingsDraft, maintenanceMode: false });
      toast.success('Maintenance mode disabled.');
    } catch {
      toast.error('Failed to disable maintenance.');
    }
    setSavingSettings(false);
  }

  function handleDeleteMessage(m) {
    setConfirm({ kind: 'delete-message', message: m });
  }

  // Runs the pending confirm-dialog action. Set-credits validation keeps
  // the EXACT old rule: NaN or < 0 toasts and leaves the dialog open.
  async function handleConfirmDialog() {
    if (!confirm) return;
    if (confirm.kind === 'delete-user') {
      const user = confirm.user;
      setConfirm(null);
      try {
        await deleteUserDoc(user.id);
        setUsers((prev) => prev.filter((u) => u.id !== user.id));
        toast.success('User record deleted.');
      } catch {
        toast.error('Failed to delete user.');
      }
      return;
    }
    if (confirm.kind === 'set-credits') {
      const value = Number(creditsInput);
      if (Number.isNaN(value) || value < 0) {
        toast.error('Enter a non-negative number.');
        return;
      }
      const user = confirm.user;
      setConfirm(null);
      try {
        await setUserCredits(user.id, value);
        setUsers((prev) => prev.map((u) => (u.id === user.id ? { ...u, credits: value } : u)));
        toast.success('Credits updated.');
      } catch {
        toast.error('Failed to update credits.');
      }
      return;
    }
    if (confirm.kind === 'save-settings') {
      setConfirm(null);
      await doSaveSettings();
      return;
    }
    if (confirm.kind === 'delete-message') {
      const m = confirm.message;
      setConfirm(null);
      try {
        await deleteDoc(fdoc(db, 'contact_messages', m.id));
        setMessages((prev) => prev.filter((x) => x.id !== m.id));
        toast.success('Deleted.');
      } catch {
        toast.error('Failed to delete.');
      }
      return;
    }
    if (confirm.kind === 'reject-payment') {
      const p = confirm.payment;
      const reason = rejectReason;
      setConfirm(null);
      try {
        await updatePaymentRequest(p.id, { status: 'rejected', adminNote: reason });
        toast.success('Rejected.');
        refreshPayments();
      } catch { toast.error('Failed to update.'); }
      return;
    }
    if (confirm.kind === 'delete-payment') {
      const p = confirm.payment;
      setConfirm(null);
      try {
        await deletePaymentRequest(p.id);
        setPaymentReqs((prev) => prev.filter((x) => x.id !== p.id));
        toast.success('Deleted.');
      } catch { toast.error('Failed to delete.'); }
      return;
    }
    if (confirm.kind === 'maintenance-on') {
      setConfirm(null);
      setSettingsDraft((prev) => ({ ...prev, maintenanceMode: true }));
    }
  }

  function handleCancelDialog() {
    if (confirm?.kind === 'save-settings') {
      toast.info('Save cancelled — remove the flagged value or click OK to save anyway.');
    }
    setConfirm(null);
  }

  // Title / message / tone for the pending dialog. Same wording as the old
  // native dialogs; only the presentation changed.
  function confirmDialogProps() {
    if (!confirm) return { title: '', message: '', danger: false, confirmLabel: 'Confirm' };
    switch (confirm.kind) {
      case 'delete-user':
        return {
          title: 'Delete user?',
          message: `Delete ${confirm.user.email}? This removes their Firestore record but does NOT remove their Firebase Auth account, and their history / subcollections also remain.`,
          danger: true,
          confirmLabel: 'Delete',
        };
      case 'set-credits':
        return {
          title: 'Set credits',
          message: `Set credits for ${confirm.user.email}.`,
          danger: false,
          confirmLabel: 'Save',
        };
      case 'save-settings': {
        const leak = confirm.leak || {};
        return {
          title: 'Possible secret in settings',
          message: `Heads up — one of the fields contains what looks like a ${leak.label} (field: ${leak.path || 'unknown'}). This document is publicly readable, so anyone visiting the site can see it.\n\nCancel and remove it, or click OK to save anyway (not recommended).`,
          danger: true,
          confirmLabel: 'Save anyway',
        };
      }
      case 'delete-message':
        return { title: 'Delete message?', message: 'Delete this message?', danger: true, confirmLabel: 'Delete' };
      case 'reject-payment':
        return {
          title: 'Reject payment request',
          message: `Reject the ${confirm.payment.planName || confirm.payment.planId} request? The reason below is saved as the admin note.`,
          danger: true,
          confirmLabel: 'Reject',
        };
      case 'delete-payment':
        return { title: 'Delete payment request?', message: 'Delete this request?', danger: true, confirmLabel: 'Delete' };
      case 'maintenance-on':
        return {
          title: 'Turn on maintenance mode?',
          message: 'All non-admin users will be locked out of the dashboard until you turn it off.',
          danger: true,
          confirmLabel: 'Turn on',
        };
      default:
        return { title: '', message: '', danger: false, confirmLabel: 'Confirm' };
    }
  }

  const dialogProps = confirmDialogProps();

  return (
    <PageLayout maxWidth="max-w-none" hideToolNav={globalNavHidden} hideFooter backTo={null}>
      <SiteMeta title="Admin panel" noindex />
      {/*
        Sticky-range note (PLAN16 fix 1): the aside below is
        `sticky top-0 h-screen`, and a sticky element may not extend past
        its containing block — this row. The row ends at the bottom of the
        admin content, but the document continues below it by the
        container's `py-8` bottom padding (PageLayout) plus the
        `site-bottom` AdSlot (null when unconfigured). Near max scroll the
        aside used to unstick and scroll up by exactly that amount, taking
        the HIDE MENU button out of view (round-11 + round-14 live
        checks). `-mt-8` already cancels the top padding; `-mb-8` cancels
        the bottom padding so the row's bottom edge meets the document
        bottom and the aside's sticky range covers the whole scroll.
        Caveat: if a site-bottom ad is ever enabled, the aside will
        unstick by the ad's height — the durable fix then belongs in
        PageLayout (out of scope here).
      */}
      <div className="flex gap-0 items-start min-h-[calc(100vh-56px)] -mx-4 -mt-8 -mb-8">
        <aside
          className={`shrink-0 transition-[width] duration-200 ease-out border-r border-[#E6EBE8] dark:border-[#1E3327] bg-white/95 dark:bg-[#0F1F16]/95 backdrop-blur flex flex-col ${
            sidebarCollapsed ? 'w-14' : 'w-64'
          } sticky top-0 h-screen z-40 overflow-y-auto`}
        >
          {/* Pinned header row (PLAN14 fix 5): the Hide menu button lives
              OUTSIDE the scrolling nav list, so it stays reachable while
              the long nav scrolls. The bottom hairline replaces the
              divider that used to sit under the button inside the scroll
              container. Button handlers/labels/icons/aria unchanged. */}
          <div className="flex-none p-2 border-b border-[#E6EBE8] dark:border-[#1E3327]">
            <button
              type="button"
              onClick={() => setSidebarCollapsed((c) => !c)}
              title={sidebarCollapsed ? 'Show menu' : 'Hide menu'}
              aria-label={sidebarCollapsed ? 'Show admin menu' : 'Hide admin menu'}
              aria-expanded={!sidebarCollapsed}
              className={`w-full flex items-center gap-2 px-2 py-2 rounded-[12px] text-[#64748B] dark:text-gray-400 hover:text-[#0B1F14] dark:hover:text-gray-100 hover:bg-[#F8FAF8] dark:hover:bg-white/5 ${
                sidebarCollapsed ? 'justify-center' : 'justify-between'
              }`}
            >
              {sidebarCollapsed ? (
                <PanelLeftOpen size={16} />
              ) : (
                <>
                  <span className="text-[10px] font-bold uppercase tracking-wider">Hide menu</span>
                  <PanelLeftClose size={16} />
                </>
              )}
            </button>
          </div>
          <div className="flex-1 p-2 space-y-0.5 overflow-y-auto">
            {TAB_GROUPS.map((group, groupIdx) => (
              <React.Fragment key={group.label}>
                {!sidebarCollapsed && (
                  <p className={`px-3 ${groupIdx === 0 ? 'pt-1.5' : 'pt-3'} pb-1 text-[9px] font-bold uppercase tracking-[0.18em] text-[#94A3B8] dark:text-gray-500 flex items-center gap-1.5`}>
                    <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${ADMIN_THEMES[groupOfTab(group.items[0].id)].dot}`} />
                    {group.label}
                  </p>
                )}
                {sidebarCollapsed && groupIdx > 0 && (
                  <div className="h-px bg-[#E6EBE8] dark:bg-[#1E3327] mx-2 my-1" />
                )}
                {group.items.map((item) => {
                  const Icon = item.icon;
                  const active = isItemActive(item);
                  return (
                    <button
                      key={item.id}
                      onClick={() => { setSettingsView(false); setTab(item.id); }}
                      title={sidebarCollapsed ? item.label : undefined}
                      aria-label={item.label}
                      className={`w-full flex items-center gap-2 px-2 py-2 rounded-[12px] text-xs font-bold uppercase tracking-wider transition-colors ${sidebarCollapsed ? 'justify-center' : ''} ${active ? 'bg-[linear-gradient(135deg,#052E22_0%,#0B5C3A_48%,#22C55E_125%)] text-white shadow-[0_8px_20px_rgba(6,78,59,0.25)]' : 'text-[#64748B] dark:text-gray-400 hover:bg-[#F8FAF8] dark:hover:bg-white/5 hover:text-[#0B1F14] dark:hover:text-gray-100'}`}
                    >
                      <span className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${active ? 'bg-white/15 text-white' : 'bg-[#F1F5F2] dark:bg-white/5 text-[#15803D] dark:text-green-400'}`}>
                        <Icon size={14} />
                      </span>
                      {!sidebarCollapsed && <span className="truncate">{item.label}</span>}
                    </button>
                  );
                })}
              </React.Fragment>
            ))}
          </div>
        </aside>
        <div className="flex-1 min-w-0 flex flex-col bg-[#F4F7F5] dark:bg-[#07130D] min-h-[calc(100vh-56px)]">
        <div className="flex items-center gap-2 flex-wrap px-4 lg:px-6 py-2.5 border-b border-[#E6EBE8] dark:border-[#1E3327] bg-white/95 dark:bg-[#0F1F16]/95">
          <Link to="/" className="inline-flex items-center gap-1.5 text-xs font-bold text-[#64748B] dark:text-gray-400 hover:text-[#0B1F14] dark:hover:text-gray-100 transition-colors">
            ← Back to Dashboard
          </Link>
          <span className="hidden sm:block w-px h-4 bg-[#E6EBE8] dark:bg-[#1E3327]" aria-hidden="true" />
          <div className="flex items-center gap-2">
            <div className={`p-1.5 rounded-lg ${theme.iconChip}`}>
              <Shield size={16} className={theme.accentText} />
            </div>
            <h1 className="font-display text-base font-extrabold tracking-tight text-[#0B1F14] dark:text-gray-100">Admin Panel</h1>
          </div>
          <div className="ml-auto flex items-center gap-2">
            <button
              type="button"
              onClick={() => setGlobalNavHidden((v) => !v)}
              title={globalNavHidden ? 'Show site sidebar' : 'Hide site sidebar'}
              aria-label={globalNavHidden ? 'Show site sidebar' : 'Hide site sidebar'}
              aria-pressed={globalNavHidden}
              className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg ${theme.secondaryBtn} text-xs font-bold uppercase tracking-wider transition-all`}>
              {globalNavHidden ? <PanelLeftOpen size={12} /> : <PanelLeftClose size={12} />}
              <span className="hidden sm:inline">{globalNavHidden ? 'Show sidebar' : 'Hide sidebar'}</span>
            </button>
            <button onClick={() => { refreshUsers(); refreshSettings(); }}
              className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg ${theme.secondaryBtn} text-xs font-bold uppercase tracking-wider transition-all`}>
              <RefreshCw size={12} /> Refresh
            </button>
            <button
              type="button"
              onClick={() => setSettingsView(true)}
              title="Site settings"
              aria-label="Site settings"
              className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg ${theme.secondaryBtn} text-xs font-bold uppercase tracking-wider transition-all`}>
              <Settings size={12} />
              <span className="hidden sm:inline">Settings</span>
            </button>
          </div>
        </div>
        {settingsDraft?.maintenanceMode && (
          <div className={`mx-4 lg:mx-6 mt-4 ${cardRadius} border border-amber-300 dark:border-amber-700 bg-amber-50 dark:bg-amber-900/20 p-4 flex items-start gap-3`}>
            <div className="p-2 rounded-lg bg-amber-100 dark:bg-amber-900/40 text-amber-700 dark:text-amber-300 flex-shrink-0">
              <Wrench size={16} />
            </div>
            <div className="flex-1 min-w-0">
              <p className="text-sm font-bold text-amber-800 dark:text-amber-200 flex items-center gap-1.5">
                <AlertTriangle size={13} /> Maintenance mode is ON
              </p>
              <p className="text-xs text-amber-700 dark:text-amber-300/80 mt-1">
                All non-admin users currently see the &quot;We&apos;re tuning the engines&quot; screen and cannot generate or use credits.
              </p>
            </div>
            <button
              onClick={handleDisableMaintenance}
              disabled={savingSettings}
              className={`px-3 py-2 rounded-lg bg-amber-700 hover:bg-amber-800 text-white text-[11px] font-bold uppercase tracking-wider transition-all ${ADMIN_DISABLED_BTN} inline-flex items-center gap-1.5 flex-shrink-0`}>
              {savingSettings ? <Loader2 size={11} className="animate-spin" /> : <Check size={11} />}
              Disable now
            </button>
          </div>
        )}
          <div className="page-enter p-4 lg:p-6 flex-1">
          <ErrorBoundary>
          {settingsView ? (
            <div className="space-y-4">
              <button
                type="button"
                onClick={() => setSettingsView(false)}
                className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-lg ${settingsTheme.secondaryBtn} text-xs font-bold uppercase tracking-wider transition-all`}
              >
                ← Back to admin
              </button>
              <AdminSectionHeader theme={settingsTheme} icon={Settings} title="Site Settings" tagline="Platform configuration, sign-in methods and site content — kept separate from the main admin tabs." />
              <div className={`flex gap-1 ${settingsTheme.card} p-1 overflow-x-auto`}>
                {[['settings', 'Settings'], ['site-config', 'Site Config']].map(([id, label]) => (
                  <button key={id} onClick={() => setSettingsSection(id)} className={`px-3 py-1.5 rounded-lg text-[11px] font-bold uppercase tracking-wider whitespace-nowrap ${settingsSection === id ? settingsTheme.pillActive : settingsTheme.pillIdle}`}>{label}</button>
                ))}
              </div>
              {settingsSection === 'settings' && settingsDraft && (
                <div className="space-y-4">
                  <div className={`${settingsTheme.card} p-5`}>
                    <AdminSectionHeader theme={settingsTheme} icon={Sliders} title="Platform configuration" tagline="Credit numbers (default credits, cost per generation) live in AI & API → Credits & Costs — this card no longer duplicates them." />
                    <div className="grid md:grid-cols-2 gap-4">
                      <BoolField label="Allow new sign ups" value={settingsDraft.signupEnabled}
                        onChange={(v) => setSettingsDraft({ ...settingsDraft, signupEnabled: v })} />
                      <BoolField
                        label="Maintenance mode"
                        value={settingsDraft.maintenanceMode}
                        onChange={(v) => {
                          // Confirm before turning ON — turning it on locks every
                          // non-admin user out of the workbench. The draft is
                          // untouched until the dialog confirms.
                          if (v && !settingsDraft.maintenanceMode) {
                            setConfirm({ kind: 'maintenance-on' });
                            return;
                          }
                          setSettingsDraft({ ...settingsDraft, maintenanceMode: v });
                        }}
                      />
                    </div>
                  </div>

                  <div className={`${settingsTheme.card} p-5`}>
                    <AdminSectionHeader theme={settingsTheme} icon={KeyRound} title="Sign-in methods" tagline={<>Google sign-in is always available. Toggle <strong>Email + password</strong> off to force every user through Google OAuth — the email / password form disappears from the auth modal site-wide. Existing email accounts keep working (you can flip this back on at any time without losing data).</>} />
                    <div className="grid md:grid-cols-2 gap-4">
                      <BoolField
                        label="Email + password sign-in"
                        value={settingsDraft.auth?.passwordEnabled !== false}
                        onChange={(v) => setSettingsDraft({
                          ...settingsDraft,
                          auth: { ...(settingsDraft.auth || {}), passwordEnabled: v },
                        })}
                      />
                      <div className="flex flex-col gap-1 px-3 py-2.5 bg-[#F8FAF8] dark:bg-[#0F1F16] border border-[#E6EBE8] dark:border-[#1E3327] rounded-[12px] opacity-80">
                        <span className="text-[11px] font-bold uppercase tracking-wider text-[#0B1F14] dark:text-gray-100">Google sign-in</span>
                        <span className="text-xs text-[#64748B] dark:text-gray-400">Always on — managed in Firebase Console.</span>
                      </div>
                    </div>
                  </div>

                  <div className={`${settingsTheme.card} p-5`}>
                    <h2 className="text-base font-bold mb-1 flex items-center gap-2"><Cpu size={14} className="text-[#15803D] dark:text-green-400" /> AI Providers — moved</h2>
                    <p className="text-xs text-[#64748B] dark:text-gray-400 mb-3">
                      AI Providers now live under <strong>AI &amp; API → AI Providers</strong>. Manage on/off, Free/Pro, models and defaults there.
                    </p>
                    <button onClick={() => { setSettingsView(false); setTab('ai-providers'); }} className={`px-4 py-2 rounded-lg ${settingsTheme.primaryBtn} text-white text-xs font-bold uppercase tracking-wider`}>Go to AI Providers</button>
                  </div>

                  <div className={`${settingsTheme.card} p-5`}>
                    <h2 className="text-base font-bold mb-1 flex items-center gap-2"><Coins size={14} className="text-[#15803D] dark:text-green-400" /> Pricing Tiers — moved</h2>
                    <p className="text-xs text-[#64748B] dark:text-gray-400 mb-3">Pricing now lives under <strong>Users &amp; Money → Pricing Tiers</strong>.</p>
                    <button onClick={() => { setSettingsView(false); setTab('pricing-tiers'); }} className={`px-4 py-2 rounded-lg ${settingsTheme.primaryBtn} text-white text-xs font-bold uppercase tracking-wider`}>Go to Pricing Tiers</button>
                  </div>

                  <button onClick={handleSaveSettings} disabled={savingSettings}
                    className={`inline-flex items-center gap-1.5 px-5 py-2.5 rounded-xl ${settingsTheme.primaryBtn} text-white text-xs font-bold uppercase tracking-wider transition-all ${ADMIN_DISABLED_BTN}`}>
                    {savingSettings ? <Loader2 size={12} className="animate-spin" /> : <Save size={12} />}
                    Save Settings
                  </button>
                </div>
              )}
              {settingsSection === 'site-config' && settingsDraft && (
                <div className="space-y-4">
                  <div className={`${settingsTheme.card} p-4`}>
                    <AdminSectionHeader theme={settingsTheme} icon={Palette} title="Site Config" tagline="Brand, header, footer, banners, ads, pages and more. Use the search box and category pills inside the editor to find a section." />
                  </div>
                  <SiteConfigEditor draft={settingsDraft} setDraft={setSettingsDraft} />
                  <button onClick={handleSaveSettings} disabled={savingSettings} className={`inline-flex items-center gap-1.5 px-5 py-2.5 rounded-xl ${settingsTheme.primaryBtn} text-white text-xs font-bold uppercase tracking-wider transition-all ${ADMIN_DISABLED_BTN}`}>
                    {savingSettings ? <Loader2 size={12} className="animate-spin" /> : <Save size={12} />} Save site config
                  </button>
                </div>
              )}
            </div>
          ) : (
            <>
          {tab === 'overview' && (
        <div>
          <div className="rounded-[22px] bg-[linear-gradient(120deg,#052E22_0%,#0A4A33_55%,#116B45_100%)] p-5 sm:p-6 mb-6 relative overflow-hidden shadow-[0_20px_48px_rgba(6,78,59,0.10)]">
            <p className="flex items-center gap-2 text-[11px] font-bold uppercase tracking-[0.18em] text-[#86EFAC]"><span className="h-px w-[22px] bg-[#22C55E]" />Admin</p>
            <h2 className="font-display text-white text-[28px] sm:text-[32px] leading-tight font-extrabold tracking-tight mt-1">Command center</h2>
            <p className="text-sm mt-1 text-[#C7DDD0]">The whole platform at a glance — users, credits and earnings, live.</p>
            <div className="flex flex-wrap gap-2 mt-3">
              <span className="text-[11px] font-bold px-2.5 py-1 rounded-full bg-white/15 text-white">{stats.total} users · {stats.paid} paid</span>
              <span className="text-[11px] font-bold px-2.5 py-1 rounded-full bg-white/15 text-white">{stats.totalGen} generations</span>
              <span className="text-[11px] font-bold px-2.5 py-1 rounded-full bg-white/15 text-white">৳{stats.totalEarnBDT.toLocaleString()} earned</span>
            </div>
          </div>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mb-6 stagger-children">
            <StatCard label="Total Users" value={stats.total} icon={<UsersIcon size={16}/>} color="indigo" />
            <StatCard label="Paid Users" value={stats.paid} icon={<Crown size={16}/>} color="violet" sub={paidSub || 'No paid plans yet'} />
            <StatCard label="Blocked" value={stats.blocked} icon={<Ban size={16}/>} color="red" />
            <StatCard label="Generations" value={stats.totalGen} icon={<Sparkles size={16}/>} color="cyan" />
          </div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3 mb-8 stagger-children">
            <StatCard label="Credits in Circulation" value={stats.totalCredits} icon={<Coins size={16}/>} color="indigo" />
            <StatCard label="Credits Used (lifetime)" value={stats.totalUsed} icon={<Coins size={16}/>} color="violet" />
            <StatCard label="Total Earn" value={`৳${stats.totalEarnBDT.toLocaleString()} / $${stats.totalEarnUSD.toLocaleString()}`} icon={<Wallet size={16}/>} color="cyan" sub={`${paymentReqs.filter((p) => p.status === 'approved').length} approved`} />
          </div>

          <h2 className="font-display text-sm font-bold uppercase tracking-wider text-[#64748B] dark:text-gray-400 mb-3">Recent signups</h2>
          <div className="space-y-2">
            {[...users]
              .sort((a, b) => {
                const ta = a.createdAt?.toDate?.()?.getTime?.() || 0;
                const tb = b.createdAt?.toDate?.()?.getTime?.() || 0;
                return tb - ta;
              })
              .slice(0, 5)
              .map((u) => (
                <div key={u.id} className={`flex items-center justify-between p-3 ${theme.card} hover-lift`}>
                  <div>
                    <p className="text-sm font-medium">{u.displayName || u.email}</p>
                    <p className="text-xs text-[#64748B] dark:text-gray-400">{u.email}</p>
                  </div>
                  <div className="text-right">
                    <p className="text-xs text-[#64748B] dark:text-gray-400">{u.createdAt?.toDate?.()?.toLocaleDateString?.() || '-'}</p>
                    <p className="text-[10px] uppercase font-bold text-[#15803D] dark:text-green-400">{u.plan || 'free'}</p>
                  </div>
                </div>
              ))}
            {users.length === 0 && !usersLoading && (
              <p className="text-sm text-[#64748B] dark:text-gray-400 text-center py-8">No users yet.</p>
            )}
          </div>
        </div>
      )}

      {(tab === 'users' || tab.startsWith('users-')) && (
        <div>
          <div className={`flex gap-1 ${theme.card} p-1 overflow-x-auto mb-3`}>
            {[['users', 'All', users.length], ...planBreakdown(users, allPlanIds).map(({ id, count }) => [`users-${id}`, id === 'free' ? 'Free' : (settingsDraft?.prices?.[id]?.name || id), count])].map(([id, label, count]) => (
              <button key={id} onClick={() => setTab(id)} className={`px-3 py-1.5 rounded-lg text-[11px] font-bold uppercase tracking-wider whitespace-nowrap ${tab === id ? theme.pillActive : theme.pillIdle}`}>{label} ({count})</button>
            ))}
          </div>
          <div className="grid grid-cols-2 md:grid-cols-5 gap-2 mb-4">
            <div className={`${theme.card} px-3 py-2`}><p className="text-[10px] font-bold uppercase tracking-wider text-[#64748B] dark:text-gray-400">Total</p><p className="font-display text-lg font-extrabold tabular-nums text-[#0B1F14] dark:text-gray-100">{users.length}</p></div>
            {planBreakdown(users, allPlanIds).map(({ id, count }) => (
              <div key={id} className={`${theme.card} px-3 py-2`}><p className="text-[10px] font-bold uppercase tracking-wider text-[#64748B] dark:text-gray-400">{id === 'free' ? 'Free' : (settingsDraft?.prices?.[id]?.name || id)}</p><p className="font-display text-lg font-extrabold tabular-nums text-[#0B1F14] dark:text-gray-100">{count}</p></div>
            ))}
            <div className={`${theme.card} px-3 py-2`}><p className="text-[10px] font-bold uppercase tracking-wider text-[#64748B] dark:text-gray-400">Blocked</p><p className="font-display text-lg font-extrabold tabular-nums text-[#0B1F14] dark:text-gray-100">{users.filter((u) => u.blocked).length}</p></div>
          </div>
          <div className="flex items-center gap-2 mb-4 flex-wrap">
            <div className="relative flex-1 min-w-[200px]">
              <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-[#94A3B8]" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search by name or email…"
                className={`w-full pl-9 pr-4 py-2.5 bg-white dark:bg-[#0F1F16] border border-[#E6EBE8] dark:border-[#1E3327] rounded-[12px] text-sm text-[#0B1F14] dark:text-gray-100 placeholder-[#94A3B8] focus:outline-none focus:border-[#86EFAC] focus:ring-[rgba(34,197,94,0.12)] transition-all`}
              />
            </div>
            {tab === 'users' && (
            <select value={planFilter} onChange={(e) => setPlanFilter(e.target.value)}
              className={`px-3 py-2.5 bg-white dark:bg-[#0F1F16] border border-[#E6EBE8] dark:border-[#1E3327] rounded-[12px] text-xs font-semibold uppercase tracking-wider text-[#0B1F14] dark:text-gray-100 focus:outline-none focus:border-[#86EFAC] focus:ring-[rgba(34,197,94,0.12)]`}>
              <option value="all">All plans</option>
              <option value="free">Free</option>
              {sortedPriceEntries(settingsDraft?.prices || {}, DEFAULT_SETTINGS.prices).map(([id, plan]) => (
                <option key={id} value={id}>{plan.name}</option>
              ))}
            </select>
            )}
            <button onClick={() => { refreshUsers(); }} className={`px-3 py-2.5 rounded-xl ${theme.secondaryBtn} text-xs font-bold uppercase tracking-wider inline-flex items-center gap-1`}><RefreshCw size={12} /> Reload</button>
          </div>

          {usersLoading ? (
            <div className="flex items-center justify-center py-16">
              <Loader2 size={24} className={`${theme.accentText} animate-spin`} />
            </div>
          ) : (
            <div className="space-y-2">
              {filteredUsers.map((user) => {
                const isExpanded = expandedUid === user.id;
                const planExpiresAt = user.planExpiresAt || null;
                const daysLeft = planExpiresAt ? Math.max(0, Math.ceil((new Date(planExpiresAt) - new Date()) / (1000 * 60 * 60 * 24))) : null;
                const isExpiringSoon = daysLeft != null && daysLeft <= 7 && daysLeft > 0;
                const isExpired = daysLeft != null && daysLeft <= 0;
                const planStartedAt = user.planStartedAt?.toDate?.() || (user.planStartedAt ? new Date(user.planStartedAt) : null);
                return (
                  <div key={user.id} className={`rounded-[20px] border border-[#E6EBE8] dark:border-[#1E3327] bg-white dark:bg-[#101F17] p-4 shadow-sm transition-all ${
                    isExpanded
                      ? ' shadow-md'
                      : ' hover:border-[#86EFAC] dark:hover:border-[#1E3327]'
                  }`}>
                    <div className="flex items-center gap-3 flex-wrap">
                      {/* Avatar */}
                      <div className="relative flex-shrink-0">
                        {user.photoURL ? (
                          <img src={user.photoURL} alt="" className="w-10 h-10 rounded-full object-cover ring-2 ring-green-200 dark:ring-green-800" />
                        ) : (
                          <div className="w-10 h-10 rounded-full bg-gradient-to-br from-green-400 to-green-600 flex items-center justify-center text-sm font-bold text-white shadow-inner">
                            {(user.displayName || user.email || 'U').charAt(0).toUpperCase()}
                          </div>
                        )}
                        {user.blocked && (
                          <div className="absolute -top-1 -right-1 w-4 h-4 rounded-full bg-red-500 flex items-center justify-center">
                            <UserX size={8} className="text-white" />
                          </div>
                        )}
                      </div>

                      {/* Info */}
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <p className="text-sm font-semibold truncate">{user.displayName || 'Unknown user'}</p>
                          <span className={`text-[9px] px-1.5 py-0.5 rounded font-bold uppercase ${
                            user.plan === 'free' ? 'bg-gray-100 dark:bg-gray-700 text-[#64748B] dark:text-gray-300'
                            : isExpired ? 'bg-red-100 dark:bg-red-900/30 text-red-600 dark:text-red-400'
                            : isExpiringSoon ? 'bg-amber-100 dark:bg-amber-900/30 text-amber-700 dark:text-amber-400'
                            : user.plan === 'plus' ? 'bg-[#FEF3C7] dark:bg-amber-900/30 text-[#92400E] dark:text-amber-300'
                            : user.plan === 'pro' ? 'bg-[#052E22] dark:bg-[#052E22] text-[#FBBF24]'
                            : 'bg-green-100 dark:bg-green-900/30 text-green-700 dark:text-green-400'
                          }`}>
                            {user.plan || 'free'}
                          </span>
                          {user.category && (
                            <span className="text-[9px] px-1.5 py-0.5 rounded bg-purple-100 dark:bg-purple-900/30 text-purple-600 dark:text-purple-300 font-bold uppercase inline-flex items-center gap-0.5">
                              <TagIcon size={9} />{user.category}
                            </span>
                          )}
                        </div>
                        <p className="text-xs text-[#64748B] dark:text-gray-400 truncate mt-0.5">{user.email}</p>
                        <div className="flex items-center gap-3 mt-1 flex-wrap">
                          <span className="text-[10px] text-[#64748B] dark:text-gray-400 inline-flex items-center gap-1">
                            <Coins size={9} className="text-yellow-500" />
                            {user.credits ?? 0} credits
                          </span>
                          <span className="text-[10px] text-[#64748B] dark:text-gray-400">{user.creditsUsed ?? 0} used</span>
                          <span className="text-[10px] text-[#64748B] dark:text-gray-400">{user.generations ?? 0} gens</span>
                          {planStartedAt && (
                            <span className="text-[10px] text-[#64748B] dark:text-gray-400 inline-flex items-center gap-1">
                              <Clock size={9} className="text-blue-400" />
                              Since {planStartedAt.toLocaleDateString()}
                            </span>
                          )}
                          {planExpiresAt && !isExpired && (
                            <span className={`text-[10px] inline-flex items-center gap-1 ${isExpiringSoon ? 'text-amber-700 dark:text-amber-400 font-semibold' : 'text-[#64748B] dark:text-gray-400'}`}>
                              <Clock size={9} />
                              Expires {new Date(planExpiresAt).toLocaleDateString()} ({daysLeft}d)
                            </span>
                          )}
                          {isExpired && (
                            <span className="text-[10px] text-red-500 font-semibold inline-flex items-center gap-1">
                              <AlertTriangle size={9} /> Expired
                            </span>
                          )}
                        </div>
                        {user.adminNote && (
                          <p className="text-[10px] text-[#64748B] dark:text-gray-400 italic mt-1 truncate flex items-center gap-1">
                            <StickyNote size={9} />{user.adminNote}
                          </p>
                        )}
                      </div>

                      {/* Actions */}
                      <div className="flex items-center gap-1 flex-wrap">
                        <button onClick={() => handleSetCredits(user)}
                          className="p-1.5 rounded-lg text-[#64748B] dark:text-gray-400 hover:bg-[#F8FAF8] dark:hover:bg-white/5" title="Set credits">
                          <Coins size={14} />
                        </button>
                        {/* Crown dropdown */}
                        <div className="relative" ref={(el) => { if (!planDropdownRefs.current) planDropdownRefs.current = {}; planDropdownRefs.current[user.id] = el; }}>
                          <button onClick={() => togglePlanDropdown(user.id)}
                            className={`p-1.5 rounded-lg transition-colors ${openPlanDropdown === user.id ? 'bg-yellow-100 dark:bg-yellow-900/30 text-yellow-600' : 'text-yellow-500 hover:bg-yellow-50 dark:hover:bg-yellow-900/20'}`} title="Change plan">
                            <Crown size={14} />
                          </button>
                          {openPlanDropdown === user.id && (
                            <div className="absolute right-0 top-full mt-1 z-50 w-44 bg-white dark:bg-[#0F1F16] border border-[#E6EBE8] dark:border-[#1E3327] rounded-[12px] text-[#0B1F14] dark:text-gray-100 shadow-xl py-1">
                              {allPlanIds.map((pid) => (
                                <button key={pid} onClick={() => { assignPlan(user, pid); setOpenPlanDropdown(null); }}
                                  className={`w-full text-left px-3 py-1.5 text-xs flex items-center gap-2 hover:bg-green-50 dark:hover:bg-green-900/20 ${user.plan === pid ? 'font-bold text-green-700 dark:text-green-400 bg-green-50 dark:bg-green-900/10' : 'text-[#0B1F14] dark:text-gray-100'}`}>
                                  {pid === 'free' ? <span className="w-2 h-2 rounded-full bg-gray-400" /> : <Crown size={10} className="text-yellow-500" />}
                                  {settingsDraft?.prices?.[pid]?.name || settingsDraft?.freePlan?.name || pid}
                                  {user.plan === pid && <span className="ml-auto text-[9px] text-[#15803D] dark:text-green-400">current</span>}
                                </button>
                              ))}
                            </div>
                          )}
                        </div>
                        {user.plan && user.plan !== 'free' && settingsDraft?.prices?.[user.plan]?.expiryDays > 0 && (
                          <button onClick={() => handleRenewPlan(user)}
                            className={`p-1.5 rounded-lg ${theme.accentText} hover:bg-[#F8FAF8] dark:hover:bg-white/5`} title="Renew plan">
                            <RefreshCw size={14} />
                          </button>
                        )}
                        {user.plan && user.plan !== 'free' && (
                          <button onClick={() => handleActivatePhotoroom(user)}
                            className={`p-1.5 rounded-lg ${theme.accentText} hover:bg-[#F8FAF8] dark:hover:bg-white/5`} title="Activate PhotoRoom AI license">
                            <Key size={14} />
                          </button>
                        )}
                        <button onClick={() => toggleBlock(user)}
                          className={`p-1.5 rounded-lg transition-colors ${user.blocked ? theme.accentText + ' hover:bg-[#F8FAF8] dark:hover:bg-white/5' : 'text-[#64748B] dark:text-gray-400 hover:bg-[#F8FAF8] dark:hover:bg-white/5'}`}
                          title={user.blocked ? 'Unblock' : 'Block'}>
                          {user.blocked ? <UserCheck size={14} /> : <UserX size={14} />}
                        </button>
                        <button onClick={() => setExpandedUid(isExpanded ? null : user.id)}
                          className={`p-1.5 rounded-lg transition-colors ${isExpanded ? 'bg-green-100 dark:bg-green-900/20 text-green-700 dark:text-green-400' : 'text-[#64748B] dark:text-gray-400 hover:bg-[#F8FAF8] dark:hover:bg-white/5'}`}
                          title={isExpanded ? 'Collapse' : 'Note · Category'}>
                          {isExpanded ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
                        </button>
                        <button onClick={() => handleDeleteUser(user)}
                          className="p-1.5 rounded-lg text-[#64748B] dark:text-gray-400 hover:text-red-500 hover:bg-red-50 dark:hover:bg-red-900/20" title="Delete record">
                          <Trash2 size={14} />
                        </button>
                      </div>
                    </div>

                    {isExpanded && (
                      <>
                        <UserExtras
                          user={user}
                          onSaveNote={(v) => handleSaveNote(user, v)}
                          onSaveCategory={(v) => handleSaveCategory(user, v)}
                        />
                        <div className="mt-4">
                          <UserSubscriptionManager user={user} />
                        </div>
                      </>
                    )}
                  </div>
                );
              })}
              {filteredUsers.length === 0 && <p className="text-center text-sm text-[#64748B] dark:text-gray-400 py-8">No users found.</p>}
            </div>
          )}
        </div>
      )}

      {(tab === 'payments' || tab === 'payment-methods') && (
        <div>
          <div className={`flex gap-1 ${theme.card} p-1 overflow-x-auto mb-4`}>
            {[['payments', 'Requests'], ['payment-methods', 'Methods & Numbers']].map(([id, label]) => (
              <button key={id} onClick={() => setTab(id)} className={`px-3 py-1.5 rounded-lg text-[11px] font-bold uppercase tracking-wider whitespace-nowrap ${tab === id ? theme.pillActive : theme.pillIdle}`}>{label}</button>
            ))}
          </div>
          {tab === 'payment-methods' ? null : (
          <>
          {paymentsLoading ? (
            <div className="flex items-center justify-center py-16"><Loader2 size={24} className={`${theme.accentText} animate-spin`} /></div>
          ) : paymentReqs.length === 0 ? (
            <p className="text-sm text-[#64748B] dark:text-gray-400 text-center py-12">No payment requests yet.</p>
          ) : (
            <div className="space-y-3">
              {paymentReqs.map((p) => {
                const dt = p.createdAt?.toDate?.()?.toLocaleString?.() || '';
                const cls = p.status === 'approved'
                  ? 'bg-green-100 dark:bg-green-900/30 text-green-700 dark:text-green-400'
                  : p.status === 'rejected'
                    ? 'bg-red-100 dark:bg-red-900/30 text-red-700 dark:text-red-400'
                    : 'bg-amber-100 dark:bg-amber-900/30 text-amber-700 dark:text-amber-400';
                return (
                  <div key={p.id} className={`${theme.card} p-4`}>
                    <div className="flex items-start justify-between gap-3 flex-wrap">
                      <div className="min-w-0 flex-1">
                        <p className="text-sm font-bold">{p.planName || p.planId} · {p.methodLabel || p.method}</p>
                        {String(p.planId || '').startsWith('pr-') && (
                          <span className="inline-flex items-center gap-1 mt-1 px-1.5 py-0.5 rounded bg-purple-100 dark:bg-purple-900/30 text-purple-600 dark:text-purple-400 text-[9px] font-bold uppercase tracking-wider">
                            <Puzzle size={9} /> Photoroom
                          </span>
                        )}
                        <p className="text-xs text-[#64748B] dark:text-gray-400 mt-0.5">
                          {p.userEmail || p.uid} · {dt}
                        </p>
                        <div className="grid grid-cols-2 md:grid-cols-4 gap-2 mt-3 text-xs">
                          <Info label="Sender">{p.senderNumber || '—'}</Info>
                          <Info label="TRX">{p.trxId}</Info>
                          <Info label="Amount">{p.amount} {p.currency || 'BDT'}</Info>
                          <Info label="USD">${p.amountUsd ?? '—'}</Info>
                        </div>
                        {p.note && <p className="text-xs text-[#64748B] dark:text-gray-300 mt-2 italic">"{p.note}"</p>}
                        {p.adminNote && <p className="text-xs text-[#64748B] dark:text-gray-400 mt-2">Admin note: {p.adminNote}</p>}
                      </div>
                      <div className="flex flex-col items-end gap-2">
                        <span className={`px-2.5 py-1 rounded-full text-[10px] font-bold uppercase tracking-wider ${cls}`}>{p.status || 'pending'}</span>
                        {p.status !== 'approved' && (
                          <button
                            onClick={async () => {
                              try {
                                const isPhotoroom = String(p.planId || '').startsWith('pr-');
                                const isFlowAi = String(p.planId || '').startsWith('flowai-');
                                const credits = (settingsDraft?.prices || {})[p.planId]?.credits || 0;
                                // Flow AI orders grant nothing automatically —
                                // access is granted from the Flow AI Pro tab.
                                if (!isPhotoroom && !isFlowAi && credits > 0) {
                                  await grantCredits(p.uid, credits);
                                  await setUserPlan(p.uid, p.planId);
                                }
                                await updatePaymentRequest(p.id, { status: 'approved', approvedAt: Date.now(), approvedBy: currentUser?.email });
                                toast.success(isPhotoroom
                                  ? 'Approved — issue the Photoroom license to the buyer.'
                                  : isFlowAi
                                    ? 'Approved — grant the Flow AI Pro access from the Flow AI Pro tab.'
                                    : 'Approved & credits granted.');
                                refreshPayments();
                                refreshUsers();
                              } catch {
                                toast.error('Failed to approve.');
                              }
                            }}
                            className={`px-3 py-1.5 rounded-lg ${theme.primaryBtn} text-white text-[10px] font-bold uppercase tracking-wider inline-flex items-center gap-1`}>
                            <Check size={11} /> Approve
                          </button>
                        )}
                        {p.status !== 'rejected' && (
                          <button
                            onClick={() => {
                              setRejectReason('');
                              setConfirm({ kind: 'reject-payment', payment: p });
                            }}
                            className="px-3 py-1.5 rounded-lg border border-red-200 text-red-500 hover:bg-red-50 dark:hover:bg-red-900/20 text-[10px] font-bold uppercase tracking-wider inline-flex items-center gap-1">
                            <X size={11} /> Reject
                          </button>
                        )}
                        <button
                          onClick={() => setConfirm({ kind: 'delete-payment', payment: p })}
                          className="px-2 py-1 text-[10px] text-[#64748B] dark:text-gray-400 hover:text-red-500 inline-flex items-center gap-1">
                          <Trash2 size={11} /> Delete
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
          </>
          )}
        </div>
      )}

      {(tab === 'payment-methods') && settingsDraft && (
        <div className="space-y-4">
          {/* The Requests / Methods pills bar lives in the payments
              container above — it used to be duplicated here. */}
          <div className={`${theme.card} p-5`}>
            <AdminSectionHeader theme={theme} icon={Wallet} title="Payment Gateways" tagline="Manual (bKash/Nagad) + PipraPay online — on/off toggle. Users will see only enabled gateways at checkout." />
            <div className="grid sm:grid-cols-2 gap-3 mb-4">
              <div className={`flex items-center justify-between p-3 ${theme.inner}`}>
                <div>
                  <p className="text-sm font-bold">Manual (bKash / Nagad)</p>
                  <p className="text-[11px] text-[#64748B] dark:text-gray-400">Send Money + TRX submit</p>
                </div>
                <button onClick={() => setSettingsDraft({ ...settingsDraft, payments: { ...(settingsDraft.payments || {}), gateways: { ...((settingsDraft.payments || {}).gateways || {}), manual: ((settingsDraft.payments || {}).gateways || {}).manual === false } } })} className={`w-10 h-5 rounded-full flex items-center transition-colors ${((settingsDraft.payments || {}).gateways || {}).manual !== false ? theme.toggleOn + ' justify-end' : 'bg-gray-300 dark:bg-gray-700 justify-start'}`}><div className="w-4 h-4 rounded-full bg-white shadow-sm mx-0.5" /></button>
              </div>
              <div className={`flex items-center justify-between p-3 ${theme.inner}`}>
                <div>
                  <p className="text-sm font-bold">PipraPay Online ⚡</p>
                  <p className="text-[11px] text-[#64748B] dark:text-gray-400">Auto checkout + auto activate</p>
                </div>
                <button onClick={() => setSettingsDraft({ ...settingsDraft, payments: { ...(settingsDraft.payments || {}), gateways: { ...((settingsDraft.payments || {}).gateways || {}), piprapay: !((settingsDraft.payments || {}).gateways || {}).piprapay } } })} className={`w-10 h-5 rounded-full flex items-center transition-colors ${((settingsDraft.payments || {}).gateways || {}).piprapay === true ? theme.toggleOn + ' justify-end' : 'bg-gray-300 dark:bg-gray-700 justify-start'}`}><div className="w-4 h-4 rounded-full bg-white shadow-sm mx-0.5" /></button>
              </div>
            </div>
            <div className={`mb-4 p-3 ${theme.inner}`}>
              <label className="block text-xs font-bold uppercase tracking-wider text-[#64748B] dark:text-gray-400 mb-1">PipraPay Base URL (self-hosted panel)</label>
              <input type="text" value={((settingsDraft.payments || {}).piprapay || {}).baseUrl || 'https://paybyplickify.freedev.app'} onChange={(e) => setSettingsDraft({ ...settingsDraft, payments: { ...(settingsDraft.payments || {}), piprapay: { ...((settingsDraft.payments || {}).piprapay || {}), baseUrl: e.target.value } } })} placeholder="https://paybyplickify.freedev.app" className={`w-full px-3 py-2 bg-white dark:bg-[#0F1F16] border border-[#E6EBE8] dark:border-[#1E3327] rounded-[12px] text-[#0B1F14] dark:text-gray-100 text-sm focus:outline-none ${theme.focus}`} />
              <p className="text-[11px] text-[#64748B] dark:text-gray-400 mt-1">API key Vercel env (<span className="font-mono">PIPRAPAY_API_KEY</span>) e thakbe — ekhane kokhono key bosabe na (public document).</p>
            </div>
            <h3 className="text-sm font-bold mb-2">Manual Methods & Numbers</h3>
            <div className="grid md:grid-cols-2 gap-3 mb-4">
              <div><label className="block text-xs font-bold uppercase tracking-wider text-[#64748B] dark:text-gray-400 mb-1">Currency</label><input type="text" value={settingsDraft.payments?.currency || 'BDT'} onChange={(e) => setSettingsDraft({ ...settingsDraft, payments: { ...(settingsDraft.payments || {}), currency: e.target.value } })} className={`w-full px-3 py-2 bg-white dark:bg-[#0F1F16] border border-[#E6EBE8] dark:border-[#1E3327] rounded-[12px] text-[#0B1F14] dark:text-gray-100 text-sm focus:outline-none ${theme.focus}`} /></div>
              <div><label className="block text-xs font-bold uppercase tracking-wider text-[#64748B] dark:text-gray-400 mb-1">USD → BDT rate</label><input type="number" value={settingsDraft.payments?.fxRate || 0} onChange={(e) => setSettingsDraft({ ...settingsDraft, payments: { ...(settingsDraft.payments || {}), fxRate: Number(e.target.value) || 0 } })} className={`w-full px-3 py-2 bg-white dark:bg-[#0F1F16] border border-[#E6EBE8] dark:border-[#1E3327] rounded-[12px] text-[#0B1F14] dark:text-gray-100 text-sm focus:outline-none ${theme.focus}`} /></div>
              <div className="md:col-span-2"><label className="block text-xs font-bold uppercase tracking-wider text-[#64748B] dark:text-gray-400 mb-1">Instructions</label><textarea value={settingsDraft.payments?.instructions || ''} onChange={(e) => setSettingsDraft({ ...settingsDraft, payments: { ...(settingsDraft.payments || {}), instructions: e.target.value } })} rows={3} className={`w-full px-3 py-2 bg-white dark:bg-[#0F1F16] border border-[#E6EBE8] dark:border-[#1E3327] rounded-[12px] text-[#0B1F14] dark:text-gray-100 text-sm focus:outline-none ${theme.focus}`} /></div>
            </div>
            <div className="grid sm:grid-cols-2 gap-3">
              {Object.entries(settingsDraft.payments?.methods || {}).map(([key, cfg]) => (
                <div key={key} className={`p-3 ${theme.inner} space-y-2`}>
                  <div className="flex items-center justify-between">
                    <span className="text-sm font-bold capitalize">{key}</span>
                    <button onClick={() => setSettingsDraft({ ...settingsDraft, payments: { ...settingsDraft.payments, methods: { ...settingsDraft.payments.methods, [key]: { ...(cfg || {}), enabled: !cfg.enabled } } } })} className={`w-10 h-5 rounded-full flex items-center transition-colors ${cfg.enabled !== false ? theme.toggleOn + ' justify-end' : 'bg-gray-300 dark:bg-gray-700 justify-start'}`}><div className="w-4 h-4 rounded-full bg-white shadow-sm mx-0.5" /></button>
                  </div>
                  <div><label className="block text-[10px] font-bold uppercase tracking-wider text-[#64748B] dark:text-gray-400 mb-1">Receiver number</label><input type="text" value={cfg.number || ''} onChange={(e) => setSettingsDraft({ ...settingsDraft, payments: { ...settingsDraft.payments, methods: { ...settingsDraft.payments.methods, [key]: { ...(cfg || {}), number: e.target.value } } } })} placeholder="01XXXXXXXXX" className={`w-full px-3 py-2 bg-white dark:bg-[#0F1F16] border border-[#E6EBE8] dark:border-[#1E3327] rounded-[12px] text-[#0B1F14] dark:text-gray-100 text-sm focus:outline-none ${theme.focus}`} /></div>
                </div>
              ))}
            </div>
          </div>
          <button onClick={handleSaveSettings} disabled={savingSettings} className={`inline-flex items-center gap-1.5 px-5 py-2.5 rounded-xl ${theme.primaryBtn} text-white text-xs font-bold uppercase tracking-wider transition-all ${ADMIN_DISABLED_BTN}`}>
            {savingSettings ? <Loader2 size={12} className="animate-spin" /> : <Save size={12} />} Save
          </button>
        </div>
      )}

      {(tab === 'pricing-tiers') && settingsDraft && (
        <div className="space-y-4">
          <div className={`${theme.card} p-5`}>
            <AdminSectionHeader theme={theme} icon={Coins} title="Pricing Tiers" tagline="Manage all pricing plans here. This is the single source of truth for the Free tier and the BDT plans (Starter, Pro, Growth, Scale, Student)." />
          </div>
          <PricingTiersEditor
            freePlan={settingsDraft.freePlan}
            prices={settingsDraft.prices}
            onChangeFreePlan={(next) => setSettingsDraft({ ...settingsDraft, freePlan: next })}
            onChangePrices={(next) => setSettingsDraft({ ...settingsDraft, prices: next })}
          />
          <PlanMigrationCard
            users={users}
            settingsDraft={settingsDraft}
            setSettingsDraft={setSettingsDraft}
            originalPlanIds={originalPlanIds}
            onPricesSaved={(nextIds) => { setOriginalPlanIds(nextIds); refreshSettings(); }}
            refreshUsers={refreshUsers}
          />
          <button onClick={handleSaveSettings} disabled={savingSettings} className={`inline-flex items-center gap-1.5 px-5 py-2.5 rounded-xl ${theme.primaryBtn} text-white text-xs font-bold uppercase tracking-wider transition-all ${ADMIN_DISABLED_BTN}`}>
            {savingSettings ? <Loader2 size={12} className="animate-spin" /> : <Save size={12} />} Save Pricing
          </button>
        </div>
      )}

      {(tab === 'notifications' || tab === 'notification-settings') && settingsDraft && (
        <NotificationsTab settingsDraft={settingsDraft} setSettingsDraft={setSettingsDraft} />
      )}

      {(tab === 'tools' || tab === 'tools-all' || tab === 'tools-active' || tab === 'tools-inactive' || tab === 'tools-external') && settingsDraft && (
        <div className="space-y-4">
          <div className={`flex gap-1 ${theme.card} p-1 overflow-x-auto`}>
            {[['tools', 'All'], ['tools-active', 'Active'], ['tools-inactive', 'Inactive'], ['tools-external', 'External']].map(([id, label]) => (
              <button key={id} onClick={() => setTab(id)} className={`px-3 py-1.5 rounded-lg text-[11px] font-bold uppercase tracking-wider whitespace-nowrap ${tab === id || (tab === 'tools-all' && id === 'tools') ? theme.pillActive : theme.pillIdle}`}>{label}</button>
            ))}
          </div>
          <p className="text-[11px] text-[#64748B] dark:text-gray-400">New tools are code-defined and ship with deploys — enable, price and order them here once they exist.</p>
          {tab === 'tools-external' ? (
            <div className={`${theme.card} p-5 space-y-4`}>
              <AdminSectionHeader theme={theme} icon={ExternalLink} title="External Tools (site config theke ekhane)" tagline="PixelBoost (upscaler) + Stock Builder external links + position. Save korle Topbar/ToolNav e live hobe." />
              <div className="grid md:grid-cols-2 gap-3">
                <div className={`p-3 ${theme.inner} space-y-2`}>
                  <p className="text-sm font-bold">Image Upscaler (PixelBoost)</p>
                  <label className="flex items-center gap-2 text-xs"><input type="checkbox" checked={settingsDraft.header?.upscaler?.enabled === true} onChange={(e) => setSettingsDraft({ ...settingsDraft, header: { ...(settingsDraft.header || {}), upscaler: { ...(settingsDraft.header?.upscaler || {}), enabled: e.target.checked } } })} className="accent-green-500" /> Enabled</label>
                  <input type="text" value={settingsDraft.header?.upscaler?.url || ''} onChange={(e) => setSettingsDraft({ ...settingsDraft, header: { ...(settingsDraft.header || {}), upscaler: { ...(settingsDraft.header?.upscaler || {}), url: e.target.value } } })} placeholder="https://..." className={`w-full px-3 py-2 bg-white dark:bg-[#0F1F16] border border-[#E6EBE8] dark:border-[#1E3327] rounded-[12px] text-[#0B1F14] dark:text-gray-100 text-sm focus:outline-none ${theme.focus}`} />
                  <input type="text" value={settingsDraft.header?.upscaler?.label || ''} onChange={(e) => setSettingsDraft({ ...settingsDraft, header: { ...(settingsDraft.header || {}), upscaler: { ...(settingsDraft.header?.upscaler || {}), label: e.target.value } } })} placeholder="Label" className={`w-full px-3 py-2 bg-white dark:bg-[#0F1F16] border border-[#E6EBE8] dark:border-[#1E3327] rounded-[12px] text-[#0B1F14] dark:text-gray-100 text-sm focus:outline-none ${theme.focus}`} />
                  <div><label className="block text-[10px] font-bold uppercase tracking-wider text-[#64748B] dark:text-gray-400 mb-1">Position (order)</label><input type="number" value={Number(settingsDraft.header?.upscaler?.order) || 0} onChange={(e) => setSettingsDraft({ ...settingsDraft, header: { ...(settingsDraft.header || {}), upscaler: { ...(settingsDraft.header?.upscaler || {}), order: Number(e.target.value) || 0 } } })} className="w-24 px-2 py-1 rounded-[12px] border border-[#E6EBE8] dark:border-[#1E3327] bg-white dark:bg-[#0F1F16] text-xs text-[#0B1F14] dark:text-gray-100" /></div>
                </div>
                <div className={`p-3 ${theme.inner} space-y-2`}>
                  <p className="text-sm font-bold">Stock Image Builder (separate directory)</p>
                  <label className="flex items-center gap-2 text-xs"><input type="checkbox" checked={settingsDraft.header?.stockBuilder?.enabled === true} onChange={(e) => setSettingsDraft({ ...settingsDraft, header: { ...(settingsDraft.header || {}), stockBuilder: { ...(settingsDraft.header?.stockBuilder || {}), enabled: e.target.checked } } })} className="accent-green-500" /> Enabled (external link)</label>
                  <input type="text" value={settingsDraft.header?.stockBuilder?.url || ''} onChange={(e) => setSettingsDraft({ ...settingsDraft, header: { ...(settingsDraft.header || {}), stockBuilder: { ...(settingsDraft.header?.stockBuilder || {}), url: e.target.value } } })} placeholder="https://stock.csvtree.pro.bd" className={`w-full px-3 py-2 bg-white dark:bg-[#0F1F16] border border-[#E6EBE8] dark:border-[#1E3327] rounded-[12px] text-[#0B1F14] dark:text-gray-100 text-sm focus:outline-none ${theme.focus}`} />
                  <input type="text" value={settingsDraft.header?.stockBuilder?.label || ''} onChange={(e) => setSettingsDraft({ ...settingsDraft, header: { ...(settingsDraft.header || {}), stockBuilder: { ...(settingsDraft.header?.stockBuilder || {}), label: e.target.value } } })} placeholder="Label" className={`w-full px-3 py-2 bg-white dark:bg-[#0F1F16] border border-[#E6EBE8] dark:border-[#1E3327] rounded-[12px] text-[#0B1F14] dark:text-gray-100 text-sm focus:outline-none ${theme.focus}`} />
                  <div><label className="block text-[10px] font-bold uppercase tracking-wider text-[#64748B] dark:text-gray-400 mb-1">Position (order)</label><input type="number" value={Number(settingsDraft.header?.stockBuilder?.order) || 0} onChange={(e) => setSettingsDraft({ ...settingsDraft, header: { ...(settingsDraft.header || {}), stockBuilder: { ...(settingsDraft.header?.stockBuilder || {}), order: Number(e.target.value) || 0 } } })} className="w-24 px-2 py-1 rounded-[12px] border border-[#E6EBE8] dark:border-[#1E3327] bg-white dark:bg-[#0F1F16] text-xs text-[#0B1F14] dark:text-gray-100" /></div>
                  <p className="text-[11px] text-[#64748B] dark:text-gray-400">Main site e sudhu link thakbe — full control (free/pro/disabled) Tools gating thekei hobe.</p>
                </div>
              </div>
              <button onClick={handleSaveSettings} disabled={savingSettings} className={`inline-flex items-center gap-1.5 px-5 py-2.5 rounded-xl ${theme.primaryBtn} text-white text-xs font-bold uppercase tracking-wider ${ADMIN_DISABLED_BTN}`}>{savingSettings ? <Loader2 size={12} className="animate-spin" /> : <Save size={12} />} Save external links</button>
            </div>
          ) : (
            <ToolsConfigTab
              settingsDraft={settingsDraft}
              setSettingsDraft={setSettingsDraft}
              onSave={handleSaveSettings}
              saving={savingSettings}
              filter={tab === 'tools-active' ? 'active' : tab === 'tools-inactive' ? 'inactive' : 'all'}
            />
          )}
        </div>
      )}

      {tab === 'adobe-tracker' && settingsDraft && (
        <AdobeTrackerTab
          settingsDraft={settingsDraft}
          setSettingsDraft={setSettingsDraft}
          onSave={handleSaveSettings}
          saving={savingSettings}
        />
      )}

      {tab === 'extensions' && (
        <ExtensionsTab />
      )}

      {tab === 'credits-alignment' && settingsDraft && (
        <div className="space-y-4">
          <div className={`${theme.card} p-5`}>
            <AdminSectionHeader theme={theme} icon={Coins} title="Credits & Costs — Credit Rules" tagline="Default credits for new users, what one generation costs, and how monthly credit resets behave. Save korle live. Per-tool access and cost live in the Tools tab — this page no longer duplicates them." />
            <div className="grid md:grid-cols-3 gap-3">
              <div><label className="block text-xs font-bold uppercase tracking-wider text-[#64748B] dark:text-gray-400 mb-1">Default credits (new user)</label><input type="number" value={settingsDraft.defaultCredits ?? 0} onChange={(e) => setSettingsDraft({ ...settingsDraft, defaultCredits: Number(e.target.value) || 0 })} className={`w-full px-3 py-2 bg-white dark:bg-[#0F1F16] border border-[#E6EBE8] dark:border-[#1E3327] rounded-[12px] text-[#0B1F14] dark:text-gray-100 text-sm focus:outline-none ${theme.focus}`} /></div>
              <div><label className="block text-xs font-bold uppercase tracking-wider text-[#64748B] dark:text-gray-400 mb-1">Credits per generation</label><input type="number" value={settingsDraft.generationCost ?? 0} onChange={(e) => setSettingsDraft({ ...settingsDraft, generationCost: Number(e.target.value) || 0 })} className={`w-full px-3 py-2 bg-white dark:bg-[#0F1F16] border border-[#E6EBE8] dark:border-[#1E3327] rounded-[12px] text-[#0B1F14] dark:text-gray-100 text-sm focus:outline-none ${theme.focus}`} /></div>
              <div><label className="block text-xs font-bold uppercase tracking-wider text-[#64748B] dark:text-gray-400 mb-1">Reset mode</label><select value={settingsDraft.creditReset?.mode || 'off'} onChange={(e) => setSettingsDraft({ ...settingsDraft, creditReset: { ...(settingsDraft.creditReset || {}), mode: e.target.value } })} className="w-full px-3 py-2 bg-white dark:bg-[#0F1F16] border border-[#E6EBE8] dark:border-[#1E3327] rounded-[12px] text-[#0B1F14] dark:text-gray-100 text-sm"><option value="off">Off</option><option value="daily">Daily</option><option value="monthly">Monthly</option></select></div>
            </div>
            <p className="text-[11px] text-[#64748B] dark:text-gray-400 mt-3">Per-plan credit resets (amount / strategy) are configured per plan in the Pricing Tiers editor.</p>
          </div>
          <button onClick={handleSaveSettings} disabled={savingSettings} className={`inline-flex items-center gap-1.5 px-5 py-2.5 rounded-xl ${theme.primaryBtn} text-white text-xs font-bold uppercase tracking-wider ${ADMIN_DISABLED_BTN}`}>{savingSettings ? <Loader2 size={12} className="animate-spin" /> : <Save size={12} />} Save credits</button>
        </div>
      )}

      {(tab === 'ai-providers' || tab === 'ai-api-config' || tab === 'ai-models' || tab === 'ai-default-provider' || tab === 'ai-api-mode' || tab === 'ai-onboarding') && settingsDraft && (
        <div className="space-y-4">
          <div className={`flex gap-1 ${theme.card} p-1 overflow-x-auto`}>
            {[['ai-providers', 'Providers'], ['ai-api-mode', 'API Mode'], ['ai-api-config', 'API Configuration'], ['ai-models', 'Models'], ['ai-default-provider', 'Default Provider'], ['ai-onboarding', 'API Onboarding']].map(([id, label]) => (
              <button key={id} onClick={() => setTab(id)} className={`px-3 py-1.5 rounded-lg text-[11px] font-bold uppercase tracking-wider whitespace-nowrap ${tab === id ? theme.pillActive : theme.pillIdle}`}>{label}</button>
            ))}
          </div>
          <div className={`${theme.card} p-5`}>
            <AdminSectionHeader theme={theme} icon={Cpu} title={`AI Providers — ${tab === 'ai-api-mode' ? 'API Mode' : tab === 'ai-api-config' ? 'API Configuration' : tab === 'ai-models' ? 'Models' : tab === 'ai-default-provider' ? 'Default Provider' : tab === 'ai-onboarding' ? 'API Onboarding' : 'Providers'}`} tagline="AI Providers are separate from System Settings so tool configuration stays logically clean." />
            {tab === 'ai-api-mode' ? (
              <ApiModeSelector
                value={settingsDraft.apiMode}
                onChange={(mode) => setSettingsDraft({ ...settingsDraft, apiMode: mode })}
              />
            ) : tab === 'ai-api-config' ? (
              <TierApiKeysCard />
            ) : tab === 'ai-models' ? (
              <div className="space-y-2">
                {PROVIDERS.map((p) => (
                  <div key={p.id} className={`p-3 ${theme.inner} flex items-center justify-between`}>
                    <div><p className="text-sm font-bold">{p.name}</p><p className="text-xs text-[#64748B] dark:text-gray-400 font-mono">{p.model}</p></div>
                    <span className={`text-[10px] px-2 py-1 rounded-full font-bold uppercase ${settingsDraft.aiProviders?.[p.id] !== false ? 'bg-green-100 dark:bg-green-900/30 text-green-700 dark:text-green-400' : 'bg-gray-200 dark:bg-gray-700 text-[#64748B] dark:text-gray-400'}`}>{settingsDraft.aiProviders?.[p.id] !== false ? 'On' : 'Off'}</span>
                  </div>
                ))}
              </div>
            ) : tab === 'ai-default-provider' ? (
              <div className="space-y-3">
                <label className="block text-xs font-bold uppercase tracking-wider text-[#0B1F14] dark:text-gray-100">Default Provider</label>
                <select value={settingsDraft.aiProviders?.defaultProvider || ''} onChange={(e) => setSettingsDraft({ ...settingsDraft, aiProviders: { ...(settingsDraft.aiProviders || {}), defaultProvider: e.target.value } })} className="w-full px-3 py-2 bg-white dark:bg-[#0F1F16] border border-[#E6EBE8] dark:border-[#1E3327] rounded-[12px] text-[#0B1F14] dark:text-gray-100 text-sm">
                  <option value="">— Auto —</option>
                  {PROVIDERS.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
                </select>
              </div>
            ) : tab === 'ai-onboarding' ? (
              <ApiOnboardingAdminCard
                draft={settingsDraft}
                setDraft={setSettingsDraft}
                poolStats={poolStats}
                poolLoading={poolLoading}
                poolError={poolError}
                onDisablePoolKey={handleDisablePoolKey}
                dailyStats={dailyStats}
                dailyStatsLoading={dailyStatsLoading}
                dailyStatsError={dailyStatsError}
                backfillResult={backfillResult}
                backfillRunning={backfillRunning}
                onRunBackfill={handleRunBackfill}
              />
            ) : (
              <div className="grid sm:grid-cols-2 gap-2">
                {PROVIDERS.map((p) => {
                  const enabled = settingsDraft.aiProviders?.[p.id] !== false;
                  const tier = settingsDraft.providerAccess?.[p.id] === 'pro' ? 'pro' : 'free';
                  return (
                    <div key={p.id} className={`p-3 rounded-lg border ${enabled ? 'bg-green-50 dark:bg-green-900/20 border-green-300 dark:border-green-700' : theme.inner + ' opacity-60'}`}>
                      <div className="flex items-start justify-between gap-2">
                        <div><p className="text-sm font-bold">{p.name}</p><p className="text-xs text-[#64748B] dark:text-gray-400 font-mono">{p.model}</p></div>
                        <button onClick={() => setSettingsDraft({ ...settingsDraft, aiProviders: { ...(settingsDraft.aiProviders || {}), [p.id]: !enabled } })} className={`text-[9px] font-bold uppercase px-2 py-0.5 rounded ${enabled ? theme.pillActive : 'bg-gray-300 dark:bg-gray-700 text-gray-600 dark:text-gray-300'}`}>{enabled ? 'On' : 'Off'}</button>
                      </div>
                      <div className="flex items-center gap-1 mt-2">
                        <button onClick={() => setSettingsDraft({ ...settingsDraft, providerAccess: { ...(settingsDraft.providerAccess || {}), [p.id]: 'free' } })} className={`flex-1 px-2 py-1 rounded text-[10px] font-bold uppercase ${tier === 'free' ? (enabled ? theme.pillActive : 'bg-gray-300 dark:bg-gray-700 text-gray-600 dark:text-gray-300') : 'bg-white dark:bg-[#0F1F16] text-[#64748B] dark:text-gray-400 border border-[#E6EBE8] dark:border-[#1E3327]'}`}>Free</button>
                        <button onClick={() => setSettingsDraft({ ...settingsDraft, providerAccess: { ...(settingsDraft.providerAccess || {}), [p.id]: 'pro' } })} className={`flex-1 px-2 py-1 rounded text-[10px] font-bold uppercase ${tier === 'pro' ? (enabled ? 'bg-purple-600 text-white' : 'bg-gray-300 dark:bg-gray-700 text-gray-600 dark:text-gray-300') : 'bg-white dark:bg-[#0F1F16] text-[#64748B] dark:text-gray-400 border border-[#E6EBE8] dark:border-[#1E3327]'}`}>Pro</button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
          {/* No Save button on API Configuration: the tier-keys card
              saves each key immediately (same pattern as the Adobe
              Tracker pool card in the Tools tab). */}
          {tab !== 'ai-api-config' && (
            <button onClick={handleSaveSettings} disabled={savingSettings} className={`inline-flex items-center gap-1.5 px-5 py-2.5 rounded-xl ${theme.primaryBtn} text-white text-xs font-bold uppercase tracking-wider ${ADMIN_DISABLED_BTN}`}>{savingSettings ? <Loader2 size={12} className="animate-spin" /> : <Save size={12} />} Save providers</button>
          )}
        </div>
      )}



      {(tab === 'system-status') && (
        <div className="space-y-4">
          <div className={`${theme.card} p-5`}>
            <AdminSectionHeader theme={theme} icon={Monitor} title="System Status" />
            <div className="grid md:grid-cols-3 gap-3">
              <StatCard label="Users" value={stats.total} icon={<UsersIcon size={16}/>} color="green" />
              <StatCard label="Paid" value={stats.paid} icon={<Crown size={16}/>} color="yellow" />
              <StatCard label="Blocked" value={stats.blocked} icon={<Ban size={16}/>} color="red" />
            </div>
            <div className="grid md:grid-cols-3 gap-3 mt-3">
              <StatCard label="Generations" value={stats.totalGen} icon={<Sparkles size={16}/>} color="cyan" />
              <StatCard label="Credits in Circulation" value={stats.totalCredits} icon={<Coins size={16}/>} color="indigo" />
              <StatCard label="Total Earn" value={`৳${stats.totalEarnBDT.toLocaleString()} / $${stats.totalEarnUSD.toLocaleString()}`} icon={<Wallet size={16}/>} color="violet" sub={`${paymentReqs.filter((p) => p.status === 'approved').length} approved`} />
            </div>
            <div className={`mt-4 p-3 ${theme.inner}`}>
              <p className="text-xs font-mono">Build: {typeof window !== 'undefined' ? window.location.hostname : 'csvtree'} · Env: {process.env.NODE_ENV} · Firebase: csvtree</p>
            </div>
          </div>
        </div>
      )}

      {tab === 'usefullinks' && (
        <UsefulLinksTab />
      )}

      {tab === 'photoroom' && (
        <PhotoroomAdminTab />
      )}

      {tab === 'flow-ai-pro' && (
        <FlowAiProAdminTab />
      )}

      {tab === 'master-prompts' && currentUser && (
        <MasterPromptsTab currentUser={currentUser} />
      )}

      {tab === 'tool-guides' && (
        <ToolGuidesAdminTab />
      )}

      {tab === 'embed' && settingsDraft && (
        <div className="space-y-4">
          <div className={`${theme.card} p-5`}>
            <AdminSectionHeader theme={theme} icon={FileImage} title="Embed Metadata" tagline="Control who can use Embed + ZIP download and which file types support metadata embedding." />
            <div className="mt-4 space-y-4">
              <div>
                <label className="text-xs font-bold text-[#0B1F14] dark:text-gray-100">Allowed tiers
                  <select value={settingsDraft.embedConfig?.tier || settingsDraft.embedTier || 'all'} onChange={(e) => setSettingsDraft({ ...settingsDraft, embedConfig: { ...(settingsDraft.embedConfig || {}), tier: e.target.value }, embedTier: e.target.value })} className="ml-2 px-2 py-1 rounded-lg border border-[#E6EBE8] dark:border-[#1E3327] bg-white dark:bg-[#0F1F16] text-xs text-[#0B1F14] dark:text-gray-100">
                    <option value="all">All users</option>
                    <option value="free">Free and above</option>
                    <option value="pro">Pro and above (pro/plus)</option>
                    <option value="plus">Plus only</option>
                    <option value="none">Disabled for all</option>
                  </select>
                </label>
              </div>
              <div>
                <p className="text-xs font-bold text-[#0B1F14] dark:text-gray-100 mb-2">File types</p>
                <p className="text-[11px] text-[#64748B] dark:text-gray-400 mb-2">Toggle which file types get metadata embedded (Title, Description, Keywords). Disabled types are included in ZIP but without metadata.</p>
                <div className="grid grid-cols-3 sm:grid-cols-6 gap-2">
                  {[
                    { key: 'jpg', label: 'JPG', ext: '.jpg/.jpeg' },
                    { key: 'png', label: 'PNG', ext: '.png' },
                    { key: 'svg', label: 'SVG', ext: '.svg' },
                    { key: 'pdf', label: 'PDF', ext: '.pdf' },
                    { key: 'eps', label: 'EPS', ext: '.eps' },
                    { key: 'ai', label: 'AI', ext: '.ai' },
                  ].map(({ key, label, ext }) => {
                    const types = settingsDraft.embedConfig?.types || { jpg: true, png: true, svg: true, pdf: true, eps: true, ai: true };
                    const checked = types[key] !== false;
                    return (
                      <button key={key} type="button" onClick={() => {
                        const newTypes = { ...(types), [key]: !checked };
                        setSettingsDraft({ ...settingsDraft, embedConfig: { ...(settingsDraft.embedConfig || {}), types: newTypes } });
                      }} className={`flex flex-col items-center gap-0.5 px-3 py-2 rounded-lg border text-xs font-bold transition-all ${checked ? 'bg-amber-50 dark:bg-amber-900/20 border-amber-300 dark:border-amber-700 text-amber-700 dark:text-amber-300' : 'bg-[#F8FAF8] dark:bg-[#0F1F16] border-[#E6EBE8] dark:border-[#1E3327] text-[#64748B] dark:text-gray-400'}`}>
                        <span>{label}</span>
                        <span className="text-[9px] font-normal opacity-60">{ext}</span>
                        <span className={`mt-0.5 w-6 h-3.5 rounded-full relative transition-colors ${checked ? theme.toggleOn : 'bg-gray-300 dark:bg-gray-600'}`}>
                          <span className={`absolute top-0.5 w-2.5 h-2.5 rounded-full bg-white shadow transition-transform ${checked ? 'left-3' : 'left-0.5'}`} />
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
              <p className="text-[11px] text-[#64748B] dark:text-gray-400">CSV export is always available. Embed writes Title/Description/Keywords into file metadata (EXIF for JPG, tEXt for PNG, XMP for SVG/EPS/AI, pdf-lib for PDF).</p>
            </div>
            <div className="mt-4 pt-3 border-t border-gray-100 dark:border-gray-800">
              <button onClick={handleSaveSettings} disabled={savingSettings} className={`inline-flex items-center gap-1.5 px-5 py-2.5 rounded-xl ${theme.primaryBtn} text-white text-xs font-bold uppercase tracking-wider transition-all ${ADMIN_DISABLED_BTN}`}>
                {savingSettings ? <Loader2 size={12} className="animate-spin" /> : <Save size={12} />} Save embed settings
              </button>
            </div>
          </div>
        </div>
      )}

      {tab === 'chatbot' && settingsDraft && (
        <div className="space-y-4">
          <div className={`${theme.card} p-5`}>
            <AdminSectionHeader theme={theme} icon={MessageCircle} title="AI Chatbot" tagline="Floating AI assistant widget on marketing pages. Uses OpenAI-compatible API (OpenAI, Groq, Mistral, etc.)." />
            <div className="mt-4 space-y-4">
              <div className="flex items-center gap-3">
                <label className="text-xs font-bold text-[#0B1F14] dark:text-gray-100">Enabled</label>
                <button type="button" onClick={() => setSettingsDraft({ ...settingsDraft, chatbot: { ...(settingsDraft.chatbot || {}), enabled: !(settingsDraft.chatbot?.enabled) } })}
                  className={`relative w-10 h-5 rounded-full transition-colors ${settingsDraft.chatbot?.enabled ? theme.toggleOn : 'bg-gray-300 dark:bg-gray-600'}`}>
                  <span className={`absolute top-0.5 w-4 h-4 rounded-full bg-white shadow transition-transform ${settingsDraft.chatbot?.enabled ? 'left-5' : 'left-0.5'}`} />
                </button>
              </div>
              <div className="grid md:grid-cols-2 gap-4">
                <div>
                  <label className="text-[10px] font-bold uppercase tracking-wider text-[#64748B] dark:text-gray-400 mb-1 block">Bot Name</label>
                  <input type="text" value={settingsDraft.chatbot?.name || ''} onChange={(e) => setSettingsDraft({ ...settingsDraft, chatbot: { ...(settingsDraft.chatbot || {}), name: e.target.value } })}
                    className="w-full px-3 py-2 rounded-lg border border-[#E6EBE8] dark:border-[#1E3327] bg-white dark:bg-[#0F1F16] text-xs text-[#0B1F14] dark:text-gray-100" placeholder="CSV Tree Assistant" />
                </div>
                <div>
                  <label className="text-[10px] font-bold uppercase tracking-wider text-[#64748B] dark:text-gray-400 mb-1 block">Welcome Message</label>
                  <input type="text" value={settingsDraft.chatbot?.welcomeMessage || ''} onChange={(e) => setSettingsDraft({ ...settingsDraft, chatbot: { ...(settingsDraft.chatbot || {}), welcomeMessage: e.target.value } })}
                    className="w-full px-3 py-2 rounded-lg border border-[#E6EBE8] dark:border-[#1E3327] bg-white dark:bg-[#0F1F16] text-xs text-[#0B1F14] dark:text-gray-100" placeholder="Hi! How can I help?" />
                </div>
              </div>
              <div>
                <label className="text-[10px] font-bold uppercase tracking-wider text-[#64748B] dark:text-gray-400 mb-1 block">System Instruction</label>
                <textarea value={settingsDraft.chatbot?.systemInstruction || ''} onChange={(e) => setSettingsDraft({ ...settingsDraft, chatbot: { ...(settingsDraft.chatbot || {}), systemInstruction: e.target.value } })}
                  rows={3} className="w-full px-3 py-2 rounded-lg border border-[#E6EBE8] dark:border-[#1E3327] bg-white dark:bg-[#0F1F16] text-xs text-[#0B1F14] dark:text-gray-100 resize-none" placeholder="You are a helpful assistant for CSV Tree..." />
              </div>
              <div className="grid md:grid-cols-2 gap-4">
                <div>
                  <label className="text-[10px] font-bold uppercase tracking-wider text-[#64748B] dark:text-gray-400 mb-1 block">Provider</label>
                  <select value={settingsDraft.chatbot?.provider || 'openai'} onChange={(e) => {
                    const prov = e.target.value;
                    const defaultModels = { openai: 'gpt-4o-mini', groq: 'llama-3.1-8b-instant', mistral: 'mistral-small-latest', openrouter: 'google/gemma-4-26b-a4b-it:free', gemini: 'gemini-2.0-flash' };
                    setSettingsDraft({ ...settingsDraft, chatbot: { ...(settingsDraft.chatbot || {}), provider: prov, model: defaultModels[prov] || 'gpt-4o-mini' } });
                  }}
                    className="w-full px-3 py-2 rounded-lg border border-[#E6EBE8] dark:border-[#1E3327] bg-white dark:bg-[#0F1F16] text-xs text-[#0B1F14] dark:text-gray-100">
                    <option value="openai">OpenAI</option>
                    <option value="groq">Groq</option>
                    <option value="mistral">Mistral</option>
                    <option value="openrouter">OpenRouter</option>
                    <option value="gemini">Gemini (OpenAI compat)</option>
                  </select>
                  <p className="text-[9px] text-[#64748B] dark:text-gray-400 mt-1">Model auto-selected: {settingsDraft.chatbot?.model || 'gpt-4o-mini'}</p>
                </div>
                <div>
                  <label className="text-[10px] font-bold uppercase tracking-wider text-[#64748B] dark:text-gray-400 mb-1 block">API Key</label>
                  <input type="password" value={settingsDraft.chatbot?.apiKey || ''} onChange={(e) => setSettingsDraft({ ...settingsDraft, chatbot: { ...(settingsDraft.chatbot || {}), apiKey: e.target.value } })}
                    className="w-full px-3 py-2 rounded-lg border border-[#E6EBE8] dark:border-[#1E3327] bg-white dark:bg-[#0F1F16] text-xs text-[#0B1F14] dark:text-gray-100" placeholder="sk-..." />
                </div>
              </div>
              <div>
                <label className="text-[10px] font-bold uppercase tracking-wider text-[#64748B] dark:text-gray-400 mb-1 block">Suggested Questions (one per line)</label>
                <textarea value={(settingsDraft.chatbot?.suggestedQuestions || []).join('\n')} onChange={(e) => setSettingsDraft({ ...settingsDraft, chatbot: { ...(settingsDraft.chatbot || {}), suggestedQuestions: e.target.value.split('\n').filter(Boolean) } })}
                  rows={4} className="w-full px-3 py-2 rounded-lg border border-[#E6EBE8] dark:border-[#1E3327] bg-white dark:bg-[#0F1F16] text-xs text-[#0B1F14] dark:text-gray-100 resize-none" placeholder={"How do I generate metadata?\nWhat file formats are supported?"} />
              </div>
              <div>
                <label className="text-[10px] font-bold uppercase tracking-wider text-[#64748B] dark:text-gray-400 mb-1 block">Max conversation messages</label>
                <input type="number" min={5} max={50} value={settingsDraft.chatbot?.maxMessages || 20} onChange={(e) => setSettingsDraft({ ...settingsDraft, chatbot: { ...(settingsDraft.chatbot || {}), maxMessages: Number(e.target.value) } })}
                  className="w-24 px-3 py-2 rounded-lg border border-[#E6EBE8] dark:border-[#1E3327] bg-white dark:bg-[#0F1F16] text-xs text-[#0B1F14] dark:text-gray-100" />
              </div>
            </div>
            <div className="mt-4 pt-3 border-t border-gray-100 dark:border-gray-800">
              <button onClick={handleSaveSettings} disabled={savingSettings} className={`inline-flex items-center gap-1.5 px-5 py-2.5 rounded-xl ${theme.primaryBtn} text-white text-xs font-bold uppercase tracking-wider transition-all ${ADMIN_DISABLED_BTN}`}>
                {savingSettings ? <Loader2 size={12} className="animate-spin" /> : <Save size={12} />} Save chatbot settings
              </button>
            </div>
          </div>
        </div>
      )}

      {tab === 'reports' && (
        <div className="space-y-4">
          <div className={`${theme.card} p-5`}>
            <AdminSectionHeader theme={theme} icon={Activity} title="Per-user credit spend" tagline="Kon user koto credit spend korse — top spenders first. Live users list theke." />
            <div className="overflow-x-auto">
              <table className="w-full text-sm tabular-nums text-[#0B1F14] dark:text-gray-100">
                <thead className="text-left text-[10px] font-bold uppercase tracking-wider text-[#94A3B8] dark:text-gray-500">
                  <tr><th className="px-2 py-2">User</th><th className="px-2 py-2">Plan</th><th className="px-2 py-2 text-right">Used</th><th className="px-2 py-2 text-right">Balance</th><th className="px-2 py-2 text-right">Gens</th></tr>
                </thead>
                <tbody>
                  {[...users].sort((a, b) => (Number(b.creditsUsed) || 0) - (Number(a.creditsUsed) || 0)).slice(0, 15).map((u) => (
                    <tr key={u.id} className="border-t border-[#E6EBE8] dark:border-[#1E3327] hover:bg-[#F8FDF9] dark:hover:bg-white/5">
                      <td className="px-2 py-2 truncate max-w-[200px]">{u.displayName || u.email}</td>
                      <td className="px-2 py-2"><span className="text-[10px] px-1.5 py-0.5 rounded bg-gray-100 dark:bg-gray-700 font-bold uppercase">{u.plan || 'free'}</span></td>
                      <td className="px-2 py-2 text-right font-bold">{Number(u.creditsUsed) || 0}</td>
                      <td className="px-2 py-2 text-right">{Number(u.credits) || 0}</td>
                      <td className="px-2 py-2 text-right">{Number(u.generations) || 0}</td>
                    </tr>
                  ))}
                  {users.length === 0 && <tr><td colSpan={5} className="px-2 py-6 text-center text-sm text-[#64748B] dark:text-gray-400">No users yet.</td></tr>}
                </tbody>
              </table>
            </div>
          </div>
          <ReportsTab />
        </div>
      )}

      {tab === 'announcements' && settingsDraft && (
        <div className="space-y-4">
          <div className={`${theme.card} p-5`}>
            <AdminSectionHeader theme={theme} icon={Megaphone} title="Site banner" tagline="Shown at the top of the dashboard for everyone. Leave empty to hide." />
            <textarea
              value={settingsDraft.announcement || ''}
              onChange={(e) => setSettingsDraft({ ...settingsDraft, announcement: e.target.value })}
              placeholder="e.g. New: Image-to-Prompt is now 30% faster. Top-up credits at 20% off this week."
              rows={4}
              className={`w-full px-3 py-2.5 bg-white dark:bg-[#0F1F16] border border-[#E6EBE8] dark:border-[#1E3327] rounded-[12px] text-[#0B1F14] dark:text-gray-100 text-sm focus:outline-none ${theme.focus} transition-all resize-none`}
            />
            <button onClick={handleSaveSettings} disabled={savingSettings}
              className={`mt-3 inline-flex items-center gap-1.5 px-4 py-2 rounded-lg ${theme.primaryBtn} text-white text-xs font-bold uppercase tracking-wider transition-all ${ADMIN_DISABLED_BTN}`}>
              {savingSettings ? <Loader2 size={12} className="animate-spin" /> : <Save size={12} />}
              Save
            </button>
          </div>
        </div>
      )}



      {tab === 'messages' && (
        <div>
          {messagesLoading ? (
            <div className="flex items-center justify-center py-16">
              <Loader2 size={24} className={`${theme.accentText} animate-spin`} />
            </div>
          ) : messages.length === 0 ? (
            <p className="text-sm text-[#64748B] dark:text-gray-400 text-center py-12">No contact messages yet.</p>
          ) : (
            <div className="space-y-3">
              {messages.map((m) => (
                <div key={m.id} className={`${theme.card} p-4`}>
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-semibold">{m.subject || '(no subject)'}</p>
                      <p className="text-xs text-[#64748B] dark:text-gray-400 mt-0.5">From {m.name} &lt;{m.email}&gt; · {m.createdAt?.toDate?.()?.toLocaleString?.() || ''}</p>
                      <p className="text-sm text-[#0B1F14] dark:text-gray-100 mt-2 whitespace-pre-wrap">{m.body}</p>
                    </div>
                    <button onClick={() => handleDeleteMessage(m)}
                      className="p-1.5 rounded text-[#64748B] dark:text-gray-400 hover:text-red-500 transition-colors"
                      title="Delete">
                      <Trash2 size={14} />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

            </>
          )}
          </ErrorBoundary>
          </div>
        </div>
      </div>

      <ConfirmDialog
        open={confirm !== null}
        title={dialogProps.title}
        message={dialogProps.message}
        danger={dialogProps.danger}
        confirmLabel={dialogProps.confirmLabel}
        confirmClassName={`px-4 py-2 rounded-lg text-xs font-bold uppercase tracking-wider transition-colors ${theme.primaryBtn}`}
        onConfirm={handleConfirmDialog}
        onCancel={handleCancelDialog}
      >
        {confirm?.kind === 'set-credits' && (
          <input
            type="number"
            min={0}
            value={creditsInput}
            onChange={(e) => setCreditsInput(e.target.value)}
            className={`w-full mt-3 px-3 py-2 bg-white dark:bg-[#0F1F16] border border-[#E6EBE8] dark:border-[#1E3327] rounded-[12px] text-[#0B1F14] dark:text-gray-100 text-sm ${theme.focus}`}
          />
        )}
        {confirm?.kind === 'reject-payment' && (
          <input
            type="text"
            value={rejectReason}
            onChange={(e) => setRejectReason(e.target.value)}
            placeholder="Rejection reason (optional)"
            className={`w-full mt-3 px-3 py-2 bg-white dark:bg-[#0F1F16] border border-[#E6EBE8] dark:border-[#1E3327] rounded-[12px] text-[#0B1F14] dark:text-gray-100 text-sm ${theme.focus}`}
          />
        )}
      </ConfirmDialog>
    </PageLayout>
  );
}

function ApiModeSelector({ value, onChange }) {
  const current = Number(value) === 1 ? 1 : Number(value) === 3 ? 3 : 2;
  const options = [
    {
      mode: 1,
      title: 'User keys only',
      badge: 'BYOK',
      desc: 'Every user must paste their own API key. Admin keys are never used. If a user has no key or it fails, generation stops with an error asking them to add one.',
      tone: 'gray',
    },
    {
      mode: 2,
      title: 'User keys, then admin fallback',
      badge: 'Recommended',
      desc: 'Users bring their own key; when it runs out or fails, the app silently falls back to your admin keys so generation never breaks. Best of both worlds.',
      tone: 'green',
    },
    {
      mode: 3,
      title: 'Admin keys only (API included)',
      badge: 'SaaS',
      desc: 'Users never add a key — "API included". The API Keys UI is hidden and every request uses your admin keys. Failures and quota are on you.',
      tone: 'purple',
    },
  ];
  return (
    <div className="space-y-3">
      <p className="text-xs text-[#64748B] dark:text-gray-400">
        Choose whose API keys the metadata generator is allowed to spend. Applies site-wide to every user.
      </p>
      <div className="grid gap-2">
        {options.map((o) => {
          const active = current === o.mode;
          return (
            <button
              key={o.mode}
              type="button"
              onClick={() => onChange(o.mode)}
              className={`text-left p-4 rounded-xl border transition-colors ${
                active
                  ? 'border-green-500 bg-green-50 dark:bg-green-900/20 ring-1 ring-green-500'
                  : 'border-[#E6EBE8] dark:border-[#1E3327] bg-white dark:bg-[#0F1F16] hover:bg-[#F8FAF8] dark:hover:bg-white/5'
              }`}
            >
              <div className="flex items-center gap-2 flex-wrap">
                <span className={`w-5 h-5 rounded-full flex items-center justify-center text-[10px] font-bold border-2 ${active ? 'border-[#15803D] bg-[#15803D] text-white' : 'border-gray-300 dark:border-gray-600 text-[#64748B] dark:text-gray-400'}`}>{o.mode}</span>
                <span className="text-sm font-bold">{o.title}</span>
                <span className={`text-[9px] px-1.5 py-0.5 rounded font-bold uppercase tracking-wider ${
                  o.tone === 'green' ? 'bg-green-100 dark:bg-green-900/40 text-green-700 dark:text-green-300'
                  : o.tone === 'purple' ? 'bg-purple-100 dark:bg-purple-900/40 text-purple-700 dark:text-purple-300'
                  : 'bg-gray-100 dark:bg-gray-800 text-gray-600 dark:text-gray-300'
                }`}>{o.badge}</span>
              </div>
              <p className="text-[11px] text-[#64748B] dark:text-gray-400 mt-1.5 leading-relaxed">{o.desc}</p>
            </button>
          );
        })}
      </div>
      <div className="p-3 rounded-lg bg-amber-50 dark:bg-amber-900/20 border border-amber-200 dark:border-amber-800 text-[11px] text-amber-800 dark:text-amber-200 leading-relaxed">
        Admin keys come from <strong>tier_api_keys</strong> (per-plan pool) or a user's per-user override key. A failing admin key is auto-parked for a short cooldown so it isn't retried for every user.
      </div>
    </div>
  );
}

// API Onboarding admin card (API rebuild, PLAN §4.7). All controls edit
// the shared settingsDraft and save through the existing
// handleSaveSettings ("Save providers") — there is no separate save path.
// Every field is a boolean / number / URL, so the secret guard never
// trips on this card. The pool block is read-only counts (healthy/total
// per provider) plus a per-key disable action; pool key VALUES are never
// fetched into a rendered field — see the poolStats loader above.
function ApiOnboardingAdminCard({ draft, setDraft, poolStats, poolLoading, poolError, onDisablePoolKey, dailyStats, dailyStatsLoading, dailyStatsError, backfillResult, backfillRunning, onRunBackfill }) {
  const theme = themeForTab('ai-onboarding');
  const [showKeys, setShowKeys] = useState(false);
  const onboarding = draft?.apiOnboarding || {};
  const api = draft?.api || {};
  const setOnboarding = (patch) => setDraft({ ...draft, apiOnboarding: { ...onboarding, ...patch } });
  const setApi = (patch) => setDraft({ ...draft, api: { ...api, ...patch } });
  const required = onboarding.requiredKeysPerProvider === 1 || onboarding.requiredKeysPerProvider === 3
    ? onboarding.requiredKeysPerProvider
    : 2;
  const bonus = Number.isFinite(Number(onboarding.completionBonusCredits))
    ? Math.max(0, Math.floor(Number(onboarding.completionBonusCredits)))
    : 100;
  const byProvider = poolStats?.byProvider || {};
  const providerIds = Object.keys(byProvider).sort();
  const totalKeys = Object.values(byProvider).reduce((s, e) => s + (e.total || 0), 0);
  const healthyKeys = Object.values(byProvider).reduce((s, e) => s + (e.healthy || 0), 0);
  const totalUses = Object.values(byProvider).reduce((s, e) => s + (e.uses || 0), 0);
  const visibleKeys = (poolStats?.keys || []).slice(0, 50);
  // Analytics (PLAN2): today's pool-execution stats + 14-day totals, and
  // one row per provider (all 16, in PROVIDERS order) merging settings
  // (enabled/tier), pool counts and today's stats.
  const latestDay = getLatestDailyStats(dailyStats || []);
  const todayByProvider = (latestDay && latestDay.providers) || {};
  const periodTotals = summarizeDailyStats(dailyStats || []);
  const providerRows = buildProviderRows({
    providers: PROVIDERS,
    aiProviders: draft?.aiProviders,
    providerAccess: draft?.providerAccess,
    poolByProvider: byProvider,
    todayByProvider,
  });
  return (
    <div className="space-y-4">
      <p className="text-xs text-[#64748B] dark:text-gray-400">
        Users must add API keys for every enabled provider before the AI tools unlock. Existing saved keys count toward the requirement, and completing the task grants the bonus once (server-verified — the bonus can never be minted from the browser).
      </p>
      <div className="space-y-3">
        <div className={`flex items-center justify-between gap-3 p-3 ${theme.inner}`}>
          <div>
            <p className="text-sm font-bold">Onboarding task enabled</p>
            <p className="text-[11px] text-[#64748B] dark:text-gray-400">Turn off to lift the lock for everyone (previously completed users stay complete).</p>
          </div>
          <button type="button" onClick={() => setOnboarding({ enabled: !(onboarding.enabled !== false) })} className={`w-10 h-5 rounded-full flex items-center transition-colors shrink-0 ${onboarding.enabled !== false ? theme.toggleOn + ' justify-end' : 'bg-gray-300 dark:bg-gray-700 justify-start'}`}><div className="w-4 h-4 rounded-full bg-white shadow-sm mx-0.5" /></button>
        </div>
        <div className="grid sm:grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-bold uppercase tracking-wider text-[#0B1F14] dark:text-gray-100 mb-1">Required keys per provider</label>
            <select value={required} onChange={(e) => setOnboarding({ requiredKeysPerProvider: Number(e.target.value) || 2 })} className="w-full px-3 py-2 bg-white dark:bg-[#0F1F16] border border-[#E6EBE8] dark:border-[#1E3327] rounded-[12px] text-[#0B1F14] dark:text-gray-100 text-sm">
              <option value={1}>1 key</option>
              <option value={2}>2 keys</option>
              <option value={3}>3 keys</option>
            </select>
            <p className="text-[11px] text-[#64748B] dark:text-gray-400 mt-1">How many keys each user must add for every enabled provider.</p>
          </div>
          <div>
            <label className="block text-xs font-bold uppercase tracking-wider text-[#0B1F14] dark:text-gray-100 mb-1">Completion bonus (credits)</label>
            <input type="number" min={0} step={1} value={bonus} onChange={(e) => setOnboarding({ completionBonusCredits: Math.max(0, Math.floor(Number(e.target.value) || 0)) })} className="w-full px-3 py-2 bg-white dark:bg-[#0F1F16] border border-[#E6EBE8] dark:border-[#1E3327] rounded-[12px] text-[#0B1F14] dark:text-gray-100 text-sm" />
            <p className="text-[11px] text-[#64748B] dark:text-gray-400 mt-1">Credits granted once when a user completes the task. 0 = no bonus.</p>
          </div>
        </div>
        <div>
          <label className="block text-xs font-bold uppercase tracking-wider text-[#0B1F14] dark:text-gray-100 mb-1">Tutorial video URL</label>
          <input type="text" value={onboarding.tutorialVideoUrl || ''} onChange={(e) => setOnboarding({ tutorialVideoUrl: e.target.value })} placeholder="https://www.youtube.com/watch?v=…" className="w-full px-3 py-2 bg-white dark:bg-[#0F1F16] border border-[#E6EBE8] dark:border-[#1E3327] rounded-[12px] text-[#0B1F14] dark:text-gray-100 text-sm" />
          <p className="text-[11px] text-[#64748B] dark:text-gray-400 mt-1">Shown at the top of the onboarding task (YouTube embeds, other links open as a card). Empty hides the video.</p>
        </div>
        <div className={`flex items-center justify-between gap-3 p-3 ${theme.inner}`}>
          <div>
            <p className="text-sm font-bold">Auto-fallback (admin only)</p>
            <p className="text-[11px] text-[#64748B] dark:text-gray-400">Fallback is permanent for users — they have no switch for it. This is the only control: when ON, generation falls back across providers and keys when a user&apos;s own key fails or hits its limit.</p>
          </div>
          <button type="button" onClick={() => setApi({ fallbackEnabled: !(api.fallbackEnabled !== false) })} className={`w-10 h-5 rounded-full flex items-center transition-colors shrink-0 ${api.fallbackEnabled !== false ? theme.toggleOn + ' justify-end' : 'bg-gray-300 dark:bg-gray-700 justify-start'}`}><div className="w-4 h-4 rounded-full bg-white shadow-sm mx-0.5" /></button>
        </div>
        <div className={`flex items-center justify-between gap-3 p-3 ${theme.inner}`}>
          <div>
            <p className="text-sm font-bold">Shared pool enabled</p>
            <p className="text-[11px] text-[#64748B] dark:text-gray-400">When OFF, no generation uses pool keys and the server refuses pool calls — users fall back to their own keys, then admin keys. Key contribution and the vault backfill are also refused while off.</p>
          </div>
          <button type="button" onClick={() => setApi({ poolEnabled: !(api.poolEnabled !== false) })} className={`w-10 h-5 rounded-full flex items-center transition-colors shrink-0 ${api.poolEnabled !== false ? theme.toggleOn + ' justify-end' : 'bg-gray-300 dark:bg-gray-700 justify-start'}`}><div className="w-4 h-4 rounded-full bg-white shadow-sm mx-0.5" /></button>
        </div>
        <p className="text-[11px] text-[#64748B] dark:text-gray-400">Note: when API Mode is &ldquo;Admin keys only&rdquo;, onboarding is void — users never add keys.</p>
      </div>
      <div className={`${theme.inner} p-4`}>
        <h3 className="text-sm font-bold flex items-center gap-2"><KeyRound size={14} className="text-[#15803D] dark:text-green-400" /> API Pool</h3>
        <p className="text-[11px] text-[#64748B] dark:text-gray-400 mt-1">Encrypted copies of users&apos; keys, served server-side only when a member&apos;s own key hits its limit. Key values are never shown here.</p>
        {poolLoading ? (
          <p className="text-xs text-[#64748B] dark:text-gray-400 mt-3 flex items-center gap-2"><Loader2 size={12} className="animate-spin" /> Loading pool stats…</p>
        ) : (
          <>
            <div className="grid grid-cols-3 gap-2 mt-3">
              <div className={`p-2 ${theme.card} text-center`}><p className="font-display text-lg font-extrabold tabular-nums text-[#0B1F14] dark:text-gray-100">{totalKeys}</p><p className="text-[10px] font-bold uppercase tracking-wider text-[#64748B] dark:text-gray-400">Pool keys</p></div>
              <div className={`p-2 ${theme.card} text-center`}><p className="font-display text-lg font-extrabold tabular-nums text-[#0B1F14] dark:text-gray-100">{healthyKeys}</p><p className="text-[10px] font-bold uppercase tracking-wider text-[#64748B] dark:text-gray-400">Healthy</p></div>
              <div className={`p-2 ${theme.card} text-center`}><p className="font-display text-lg font-extrabold tabular-nums text-[#0B1F14] dark:text-gray-100">{totalUses}</p><p className="text-[10px] font-bold uppercase tracking-wider text-[#64748B] dark:text-gray-400">Total uses</p></div>
            </div>
            {poolError && <p className="text-[11px] text-amber-700 dark:text-amber-300 mt-2">{poolError}</p>}
            {providerIds.length === 0 ? (
              <p className="text-xs text-[#64748B] dark:text-gray-400 mt-3">No pool keys yet — the pool fills as users add keys through the onboarding task.</p>
            ) : (
              <div className="mt-3 space-y-1.5">
                {providerRows.filter((r) => r.poolTotal > 0).map((r) => (
                  <div key={r.id} className={`flex items-center justify-between gap-2 px-3 py-2 ${theme.card} text-xs`}>
                    <span className="font-bold">{r.name}</span>
                    <span className="text-[#64748B] dark:text-gray-400">{r.poolHealthy} / {r.poolTotal} healthy · {r.poolUses} uses · today {r.todayRequests} req ({r.todaySuccess} ok / {r.todayFail} failed)</span>
                  </div>
                ))}
              </div>
            )}
            {(poolStats?.keys || []).length > 0 && (
              <div className="mt-3">
                <button type="button" onClick={() => setShowKeys((v) => !v)} className={`text-xs font-bold ${theme.accentText}`}>{showKeys ? 'Hide individual keys' : `Show individual keys (${(poolStats.keys || []).length}${(poolStats.keys || []).length >= 500 ? '+' : ''})`}</button>
                {showKeys && (
                  <div className="mt-2 space-y-1.5 max-h-64 overflow-y-auto">
                    {visibleKeys.map((k) => (
                      <div key={k.id} className={`flex items-center justify-between gap-2 px-3 py-2 ${theme.card} text-xs`}>
                        <span className="font-bold">{k.providerId}</span>
                        <span className="text-[#64748B] dark:text-gray-400">{k.status} · {k.uses} uses · {k.successes} ok / {k.failures} failed</span>
                        <button type="button" disabled={k.status === 'disabled'} onClick={() => onDisablePoolKey(k.id)} className={`px-2 py-1 rounded-lg bg-red-100 dark:bg-red-900/30 text-red-600 dark:text-red-400 text-[10px] font-bold uppercase ${ADMIN_DISABLED_BTN}`}>{k.status === 'disabled' ? 'Disabled' : 'Disable'}</button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </>
        )}
      </div>
      <div className={`${theme.inner} p-4`}>
        <h3 className="text-sm font-bold flex items-center gap-2"><BarChart3 size={14} className="text-[#15803D] dark:text-green-400" /> API Analytics — pool executions</h3>
        <p className="text-[11px] text-[#64748B] dark:text-gray-400 mt-1">Daily pool requests, successes and failures (UTC days). Pool executions only — generations that run straight from a user&apos;s browser never reach the server, so they cannot be counted here.</p>
        {dailyStatsLoading ? (
          <p className="text-xs text-[#64748B] dark:text-gray-400 mt-3 flex items-center gap-2"><Loader2 size={12} className="animate-spin" /> Loading daily stats…</p>
        ) : (
          <>
            <div className="grid grid-cols-4 gap-2 mt-3">
              <div className={`p-2 ${theme.card} text-center`}><p className="font-display text-lg font-extrabold tabular-nums text-[#0B1F14] dark:text-gray-100">{latestDay ? (latestDay.totalRequests || 0) : 0}</p><p className="text-[10px] font-bold uppercase tracking-wider text-[#64748B] dark:text-gray-400">Today&apos;s req</p></div>
              <div className={`p-2 ${theme.card} text-center`}><p className="font-display text-lg font-extrabold tabular-nums text-[#0B1F14] dark:text-gray-100">{latestDay ? (latestDay.totalSuccess || 0) : 0}</p><p className="text-[10px] font-bold uppercase tracking-wider text-[#64748B] dark:text-gray-400">Today ok</p></div>
              <div className={`p-2 ${theme.card} text-center`}><p className="font-display text-lg font-extrabold tabular-nums text-[#0B1F14] dark:text-gray-100">{latestDay ? (latestDay.totalFail || 0) : 0}</p><p className="text-[10px] font-bold uppercase tracking-wider text-[#64748B] dark:text-gray-400">Today failed</p></div>
              <div className={`p-2 ${theme.card} text-center`}><p className="font-display text-lg font-extrabold tabular-nums text-[#0B1F14] dark:text-gray-100">{latestDay ? (latestDay.totalNoKey || 0) : 0}</p><p className="text-[10px] font-bold uppercase tracking-wider text-[#64748B] dark:text-gray-400">No key</p></div>
            </div>
            <p className="text-[11px] text-[#64748B] dark:text-gray-400 mt-2">Latest day: {latestDay ? latestDay.date : '—'} · Last 14 days: {periodTotals.requests} requests, {periodTotals.success} ok, {periodTotals.fail} failed{periodTotals.successRate !== null ? `, ${periodTotals.successRate}% success` : ''}.</p>
            {dailyStatsError && <p className="text-[11px] text-amber-700 dark:text-amber-300 mt-2">{dailyStatsError}</p>}
            {(dailyStats || []).length > 0 && (
              <div className="mt-3 max-h-48 overflow-y-auto rounded-lg border border-[#E6EBE8] dark:border-[#1E3327]">
                <table className="w-full text-xs">
                  <thead>
                    <tr className="bg-[#F8FAF8] dark:bg-[#0F1F16] text-left text-[#94A3B8] dark:text-gray-500">
                      <th className="px-3 py-2 font-bold">Day (UTC)</th>
                      <th className="px-3 py-2 font-bold text-right">Requests</th>
                      <th className="px-3 py-2 font-bold text-right">OK</th>
                      <th className="px-3 py-2 font-bold text-right">Failed</th>
                      <th className="px-3 py-2 font-bold text-right">No key</th>
                    </tr>
                  </thead>
                  <tbody>
                    {(dailyStats || []).map((d) => (
                      <tr key={d.date} className="border-t border-[#E6EBE8] dark:border-[#1E3327] bg-white dark:bg-[#101F17] hover:bg-[#F8FDF9] dark:hover:bg-white/5">
                        <td className="px-3 py-1.5 font-bold">{d.date}</td>
                        <td className="px-3 py-1.5 text-right">{d.totalRequests}</td>
                        <td className="px-3 py-1.5 text-right">{d.totalSuccess}</td>
                        <td className="px-3 py-1.5 text-right">{d.totalFail}</td>
                        <td className="px-3 py-1.5 text-right">{d.totalNoKey}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
            <div className="mt-3 space-y-1.5">
              {providerRows.map((r) => (
                <div key={r.id} className={`flex items-center justify-between gap-2 px-3 py-2 ${theme.card} text-xs`}>
                  <span className="font-bold">{r.name}</span>
                  <span className="flex items-center gap-1.5">
                    <span className={`text-[9px] px-1.5 py-0.5 rounded-full font-bold uppercase ${r.enabled ? 'bg-green-100 dark:bg-green-900/30 text-green-700 dark:text-green-400' : 'bg-gray-200 dark:bg-gray-700 text-[#64748B] dark:text-gray-400'}`}>{r.enabled ? 'On' : 'Off'}</span>
                    <span className={`text-[9px] px-1.5 py-0.5 rounded-full font-bold uppercase ${r.tier === 'pro' ? 'bg-purple-100 dark:bg-purple-900/30 text-purple-600 dark:text-purple-400' : 'bg-blue-100 dark:bg-blue-900/30 text-blue-600 dark:text-blue-400'}`}>{r.tier}</span>
                    <span className="text-[#64748B] dark:text-gray-400">pool {r.poolHealthy}/{r.poolTotal} · today {r.todayRequests} req ({r.todaySuccess} ok / {r.todayFail} failed{r.todayNoKey > 0 ? ` / ${r.todayNoKey} no key` : ''})</span>
                  </span>
                </div>
              ))}
            </div>
          </>
        )}
      </div>
      <div className={`${theme.inner} p-4`}>
        <h3 className="text-sm font-bold flex items-center gap-2"><Database size={14} className="text-[#15803D] dark:text-green-400" /> Vault backfill</h3>
        <p className="text-[11px] text-[#64748B] dark:text-gray-400 mt-1">Copy every key stored in the database (users&apos; saved-key mirrors) into the shared pool vault. Safe to run again any time — keys already in the vault are skipped, and a key&apos;s health, cooldowns and counters are never reset. Keys that can&apos;t be read (wrong shape or unreadable value) are skipped and counted as invalid.</p>
        <button type="button" onClick={onRunBackfill} disabled={backfillRunning} className={`mt-3 px-4 py-2 rounded-lg ${theme.primaryBtn} ${ADMIN_DISABLED_BTN} text-white text-xs font-bold uppercase tracking-wider`}>
          {backfillRunning ? 'Backfilling…' : 'Backfill vault from database'}
        </button>
        {backfillResult && (
          <div className="mt-3 text-xs space-y-1">
            <p><span className="font-bold">Last run:</span> {backfillResult.usersScanned || 0} users scanned ({backfillResult.usersWithKeys || 0} with keys) · {backfillResult.keysFound || 0} keys found · <span className="font-bold text-green-700 dark:text-green-400">{backfillResult.added || 0} added</span> · {backfillResult.already || 0} already in vault · {backfillResult.invalid || 0} invalid/skipped.</p>
            {backfillResult.byProvider && Object.keys(backfillResult.byProvider).length > 0 && (
              <p className="text-[#64748B] dark:text-gray-400">{Object.entries(backfillResult.byProvider).map(([pid, c]) => `${pid}: +${c.added || 0} / ${c.already || 0} already / ${c.invalid || 0} invalid`).join(' · ')}</p>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

function Info({ label, children }) {
  return (
    <div>
      <p className="text-[10px] font-bold uppercase tracking-wider text-[#64748B] dark:text-gray-400">{label}</p>
      <p className="text-xs font-mono mt-0.5 break-all text-[#0B1F14] dark:text-gray-100">{children}</p>
    </div>
  );
}

function StatCard({ label, value, icon, color = 'green', sub }) {
  // Demo pastel tiles (PLAN10 §1): gradient tint + dark text, never a
  // flat saturated chip. Overview tiles are green; other groups reuse
  // the same pastel set by color name.
  const colors = {
    green: 'bg-gradient-to-br from-[#DCFCE7] to-[#BBF7D0] text-[#15803D] dark:from-green-900/40 dark:to-green-800/40 dark:text-green-300',
    yellow: 'bg-gradient-to-br from-[#FEF3C7] to-[#FDE68A] text-[#B45309] dark:from-amber-900/40 dark:to-amber-800/40 dark:text-amber-300',
    red: 'bg-gradient-to-br from-[#FEE2E2] to-[#FECACA] text-[#B91C1C] dark:from-red-900/40 dark:to-red-800/40 dark:text-red-300',
    blue: 'bg-gradient-to-br from-[#DBEAFE] to-[#BFDBFE] text-[#1D4ED8] dark:from-blue-900/40 dark:to-blue-800/40 dark:text-blue-300',
    purple: 'bg-gradient-to-br from-[#EDE9FE] to-[#DDD6FE] text-[#6D28D9] dark:from-violet-900/40 dark:to-violet-800/40 dark:text-violet-300',
    indigo: 'bg-gradient-to-br from-[#EDE9FE] to-[#DDD6FE] text-[#6D28D9] dark:from-indigo-900/40 dark:to-indigo-800/40 dark:text-indigo-300',
    violet: 'bg-gradient-to-br from-[#EDE9FE] to-[#DDD6FE] text-[#6D28D9] dark:from-violet-900/40 dark:to-violet-800/40 dark:text-violet-300',
    cyan: 'bg-gradient-to-br from-[#CCFBF1] to-[#99F6E4] text-[#0F766E] dark:from-teal-900/40 dark:to-teal-800/40 dark:text-teal-300',
  };
  return (
    <div className="relative overflow-hidden rounded-[20px] bg-white dark:bg-[#101F17] border border-[#E6EBE8] dark:border-[#1E3327] p-4 shadow-sm hover-lift">
      <div className="absolute inset-x-0 top-0 h-[3px] bg-[linear-gradient(90deg,#22C55E,transparent)]" aria-hidden="true" />
      <div className="flex items-center gap-2 mb-2">
        <div className={`p-1.5 rounded-lg ${colors[color]}`}>{icon}</div>
        <span className="text-[10px] font-bold uppercase tracking-wider text-[#64748B] dark:text-gray-400">{label}</span>
      </div>
      <p className="font-display text-2xl font-extrabold tabular-nums text-[#0B1F14] dark:text-gray-100">{value}</p>
      {sub && <p className="text-[10px] text-[#64748B] dark:text-gray-400 mt-0.5">{sub}</p>}
    </div>
  );
}

function BoolField({ label, value, onChange }) {
  const theme = themeForTab('settings');
  return (
    <div className="flex items-center justify-between py-2">
      <span className="text-xs font-bold text-[#0B1F14] dark:text-gray-100 uppercase tracking-wider">{label}</span>
      <button
        onClick={() => onChange(!value)}
        className={`w-10 h-5 rounded-full flex items-center transition-colors ${value ? theme.toggleOn + ' justify-end' : 'bg-gray-200 dark:bg-gray-700 justify-start'}`}
      >
        <div className="w-4 h-4 rounded-full bg-white shadow-sm mx-0.5" />
      </button>
    </div>
  );
}

const CATEGORY_OPTIONS = [
  '',
  'lifetime',
  'student',
  'vip',
  'agency',
  'partner',
  'tester',
  'refunded',
];

function UserExtras({ user, onSaveNote, onSaveCategory }) {
  const theme = themeForTab('users');
  const [note, setNote] = useState(user.adminNote || '');
  const [category, setCategory] = useState(user.category || '');

  // Re-sync local state if the user record changes upstream (e.g. another
  // admin edits the same user concurrently).
  useEffect(() => {
    setNote(user.adminNote || '');
    setCategory(user.category || '');
  }, [user.adminNote, user.category, user.id]);

  return (
    <div className="mt-4 pt-4 border-t border-[#E6EBE8] dark:border-[#1E3327] space-y-4">
      <div className="grid sm:grid-cols-2 gap-4">
        <div>
          <label className="block text-[10px] font-bold uppercase tracking-wider text-[#64748B] dark:text-gray-400 mb-1.5 flex items-center gap-1">
            <StickyNote size={10} /> Admin note
          </label>
          <div className="flex items-center gap-2">
            <input
              type="text"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="e.g. lifetime user, my student, refunded..."
              className={`flex-1 px-3 py-2 bg-white dark:bg-[#0F1F16] border border-[#E6EBE8] dark:border-[#1E3327] rounded-[12px] text-sm text-[#0B1F14] dark:text-gray-100 focus:outline-none focus:border-[#86EFAC] focus:ring-[rgba(34,197,94,0.12)]`}
            />
            <button
              type="button"
              onClick={() => onSaveNote(note)}
              disabled={(note || '') === (user.adminNote || '')}
              className={`px-3 py-2 rounded-lg ${theme.primaryBtn} text-white text-[10px] font-bold uppercase tracking-wider ${ADMIN_DISABLED_BTN} inline-flex items-center gap-1`}
            >
              <Save size={11} /> Save
            </button>
          </div>
        </div>
        <div>
          <label className="block text-[10px] font-bold uppercase tracking-wider text-[#64748B] dark:text-gray-400 mb-1.5 flex items-center gap-1">
            <TagIcon size={10} /> Category
          </label>
          <div className="flex items-center gap-2">
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              className={`flex-1 px-3 py-2 bg-white dark:bg-[#0F1F16] border border-[#E6EBE8] dark:border-[#1E3327] rounded-[12px] text-sm text-[#0B1F14] dark:text-gray-100 focus:outline-none focus:border-[#86EFAC] focus:ring-[rgba(34,197,94,0.12)]`}
            >
              {CATEGORY_OPTIONS.map((opt) => (
                <option key={opt} value={opt}>{opt || '— none —'}</option>
              ))}
            </select>
            <input
              type="text"
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              placeholder="custom..."
              className={`w-28 px-3 py-2 bg-white dark:bg-[#0F1F16] border border-[#E6EBE8] dark:border-[#1E3327] rounded-[12px] text-xs text-[#0B1F14] dark:text-gray-100 focus:outline-none focus:border-[#86EFAC] focus:ring-[rgba(34,197,94,0.12)]`}
            />
            <button
              type="button"
              onClick={() => onSaveCategory(category)}
              disabled={(category || '') === (user.category || '')}
              className={`px-3 py-2 rounded-lg ${theme.primaryBtn} text-white text-[10px] font-bold uppercase tracking-wider ${ADMIN_DISABLED_BTN} inline-flex items-center gap-1`}
            >
              <Save size={11} /> Save
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
