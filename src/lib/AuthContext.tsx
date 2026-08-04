import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import {
  getToken,
  clearSession,
  getStoredUser,
  applySession,
  setStoredUser,
  signOutCurrentAccount,
  signOutAllAccounts,
  type AuthTokens,
} from './auth';
import { findAccount, listAccounts, type SavedAccount } from './accounts';
import type { User } from './types';
import api from './api';

interface AuthContextValue {
  user: User | null;
  loading: boolean;
  recoveryMode: boolean;
  accounts: SavedAccount[];
  clearRecoveryMode: () => void;
  login: (tokens: AuthTokens) => void;
  signOut: () => Promise<void>;
  signOutAll: () => Promise<void>;
  addAccount: () => void;
  switchAccount: (userId: string) => Promise<void>;
  updateUser: (patch: Partial<User>) => void;
  refreshUser: () => Promise<void>;
  refreshAccounts: () => void;
}

const AuthContext = createContext<AuthContextValue>({
  user: null,
  loading: true,
  recoveryMode: false,
  accounts: [],
  clearRecoveryMode: () => {},
  login: () => {},
  signOut: async () => {},
  signOutAll: async () => {},
  addAccount: () => {},
  switchAccount: async () => {},
  updateUser: () => {},
  refreshUser: async () => {},
  refreshAccounts: () => {},
});

function toAppUser(userData: { id: string; username?: string; display_name?: string; created_at?: string; avatar_url?: string | null } | null): User | null {
  if (!userData) return null;
  return {
    id: userData.id,
    email: userData.username ? `${userData.username}@users.tradelogger.local` : undefined,
    username: userData.username || userData.display_name,
    display_name: userData.display_name || userData.username,
    created_at: userData.created_at,
    avatar_url: userData.avatar_url || null,
  };
}

