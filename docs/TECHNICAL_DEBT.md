# Technical Debt

> For each entry: *what it is · where · why it's debt · prior cleanup attempts (if known)*.

## Duplicate / Conflicting Logic

### ~~Two Supabase type files~~ — RESOLVED 2026-06-26
- **Resolution:** `src/integrations/supabase/types.ts` deleted. `external-types.ts` is the single source of truth.
- **Rationale:** The app connects to the EXTERNAL Supabase project `fhlaqgzensagjangkpop` (hardcoded in `client.ts`). The Lovable Cloud type generator can only introspect the `.env`-referenced Lovable-managed project (`jfkrlnenrzwdmghsdswv`), whose schema is a different scaffold (products/brands/festival_themes). Regenerating `types.ts` against the real project from within Lovable is therefore impossible — keeping the permissive `external-types.ts` is the only correct choice.
- **What changed:** Tables/Views/Functions stay permissive (unavoidable for an external project), but the `app_role` enum is now precisely typed (`'admin' | 'shopkeeper' | 'user'`) and re-exported as `AppRole`, so role-checking code is type-checked end to end. Nothing in `src/` imported the deleted file.

### ~~Two role models~~ — RESOLVED 2026-06-26
- **Resolution:** Confirmed via `supabase/master_schema.sql` and `mem/features/roles-and-ownership.md` that the live `public.app_role` enum is `('admin','shopkeeper','user')`. The deleted `types.ts` only listed `"admin"` because it described a different scaffold project — it was never authoritative for this app.
- **Where:** `useAuth.tsx` `AppRole` union now matches the enum re-exported from `external-types.ts`. No migration required.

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

### ~~Single bucket for shops + banners + requests~~ — RESOLVED 2026-07-05
- **Resolution:** Storage bucket split shipped (patch `2026-07-05_bucket_split.sql`). Four buckets: `shop-images` (shops + banners + `claims/<user>/…` proofs), `school-images` (admin-only write), `request-images` (public "list a shop" uploads), `banner-images` (private). All runtime paths flow through `src/lib/storageNaming.ts`.

### `shop_engagement.event_type` naming drift (added 2026-07-08)
- **What:** `src/lib/engagement.ts > logShopEngagement()` writes `event_type: 'directions'` for map-open events; every prior doc + `AnalyticsTab` filter assumes `'maps'`. The RLS INSERT policy has no CHECK, so both values are silently accepted.
- **Risk:** Split analytics buckets — top-shops-by-directions won't match top-shops-by-maps; CSV exports look like two different streams for the same action.
- **Recommendation:** Pick one canonical spelling (recommend `'maps'` for backward compat), backfill via `UPDATE shop_engagement SET event_type='maps' WHERE event_type='directions'`, add a CHECK constraint.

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

## Data integrity caveats (added 2026-06-27)

### `profiles.phone` and `profiles.full_name` CHECKs are `NOT VALID`
- **What:** `2026-06-27_profile_edit.sql` adds the phone-format and username-format CHECK constraints with `NOT VALID` so the migration doesn't fail on legacy rows (formatted phone strings, mixed-case display names predating the username concept).
- **Why it's debt:** Existing rows are never retroactively validated. A user with a legacy display name can keep using it indefinitely until they save the Edit Profile drawer once (which forces a valid handle and stamps `full_name_changed_at`).
- **Recommendation:** After a backfill / cleanup pass, run `ALTER TABLE public.profiles VALIDATE CONSTRAINT profiles_phone_format_check;` (and the same for `profiles_username_format_check`) so the constraints become fully trusted by the query planner.


## Repository-layer migration (added 2026-07-04)

- **What:** `src/lib/repos/*` (Forge #11) is additive; both repo calls and raw `supabase.from(...)` coexist across the app.
- **Risk:** Two idioms for the same operation mean invariants (owner-editable whitelist, standard SELECT projections) can drift if new code takes the raw path.
- **Mitigation / policy:** Migrate call sites file-by-file when already touching them; visually verify. Do NOT introduce a generic query-builder abstraction on top (Sentinel guardrail).
- **Tracking:** No adoption counter yet — recommended next-run doc task.

## MCP edge-function deploy is manual (added 2026-07-04)

- **What:** `vite build` regenerates `supabase/functions/mcp/index.ts`, but nothing deploys it. Live endpoint reflects a change only after `supabase functions deploy mcp --no-verify-jwt --project-ref fhlaqgzensagjangkpop`.
- **Risk:** MCP clients silently see stale tool surface after an authoring change.
- **Recommendation:** Wire deploy into CI (or a pre-publish hook) once MCP surface stabilises.

## m-Pulse DB optimizations landed, client not migrated (added 2026-07-15)

- **What:** `docs/patches/2026-07-15_mpulse_db_optimizations.sql` shipped the slim `shops_list_public` + `shops_search_public` views, the materialized `category_shop_counts` (refreshed by triggers), and the `get_shops_page(...)` / `get_category_shop_counts()` RPCs — but `src/pages/Home.tsx`, `src/pages/Shops.tsx`, and `src/lib/repos/shopsRepo.ts` still read `shops_with_claim` with the full column projection.
- **Risk:** Bandwidth + client CPU cost documented in `MPULSE_REPORT.md` (Recs #2/#3/#4) remains until callers migrate. Also: two projections of "list of shops" now coexist, and future column additions must be reflected in the views or they will silently drop from the slim path.
- **Recommendation:** File-by-file adoption — Home first (biggest visitor payload), then Shops list, then the category-count chip on `CategoryGrid`. Keep `shops_with_claim` as the write/detail path; the new views are read-only projections.
- **Also pending:** `reprocess_shop_image(shop_id)` is a marker RPC only — the backfill tool that calls it (m-Pulse Rec #1, image compression pipeline) is not yet built.
