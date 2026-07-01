/**
 * Generic optimistic-concurrency update — Phase 1 (Forge #9).
 *
 * Widens the pattern from `shopConcurrency.ts` (shops-only) so any table
 * with an `updated_at` timestamp can get the same "reject silent overwrite"
 * guarantee. Consumers get the same three-branch result shape
 * ({ ok, conflict, latest, error }) that MyShop / ShopModal already expect.
 *
 * Sentinel: purely additive. `updateShopWithConcurrency` still delegates to
 * this generic (see shopConcurrency.ts) — behaviour is byte-for-byte the
 * same for shops. New callers (categories, banners, bus timetable) can now
 * opt-in without duplicating the SQL pattern.
 */
import { supabase } from '@/integrations/supabase/client';

export type ConcurrencyResult<Row> =
  | { ok: true; row: Row }
  | { ok: false; conflict: true; latest: Row | null }
  | { ok: false; conflict: false; error: string };

export interface ConcurrencyOptions {
  /** Column that stores the baseline timestamp. Default: `'updated_at'`. */
  baselineColumn?: string;
  /** Columns to return. Default: `'*'`. */
  select?: string;
}

/**
 * Update `table` where `id = rowId AND {baselineColumn} = baselineAt`.
 * Zero rows matched → treat as conflict and refetch the current row so the
 * UI can show the human what changed.
 *
 * @param table       Table name (public schema).
 * @param rowId       Primary key value.
 * @param baselineAt  The timestamp the writer last read. Required — without
 *                    it we short-circuit into a conflict result to force the
 *                    caller to re-read before writing.
 * @param patch       Column → new value map.
 */
export async function updateWithConcurrency<Row = any>(
  table: string,
  rowId: string,
  baselineAt: string | null | undefined,
  patch: Record<string, any>,
  opts: ConcurrencyOptions = {},
): Promise<ConcurrencyResult<Row>> {
  const baselineColumn = opts.baselineColumn ?? 'updated_at';
  const select = opts.select ?? '*';

  const client = supabase as any; // dynamic table name — bypass typed builder.

  if (!baselineAt) {
    const { data: latest } = await client.from(table).select(select).eq('id', rowId).maybeSingle();
    return { ok: false, conflict: true, latest: (latest ?? null) as Row | null };
  }

  const { data, error } = await client
    .from(table)
    .update(patch)
    .eq('id', rowId)
    .eq(baselineColumn, baselineAt)
    .select(select)
    .maybeSingle();

  if (error) return { ok: false, conflict: false, error: error.message };
  if (!data) {
    const { data: latest } = await client.from(table).select(select).eq('id', rowId).maybeSingle();
    return { ok: false, conflict: true, latest: (latest ?? null) as Row | null };
  }
  return { ok: true, row: data as Row };
}
