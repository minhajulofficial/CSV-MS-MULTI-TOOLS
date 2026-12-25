import React from 'react';
import { Navigate } from 'react-router-dom';
import { useAuth } from '../../contexts/AuthContext';

export default function AdminRoute({ children }) {
  const { currentUser, loading, isAdminUser, adminRoleLoading } = useAuth();

  if (loading || (currentUser && adminRoleLoading)) {
    return (
      <div className="min-h-screen bg-gray-50 dark:bg-[#0a1a0f] flex items-center justify-center">
        <div className="w-8 h-8 border-4 border-green-500 border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }

  if (!currentUser || !isAdminUser) {
    return <Navigate to="/" replace />;
  }

  return children;
}
