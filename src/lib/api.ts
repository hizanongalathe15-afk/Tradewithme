import { getToken } from './auth';
import { apiUrl } from './config';
import type {
  AccountInfo,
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

async function getBearerToken(): Promise<string | null> {
  return getToken();
}

async function authFetch(path: string, options: RequestInit = {}): Promise<Response> {
  const token = await getBearerToken();
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...(options.headers as Record<string, string> | undefined),
  };
  if (token) headers.Authorization = `Bearer ${token}`;
  const res = await fetch(apiUrl(path), { ...options, headers });
  // A revoked session must take the affected device out of the workspace as
  // soon as the server rejects its token.
  if (res.status === 401 && typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('tl-session-revoked'));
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

async function deleteReq<T>(path: string, body?: unknown): Promise<T> {
  const res = await authFetch(path, { method: 'DELETE', body: body ? JSON.stringify(body) : undefined });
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
  me: () => getJson<{ user: { id: string; email?: string; created_at?: string; avatar_url?: string | null }; profile: Profile; connections: Mt5Connection[]; unreadNotifications: number }>('/api/me'),
  sessionStatus: () => getJson<{ ok: boolean }>('/api/session-status'),

  // Public service health is intentionally limited to API/database availability.
  health: async () => {
    const started = performance.now();
    const res = await fetch(apiUrl('/api/health'), { cache: 'no-store' });
    if (!res.ok) throw new Error(`Health check failed: ${res.status}`);
    const payload = await res.json() as { ok: boolean; db: boolean; ts: number };
    return { ...payload, latency: Math.round(performance.now() - started) };
  },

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
  markDealsRead: (ids?: number[]) =>
    postJson<{ ok: boolean; count: number }>('/api/deals/read', { ids }),
  deleteDeals: (ids?: number[]) =>
    postJson<{ ok: boolean; count: number }>('/api/deals/delete', { ids }),
  updateDealComment: (id: number | string, comment: string) =>
    postJson<{ ok: boolean; comment: string }>('/api/deals/comment', { id, comment }),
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
  accountInfo: () => getJson<AccountInfo>('/api/account-info'),

  // Notifications
  notifications: (limit = 50) =>
    getJson<{ notifications: Notification[]; unreadCount: number }>(`/api/notifications?limit=${limit}`),
  markNotificationsRead: (ids?: string[]) =>
    postJson<{ ok: boolean }>('/api/notifications/read', { ids }),
  deleteNotification: (id: string) => deleteReq<{ ok: boolean }>(`/api/notifications/${id}`),

  // Password reset
  resetPassword: (username: string) =>
    postJson<{ ok: boolean; message: string; resetToken?: string }>('/api/auth/reset-password', { username }),
  confirmResetPassword: (token: string, newPassword: string, confirmPassword?: string) =>
    postJson<{ ok: boolean; message: string }>('/api/auth/reset-password/confirm', {
      token,
      new_password: newPassword,
      ...(confirmPassword != null ? { confirm_password: confirmPassword } : {}),
    }),
  createQrChallenge: () => postJson<{ challengeId: string; expiresAt: string; approveUrl: string; approvePath: string }>('/api/auth/qr', {}),
  createLoginQr: () => postJson<{ challengeId: string; expiresAt: string; qrPayload: string; scanCount: number }>('/api/auth/qr/session', {}),
  hostQrChallenge: () => postJson<{ challengeId: string; expiresAt: string; qrPayload: string; scanCount: number }>('/api/auth/qr/host', {}),
  qrChallengeStatus: (id: string) =>
    getJson<{ status: string; access_token?: string; user?: any; scanCount?: number; claimant?: any; host?: any; mode?: string | null; error?: string }>(`/api/auth/qr/${id}`),
  claimQrChallenge: (id: string) => postJson<{ ok: boolean; status: string; scanCount?: number }>(`/api/auth/qr/${id}/claim`, {}),
  approveQrChallenge: (id: string, decision: 'approve' | 'deny' = 'approve') =>
    postJson<{ ok: boolean; status: string }>(`/api/auth/qr/${id}/approve`, { decision }),
  confirmSession: (sessionId: string) => postJson<{ ok: boolean }>(`/api/sessions/${sessionId}/confirm`, {}),
  markOriginalSession: (sessionId: string) => postJson<{ ok: boolean }>(`/api/sessions/${sessionId}/original`, {}),

  // Public share
  getShare: () => getJson<{ shareToken: string | null; shareEnabled: boolean }>('/api/share'),
  createShare: () => postJson<{ shareToken: string; shareEnabled: boolean }>('/api/share', {}),
  revokeShare: () => deleteReq<{ shareToken: null; shareEnabled: boolean }>('/api/share'),
  publicSummary: (token: string) =>
    getJson<{ trader: string; summary: Summary }>(`/api/public/${token}/summary`),
  publicDeals: async (token: string, page = 1, limit = 50) => {
    const res = await authFetch(`/api/public/${token}/deals?page=${page}&limit=${limit}`);
    if (!res.ok) {
      const body = await res.json().catch(() => ({}));
      throw new Error(body.error || `Request failed: ${res.status}`);
    }
    const deals = (await res.json()) as Deal[];
    const total = Number(res.headers.get('X-Total-Count') || 0);
    return { deals, total };
  },

  // Settings & profile
  settings: () => getJson<{ settings: Settings | null }>('/api/settings'),
  updateSettings: (settings: Partial<Settings>) =>
    postJson<{ settings: Settings }>('/api/settings', settings),
  updateProfile: (profile: Partial<Profile>) =>
    patchJson<{ profile: Profile }>('/api/profile', profile),
  changePassword: (currentPassword: string, newPassword: string, confirmPassword?: string) =>
    postJson<{ ok: boolean; message?: string }>('/api/profile/password', {
      current_password: currentPassword,
      new_password: newPassword,
      ...(confirmPassword != null ? { confirm_password: confirmPassword } : {}),
    }),
  uploadAvatar: async (file: File): Promise<{ avatarUrl: string }> => {
    const token = await getBearerToken();
    const form = new FormData();
    form.append('file', file);
    const res = await fetch(apiUrl('/api/profile/avatar'), {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}` },
      body: form,
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.error || `Request failed: ${res.status}`);
    }
    return res.json();
  },
  deleteAvatar: () => deleteReq<{ ok: boolean }>('/api/profile/avatar'),
  sessions: () => getJson<{ sessions: any[] }>('/api/sessions'),
  revokeSession: (sessionId: string) => deleteReq<{ ok: boolean }>(`/api/sessions/${sessionId}`),
  revokeAllSessions: () => deleteReq<{ ok: boolean }>('/api/sessions'),
  deleteAccount: (password: string, reason: string) =>
    deleteReq<{ ok: boolean }>('/api/account', { password, reason }),
};

export default api;
