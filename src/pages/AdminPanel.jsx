import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Navigate } from 'react-router-dom';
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
  Plus,
  Minus,
  BarChart3,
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
  AlertTriangle,
  KeyRound,
  StickyNote,
  Tag as TagIcon,
  ChevronDown,
  ChevronUp,
  Cpu,
  HelpCircle,
  PanelLeftClose,
  PanelLeftOpen,
  Puzzle,
  Activity,
} from 'lucide-react';
import { collection, getDocs, orderBy, query, limit, deleteDoc, doc as fdoc } from 'firebase/firestore';
import { db } from '../firebase/config';
import PageLayout from '../components/PageLayout';
import { useAuth } from '../contexts/AuthContext';
import { useToast } from '../contexts/ToastContext';
import {
  isAdmin,
  listAllUsers,
  setUserPlan,
  setUserBlocked,
  deleteUserDoc,
  grantCredits,
  setUserCredits,
  setUserNote,
  setUserCategory,
  setUserAdminApiKey,
  removeUserAdminApiKey,
  setUserAdminApiKeyNote,
  getAppSettings,
  updateAppSettings,
  listPaymentRequests,
  updatePaymentRequest,
  deletePaymentRequest,
  getAllTierApiKeys,
  setTierApiKey,
  TIER_PLAN_IDS,
  DEFAULT_SETTINGS,
} from '../services/userService';
import { PROVIDERS } from '../services/aiApi';
import SiteConfigEditor from '../components/admin/SiteConfigEditor';
import ToolsConfigTab from '../components/admin/ToolsConfigTab';
import UpscalerPremiumTab from '../components/admin/UpscalerPremiumTab';
import ExtensionsTab from '../components/admin/ExtensionsTab';
import ReportsTab from '../components/admin/ReportsTab';
import SiteMeta from '../components/SiteMeta';
import HowToGetApiModal from '../components/HowToGetApiModal';
import { findSecretInTree } from '../utils/secretGuard';

