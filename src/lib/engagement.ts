import { supabase } from '@/integrations/supabase/client';

/**
 * Fire-and-forget engagement log used by ShopCard / ShopDetail / compact cards.
 * Never blocks the user action and never throws — analytics under-count
 * was caused by some surfaces (cards) skipping the call entirely.
 */
export async function logShopEngagement(
  shopId: string,
  eventType: 'call' | 'whatsapp' | 'directions',
) {
  try {
    await supabase.from('shop_engagement').insert({ shop_id: shopId, event_type: eventType });
  } catch {
    // non-blocking
  }
}

/**
 * Heuristic: coarse pointer + no hover usually = phone/tablet that can dial.
 * Desktop browsers fire tel: but nothing visible happens, so we surface a toast
 * with the number instead of leaving the user staring at a dead click.
 */
export function canDialTel(): boolean {
  if (typeof window === 'undefined' || !window.matchMedia) return true;
  return window.matchMedia('(pointer: coarse)').matches;
}
