import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Archive,
  Bell,
  BellOff,
  CheckCheck,
  Info,
  Pin,
  ShieldAlert,
  Star,
  Trash2,
  Vibrate,
} from 'lucide-react';
import api from '../lib/api';
import type { Notification } from '../lib/types';
import { formatWithTimezone } from '../lib/timezone';
import ConfirmDialog from '../components/ConfirmDialog';
import { useNotifications } from '../lib/NotificationContext';

const severityStyles: Record<Notification['severity'], string> = {
  info: 'border-[color:var(--primary)]/30 bg-[color:var(--primary)]/5 text-[color:var(--primary)]',
  warning: 'border-[color:var(--loss)]/30 bg-[color:var(--loss)]/5 text-[color:var(--loss)]',
  critical: 'border-[color:var(--loss)]/30 bg-[color:var(--loss)]/5 text-[color:var(--loss)]',
};

const severityIcon: Record<Notification['severity'], typeof Info> = {
  info: Info,
  warning: AlertTriangle,
  critical: ShieldAlert,
};

const META_KEY = 'tradelogger:notification-meta';
const DESKTOP_KEY = 'tradelogger:desktop-notifications';
const VIBRATE_KEY = 'tradelogger:notify-vibration';

type Meta = Record<string, { starred?: boolean; pinned?: boolean; archived?: boolean }>;

function loadMeta(): Meta {
  try {
    return JSON.parse(localStorage.getItem(META_KEY) || '{}');
  } catch {
    return {};
  }
}

function saveMeta(meta: Meta) {
  localStorage.setItem(META_KEY, JSON.stringify(meta));
}

