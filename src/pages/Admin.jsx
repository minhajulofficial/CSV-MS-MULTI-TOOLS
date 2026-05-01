import React, { useState, useEffect } from 'react';
import { collection, getDocs, doc, updateDoc, query, orderBy } from 'firebase/firestore';
import { db } from '../firebase/config';
import { useAuth } from '../contexts/AuthContext';
import { useNavigate } from 'react-router-dom';
import { ArrowLeft, Users, Shield, Coins, Search, ChevronLeft, ChevronRight, Loader2, Crown, Plus, Minus } from 'lucide-react';

function UserRow({ user, onUpdateCredits, onToggleRole }) {
  const [creditsToAdd, setCreditsToAdd] = useState(10);

  return (
    <div className="relative rounded-xl overflow-hidden group">
      <div className="absolute inset-0 rounded-xl p-[1px] bg-gradient-to-br from-blue-500/15 via-purple-500/10 to-pink-500/15 opacity-60 group-hover:opacity-100 transition-opacity">
        <div className="w-full h-full rounded-xl bg-dark-800/95" />
      </div>

      <div className="relative z-10 p-4 flex items-center justify-between gap-4">
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-10 h-10 rounded-full bg-gradient-to-br from-blue-500 to-purple-600 flex items-center justify-center flex-shrink-0">
            <span className="text-xs font-bold text-white">
              {user.displayName?.charAt(0)?.toUpperCase() || user.email?.charAt(0)?.toUpperCase() || 'U'}
            </span>
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <p className="text-sm font-medium text-white truncate">{user.displayName || 'No name'}</p>
              {user.role === 'admin' && (
                <span className="px-1.5 py-0.5 bg-amber-500/15 text-amber-400 text-[10px] font-semibold rounded-md border border-amber-500/30">
                  ADMIN
                </span>
              )}
            </div>
            <p className="text-xs text-slate-500 truncate">{user.email}</p>
          </div>
        </div>

        <div className="flex items-center gap-3 flex-shrink-0">
          {/* Credits */}
          <div className="flex items-center gap-2">
            <div className="flex items-center gap-1 px-2.5 py-1.5 bg-amber-500/10 rounded-lg border border-amber-500/20">
              <Coins size={12} className="text-amber-400" />
              <span className="text-xs font-semibold text-amber-400">{user.credits ?? 0}</span>
            </div>

            <div className="flex items-center gap-1">
              <input
                type="number"
                value={creditsToAdd}
                onChange={(e) => setCreditsToAdd(Number(e.target.value))}
                className="w-16 px-2 py-1.5 bg-dark-700/50 border border-slate-700/50 rounded-lg text-xs text-white text-center focus:outline-none focus:border-blue-500/50"
                min={1}
              />
              <button
                onClick={() => onUpdateCredits(user.uid, creditsToAdd)}
                className="p-1.5 rounded-lg bg-emerald-500/15 text-emerald-400 hover:bg-emerald-500/25 transition-all"
                title="Add credits"
              >
                <Plus size={12} />
              </button>
              <button
                onClick={() => onUpdateCredits(user.uid, -Math.min(creditsToAdd, user.credits || 0))}
                className="p-1.5 rounded-lg bg-red-500/15 text-red-400 hover:bg-red-500/25 transition-all"
                title="Remove credits"
              >
                <Minus size={12} />
              </button>
            </div>
          </div>

          {/* Role toggle */}
          <button
            onClick={() => onToggleRole(user.uid, user.role === 'admin' ? 'user' : 'admin')}
            className={`p-1.5 rounded-lg transition-all ${
              user.role === 'admin'
                ? 'bg-amber-500/15 text-amber-400 hover:bg-amber-500/25'
                : 'bg-slate-800/50 text-slate-500 hover:bg-slate-700/50 hover:text-slate-300'
            }`}
            title={user.role === 'admin' ? 'Remove admin' : 'Make admin'}
          >
            {user.role === 'admin' ? <Crown size={14} /> : <Shield size={14} />}
          </button>
        </div>
      </div>
    </div>
  );
}

