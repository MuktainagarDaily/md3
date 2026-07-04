# Workflows

> For each flow: **entry → steps → data touched → exit**.

## Visitor Browse

**Entry:** `/` (Home) or external link.

**Steps:**
1. Home loads `shops_with_claim` (is_active=true) + `categories`.
2. User searches (debounce 250 ms, Fuse.js EN+MR) → autocomplete suggestions.
3. Pick category / search hit → `/shops?category=...` or `/shop/<slug>`.
4. Shops page applies URL-persistent filters in-memory; paginates 10/page; auto-refreshes open/closed every 60 s.
5. Shop detail page loads shop + categories + claim status + ownership; related shops strip queries shops sharing ≥1 active category.
6. Action: Call / WhatsApp / Maps / Share / Bookmark / Claim.

**Data touched:** `shops_with_claim`, `categories`, `shop_categories`, `shop_engagement` (INSERT on tap), `shop_bookmarks` (if bookmark), `shop_is_claimed` RPC, `shop_owners` (if signed in).

**Exit:** tel/wa.me/maps link, back-nav, or modal opens.

## Visitor → Listing Request → Published Shop

**Entry:** UserMenuDrawer → "List a Shop" → `RequestListingModal`.

**Steps:**
1. If not signed in: sessionStorage flag + `/auth` → after sign-in, modal auto-reopens via custom event `open-list-shop-modal`.
2. Form: required name/phone/address/area; optional WA, description, keywords, category (free text), times, image (crop+compress), amenities, GPS/map pick.
3. Zod validation + 3 s submit cooldown.
4. Image upload → `shop-images/request-<slug>.webp`.
5. INSERT `shop_requests` (`status='pending'`, `submitter_user_id` if signed in).
6. Admin opens `InboxTab > Requests`, reviews, approves.
7. Approval: normalize phone → duplicate check against `shops.phone + shops.whatsapp` → resolve `category_text` → INSERT `shops` + `shop_categories` → rename storage file (`request-<slug>.webp` → `<slug>.webp`) → UPDATE `shop_requests.status='approved'`.
8. Submitter sees status update in `/my-shop` (realtime).

**Data touched:** `shop_requests`, `shops`, `shop_categories`, `categories`, `storage.objects`.

**Exit:** real shop appears in directory; submitter notified.

## User → Claim → Owner Access

**Entry:** ShopDetail "Claim this shop" button (or `?claim=1` deep-link).

**Steps:**
1. `ClaimShopModal` checks existing claim; if pending/approved, blocks resubmit.
2. User enters phone (pre-filled from `profiles.phone`) + optional note.
3. INSERT `shop_claims` → `trg_shop_claims_rate_limit` trigger enforces (1 pending/shop/user, 3/shop/user/24h, 3/user/1h).
4. Admin reviews in `InboxTab > Claims`; sees claimant name, contact phone, shop's on-record phone.
5. Admin clicks **Approve** → `approve_shop_claim` RPC → inserts `shop_owners` + grants `user_roles.role='shopkeeper'` + marks claim approved.
6. Owner refreshes `/my-shop` → shop now editable.

**Data touched:** `shop_claims`, `shop_owners`, `user_roles`, `profiles`.

**Exit:** Shopkeeper accesses MyShop editor.

## Owner Shop Edit

**Entry:** `/my-shop` (shop switcher if >1 owned).

**Steps:**
1. Load shop via `shop_owners` → `shops`; subscribe to realtime channel `postgres_changes` on the shop row.
2. Editor renders form; dirty tracking triggers sticky save bar.
3. Open/Closed quick-toggle saves immediately via `updateShopWithConcurrency`.
4. Image replace queued in `pendingImageDeletionsRef`.
5. Save: validate phone/WA → upload new image (if any) → `UPDATE shops … WHERE id=$1 AND updated_at=$2 RETURNING *` (concurrency guard) → if zero rows ⇒ conflict ⇒ rollback optimistic state, show server values.
6. On success: cleanup `pendingImageDeletions` from storage.

**Data touched:** `shops`, `storage.objects`.

**Exit:** Save bar disappears; preview sheet available.

## Admin Login + Dashboard

**Entry:** `/admin/login` (or `/admin` directly) → `/auth` if not signed in.

**Steps:**
1. Sign in → `useAuth.fetchRoles` → `user_roles.role` array populated.
2. `ProtectedRoute requireRole="admin"` waits for `rolesLoading` to resolve.
3. AdminDashboard renders: stats bar (totals + pending counts) → master export/import strip → Marathi backfill strip → tab bar (Shops / Categories / Analytics / Inbox / Quality / Ads).
4. Each tab self-loads via TanStack Query.

**Exit:** explicit tab navigation or sign-out.

## Admin Moderation (Requests + Claims)

See "Listing Request" and "Claim" flows above; both terminate in `InboxTab`.

