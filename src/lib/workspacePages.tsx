import { lazy, type ComponentType, type LazyExoticComponent } from 'react';

type LazyPage = LazyExoticComponent<ComponentType<any>>;

export const WORKSPACE_PAGES: Record<string, LazyPage> = {
  '/dashboard': lazy(() => import('../pages/Dashboard')),
  '/activity': lazy(() => import('../pages/Activity')),
  '/connections': lazy(() => import('../pages/Connections')),
  '/analytics': lazy(() => import('../pages/Analytics')),
  '/notifications': lazy(() => import('../pages/Notifications')),
  '/system-status': lazy(() => import('../pages/SystemStatus')),
  '/settings': lazy(() => import('../pages/Settings')),
};

export const WORKSPACE_LABELS: Record<string, string> = {
  '/dashboard': 'Dashboard',
  '/activity': 'Activity',
  '/connections': 'Connections',
  '/analytics': 'Analytics',
  '/notifications': 'Alerts',
  '/system-status': 'System status',
  '/settings': 'Settings',
};

export function resolveWorkspacePath(path: string): string {
  if (WORKSPACE_PAGES[path]) return path;
  if (path.startsWith('/dashboard/')) return '/dashboard';
  return '/dashboard';
}
