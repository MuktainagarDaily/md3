# Technical Debt

> For each entry: *what it is · where · why it's debt · prior cleanup attempts (if known)*.

## Duplicate / Conflicting Logic

### Two Supabase type files
- **What:** `src/integrations/supabase/types.ts` (Lovable-generated, full typed) vs `src/integrations/supabase/external-types.ts` (permissive `Record<string, AnyTable>`).
- **Where:** `src/integrations/supabase/client.ts` imports `external-types.ts`; `types.ts` is unused by the app.
- **Why it's debt:** `types.ts` describes a *different* scaffold schema (products, brands, testimonials, festival_themes, services, offers, gallery_images, enquiries, social_links, promo_videos, site_settings) — none of these tables are referenced anywhere in `src/`. A new contributor reading `types.ts` will assume those tables exist in the connected DB and waste hours.
- **Prior attempts:** Created `external-types.ts` during the external-Supabase-connection turn (per chat history) as a temporary loose type to make the legacy code compile without matching the Lovable-generated types.
- **Recommendation:** Either regenerate `types.ts` against the real `fhlaqgzensagjangkpop` project schema and delete `external-types.ts`, or delete `types.ts` outright. Don't leave both.

### Two role models
- **What:** TS union `AppRole = 'admin' | 'shopkeeper' | 'user'` in `src/hooks/useAuth.tsx` vs DB `app_role` enum that contains only `"admin"` (per `types.ts`).
- **Where:** `useAuth.tsx`, `user_roles` table.
- **Why it's debt:** `shopkeeper` and `user` values are stored as text but typed as part of an enum. If the DB enum is the canonical one with only `admin`, then `shopkeeper`/`user` rows are inserted as text values that don't validate against the enum.
- **Recommendation:** Confirm via SQL editor whether the DB enum actually has 3 values (master_schema.sql says it does; `types.ts` says it doesn't — `types.ts` is suspect). Add a migration to ensure the enum matches the code.

### `shops.is_open` boolean vs computed open/closed
- **What:** Column kept as quick-toggle in MyShop UI; actual open/closed status computed from `opening_time`/`closing_time` text via `isShopUtils.ts > isShopOpen()`.
- **Why it's debt:** Two sources of truth for "is this shop currently open". When they disagree the UI is confusing.
- **Status:** Marked legacy in master_schema comment.

## Legacy Code

### `shops.category_id` column
- **What:** Single-category FK on `shops`, kept "for backward compat".
- **Where:** master_schema.sql, mem/features/roles-and-ownership.md.
- **Why it's debt:** All app code uses `shop_categories` junction. Column is unused but still indexed (`idx_shops_category_id`).
- **Prior attempts:** Migration `2026-05-02` backfilled `shop_categories` from `shops.category_id` and marked the column DEPRECATED in the schema comment.
- **Recommendation:** Drop the column after verifying nothing reads it (note: `CategoryRedirect` and admin code may still reference it — audit before dropping).

### `/admin/login` route
- **What:** Thin shim that immediately `<Navigate to="/auth" replace />`.
- **Why it's debt:** Extra lazy chunk + bundle for a 1-line component.
- **Recommendation:** Either remove (will break old bookmarks) or replace the route registration with a direct `<Navigate>` element so no chunk is created.

### `claim_first_admin` RPC
- **What:** One-shot bootstrap RPC — never called from `src/` (per grep).
- **Why it's debt:** Either it has been used and is now permanently dead, or the path to call it isn't documented anywhere user-facing.
- **Recommendation:** Confirm via SQL whether any admin has already been claimed; if so, document as historical or revoke.

## Refactor Opportunities

### Unused server RPCs
- **`search_shops`**: full pg_trgm + indexed implementation; client uses Fuse.js instead. Trigger to switch: when shop count exceeds the comfortable client-paginate threshold (~few hundred).
- **`get_trending_shops`**: backed by `shop_engagement_stats` materialized view; could power a "Trending" section on Home with zero new infra.
- **`refresh_engagement_stats`**: no UI surface — only callable from SQL editor. Either add an admin button or schedule via Supabase cron.

### Fetch-and-merge for owner/claim joins
- **What:** Current code fetches `shop_owners` / `shop_claims` and `profiles` separately, then merges client-side.
- **Why:** Documented in `mem/features/roles-and-ownership.md` as a known simplification opportunity — the FKs to `public.profiles` exist (added 2026-05-02), so PostgREST native embeds would work.
- **Recommendation:** Convert the InboxTab queries to embedded selects (`profiles(full_name, phone)`) and remove the merge.

### Translation pipeline edge cases
- **What:** `MarathiBackfillModal` translates field-by-field synchronously per row; on a directory with hundreds of shops this is slow.
- **Recommendation:** Batch via a Supabase edge function (would also keep the MyMemory key off-client if a paid tier is introduced).

### Banner "fallback chain" duplication
- **What:** Multiple `BannerSlot` consumers hardcode the same fallback (`fallback="homepage_inline"`).
- **Recommendation:** Move the fallback map into `useBannersForPlacement` so each placement has a single source-of-truth fallback.

## Risk Areas

### Single bucket for shops + banners + requests
- **What:** All images live in `shop-images` bucket, distinguished only by path prefix (`/`, `banners/`, `request-`).
- **Risk:** Storage policies depend on filename prefix matching (`ILIKE 'request-%'`). A code path that writes a non-prefixed request image silently bypasses moderation; a code path that writes `request-` for a non-request file pollutes the namespace.
- **Recommendation:** Split into `shop-images`, `banner-images`, `request-images` buckets with policy per bucket.

### `MasterImport` boolean/array coercion
- **What:** Coerces CSV strings into booleans, numbers, and arrays heuristically.
- **Risk:** Edge cases (empty strings, "FALSE" vs "false", JSON arrays vs pipe-separated) can silently produce wrong types and reach `INSERT`. Some columns (e.g. `amenities text[]`) will reject bad input; others may not.
- **Recommendation:** Per-column Zod schema; reject row with a clear error rather than silently coerce.

### Image cleanup race
- **What:** `pendingImageDeletionsRef` cleanup happens after DB save success. If the user closes the tab between save and cleanup, the old image leaks.
- **Mitigation already in place:** `DataQualityTab > Storage Audit` finds and bulk-deletes orphans.
- **Recommendation:** Schedule periodic admin storage audit; or move cleanup to a trigger that fires on row UPDATE.

### Hardcoded Supabase publishable key
- **What:** `src/integrations/supabase/client.ts` hardcodes URL + anon key.
- **Why:** Lovable Cloud auto-manages `.env` and would otherwise overwrite the external project config (per user instruction in chat history).
- **Risk:** Key rotation requires a code commit. Not a security issue (anon key is intended to be public), but is operationally awkward.
- **Recommendation:** When external connector wiring stabilises, move back to `import.meta.env` and pin the Lovable env override.

### MyMemory free tier
- **What:** `translateApi.ts` uses MyMemory's no-key free tier.
- **Risk:** Rate-limited; could fail under bulk backfill; no SLA.
- **Mitigation:** 3-tier cache (memory → localStorage → `translation_cache` table) absorbs most repeat queries.

### Two-tap `ConfirmTapButton` ≠ atomic confirm
- **What:** Two-tap pattern is timer-based; a fast second tap commits without a confirm dialog.
- **Risk:** Mobile mis-taps near the edge can trigger destructive actions.
- **Recommendation:** For irreversible operations (delete shop, revoke ownership), use the existing AlertDialog pattern instead of `ConfirmTapButton`.

## Documentation / Knowledge Gaps

- No documented procedure for promoting a second admin (only `claim_first_admin` for the first; subsequent admins must be promoted via SQL editor `INSERT INTO user_roles`).
- No documented disaster-recovery (DR) workflow — `MasterExport` produces a ZIP but no testing of `MasterImport` restoration on a fresh database is documented.
- `wrangler.jsonc` is present but no docs explain when/how Cloudflare Workers deployment is used vs Lovable Cloud.
