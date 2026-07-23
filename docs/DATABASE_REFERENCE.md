# Database Reference

> Authoritative source: `supabase/master_schema.sql` + `supabase/migrations/*.sql` + `docs/patches/*.sql`.
> The Lovable-generated `src/integrations/supabase/types.ts` describes a **different scaffold schema** that the app does not use; see `TECHNICAL_DEBT.md`.

## Tables — 15 live + 2 materialized views + 4 views

### Core directory

| # | Table | Purpose | Key columns |
|---|---|---|---|
| 1 | `categories` | Business taxonomy | `id`, `name`, `icon` (emoji), `is_active`, `updated_at` |
| 2 | `shops` | Central listing | `id`, `name`, `category_id` (deprecated), `phone`, `whatsapp`, `address`, `area`, `sub_area`, `description`, `keywords`, `opening_time`/`closing_time` (TEXT `HH:MM`), `is_open`, `is_active`, `is_verified`, `image_url`, `image_checked_at` (2026-06-29), `image_broken_at` (2026-06-29), `latitude`, `longitude`, `slug` (unique), `amenities text[]`, `created_at`, `updated_at` |
| 3 | `shop_categories` | M2M shops↔categories | `id`, `shop_id`, `category_id`; UNIQUE(`shop_id`, `category_id`); CASCADE on both FKs |
| 4 | `shop_engagement` | Tap events | `id`, `shop_id`, `event_type` (`call`/`whatsapp`/`maps`), `created_at` |
| 5 | `shop_requests` | Public submissions inbox | `id`, `name`, `phone`, `whatsapp`, address fields, `category_text`, `description`, `keywords`, opening/closing times, lat/lng, `maps_link`, `image_url`, `submitter_name`, `submitter_user_id` (added 2026-05-19), `admin_notes`, `status` (`pending`/`approved`/`rejected`), `amenities text[]`, timestamps |

### Sections (Entity Framework — Phase 4)

| # | Table | Purpose | Key columns |
|---|---|---|---|
| 16 | `schools` (2026-07-03) | Schools directory (first non-shop section on the Entity Framework) | `id`, `name`, `name_mr`, `school_type` CHECK(`primary`/`secondary`/`higher-secondary`/`college`/`other`), `medium` CHECK(`marathi`/`english`/`semi-english`/`other`), `area`, `sub_area`, `address`, `phone`, `email`, `website`, `description`, `image_url`, `latitude`, `longitude`, `is_active`, timestamps |

### Auth / ownership (added 2026-05-01 to 2026-05-03)

| # | Table | Purpose |
|---|---|---|
| 6 | `profiles` | Extended user profile — `id` (→`auth.users`), `full_name` (**repurposed 2026-06-27 as unique `@username`, one-time editable**), `email`, `locale` (added 2026-06-01), `phone` (mobile), `birth_date` (2026-06-27, age derived in UI), `gender` (2026-06-27, CHECK enum), `full_name_changed_at` (2026-06-27, set by trigger on first username change), `created_at` |
| 7 | `user_roles` | RBAC — `id`, `user_id`, `role` (`app_role` enum) |
| 8 | `shop_owners` | Direct admin-granted ownership — `id`, `shop_id`, `user_id` |
| 9 | `shop_claims` | User-initiated claim queue — `id`, `shop_id`, `user_id`, `status` CHECK(`pending`/`approved`/`rejected`), timestamps |
| 10 | `shop_bookmarks` | User saved shops (added 2026-05-03) — `id`, `user_id`, `shop_id`; UNIQUE; `created_at` |

### i18n (added 2026-06-01 to 2026-06-05)

| # | Table | Purpose |
|---|---|---|
| 11 | `shop_translations` | Per-shop Marathi translations — UNIQUE(`shop_id`, `locale`); fields mirror shop content |
| 12 | `category_translations` | Per-category Marathi names |
| 13 | `amenity_translations` | Amenity key → locale label (19 seeded keys × 2 locales) |
| 14 | `translation_cache` | Shared MyMemory translation cache — UNIQUE(`direction`, `source_text`), `hit_count`, `last_used_at` |

### Banners (added 2026-06-08 to 2026-06-13)

| # | Table | Purpose |
|---|---|---|
| 15 | `banners` | Ad banner system — `id`, `title`, `image_url`, `target_url`, `placement` (CHECK 8 values), `is_active`, `popup_delay_seconds`, `close_enable_seconds`, `start_date`, `end_date`, `view_count`, `click_count`, `sort_order`, timestamps |

