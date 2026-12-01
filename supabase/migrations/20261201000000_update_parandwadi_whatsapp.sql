-- ============================================================================
-- Migration: 20261201000000_update_parandwadi_whatsapp.sql
-- Purpose:
--   Set WhatsApp number to '9373065746' across all 110 Parandwadi shops
--   (geo_villages.slug = 'parandwadi', id = 'eea5f1fb-04a7-4f53-b3a4-497a781324b3').
-- ============================================================================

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
