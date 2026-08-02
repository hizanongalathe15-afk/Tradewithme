import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { getToken, clearSession, getStoredUser, applySession, type AuthTokens } from './auth';
import type { User } from './types';

interface AuthContextValue {
  user: User | null;
  loading: boolean;
  recoveryMode: boolean;
  clearRecoveryMode: () => void;
  login: (tokens: AuthTokens) => void;
  signOut: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue>({
  user: null,
  loading: true,
  recoveryMode: false,
  clearRecoveryMode: () => {},
  login: () => {},
  signOut: async () => {},
});

function toAppUser(userData: { id: string; username?: string; display_name?: string; created_at?: string } | null): User | null {
  if (!userData) return null;
  return {
    id: userData.id,
    email: userData.username ? `${userData.username}@users.tradelogger.local` : undefined,
    username: userData.username || userData.display_name,
    created_at: userData.created_at,
  };
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const [recoveryMode, setRecoveryMode] = useState(false);

  useEffect(() => {
    const token = getToken();
    if (token) {
      const storedUser = getStoredUser();
      if (storedUser) {
        setUser(toAppUser(storedUser));
      }
    }
    setLoading(false);
  }, []);

  const clearRecoveryMode = () => setRecoveryMode(false);

  const login = (tokens: AuthTokens) => {
    applySession(tokens);
    if (tokens.user) {
      setUser(toAppUser(tokens.user));
    }
  };

  const signOut = async () => {
    clearSession();
    setUser(null);
    setRecoveryMode(false);
  };

  return (
    <AuthContext.Provider value={{ user, loading, recoveryMode, clearRecoveryMode, login, signOut }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  return useContext(AuthContext);
}
