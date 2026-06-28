# Features

> Status legend: **Active** | **Legacy** | **Experimental** | **Deprecated** | **Removed**.
> Each entry: *Purpose · Workflow · Dependencies · Status*.

## User Features (visitor + signed-in user)

### Home discovery (`src/pages/Home.tsx`)
- **Purpose:** Single-page entry to the directory; surfaces categories, search, recent shops, and the "List a Shop" CTA.
- **Workflow:** Load `shops_with_claim` + `categories` → render category grid (sorted by shop count) + stats ribbon + recent strip + search → filter drawer applies in one click → tap shop → `/shop/<slug>`.
- **Dependencies:** `fuzzySearch.ts`, `useTranslationsCache`, `BannerSlot`, `BannerPopup`, `RequestListingModal`, `CategoryIcon`.
- **Status:** Active.

### Shop listing (`src/pages/Shops.tsx`)
- **Purpose:** Full paginated shop browser with URL-persistent filters.
- **Workflow:** Load all active shops → client-side fuzzy filter + chip filters (Open Now / Verified / top-3 categories) + drawer filters → 10/page → auto-refresh open/closed every 60 s.
- **Dependencies:** `Fuse.js`, `useInterval`, Radix `Drawer`.
- **Status:** Active.

### Shop detail (`src/pages/ShopDetail.tsx`)
- **Purpose:** Conversion surface — call, WhatsApp, maps, share, bookmark, claim.
- **Workflow:** UUID→slug redirect → load shop + categories + claim status + ownership → engagement-logged actions → related shops strip (≤12 same-category active shops).
- **Dependencies:** `ImageLightbox`, `ShopImage`, `BookmarkButton`, `ClaimShopModal`, `BannerSlot`, `PageSeo` (JSON-LD `LocalBusiness`).
- **Status:** Active.

### Listing request (`src/components/RequestListingModal.tsx`)
- **Purpose:** Let any visitor submit a shop for inclusion.
- **Workflow:** Form (Zod-validated) → image crop+compress → upload to `shop-images/request-<slug>.webp` → INSERT `shop_requests` (status `pending`). Signed-in submitters can track status in `/my-shop`.
- **Dependencies:** `ImageCropPicker`, `LocationMapPicker`, `AmenitiesPicker`, `MarathiMirrorField`, `TranslateAllButton`, `TimePickerField`.
- **Status:** Active.

### Bookmarks (`src/components/BookmarkButton.tsx` + `src/pages/SavedShops.tsx`)
- **Purpose:** Authenticated users save shops for later.
- **Workflow:** Button toggles `shop_bookmarks` row (INSERT/DELETE). `/saved-shops` page lists, searches, sorts, and bulk-removes.
- **Dependencies:** TanStack Query cache invalidation on `['saved-shops', userId]`.
- **Status:** Active.

### Shop claim (`src/components/ClaimShopModal.tsx`)
- **Purpose:** Authenticated user requests ownership of a listed shop.
- **Workflow:** Modal pre-fills phone from `profiles.phone` → INSERT `shop_claims` (`pending`) → DB rate-limit trigger → admin approval grants `shopkeeper` role + `shop_owners` row.
- **Dependencies:** `useAuth`, deep-link `?claim=1`.
- **Status:** Active.

### Auth (`src/pages/Auth.tsx`, `ResetPassword.tsx`)
- **Purpose:** Sign-in / sign-up / forgot-password.
- **Workflow:** Three-mode tabbed form, Zod schemas, sanitisation, 1.5 s cooldown, `?next=` deep-link with open-redirect guard.
- **Dependencies:** `supabase.auth.*`, `safeRelativePath()`.
- **Status:** Active. **No OAuth.**

### Language switcher (`src/components/LanguageSwitcher.tsx`)
- **Purpose:** EN ↔ MR toggle.
- **Workflow:** Pick → `setLocale` → `localStorage['md.locale']` + (if signed in) `profiles.locale` upsert. 600 ms cooldown.
- **Dependencies:** `i18n/index.tsx`, `useTranslationsCache`.
- **Status:** Active.

### Error pages (`src/pages/*Error*.tsx`, `ErrorRoute.tsx`)
- **Purpose:** Friendly HTTP error surfaces (400/401/403/404/500/502/503).
- **Workflow:** Single dynamic `/error/:code` route + dedicated standalone routes for crawler-friendly URLs. All reuse `src/components/shared/ErrorPage.tsx`.
- **Status:** Active.

### Offline overlay (`src/components/shared/OfflineOverlay.tsx`)
- **Purpose:** Full-screen message when `navigator.onLine === false`.
- **Dependencies:** `useOnlineStatus`.
- **Status:** Active.

