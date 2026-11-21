import React from 'react';
import { Navigate } from 'react-router-dom';
import { useAuth } from '../../contexts/AuthContext';
import { resolveAuthRedirect } from '../../services/authGuard';

export default function ProtectedRoute({ children, redirectTo }) {
  const { currentUser, loading } = useAuth();
  const decision = resolveAuthRedirect({ loading, currentUser, redirectTo });

  if (decision.state === 'loading') {
    return (
      <div className="min-h-screen bg-gray-50 dark:bg-[#0a1a0f] flex items-center justify-center">
        <div className="w-8 h-8 border-4 border-green-500 border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }

  if (decision.state === 'redirect') {
    return <Navigate to={decision.to} replace />;
  }

  return children;
}

