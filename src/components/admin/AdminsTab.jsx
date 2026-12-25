import React, { useCallback, useEffect, useState } from 'react';
import { Shield, Crown, Trash2, UserPlus, Loader2 } from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';
import { useToast } from '../../contexts/ToastContext';
import {
  SUPER_ADMIN_EMAIL,
  listAdmins,
  addAdmin,
  removeAdmin,
} from '../../services/userService';
import AdminSectionHeader from './AdminSectionHeader';
import ConfirmDialog from './ConfirmDialog';

// Super-Admin-only Admin management. Rendered only when the signed-in
// user is the Super Admin (AdminPanel gates the tab + this component
// re-checks). Firestore rules are the real enforcement: only the
// Super Admin email can write admins/{email} docs, so even a forged
// client cannot add/remove Admins.
export default function AdminsTab({ theme }) {
  const { currentUser, isSuperAdminUser } = useAuth();
  const toast = useToast();
  const [admins, setAdmins] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [email, setEmail] = useState('');
  const [adding, setAdding] = useState(false);
  const [pendingRemove, setPendingRemove] = useState(null);
  const [removing, setRemoving] = useState(false);

  const refresh = useCallback(async () => {
    setLoading(true);
    setLoadError('');
    try {
      setAdmins(await listAdmins());
    } catch {
      setLoadError('Could not load the Admin list. If the new Firestore rules are not published yet, publish firestore.rules first, then refresh.');
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    if (isSuperAdminUser) refresh();
  }, [isSuperAdminUser, refresh]);

  if (!isSuperAdminUser) return null;

  const handleAdd = async () => {
    setAdding(true);
    try {
      const added = await addAdmin(currentUser, email, admins.map((a) => a.email));
      toast.success(`${added} is now an Admin.`);
      setEmail('');
      await refresh();
    } catch (err) {
      toast.error(err?.message || 'Could not add that Admin.');
    }
    setAdding(false);
  };

  const handleRemove = async () => {
    if (!pendingRemove) return;
    setRemoving(true);
    try {
      await removeAdmin(currentUser, pendingRemove);
      toast.success(`${pendingRemove} is no longer an Admin.`);
      setPendingRemove(null);
      await refresh();
    } catch (err) {
      toast.error(err?.message || 'Could not remove that Admin.');
    }
    setRemoving(false);
  };

  return (
    <div className="space-y-4">
      <AdminSectionHeader
        theme={theme}
        icon={Shield}
        title="Admins"
        tagline="Only you (Super Admin) can add or remove Admins. Admins get the full Admin Panel, but cannot manage Admins."
      />

      <div className="rounded-2xl border border-[#E6EBE8] dark:border-[#1E3327] bg-white dark:bg-[#101F17] p-4 space-y-3">
        <div className="flex items-center gap-3">
          <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-amber-100 dark:bg-amber-900/40 text-amber-700 dark:text-amber-300">
            <Crown size={16} />
          </span>
          <div className="min-w-0">
            <p className="text-sm font-bold text-[#0B1F14] dark:text-gray-100 truncate">{SUPER_ADMIN_EMAIL}</p>
            <p className="text-xs text-[#64748B] dark:text-gray-400">Super Admin — permanent, cannot be removed</p>
          </div>
        </div>

        {loading ? (
          <p className="flex items-center gap-2 text-sm text-[#64748B] dark:text-gray-400">
            <Loader2 size={14} className="animate-spin" /> Loading Admins…
          </p>
        ) : loadError ? (
          <p className="text-sm text-red-600 dark:text-red-400">{loadError}</p>
        ) : admins.length === 0 ? (
          <p className="text-sm text-[#64748B] dark:text-gray-400">No Admins yet. Add one by email below — they must sign in with that exact email.</p>
        ) : (
          admins.map((a) => (
            <div key={a.email} className="flex items-center gap-3 border-t border-[#E6EBE8] dark:border-[#1E3327] pt-3">
              <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-[#F1F5F2] dark:bg-white/5 text-[#15803D] dark:text-green-400">
                <Shield size={16} />
              </span>
              <div className="min-w-0 flex-1">
                <p className="text-sm font-bold text-[#0B1F14] dark:text-gray-100 truncate">{a.email}</p>
                <p className="text-xs text-[#64748B] dark:text-gray-400">Admin{a.addedBy ? ` · added by ${a.addedBy}` : ''}</p>
              </div>
              <button
                type="button"
                onClick={() => setPendingRemove(a.email)}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-[12px] border border-red-200 dark:border-red-900 text-red-600 dark:text-red-400 text-xs font-bold uppercase tracking-wider hover:bg-red-50 dark:hover:bg-red-900/20 transition-colors"
              >
                <Trash2 size={12} /> Remove
              </button>
            </div>
          ))
        )}
      </div>

      <div className="rounded-2xl border border-[#E6EBE8] dark:border-[#1E3327] bg-white dark:bg-[#101F17] p-4">
        <label htmlFor="new-admin-email" className="block text-xs font-bold uppercase tracking-wider text-[#64748B] dark:text-gray-400 mb-2">
          Add Admin by email
        </label>
        <div className="flex flex-col sm:flex-row gap-2">
          <input
            id="new-admin-email"
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            onKeyDown={(e) => { if (e.key === 'Enter' && !adding) handleAdd(); }}
            placeholder="name@example.com"
            className="flex-1 px-3 py-2 rounded-[12px] border border-[#E6EBE8] dark:border-[#1E3327] bg-white dark:bg-[#0F1F16] text-sm text-[#0B1F14] dark:text-gray-100"
          />
          <button
            type="button"
            onClick={handleAdd}
            disabled={adding || !email.trim()}
            className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-[12px] bg-[linear-gradient(135deg,#052E22_0%,#0B5C3A_48%,#22C55E_125%)] text-white text-xs font-bold uppercase tracking-wider disabled:opacity-50 transition-opacity"
          >
            {adding ? <Loader2 size={12} className="animate-spin" /> : <UserPlus size={12} />} Add Admin
          </button>
        </div>
        <p className="text-xs text-[#64748B] dark:text-gray-400 mt-2">
          The person must sign in to CSV Tree with this exact email. Admins can use the full Admin Panel
          (users, credits, settings, keys) — only add people you fully trust.
        </p>
      </div>

      <ConfirmDialog
        open={!!pendingRemove}
        title="Remove Admin?"
        message={pendingRemove ? `${pendingRemove} will immediately lose Admin Panel access.` : ''}
        confirmLabel={removing ? 'Removing…' : 'Remove Admin'}
        danger
        onConfirm={handleRemove}
        onCancel={() => setPendingRemove(null)}
      />
    </div>
  );
}
