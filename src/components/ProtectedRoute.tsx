import { type ReactNode } from 'react';
import { Navigate } from 'react-router-dom';
import { useAuth } from '../lib/AuthContext';

export default function ProtectedRoute({ children }: { children: ReactNode }) {
  const { user, loading, recoveryMode } = useAuth();

  if (loading) {
    return (
      <div className="grid min-h-screen place-items-center bg-[#060b16] text-slate-400">
        <div className="flex items-center gap-3">
          <span className="h-5 w-5 animate-spin rounded-full border-2 border-slate-600 border-t-cyan-300" />
          Loading your workspace…
        </div>
      </div>
    );
  }

  if (!user) {
    return <Navigate to="/login" replace />;
  }

  // Password-recovery sessions should finish resetting before using the app
  if (recoveryMode) {
    return <Navigate to="/auth/update-password" replace />;
  }

  return <>{children}</>;
}

