import React, { useEffect, useState } from 'react';
import {
  Bell,
  Plus,
  Trash2,
  Loader2,
  Save,
  Mail,
  Send,
  Globe,
  Shield,
  Crown,
  Users,
  AlertTriangle,
  CheckCircle,
  Info,
  Clock,
} from 'lucide-react';
import {
  createNotification,
  deleteNotification,
  subscribeToNotifications,
  sendEmailNotification,
  toNotificationDate,
} from '../../services/notificationService';
import { updateAppSettings } from '../../services/userService';
import { useToast } from '../../contexts/ToastContext';
import ConfirmDialog from './ConfirmDialog';
import { ADMIN_THEMES, ADMIN_DISABLED_BTN } from './adminTheme';
import AdminSectionHeader from './AdminSectionHeader';

const theme = ADMIN_THEMES.overview;

const TIER_OPTIONS = [
  { id: 'all', label: 'All users', icon: Globe, color: 'text-[#2563EB]' },
  { id: 'free', label: 'Free only', icon: Shield, color: 'text-[#64748B]' },
  { id: 'pro', label: 'Pro only', icon: Crown, color: 'text-[#B45309]' },
  { id: 'plus', label: 'Plus only', icon: Users, color: 'text-[#6D28D9]' },
  { id: 'expired', label: 'Expired plans', icon: AlertTriangle, color: 'text-[#DC2626]' },
];

const TYPE_OPTIONS = [
  { id: 'info', label: 'Info', icon: Info, color: 'text-[#2563EB]' },
  { id: 'success', label: 'Success', icon: CheckCircle, color: 'text-[#15803D]' },
  { id: 'warning', label: 'Warning', icon: AlertTriangle, color: 'text-[#B45309]' },
  { id: 'update', label: 'Update', icon: Bell, color: 'text-[#15803D]' },
];

