import { type ReactNode } from 'react';
import { Navigate } from 'react-router-dom';
import { useAuth } from '../lib/AuthContext';

export default function ProtectedRoute({ children }: { children: ReactNode }) {
  const { user, loading, recoveryMode } = useAuth();

  if (loading && !user) {
    return (
      <div className="grid min-h-screen place-items-center bg-[color:var(--background)] text-[color:var(--muted-foreground)]">
        <div className="flex flex-col items-center gap-4">
          <span className="h-12 w-12 animate-spin rounded-full border-[3px] border-[color:var(--border)] border-t-[color:var(--primary)]" />
          <span className="text-sm">Loading your workspace…</span>
        </div>
      </div>
    );
  }

  if (!user) {
    return <Navigate to="/login" replace />;
  }

  if (recoveryMode) {
    return <Navigate to="/auth/update-password" replace />;
  }

  return <>{children}</>;
}