// Sidebar tabs grouped into thematic sections so the admin panel
// scales as new options get added.
const TAB_GROUPS = [
  {
    label: 'Overview',
    items: [
      { id: 'overview', label: 'Overview', icon: BarChart3 },
      { id: 'reports', label: 'Reports', icon: Activity },
      { id: 'messages', label: 'Messages', icon: Mail },
    ],
  },
  {
    label: 'Users & Money',
    items: [
      { id: 'users', label: 'Users', icon: UsersIcon },
      { id: 'payments', label: 'Payments', icon: Wallet },
      { id: 'upscaler', label: 'Premium Upscaler', icon: Sparkles },
    ],
  },
  {
    label: 'Content',
    items: [
      { id: 'siteconfig', label: 'Site config', icon: Palette },
      { id: 'announcements', label: 'Announcements', icon: Megaphone },
      { id: 'extensions', label: 'Extensions', icon: Puzzle },
    ],
  },
  {
    label: 'System',
    items: [
      { id: 'tools', label: 'Tools & Credits', icon: Wrench },
      { id: 'settings', label: 'Settings', icon: Sliders },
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
    payments: { ...DEFAULT_SETTINGS.payments, ...(s?.payments || {}), methods: { ...(DEFAULT_SETTINGS.payments?.methods || {}), ...(s?.payments?.methods || {}) } },
    seo: { ...DEFAULT_SETTINGS.seo, ...(s?.seo || {}) },
    banners: s?.banners || DEFAULT_SETTINGS.banners,
    adSlots: s?.adSlots || DEFAULT_SETTINGS.adSlots,
    notifications: s?.notifications || DEFAULT_SETTINGS.notifications,
    prices: { ...DEFAULT_SETTINGS.prices, ...(s?.prices || {}) },
    aiProviders: { ...DEFAULT_SETTINGS.aiProviders, ...(s?.aiProviders || {}) },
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
  const [sidebarCollapsed, setSidebarCollapsed] = useState(readInitialSidebarState);
  const [globalNavHidden, setGlobalNavHidden] = useState(readInitialGlobalNavHidden);
  const [users, setUsers] = useState([]);
  const [usersLoading, setUsersLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [planFilter, setPlanFilter] = useState('all');
  const [settingsDraft, setSettingsDraft] = useState(null);
  const [savingSettings, setSavingSettings] = useState(false);
  const [messages, setMessages] = useState([]);
  const [messagesLoading, setMessagesLoading] = useState(false);
  const [paymentReqs, setPaymentReqs] = useState([]);
  const [paymentsLoading, setPaymentsLoading] = useState(false);
  const [expandedUid, setExpandedUid] = useState(null);
  const [tierKeys, setTierKeys] = useState({}); // { free: { groq: '...' }, ... }
  const [tierKeyDrafts, setTierKeyDrafts] = useState({}); // local edits, same shape
  const [savingTierKey, setSavingTierKey] = useState({}); // { 'free:groq': true }
  const [tutorialFor, setTutorialFor] = useState(null);

  const admin = isAdmin(currentUser);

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
    } catch {
      toast.error('Failed to load settings.');
    }
  }, [toast]);

  const refreshTierKeys = useCallback(async () => {
    try {
      const all = await getAllTierApiKeys();
      setTierKeys(all);
      setTierKeyDrafts(all);
    } catch {
      toast.error('Failed to load tier API keys.');
    }
  }, [toast]);

  async function handleSaveTierKey(tier, provider) {
    const draftValue = tierKeyDrafts[tier]?.[provider] ?? '';
    const savedValue = tierKeys[tier]?.[provider] ?? '';
    if (draftValue === savedValue) return;
    const slot = `${tier}:${provider}`;
    setSavingTierKey((prev) => ({ ...prev, [slot]: true }));
    try {
      await setTierApiKey(tier, provider, draftValue);
      setTierKeys((prev) => {
        const nextTier = { ...(prev[tier] || {}) };
        if (draftValue) nextTier[provider] = draftValue;
        else delete nextTier[provider];
        return { ...prev, [tier]: nextTier };
      });
      toast.success(draftValue ? `${provider} key saved for ${tier} plan.` : `${provider} key removed for ${tier} plan.`);
    } catch {
      toast.error('Failed to save tier API key.');
    }
    setSavingTierKey((prev) => {
      const next = { ...prev };
      delete next[slot];
      return next;
    });
  }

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
    refreshTierKeys();
  }, [admin, refreshUsers, refreshSettings, refreshTierKeys]);

  useEffect(() => {
    if (admin && tab === 'messages') refreshMessages();
    if (admin && tab === 'payments') refreshPayments();
  }, [admin, tab, refreshMessages, refreshPayments]);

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

  const filteredUsers = users.filter((u) => {
    const q = search.toLowerCase();
    const matchSearch = !q || (u.email || '').toLowerCase().includes(q) || (u.displayName || '').toLowerCase().includes(q);
    const matchPlan = planFilter === 'all' || u.plan === planFilter;
    return matchSearch && matchPlan;
  });

  const stats = useMemo(() => {
    const total = users.length;
    const pro = users.filter((u) => u.plan === 'pro').length;
    const business = users.filter((u) => u.plan === 'business').length;
    const starter = users.filter((u) => u.plan === 'starter').length;
    const blocked = users.filter((u) => u.blocked).length;
    const totalCredits = users.reduce((sum, u) => sum + (Number(u.credits) || 0), 0);
    const totalUsed = users.reduce((sum, u) => sum + (Number(u.creditsUsed) || 0), 0);
    const totalGen = users.reduce((sum, u) => sum + (Number(u.generations) || 0), 0);
    return { total, pro, business, starter, blocked, totalCredits, totalUsed, totalGen };
  }, [users]);

  if (!admin) return <Navigate to="/" replace />;

  async function togglePlan(user) {
    const order = ['free', 'starter', 'pro', 'business'];
    const cur = order.indexOf(user.plan || 'free');
    const next = order[(cur + 1) % order.length];
    try {
      await setUserPlan(user.id, next);
      setUsers((prev) => prev.map((u) => (u.id === user.id ? { ...u, plan: next } : u)));
      toast.success(`${user.email}: ${next}`);
    } catch {
      toast.error('Failed to update plan.');
    }
  }

  async function toggleBlock(user) {
    try {
      await setUserBlocked(user.id, !user.blocked);
      setUsers((prev) => prev.map((u) => (u.id === user.id ? { ...u, blocked: !u.blocked } : u)));
      toast.success(user.blocked ? 'User unblocked.' : 'User blocked.');
    } catch {
      toast.error('Failed to update block status.');
    }
  }

  async function handleDeleteUser(user) {
    if (!window.confirm(`Delete ${user.email}? This removes their Firestore record but does NOT remove their Firebase Auth account.`)) return;
    try {
      await deleteUserDoc(user.id);
      setUsers((prev) => prev.filter((u) => u.id !== user.id));
      toast.success('User record deleted.');
    } catch {
      toast.error('Failed to delete user.');
    }
  }

  async function handleGrant(user, amount) {
    try {
      await grantCredits(user.id, amount);
      setUsers((prev) =>
        prev.map((u) => (u.id === user.id ? { ...u, credits: (u.credits || 0) + amount } : u))
      );
      toast.success(`${amount > 0 ? 'Granted' : 'Removed'} ${Math.abs(amount)} credits.`);
    } catch {
      toast.error('Failed to update credits.');
    }
  }

  async function handleSetCredits(user) {
    const input = window.prompt(`Set credits for ${user.email}`, String(user.credits ?? 0));
    if (input === null) return;
    const value = Number(input);
    if (Number.isNaN(value) || value < 0) {
      toast.error('Enter a non-negative number.');
      return;
    }
    try {
      await setUserCredits(user.id, value);
      setUsers((prev) => prev.map((u) => (u.id === user.id ? { ...u, credits: value } : u)));
      toast.success('Credits updated.');
    } catch {
      toast.error('Failed to update credits.');
    }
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

  async function handleSaveAdminKey(user, provider, value) {
    try {
      if (!value) {
        await removeUserAdminApiKey(user.id, provider);
        setUsers((prev) => prev.map((u) => {
          if (u.id !== user.id) return u;
          const next = { ...(u.adminApiKeys || {}) };
          delete next[provider];
          return { ...u, adminApiKeys: next };
        }));
        toast.success(`Removed ${provider} key.`);
      } else {
        await setUserAdminApiKey(user.id, provider, value);
        setUsers((prev) => prev.map((u) => {
          if (u.id !== user.id) return u;
          return { ...u, adminApiKeys: { ...(u.adminApiKeys || {}), [provider]: value } };
        }));
        toast.success(`${provider} key saved for ${user.email}.`);
      }
    } catch (err) {
      toast.error(err?.message || 'Failed to save key.');
    }
  }

  async function handleSaveAdminKeyNote(user, provider, note) {
    try {
      await setUserAdminApiKeyNote(user.id, provider, note);
      setUsers((prev) => prev.map((u) => {
        if (u.id !== user.id) return u;
        const next = { ...(u.adminApiKeyNotes || {}) };
        if (note) next[provider] = note;
        else delete next[provider];
        return { ...u, adminApiKeyNotes: next };
      }));
      toast.success(note ? 'Note saved — visible to user.' : 'Note removed.');
    } catch (err) {
      toast.error(err?.message || 'Failed to save note.');
    }
  }

  async function handleSaveSettings() {
    if (!settingsDraft) return;
    // Site config is publicly readable. Refuse to save anything that looks
    // like an API key / token unless the admin explicitly confirms.
    const leak = findSecretInTree(settingsDraft);
    if (leak) {
      const ok = window.confirm(
        `Heads up — one of the fields contains what looks like a ${leak.label}. ` +
        'This document is publicly readable, so anyone visiting the site can see it.\n\n' +
        'Cancel and remove it, or click OK to save anyway (not recommended).',
      );
      if (!ok) return;
    }
    setSavingSettings(true);
    try {
      await updateAppSettings(settingsDraft);
      toast.success('Settings saved.');
    } catch {
      toast.error('Failed to save settings.');
    }
    setSavingSettings(false);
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

  async function handleDeleteMessage(m) {
    if (!window.confirm('Delete this message?')) return;
    try {
      await deleteDoc(fdoc(db, 'contact_messages', m.id));
      setMessages((prev) => prev.filter((x) => x.id !== m.id));
      toast.success('Deleted.');
    } catch {
      toast.error('Failed to delete.');
    }
  }

  return (
    <PageLayout maxWidth="max-w-6xl" hideToolNav={globalNavHidden}>
      <SiteMeta title="Admin panel" noindex />
      <div className="flex items-center justify-between mb-6 flex-wrap gap-3">
        <div className="flex items-center gap-3">
          <div className="p-2.5 rounded-lg bg-green-100 dark:bg-green-900/30">
            <Shield size={20} className="text-green-600 dark:text-green-400" />
          </div>
          <div>
            <h1 className="text-2xl font-bold">Admin Panel</h1>
            <p className="text-gray-500 dark:text-gray-400 text-sm">Manage users, credits, and platform settings</p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setGlobalNavHidden((v) => !v)}
            title={globalNavHidden ? 'Show site sidebar' : 'Hide site sidebar'}
            aria-label={globalNavHidden ? 'Show site sidebar' : 'Hide site sidebar'}
            aria-pressed={globalNavHidden}
            className="flex items-center gap-1.5 px-3 py-2 rounded-lg border border-gray-200 dark:border-gray-700 hover:border-green-500 hover:text-green-500 text-xs font-bold uppercase tracking-wider transition-all">
            {globalNavHidden ? <PanelLeftOpen size={12} /> : <PanelLeftClose size={12} />}
            <span className="hidden sm:inline">{globalNavHidden ? 'Show sidebar' : 'Hide sidebar'}</span>
          </button>
          <button onClick={() => { refreshUsers(); refreshSettings(); }}
            className="flex items-center gap-1.5 px-3 py-2 rounded-lg border border-gray-200 dark:border-gray-700 hover:border-green-500 hover:text-green-500 text-xs font-bold uppercase tracking-wider transition-all">
            <RefreshCw size={12} /> Refresh
          </button>
        </div>
      </div>

      {settingsDraft?.maintenanceMode && (
        <div className="mb-5 rounded-xl border border-amber-300 dark:border-amber-700 bg-amber-50 dark:bg-amber-900/20 p-4 flex items-start gap-3">
          <div className="p-2 rounded-lg bg-amber-100 dark:bg-amber-900/40 text-amber-600 dark:text-amber-300 flex-shrink-0">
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
            className="px-3 py-2 rounded-lg bg-amber-600 hover:bg-amber-700 text-white text-[11px] font-bold uppercase tracking-wider transition-all disabled:opacity-40 inline-flex items-center gap-1.5 flex-shrink-0">
            {savingSettings ? <Loader2 size={11} className="animate-spin" /> : <Check size={11} />}
            Disable now
          </button>
        </div>
      )}

      <div className="flex gap-4 lg:gap-6 items-start">
        <aside
          className={`shrink-0 transition-[width] duration-200 ease-out ${
            sidebarCollapsed ? 'w-14' : 'w-52'
          }`}
        >
          <div className="sticky top-4 rounded-xl border border-gray-200 dark:border-gray-800 bg-white dark:bg-gray-800/50 p-1.5 space-y-0.5">
            <button
              type="button"
              onClick={() => setSidebarCollapsed((c) => !c)}
              title={sidebarCollapsed ? 'Show menu' : 'Hide menu'}
              aria-label={sidebarCollapsed ? 'Show admin menu' : 'Hide admin menu'}
              aria-expanded={!sidebarCollapsed}
              className={`w-full flex items-center gap-2 px-2 py-2 rounded-lg text-gray-500 dark:text-gray-400 hover:text-gray-700 dark:hover:text-gray-200 hover:bg-gray-50 dark:hover:bg-gray-800/60 ${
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
            <div className="h-px bg-gray-100 dark:bg-gray-800 mx-1 my-1" />
            {TAB_GROUPS.map((group, groupIdx) => (
              <React.Fragment key={group.label}>
                {!sidebarCollapsed && (
                  <p className={`px-3 ${groupIdx === 0 ? 'pt-1.5' : 'pt-3'} pb-1 text-[9px] font-bold uppercase tracking-[0.18em] text-gray-400 dark:text-gray-500`}>
                    {group.label}
                  </p>
                )}
                {sidebarCollapsed && groupIdx > 0 && (
                  <div className="h-px bg-gray-100 dark:bg-gray-800 mx-2 my-1" />
                )}
                {group.items.map((t) => {
                  const Icon = t.icon;
                  const active = tab === t.id;
                  return (
                    <button
                      key={t.id}
                      onClick={() => setTab(t.id)}
                      title={sidebarCollapsed ? t.label : undefined}
                      aria-label={t.label}
                      className={`w-full flex items-center gap-2 px-2 py-2 rounded-lg text-xs font-bold uppercase tracking-wider transition-colors ${
                        sidebarCollapsed ? 'justify-center' : ''
                      } ${
                        active
                          ? 'bg-green-500/10 text-green-600 dark:text-green-400'
                          : 'text-gray-500 dark:text-gray-400 hover:bg-gray-50 dark:hover:bg-gray-800/60 hover:text-gray-700 dark:hover:text-gray-200'
                      }`}
                    >
                      <Icon size={14} className="shrink-0" />
                      {!sidebarCollapsed && (
                        <span className="truncate">{t.label}</span>
                      )}
                    </button>
                  );
                })}
              </React.Fragment>
            ))}
          </div>
        </aside>

        <div className="flex-1 min-w-0 page-enter">
      {tab === 'overview' && (
        <div>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mb-6 stagger-children">
            <StatCard label="Total Users" value={stats.total} icon={<UsersIcon size={16}/>} color="green" />
            <StatCard label="Paid Users" value={stats.starter + stats.pro + stats.business} icon={<Crown size={16}/>} color="yellow" sub={`${stats.starter}S · ${stats.pro}P · ${stats.business}B`} />
            <StatCard label="Blocked" value={stats.blocked} icon={<Ban size={16}/>} color="red" />
            <StatCard label="Generations" value={stats.totalGen} icon={<Sparkles size={16}/>} color="blue" />
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3 mb-8 stagger-children">
            <StatCard label="Credits in Circulation" value={stats.totalCredits} icon={<Coins size={16}/>} color="green" />
            <StatCard label="Credits Used (lifetime)" value={stats.totalUsed} icon={<Coins size={16}/>} color="purple" />
          </div>

          <h2 className="text-sm font-bold uppercase tracking-wider text-gray-500 dark:text-gray-400 mb-3">Recent signups</h2>
          <div className="space-y-2">
            {[...users]
              .sort((a, b) => {
                const ta = a.createdAt?.toDate?.()?.getTime?.() || 0;
                const tb = b.createdAt?.toDate?.()?.getTime?.() || 0;
                return tb - ta;
              })
              .slice(0, 5)
              .map((u) => (
                <div key={u.id} className="flex items-center justify-between p-3 rounded-lg bg-white dark:bg-gray-800/50 border border-gray-200 dark:border-gray-700 hover-lift">
                  <div>
                    <p className="text-sm font-medium">{u.displayName || u.email}</p>
                    <p className="text-xs text-gray-500">{u.email}</p>
                  </div>
                  <div className="text-right">
                    <p className="text-xs text-gray-500">{u.createdAt?.toDate?.()?.toLocaleDateString?.() || '-'}</p>
                    <p className="text-[10px] uppercase font-bold text-green-500">{u.plan || 'free'}</p>
                  </div>
                </div>
              ))}
            {users.length === 0 && !usersLoading && (
              <p className="text-sm text-gray-500 text-center py-8">No users yet.</p>
            )}
          </div>
        </div>
      )}

      {tab === 'users' && (
        <div>
          <div className="flex items-center gap-2 mb-4 flex-wrap">
            <div className="relative flex-1 min-w-[200px]">
              <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search by name or email…"
                className="w-full pl-9 pr-4 py-2.5 bg-white dark:bg-gray-800/50 border border-gray-200 dark:border-gray-700 rounded-xl text-sm placeholder-gray-400 focus:outline-none focus:border-green-500 transition-all"
              />
            </div>
            <select value={planFilter} onChange={(e) => setPlanFilter(e.target.value)}
              className="px-3 py-2.5 bg-white dark:bg-gray-800/50 border border-gray-200 dark:border-gray-700 rounded-xl text-xs font-semibold uppercase tracking-wider text-gray-600 dark:text-gray-300 focus:outline-none focus:border-green-500">
              <option value="all">All plans</option>
              <option value="free">Free</option>
              <option value="starter">Starter</option>
              <option value="pro">Pro</option>
              <option value="business">Business</option>
            </select>
          </div>

          {usersLoading ? (
            <div className="flex items-center justify-center py-16">
              <Loader2 size={24} className="text-green-500 animate-spin" />
            </div>
          ) : (
            <div className="space-y-2">
              {filteredUsers.map((user) => {
                const isExpanded = expandedUid === user.id;
                const adminKeyCount = Object.values(user.adminApiKeys || {}).filter(Boolean).length;
                return (
                  <div key={user.id} className="rounded-xl bg-white dark:bg-gray-800/50 border border-gray-200 dark:border-gray-700 p-4">
                    <div className="flex items-center justify-between flex-wrap gap-2">
                      <div className="flex items-center gap-3 flex-1 min-w-0">
                        <div className="w-9 h-9 rounded-full bg-green-500 flex items-center justify-center text-[11px] font-bold text-white flex-shrink-0">
                          {(user.displayName || user.email || 'U').charAt(0).toUpperCase()}
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-2 flex-wrap">
                            <p className="text-sm font-medium truncate">{user.displayName || user.email || 'Unknown user'}</p>
                            <span className="text-[9px] px-1.5 py-0.5 rounded bg-gray-100 dark:bg-gray-700 text-gray-600 dark:text-gray-300 font-bold uppercase">{user.plan || 'free'}</span>
                            {user.category && (
                              <span className="text-[9px] px-1.5 py-0.5 rounded bg-purple-100 dark:bg-purple-900/30 text-purple-600 dark:text-purple-300 font-bold uppercase inline-flex items-center gap-0.5">
                                <TagIcon size={9} />{user.category}
                              </span>
                            )}
                            {adminKeyCount > 0 && (
                              <span className="text-[9px] px-1.5 py-0.5 rounded bg-blue-100 dark:bg-blue-900/30 text-blue-600 dark:text-blue-300 font-bold uppercase inline-flex items-center gap-0.5">
                                <KeyRound size={9} />{adminKeyCount} admin {adminKeyCount === 1 ? 'key' : 'keys'}
                              </span>
                            )}
                            {user.blocked && <span className="text-[9px] px-1.5 py-0.5 rounded bg-red-100 dark:bg-red-900/30 text-red-500 font-bold uppercase">Blocked</span>}
                          </div>
                          {user.displayName && <p className="text-xs text-gray-500 truncate">{user.email}</p>}
                          <p className="text-[10px] text-gray-400 mt-0.5">
                            <Coins size={9} className="inline-block mr-0.5 -mt-0.5 text-yellow-500" />
                            {user.credits ?? 0} credits · {user.creditsUsed ?? 0} used · {user.generations ?? 0} gens
                          </p>
                          {user.adminNote && (
                            <p className="text-[10px] text-gray-500 dark:text-gray-400 italic mt-0.5 truncate flex items-center gap-1">
                              <StickyNote size={9} />{user.adminNote}
                            </p>
                          )}
                        </div>
                      </div>
                      <div className="flex items-center gap-1 flex-wrap">
                        <button onClick={() => handleGrant(user, 50)}
                          className="p-1.5 rounded-lg text-green-500 hover:bg-green-50 dark:hover:bg-green-900/20" title="Grant 50 credits">
                          <Plus size={14} />
                        </button>
                        <button onClick={() => handleGrant(user, -50)}
                          className="p-1.5 rounded-lg text-amber-500 hover:bg-amber-50 dark:hover:bg-amber-900/20" title="Remove 50 credits">
                          <Minus size={14} />
                        </button>
                        <button onClick={() => handleSetCredits(user)}
                          className="p-1.5 rounded-lg text-gray-500 hover:bg-gray-100 dark:hover:bg-gray-700" title="Set credits">
                          <Coins size={14} />
                        </button>
                        <button onClick={() => togglePlan(user)}
                          className="p-1.5 rounded-lg text-yellow-500 hover:bg-yellow-50 dark:hover:bg-yellow-900/20" title="Cycle plan">
                          <Crown size={14} />
                        </button>
                        <button onClick={() => toggleBlock(user)}
                          className={`p-1.5 rounded-lg transition-colors ${user.blocked ? 'text-green-500 hover:bg-green-50 dark:hover:bg-green-900/20' : 'text-gray-400 hover:bg-gray-100 dark:hover:bg-gray-700'}`}
                          title={user.blocked ? 'Unblock' : 'Block'}>
                          {user.blocked ? <UserCheck size={14} /> : <UserX size={14} />}
                        </button>
                        <button onClick={() => setExpandedUid(isExpanded ? null : user.id)}
                          className={`p-1.5 rounded-lg transition-colors ${isExpanded ? 'bg-green-100 dark:bg-green-900/20 text-green-600' : 'text-gray-400 hover:bg-gray-100 dark:hover:bg-gray-700'}`}
                          title={isExpanded ? 'Collapse' : 'Note · Category · Admin keys'}>
                          {isExpanded ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
                        </button>
                        <button onClick={() => handleDeleteUser(user)}
                          className="p-1.5 rounded-lg text-gray-400 hover:text-red-500 hover:bg-red-50 dark:hover:bg-red-900/20" title="Delete record">
                          <Trash2 size={14} />
                        </button>
                      </div>
                    </div>

                    {isExpanded && (
                      <UserExtras
                        user={user}
                        onSaveNote={(v) => handleSaveNote(user, v)}
                        onSaveCategory={(v) => handleSaveCategory(user, v)}
                        onSaveAdminKey={(provider, value) => handleSaveAdminKey(user, provider, value)}
                        onSaveAdminKeyNote={(provider, note) => handleSaveAdminKeyNote(user, provider, note)}
                      />
                    )}
                  </div>
                );
              })}
              {filteredUsers.length === 0 && <p className="text-center text-sm text-gray-500 py-8">No users found.</p>}
            </div>
          )}
        </div>
      )}

      {tab === 'payments' && (
        <div>
          {paymentsLoading ? (
            <div className="flex items-center justify-center py-16"><Loader2 size={24} className="text-green-500 animate-spin" /></div>
          ) : paymentReqs.length === 0 ? (
            <p className="text-sm text-gray-500 text-center py-12">No payment requests yet.</p>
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
                  <div key={p.id} className="rounded-xl bg-white dark:bg-gray-800/50 border border-gray-200 dark:border-gray-700 p-4">
                    <div className="flex items-start justify-between gap-3 flex-wrap">
                      <div className="min-w-0 flex-1">
                        <p className="text-sm font-bold">{p.planName || p.planId} · {p.methodLabel || p.method}</p>
                        <p className="text-xs text-gray-500 dark:text-gray-400 mt-0.5">
                          {p.userEmail || p.uid} · {dt}
                        </p>
                        <div className="grid grid-cols-2 md:grid-cols-4 gap-2 mt-3 text-xs">
                          <Info label="Sender">{p.senderNumber || '—'}</Info>
                          <Info label="TRX">{p.trxId}</Info>
                          <Info label="Amount">{p.amount} {p.currency || 'BDT'}</Info>
                          <Info label="USD">${p.amountUsd ?? '—'}</Info>
                        </div>
                        {p.note && <p className="text-xs text-gray-600 dark:text-gray-300 mt-2 italic">"{p.note}"</p>}
                        {p.adminNote && <p className="text-xs text-gray-500 dark:text-gray-400 mt-2">Admin note: {p.adminNote}</p>}
                      </div>
                      <div className="flex flex-col items-end gap-2">
                        <span className={`px-2.5 py-1 rounded-full text-[10px] font-bold uppercase tracking-wider ${cls}`}>{p.status || 'pending'}</span>
                        {p.status !== 'approved' && (
                          <button
                            onClick={async () => {
                              try {
                                const credits = (settingsDraft?.prices || {})[p.planId]?.credits || 0;
                                if (credits > 0) {
                                  await grantCredits(p.uid, credits);
                                  await setUserPlan(p.uid, p.planId);
                                }
                                await updatePaymentRequest(p.id, { status: 'approved', approvedAt: Date.now(), approvedBy: currentUser?.email });
                                toast.success('Approved & credits granted.');
                                refreshPayments();
                                refreshUsers();
                              } catch {
                                toast.error('Failed to approve.');
                              }
                            }}
                            className="px-3 py-1.5 rounded-lg bg-green-500 hover:bg-green-600 text-white text-[10px] font-bold uppercase tracking-wider inline-flex items-center gap-1">
                            <Check size={11} /> Approve
                          </button>
                        )}
                        {p.status !== 'rejected' && (
                          <button
                            onClick={async () => {
                              const reason = window.prompt('Rejection reason (optional)') || '';
                              try {
                                await updatePaymentRequest(p.id, { status: 'rejected', adminNote: reason });
                                toast.success('Rejected.');
                                refreshPayments();
                              } catch { toast.error('Failed to update.'); }
                            }}
                            className="px-3 py-1.5 rounded-lg border border-red-200 text-red-500 hover:bg-red-50 dark:hover:bg-red-900/20 text-[10px] font-bold uppercase tracking-wider inline-flex items-center gap-1">
                            <X size={11} /> Reject
                          </button>
                        )}
                        <button
                          onClick={async () => {
                            if (!window.confirm('Delete this request?')) return;
                            try {
                              await deletePaymentRequest(p.id);
                              setPaymentReqs((prev) => prev.filter((x) => x.id !== p.id));
                              toast.success('Deleted.');
                            } catch { toast.error('Failed to delete.'); }
                          }}
                          className="px-2 py-1 text-[10px] text-gray-400 hover:text-red-500 inline-flex items-center gap-1">
                          <Trash2 size={11} /> Delete
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {tab === 'siteconfig' && settingsDraft && (
        <div className="space-y-4">
          <SiteConfigEditor draft={settingsDraft} setDraft={setSettingsDraft} />
          <button onClick={handleSaveSettings} disabled={savingSettings}
            className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-xl bg-green-500 hover:bg-green-600 text-white text-xs font-bold uppercase tracking-wider transition-all disabled:opacity-40">
            {savingSettings ? <Loader2 size={12} className="animate-spin" /> : <Save size={12} />}
            Save site config
          </button>
        </div>
      )}

      {tab === 'tools' && settingsDraft && (
        <ToolsConfigTab
          settingsDraft={settingsDraft}
          setSettingsDraft={setSettingsDraft}
          onSave={handleSaveSettings}
          saving={savingSettings}
        />
      )}

      {tab === 'upscaler' && (
        <UpscalerPremiumTab adminEmail={currentUser?.email || ''} />
      )}

      {tab === 'extensions' && (
        <ExtensionsTab />
      )}

      {tab === 'reports' && (
        <ReportsTab />
      )}

      {tab === 'announcements' && settingsDraft && (
        <div className="space-y-4">
          <div className="rounded-xl bg-white dark:bg-gray-800/50 border border-gray-200 dark:border-gray-700 p-5">
            <h2 className="text-base font-bold mb-2 flex items-center gap-2"><Megaphone size={14} className="text-green-500" /> Site banner</h2>
            <p className="text-xs text-gray-500 dark:text-gray-400 mb-3">Shown at the top of the dashboard for everyone. Leave empty to hide.</p>
            <textarea
              value={settingsDraft.announcement || ''}
              onChange={(e) => setSettingsDraft({ ...settingsDraft, announcement: e.target.value })}
              placeholder="e.g. New: Image-to-Prompt is now 30% faster. Top-up credits at 20% off this week."
              rows={4}
              className="w-full px-3 py-2.5 bg-gray-50 dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-lg text-sm focus:outline-none focus:border-green-500 transition-all resize-none"
            />
            <button onClick={handleSaveSettings} disabled={savingSettings}
              className="mt-3 inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-green-500 hover:bg-green-600 text-white text-xs font-bold uppercase tracking-wider transition-all disabled:opacity-40">
              {savingSettings ? <Loader2 size={12} className="animate-spin" /> : <Save size={12} />}
              Save
            </button>
          </div>
        </div>
      )}

      {tab === 'settings' && settingsDraft && (
        <div className="space-y-4">
          <div className="rounded-xl bg-white dark:bg-gray-800/50 border border-gray-200 dark:border-gray-700 p-5">
            <h2 className="text-base font-bold mb-3 flex items-center gap-2"><Sliders size={14} className="text-green-500" /> Platform configuration</h2>
            <div className="grid md:grid-cols-2 gap-4">
              <NumberField label="Default credits for new users" value={settingsDraft.defaultCredits}
                onChange={(v) => setSettingsDraft({ ...settingsDraft, defaultCredits: v })} />
              <NumberField label="Credits per generation" value={settingsDraft.generationCost}
                onChange={(v) => setSettingsDraft({ ...settingsDraft, generationCost: v })} min={0} step={1} />
              <BoolField label="Allow new sign ups" value={settingsDraft.signupEnabled}
                onChange={(v) => setSettingsDraft({ ...settingsDraft, signupEnabled: v })} />
              <BoolField
                label="Maintenance mode"
                value={settingsDraft.maintenanceMode}
                onChange={(v) => {
                  // Confirm before turning ON — turning it on locks every
                  // non-admin user out of the workbench.
                  if (v && !settingsDraft.maintenanceMode) {
                    if (!window.confirm('Turn on maintenance mode? All non-admin users will be locked out of the dashboard until you turn it off.')) {
                      return;
                    }
                  }
                  setSettingsDraft({ ...settingsDraft, maintenanceMode: v });
                }}
              />
            </div>
          </div>

          <div className="rounded-xl bg-white dark:bg-gray-800/50 border border-gray-200 dark:border-gray-700 p-5">
            <h2 className="text-base font-bold mb-1 flex items-center gap-2"><KeyRound size={14} className="text-green-500" /> Sign-in methods</h2>
            <p className="text-xs text-gray-500 dark:text-gray-400 mb-3">
              Google sign-in is always available. Toggle <strong>Email + password</strong> off to force every user
              through Google OAuth — the email / password form disappears from the auth modal site-wide.
              Existing email accounts keep working (you can flip this back on at any time without losing data).
            </p>
            <div className="grid md:grid-cols-2 gap-4">
              <BoolField
                label="Email + password sign-in"
                value={settingsDraft.auth?.passwordEnabled !== false}
                onChange={(v) => setSettingsDraft({
                  ...settingsDraft,
                  auth: { ...(settingsDraft.auth || {}), passwordEnabled: v },
                })}
              />
              <div className="flex flex-col gap-1 px-3 py-2.5 bg-gray-50 dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-lg opacity-80">
                <span className="text-[11px] font-bold uppercase tracking-wider text-gray-600 dark:text-gray-400">Google sign-in</span>
                <span className="text-xs text-gray-500 dark:text-gray-400">Always on — managed in Firebase Console.</span>
              </div>
            </div>
          </div>

          <div className="rounded-xl bg-white dark:bg-gray-800/50 border border-gray-200 dark:border-gray-700 p-5">
            <h2 className="text-base font-bold mb-1 flex items-center gap-2"><Cpu size={14} className="text-green-500" /> AI Providers</h2>
            <p className="text-xs text-gray-500 dark:text-gray-400 mb-3">
              Each provider has two independent toggles: <strong>On / Off</strong> hides or shows the provider site-wide,
              and <strong>Free / Pro</strong> controls who can use it — Free providers are visible to every signed-in user,
              while Pro providers are limited to paid plans (starter / pro / business). Pro gating still respects
              per-user admin keys you've provisioned, so a single free user can be granted access without upgrading
              their plan.
            </p>
            <div className="grid sm:grid-cols-2 gap-2">
              {PROVIDERS.map((p) => {
                const enabled = settingsDraft.aiProviders?.[p.id] !== false;
                const tier = settingsDraft.providerAccess?.[p.id] === 'pro' ? 'pro' : 'free';
                const setEnabled = (next) => setSettingsDraft({
                  ...settingsDraft,
                  aiProviders: {
                    ...(settingsDraft.aiProviders || {}),
                    [p.id]: next,
                  },
                });
                const setTier = (next) => setSettingsDraft({
                  ...settingsDraft,
                  providerAccess: {
                    ...(settingsDraft.providerAccess || {}),
                    [p.id]: next,
                  },
                });
                return (
                  <div
                    key={p.id}
                    className={`flex flex-col gap-1.5 px-3 py-3 rounded-lg border transition-colors text-left ${
                      enabled
                        ? 'bg-green-50 dark:bg-green-900/20 border-green-300 dark:border-green-700'
                        : 'bg-gray-50 dark:bg-gray-800 border-gray-200 dark:border-gray-700 opacity-70'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <p className="text-sm font-bold truncate">{p.name}</p>
                          {p.featured && (
                            <span className="text-[8px] px-1.5 py-0.5 rounded bg-amber-100 dark:bg-amber-900/40 text-amber-700 dark:text-amber-300 font-bold uppercase tracking-wider shrink-0">Top AI</span>
                          )}
                          {p.free && (
                            <span className="text-[8px] px-1.5 py-0.5 rounded bg-green-100 dark:bg-green-900/40 text-green-700 dark:text-green-300 font-bold uppercase tracking-wider shrink-0">Free key</span>
                          )}
                          {p.textOnly && (
                            <span className="text-[8px] px-1.5 py-0.5 rounded bg-amber-100 dark:bg-amber-900/40 text-amber-700 dark:text-amber-300 font-bold uppercase tracking-wider shrink-0">Text only</span>
                          )}
                          {p.proxied && (
                            <span className="text-[8px] px-1.5 py-0.5 rounded bg-blue-100 dark:bg-blue-900/40 text-blue-700 dark:text-blue-300 font-bold uppercase tracking-wider shrink-0">Via proxy</span>
                          )}
                        </div>
                        <p className="text-[10px] text-gray-500 dark:text-gray-400 truncate mt-0.5">{p.model}</p>
                      </div>
                      <button
                        type="button"
                        onClick={() => setEnabled(!enabled)}
                        className={`text-[9px] font-bold uppercase tracking-wider px-2 py-0.5 rounded shrink-0 transition-colors ${
                          enabled
                            ? 'bg-green-500 hover:bg-green-600 text-white'
                            : 'bg-gray-300 dark:bg-gray-700 text-gray-600 dark:text-gray-300 hover:bg-gray-400'
                        }`}
                        title={enabled ? 'Click to disable' : 'Click to enable'}
                      >
                        {enabled ? 'On' : 'Off'}
                      </button>
                    </div>
                    {p.description && (
                      <p className="text-[11px] text-gray-600 dark:text-gray-300 leading-snug">{p.description}</p>
                    )}
                    {p.freeLimit && (
                      <p className="text-[10px] text-gray-400 dark:text-gray-500 font-mono">{p.freeLimit}</p>
                    )}
                    <div className="flex items-center gap-1 pt-1.5 mt-1 border-t border-green-200/50 dark:border-green-900/40">
                      <span className="text-[10px] font-bold uppercase tracking-wider text-gray-500 dark:text-gray-400 mr-1">Access</span>
                      <button
                        type="button"
                        onClick={() => setTier('free')}
                        className={`flex-1 px-2 py-1 rounded text-[10px] font-bold uppercase tracking-wider transition-colors ${
                          tier === 'free'
                            ? 'bg-green-500 text-white shadow-sm'
                            : 'bg-white dark:bg-gray-800 text-gray-500 hover:text-gray-800 dark:hover:text-gray-200 border border-gray-200 dark:border-gray-700'
                        }`}
                        title="All signed-in users can use this provider"
                      >
                        Free
                      </button>
                      <button
                        type="button"
                        onClick={() => setTier('pro')}
                        className={`flex-1 px-2 py-1 rounded text-[10px] font-bold uppercase tracking-wider transition-colors ${
                          tier === 'pro'
                            ? 'bg-purple-500 text-white shadow-sm'
                            : 'bg-white dark:bg-gray-800 text-gray-500 hover:text-gray-800 dark:hover:text-gray-200 border border-gray-200 dark:border-gray-700'
                        }`}
                        title="Only paid-plan users (starter / pro / business) can use this provider"
                      >
                        Pro
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="mt-5 pt-4 border-t border-gray-100 dark:border-gray-700/50">
              <label className="block text-xs font-bold text-gray-600 dark:text-gray-300 uppercase tracking-wider mb-1.5">
                API Keys modal notice
              </label>
              <p className="text-[11px] text-gray-500 dark:text-gray-400 mb-2">
                Shown as a banner at the top of every user's API Keys modal. Leave empty to hide.
                Useful for announcements like "Free Gemini quota expires Nov 30" or "Use admin-provided
                keys, do not share." Plain text — line breaks preserved.
              </p>
              <textarea
                value={settingsDraft.apiKeysNotice ?? ''}
                onChange={(e) => setSettingsDraft({ ...settingsDraft, apiKeysNotice: e.target.value })}
                rows={3}
                maxLength={500}
                placeholder="e.g. Premium Gemini quota active until Nov 30. Contact admin for additional keys."
                className="w-full px-3 py-2 bg-gray-50 dark:bg-gray-900 border border-gray-200 dark:border-gray-700 rounded-lg text-sm focus:outline-none focus:border-green-500"
              />
              <p className="text-[10px] text-gray-400 mt-1">{(settingsDraft.apiKeysNotice || '').length} / 500 chars</p>
            </div>
          </div>

          <div className="rounded-xl bg-white dark:bg-gray-800/50 border border-gray-200 dark:border-gray-700 p-5">
            <h2 className="text-base font-bold mb-1 flex items-center gap-2"><KeyRound size={14} className="text-green-500" /> Tier API keys</h2>
            <p className="text-xs text-gray-500 dark:text-gray-400 mb-3">
              Two pools — <strong>Free</strong> (used by every free-plan user) and <strong>Pro</strong>
              (shared by every paid plan: starter, pro and business). Keys saved here are silently injected
              into the matching tier's users — they never see the keys but their generations use them and
              auto-fallback alongside the user's own keys. Per-user admin keys (set on the Users tab) still
              take priority. Stored in the access-controlled
              <code className="mx-1 px-1 rounded bg-gray-100 dark:bg-gray-800 font-mono text-[10px]">tier_api_keys</code>
              collection — never in the public site config. Clear the field and click save to remove a key.
            </p>
            <div className="space-y-4">
              {TIER_PLAN_IDS.map((tier) => {
                const saved = tierKeys[tier] || {};
                const draft = tierKeyDrafts[tier] || {};
                const configuredCount = Object.values(saved).filter(Boolean).length;
                return (
                  <div key={tier} className="rounded-lg border border-gray-200 dark:border-gray-700 bg-gray-50 dark:bg-gray-800/40 p-3">
                    <div className="flex items-center justify-between mb-2">
                      <p className="text-xs font-bold uppercase tracking-wider text-gray-700 dark:text-gray-200 flex items-center gap-1.5">
                        <span className={`text-[9px] px-1.5 py-0.5 rounded font-bold ${
                          tier === 'pro'
                            ? 'bg-purple-100 dark:bg-purple-900/40 text-purple-700 dark:text-purple-300'
                            : 'bg-green-100 dark:bg-green-900/40 text-green-700 dark:text-green-300'
                        }`}>{tier}</span>
                        <span className="text-[10px] font-normal text-gray-500 dark:text-gray-400 normal-case">
                          {tier === 'pro' ? '(starter / pro / business plans)' : '(free plan)'}
                        </span>
                      </p>
                      <p className="text-[10px] text-gray-400">{configuredCount} key{configuredCount === 1 ? '' : 's'} configured</p>
                    </div>
                    <div className="space-y-2">
                      {PROVIDERS.map((p) => {
                        const slot = `${tier}:${p.id}`;
                        const draftValue = draft[p.id] ?? '';
                        const savedValue = saved[p.id] ?? '';
                        const dirty = draftValue !== savedValue;
                        const saving = !!savingTierKey[slot];
                        return (
                          <div key={p.id} className="flex flex-col sm:flex-row sm:items-center gap-2">
                            <label className="text-[11px] font-bold text-gray-600 dark:text-gray-300 uppercase tracking-wider sm:w-28 flex-shrink-0 flex items-center gap-1">
                              {p.name}
                              {p.featured && <Sparkles size={9} className="text-amber-500" />}
                            </label>
                            <input
                              type="password"
                              value={draftValue}
                              onChange={(e) => setTierKeyDrafts((prev) => ({
                                ...prev,
                                [tier]: { ...(prev[tier] || {}), [p.id]: e.target.value },
                              }))}
                              placeholder={p.keyHint ? `Format: ${p.keyHint}` : `Paste ${p.name} key`}
                              className="flex-1 px-2.5 py-1.5 bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-700 rounded-lg text-xs font-mono focus:outline-none focus:border-green-500"
                            />
                            <button
                              type="button"
                              onClick={() => setTutorialFor(p.id)}
                              title={`How to get a ${p.name} API key`}
                              className="p-1.5 rounded-lg text-gray-500 hover:text-green-600 dark:hover:text-green-400 hover:bg-gray-100 dark:hover:bg-gray-700 transition-colors"
                            >
                              <HelpCircle size={14} />
                            </button>
                            <button
                              onClick={() => handleSaveTierKey(tier, p.id)}
                              disabled={!dirty || saving}
                              className="px-3 py-1.5 rounded-lg bg-green-500 hover:bg-green-600 text-white text-[10px] font-bold uppercase tracking-wider disabled:opacity-30 disabled:cursor-not-allowed inline-flex items-center gap-1"
                            >
                              {saving ? <Loader2 size={11} className="animate-spin" /> : <Save size={11} />}
                              {savedValue && !draftValue ? 'Remove' : 'Save'}
                            </button>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="rounded-xl bg-white dark:bg-gray-800/50 border border-gray-200 dark:border-gray-700 p-5">
            <h2 className="text-base font-bold mb-3">Pricing tiers</h2>
            <p className="text-xs text-gray-500 dark:text-gray-400 mb-3">Edit names, prices and credits. Saved values appear on /pricing and /credits immediately.</p>
            <div className="space-y-3">
              {Object.entries(settingsDraft.prices || {}).map(([id, pack]) => (
                <div key={id} className="grid grid-cols-1 sm:grid-cols-3 gap-2 items-center p-3 rounded-lg bg-gray-50 dark:bg-gray-800 border border-gray-200 dark:border-gray-700">
                  <p className="text-xs font-bold uppercase tracking-wider text-gray-500">{id}</p>
                  <input type="number" value={pack.price}
                    onChange={(e) => setSettingsDraft({ ...settingsDraft, prices: { ...settingsDraft.prices, [id]: { ...pack, price: Number(e.target.value) || 0 } } })}
                    className="px-2.5 py-1.5 bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-700 rounded-lg text-sm focus:outline-none focus:border-green-500" />
                  <input type="number" value={pack.credits}
                    onChange={(e) => setSettingsDraft({ ...settingsDraft, prices: { ...settingsDraft.prices, [id]: { ...pack, credits: Number(e.target.value) || 0 } } })}
                    className="px-2.5 py-1.5 bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-700 rounded-lg text-sm focus:outline-none focus:border-green-500" />
                </div>
              ))}
            </div>
          </div>

          <button onClick={handleSaveSettings} disabled={savingSettings}
            className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-xl bg-green-500 hover:bg-green-600 text-white text-xs font-bold uppercase tracking-wider transition-all disabled:opacity-40">
            {savingSettings ? <Loader2 size={12} className="animate-spin" /> : <Save size={12} />}
            Save Settings
          </button>
        </div>
      )}

      {tab === 'messages' && (
        <div>
          {messagesLoading ? (
            <div className="flex items-center justify-center py-16">
              <Loader2 size={24} className="text-green-500 animate-spin" />
            </div>
          ) : messages.length === 0 ? (
            <p className="text-sm text-gray-500 text-center py-12">No contact messages yet.</p>
          ) : (
            <div className="space-y-3">
              {messages.map((m) => (
                <div key={m.id} className="rounded-xl bg-white dark:bg-gray-800/50 border border-gray-200 dark:border-gray-700 p-4">
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-semibold">{m.subject || '(no subject)'}</p>
                      <p className="text-xs text-gray-500 mt-0.5">From {m.name} &lt;{m.email}&gt; · {m.createdAt?.toDate?.()?.toLocaleString?.() || ''}</p>
                      <p className="text-sm text-gray-700 dark:text-gray-300 mt-2 whitespace-pre-wrap">{m.body}</p>
                    </div>
                    <button onClick={() => handleDeleteMessage(m)}
                      className="p-1.5 rounded text-gray-400 hover:text-red-500 transition-colors"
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

        </div>
      </div>

      <HowToGetApiModal
        open={Boolean(tutorialFor)}
        providerId={tutorialFor}
        providerName={tutorialFor ? (PROVIDERS.find((p) => p.id === tutorialFor)?.name || '') : ''}
        onClose={() => setTutorialFor(null)}
      />
    </PageLayout>
  );
}

function Info({ label, children }) {
  return (
    <div>
      <p className="text-[10px] font-bold uppercase tracking-wider text-gray-500 dark:text-gray-400">{label}</p>
      <p className="text-xs font-mono mt-0.5 break-all">{children}</p>
    </div>
  );
}

function StatCard({ label, value, icon, color = 'green', sub }) {
  const colors = {
    green: 'bg-green-100 dark:bg-green-900/30 text-green-600 dark:text-green-400',
    yellow: 'bg-yellow-100 dark:bg-yellow-900/30 text-yellow-600 dark:text-yellow-400',
    red: 'bg-red-100 dark:bg-red-900/30 text-red-500',
    blue: 'bg-blue-100 dark:bg-blue-900/30 text-blue-500',
    purple: 'bg-purple-100 dark:bg-purple-900/30 text-purple-500',
  };
  return (
    <div className="rounded-xl bg-white dark:bg-gray-800/50 border border-gray-200 dark:border-gray-700 p-4 hover-lift">
      <div className="flex items-center gap-2 mb-2">
        <div className={`p-1.5 rounded-lg ${colors[color]}`}>{icon}</div>
        <span className="text-[10px] font-bold uppercase tracking-wider text-gray-500 dark:text-gray-400">{label}</span>
      </div>
      <p className="text-2xl font-extrabold">{value}</p>
      {sub && <p className="text-[10px] text-gray-400 mt-0.5">{sub}</p>}
    </div>
  );
}

function NumberField({ label, value, onChange, min = 0, step = 1 }) {
  return (
    <div>
      <label className="block text-xs font-bold text-gray-600 dark:text-gray-400 uppercase tracking-wider mb-1.5">{label}</label>
      <input
        type="number"
        value={value ?? 0}
        min={min}
        step={step}
        onChange={(e) => onChange(Number(e.target.value) || 0)}
        className="w-full px-3 py-2.5 bg-gray-50 dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-lg text-sm focus:outline-none focus:border-green-500 transition-all"
      />
    </div>
  );
}

function BoolField({ label, value, onChange }) {
  return (
    <div className="flex items-center justify-between py-2">
      <span className="text-xs font-bold text-gray-600 dark:text-gray-400 uppercase tracking-wider">{label}</span>
      <button
        onClick={() => onChange(!value)}
        className={`w-10 h-5 rounded-full flex items-center transition-colors ${value ? 'bg-green-500 justify-end' : 'bg-gray-200 dark:bg-gray-700 justify-start'}`}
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

function UserExtras({ user, onSaveNote, onSaveCategory, onSaveAdminKey, onSaveAdminKeyNote }) {
  const [note, setNote] = useState(user.adminNote || '');
  const [category, setCategory] = useState(user.category || '');
  const [keyInputs, setKeyInputs] = useState({});
  const [keyNoteDrafts, setKeyNoteDrafts] = useState(() => ({ ...(user.adminApiKeyNotes || {}) }));

  // Re-sync local state if the user record changes upstream (e.g. another
  // admin edits the same user concurrently).
  useEffect(() => {
    setNote(user.adminNote || '');
    setCategory(user.category || '');
    setKeyNoteDrafts({ ...(user.adminApiKeyNotes || {}) });
  }, [user.adminNote, user.category, user.adminApiKeyNotes, user.id]);

  return (
    <div className="mt-4 pt-4 border-t border-gray-200 dark:border-gray-700 space-y-4">
      <div className="grid sm:grid-cols-2 gap-4">
        <div>
          <label className="block text-[10px] font-bold uppercase tracking-wider text-gray-500 dark:text-gray-400 mb-1.5 flex items-center gap-1">
            <StickyNote size={10} /> Admin note
          </label>
          <div className="flex items-center gap-2">
            <input
              type="text"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="e.g. lifetime user, my student, refunded..."
              className="flex-1 px-3 py-2 bg-gray-50 dark:bg-gray-900 border border-gray-200 dark:border-gray-700 rounded-lg text-sm focus:outline-none focus:border-green-500"
            />
            <button
              type="button"
              onClick={() => onSaveNote(note)}
              disabled={(note || '') === (user.adminNote || '')}
              className="px-3 py-2 rounded-lg bg-green-500 hover:bg-green-600 text-white text-[10px] font-bold uppercase tracking-wider disabled:opacity-30 disabled:cursor-not-allowed inline-flex items-center gap-1"
            >
              <Save size={11} /> Save
            </button>
          </div>
        </div>
        <div>
          <label className="block text-[10px] font-bold uppercase tracking-wider text-gray-500 dark:text-gray-400 mb-1.5 flex items-center gap-1">
            <TagIcon size={10} /> Category
          </label>
          <div className="flex items-center gap-2">
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              className="flex-1 px-3 py-2 bg-gray-50 dark:bg-gray-900 border border-gray-200 dark:border-gray-700 rounded-lg text-sm focus:outline-none focus:border-green-500"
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
              className="w-28 px-3 py-2 bg-gray-50 dark:bg-gray-900 border border-gray-200 dark:border-gray-700 rounded-lg text-xs focus:outline-none focus:border-green-500"
            />
            <button
              type="button"
              onClick={() => onSaveCategory(category)}
              disabled={(category || '') === (user.category || '')}
              className="px-3 py-2 rounded-lg bg-green-500 hover:bg-green-600 text-white text-[10px] font-bold uppercase tracking-wider disabled:opacity-30 disabled:cursor-not-allowed inline-flex items-center gap-1"
            >
              <Save size={11} /> Save
            </button>
          </div>
        </div>
      </div>

      <div>
        <label className="block text-[10px] font-bold uppercase tracking-wider text-gray-500 dark:text-gray-400 mb-1.5 flex items-center gap-1">
          <KeyRound size={10} /> Admin-provided API keys
        </label>
        <p className="text-[10px] text-gray-500 dark:text-gray-400 mb-2 italic">
          The user can use these keys for generation but cannot view or remove them.
          Keys live on the user's private Firestore doc.
        </p>
        <div className="space-y-3">
          {PROVIDERS.map((p) => {
            const existing = user.adminApiKeys?.[p.id] || '';
            const masked = existing ? `${existing.slice(0, 6)}…${existing.slice(-4)}` : '';
            const inputValue = keyInputs[p.id] ?? '';
            const savedNote = user.adminApiKeyNotes?.[p.id] || '';
            const draftNote = keyNoteDrafts[p.id] ?? '';
            const noteDirty = (draftNote || '') !== (savedNote || '');
            return (
              <div key={p.id} className="rounded-lg bg-gray-50 dark:bg-gray-900/40 border border-gray-100 dark:border-gray-800 p-2 space-y-1.5">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="w-24 text-xs font-bold text-gray-600 dark:text-gray-300">{p.name}</span>
                  {existing && (
                    <span className="text-[10px] font-mono px-2 py-1 rounded bg-blue-100 dark:bg-blue-900/30 text-blue-600 dark:text-blue-300">
                      {masked}
                    </span>
                  )}
                  <input
                    type="password"
                    autoComplete="new-password"
                    value={inputValue}
                    onChange={(e) => setKeyInputs((prev) => ({ ...prev, [p.id]: e.target.value }))}
                    placeholder={existing ? 'Replace key…' : (p.keyHint ? `Format: ${p.keyHint}` : `Paste ${p.keyPrefix || p.name} key`)}
                    className="flex-1 min-w-[140px] px-3 py-1.5 bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-700 rounded-lg text-xs font-mono focus:outline-none focus:border-green-500"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      if (!inputValue) return;
                      onSaveAdminKey(p.id, inputValue.trim());
                      setKeyInputs((prev) => ({ ...prev, [p.id]: '' }));
                    }}
                    disabled={!inputValue}
                    className="px-2.5 py-1.5 rounded-lg bg-green-500 hover:bg-green-600 text-white text-[10px] font-bold uppercase tracking-wider disabled:opacity-30 disabled:cursor-not-allowed inline-flex items-center gap-1"
                  >
                    <Save size={10} />
                  </button>
                  {existing && (
                    <button
                      type="button"
                      onClick={() => {
                        if (window.confirm(`Remove the admin-provided ${p.name} key for ${user.email}?`)) {
                          onSaveAdminKey(p.id, '');
                        }
                      }}
                      className="px-2.5 py-1.5 rounded-lg text-red-500 hover:bg-red-50 dark:hover:bg-red-900/20 text-[10px] font-bold uppercase tracking-wider inline-flex items-center gap-1"
                      title="Remove key"
                    >
                      <Trash2 size={10} />
                    </button>
                  )}
                </div>
                <div className="flex items-center gap-2">
                  <span className="w-24 text-[10px] font-bold uppercase tracking-wider text-gray-400 inline-flex items-center gap-1">
                    <StickyNote size={10} /> Note
                  </span>
                  <input
                    type="text"
                    value={draftNote}
                    onChange={(e) => setKeyNoteDrafts((prev) => ({ ...prev, [p.id]: e.target.value }))}
                    placeholder='Visible to user — e.g. "Validity: 30 days" or "Premium account"'
                    maxLength={280}
                    className="flex-1 px-3 py-1.5 bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-700 rounded-lg text-xs focus:outline-none focus:border-green-500"
                  />
                  <button
                    type="button"
                    onClick={() => onSaveAdminKeyNote(p.id, draftNote.trim())}
                    disabled={!noteDirty}
                    className="px-2.5 py-1.5 rounded-lg bg-green-500 hover:bg-green-600 text-white text-[10px] font-bold uppercase tracking-wider disabled:opacity-30 disabled:cursor-not-allowed inline-flex items-center gap-1"
                    title="Save note"
                  >
                    <Save size={10} />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