export default function Admin() {
  const { isAdmin } = useAuth();
  const navigate = useNavigate();
  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [page, setPage] = useState(0);
  const ITEMS_PER_PAGE = 15;

  useEffect(() => {
    if (!isAdmin) {
      navigate('/');
      return;
    }
    loadUsers();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isAdmin]);

  async function loadUsers() {
    setLoading(true);
    try {
      const q = query(collection(db, 'users'), orderBy('createdAt', 'desc'));
      const snap = await getDocs(q);
      setUsers(snap.docs.map((d) => ({ uid: d.id, ...d.data() })));
    } catch (err) {
      console.error('Failed to load users:', err);
    }
    setLoading(false);
  }

  async function handleUpdateCredits(userId, amount) {
    const user = users.find((u) => u.uid === userId);
    if (!user) return;
    const newCredits = Math.max(0, (user.credits || 0) + amount);
    try {
      await updateDoc(doc(db, 'users', userId), { credits: newCredits });
      setUsers((prev) => prev.map((u) => (u.uid === userId ? { ...u, credits: newCredits } : u)));
    } catch (err) {
      console.error('Failed to update credits:', err);
    }
  }

  async function handleToggleRole(userId, newRole) {
    try {
      await updateDoc(doc(db, 'users', userId), { role: newRole });
      setUsers((prev) => prev.map((u) => (u.uid === userId ? { ...u, role: newRole } : u)));
    } catch (err) {
      console.error('Failed to update role:', err);
    }
  }

  const filtered = searchQuery.trim()
    ? users.filter(
        (u) =>
          (u.displayName || '').toLowerCase().includes(searchQuery.toLowerCase()) ||
          (u.email || '').toLowerCase().includes(searchQuery.toLowerCase())
      )
    : users;

  const totalPages = Math.ceil(filtered.length / ITEMS_PER_PAGE);
  const paged = filtered.slice(page * ITEMS_PER_PAGE, (page + 1) * ITEMS_PER_PAGE);

  const totalCredits = users.reduce((sum, u) => sum + (u.credits || 0), 0);
  const adminCount = users.filter((u) => u.role === 'admin').length;

  return (
    <div className="min-h-screen bg-dark-900">
      <div className="fixed inset-0 bg-gradient-to-br from-blue-950/20 via-dark-900 to-purple-950/10 pointer-events-none" />

      <div className="relative z-10 max-w-5xl mx-auto px-4 sm:px-6 py-8">
        {/* Header */}
        <div className="flex items-center gap-4 mb-8">
          <button
            onClick={() => navigate('/')}
            className="p-2 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800/50 transition-all"
          >
            <ArrowLeft size={20} />
          </button>
          <div>
            <h1 className="text-2xl font-bold text-white flex items-center gap-3">
              <Shield size={24} className="text-amber-400" />
              Admin Panel
            </h1>
            <p className="text-sm text-slate-500 mt-1">Manage users, credits, and roles</p>
          </div>
        </div>

        {/* Stats */}
        <div className="grid grid-cols-3 gap-4 mb-8">
          <div className="relative rounded-xl overflow-hidden">
            <div className="absolute inset-0 rounded-xl p-[1px] bg-gradient-to-br from-blue-500/30 via-purple-500/15 to-pink-500/30">
              <div className="w-full h-full rounded-xl bg-dark-800/95" />
            </div>
            <div className="relative z-10 p-5 text-center">
              <Users size={20} className="text-blue-400 mx-auto mb-2" />
              <p className="text-2xl font-bold text-white">{users.length}</p>
              <p className="text-xs text-slate-500 mt-1">Total Users</p>
            </div>
          </div>
          <div className="relative rounded-xl overflow-hidden">
            <div className="absolute inset-0 rounded-xl p-[1px] bg-gradient-to-br from-amber-500/30 via-orange-500/15 to-red-500/30">
              <div className="w-full h-full rounded-xl bg-dark-800/95" />
            </div>
            <div className="relative z-10 p-5 text-center">
              <Coins size={20} className="text-amber-400 mx-auto mb-2" />
              <p className="text-2xl font-bold text-white">{totalCredits}</p>
              <p className="text-xs text-slate-500 mt-1">Total Credits</p>
            </div>
          </div>
          <div className="relative rounded-xl overflow-hidden">
            <div className="absolute inset-0 rounded-xl p-[1px] bg-gradient-to-br from-emerald-500/30 via-green-500/15 to-teal-500/30">
              <div className="w-full h-full rounded-xl bg-dark-800/95" />
            </div>
            <div className="relative z-10 p-5 text-center">
              <Crown size={20} className="text-emerald-400 mx-auto mb-2" />
              <p className="text-2xl font-bold text-white">{adminCount}</p>
              <p className="text-xs text-slate-500 mt-1">Admins</p>
            </div>
          </div>
        </div>

        {/* Search */}
        <div className="relative mb-6">
          <Search size={16} className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-600" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => { setSearchQuery(e.target.value); setPage(0); }}
            placeholder="Search by name or email..."
            className="w-full pl-11 pr-4 py-3 bg-dark-800/80 border border-slate-700/50 rounded-xl text-sm text-white placeholder-slate-600 focus:outline-none focus:border-blue-500/50 focus:ring-1 focus:ring-blue-500/20 transition-all"
          />
        </div>

        {/* Users list */}
        {loading ? (
          <div className="flex items-center justify-center py-20">
            <Loader2 size={32} className="text-blue-400 animate-spin" />
          </div>
        ) : filtered.length === 0 ? (
          <div className="text-center py-20">
            <Users size={48} className="mx-auto text-slate-700 mb-4" />
            <h3 className="text-lg font-medium text-slate-400">No users found</h3>
          </div>
        ) : (
          <>
            <div className="space-y-3">
              {paged.map((user) => (
                <UserRow
                  key={user.uid}
                  user={user}
                  onUpdateCredits={handleUpdateCredits}
                  onToggleRole={handleToggleRole}
                />
              ))}
            </div>

            {totalPages > 1 && (
              <div className="flex items-center justify-center gap-4 mt-8">
                <button
                  onClick={() => setPage((p) => Math.max(0, p - 1))}
                  disabled={page === 0}
                  className="p-2 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800/50 disabled:opacity-30 transition-all"
                >
                  <ChevronLeft size={20} />
                </button>
                <span className="text-sm text-slate-500">Page {page + 1} of {totalPages}</span>
                <button
                  onClick={() => setPage((p) => Math.min(totalPages - 1, p + 1))}
                  disabled={page >= totalPages - 1}
                  className="p-2 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800/50 disabled:opacity-30 transition-all"
                >
                  <ChevronRight size={20} />
                </button>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}
