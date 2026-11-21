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

const TIER_OPTIONS = [
  { id: 'all', label: 'All users', icon: Globe, color: 'text-blue-500' },
  { id: 'free', label: 'Free only', icon: Shield, color: 'text-gray-500' },
  { id: 'pro', label: 'Pro only', icon: Crown, color: 'text-yellow-500' },
  { id: 'plus', label: 'Plus only', icon: Users, color: 'text-purple-500' },
  { id: 'expired', label: 'Expired plans', icon: AlertTriangle, color: 'text-red-500' },
];

const TYPE_OPTIONS = [
  { id: 'info', label: 'Info', icon: Info, color: 'text-blue-500' },
  { id: 'success', label: 'Success', icon: CheckCircle, color: 'text-green-500' },
  { id: 'warning', label: 'Warning', icon: AlertTriangle, color: 'text-amber-500' },
  { id: 'update', label: 'Update', icon: Bell, color: 'text-green-500' },
];

export default function NotificationsTab({ settingsDraft, setSettingsDraft }) {
  const [notifications, setNotifications] = useState([]);
  const [loading, setLoading] = useState(true);
  const [innerTab, setInnerTab] = useState('list');
  const [saving, setSaving] = useState(false);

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
    if (!form.title.trim()) { window.alert('Title required'); return; }
    try {
      await createNotification(form);
      setForm({ title: '', body: '', href: '', tier: 'all', type: 'info' });
      setInnerTab('list');
      window.alert('Notification published');
    } catch (err) {
      console.error(err);
      window.alert('Failed to add notification');
    }
  }

  async function handleDelete(id) {
    if (!window.confirm('Delete this notification?')) return;
    try {
      await deleteNotification(id);
    } catch (err) {
      console.error(err);
      window.alert('Failed to delete notification');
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
      window.alert('Email config saved');
    } catch (err) {
      console.error(err);
      window.alert('Failed to save email config');
    } finally {
      setSaving(false);
    }
  }

  async function handleTestEmail() {
    const to = window.prompt('Test email address:');
    if (!to) return;
    setSaving(true);
    try {
      const ok = await sendEmailNotification({
        toEmail: to,
        subject: 'Test notification from CSV Tree',
        body: 'This is a test email notification. If you received this, EmailJS is configured correctly!',
        settings: { notificationSettings: { emailConfig } },
      });
      window.alert(ok ? 'Email sent!' : 'Failed — check config');
    } finally {
      setSaving(false);
    }
  }

  const tierColor = (tier) => {
    const opt = TIER_OPTIONS.find((t) => t.id === tier);
    return opt?.color || 'text-gray-500';
  };
  const typeIcon = (type) => {
    const opt = TYPE_OPTIONS.find((t) => t.id === type);
    return opt?.icon || Info;
  };
  const typeColor = (type) => {
    const opt = TYPE_OPTIONS.find((t) => t.id === type);
    return opt?.color || 'text-gray-500';
  };

  return (
    <div className="space-y-4">
      {/* Inner tabs */}
      <div className="flex gap-1 rounded-xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800/50 p-1 overflow-x-auto">
        {[['list', 'All'], ['add', 'Add New'], ['email', 'Email Config']].map(([id, label]) => (
          <button key={id} onClick={() => setInnerTab(id)}
            className={`px-3 py-1.5 rounded-lg text-[11px] font-bold uppercase tracking-wider whitespace-nowrap transition-all ${
              innerTab === id ? 'bg-green-500 text-white' : 'text-gray-500 dark:text-gray-400 hover:bg-gray-100 dark:hover:bg-gray-800'
            }`}>
            {label}
          </button>
        ))}
      </div>

      {/* List */}
      {innerTab === 'list' && (
        <div className="rounded-xl bg-white dark:bg-gray-800/50 border border-gray-200 dark:border-gray-700 p-5">
          <h2 className="text-base font-bold mb-3 flex items-center gap-2">
            <Bell size={16} className="text-green-500" /> Notifications
            <span className="text-xs font-normal text-gray-400">({notifications.length})</span>
          </h2>
          {loading ? (
            <div className="py-8 text-center"><Loader2 size={20} className="text-green-500 animate-spin mx-auto" /></div>
          ) : notifications.length === 0 ? (
            <p className="text-sm text-gray-500 text-center py-8">No notifications yet.</p>
          ) : (
            <div className="space-y-2">
              {notifications.map((n) => {
                const Icon = typeIcon(n.type);
                const dt = toNotificationDate(n.createdAt);
                return (
                  <div key={n.id} className="p-3 rounded-lg bg-gray-50 dark:bg-gray-900 border border-gray-200 dark:border-gray-700 flex items-start justify-between gap-3">
                    <div className="flex items-start gap-2 flex-1 min-w-0">
                      <Icon size={14} className={`${typeColor(n.type)} mt-0.5 flex-shrink-0`} />
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <p className="text-sm font-medium">{n.title}</p>
                          <span className={`text-[9px] px-1.5 py-0.5 rounded font-bold uppercase ${tierColor(n.tier)} bg-gray-100 dark:bg-gray-800`}>
                            {n.tier || 'all'}
                          </span>
                          <span className="text-[9px] px-1.5 py-0.5 rounded bg-gray-100 dark:bg-gray-800 text-gray-500 font-bold uppercase">
                            {n.type || 'info'}
                          </span>
                          {n.auto && <span className="text-[9px] px-1.5 py-0.5 rounded bg-blue-100 dark:bg-blue-900/30 text-blue-500 font-bold uppercase">auto</span>}
                        </div>
                        {n.body && <p className="text-xs text-gray-500 mt-0.5 line-clamp-2">{n.body}</p>}
                        <div className="flex items-center gap-2 mt-1">
                          {dt && <span className="text-[10px] text-gray-400 flex items-center gap-1"><Clock size={9} />{dt.toLocaleDateString()}</span>}
                          {n.href && <a href={n.href} target="_blank" rel="noopener noreferrer" className="text-[10px] text-green-500 hover:underline">{n.href}</a>}
                        </div>
                      </div>
                    </div>
                    <button onClick={() => handleDelete(n.id)} className="p-1.5 text-gray-400 hover:text-red-500 flex-shrink-0" title="Delete">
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
        <div className="rounded-xl bg-white dark:bg-gray-800/50 border border-gray-200 dark:border-gray-700 p-5">
          <h2 className="text-base font-bold mb-3 flex items-center gap-2">
            <Plus size={16} className="text-green-500" /> Add Notification
          </h2>
          <div className="space-y-3">
            <input type="text" value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })}
              placeholder="Title *" className="w-full px-3 py-2 bg-gray-50 dark:bg-gray-900 border border-gray-200 dark:border-gray-700 rounded-lg text-sm focus:outline-none focus:border-green-500" />
            <textarea value={form.body} onChange={(e) => setForm({ ...form, body: e.target.value })}
              placeholder="Body (optional)" rows={3} className="w-full px-3 py-2 bg-gray-50 dark:bg-gray-900 border border-gray-200 dark:border-gray-700 rounded-lg text-sm focus:outline-none focus:border-green-500" />
            <input type="text" value={form.href} onChange={(e) => setForm({ ...form, href: e.target.value })}
              placeholder="Link URL (optional)" className="w-full px-3 py-2 bg-gray-50 dark:bg-gray-900 border border-gray-200 dark:border-gray-700 rounded-lg text-sm focus:outline-none focus:border-green-500" />

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-[10px] font-bold uppercase tracking-wider text-gray-500 mb-1">Target tier</label>
                <div className="flex flex-wrap gap-1">
                  {TIER_OPTIONS.map((opt) => {
                    const Icon = opt.icon;
                    return (
                      <button key={opt.id} onClick={() => setForm({ ...form, tier: opt.id })}
                        className={`px-2 py-1 rounded-md text-[10px] font-bold uppercase tracking-wider border transition-all ${
                          form.tier === opt.id
                            ? 'bg-green-500 text-white border-green-500'
                            : 'bg-white dark:bg-gray-900 text-gray-500 dark:text-gray-400 border-gray-200 dark:border-gray-700 hover:border-green-400'
                        }`}>
                        <Icon size={10} className="inline -mt-0.5 mr-0.5" />{opt.id}
                      </button>
                    );
                  })}
                </div>
              </div>
              <div>
                <label className="block text-[10px] font-bold uppercase tracking-wider text-gray-500 mb-1">Type</label>
                <div className="flex flex-wrap gap-1">
                  {TYPE_OPTIONS.map((opt) => {
                    const Icon = opt.icon;
                    return (
                      <button key={opt.id} onClick={() => setForm({ ...form, type: opt.id })}
                        className={`px-2 py-1 rounded-md text-[10px] font-bold uppercase tracking-wider border transition-all ${
                          form.type === opt.id
                            ? 'bg-green-500 text-white border-green-500'
                            : 'bg-white dark:bg-gray-900 text-gray-500 dark:text-gray-400 border-gray-200 dark:border-gray-700 hover:border-green-400'
                        }`}>
                        <Icon size={10} className="inline -mt-0.5 mr-0.5" />{opt.id}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            <p className="text-[11px] text-gray-500 dark:text-gray-400">Publish posts the in-app notification only — no email is sent. Email delivery needs a server sender (see Email Config to test the EmailJS setup).</p>

            <button onClick={handleAdd}
              className="px-4 py-2 rounded-lg bg-green-500 hover:bg-green-600 text-white text-xs font-bold uppercase tracking-wider inline-flex items-center gap-1">
              <Send size={12} /> Publish
            </button>
          </div>
        </div>
      )}

      {/* Email Config */}
      {innerTab === 'email' && (
        <div className="rounded-xl bg-white dark:bg-gray-800/50 border border-gray-200 dark:border-gray-700 p-5">
          <h2 className="text-base font-bold mb-1 flex items-center gap-2">
            <Mail size={16} className="text-green-500" /> Email Configuration
          </h2>
          <p className="text-xs text-gray-500 dark:text-gray-400 mb-4">
            EmailJS free tier: 200 emails/month. Sign up at <a href="https://www.emailjs.com/" target="_blank" rel="noopener noreferrer" className="text-green-500 hover:underline">emailjs.com</a>, create a service + template, then paste IDs below.
          </p>
          <div className="space-y-3">
            <div>
              <label className="block text-[10px] font-bold uppercase tracking-wider text-gray-500 mb-1">EmailJS Service ID</label>
              <input type="text" value={emailConfig.serviceId} onChange={(e) => setEmailConfig({ ...emailConfig, serviceId: e.target.value })}
                placeholder="service_xxxxxxx" className="w-full px-3 py-2 bg-gray-50 dark:bg-gray-900 border border-gray-200 dark:border-gray-700 rounded-lg text-sm focus:outline-none focus:border-green-500" />
            </div>
            <div>
              <label className="block text-[10px] font-bold uppercase tracking-wider text-gray-500 mb-1">EmailJS Template ID</label>
              <input type="text" value={emailConfig.templateId} onChange={(e) => setEmailConfig({ ...emailConfig, templateId: e.target.value })}
                placeholder="template_xxxxxxx" className="w-full px-3 py-2 bg-gray-50 dark:bg-gray-900 border border-gray-200 dark:border-gray-700 rounded-lg text-sm focus:outline-none focus:border-green-500" />
            </div>
            <div>
              <label className="block text-[10px] font-bold uppercase tracking-wider text-gray-500 mb-1">EmailJS Public Key</label>
              <input type="text" value={emailConfig.publicKey} onChange={(e) => setEmailConfig({ ...emailConfig, publicKey: e.target.value })}
                placeholder="xxxxxxxxxxxxxxx" className="w-full px-3 py-2 bg-gray-50 dark:bg-gray-900 border border-gray-200 dark:border-gray-700 rounded-lg text-sm focus:outline-none focus:border-green-500" />
            </div>
            <div>
              <label className="block text-[10px] font-bold uppercase tracking-wider text-gray-500 mb-1">From Name</label>
              <input type="text" value={emailConfig.fromName} onChange={(e) => setEmailConfig({ ...emailConfig, fromName: e.target.value })}
                placeholder="CSV Tree" className="w-full px-3 py-2 bg-gray-50 dark:bg-gray-900 border border-gray-200 dark:border-gray-700 rounded-lg text-sm focus:outline-none focus:border-green-500" />
            </div>
            <div className="flex gap-2">
              <button onClick={handleSaveEmailConfig}
                className="px-4 py-2 rounded-lg bg-green-500 hover:bg-green-600 text-white text-xs font-bold uppercase tracking-wider inline-flex items-center gap-1">
                <Save size={12} /> Save Config
              </button>
              <button onClick={handleTestEmail} disabled={saving || !emailConfig.serviceId}
                className="px-4 py-2 rounded-lg bg-blue-500 hover:bg-blue-600 disabled:opacity-40 text-white text-xs font-bold uppercase tracking-wider inline-flex items-center gap-1">
                <Send size={12} /> Test Email
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
