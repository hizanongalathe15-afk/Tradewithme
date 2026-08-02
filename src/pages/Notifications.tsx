import { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  Bell,
  BellOff,
  CheckCheck,
  ChevronRight,
  CircleAlert,
  Info,
  ShieldAlert,
} from 'lucide-react';
import api from '../lib/api';
import type { Notification } from '../lib/types';
import { formatWithTimezone } from '../lib/timezone';
import ConfirmDialog from '../components/ConfirmDialog';

const severityStyles: Record<Notification['severity'], string> = {
  info: 'border-cyan-300/20 bg-cyan-300/5 text-cyan-700 dark:text-cyan-200',
  warning: 'border-amber-300/20 bg-amber-300/5 text-amber-700 dark:text-amber-200',
  critical: 'border-rose-400/20 bg-rose-400/5 text-rose-700 dark:text-rose-200',
};

const severityIcon: Record<Notification['severity'], typeof Info> = {
  info: Info,
  warning: AlertTriangle,
  critical: ShieldAlert,
};

const typeLabels: Record<string, string> = {
  trade_closed: 'Trade closed',
  new_trade: 'New trade',
  daily_loss: 'Daily loss',
  drawdown: 'Drawdown',
  mt5_disconnect: 'MT5 disconnect',
  margin: 'Margin warning',
  system: 'System',
};

export default function Notifications() {
  const [notifications, setNotifications] = useState<Notification[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [desktopEnabled, setDesktopEnabled] = useState(false);
  const [confirmMarkAll, setConfirmMarkAll] = useState(false);

  const load = useCallback(async () => {
    try {
      const { notifications } = await api.notifications(100);
      setNotifications(notifications);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load notifications');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
load();
    setDesktopEnabled('Notification' in window && Notification.permission === 'granted');
  }, [load]);

  async function requestDesktopPermission() {
    if (!('Notification' in window)) return;
    const permission = await Notification.requestPermission();
    setDesktopEnabled(permission === 'granted');
  }

  async function markAllRead() {
    setConfirmMarkAll(false);
    try {
      await api.markNotificationsRead();
      setNotifications((prev) => prev.map((n) => ({ ...n, read: true })));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not update notifications');
    }
  }

  async function markOneRead(id: string) {
    await api.markNotificationsRead([id]);
    setNotifications((prev) => prev.map((n) => (n.id === id ? { ...n, read: true } : n)));
  }

  const unread = notifications.filter((n) => !n.read).length;

  return (
    <div>
      <header className="mb-7">
        <p className="mb-1 text-xs font-semibold uppercase tracking-[.2em] text-cyan-600 dark:text-cyan-300">Alerts</p>
        <h1 className="text-3xl font-semibold tracking-tight sm:text-4xl">Notifications</h1>
        <p className="mt-2 text-sm text-slate-500">
          In-app alert history for your trades, connection status, and risk events — updates in real time.
        </p>
      </header>

      <div className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <button
          onClick={requestDesktopPermission}
          className="inline-flex items-center gap-2 rounded-lg border border-slate-200 px-4 py-2.5 text-sm text-slate-600 hover:bg-slate-100 dark:border-white/10 dark:text-slate-300 dark:hover:bg-white/10"
        >
          {desktopEnabled ? <Bell className="h-4 w-4 text-emerald-500 dark:text-emerald-300" /> : <BellOff className="h-4 w-4 text-slate-400" />}
          {desktopEnabled ? 'Desktop notifications enabled' : 'Enable desktop notifications'}
        </button>
        <div className="flex items-center gap-3">
          <span className="text-sm text-slate-500">
            {unread} unread · {notifications.length} total
          </span>
          <button
            onClick={() => setConfirmMarkAll(true)}
            disabled={unread === 0}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-2 text-xs text-slate-600 hover:bg-slate-100 disabled:opacity-40 dark:border-white/10 dark:text-slate-300 dark:hover:bg-white/10"
          >
            <CheckCheck className="h-3.5 w-3.5" />
            Mark all read
          </button>
        </div>
      </div>

      {error && (
        <div className="mb-5 rounded-xl border border-rose-400/30 bg-rose-400/10 px-4 py-3 text-sm text-rose-700 dark:text-rose-200">
          {error}
        </div>
      )}

      {loading ? (
        <div className="grid min-h-32 place-items-center text-sm text-slate-500">Loading…</div>
      ) : notifications.length === 0 ? (
        <div className="grid min-h-40 place-items-center rounded-2xl border border-dashed border-slate-300 bg-white/60 text-center text-sm text-slate-500 dark:border-white/10 dark:bg-slate-950/40">
          <div>
            <Bell className="mx-auto mb-3 h-8 w-8 text-slate-400" />
            No notifications yet. Alerts will appear here when trades close, risk limits are hit, or your MT5 disconnects.
          </div>
        </div>
      ) : (
        <div className="space-y-2">
          {notifications.map((n) => {
            const Icon = severityIcon[n.severity] || Info;
            return (
              <button
                key={n.id}
                onClick={() => !n.read && markOneRead(n.id)}
                className={`w-full rounded-xl border p-4 text-left transition hover:bg-black/[.03] dark:hover:bg-white/[.04] ${severityStyles[n.severity]} ${n.read ? 'opacity-60' : ''}`}
              >
                <div className="flex items-start gap-3">
                  <Icon className="mt-0.5 h-4 w-4 shrink-0" />
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-medium text-slate-800 dark:text-slate-100">{n.title}</span>
                      <span className="rounded-full bg-slate-900/10 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-slate-600 dark:bg-white/10 dark:text-slate-300">
                        {typeLabels[n.type] || n.type}
                      </span>
                      {!n.read && <span className="h-1.5 w-1.5 rounded-full bg-cyan-500 dark:bg-cyan-300" />}
                    </div>
                    <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">{n.body}</p>
                    <p className="mt-2 text-xs text-slate-500">
                      {formatWithTimezone(n.created_at, { dateStyle: 'medium', timeStyle: 'short' })}
                    </p>
                  </div>
                  <ChevronRight className="h-4 w-4 shrink-0 text-slate-500" />
                </div>
              </button>
            );
          })}
        </div>
      )}

      <ConfirmDialog
        open={confirmMarkAll}
        title="Mark all notifications as read?"
        message={`This will mark all ${unread} unread notifications as read. This cannot be undone. Continue?`}
        confirmLabel="Mark all read"
        onConfirm={markAllRead}
        onCancel={() => setConfirmMarkAll(false)}
      />
    </div>
  );
}

