import { supabase } from './supabaseClient';
import type { Notification } from './types';

/**
 * Subscribe to new rows in a table via Supabase Realtime.
 * Returns an unsubscribe function.
 */
export function subscribeToInserts<T>(
  table: 'notifications' | 'deals' | 'mt5_connections',
  filter?: Record<string, string>,
  onInsert?: (row: T) => void,
  onUpdate?: (row: T) => void
): () => void {
  if (!supabase) return () => {};
  const client = supabase;
  const channel = client
    .channel(`tl-${table}-${Math.random().toString(36).slice(2)}`)
    .on(
      'postgres_changes',
      { event: 'INSERT', schema: 'public', table, ...(filter || {}) },
      (payload) => onInsert?.(payload.new as T)
    )
    .on(
      'postgres_changes',
      { event: 'UPDATE', schema: 'public', table, ...(filter || {}) },
      (payload) => onUpdate?.(payload.new as T)
    )
    .subscribe();

  return () => {
    client.removeChannel(channel);
  };
}

export function subscribeToNotifications(onInsert: (n: Notification) => void): () => void {
  if (!supabase) return () => {};
  const client = supabase;
  // subscribe broadly; the insert handler can filter by user_id if needed
  const channel = client
    .channel(`tl-notif-${Math.random().toString(36).slice(2)}`)
    .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'notifications' }, (payload) => {
      const row = payload.new as Notification;
      onInsert(row);
    })
    .subscribe();
  return () => {
    client.removeChannel(channel);
  };
}