## Shop Owner Features

### MyShop editor (`src/pages/MyShop.tsx`)
- **Purpose:** Shopkeepers edit their own listing(s).
- **Workflow:** Shop switcher (if multiple owned) → editor with dirty tracking + sticky save bar → optimistic Open/Closed quick-toggle → image replace queued for cleanup → `updateShopWithConcurrency` against `WHERE updated_at=$old`.
- **Restricted fields (admin-only):** `is_active`, `is_verified`, `slug`, `category_id` (also enforced server-side by `shops_owner_column_guard`).
- **Ownership-change toasts (2026-06-28):** A second Realtime channel subscribes to `shop_owners` INSERT/DELETE filtered by `user_id=eq.<me>` so an admin revoke (warning toast) or new assignment (success toast) is surfaced immediately instead of silently changing the shop list. Relies on `REPLICA IDENTITY FULL` on `shop_owners` for the DELETE filter to match.
- **Dependencies:** Supabase Realtime channels (`shops`, `shop_requests`, `shop_owners`); `ImageCropPicker`, `TimePickerField`, `ShopPreviewSheet`, `EngagementCard`.
- **Status:** Active.

### MyRequests tracker (`MyShop.tsx` > `MyRequestsCard`)
- **Purpose:** Track personal listing-request status.
- **Workflow:** SELECT `shop_requests WHERE submitter_user_id = me` (realtime subscribed).
- **Status:** Active.

## Admin Features (`src/pages/AdminDashboard.tsx` + tabs)

| Tab | File | Capabilities |
|---|---|---|
| **Shops** | `ShopsTab.tsx` | Search, quick filters, category filter, toggle active/verified (two-tap), edit/delete, CSV export+import, Speed Add |
| **Categories** | `CategoriesTab.tsx` | CRUD, toggle active, pre-flight linked-shops check on delete, **merge** via `CategoryMergeModal`, CSV |
| **Inbox** (4 sub-tabs) | `InboxTab.tsx` | Requests / Claims / Owners / Direct-Assign |
| Inbox › Requests | `RequestsTab.tsx` | Approve (dupe-phone check, category resolve, image rename), reject, delete, CSV export |
| Inbox › Claims | `InboxTab.tsx` (PendingClaims) | Approve via `approve_shop_claim` RPC; reject via `reject_shop_claim` |
| Inbox › Owners | `InboxTab.tsx` (OwnersGrouped) | List by user, search, reassign, revoke |
| Inbox › Assign | `InboxTab.tsx` (DirectAssign) | Manual shop + user search → `assign_shop_owner` RPC |
| **Analytics** | `AnalyticsTab.tsx` | 7d/30d/all, total taps, top shops, top categories; CSV export/import |
| **Quality** | `DataQualityTab.tsx` | Duplicate phones, missing coords, inconsistent areas, orphaned owner links, rename shop images (plan→apply), storage audit (orphaned files) |
| **Ads** | `AdvertisementsTab.tsx` | 8-placement banner CRUD, drag-reorder, bulk pause/resume, view/click stats, runtime "hide for me" toggle |

### Cross-cutting admin tools

- **Master Export** (`MasterExportModal`) — ZIP of all 6 tables as CSVs.
- **Master Import** (`MasterImportModal`) — ZIP or single CSV; skip-dupes (default) or upsert. **Engagement + ownership NOT importable** (safety).
- **Marathi Backfill** (`MarathiBackfillModal`) — Scans `shop_translations` + `category_translations` for missing rows, batch-translates via MyMemory, **never overwrites existing translations**.

## Hidden / Experimental Features

### Banner system (`src/components/banners/*`, `src/lib/banners/*`)
- **Purpose:** Sponsored placements that pay for the directory.
- **Workflow:** 3-layer flag (`VITE_ADS_ENABLED` build flag → `localStorage['md_ads_runtime']` admin override → per-banner `is_active`) → `BannerSlot` per-route de-dupe → Intersection Observer view tracking → SECURITY DEFINER RPC counter increments.
- **Popup gating:** seen-today (`localStorage`, 7-day TTL) + this-session (`sessionStorage`) + ≥20 s dwell + ≥30 % scroll (or 600 px).
- **"Sponsored" label** mandatory in `InlineBanner` and `BannerPopup` (code-level requirement).
- **Status:** Active (Phase 2 complete; 8 placements as of 2026-06-13).

