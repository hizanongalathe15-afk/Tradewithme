import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import api from './api';
import { getToken } from './auth';
import type { Notification } from './types';

interface NotificationContextValue {
  unreadCount: number;
  refresh: () => void;
}

const NotificationContext = createContext<NotificationContextValue>({
  unreadCount: 0,
  refresh: () => {},
});

const SEEN_KEY = 'tradelogger:seen-notifications';
const POLL_INTERVAL = 30_000;

function loadSeenIds(): Set<string> {
  try {
    const raw = sessionStorage.getItem(SEEN_KEY);
    return new Set(raw ? JSON.parse(raw) : []);
  } catch {
    return new Set();
  }
}

function saveSeenIds(ids: Set<string>) {
  try {
    sessionStorage.setItem(SEEN_KEY, JSON.stringify([...ids]));
  } catch {
  }
}

export function NotificationProvider({ children }: { children: ReactNode }) {
  const [unreadCount, setUnreadCount] = useState(0);
  const seenIds = useRef(loadSeenIds());

  const poll = async () => {
    if (!getToken()) return;

    try {
      const { notifications, unreadCount: realUnreadCount } = await api.notifications(50);
      const unread = notifications.filter((n) => !n.read);
      // The server counts every unread notification. The list itself is
      // limited for performance, so it cannot be used as the source of truth.
      setUnreadCount(realUnreadCount);

      if ('Notification' in window && Notification.permission === 'granted' && localStorage.getItem('tradelogger:desktop-notifications') !== '0') {
        const newUnread = unread.filter((n) => !seenIds.current.has(n.id));
        newUnread.forEach((n) => {
          seenIds.current.add(n.id);
          saveSeenIds(seenIds.current);
          new Notification(n.title, {
            body: n.body,
            icon: '/favicons/favicon-32x32.png',
            tag: n.type,
          });
          if (localStorage.getItem('tradelogger:notify-vibration') !== '0' && typeof navigator !== 'undefined' && 'vibrate' in navigator) {
            navigator.vibrate?.(35);
          }
        });
      }
    } catch {
    }
  };

  useEffect(() => {
    poll();
    const id = setInterval(poll, POLL_INTERVAL);
    return () => clearInterval(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <NotificationContext.Provider value={{ unreadCount, refresh: poll }}>
      {children}
    </NotificationContext.Provider>
  );
}

export function useNotifications() {
  return useContext(NotificationContext);
}
