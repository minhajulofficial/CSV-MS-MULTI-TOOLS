import React, { useEffect, useState } from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { doc, onSnapshot } from 'firebase/firestore';
import { onAuthStateChanged } from 'firebase/auth';
import { auth, db } from './firebase/config';
import Landing from './pages/Landing.jsx';
import SearchPageFull from './pages/dashboard/SearchPageFull.jsx';
import Login from './pages/Login.jsx';
import Signup from './pages/Signup.jsx';
import Pricing from './pages/Pricing.jsx';
import AdminPanel from './pages/AdminPanel.jsx';

function DashboardPage({ user }) {
  return (
    <div className="min-h-screen bg-gray-50 dark:bg-gray-950">
      <div className="max-w-6xl mx-auto px-4 py-6">
        <div className="mb-6">
          <h1 className="text-2xl font-extrabold text-gray-900 dark:text-white">Dashboard</h1>
          <p className="text-sm text-gray-500 dark:text-gray-400">Welcome back, {user?.displayName || user?.email || 'User'}</p>
        </div>
        <SearchPageFull />
      </div>
    </div>
  );
}

function TrendingPage() {
  return (
    <div className="min-h-screen bg-gray-50 dark:bg-gray-950">
      <div className="max-w-6xl mx-auto px-4 py-6">
        <div className="mb-6">
          <h1 className="text-2xl font-extrabold text-gray-900 dark:text-white">Trending Best-Sellers</h1>
          <p className="text-sm text-gray-500 dark:text-gray-400">Top performing Adobe Stock assets this week</p>
        </div>
        <SearchPageFull />
      </div>
    </div>
  );
}

function SearchPage() {
  return (
    <div className="min-h-screen bg-gray-50 dark:bg-gray-950">
      <div className="max-w-6xl mx-auto px-4 py-6">
        <SearchPageFull />
      </div>
    </div>
  );
}

export default function App() {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (u) => {
      setUser(u);
      setLoading(false);
    });
    return unsub;
  }, []);

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gray-50 dark:bg-gray-950">
        <div className="w-8 h-8 border-4 border-blue-500 border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }

  return (
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<Landing user={user} />} />
        <Route path="/search" element={<SearchPage />} />
        <Route path="/dashboard" element={user ? <DashboardPage user={user} /> : <Navigate to="/auth/login" replace />} />
        <Route path="/trending" element={<TrendingPage />} />
        <Route path="/pricing" element={<Pricing />} />
        <Route path="/auth/login" element={user ? <Navigate to="/dashboard" replace /> : <Login />} />
        <Route path="/auth/register" element={user ? <Navigate to="/dashboard" replace /> : <Signup />} />
        <Route path="/admin" element={<AdminPanel user={user} />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </BrowserRouter>
  );
}