### Trending shops RPC (`get_trending_shops`)
- **Purpose:** Surface top shops from `shop_engagement_stats` materialized view.
- **Status:** **Inferred unused** — not grepped in any `src/` file. (Recommendation: surface on Home or admin dashboard.)

### Trigram search RPC (`search_shops`)
- **Purpose:** Typo-tolerant server-side search.
- **Status:** **Inferred unused** — client uses Fuse.js. (Recommendation: switch when shop count exceeds client-paginate threshold; currently feasible at ~50-100 shops.)

## Legacy / Deprecated

### `shops.category_id` column
- **Status:** **Deprecated** (kept for compat). Active code uses `shop_categories` junction table. Per `mem/features/roles-and-ownership.md` and master_schema comment.

### `/admin/login` route
- **Status:** **Legacy** — thin shim that immediately `Navigate`s to `/auth`. Preserved for old bookmarks.

### `shops.is_open` boolean
- **Status:** **Legacy** — actual open/closed is computed from `opening_time` / `closing_time` text via `isShopOpen()` in `shopUtils.ts`. Column kept as quick-toggle in MyShop UI.

## Removed (historical)

### "Harsh Mobile" mobile-shop website
- **Status:** **Removed** during pivot to Muktainagar Daily. 34 files deleted across public routes (mobiles, accessories), admin routes, site components, and HM-specific business logic. *(Historical — per turn summary in chat history; no code remains.)*

### TanStack Start scaffolding
- **Status:** **Removed**. `router.tsx`, the `routes/` directory, and `start.ts` were deleted; the project runs on `App.tsx` + `pages/` (React Router v6 only). *(Historical.)*

### Lovable scaffold tables (products / brands / testimonials / festival_themes / offers / services / site_settings / social_links / promo_videos / gallery_images / enquiries)
- **Status:** **Removed from app code** — still present in `src/integrations/supabase/types.ts` because it reflects a different connected project. The runtime client uses `external-types.ts` and **never references these tables**. See `TECHNICAL_DEBT.md`.

---

### Bus Timetable (`/bus-timetable`)
- **Status:** **Live (2026-06-27).** Public mobile-first page listing daily departures from the Muktainagar bus stand. Debounced destination search, EN/MR labels, and a highlighted "next departure" chip based on the current clock. `ItemList` JSON-LD for SEO.
- **Data:** `public.bus_timetable` (admin-editable; public read of `is_active=true` rows). Seed of 36 destinations from the bus-stand photo.
- **Admin:** `BusTimetableTab` in Admin Dashboard provides full CRUD with HH:MM chip validation, Marathi mirror, sort_order, and a visibility toggle.

### Browse by Section (homepage hub)
- **Status:** **Live (2026-06-27).** Replaces the top "Browse by Category" block on the homepage with a section-type hub: Shops, Bus Timetable, Schools, Banks, Government, Hospitals, Lost & Found, Local News. Future sections render a shared `SectionComingSoon` page at `/sections/:key`. The previous shop-category grid is preserved directly below under the heading **Browse Shop Categories**.

### Edit existing shop photo (admin)
- **Status:** **Live (2026-06-27).** `ImageCropPicker` now exposes "Edit current photo" alongside "Change photo" when a saved image exists. Loads the current photo into the same crop surface and re-runs the existing crop→WebP pipeline; the existing replace-cleanup path in `ShopModal` continues to delete the old storage object.

### Edit Profile (`src/components/EditProfileDrawer.tsx`)
- **Purpose:** Let any signed-in user fill out their public identity (`@username`) and personal details (mobile, birth date, gender). Email stays read-only.
- **Workflow:** Open from `UserMenuDrawer` → load `profiles` row → live `username_available` RPC check (debounced, case-insensitive) → on save, UPDATE `profiles`. First username change stamps `full_name_changed_at`; further changes are blocked by the `trg_profiles_lock_username` trigger.
- **Validation:** username `^[a-z][a-z0-9_.]{2,23}$`; phone `^\+?[0-9]{10,15}$`; gender enum; birth date 1900-01-01 ≤ d ≤ today (age derived in UI, not stored).
- **Status:** **Live (2026-06-27).** Backed by patch `2026-06-27_profile_edit.sql`.

### Bus Stand Info (admin-editable)
- **Purpose:** Surface a real click-to-call number and Google Maps deep link for the Muktainagar bus stand on `/bus-timetable` without hardcoding.
- **Workflow:** Admin edits the single `bus_stand_info` row via the `BusTimetableTab` → public page reads it and renders Call + Open on Google Maps buttons.
- **Dependencies:** `public.bus_stand_info` (RLS: public read, admin write).
- **Status:** **Live (2026-06-27).**

