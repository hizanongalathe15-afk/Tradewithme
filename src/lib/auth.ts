/**
 * TradeLogger authentication helper.
 * JWT in localStorage + cookie backup so refresh / soft clears keep the 7-day session.
 * Multi-account vault keeps separate tokens so data never mixes across accounts.
 */

import {
  clearAllAccounts,
  removeAccount,
  updateAccountUser,
  upsertAccount,
} from './accounts';

const TOKEN_KEY = 'tradelogger:access_token';
const USER_KEY = 'tradelogger:user';
const COOKIE_NAME = 'tl_session';
const SEVEN_DAYS = 7 * 24 * 60 * 60;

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

function readCookie(name: string): string | null {
  try {
    const match = document.cookie.match(new RegExp(`(?:^|; )${name}=([^;]*)`));
    return match ? decodeURIComponent(match[1]) : null;
  } catch {
    return null;
  }
}

function writeCookie(name: string, value: string, maxAge = SEVEN_DAYS) {
  try {
    const secure = window.location.protocol === 'https:' ? '; Secure' : '';
    document.cookie = `${name}=${encodeURIComponent(value)}; Path=/; Max-Age=${maxAge}; SameSite=Lax${secure}`;
  } catch {
    /* ignore */
  }
}

function clearCookie(name: string) {
  try {
    document.cookie = `${name}=; Path=/; Max-Age=0; SameSite=Lax`;
  } catch {
    /* ignore */
  }
}

export function getToken(): string | null {
  try {
    const local = localStorage.getItem(TOKEN_KEY);
    if (local) return local;
    const cookie = readCookie(COOKIE_NAME);
    if (cookie) {
      localStorage.setItem(TOKEN_KEY, cookie);
      return cookie;
    }
    return null;
  } catch {
    return readCookie(COOKIE_NAME);
  }
}

export function setToken(token: string): void {
  try {
    localStorage.setItem(TOKEN_KEY, token);
  } catch {
    /* ignore */
  }
  writeCookie(COOKIE_NAME, token, SEVEN_DAYS);
}

export function clearToken(): void {
  try {
    localStorage.removeItem(TOKEN_KEY);
    localStorage.removeItem(USER_KEY);
  } catch {
    /* ignore */
  }
  clearCookie(COOKIE_NAME);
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
    /* ignore */
  }
  if (user?.id) {
    updateAccountUser(user.id, user);
  }
}

export function isAuthenticated(): boolean {
  return Boolean(getToken());
}

export function applySession(tokens: AuthTokens): void {
  if (tokens.access_token) {
    setToken(tokens.access_token);
  }
  if (tokens.user) {
    setStoredUser(tokens.user);
  }
  upsertAccount(tokens);
}

export function signOutCurrentAccount(): AuthTokens | null {
  const current = getStoredUser();
  if (!current?.id) {
    clearToken();
    return null;
  }
  const next = removeAccount(current.id);
  clearToken();
  if (!next) return null;
  return {
    access_token: next.token,
    token_type: 'Bearer',
    expires_in: SEVEN_DAYS,
    user: next.user,
  };
}

export function signOutAllAccounts(): void {
  clearAllAccounts();
  clearToken();
}

export function clearSession(): void {
  clearToken();
}

export function authRedirectUrl(path: string): string {
  const base = window.location.origin.replace(/\/$/, '');
  const clean = path.startsWith('/') ? path : `/${path}`;
  return `${base}${clean}`;
}

export function firstNameFromUser(user: { username?: string | null; display_name?: string | null; email?: string | null } | null | undefined): string {
  const raw = user?.display_name || user?.username || user?.email?.split('@')[0] || 'Trader';
  const cleaned = String(raw).replace(/_/g, ' ').replace(/@.*/, '').trim();
  const first = cleaned.split(/\s+/)[0] || 'Trader';
  return first.charAt(0).toUpperCase() + first.slice(1);
}
