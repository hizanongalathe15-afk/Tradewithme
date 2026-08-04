/**
 * Multi-account session vault.
 * Each saved account keeps its own JWT so trading data never mixes when switching.
 */

import type { AuthTokens } from './auth';

const ACCOUNTS_KEY = 'tradelogger:accounts';
const ACTIVE_KEY = 'tradelogger:active_account';

export interface SavedAccount {
  id: string;
  token: string;
  user: NonNullable<AuthTokens['user']>;
  addedAt: string;
}

function readList(): SavedAccount[] {
  try {
    const raw = localStorage.getItem(ACCOUNTS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((a) => a?.id && a?.token) : [];
  } catch {
    return [];
  }
}

function writeList(list: SavedAccount[]) {
  try {
    localStorage.setItem(ACCOUNTS_KEY, JSON.stringify(list));
  } catch {
    /* ignore */
  }
}

export function listAccounts(): SavedAccount[] {
  return readList();
}

export function getActiveAccountId(): string | null {
  try {
    return localStorage.getItem(ACTIVE_KEY);
  } catch {
    return null;
  }
}

export function upsertAccount(tokens: AuthTokens): void {
  if (!tokens.access_token || !tokens.user?.id) return;
  const list = readList().filter((a) => a.id !== tokens.user!.id);
  list.unshift({
    id: tokens.user.id,
    token: tokens.access_token,
    user: tokens.user,
    addedAt: new Date().toISOString(),
  });
  writeList(list);
  try {
    localStorage.setItem(ACTIVE_KEY, tokens.user.id);
  } catch {
    /* ignore */
  }
}

export function updateAccountUser(userId: string, patch: Partial<NonNullable<AuthTokens['user']>>): void {
  const list = readList().map((a) =>
    a.id === userId ? { ...a, user: { ...a.user, ...patch } } : a
  );
  writeList(list);
}

export function removeAccount(userId: string): SavedAccount | null {
  const list = readList().filter((a) => a.id !== userId);
  writeList(list);
  const active = getActiveAccountId();
  if (active === userId) {
    const next = list[0] || null;
    try {
      if (next) localStorage.setItem(ACTIVE_KEY, next.id);
      else localStorage.removeItem(ACTIVE_KEY);
    } catch {
      /* ignore */
    }
    return next;
  }
  return list.find((a) => a.id === active) || list[0] || null;
}

export function clearAllAccounts(): void {
  try {
    localStorage.removeItem(ACCOUNTS_KEY);
    localStorage.removeItem(ACTIVE_KEY);
  } catch {
    /* ignore */
  }
}

export function findAccount(userId: string): SavedAccount | null {
  return readList().find((a) => a.id === userId) || null;
}
