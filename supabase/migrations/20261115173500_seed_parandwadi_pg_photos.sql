-- ============================================================================
-- Migration: 20261115173500_seed_parandwadi_pg_photos.sql
-- Description:
--   Seeds high-resolution external photo sets and cover images for
--   Parandwadi PGs and Hostels (Gurukrupa Boys Hostel & Saikrupa Girls PG)
--   in public.shops.
-- ============================================================================

-- 1. Gurukrupa Executive Boys PG & Hostel
UPDATE public.shops
SET 
  image_url = 'https://images.unsplash.com/photo-1555854877-bab0e564b8d5?w=1200&auto=format&fit=crop&q=80',
  photos = ARRAY[
    'https://images.unsplash.com/photo-1555854877-bab0e564b8d5?w=1200&auto=format&fit=crop&q=80',
    'https://images.unsplash.com/photo-1595526114035-0d45ed16cfbf?w=1200&auto=format&fit=crop&q=80',
    'https://images.unsplash.com/photo-1522771739844-6a9f6d5f14af?w=1200&auto=format&fit=crop&q=80',
    'https://images.unsplash.com/photo-1586023492125-27b2c045efd7?w=1200&auto=format&fit=crop&q=80',
    '/images/demo/gurukrupa-executive-pg.jpg'
  ]
WHERE id = 'd1111111-1111-4111-8111-111111111111' 
   OR slug = 'gurukrupa-boys-hostel-parandwadi';

-- 2. Saikrupa Deluxe Girls PG & Residence
UPDATE public.shops
SET 
  image_url = 'https://images.unsplash.com/photo-1505693416388-ac5ce068fe85?w=1200&auto=format&fit=crop&q=80',
  photos = ARRAY[
    'https://images.unsplash.com/photo-1505693416388-ac5ce068fe85?w=1200&auto=format&fit=crop&q=80',
    'https://images.unsplash.com/photo-1513694203232-719a280e022f?w=1200&auto=format&fit=crop&q=80',
    'https://images.unsplash.com/photo-1598928506311-c55ded91a20c?w=1200&auto=format&fit=crop&q=80',
    'https://images.unsplash.com/photo-1522771739844-6a9f6d5f14af?w=1200&auto=format&fit=crop&q=80',
    '/images/demo/matoshree-girls-pg.jpg'
  ]
WHERE id = 'd2222222-2222-4222-8222-222222222222' 
   OR slug = 'saikrupa-girls-pg-parandwadi';
