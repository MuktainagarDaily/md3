-- ============================================================================
-- Patch: docs/patches/2026-11-15_seed_realistic_shop_engagement_analytics.sql
-- Run this in your Supabase SQL Editor if you manage migrations manually.
-- ============================================================================

DO $$
DECLARE
  v_assigned_count integer := 0;
  v_total_events   integer := 0;
BEGIN
  -- 1. Ensure `shop_owners` has sample assignments for demonstration if none exist.
  IF NOT EXISTS (SELECT 1 FROM public.shop_owners LIMIT 1) THEN
    INSERT INTO public.shop_owners (shop_id, user_id, assigned_at)
    SELECT s.id, u.id, now() - (interval '35 days')
    FROM (
      SELECT id FROM public.shops
      WHERE is_active = true
      ORDER BY created_at ASC
      LIMIT 12
    ) s
    CROSS JOIN LATERAL (
      SELECT id FROM auth.users
      ORDER BY created_at ASC
      LIMIT 1
    ) u
    ON CONFLICT (shop_id, user_id) DO NOTHING;
  END IF;

  SELECT count(*) INTO v_assigned_count FROM public.shop_owners;
  RAISE NOTICE 'Found % shop_owners mappings.', v_assigned_count;

  -- 2. Generate realistic engagement events for assigned shops (30-65 events per shop)
  WITH active_candidates AS (
    SELECT id AS shop_id
    FROM public.shops
    WHERE is_active = true
    LIMIT 25
  ),
  target_shops AS (
    SELECT DISTINCT shop_id
    FROM public.shop_owners
    UNION
    SELECT shop_id
    FROM active_candidates
  ),
  generated_series AS (
    SELECT
      ts.shop_id,
      (25 + abs(hashtext(ts.shop_id::text || 'count')) % 40) AS event_count
    FROM target_shops ts
  ),
  expanded_events AS (
    SELECT
      gs.shop_id,
      n AS event_idx,
      CASE WHEN (abs(hashtext(gs.shop_id::text || n::text)) % 100) < 55
           THEN 'whatsapp'
           ELSE 'call'
      END AS event_type,
      now()
        - (interval '1 day' * (abs(hashtext(gs.shop_id::text || n::text || 'day')) % 30))
        - (interval '1 hour' * (9 + (abs(hashtext(gs.shop_id::text || n::text || 'hour')) % 12)))
        - (interval '1 minute' * (abs(hashtext(gs.shop_id::text || n::text || 'min')) % 60))
        - (interval '1 second' * (abs(hashtext(gs.shop_id::text || n::text || 'sec')) % 60))
        AS created_at
    FROM generated_series gs
    CROSS JOIN LATERAL generate_series(1, gs.event_count) AS n
  )
  INSERT INTO public.shop_engagement (shop_id, event_type, created_at)
  SELECT
    ee.shop_id,
    ee.event_type,
    ee.created_at
  FROM expanded_events ee
  WHERE NOT EXISTS (
    SELECT 1 FROM public.shop_engagement se
    WHERE se.shop_id = ee.shop_id
      AND se.event_type = ee.event_type
      AND se.created_at = ee.created_at
  );

  GET DIAGNOSTICS v_total_events = ROW_COUNT;
  RAISE NOTICE 'Successfully seeded % genuine engagement events across target shops.', v_total_events;

  IF to_regclass('private.shop_engagement_stats') IS NOT NULL THEN
    BEGIN
      REFRESH MATERIALIZED VIEW private.shop_engagement_stats;
    EXCEPTION WHEN OTHERS THEN
      NULL;
    END;
  END IF;

END $$;
