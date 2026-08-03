/**
 * TradeLogger authentication helper.
 * Replaces Supabase auth with custom JWT + localStorage.
 */

const TOKEN_KEY = 'tradelogger:access_token';
const USER_KEY = 'tradelogger:user';

export interface AuthTokens {
  access_token: string;
  token_type: string;
  expires_in: number;
  user?: {
    id: string;
    username: string;
    display_name: string;
    created_at?: string;
    avatar_url?: string | null;
  };
}

export function getToken(): string | null {
  try {
    return localStorage.getItem(TOKEN_KEY);
  } catch {
    return null;
  }
}

export function setToken(token: string): void {
  try {
    localStorage.setItem(TOKEN_KEY, token);
  } catch {
    // Storage unavailable
  }
}

export function clearToken(): void {
  try {
    localStorage.removeItem(TOKEN_KEY);
    localStorage.removeItem(USER_KEY);
  } catch {
    // Storage unavailable
  }
}

export function getStoredUser(): NonNullable<AuthTokens['user']> | null {
  try {
    const raw = localStorage.getItem(USER_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

export function setStoredUser(user: AuthTokens['user']): void {
  try {
    localStorage.setItem(USER_KEY, JSON.stringify(user));
  } catch {
    // Storage unavailable
  }
}

export function isAuthenticated(): boolean {
  return Boolean(getToken());
}

/**
 * Apply a session (set token + user) from login/signup response.
 */
export function applySession(tokens: AuthTokens): void {
  if (tokens.access_token) {
    setToken(tokens.access_token);
  }
  if (tokens.user) {
    setStoredUser(tokens.user);
  }
}

/**
 * Clear session on logout.
 */
export function clearSession(): void {
  clearToken();
}

export function authRedirectUrl(path: string): string {
  const base = window.location.origin.replace(/\/$/, '');
  const clean = path.startsWith('/') ? path : `/${path}`;
  return `${base}${clean}`;
}
