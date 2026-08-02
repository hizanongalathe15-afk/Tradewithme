import { supabase } from './supabaseClient';
import type {
  AdvancedStats,
  Deal,
  LiveStatus,
  Mt5Connection,
  Notification,
  Profile,
  RiskMetrics,
  Settings,
  Summary,
  SymbolAnalysis,
  TimeAnalysis,
} from './types';

async function getToken(): Promise<string | null> {
  const { data } = await supabase!.auth.getSession();
  return data.session?.access_token ?? null;
}

async function authFetch(path: string, options: RequestInit = {}): Promise<Response> {
  const token = await getToken();
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...(options.headers as Record<string, string> | undefined),
  };
  if (token) headers.Authorization = `Bearer ${token}`;
  const res = await fetch(path, { ...options, headers });
  if (res.status === 401) {
    // Attempt refresh once
    const { error } = await supabase!.auth.refreshSession();
    if (!error) {
      const token2 = await getToken();
      if (token2) {
        const res2 = await fetch(path, {
          ...options,
          headers: { ...headers, Authorization: `Bearer ${token2}` },
        });
        return res2;
      }
    }
  }
  return res;
}

async function getJson<T>(path: string): Promise<T> {
  const res = await authFetch(path);
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new Error(body.error || `Request failed: ${res.status}`);
  }
  return res.json() as Promise<T>;
}

async function postJson<T>(path: string, body: unknown): Promise<T> {
  const res = await authFetch(path, {
    method: 'POST',
    body: JSON.stringify(body),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.error || `Request failed: ${res.status}`);
  }
  return res.json() as Promise<T>;
}

async function patchJson<T>(path: string, body: unknown): Promise<T> {
  const res = await authFetch(path, {
    method: 'PATCH',
    body: JSON.stringify(body),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.error || `Request failed: ${res.status}`);
  }
  return res.json() as Promise<T>;
}

async function deleteReq<T>(path: string): Promise<T> {
  const res = await authFetch(path, { method: 'DELETE' });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.error || `Request failed: ${res.status}`);
  }
  return res.json() as Promise<T>;
}

function filterParams(filters: Record<string, string | number | null | undefined>): string {
  const p = new URLSearchParams();
  Object.entries(filters).forEach(([key, value]) => {
    if (value !== undefined && value !== null && value !== '') p.set(key, String(value));
  });
  const s = p.toString();
  return s ? `?${s}` : '';
}

export interface DealFilters {
  from?: number | null;
  to?: number | null;
  symbol?: string | null;
  magic?: number | null;
  connectionId?: string | null;
}

const api = {
  me: () => getJson<{ user: { id: string; email?: string; created_at?: string }; profile: Profile; connections: Mt5Connection[]; unreadNotifications: number }>('/api/me'),

  // Connections
  listConnections: () => getJson<{ connections: Mt5Connection[] }>('/api/connections'),
  createConnection: (name: string) =>
    postJson<{ connection: Mt5Connection; apiKey: string }>('/api/connections', { name }),
  rotateKey: (id: string) =>
    postJson<{ connection: Mt5Connection; apiKey: string }>(`/api/connections/${id}/rotate`, {}),
  updateConnection: (id: string, patch: { name?: string; status?: string }) =>
    patchJson<{ connection: Mt5Connection }>(`/api/connections/${id}`, patch),
  deleteConnection: (id: string) => deleteReq<{ ok: boolean }>(`/api/connections/${id}`),

  // Data
  deals: (filters: DealFilters = {}) =>
    getJson<Deal[]>(`/api/deals${filterParams({ ...filters })}`),
  summary: (filters: DealFilters = {}) =>
    getJson<Summary>(`/api/summary${filterParams({ ...filters, from: filters.from ?? 0, to: filters.to ?? 9999999999 })}`),
  advancedStats: (filters: DealFilters = {}) =>
    getJson<AdvancedStats>(`/api/advanced-stats${filterParams({ ...filters, from: filters.from ?? 0, to: filters.to ?? 9999999999 })}`),
  timeAnalysis: (filters: DealFilters = {}) =>
    getJson<TimeAnalysis>(`/api/time-analysis${filterParams({ ...filters, from: filters.from ?? 0, to: filters.to ?? 9999999999 })}`),
  symbolAnalysis: (filters: DealFilters = {}) =>
    getJson<SymbolAnalysis>(`/api/symbol-analysis${filterParams({ ...filters, from: filters.from ?? 0, to: filters.to ?? 9999999999 })}`),
  riskMetrics: (filters: DealFilters = {}) =>
    getJson<RiskMetrics>(`/api/risk-metrics${filterParams({ ...filters, from: filters.from ?? 0, to: filters.to ?? 9999999999 })}`),
  liveStatus: () => getJson<LiveStatus>('/api/live-status'),

  // Notifications
  notifications: (limit = 50) =>
    getJson<{ notifications: Notification[] }>(`/api/notifications?limit=${limit}`),
  markNotificationsRead: (ids?: string[]) =>
    postJson<{ ok: boolean }>('/api/notifications/read', { ids }),

  // Settings & profile
  settings: () => getJson<{ settings: Settings | null }>('/api/settings'),
  updateSettings: (settings: Partial<Settings>) =>
    postJson<{ settings: Settings }>('/api/settings', settings),
  updateProfile: (profile: Partial<Profile>) =>
    patchJson<{ profile: Profile }>('/api/profile', profile),
};

export default api;