Additional admin actions:
- **Owners sub-tab:** group by user; reassign (change a user's shop) or revoke ownership via RPCs.
- **Direct Assign sub-tab:** search shop + user → `assign_shop_owner` RPC for cases where the user can't perform a claim themselves.

## Banner Management

**Entry:** `AdminDashboard > Ads`.

**Steps:**
1. Admin clicks **Create** → `BannerModal` (title, image crop+upload to `banners/<uuid>.webp`, target URL, placement, popup-specific timings, date range, active toggle, live preview).
2. INSERT `banners`.
3. Drag-reorder within placement → `reorder_banners(_ids)` RPC.
4. Toggle individual `is_active` per banner.
5. Bulk pause/resume → `setAllBannersActive(false/true)` mass UPDATE.
6. Runtime override: `localStorage['md_ads_runtime']=0` hides ads for *this admin only*.

**Public serve flow:**
1. `BannerSlot(placement, fallback?)` calls `useBannersForPlacement`.
2. Checks `adsEnabled() = buildFlag() && runtimeAdsEnabled()`.
3. SELECT `banners WHERE is_active=true AND today BETWEEN start_date AND end_date`.
4. Filters to placement (or fallback if empty); per-route dedupe.
5. `InlineBanner` mounts → Intersection Observer (40 % threshold) → `increment_banner_view` RPC.
6. Click → `increment_banner_click` RPC + open `target_url`.

**Popup-specific:**
- Gate: `!wasPopupSeenToday && !wasPopupShownThisSession`.
- Timer: `max(20s, popup_delay_seconds)` + scroll depth ≥ 30 % or 600 px.
- Close button disabled for `close_enable_seconds` countdown.
- On show: `markPopupSeen` (localStorage 7-day TTL) + `increment_banner_view`.

**Data touched:** `banners`, `storage.objects` (`banners/`).

## Analytics

**Entry:** `AdminDashboard > Analytics`.

**Steps:**
1. SELECT up to 5000 rows from `shop_engagement` for chosen window (7d/30d/all).
2. Aggregate client-side: totals, top shops (by total/calls/WA), top categories (joined via `shop_categories`).
3. CSV export for current period; CSV import via `AnalyticsCsvImportModal`.

**Data touched:** `shop_engagement`, `shops`, `shop_categories`, `categories`.

## CSV Import (Shops)

**Entry:** `ShopsTab > Import CSV` → `CsvImportModal`.

**Steps:**
1. Parse `.csv` (`csvUtils.parseCsv`).
2. Validate per row: phone normalize+verify; category resolve by name; amenities pipe-split + dedup + cap 12; lat/lng parse; duplicate phone check vs existing shops.
3. Preview table (ready / warning / error / duplicate per row).
4. Import: errors + duplicates skipped by default; warnings imported with note.

**Data touched:** `shops`, `categories`, `shop_categories`.

## Category Merge

**Entry:** `CategoriesTab` (GitMerge icon shown only when `shopCount > 0`).

**Steps:**
1. Pick target category (excludes self) + optional "disable source after merge" (default on).
2. Fetch source `shop_categories.shop_id[]` and target `shop_id[]`.
3. Compute `toReassign = source \ target`, `toDelete = source ∩ target` (would-be-duplicate links).
4. DELETE all source `shop_categories` rows.
5. INSERT `toReassign` rows with `category_id = target`.
6. Optional `UPDATE categories SET is_active=false` for source.
7. Invalidate caches.

**Safety:** No shop orphaned; no duplicates created; admin sees shop-count preview before commit.

**Data touched:** `shop_categories`, `categories`.

## Auth Lifecycle

**Sign-up:** `supabase.auth.signUp` → email confirm → DB trigger inserts `profiles` row → first registered user can call `claim_first_admin` RPC.

**Sign-in:** `signInWithPassword` → `AuthProvider.onAuthStateChange` → `fetchRoles(userId)` (deferred via `setTimeout(0)` to avoid deadlock) → defaults to `['user']` on error.

**Password reset:** `/auth?mode=forgot` → `resetPasswordForEmail` → email link → `/reset-password` → `updateUser({password})`.

**Role grants:**
- `shopkeeper`: via `approve_shop_claim` or `assign_shop_owner` RPCs.
- `admin`: via `claim_first_admin` RPC (one-shot) or migration seed (`the seeded admin account`).

## Bookmark / SavedShops

**Bookmark toggle:** `BookmarkButton` → if anon, toast + `/auth?next=…`; else INSERT/DELETE `shop_bookmarks`; invalidate `['saved-shops', userId]`.

**SavedShops page:** SELECT `shop_bookmarks ORDER BY created_at DESC` → SELECT `shops IN (ids)` → preserve bookmark order (Map sort); search/sort/bulk-remove.

## Marathi Translation Pipeline

**Inline (per shop, admin):** `MarathiMirrorField` for manual Devanagari entry; `TranslateAllButton` batch-translates EN fields via `translateEnToMr` → MyMemory API (cached 3-tier: memory → `localStorage` → `translation_cache` table).

**Bulk backfill (admin):** `MarathiBackfillModal` scans for shops/categories with missing `mr` rows in `shop_translations`/`category_translations`; translates field-by-field; **never overwrites existing translations**; cancellable.

**User read:** `useLocalizedShop(rawShop)` overlays `mr` translation values when `locale === 'mr'`. `useLocalizeCategoryName(id, fallback)` returns localized name.
