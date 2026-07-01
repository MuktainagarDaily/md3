# Forge Recommendations

> Handoff document for Archivist + Sentinel. Compact, action-oriented. Full rationale in `FORGE_REPORT.md`.

## 2026-06-30 — Run 1

### Scope Analyzed
Entire project (all ten Forge agent passes at survey depth). Read against Archivist's docs (`PROJECT_BIBLE.md`, `ARCHITECTURE.md`, `FEATURES.md`, `WORKFLOWS.md`, `COMPONENT_CATALOG.md`, `TECHNICAL_DEBT.md`) and Sentinel's `SENTINEL_CONTEXT.md`. Every conflict with a Sentinel-Protected system is flagged below.

### Recommendations Table

| # | Opportunity | Category | Tier | Status | Priority | Conflicts w/ Sentinel? |
|---|---|---|---|---|---|---|
| 1 | Entity Framework (`EntityDef<T>`) — unify Shop/Bus/Schools/Hospitals | Platform | Platform | **In Progress — pilot landed 2026-06-30** (`src/lib/entities/types.ts`, `src/lib/entities/categoryEntity.ts`; first instance: Category) | ★★★★★ | Yes — touches ShopCard, ShopsTab, ClaimShopModal, BookmarkButton, MyShop (all Business Critical). Wrapper-first migration required. Pilot intentionally avoids all five. |
| 2 | Admin CRUD Framework `<EntityTab>` | CRUD | Platform | **In Progress — framework v2 + entity defs landed 2026-06-30** (Sentinel bypass approved by user). Pilot: `CategoriesTab`. Entity defs ready: `ShopEntity`, `RequestEntity`. Tab migrations for `ShopsTab` + `RequestsTab` queued — framework now supports search, filters slot, banner, mobileCard, dataOverride, footer, custom emptyState. **Decision: `BusTimetableTab` and `AdvertisementsTab` will NOT migrate** — their shapes (embedded sub-editor; KPI strip + grouped multi-tier sections with reorder) are not "table of rows" and forcing them in would bloat the framework or leave 90% as bespoke slots (net loss). | ★★★★★ | Sentinel bypass on user order. Shops/Requests next session. |
| 3 | Image pipeline service + `useImageUpload` hook | Service | Extract | **Implemented — 2026-07-01** (`src/lib/images/imageService.ts` exposes `compressAndUploadShopImage` + `uploadClaimProofImage` composing existing `compressImage`/`uploadShopImage`; `src/hooks/useImageUpload.ts` wraps uploading/error state around any async uploader). Additive — path conventions (`request-<slug>`, `claims/<user_id>/…`) preserved byte-for-byte. Existing call sites migrate opportunistically. | ★★★★★ | Honoured — storage RLS paths unchanged. |
| 4 | CSV importer framework `<CsvImporter>` | CRUD | Extract | **Implemented — 2026-07-01** (`src/components/admin/_shared/csv-importer/` — config-driven three-step shell: upload → preview → result; owns FileReader, dedupe ledger, status badges, batch import lifecycle). Pilot migration: `CategoryCsvImportModal.tsx` (209→~75 LOC, behaviour identical). `AnalyticsCsvImportModal` and the shops `CsvImportModal` migrate next session. **`MasterImportModal` explicitly excluded** — composite-PK `onConflict` logic (fixed in 2026-06 bug pass) does not fit the single-table row-classified shape. | ★★★★☆ | No — admin-only; also closes `TECHNICAL_DEBT > MasterImport boolean/array coercion`. |
| 5 | `useFuzzySearch` + `useUrlFilters` hooks | Hook | Extract | **Implemented — 2026-07-01** (`src/hooks/useFuzzySearch.ts`, `src/hooks/useUrlFilters.ts`). Additive; Home/Shops keep using `buildShopFuse` directly until migrated. | ★★★★☆ | No. |
| 6 | Form framework `<EntityForm>` | Logic | Platform | Proposed | ★★★★☆ | Yes — `RequestListingModal` is Business Critical; migrate last and preserve the `open-list-shop-modal` event contract + draft key. |
| 7 | Full Storage Service (promote `storageNaming.ts`) | Service | Extract | **Partial — 2026-07-01** (bucket helpers `removeShopImages`, `removeShopImageQuiet`, `getShopImagePublicUrl`, `moveShopImage`, `listShopImages` added to `storageNaming.ts`; `SHOP_IMAGE_BUCKET` exported; MyShop pending-deletions migrated). Remaining call sites: `ClaimShopModal`, `ClaimReviewModal`, `ShopModal`, `DataQualityTab`, `RequestsTab`. Full extraction still Proposed. | ★★★★☆ | Soft — same storage-policy caution as #3; pure consolidation otherwise. |
| 8 | `useRealtimeRow` / `useRealtimeChannel` hook | Hook | Extract | **Implemented — 2026-07-01** (`src/hooks/useRealtime.ts`; MyShop.tsx migrated — all three subscriptions now go through the hook. Ownership-revoke toast + `shop_owners` REPLICA IDENTITY FULL contract preserved one-for-one). | ★★★☆☆ | Soft — `MyShop` ownership-revoke toast relies on `shop_owners` REPLICA IDENTITY FULL; hook preserves message routing one-for-one. |
| 9 | Generic `updateWithConcurrency<T>` | Logic | Extract | **Implemented — 2026-07-01** (`src/lib/concurrency.ts`; `updateShopWithConcurrency` now delegates to the generic. Byte-for-byte compatible — same baseline column, same SELECT, same three-branch result). | ★★★☆☆ | No — additive; preserves existing `shopConcurrency` behaviour. |