export default function NotificationsTab({ settingsDraft, setSettingsDraft }) {
  const toast = useToast();
  const [notifications, setNotifications] = useState([]);
  const [loading, setLoading] = useState(true);
  const [innerTab, setInnerTab] = useState('list');
  const [saving, setSaving] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState(null);
  const [testEmailOpen, setTestEmailOpen] = useState(false);
  const [testEmail, setTestEmail] = useState('');

  // Shared input styling for this tab (overview focus).
  const inputCls = `w-full px-3 py-2 bg-white dark:bg-[#0F1F16] border border-[#E6EBE8] dark:border-[#1E3327] rounded-[12px] text-sm text-[#0B1F14] dark:text-gray-100 placeholder-[#94A3B8] focus:outline-none ${theme.focus}`;

  // Add form state
  const [form, setForm] = useState({ title: '', body: '', href: '', tier: 'all', type: 'info' });

  // Email config state
  const [emailConfig, setEmailConfig] = useState({
    serviceId: '',
    templateId: '',
    publicKey: '',
    fromName: 'CSV Tree',
  });

  // Subscribe to notifications from Firestore
  useEffect(() => {
    setLoading(true);
    const unsub = subscribeToNotifications((items) => {
      setNotifications(items);
      setLoading(false);
    });
    return unsub;
  }, []);

  // Load email config from settings
  useEffect(() => {
    const cfg = settingsDraft?.notificationSettings?.emailConfig;
    if (cfg) setEmailConfig((prev) => ({ ...prev, ...cfg }));
  }, [settingsDraft]);

  async function handleAdd() {
    if (!form.title.trim()) { toast.error('Title required'); return; }
    try {
      await createNotification(form);
      setForm({ title: '', body: '', href: '', tier: 'all', type: 'info' });
      setInnerTab('list');
      toast.success('Notification published');
    } catch (err) {
      console.error(err);
      toast.error('Failed to add notification');
    }
  }

  async function handleDelete(id) {
    setConfirmDeleteId(id);
  }

  async function confirmDeleteNotification() {
    const id = confirmDeleteId;
    setConfirmDeleteId(null);
    if (!id) return;
    try {
      await deleteNotification(id);
    } catch (err) {
      console.error(err);
      toast.error('Failed to delete notification');
    }
  }

  async function handleSaveEmailConfig() {
    setSaving(true);
    try {
      const patch = {
        notificationSettings: {
          ...(settingsDraft?.notificationSettings || {}),
          emailEnabled: !!(emailConfig.serviceId && emailConfig.templateId && emailConfig.publicKey),
          emailConfig,
        },
      };
      await updateAppSettings(patch);
      setSettingsDraft((prev) => ({ ...prev, ...patch }));
      toast.success('Email config saved');
    } catch (err) {
      console.error(err);
      toast.error('Failed to save email config');
    } finally {
      setSaving(false);
    }
  }

  async function handleTestEmail() {
    setTestEmail('');
    setTestEmailOpen(true);
  }

  async function confirmTestEmail() {
    const to = testEmail.trim();
    if (!to) return;
    setTestEmailOpen(false);
    setSaving(true);
    try {
      const ok = await sendEmailNotification({
        toEmail: to,
        subject: 'Test notification from CSV Tree',
        body: 'This is a test email notification. If you received this, EmailJS is configured correctly!',
        settings: { notificationSettings: { emailConfig } },
      });
      if (ok) toast.success('Email sent!');
      else toast.error('Failed — check config');
    } finally {
      setSaving(false);
    }
  }

  const tierColor = (tier) => {
    const opt = TIER_OPTIONS.find((t) => t.id === tier);
    return opt?.color || 'text-[#64748B]';
  };
  const typeIcon = (type) => {
    const opt = TYPE_OPTIONS.find((t) => t.id === type);
    return opt?.icon || Info;
  };
  const typeColor = (type) => {
    const opt = TYPE_OPTIONS.find((t) => t.id === type);
    return opt?.color || 'text-[#64748B]';
  };

  return (
    <div className="space-y-4">
      <AdminSectionHeader
        theme={theme}
        icon={Bell}
        title="Notifications"
        tagline="Publish in-app announcements and configure email delivery."
      />
      {/* Inner tabs */}
      <div className={`${theme.card} flex gap-1 p-1 overflow-x-auto`}>
        {[['list', 'All'], ['add', 'Add New'], ['email', 'Email Config']].map(([id, label]) => (
          <button key={id} onClick={() => setInnerTab(id)}
            className={`px-3 py-1.5 rounded-full text-[11px] font-bold uppercase tracking-wider whitespace-nowrap transition-all ${
              innerTab === id ? theme.pillActive : theme.pillIdle
            }`}>
            {label}
          </button>
        ))}
      </div>

      {/* List */}
      {innerTab === 'list' && (
        <div className={`${theme.card} p-5`}>
          <h2 className="text-base font-bold font-display text-[#0B1F14] dark:text-gray-100 mb-3 flex items-center gap-2">
            <Bell size={16} className={theme.accentText} /> Notifications
            <span className="text-xs font-normal text-[#64748B] dark:text-gray-400">({notifications.length})</span>
          </h2>
          {loading ? (
            <div className="py-8 text-center"><Loader2 size={20} className={`${theme.accentText} animate-spin mx-auto`} /></div>
          ) : notifications.length === 0 ? (
            <p className="text-sm text-[#64748B] dark:text-gray-400 text-center py-8">No notifications yet.</p>
          ) : (
            <div className="space-y-2">
              {notifications.map((n) => {
                const Icon = typeIcon(n.type);
                const dt = toNotificationDate(n.createdAt);
                return (
                  <div key={n.id} className={`p-3 ${theme.inner} flex items-start justify-between gap-3`}>
                    <div className="flex items-start gap-2 flex-1 min-w-0">
                      <Icon size={14} className={`${typeColor(n.type)} mt-0.5 flex-shrink-0`} />
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <p className="text-sm font-medium">{n.title}</p>
                          <span className={`text-[9px] px-1.5 py-0.5 rounded font-bold uppercase ${tierColor(n.tier)} bg-[#F1F5F2] dark:bg-white/5`}>
                            {n.tier || 'all'}
                          </span>
                          <span className="text-[9px] px-1.5 py-0.5 rounded bg-[#F1F5F2] dark:bg-white/5 text-[#64748B] dark:text-gray-400 font-bold uppercase">
                            {n.type || 'info'}
                          </span>
                          {n.auto && <span className="text-[9px] px-1.5 py-0.5 rounded bg-[#DBEAFE] dark:bg-blue-900/30 text-[#2563EB] dark:text-blue-300 font-bold uppercase">auto</span>}
                        </div>
                        {n.body && <p className="text-xs text-[#64748B] dark:text-gray-400 mt-0.5 line-clamp-2">{n.body}</p>}
                        <div className="flex items-center gap-2 mt-1">
                          {dt && <span className="text-[10px] text-[#64748B] dark:text-gray-400 flex items-center gap-1"><Clock size={9} />{dt.toLocaleDateString()}</span>}
                          {n.href && <a href={n.href} target="_blank" rel="noopener noreferrer" className={`text-[10px] ${theme.accentText} hover:underline`}>{n.href}</a>}
                        </div>
                      </div>
                    </div>
                    <button onClick={() => handleDelete(n.id)} className="p-1.5 text-[#94A3B8] hover:text-[#DC2626] dark:hover:text-red-400 flex-shrink-0" title="Delete">
                      <Trash2 size={13} />
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Add New */}
      {innerTab === 'add' && (
        <div className={`${theme.card} p-5`}>
          <h2 className="text-base font-bold font-display text-[#0B1F14] dark:text-gray-100 mb-3 flex items-center gap-2">
            <Plus size={16} className={theme.accentText} /> Add Notification
          </h2>
          <div className="space-y-3">
            <input type="text" value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })}
              placeholder="Title *" className={inputCls} />
            <textarea value={form.body} onChange={(e) => setForm({ ...form, body: e.target.value })}
              placeholder="Body (optional)" rows={3} className={inputCls} />
            <input type="text" value={form.href} onChange={(e) => setForm({ ...form, href: e.target.value })}
              placeholder="Link URL (optional)" className={inputCls} />

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-[10px] font-bold uppercase tracking-wider text-[#64748B] dark:text-gray-400 mb-1">Target tier</label>
                <div className="flex flex-wrap gap-1">
                  {TIER_OPTIONS.map((opt) => {
                    const Icon = opt.icon;
                    return (
                      <button key={opt.id} onClick={() => setForm({ ...form, tier: opt.id })}
                        className={`px-2 py-1 rounded-md text-[10px] font-bold uppercase tracking-wider border transition-all ${
                          form.tier === opt.id
                            ? `${theme.pillActive} border-transparent`
                            : 'bg-white dark:bg-[#0F1F16] text-[#64748B] dark:text-gray-400 border-[#E6EBE8] dark:border-[#1E3327] hover:border-[#86EFAC]'
                        }`}>
                        <Icon size={10} className="inline -mt-0.5 mr-0.5" />{opt.id}
                      </button>
                    );
                  })}
                </div>
              </div>
              <div>
                <label className="block text-[10px] font-bold uppercase tracking-wider text-[#64748B] dark:text-gray-400 mb-1">Type</label>
                <div className="flex flex-wrap gap-1">
                  {TYPE_OPTIONS.map((opt) => {
                    const Icon = opt.icon;
                    return (
                      <button key={opt.id} onClick={() => setForm({ ...form, type: opt.id })}
                        className={`px-2 py-1 rounded-md text-[10px] font-bold uppercase tracking-wider border transition-all ${
                          form.type === opt.id
                            ? `${theme.pillActive} border-transparent`
                            : 'bg-white dark:bg-[#0F1F16] text-[#64748B] dark:text-gray-400 border-[#E6EBE8] dark:border-[#1E3327] hover:border-[#86EFAC]'
                        }`}>
                        <Icon size={10} className="inline -mt-0.5 mr-0.5" />{opt.id}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            <p className="text-[11px] text-[#64748B] dark:text-gray-400">Publish posts the in-app notification only — no email is sent. Email delivery needs a server sender (see Email Config to test the EmailJS setup).</p>

            <button onClick={handleAdd}
              className={`px-4 py-2 rounded-[12px] ${theme.primaryBtn} text-xs font-bold uppercase tracking-wider inline-flex items-center gap-1`}>
              <Send size={12} /> Publish
            </button>
          </div>
        </div>
      )}

      {/* Email Config */}
      {innerTab === 'email' && (
        <div className={`${theme.card} p-5`}>
          <h2 className="text-base font-bold font-display text-[#0B1F14] dark:text-gray-100 mb-1 flex items-center gap-2">
            <Mail size={16} className={theme.accentText} /> Email Configuration
          </h2>
          <p className="text-xs text-[#64748B] dark:text-gray-400 mb-4">
            EmailJS free tier: 200 emails/month. Sign up at <a href="https://www.emailjs.com/" target="_blank" rel="noopener noreferrer" className={`${theme.accentText} hover:underline`}>emailjs.com</a>, create a service + template, then paste IDs below.
          </p>
          <div className="space-y-3">
            <div>
              <label className="block text-[10px] font-bold uppercase tracking-wider text-[#64748B] dark:text-gray-400 mb-1">EmailJS Service ID</label>
              <input type="text" value={emailConfig.serviceId} onChange={(e) => setEmailConfig({ ...emailConfig, serviceId: e.target.value })}
                placeholder="service_xxxxxxx" className={inputCls} />
            </div>
            <div>
              <label className="block text-[10px] font-bold uppercase tracking-wider text-[#64748B] dark:text-gray-400 mb-1">EmailJS Template ID</label>
              <input type="text" value={emailConfig.templateId} onChange={(e) => setEmailConfig({ ...emailConfig, templateId: e.target.value })}
                placeholder="template_xxxxxxx" className={inputCls} />
            </div>
            <div>
              <label className="block text-[10px] font-bold uppercase tracking-wider text-[#64748B] dark:text-gray-400 mb-1">EmailJS Public Key</label>
              <input type="text" value={emailConfig.publicKey} onChange={(e) => setEmailConfig({ ...emailConfig, publicKey: e.target.value })}
                placeholder="xxxxxxxxxxxxxxx" className={inputCls} />
            </div>
            <div>
              <label className="block text-[10px] font-bold uppercase tracking-wider text-[#64748B] dark:text-gray-400 mb-1">From Name</label>
              <input type="text" value={emailConfig.fromName} onChange={(e) => setEmailConfig({ ...emailConfig, fromName: e.target.value })}
                placeholder="CSV Tree" className={inputCls} />
            </div>
            <div className="flex gap-2">
              <button onClick={handleSaveEmailConfig}
                className={`px-4 py-2 rounded-[12px] ${theme.primaryBtn} text-xs font-bold uppercase tracking-wider inline-flex items-center gap-1`}>
                <Save size={12} /> Save Config
              </button>
              <button onClick={handleTestEmail} disabled={saving || !emailConfig.serviceId}
                className={`px-4 py-2 rounded-[12px] bg-[#2563EB] hover:bg-[#1D4ED8] ${ADMIN_DISABLED_BTN} text-white text-xs font-bold uppercase tracking-wider inline-flex items-center gap-1`}>
                <Send size={12} /> Test Email
              </button>
            </div>
          </div>
        </div>
      )}

      <ConfirmDialog
        open={!!confirmDeleteId}
        title="Delete notification?"
        message="Delete this notification?"
        confirmLabel="Delete"
        danger
        onConfirm={confirmDeleteNotification}
        onCancel={() => setConfirmDeleteId(null)}
      />
      <ConfirmDialog
        open={testEmailOpen}
        title="Send test email"
        message="Test email address:"
        confirmLabel="Send"
        confirmClassName={theme.primaryBtn}
        onConfirm={confirmTestEmail}
        onCancel={() => setTestEmailOpen(false)}
      >
        <input
          type="email"
          value={testEmail}
          onChange={(e) => setTestEmail(e.target.value)}
          placeholder="admin@example.com"
          className={`${inputCls} mt-3`}
        />
      </ConfirmDialog>
    </div>
  );
}