export default function Notifications() {
  const { refresh: refreshUnreadCount } = useNotifications();
  const [notifications, setNotifications] = useState<Notification[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [desktopEnabled, setDesktopEnabled] = useState(false);
  const [vibrateEnabled, setVibrateEnabled] = useState(() => localStorage.getItem(VIBRATE_KEY) !== '0');
  const [confirmMarkAll, setConfirmMarkAll] = useState(false);
  const [meta, setMeta] = useState<Meta>(() => loadMeta());
  const [showArchived, setShowArchived] = useState(false);
  const startX = useRef(0);

  const load = useCallback(async () => {
    try {
      const { notifications } = await api.notifications(200);
      setNotifications(notifications);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load notifications');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
    const pref = localStorage.getItem(DESKTOP_KEY);
    setDesktopEnabled(pref === '1' && 'Notification' in window && Notification.permission === 'granted');
  }, [load]);

  async function toggleDesktop(next: boolean) {
    if (!('Notification' in window)) return;
    if (next) {
      const permission = await Notification.requestPermission();
      const ok = permission === 'granted';
      setDesktopEnabled(ok);
      localStorage.setItem(DESKTOP_KEY, ok ? '1' : '0');
    } else {
      setDesktopEnabled(false);
      localStorage.setItem(DESKTOP_KEY, '0');
    }
  }

  function patchMeta(id: string, patch: Meta[string]) {
    setMeta((prev) => {
      const next = { ...prev, [id]: { ...prev[id], ...patch } };
      saveMeta(next);
      return next;
    });
  }

  async function markAllRead() {
    setConfirmMarkAll(false);
    try {
      await api.markNotificationsRead();
      setNotifications((prev) => prev.map((n) => ({ ...n, read: true })));
      refreshUnreadCount();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not update notifications');
    }
  }

  async function markOneRead(id: string) {
    await api.markNotificationsRead([id]);
    setNotifications((prev) => prev.map((n) => (n.id === id ? { ...n, read: true } : n)));
    refreshUnreadCount();
  }

  async function deleteOne(id: string) {
    try {
      await api.deleteNotification(id);
    } catch {
      /* local remove anyway */
    }
    setNotifications((prev) => prev.filter((n) => n.id !== id));
    refreshUnreadCount();
  }

  function maybeVibrate() {
    if (vibrateEnabled && typeof navigator !== 'undefined' && 'vibrate' in navigator) {
      navigator.vibrate?.(40);
    }
  }

  const visible = useMemo(() => {
    const filtered = notifications.filter((n) => (showArchived ? meta[n.id]?.archived : !meta[n.id]?.archived));
    return [...filtered].sort((a, b) => {
      const ap = meta[a.id]?.pinned ? 1 : 0;
      const bp = meta[b.id]?.pinned ? 1 : 0;
      if (ap !== bp) return bp - ap;
      const as = meta[a.id]?.starred ? 1 : 0;
      const bs = meta[b.id]?.starred ? 1 : 0;
      if (as !== bs) return bs - as;
      return +new Date(b.created_at) - +new Date(a.created_at);
    });
  }, [notifications, meta, showArchived]);

  const unread = notifications.filter((n) => !n.read && !meta[n.id]?.archived).length;

  return (
    <div>
      <header className="mb-7">
        <p className="mb-1 text-xs font-mono uppercase tracking-[.2em] text-[color:var(--primary)]">Alerts</p>
        <h1 className="text-3xl font-semibold tracking-tight sm:text-4xl text-[color:var(--foreground)]">Notifications</h1>
        <p className="mt-2 text-sm text-[color:var(--muted-foreground)]">
          Swipe right to delete, swipe left to archive. Star or pin anything you need to keep.
        </p>
      </header>

      <div className="mb-6 flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-wrap items-center gap-3">
          <label className="inline-flex items-center gap-2 rounded-full border border-[color:var(--border)] px-4 py-2 text-sm">
            {desktopEnabled ? <Bell className="h-4 w-4 text-[color:var(--profit)]" /> : <BellOff className="h-4 w-4" />}
            <span>Desktop</span>
            <button
              type="button"
              role="switch"
              aria-checked={desktopEnabled}
              onClick={() => toggleDesktop(!desktopEnabled)}
              className={`relative h-6 w-11 rounded-full transition ${desktopEnabled ? 'bg-[color:var(--primary)]' : 'bg-[color:var(--secondary)]'}`}
            >
              <span className={`absolute top-0.5 h-5 w-5 rounded-full bg-white transition ${desktopEnabled ? 'left-5' : 'left-0.5'}`} />
            </button>
          </label>
          <label className="inline-flex items-center gap-2 rounded-full border border-[color:var(--border)] px-4 py-2 text-sm">
            <Vibrate className="h-4 w-4" />
            <span>Vibration</span>
            <button
              type="button"
              role="switch"
              aria-checked={vibrateEnabled}
              onClick={() => {
                const next = !vibrateEnabled;
                setVibrateEnabled(next);
                localStorage.setItem(VIBRATE_KEY, next ? '1' : '0');
                if (next) maybeVibrate();
              }}
              className={`relative h-6 w-11 rounded-full transition ${vibrateEnabled ? 'bg-[color:var(--primary)]' : 'bg-[color:var(--secondary)]'}`}
            >
              <span className={`absolute top-0.5 h-5 w-5 rounded-full bg-white transition ${vibrateEnabled ? 'left-5' : 'left-0.5'}`} />
            </button>
          </label>
          <button
            type="button"
            onClick={() => setShowArchived((v) => !v)}
            className="inline-flex items-center gap-2 rounded-full border border-[color:var(--border)] px-4 py-2 text-sm"
          >
            <Archive className="h-4 w-4" />
            {showArchived ? 'Show inbox' : 'Show archived'}
          </button>
        </div>
        <div className="flex items-center gap-3">
          <span className="text-sm font-mono text-[color:var(--muted-foreground)]">
            {unread} unread · {visible.length} shown
          </span>
          <button
            onClick={() => setConfirmMarkAll(true)}
            disabled={unread === 0}
            className="inline-flex items-center gap-1.5 border border-[color:var(--border)] px-3 py-2 text-xs font-mono text-[color:var(--muted-foreground)] hover:bg-[color:var(--secondary)] disabled:opacity-40"
          >
            <CheckCheck className="h-3.5 w-3.5" />
            Mark all read
          </button>
        </div>
      </div>

      {error && (
        <div className="mb-5 border border-[color:var(--loss)]/30 bg-[color:var(--loss)]/10 px-4 py-3 text-sm text-[color:var(--loss)]">
          {error}
        </div>
      )}

      {loading ? (
        <div className="grid min-h-32 place-items-center">
          <span className="h-10 w-10 animate-spin rounded-full border-2 border-[color:var(--border)] border-t-[color:var(--primary)]" />
        </div>
      ) : visible.length === 0 ? (
        <div className="grid min-h-40 place-items-center border border-dashed border-[color:var(--border)] bg-[color:var(--card)] text-center text-sm text-[color:var(--muted-foreground)]">
          <div>
            <Bell className="mx-auto mb-3 h-8 w-8" />
            {showArchived ? 'No archived alerts.' : 'No notifications yet.'}
          </div>
        </div>
      ) : (
        <div className="space-y-2">
          {visible.map((n) => {
            const Icon = severityIcon[n.severity] || Info;
            const m = meta[n.id] || {};
            return (
              <div
                key={n.id}
                className={`relative overflow-hidden rounded-2xl border ${severityStyles[n.severity]} ${n.read ? 'opacity-70' : ''}`}
                onTouchStart={(e) => {
                  startX.current = e.changedTouches[0]?.clientX || 0;
                }}
                onTouchEnd={(e) => {
                  const dx = (e.changedTouches[0]?.clientX || 0) - startX.current;
                  if (dx > 80) {
                    maybeVibrate();
                    deleteOne(n.id);
                  } else if (dx < -80) {
                    maybeVibrate();
                    patchMeta(n.id, { archived: true });
                  }
                }}
              >
                <div className="pointer-events-none absolute inset-y-0 left-0 flex w-16 items-center justify-center bg-[color:var(--loss)]/20 text-[color:var(--loss)]">
                  <Trash2 className="h-4 w-4" />
                </div>
                <div className="pointer-events-none absolute inset-y-0 right-0 flex w-16 items-center justify-center bg-[color:var(--primary)]/15 text-[color:var(--primary)]">
                  <Archive className="h-4 w-4" />
                </div>
                <div className="relative bg-[color:var(--card)] p-4">
                  <div className="flex items-start gap-3">
                    <Icon className="mt-0.5 h-4 w-4 shrink-0" />
                    <button type="button" className="min-w-0 flex-1 text-left" onClick={() => !n.read && markOneRead(n.id)}>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-medium text-[color:var(--foreground)]">{n.title}</span>
                        {m.pinned && <Pin className="h-3.5 w-3.5 text-[color:var(--primary)]" />}
                        {m.starred && <Star className="h-3.5 w-3.5 fill-amber-400 text-amber-400" />}
                        {!n.read && <span className="h-1.5 w-1.5 rounded-full bg-[color:var(--primary)]" />}
                      </div>
                      <p className="mt-1 text-sm text-[color:var(--muted-foreground)]">{n.body}</p>
                      <p className="mt-2 text-xs font-mono text-[color:var(--muted-foreground)]">
                        {formatWithTimezone(n.created_at, { dateStyle: 'medium', timeStyle: 'short' })}
                      </p>
                    </button>
                    <div className="flex shrink-0 flex-col gap-1">
                      <button type="button" className="rounded-lg p-2 hover:bg-[color:var(--secondary)]" onClick={() => patchMeta(n.id, { starred: !m.starred })} aria-label="Star">
                        <Star className={`h-4 w-4 ${m.starred ? 'fill-amber-400 text-amber-400' : ''}`} />
                      </button>
                      <button type="button" className="rounded-lg p-2 hover:bg-[color:var(--secondary)]" onClick={() => patchMeta(n.id, { pinned: !m.pinned })} aria-label="Pin">
                        <Pin className={`h-4 w-4 ${m.pinned ? 'text-[color:var(--primary)]' : ''}`} />
                      </button>
                      <button type="button" className="rounded-lg p-2 hover:bg-[color:var(--secondary)]" onClick={() => patchMeta(n.id, { archived: !m.archived })} aria-label="Archive">
                        <Archive className="h-4 w-4" />
                      </button>
                      <button type="button" className="rounded-lg p-2 text-[color:var(--loss)] hover:bg-[color:var(--loss)]/10" onClick={() => deleteOne(n.id)} aria-label="Delete">
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      <ConfirmDialog
        open={confirmMarkAll}
        title="Mark all notifications as read?"
        message={`This will mark all ${unread} unread notifications as read. Continue?`}
        confirmLabel="Mark all read"
        onConfirm={markAllRead}
        onCancel={() => setConfirmMarkAll(false)}
      />
    </div>
  );
}