**Banner placements (8):** `popup`, `homepage_inline`, `shops_inline`, `category_inline`, `shops_infeed`, `shop_detail_inline`, `home_bottom`, `saved_inline`.

## Views

| View | Purpose | Security |
|---|---|---|
| `shops_with_claim` | Shops + `is_claimed` flag | `security_invoker = on` (caller's RLS) |
| `profiles_public` | Safe `(id, full_name)` projection for anon reads | — |
| `shop_engagement_stats` | **Materialized view** — calls/WA/total per shop over last 30 days | Locked from public API; refreshed by `refresh_engagement_stats()` |
| `shops_list_public` (2026-07-15, m-Pulse #2) | Slim projection of `is_active` shops for initial Home/Shops render (drops description/keywords/lat/lng/etc.). Adds derived `is_claimed`. | `security_invoker = on`; SELECT granted to `anon`, `authenticated` |
| `shops_search_public` (2026-07-15, m-Pulse #2) | Search-only sidecar view (fetched lazily on search focus). Wide text columns used by Fuse.js. | `security_invoker = on`; SELECT granted to `anon`, `authenticated` |
| `category_shop_counts` (2026-07-15, m-Pulse #3) | **Materialized view** — `(category_id, shop_count)` for `is_active` shops. Refreshed by triggers on `shops` + `shop_categories`. | Not reachable via Data API; exposed only through `get_category_shop_counts()` RPC |

## Triggers

| Trigger | Table | When | Function |
|---|---|---|---|
| `shops_updated_at` | shops | BEFORE UPDATE | `set_updated_at()` |
| `categories_updated_at` | categories | BEFORE UPDATE | `set_updated_at()` |
| `set_shop_requests_updated_at` | shop_requests | BEFORE UPDATE | `set_updated_at()` |
| (set_updated_at) | profiles, shop_claims | BEFORE UPDATE | `set_updated_at()` |
| `trg_shop_slug` | shops | BEFORE INSERT/UPDATE | `set_shop_slug()` (auto-slug + collision suffix) |
| `shops_owner_column_guard` | shops | BEFORE UPDATE | Blocks non-admins from writing `is_verified`/`is_active`/`slug`/`category_id` |
| `trg_shop_claims_rate_limit` | shop_claims | BEFORE INSERT | Admins exempt; max 1 pending per (user,shop); 3 claims per (user,shop)/24h; 3 claims per user/1h |
| `trg_profiles_lock_username` | profiles | BEFORE UPDATE | `profiles_lock_username()` — stamps `full_name_changed_at` on first username change; raises `check_violation` on any subsequent change |
| `bus_stand_info_updated_at` | bus_stand_info | BEFORE UPDATE | `set_updated_at()` |


## Functions

| Function | Type | Purpose |
|---|---|---|
| `set_updated_at()` | trigger fn | `NEW.updated_at = now()` |
| `generate_shop_slug(name, exclude_id)` | PLPGSQL | URL-safe slug with collision counter |
| `set_shop_slug()` | trigger fn | Auto-fill `shops.slug` |
| `has_role(uid, role)` | SECURITY DEFINER | RLS helper |
| `is_admin()` | SECURITY DEFINER | No-arg admin check |
| `claim_first_admin()` | SECURITY DEFINER | One-shot bootstrap |
| `search_shops(q, lim)` | SECURITY INVOKER | `pg_trgm` typo-tolerant ranked search |
| `get_trending_shops(lim)` | SECURITY DEFINER | Reads materialized engagement view |
| `refresh_engagement_stats()` | SECURITY DEFINER | Admin-only MV refresh |
| `assign_shop_owner(shop_id, user_id)` | RPC | Admin grants ownership; anon EXECUTE revoked |
| `revoke_shop_owner(shop_id, user_id)` | RPC | Admin revokes ownership; anon EXECUTE revoked |
| `approve_shop_claim(claim_id)` | RPC | Approves + grants `shopkeeper` role |
| `reject_shop_claim(claim_id, reason?)` | RPC | Rejects |
| `shop_is_claimed(shop_id)` | RPC | Boolean: any approved claim? |
| `reorder_banners(ids[])` | RPC | Bulk sort_order update |
| `increment_banner_view(id)` / `increment_banner_click(id)` | SECURITY DEFINER RPC | Anon-safe counter increments |
| `username_available(text)` | SECURITY DEFINER (added 2026-06-27) | Case-insensitive availability check on `profiles.full_name`, excludes caller. EXECUTE granted to `authenticated` only; revoked from `anon` and `PUBLIC`. |
| `profiles_lock_username()` | trigger fn (added 2026-06-27) | Backs `trg_profiles_lock_username` (one-time username edit rule). |
| `get_shops_page(q, category_id, area, page_size, page)` | SECURITY INVOKER RPC (added 2026-07-15, m-Pulse #4) | Server-side paginated + filterable shops feed. ILIKE search over name/keywords/address/description (backed by trigram GIN indexes). Anon-safe (RLS enforced). Not yet consumed by client — see `TECHNICAL_DEBT.md`. |
| `get_category_shop_counts()` | SECURITY INVOKER RPC (added 2026-07-15, m-Pulse #3) | Read-only accessor for the `category_shop_counts` materialized view. |
| `refresh_category_shop_counts()` + `trg_refresh_category_shop_counts()` | Admin-only fn + trigger fn (added 2026-07-15) | Refreshes `category_shop_counts` on writes to `shops` or `shop_categories`. |
| `reprocess_shop_image(shop_id)` | Admin-only RPC (added 2026-07-15, m-Pulse #1 hook) | Marker RPC used by the future image-compression backfill tool. EXECUTE revoked from anon/public; re-granted to `authenticated` and gated internally by `has_role('admin')`. |


## RLS Policy Summary

| Table | SELECT | INSERT | UPDATE | DELETE |
|---|---|---|---|---|
| `categories` | Public | authenticated | authenticated | authenticated |
| `shops` | Public | authenticated | authenticated + owner-guard trigger | authenticated |
| `shop_categories` | Public | authenticated | — | authenticated |
| `shop_engagement` | authenticated | **Public (anon)** | — | — |
| `shop_requests` | authenticated + own submitter | Public (name + 10-digit phone required) | authenticated | authenticated |
| `shop_bookmarks` | self | self | — | self |
| `profiles` | self / admin / owner-context | (trigger on signup) | self | — |
| `profiles_public` (view) | Public | — | — | — |
| `user_roles` | via `has_role` | admin | admin | admin |
| `shop_owners` | admin | admin (via RPC) | — | admin (via RPC) |
| `shop_claims` | admin + own claimer | authenticated (rate-limited) | admin | admin |
| `shop_translations` | Public | admin | admin | admin |
| `category_translations` | Public | admin | admin | admin |
| `amenity_translations` | Public | admin | admin | admin |
| `translation_cache` | Public | Public | Public | admin |
| `banners` | Public | admin | admin | admin |
| `storage.objects` (`shop-images`) | Public | authenticated; anon if `name ILIKE 'request-%'` | authenticated | authenticated |

## Relationships (ER overview)

```
auth.users ── profiles ── shop_owners ── shops ── shop_categories ── categories
                ├── user_roles                       ├── shop_engagement
                ├── shop_claims ──→ shops            ├── shop_translations
                └── shop_bookmarks ──→ shops         └── category_translations
                                                      shop_requests (staging, no FK to shops)
                                                      banners (standalone)
                                                      amenity_translations (standalone)
                                                      translation_cache (standalone)
```

## Indexes (performance)

```
-- shops
idx_shops_is_active   (partial WHERE is_active=true)
idx_shops_area
idx_shops_category_id
idx_shops_created_at_desc
idx_shops_name_trgm       (GIN, pg_trgm)
idx_shops_keywords_trgm   (GIN)
idx_shops_address_trgm    (GIN)
shops_slug_unique         (UNIQUE)
idx_shops_image_broken_at (partial WHERE image_broken_at IS NOT NULL)  -- 2026-06-29
-- junction
idx_shop_categories_shop_id
idx_shop_categories_category_id
-- engagement
idx_engagement_created
idx_engagement_shop
idx_shop_engagement_shop_created
-- requests
idx_shop_requests_status (status, created_at DESC)
idx_shop_requests_submitter_user (partial NOT NULL)
-- bookmarks
idx_shop_bookmarks_user_created
-- claims
idx_shop_claims_user_created
-- cache
translation_cache_lookup_idx (direction, source_text)
```

## Enums

| Enum | Values | Note |
|---|---|---|
| `app_role` | `admin` (and `shopkeeper`/`user` stored as text from app code) | DB enum has only `admin` per `types.ts`; other values are app-level strings — see `TECHNICAL_DEBT.md` |

## Storage

| Bucket | Layout | Access |
|---|---|---|
| `shop-images` | `<slug>.webp` (shop), `banners/<uuid>.webp` (banners), `claims/<user_id>/<uuid>.webp` (claim proofs) | Public read; auth write; claim-proof INSERT locked to `(storage.foldername(name))[2] = auth.uid()` |
| `school-images` (2026-07-05) | `<slug>.webp` | Public read; admin-only write (via `has_role`) |
| `request-images` (2026-07-05) | `<uuid>.webp` | Public read; public INSERT (replaces the old `shop-images` `request-*` allowance) |
| `banner-images` | `<uuid>.webp` | Private; admin-only |

All runtime code writes/reads storage through `src/lib/storageNaming.ts` so a future bucket move is a one-file change. See patch `docs/patches/2026-07-05_bucket_split.sql`.

## Schema Evolution (cross-ref `CHANGELOG_AI.md`)

| Date | Migration / Patch | Highlights |
|---|---|---|
| 2026-04-09 | Master file consolidated | 5 core tables + RLS + slug trigger + seed categories |
| 2026-04-28 | Phase A | 13 indexes, 3 FKs, `pg_trgm` + `search_shops`, `shop_engagement_stats` MV + `get_trending_shops` |
| 2026-05-01 | Auth + roles | `app_role` enum, `user_roles`, `profiles`, `shop_owners`, `shop_claims`, RPCs |
| 2026-05-02 | DB hardening | Profile PII lockdown, `profiles_public` view, view security_invoker, anon EXECUTE revokes, shop_categories backfill |
| 2026-05-03 | Bookmarks + first-admin | `shop_bookmarks`, `claim_first_admin` RPC |
| 2026-05-19 | Request submitter | `shop_requests.submitter_user_id` + own-row SELECT policy |
| 2026-06-01 | i18n core | `profiles.locale`, `shop_translations`, `category_translations`, `amenity_translations` |
| 2026-06-02 | i18n seed | 19 amenity keys × 2 locales |
| 2026-06-05 | Translation cache | Shared MyMemory cache table |
| 2026-06-08 | Banners phase 2 | `banners` table + counter RPCs, 4 placements |
| 2026-06-12 | Banner reorder + realtime | `reorder_banners` RPC; `shops`+`shop_requests` realtime publication |
| 2026-06-13 | Banner placements | Expanded CHECK to 8 placement slots |
| 2026-06-27 | Bus timetable | `bus_timetable` table + Marathi backfill |
| 2026-06-27 | Bus stand info | `bus_stand_info` single-row table (phone, address, maps_url) |
| 2026-06-27 | Profile edit | `profiles.birth_date` / `gender` / `full_name_changed_at`; format CHECKs (NOT VALID); username case-insensitive unique index; `trg_profiles_lock_username` trigger; `username_available` RPC |
| 2026-06-28 | Realtime shop_owners | Adds `shop_owners` to `supabase_realtime` publication; sets `REPLICA IDENTITY FULL` so DELETE payloads include `user_id` for client filters |
| 2026-06-28 | Claim verification | `shop_claims.proof_image_path` + `shop_claims.proof_type` (NOT VALID CHECK); admin UPDATE policy on `shop_claims`; 3 storage policies on `storage.objects` scoped to `claims/<user_id>/...` prefix in the `shop-images` bucket (owner+admin SELECT, owner INSERT, admin DELETE) |
| 2026-06-29 | Image verification persistence | Adds `shops.image_checked_at` + `shops.image_broken_at` (idempotent); partial index `idx_shops_image_broken_at` for the No-image admin filter. No new RLS — covered by existing admin UPDATE policy on `shops`. |
| 2026-07-03 | Schools table | `public.schools` + 4 indexes, grants (anon SELECT, authenticated CRUD, service_role ALL), RLS (public read of active rows, admin-only writes via `has_role`), `set_updated_at` trigger. Backs the `/schools` public page and admin `SchoolsTab`. |
| 2026-07-05 | Storage bucket split | Adds `school-images` (admin-only write) + `request-images` (public write). Both public read. Bucket rows created via Storage API; RLS block ships in the patch. `shop-images` retains shops + banners + `claims/…` proofs. |
| 2026-07-05 | Security hardening fix | (a) URL scheme CHECK on `shop_requests.maps_link` + `banners.target_url` (rejects non-`http(s)://`). (b) Column-level UPDATE lock on `translation_cache` — anon/authenticated can only bump `hit_count` + `last_used_at`. (c) `shop_engagement_rate_limit_check` trigger — anon capped at 20 events/(shop, event_type)/min. (d) `shop_requests_rate_limit_check` trigger — anon capped at 10 public submissions/hour. (e) REVOKE PUBLIC+anon EXECUTE on `approve_shop_claim`, `reject_shop_claim`, `assign_shop_owner`, `revoke_shop_owner`, `reorder_banners`, `refresh_engagement_stats`; re-GRANT to `authenticated` only. |
| 2026-07-15 | m-Pulse DB optimizations | Trigram GIN on `shops.description`; slim `shops_list_public` + `shops_search_public` views (security_invoker); materialized `category_shop_counts` refreshed by triggers on `shops`/`shop_categories`; `get_shops_page(...)` server-side paginated RPC; `get_category_shop_counts()` accessor RPC; admin-only `reprocess_shop_image(shop_id)` marker RPC. Idempotent; rollback block documented at the top of the patch. |

Total: **38 migration files** + **21 patch files**.

> **Engagement event-type drift (2026-07-08):** `src/lib/engagement.ts > logShopEngagement()` writes `event_type: 'directions'` for map-open events; historical docs list `'call' | 'whatsapp' | 'maps'`. Both spellings are accepted by RLS (no CHECK). Analytics readers should tolerate both until a canonical spelling is chosen and backfilled.


---

## `schools` (added 2026-07-03)

First public section built on the Entity Framework. Public list at `/schools` reads `is_active = true` rows via `src/lib/repos/schoolsRepo.ts`; admin CRUD via `SchoolsTab` + `SchoolModal` under `/admin/sections/schools`.

| Column | Type | Notes |
| --- | --- | --- |
| id | uuid pk | `gen_random_uuid()` |
| name / name_mr | text | Marathi mirror optional |
| school_type | text | CHECK: `primary`/`secondary`/`higher-secondary`/`college`/`other` (default `other`) |
| medium | text | CHECK: `marathi`/`english`/`semi-english`/`other` (nullable) |
| area / sub_area / address | text | locality fields (mirror `shops`) |
| phone / email / website | text | contact |
| description | text | free text |
| image_url | text | `school-images/<slug>.webp` |
| latitude / longitude | numeric | map pin |
| is_active | bool | default true; public visibility gate |
| created_at / updated_at | timestamptz | `set_updated_at` trigger |

Indexes: `schools_active_idx`, `schools_created_at_idx`, `schools_type_idx`, `schools_area_idx`.
Patch script: `docs/patches/2026-07-03_schools.sql` (idempotent).


---

## `bus_timetable` (added 2026-06-27)

Admin-editable list of daily bus departures from the Muktainagar bus stand. Public read is limited to `is_active = true`. Writes are restricted to admins via `has_role(auth.uid(), 'admin')`.

| Column | Type | Notes |
| --- | --- | --- |
| id | uuid pk | `gen_random_uuid()` |
| destination | text | required |
| destination_mr | text | Marathi mirror (optional) |
| departure_times | text[] | HH:MM 24-hour values |
| notes | text | optional |
| sort_order | int | default 0 |
| is_active | bool | default true; public visibility flag |
| created_at / updated_at | timestamptz | `set_updated_at` trigger |

Index: `idx_bus_timetable_active_sort` on (is_active, sort_order, destination).
Patch script: `docs/patches/2026-06-27_bus_timetable.sql` (idempotent, safe to re-run).

---

## `bus_stand_info` (added 2026-06-27)

Admin-editable single-row table (`id=1` enforced by CHECK) holding the Muktainagar bus stand's contact + location. Public SELECT (used by `/bus-timetable` for call + Maps buttons); INSERT/UPDATE restricted to admins via `has_role(auth.uid(),'admin')`.

| Column | Type | Notes |
| --- | --- | --- |
| id | int pk | always `1` (CHECK `bus_stand_info_single_row`) |
| phone | text | click-to-call source |
| address | text | shown on the page |
| maps_url | text | Google Maps deep link |
| notes | text | optional |
| updated_at | timestamptz | `bus_stand_info_updated_at` trigger |

Patch scripts: `2026-06-27_bus_stand_contact.sql` (table + RLS + seed) and `2026-06-27_bus_stand_location.sql` (adds `address` + `maps_url`, COALESCE-seeds defaults).

