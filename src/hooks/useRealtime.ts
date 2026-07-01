/**
 * useRealtimeRow / useRealtimeChannel — Phase 1 (Forge #8).
 *
 * MyShop.tsx wires three near-identical `supabase.channel(...).on('postgres_changes', ...)`
 * subscriptions. These hooks factor that pattern out so future consumers
 * (banners, requests, claims, etc.) can subscribe without repeating the
 * channel-lifecycle boilerplate.
 *
 * Sentinel notes:
 *   • MyShop's ownership-revoke toast relies on `shop_owners` REPLICA
 *     IDENTITY FULL. This hook only manages channel lifecycle — payload
 *     shape is unchanged, so the toast + invalidateQueries logic stays
 *     one-for-one with the previous inline implementation.
 *   • Channel name includes `Date.now()` to prevent duplicate handlers
 *     when React 18 StrictMode double-mounts an effect.
 */
import { useEffect } from 'react';
import { supabase } from '@/integrations/supabase/client';
import type { RealtimeChannel, RealtimePostgresChangesPayload } from '@supabase/supabase-js';

type PgEvent = 'INSERT' | 'UPDATE' | 'DELETE' | '*';

export interface RealtimeRowConfig<T extends Record<string, any> = Record<string, any>> {
  /** Human-readable channel name prefix. `Date.now()` gets appended. */
  channelName: string;
  /** Table in the public schema (e.g. `shops`). */
  table: string;
  /** Optional PostgREST-style filter (e.g. `id=eq.${id}`). */
  filter?: string;
  /** Which change events to listen for. Default: `'*'`. */
  event?: PgEvent;
  /** Change handler. Receives the raw Supabase payload. */
  onChange: (payload: RealtimePostgresChangesPayload<T>) => void;
  /** When false, the hook does not subscribe (e.g. waiting for auth). */
  enabled?: boolean;
  /** Optional schema override. Default: `'public'`. */
  schema?: string;
}

/**
 * Subscribe to postgres_changes on a single (event, table, filter) combo.
 * Torn down cleanly on dep change / unmount.
 */
export function useRealtimeRow<T extends Record<string, any> = Record<string, any>>(
  config: RealtimeRowConfig<T>,
  deps: React.DependencyList = [],
) {
  const { channelName, table, filter, event = '*', onChange, enabled = true, schema = 'public' } = config;

  useEffect(() => {
    if (!enabled) return;
    const channel: RealtimeChannel = supabase
      .channel(`${channelName}-${Date.now()}`)
      .on(
        'postgres_changes' as any,
        { event, schema, table, ...(filter ? { filter } : {}) },
        (payload: any) => onChange(payload as RealtimePostgresChangesPayload<T>),
      )
      .subscribe();
    return () => { supabase.removeChannel(channel); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [enabled, channelName, table, filter, event, schema, ...deps]);
}

export interface RealtimeSubscription<T extends Record<string, any> = Record<string, any>> {
  table: string;
  filter?: string;
  event?: PgEvent;
  schema?: string;
  onChange: (payload: RealtimePostgresChangesPayload<T>) => void;
}

/**
 * Multiplex several postgres_changes subscriptions onto ONE channel.
 * Useful when a page needs to react to changes across multiple tables
 * with a shared identity (e.g. `my-ownership-${user.id}` listening on
 * both INSERT and DELETE of `shop_owners`).
 */
export function useRealtimeChannel(
  channelName: string,
  subscriptions: RealtimeSubscription[],
  opts: { enabled?: boolean } = {},
  deps: React.DependencyList = [],
) {
  const { enabled = true } = opts;
  useEffect(() => {
    if (!enabled || subscriptions.length === 0) return;
    let channel: RealtimeChannel = supabase.channel(`${channelName}-${Date.now()}`);
    for (const sub of subscriptions) {
      const { table, filter, event = '*', schema = 'public', onChange } = sub;
      channel = channel.on(
        'postgres_changes' as any,
        { event, schema, table, ...(filter ? { filter } : {}) },
        (payload: any) => onChange(payload),
      );
    }
    channel.subscribe();
    return () => { supabase.removeChannel(channel); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [enabled, channelName, ...deps]);
}
