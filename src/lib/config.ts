/**
 * API base URL configuration.
 *
 * The frontend (Vercel) calls the backend API (Render). In development,
 * Vite proxies /api to 127.0.0.1:8787, so requests use relative paths.
 * In production, VITE_API_URL points to the Render backend, e.g.
 *   VITE_API_URL=https://tradelogger-api.onrender.com
 */
export const API_URL: string = (import.meta.env.VITE_API_URL as string || '').replace(/\/+$/, '');

/**
 * Resolve a full API URL for the given path.
 * If VITE_API_URL is set, returns the absolute URL; otherwise returns the
 * relative path (same-origin / Vite proxy).
 */
export function apiUrl(path: string): string {
  const clean = path.startsWith('/') ? path : `/${path}`;
  return API_URL ? `${API_URL}${clean}` : clean;
}