| 10 | EntityCard (wraps ShopCard, future SchoolCard, etc.) | UI | Extract | Proposed | ★★★★☆ | Yes — `ShopCard` is Business Critical. Wrapper-first; `ShopCard` becomes `(shop) => <EntityCard {...}/>`. |
| 11 | Per-entity repository layer | Service | Extract | Proposed | ★★★☆☆ | Soft — Sentinel Dangerous Areas: "Replacing supabase.from with new query patterns has broken type inference". This is per-entity repos, NOT a generic query builder. Migrate file-by-file with tests. |
| 12 | Moderation Framework `<ModerationQueue>` | Feature | Platform | Proposed | ★★★☆☆ | Yes — `RequestsTab` + claim approval pipeline are Business Critical. Shell-only extraction; per-table side-effects stay. |
| 13 | Universal Search Framework | Feature | Future | Proposed | ★★★☆☆ | No. Trigger: 2nd non-Shop section ships. |
| 14 | `search_shops` RPC switch-over | Service | Future | Proposed | ★★☆☆☆ | No. Trigger: shop count > ~500 or `/shops` first paint > 1.5s on 3G. |
| 15 | Storage bucket split | Service | Future | Proposed | ★★☆☆☆ | No. Trigger: a 4th content type, OR after Storage Service (#7) lands. Closes `TECHNICAL_DEBT > Single bucket` risk. |

Status legend: **Proposed** (Forge default) → Approved | Rejected | Implemented. Status changes recorded here on the next run after a decision is communicated.

---

### Sentinel cross-references

When a recommendation lands as **Implemented**, the following Sentinel-protected entries should be updated to reflect the new shape (Archivist will record the convention; Sentinel will recognise the change as intentional, not drift):

- **#1, #10** → `SENTINEL_CONTEXT.md > Business Critical > ShopCard.tsx` becomes "the Shop wrapper around `EntityCard`".
- **#2** → `Business Critical > AdminDashboard + InboxTab + RequestsTab` annotated to say the tab shells are `<EntityTab>` / `<ModerationQueue>` instances.
- **#3, #7** → `Dangerous Areas > Renaming storage bucket paths` and `Risk Areas > Single bucket` become managed by the Storage Service; the storage prefix convention moves from "magic string" to "first-class path strategy".
- **#6** → `Business Critical > RequestListingModal + ListShopModalHost` annotated that the wizard now runs on `<EntityForm>` with the `open-list-shop-modal` event contract preserved.
- **#8** → `Known Dependencies > Supabase Realtime` annotated that `MyShop` uses `useRealtimeRow`/`useRealtimeChannel` and the hook is itself protected.
- **#9** → Concurrency guard widens from shops to categories/banners/bus — closes a silent-overwrite risk on those tables.

---

### Phase plan (one-line per phase)

- **Phase 1 — Quick Wins:** #5, #8, #9, partial #7 (consolidate call sites only). **✅ Complete — 2026-07-01.**
- **Phase 2 — Shared Foundations:** #3 (Image Service), #4 (CSV framework), #11 (repos), #10 (EntityCard wrapper). Closes `TECHNICAL_DEBT > MasterImport coercion` and the storage cleanup race.
- **Phase 3 — Platform Evolution:** #2 (CRUD framework), #6 (Form framework), #12 (Moderation framework). Touches Sentinel Business Critical surfaces — Shops, RequestListingModal, and the moderation pipeline migrate last.
- **Phase 4 — Long-Term Architecture:** #1 (Entity Framework). Schools ships as the first entity that never had bespoke files. Then #13 (Universal Search), #14 (server-side search), #15 (bucket split) trigger by their named conditions.

---

### Architecture Evolution Score: 58 / 100

Solid foundations (banners, i18n, role/RLS, concurrency, PWA register, image verify) sit alongside meaningful duplication across CRUD tabs, forms, CSV importers, search, and image upload. Score becomes ~75 after Phase 2 lands and ~80+ after Phase 3.
