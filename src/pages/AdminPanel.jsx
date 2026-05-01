import React, { useState, useEffect } from 'react';
import { Link, Navigate } from 'react-router-dom';
import { collection, getDocs, doc, updateDoc, deleteDoc } from 'firebase/firestore';
import { db } from '../firebase/config';
import { useAuth } from '../contexts/AuthContext';
import { ADMIN_EMAIL } from '../services/aiApi';
import { ArrowLeft, Shield, Users, Crown, Ban, Search, Loader2, Trash2, UserCheck, UserX } from 'lucide-react';

export default function AdminPanel() {
  const { currentUser } = useAuth();
  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');

  const isAdmin = currentUser?.email === ADMIN_EMAIL;

  useEffect(() => {
    if (!isAdmin) return;
    async function loadUsers() {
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

  if (!isAdmin) return <Navigate to="/" replace />;

  const filtered = users.filter((u) =>
    (u.email || '').toLowerCase().includes(search.toLowerCase()) ||
    (u.displayName || '').toLowerCase().includes(search.toLowerCase())
  );

  const totalUsers = users.length;
  const proUsers = users.filter((u) => u.plan === 'pro').length;
  const blockedUsers = users.filter((u) => u.blocked).length;

  async function togglePlan(user) {
    const newPlan = user.plan === 'pro' ? 'free' : 'pro';
    await updateDoc(doc(db, 'users', user.id), { plan: newPlan });
    setUsers((prev) => prev.map((u) => (u.id === user.id ? { ...u, plan: newPlan } : u)));
  }

  async function toggleBlock(user) {
    const newBlocked = !user.blocked;
    await updateDoc(doc(db, 'users', user.id), { blocked: newBlocked });
    setUsers((prev) => prev.map((u) => (u.id === user.id ? { ...u, blocked: newBlocked } : u)));
  }

  async function deleteUser(user) {
    if (!window.confirm(`Delete ${user.email}?`)) return;
    await deleteDoc(doc(db, 'users', user.id));
    setUsers((prev) => prev.filter((u) => u.id !== user.id));
  }

  return (
    <div className="min-h-screen bg-gray-50 dark:bg-[#0a1a0f] text-gray-900 dark:text-gray-100 transition-colors">
      <div className="max-w-4xl mx-auto px-4 py-8">
        <Link to="/" className="inline-flex items-center gap-2 text-gray-500 hover:text-gray-700 dark:text-gray-400 dark:hover:text-gray-200 text-sm mb-8 transition-colors">
          <ArrowLeft size={16} /> Back to Dashboard
        </Link>

        <div className="flex items-center gap-3 mb-6">
          <div className="p-2.5 rounded-lg bg-green-100 dark:bg-green-900/30">
            <Shield size={20} className="text-green-600 dark:text-green-400" />
          </div>
          <div>
            <h1 className="text-2xl font-bold">Admin Panel</h1>
            <p className="text-gray-500 dark:text-gray-400 text-sm">Manage users and platform settings</p>
          </div>
        </div>

        <div className="grid grid-cols-3 gap-3 mb-6">
          <div className="rounded-xl bg-white dark:bg-gray-800/50 border border-gray-200 dark:border-gray-700 p-4 text-center">
            <Users size={18} className="text-green-500 mx-auto mb-1" />
            <p className="text-xl font-bold">{totalUsers}</p>
            <p className="text-[10px] text-gray-500 uppercase tracking-wider">Total Users</p>
          </div>
          <div className="rounded-xl bg-white dark:bg-gray-800/50 border border-gray-200 dark:border-gray-700 p-4 text-center">
            <Crown size={18} className="text-yellow-500 mx-auto mb-1" />
            <p className="text-xl font-bold">{proUsers}</p>
            <p className="text-[10px] text-gray-500 uppercase tracking-wider">Pro Users</p>
          </div>
          <div className="rounded-xl bg-white dark:bg-gray-800/50 border border-gray-200 dark:border-gray-700 p-4 text-center">
            <Ban size={18} className="text-red-500 mx-auto mb-1" />
            <p className="text-xl font-bold">{blockedUsers}</p>
            <p className="text-[10px] text-gray-500 uppercase tracking-wider">Blocked</p>
          </div>
        </div>

        <div className="relative mb-4">
          <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
          <input type="text" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search users..."
            className="w-full pl-9 pr-4 py-2.5 bg-white dark:bg-gray-800/50 border border-gray-200 dark:border-gray-700 rounded-xl text-sm placeholder-gray-400 focus:outline-none focus:border-green-500 transition-all" />
        </div>

        {loading ? (
          <div className="flex items-center justify-center py-16">
            <Loader2 size={24} className="text-green-500 animate-spin" />
          </div>
        ) : (
          <div className="space-y-2">
            {filtered.map((user) => (
              <div key={user.id} className="rounded-xl bg-white dark:bg-gray-800/50 border border-gray-200 dark:border-gray-700 p-4 flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <div className="w-8 h-8 rounded-full bg-green-500 flex items-center justify-center text-[10px] font-bold text-white">
                    {(user.displayName || user.email || 'U').charAt(0).toUpperCase()}
                  </div>
                  <div>
                    <p className="text-sm font-medium flex items-center gap-2">
                      {user.displayName || 'Unknown'}
                      {user.plan === 'pro' && <span className="text-[9px] px-1.5 py-0.5 rounded bg-yellow-100 dark:bg-yellow-900/30 text-yellow-600 dark:text-yellow-400 font-bold uppercase">Pro</span>}
                      {user.blocked && <span className="text-[9px] px-1.5 py-0.5 rounded bg-red-100 dark:bg-red-900/30 text-red-500 font-bold uppercase">Blocked</span>}
                    </p>
                    <p className="text-xs text-gray-500">{user.email}</p>
                  </div>
                </div>
                <div className="flex items-center gap-1.5">
                  <button onClick={() => togglePlan(user)} className={`p-1.5 rounded-lg transition-colors ${user.plan === 'pro' ? 'text-yellow-500 hover:bg-yellow-50 dark:hover:bg-yellow-900/20' : 'text-gray-400 hover:bg-gray-100 dark:hover:bg-gray-700'}`} title={user.plan === 'pro' ? 'Downgrade' : 'Upgrade to Pro'}>
                    <Crown size={14} />
                  </button>
                  <button onClick={() => toggleBlock(user)} className={`p-1.5 rounded-lg transition-colors ${user.blocked ? 'text-green-500 hover:bg-green-50 dark:hover:bg-green-900/20' : 'text-gray-400 hover:bg-gray-100 dark:hover:bg-gray-700'}`} title={user.blocked ? 'Unblock' : 'Block'}>
                    {user.blocked ? <UserCheck size={14} /> : <UserX size={14} />}
                  </button>
                  <button onClick={() => deleteUser(user)} className="p-1.5 rounded-lg text-gray-400 hover:text-red-500 hover:bg-red-50 dark:hover:bg-red-900/20 transition-colors" title="Delete">
                    <Trash2 size={14} />
                  </button>
                </div>
              </div>
            ))}
            {filtered.length === 0 && <p className="text-center text-sm text-gray-500 py-8">No users found</p>}
          </div>
        )}
      </div>
    </div>
  );
}
