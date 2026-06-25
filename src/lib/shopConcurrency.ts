/**
 * Concurrency / conflict handling for shop edits.
 *
 * Two writers can touch a `shops` row at any time:
 *   • An admin via AdminDashboard → ShopModal (moderation edits: is_active,
 *     is_verified, categories, plus all content fields).
 *   • The shop owner via /my-shop → ShopEditor (owner-editable content fields
 *     only — owners cannot flip moderation flags).
 *
 * PRECEDENCE RULES (single source of truth):
 *
 *   1. ADMIN-ONLY FIELDS (never touched by owners):
 *        is_active, is_verified, slug, category_id, shop_categories[]
 *      Owners cannot send these on the wire. The MyShop editor form has no
 *      inputs for them and `OWNER_EDITABLE_FIELDS` whitelists exactly what
 *      the owner save() may write.
 *
 *   2. OWNER-EDITABLE FIELDS (overlap between admin & owner):
 *        name, description, address, area, sub_area, phone, whatsapp,
 *        opening_time, closing_time, is_open, image_url, amenities,
 *        latitude, longitude, keywords
 *      Both sides may write these. Last-writer-wins is unsafe because a
 *      shop owner could blindly overwrite an admin's moderation cleanup
 *      (or vice versa). To prevent silent overwrites we use optimistic
 *      concurrency via the row's `updated_at` timestamp:
 *
 *        UPDATE ... WHERE id = $1 AND updated_at = $2  RETURNING *
 *
 *      If the row was modified after the writer last read it, the WHERE
 *      clause matches zero rows, the writer gets a CONFLICT result, and
 *      the UI is responsible for showing the latest server values and
 *      asking the human to re-confirm.
 *
 *   3. OPEN/CLOSED TOGGLE (`is_open`) is also concurrency-checked so the
 *      owner's quick toggle can't silently revert an admin closure.
 */

import { supabase } from '@/integrations/supabase/client';

export const OWNER_EDITABLE_FIELDS = [
  'name',
  'description',
  'address',
  'area',
  'sub_area',
  'phone',
  'whatsapp',
  'opening_time',
  'closing_time',
  'is_open',
  'image_url',
] as const;

export type OwnerEditableField = (typeof OWNER_EDITABLE_FIELDS)[number];

export type ShopUpdateResult =
  | { ok: true; row: any }
  | { ok: false; conflict: true; latest: any }
  | { ok: false; conflict: false; error: string };

/**
 * Update a shop row with optimistic concurrency control.
 *
 * @param shopId        Row id to update.
 * @param baselineAt    The `updated_at` the writer last saw. Required.
 * @param patch         Column → new value map.
 */
export async function updateShopWithConcurrency(
  shopId: string,
  baselineAt: string | null | undefined,
  patch: Record<string, any>,
): Promise<ShopUpdateResult> {
  if (!baselineAt) {
    // No baseline = caller didn't load the row first. Fall back to a safe
    // refresh-then-conflict to make the caller re-read before writing.
    const { data: latest } = await supabase.from('shops').select('*').eq('id', shopId).maybeSingle();
    return { ok: false, conflict: true, latest };
  }
  const { data, error } = await supabase
    .from('shops')
    .update(patch)
    .eq('id', shopId)
    .eq('updated_at', baselineAt)
    .select('*')
    .maybeSingle();

  if (error) return { ok: false, conflict: false, error: error.message };
  if (!data) {
    // Zero rows matched → someone else wrote since baselineAt. Fetch latest
    // so the UI can show what changed and let the user re-apply.
    const { data: latest } = await supabase.from('shops').select('*').eq('id', shopId).maybeSingle();
    return { ok: false, conflict: true, latest };
  }
  return { ok: true, row: data };
}

/** Strip any keys the owner is not allowed to write (defence in depth). */
export function pickOwnerEditable<T extends Record<string, any>>(patch: T): Partial<T> {
  const out: Partial<T> = {};
  for (const k of OWNER_EDITABLE_FIELDS) {
    if (k in patch) (out as any)[k] = patch[k];
  }
  return out;
}