function userFromToken(token: string | null): User | null {
  if (!token) return null;

  try {
    const payload = token.split('.')[1];
    if (!payload) return null;
    const base64 = payload.replace(/-/g, '+').replace(/_/g, '/');
    const json = JSON.parse(atob(base64 + '='.repeat((4 - (base64.length % 4)) % 4))) as {
      sub?: unknown;
      username?: unknown;
      displayName?: unknown;
      iat?: unknown;
      avatar_url?: unknown;
    };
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

function readInitialUser(): User | null {
  try {
    const token = getToken();
    if (!token) return null;
    return toAppUser(getStoredUser()) || userFromToken(token);
  } catch {
    return null;
  }
}

function applyA11yFromSettings(s: { high_contrast?: boolean | null; reduce_motion?: boolean | null } | null | undefined) {
  if (!s) return;
  try {
    if (s.high_contrast != null) localStorage.setItem('tl-high-contrast', s.high_contrast ? '1' : '0');
    if (s.reduce_motion != null) localStorage.setItem('tl-reduce-motion', s.reduce_motion ? '1' : '0');
    window.dispatchEvent(
      new CustomEvent('tl-a11y', {
        detail: {
          highContrast: s.high_contrast,
          reduceMotion: s.reduce_motion,
        },
      })
    );
  } catch {
    /* ignore */
  }
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(() => readInitialUser());
  const [loading, setLoading] = useState(() => Boolean(getToken()));
  const [recoveryMode, setRecoveryMode] = useState(false);
  const [accounts, setAccounts] = useState<SavedAccount[]>(() => {
    try {
      return listAccounts();
    } catch {
      return [];
    }
  });

  const refreshAccounts = () => {
    try {
      setAccounts(listAccounts());
    } catch {
      setAccounts([]);
    }
  };

  const refreshUser = async () => {
    const token = getToken();
    if (!token) {
      setUser(null);
      setLoading(false);
      return;
    }
    try {
      const me = await api.me();
      const displayName = me.profile?.display_name || (me.user as { username?: string }).username || 'Trader';
      const loginUsername = (me.user as { username?: string }).username || displayName;
      const next: User = {
        id: me.user.id,
        email: me.user.email,
        username: loginUsername,
        display_name: displayName,
        created_at: me.user.created_at,
        avatar_url: me.profile?.avatar_url || (me.user as { avatar_url?: string | null }).avatar_url || null,
      };
      setUser(next);
      setStoredUser({
        id: next.id,
        username: loginUsername,
        display_name: displayName,
        created_at: next.created_at,
        avatar_url: next.avatar_url,
      } as AuthTokens['user']);
      refreshAccounts();

      try {
        const settingsRes = await api.settings();
        const s = settingsRes.settings;
        if (s?.display_currency) {
          localStorage.setItem('tradelogger.displayCurrency', String(s.display_currency).toUpperCase());
          window.dispatchEvent(new CustomEvent('tl-currency', { detail: String(s.display_currency).toUpperCase() }));
        }
        if (me.profile?.accent_color) {
          localStorage.setItem('tl-accent-color', me.profile.accent_color);
          document.documentElement.style.setProperty('--accent-color', me.profile.accent_color);
          document.documentElement.style.setProperty('--primary', me.profile.accent_color);
          document.documentElement.style.setProperty('--accent', me.profile.accent_color);
        }
        applyA11yFromSettings(s);
      } catch {
        /* preferences optional */
      }
    } catch {
      if (!user) setUser(toAppUser(getStoredUser()) || userFromToken(token));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (!getToken()) {
      setLoading(false);
      return;
    }
    refreshUser();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const handleRevoked = () => {
      sessionStorage.setItem('tradelogger:logout-notice', 'You were logged out from this device. Please sign in again.');
      const next = signOutCurrentAccount();
      if (next) {
        applySession(next);
        window.location.assign('/dashboard');
        return;
      }
      clearSession();
      setUser(null);
      setLoading(false);
      setRecoveryMode(false);
      refreshAccounts();
    };
    window.addEventListener('tl-session-revoked', handleRevoked);
    return () => window.removeEventListener('tl-session-revoked', handleRevoked);
  }, []);

  useEffect(() => {
    if (!user) return;
    const checkSession = () => {
      api.sessionStatus().catch(() => {});
    };
    const id = window.setInterval(checkSession, 3000);
    return () => window.clearInterval(id);
  }, [user]);

  const clearRecoveryMode = () => setRecoveryMode(false);

  const login = (tokens: AuthTokens) => {
    applySession(tokens);
    const sessionUser = toAppUser(tokens.user || null) || userFromToken(tokens.access_token);
    if (sessionUser) setUser(sessionUser);
    setLoading(false);
    refreshAccounts();
  };

  const updateUser = (patch: Partial<User>) => {
    setUser((prev) => {
      if (!prev) return prev;
      const next = { ...prev, ...patch };
      setStoredUser({
        id: next.id,
        username: next.username || 'trader',
        display_name: next.display_name || next.username || 'Trader',
        created_at: next.created_at,
        avatar_url: next.avatar_url,
      } as AuthTokens['user']);
      refreshAccounts();
      return next;
    });
  };

  const switchAccount = async (userId: string) => {
    if (user?.id === userId) return;
    const account = findAccount(userId);
    if (!account) return;
    applySession({
      access_token: account.token,
      token_type: 'Bearer',
      expires_in: 7 * 24 * 60 * 60,
      user: account.user,
    });
    // Hard reload ensures no leftover React state from the previous user mixes in.
    window.location.assign('/dashboard');
  };

  const addAccount = () => {
    try {
      sessionStorage.setItem('tradelogger:add-account', '1');
    } catch {
      /* ignore */
    }
    window.location.assign('/login?add=1');
  };

  const signOut = async () => {
    const next = signOutCurrentAccount();
    refreshAccounts();
    if (next) {
      applySession(next);
      window.location.assign('/dashboard');
      return;
    }
    setUser(null);
    setRecoveryMode(false);
  };

  const signOutAll = async () => {
    signOutAllAccounts();
    setUser(null);
    setRecoveryMode(false);
    refreshAccounts();
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        loading,
        recoveryMode,
        accounts,
        clearRecoveryMode,
        login,
        signOut,
        signOutAll,
        addAccount,
        switchAccount,
        updateUser,
        refreshUser,
        refreshAccounts,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  return useContext(AuthContext);
}
