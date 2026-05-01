import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { collection, getDocs, doc, updateDoc, deleteDoc } from 'firebase/firestore';
import { db } from '../firebase/config';
import { useAuth } from '../contexts/AuthContext';
import { ADMIN_EMAIL } from '../services/aiApi';
import { ArrowLeft, Users, Shield, Trash2, Ban, CheckCircle, Loader2, Search } from 'lucide-react';

export default function AdminPanel() {
  const { currentUser } = useAuth();
  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');

  const isAdmin = currentUser?.email === ADMIN_EMAIL;

  useEffect(() => {
    async function loadUsers() {
      if (!isAdmin) {
        setLoading(false);
        return;
      }
      try {
        const snap = await getDocs(collection(db, 'users'));
        const list = [];
        snap.forEach((d) => list.push({ id: d.id, ...d.data() }));
        setUsers(list);
      } catch (err) {
        console.error('Failed to load users:', err);
      }
      setLoading(false);
    }
    loadUsers();
  }, [isAdmin]);

  async function toggleUserStatus(userId, currentPlan) {
    const newPlan = currentPlan === 'blocked' ? 'free' : 'blocked';
    try {
      await updateDoc(doc(db, 'users', userId), { plan: newPlan });
      setUsers((prev) => prev.map((u) => (u.id === userId ? { ...u, plan: newPlan } : u)));
    } catch (err) {
      console.error('Failed to update user:', err);
    }
  }

  async function deleteUser(userId) {
    if (!window.confirm('Are you sure you want to delete this user?')) return;
    try {
      await deleteDoc(doc(db, 'users', userId));
      setUsers((prev) => prev.filter((u) => u.id !== userId));
    } catch (err) {
      console.error('Failed to delete user:', err);
    }
  }

  async function upgradeUser(userId, plan) {
    try {
      await updateDoc(doc(db, 'users', userId), { plan });
      setUsers((prev) => prev.map((u) => (u.id === userId ? { ...u, plan } : u)));
    } catch (err) {
      console.error('Failed to upgrade user:', err);
    }
  }

  const filteredUsers = users.filter(
    (u) =>
      (u.email || '').toLowerCase().includes(search.toLowerCase()) ||
      (u.displayName || '').toLowerCase().includes(search.toLowerCase())
  );

  if (!isAdmin) {
    return (
      <div className="min-h-screen bg-dark-900 flex items-center justify-center relative">
        <div className="fixed inset-0 bg-gradient-to-br from-blue-950/20 via-dark-900 to-purple-950/10 pointer-events-none" />
        <div className="relative z-10 text-center">
          <Shield size={48} className="text-red-500/50 mx-auto mb-4" />
          <h1 className="text-xl font-bold text-white mb-2">Access Denied</h1>
          <p className="text-slate-500 text-sm mb-6">You don't have admin privileges.</p>
          <Link
            to="/"
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl text-sm bg-blue-500/15 text-blue-400 border border-blue-500/30 hover:bg-blue-500/25 transition-all"
          >
            <ArrowLeft size={14} />
            Back to Dashboard
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-dark-900 relative">
      <div className="fixed inset-0 bg-gradient-to-br from-blue-950/20 via-dark-900 to-purple-950/10 pointer-events-none" />

      <div className="relative z-10 max-w-4xl mx-auto px-4 py-8">
        <Link
          to="/"
          className="inline-flex items-center gap-2 text-slate-400 hover:text-slate-200 text-sm mb-8 transition-colors"
        >
          <ArrowLeft size={16} />
          Back to Dashboard
        </Link>

        <div className="flex items-center gap-3 mb-8">
          <div className="p-2.5 rounded-lg bg-purple-500/15">
            <Shield size={20} className="text-purple-400" />
          </div>
          <div>
            <h1 className="text-2xl font-bold text-white">Admin Panel</h1>
            <p className="text-slate-500 text-sm">Manage users and platform settings</p>
          </div>
        </div>

        {/* Stats */}
        <div className="grid grid-cols-3 gap-4 mb-8">
          <div className="rounded-xl bg-dark-800/50 border border-slate-700/30 p-4">
            <p className="text-2xl font-bold text-white">{users.length}</p>
            <p className="text-xs text-slate-500">Total Users</p>
          </div>
          <div className="rounded-xl bg-dark-800/50 border border-slate-700/30 p-4">
            <p className="text-2xl font-bold text-emerald-400">
              {users.filter((u) => u.plan === 'pro').length}
            </p>
            <p className="text-xs text-slate-500">Pro Users</p>
          </div>
          <div className="rounded-xl bg-dark-800/50 border border-slate-700/30 p-4">
            <p className="text-2xl font-bold text-red-400">
              {users.filter((u) => u.plan === 'blocked').length}
            </p>
            <p className="text-xs text-slate-500">Blocked</p>
          </div>
        </div>

        {/* Search */}
        <div className="relative mb-6">
          <Search size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-600" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search users..."
            className="w-full pl-10 pr-4 py-3 bg-dark-800/50 border border-slate-700/30 rounded-xl text-sm text-white placeholder-slate-600 focus:outline-none focus:border-blue-500/50 transition-all"
          />
        </div>

        {/* Users List */}
        {loading ? (
          <div className="flex items-center justify-center py-12">
            <Loader2 size={24} className="text-blue-400 animate-spin" />
          </div>
        ) : (
          <div className="space-y-3">
            {filteredUsers.map((user) => (
              <div
                key={user.id}
                className="rounded-xl bg-dark-800/50 border border-slate-700/30 p-4 flex items-center gap-4"
              >
                <div className="w-10 h-10 rounded-full bg-gradient-to-br from-blue-500 to-purple-600 flex items-center justify-center flex-shrink-0">
                  <span className="text-sm font-bold text-white">
                    {(user.displayName || user.email || 'U').charAt(0).toUpperCase()}
                  </span>
                </div>
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-medium text-white truncate">
                    {user.displayName || 'No Name'}
                    {user.email === ADMIN_EMAIL && (
                      <span className="ml-2 text-[10px] px-1.5 py-0.5 rounded bg-purple-500/20 text-purple-400 font-medium uppercase">
                        Admin
                      </span>
                    )}
                  </p>
                  <p className="text-xs text-slate-500 truncate">{user.email}</p>
                </div>
                <span
                  className={`text-[10px] px-2 py-1 rounded-full font-medium uppercase ${
                    user.plan === 'pro'
                      ? 'bg-emerald-500/20 text-emerald-400'
                      : user.plan === 'blocked'
                      ? 'bg-red-500/20 text-red-400'
                      : 'bg-slate-500/20 text-slate-400'
                  }`}
                >
                  {user.plan || 'free'}
                </span>
                {user.email !== ADMIN_EMAIL && (
                  <div className="flex items-center gap-1.5">
                    <button
                      onClick={() => upgradeUser(user.id, user.plan === 'pro' ? 'free' : 'pro')}
                      className="p-1.5 rounded-lg hover:bg-emerald-500/10 text-slate-500 hover:text-emerald-400 transition-colors"
                      title={user.plan === 'pro' ? 'Downgrade to Free' : 'Upgrade to Pro'}
                    >
                      <CheckCircle size={14} />
                    </button>
                    <button
                      onClick={() => toggleUserStatus(user.id, user.plan)}
                      className="p-1.5 rounded-lg hover:bg-orange-500/10 text-slate-500 hover:text-orange-400 transition-colors"
                      title={user.plan === 'blocked' ? 'Unblock' : 'Block'}
                    >
                      <Ban size={14} />
                    </button>
                    <button
                      onClick={() => deleteUser(user.id)}
                      className="p-1.5 rounded-lg hover:bg-red-500/10 text-slate-500 hover:text-red-400 transition-colors"
                      title="Delete"
                    >
                      <Trash2 size={14} />
                    </button>
                  </div>
                )}
              </div>
            ))}
            {filteredUsers.length === 0 && (
              <div className="text-center py-8">
                <Users size={32} className="text-slate-700 mx-auto mb-3" />
                <p className="text-sm text-slate-500">No users found</p>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
