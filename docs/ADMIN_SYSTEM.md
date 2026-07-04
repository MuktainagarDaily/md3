# Admin System

> Admin-specific cross-section. For broader workflows see `WORKFLOWS.md`; for components see `COMPONENT_CATALOG.md`.

## Admin Roles & Permissions

| Role | Source | Grants |
|---|---|---|
| `admin` | `claim_first_admin` RPC (bootstrap) or `user_roles` INSERT (migration seed for `the seeded admin account`) | `/admin` access; bypass shop owner column guard; execute all admin RPCs (`assign_shop_owner`, `revoke_shop_owner`, `approve_shop_claim`, `reject_shop_claim`, `refresh_engagement_stats`, `reorder_banners`) |
| `shopkeeper` | granted automatically by `approve_shop_claim`; also implicitly by `assign_shop_owner` | `/my-shop` access; edit owned shops (restricted fields) |
| `user` | implicit default | bookmark, claim, request listing |

Role hierarchy is enforced in code (`useAuth.tsx`: admin=3, shopkeeper=2, user=1) and in DB via `has_role` SECURITY DEFINER. `ProtectedRoute` in `App.tsx` blocks unauthorized route access.

## Admin Workflows

See `WORKFLOWS.md` for full step-by-step:
- **Admin Login + Dashboard**
- **Admin Moderation (Requests + Claims)**
- **Banner Management**
- **Analytics**
- **CSV Import (Shops)**
- **Category Merge**
- **Marathi Translation Pipeline** (backfill section)

## Admin-Only Features

| Feature | Where |
|---|---|
| Toggle `is_active` / `is_verified` on a shop | `ShopsTab` (two-tap `ConfirmTapButton`) |
| Edit any shop field (incl. slug, categories, coords) | `ShopModal` |
| Resolve duplicate phones / missing coords / inconsistent areas / orphaned links | `DataQualityTab` |
| Bulk image rename to slug-based filenames | `DataQualityTab > Rename Shop Images` (plan→apply, rollback-safe) |
| Bulk delete orphaned storage files | `DataQualityTab > Storage Audit` |
| ZIP export/import all data | `MasterExportModal` / `MasterImportModal` (engagement + ownership excluded from import) |
| Category merge | `CategoryMergeModal` |
| Banner CRUD across 8 placements | `AdvertisementsTab` + `BannerModal` |
| Bulk pause/resume ads | `AdvertisementsTab` |
| "Hide ads for me" preview toggle | `AdvertisementsTab` (per-admin `localStorage`) |
| Manual ownership assignment | `InboxTab > Assign` (uses `assign_shop_owner` RPC) |
| Revoke ownership | `InboxTab > Owners` (uses `revoke_shop_owner` RPC) |
| Approve/reject claims with admin notes | `InboxTab > Claims` |
| Approve/reject listing requests with category resolution + dupe-phone check + image rename | `InboxTab > Requests` |
| Refresh engagement materialized view | `refresh_engagement_stats` RPC (no UI surface currently — admin-callable from SQL) |
| Backfill Marathi translations | `MarathiBackfillModal` |

## Admin Components

See `COMPONENT_CATALOG.md` § `src/components/admin/` for the full list. Headline:

- **Tabs (7):** ShopsTab, CategoriesTab, AnalyticsTab, InboxTab, DataQualityTab, AdvertisementsTab, RequestsTab (sub-tab of Inbox).
- **Modals (11):** ShopModal, CategoryModal, CategoryMergeModal, BannerModal, SpeedShopModal, CsvImportModal, CategoryCsvImportModal, AnalyticsCsvImportModal, MasterExportModal, MasterImportModal, MarathiBackfillModal.
- **Shared admin primitives:** `ConfirmTapButton` (two-tap safety), `AdminFab` (mobile FAB), `EmptyState`, `QuickFilters`.

## Moderation & Content Control

### Approval gates
- **Listing requests** must be admin-approved before becoming `shops` rows. Phone normalization + duplicate detection at approval time, not submission.
- **Claims** must be admin-approved before user gains `shopkeeper` role. DB rate-limit trigger prevents spam.
- **Shop image filenames** are renamed from `request-<slug>` to `<slug>` on approval (storage move + DB update, with rollback on partial failure).

### Hard guardrails (cannot be bypassed via UI)
- **`shops_owner_column_guard` trigger**: blocks any non-admin from changing `is_verified`, `is_active`, `slug`, `category_id` at the DB level.
- **`trg_shop_claims_rate_limit` trigger**: admins exempt; non-admins capped at 1 pending claim per shop, 3 claims per shop per 24 h, 3 claims per user per 1 h.
- **Anon EXECUTE revoked** on `assign_shop_owner`, `revoke_shop_owner`, `approve_shop_claim`, `reject_shop_claim`, `refresh_engagement_stats`.
- **`profiles` SELECT** restricted to self / admin / shop-owner-context; anon reads go through `profiles_public` view (id + full_name only).

### Soft guards (UI conventions)
- **`ConfirmTapButton`**: two-tap pattern for any destructive or visibility-changing action (toggle active, delete, revoke ownership). First tap shows confirm state; second tap commits.
- **Pre-flight checks**: deleting a category fetches linked shop names and shows them in the confirm dialog.
- **Plan-then-apply for storage operations**: image rename builds a full plan with collision detection (`<slug>-1.webp`, `-2`, …) before any storage call.
- **"Sponsored" labels** mandatory in banner components — removing them requires a code change.

### Data import safeties
- **Master Import** skips duplicates by default (opt-in upsert).
- **Engagement + ownership tables NOT importable** via Master Import.
- **CSV import preview** classifies each row as ready / warning / error / duplicate before any DB write.
- **Marathi Backfill never overwrites** existing admin-entered translations.

### Concurrency
- All shop UPDATEs from `/my-shop` go through `updateShopWithConcurrency`: zero rows returned ⇒ conflict ⇒ optimistic state rolled back ⇒ server values shown to user.
