-- ============================================================================
-- Patch: 2026-12-01 — Update all 110 Parandwadi shop WhatsApp numbers
-- Target WhatsApp: 9373065746
-- Scope:
--   All rows in public.shops belonging to Parandwadi village
--   (geo_villages.slug = 'parandwadi', id = 'eea5f1fb-04a7-4f53-b3a4-497a781324b3').
-- Safe & Idempotent:
--   Re-running updates 0 rows once all 110 shops match '9373065746'.
-- ============================================================================

BEGIN;

DO $$
DECLARE
  v_parandwadi_id UUID;
  v_total_shops   INTEGER := 0;
  v_updated_count INTEGER := 0;
BEGIN
  SELECT id
    INTO v_parandwadi_id
  FROM public.geo_villages
  WHERE slug = 'parandwadi'
  LIMIT 1;

  IF v_parandwadi_id IS NULL THEN
    v_parandwadi_id := 'eea5f1fb-04a7-4f53-b3a4-497a781324b3'::uuid;
  END IF;

  SELECT count(*)
    INTO v_total_shops
  FROM public.shops
  WHERE village_id = v_parandwadi_id;

  UPDATE public.shops
  SET
    whatsapp   = '9373065746',
    updated_at = now()
  WHERE village_id = v_parandwadi_id
    AND whatsapp IS DISTINCT FROM '9373065746';

  GET DIAGNOSTICS v_updated_count = ROW_COUNT;

  RAISE NOTICE 'Parandwadi village_id=% | total shops=% | whatsapp updated rows=%',
    v_parandwadi_id, v_total_shops, v_updated_count;
END $$;

COMMIT;

-- Verification query (run manually in Supabase SQL Editor after COMMIT):
-- SELECT count(*) AS total_parandwadi_shops,
--        count(*) FILTER (WHERE whatsapp = '9373065746') AS matched_whatsapp
-- FROM public.shops
-- WHERE village_id = 'eea5f1fb-04a7-4f53-b3a4-497a781324b3';
