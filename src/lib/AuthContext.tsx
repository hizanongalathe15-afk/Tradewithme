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

function toAppUser(userData: { id: string; username?: string; display_name?: string; created_at?: string; avatar_url?: string | null } | null): User | null {
  if (!userData) return null;
  return {
    id: userData.id,
    email: userData.username ? `${userData.username}@users.tradelogger.local` : undefined,
    username: userData.username || userData.display_name,
    created_at: userData.created_at,
    avatar_url: userData.avatar_url || null,
  };
}

/**
 * The server includes the user's identity in its signed JWT. This fallback
 * keeps a successful sign-in usable if localStorage cannot persist the
 * optional user record (or an older API response omits its `user` field).
 * The API still verifies the token for every protected request.
 */
function userFromToken(token: string | null): User | null {
  if (!token) return null;

  try {
    const payload = token.split('.')[1];
    if (!payload) return null;
    const base64 = payload.replace(/-/g, '+').replace(/_/g, '/');
    const json = JSON.parse(atob(base64 + '='.repeat((4 - (base64.length % 4)) % 4))) as { sub?: unknown; username?: unknown; displayName?: unknown; iat?: unknown; avatar_url?: unknown };
    if (typeof json.sub !== 'string' || !json.sub) return null;

    const username = typeof json.username === 'string' ? json.username : undefined;
    const displayName = typeof json.displayName === 'string' ? json.displayName : undefined;
    return {
      id: json.sub,
      email: username ? `${username}@users.tradelogger.local` : undefined,
      username: username || displayName,
      created_at: typeof json.iat === 'number' ? new Date(json.iat * 1000).toISOString() : undefined,
      avatar_url: typeof json.avatar_url === 'string' ? json.avatar_url : null,
    };
  } catch {
    return null;
  }
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const [recoveryMode, setRecoveryMode] = useState(false);

  useEffect(() => {
    const token = getToken();
    if (token) {
      const storedUser = getStoredUser();
      setUser(toAppUser(storedUser) || userFromToken(token));
    }
    setLoading(false);
  }, []);

  const clearRecoveryMode = () => setRecoveryMode(false);

  const login = (tokens: AuthTokens) => {
    applySession(tokens);
    const sessionUser = toAppUser(tokens.user || null) || userFromToken(tokens.access_token);
    if (sessionUser) {
      setUser(sessionUser);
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
