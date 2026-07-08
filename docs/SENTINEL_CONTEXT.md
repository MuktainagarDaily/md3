# Sentinel Context

> Written for **Sentinel**'s consumption. Use the Protected Systems Framework labels verbatim so a designation here maps 1:1 onto a deletion-safety decision Sentinel makes later.

## Critical Workflows (must not break)

1. **Visitor → ShopDetail → Call/WhatsApp** — the directory's reason to exist. Any regression in shop loading, slug routing, or tap actions is a P0.
2. **Listing request submission** (`RequestListingModal` → `shop_requests` INSERT). The public-facing pipeline that grows the directory. Breaking the rate-limit, validation, or image upload silently kills growth.
3. **Admin request approval** (`InboxTab > Requests > Approve`) — the moderated path from staging to live. Must preserve: phone normalization, duplicate detection, category resolution, image rename (storage `move` + DB `UPDATE`).
4. **Owner shop edit with concurrency guard** (`MyShop` → `updateShopWithConcurrency`). Removing the `WHERE updated_at=$2` clause silently re-introduces last-writer-wins data loss between admin and owner.
5. **Claim submission + approval** (`ClaimShopModal` → `shop_claims` → `approve_shop_claim` RPC). Bypasses ⇒ unverified users gain `shopkeeper` role + shop write access.
6. **Banner serve flow** with the 3-layer kill switch (`VITE_ADS_ENABLED` → `md_ads_runtime` → per-banner `is_active`). Removing any layer breaks the "ad-free demo build" use case.
7. **Marathi content overlay** (`useLocalizedShop`/`useLocalizeCategoryName`). Breaking this falls back to English silently — bilingual UX is a core promise.

## Protected Systems

### Business Critical
- `src/pages/Home.tsx`, `Shops.tsx`, `ShopDetail.tsx` — primary discovery surfaces.
- `src/components/ShopCard.tsx` — used by every listing surface.
- `src/components/RequestListingModal.tsx` + `src/components/ListShopModalHost.tsx` — only public ingestion path. Since 2026-06-29 the modal is mounted **once** at the app root and opened via the `open-list-shop-modal` custom event; do NOT re-introduce per-page modal state, do NOT add an auth gate (the `shop_requests` public INSERT policy permits guest submissions). Renaming the event name silently breaks every trigger in the app.
- `src/pages/MyShop.tsx` + `src/lib/shopConcurrency.ts` — owner write path with optimistic-lock safety.
- `src/components/admin/layout/AdminLayout.tsx` + `src/components/admin/InboxTab.tsx` + `RequestsTab.tsx` — only moderation path. (`AdminDashboard.tsx` was replaced by the layout shell on 2026-07-05; `adminNav.ts` is the sole route registry.)
- `src/components/admin/CategoryMergeModal.tsx` — conflict-safe merge logic; naive rewrite would orphan or duplicate shops.
- `src/components/admin/DataQualityTab.tsx` — the only tool that recovers from data drift; deletion would leave admins blind.
- `src/lib/banners/` + `src/components/banners/` — revenue-bearing.
- `src/lib/repos/*` + `src/lib/entities/*` + `src/components/admin/_shared/EntityTab.tsx` — Entity Framework foundation. `CategoriesTab` (pilot) and `SchoolsTab` (first end-to-end consumer) depend on this contract; breaking `EntityDef<T>` cascades to every future section.
- `src/lib/storageNaming.ts` + `src/lib/images/imageService.ts` — the only sanctioned paths for storage naming and crop → WebP → upload → cleanup. Bypassing them re-scatters bucket knowledge across the codebase.

### Architecture Critical
- `src/App.tsx` — route table, `ProtectedRoute`, `HistoryTracker`, `CategoryRedirect`. Changes here ripple to every page.
- `src/integrations/supabase/client.ts` — **hardcoded** URL + anon key; do not "fix" by reintroducing `import.meta.env` without coordinating with the Lovable Cloud env reset issue (see `TECHNICAL_DEBT.md`).
- `src/hooks/useAuth.tsx` — role-derivation logic with `setTimeout(0)` deferral to avoid auth-state deadlock; do not inline `fetchRoles` back into the listener.
- `src/i18n/index.tsx` — locale init order is load-bearing (URL → localStorage → default).
- `scripts/prerender.ts` + `scripts/generate-sitemap.ts` — bound to the `pre/postbuild` hooks; renaming or removing breaks SEO and Lovable deploy.
- `vite.config.ts` `@` alias — every import in the codebase depends on it.

### Security Critical
- DB trigger `shops_owner_column_guard` — second gate behind frontend whitelist; do not drop without replacing.
- DB trigger `trg_shop_claims_rate_limit` — only defence against claim spam.
- `has_role`, `is_admin` SECURITY DEFINER functions — used in RLS policies app-wide.
- Anon EXECUTE revocations on `assign_shop_owner`, `revoke_shop_owner`, `approve_shop_claim`, `reject_shop_claim`, `refresh_engagement_stats` — must persist across migrations.
- `profiles` SELECT policy (self/admin/owner-context) + `profiles_public` view — PII boundary.
- Storage policy `ILIKE 'request-%'` — only anon-write allowance; tightening or loosening changes the submission flow.
- "Sponsored" labels in `InlineBanner` + `BannerPopup` — editorial trust gate; removal in code review must be blocked.
- `src/lib/utils.ts > safeRelativePath()` — open-redirect guard on `?next=` parameter.
- DB trigger `trg_profiles_lock_username` + RPC `username_available` (added 2026-06-27) — enforce the one-time-edit rule on `profiles.full_name` (the public `@username`). Dropping the trigger lets users rotate handles freely; widening EXECUTE on `username_available` beyond `authenticated` leaks username existence to anon.
- `bus_stand_info` single-row CHECK (`id = 1`) — removing it allows arbitrary rows and breaks the "single source of truth" assumption the `/bus-timetable` page relies on.
- `shop_owners` realtime publication + `REPLICA IDENTITY FULL` (added 2026-06-28) — `MyShop` listens to `postgres_changes` on `shop_owners` filtered by `user_id` to toast revoke/assign events. Dropping the table from `supabase_realtime` silences both toasts; reverting `REPLICA IDENTITY` to default makes DELETE payloads PK-only and breaks the `user_id` filter on revocations.
- Storage RLS on `claims/<user_id>/...` prefix in `shop-images` bucket (added 2026-06-28) — claim proof images are PII (Aadhaar / GST / utility bills). The three policies (`Claim proofs: owner or admin read`, `... authenticated insert under own folder`, `... admin delete`) narrow access despite the bucket being public-read. Dropping them leaks PII; widening the INSERT policy off the `(storage.foldername(name))[2] = auth.uid()` check lets any authenticated user write into another user's claim folder.
- PWA service-worker registration guard `src/lib/pwa/register.ts` (added 2026-06-28) — `registerPwa()` MUST refuse dev / iframe / `id-preview--*` / `preview--*` / `*.lovableproject.com` / `*.beta.lovable.dev` / `?sw=off`, and MUST unregister any matching `/sw.js` in those contexts. Removing the guard lets the published worker poison the Lovable editor preview with stale HTML; removing the unregister call leaves stale workers stranded forever for returning preview users.
- `src/lib/imageVerify.ts` chain ordering (added 2026-06-29) — verification probes images in order **HEAD → ranged GET → `<img>` element**. The `<img>` step is the only one that bypasses CORS, so dropping it re-introduces false "valid" results from servers that block direct fetches. Persisted results live in `shops.image_checked_at` / `image_broken_at`; the admin No-image filter (`ShopsTab.tsx`) depends on the OR condition `image_url IS NULL OR image_broken_at IS NOT NULL`.
- Storage bucket split (added 2026-07-05) — `shop-images` retains shops + banners + `claims/<user>/…` proofs; `school-images` is admin-only write; `request-images` is public-write for "list a shop" pre-approval uploads. All runtime paths route through `src/lib/storageNaming.ts` — do NOT reintroduce hardcoded bucket names in call sites. Loosening the `school-images` INSERT policy off `has_role('admin')`, or narrowing the `request-images` INSERT below anon, silently breaks the admin-upload and submission flows respectively. See patch `2026-07-05_bucket_split.sql`.
- Admin nav tree (`src/components/admin/layout/adminNav.ts`, added 2026-07-05) — single source of truth for `/admin/*` routes. `AdminSidebar` + `BranchTabs` both derive from it; changing keys/paths silently 404s deep links. Add a new section by registering a leaf; do NOT hardcode admin URLs elsewhere.
- **Security hardening (added 2026-07-05, patch `2026-07-05_security_hardening_fix.sql`)** — four hard guards must persist across migrations: (1) URL scheme CHECK on `shop_requests.maps_link` and `banners.target_url` blocks `javascript:` / `data:` XSS payloads at the storage layer; (2) column-level UPDATE grant on `translation_cache` limits anon/authenticated to `hit_count` + `last_used_at` only (do NOT re-grant wide UPDATE); (3) `shop_engagement_rate_limit_check` (20/anon/(shop,type)/min) and `shop_requests_rate_limit_check` (10 anon public/hour) triggers are the only bot-flood defence for public INSERT surfaces; (4) admin RPCs (`approve_shop_claim`, `reject_shop_claim`, `assign_shop_owner`, `revoke_shop_owner`, `reorder_banners`, `refresh_engagement_stats`) have anon/PUBLIC EXECUTE revoked — the in-body `has_role` check is defence-in-depth, not the sole gate.
- **MCP surface is OAuth-gated (added 2026-07-08, `src/lib/mcp/index.ts`)** — `defineMcp` uses `auth.oauth.issuer({ issuer: 'https://<projectRef>.supabase.co/auth/v1', acceptedAudiences: 'authenticated' })`. The consent-page routes (`/.lovable/oauth/consent`, `/oauth/consent`, `/~oauth/consent` → `OAuthConsent`) are load-bearing for the OAuth loop; removing any silently breaks new-client authorization. Issuer literal MUST be built from `<projectRef>` — do NOT derive from `VITE_SUPABASE_URL` (Lovable Cloud proxies it to `*.lovable.cloud`; mcp-js rejects any issuer that doesn't match the discovery `issuer` per RFC 8414 §3.3).


### Historical Compatibility Layer
- `shops.category_id` column — deprecated but kept for compat; do not drop without auditing all `from('shops').select(...category_id...)` call sites first.
- `shops.is_open` boolean — legacy quick-toggle; computation is the source of truth via `isShopOpen()`.
- `/admin/login` route — redirect-only shim preserved for old bookmarks; do not remove silently.
- ~~`src/integrations/supabase/types.ts`~~ — deleted 2026-06-26. Single source of truth is now `external-types.ts`. Do not re-add a Lovable-generated `types.ts`: it would describe the wrong project (Lovable Cloud regenerates against `.env`'s `jfkrlnenrzwdmghsdswv`, not the external `fhlaqgzensagjangkpop` the app actually uses).
- `mem/features/roles-and-ownership.md` — historical knowledge file documenting the roles system; should be preserved as historical context.

### Planned Future System
- `search_shops` RPC (`pg_trgm`) — implemented server-side but client uses Fuse.js. Don't delete; will become the search backend when the directory grows past client-paginate scale.
- `get_trending_shops` RPC + `shop_engagement_stats` MV + `refresh_engagement_stats` RPC — full server-side trending pipeline with no UI surface yet. Don't delete.
- `claim_first_admin` RPC — one-shot bootstrap; may be unused in production but is the only documented path to grant the first admin. Don't delete.
- `wrangler.jsonc` + `src/server.ts` — Cloudflare Workers deployment scaffolding present but not the primary host. Don't delete without explicit deployment-strategy decision.

## Business Critical Features

| Feature | Why critical |
|---|---|
| Phone-call action | The directory's primary success metric |
| WhatsApp action | Equivalent to call in the local market |
| Bilingual (EN/MR) content | Trust + accessibility promise |
| Moderation queue (requests + claims) | Editorial integrity |
| Concurrency-safe owner edit | Prevents silent data loss between admin and owner |
| Banner system with "Sponsored" labels | Revenue + editorial trust separation |
| Category merge | Only safe way to consolidate category sprawl |

## Known Dependencies

| Dependency | Used by | Impact if removed |
|---|---|---|
| `@supabase/supabase-js` | Everything | Total breakage |
| `@tanstack/react-query` | Every data-fetching surface | Cache invalidation logic dies |
| `react-router-dom` v6 | `App.tsx` + every page | Routing dies |
| `lucide-react` | All icons (post emoji-migration) | UI dies visually |
| `react-hook-form` + `zod` | All admin modals + auth + request | Validation dies |
| `react-easy-crop` | `ImageCropPicker` (5 consumers) | Image upload UX dies |
| `fuse.js` | Search on Home + Shops | Search dies |
| `jszip` | Master Export/Import | DR pipeline dies |
| `@types/google.maps` + Google Maps key | `LocationMapPicker`, `mapsUtils` | Map picker + directions dies |
| MyMemory API (no key) | `translateApi.ts` | Bilingual content suffers; cache absorbs steady state |
| `react-helmet-async` | `PageSeo` everywhere | SEO meta dies |
| Supabase Realtime | `MyShop` (`shops`, `shop_requests`, `shop_owners` channels) | Owner sees stale data; ownership revoke/assign no longer toasts |
| `pg_trgm` extension | `search_shops` RPC (currently latent) | Future search would need to be reimplemented |

## Dangerous Areas

| Area | Pattern that has caused problems |
|---|---|
| **Replacing `supabase.from` with new query patterns** | The codebase uses raw chained `select()` everywhere; introducing a query builder wrapper has historically broken type inference (the `external-types.ts` is loose; the loose typing masks errors). |
| **Touching `useAuth.fetchRoles` ordering** | The `setTimeout(0)` deferral is load-bearing: removing it causes auth-state-change deadlock per Supabase docs. |
| **Reformatting `src/lib/banners/store.ts`** | The session/day dedup logic is timestamp + storage-key sensitive; even a key-name change invalidates user state. |
| **Renaming storage bucket paths** | The `ILIKE 'request-%'` storage policy depends on the filename prefix; changing the convention silently breaks anon upload. |
| **Dropping `shops.category_id`** | Several admin code paths (audit before dropping) read it via the deprecated single-category model. |
| **Changing `shops.updated_at` semantics** | `updateShopWithConcurrency` uses it as the optimistic-lock token. Any code path that writes `shops` without going through the trigger or without returning the new `updated_at` will silently corrupt owner edits. |
| **Removing "Sponsored" labels** | Editorial trust gate; code review must catch this. |
| **Re-adding a Lovable-generated `types.ts`** | Lovable regenerates it against the `.env` project (`jfkrlnenrzwdmghsdswv`), not the external project this app actually queries (`fhlaqgzensagjangkpop`). Importing it type-checks against tables that don't exist at runtime. Stick with `external-types.ts`. |
| **Editing migrations after they've been applied** | Supabase migration runner won't replay; out-of-band SQL drift accumulates and breaks new environments. |
| **Bypassing `ConfirmTapButton` for destructive actions** | UI convention; PR review must enforce. |
| **Hand-editing `supabase/functions/mcp/index.ts`** (2026-07-04) | Auto-generated by `mcpPlugin()` on every `vite build`; hand edits are overwritten and the plugin aborts the build when it sees a user-authored version. All MCP changes belong in `src/lib/mcp/`. |
| **Top-level env reads or throws in `src/lib/mcp/index.ts` or any tool file** (2026-07-04) | The entry is module-evaluated at build (manifest extract) and at edge-function cold start — both without request env. A top-level `process.env.X!` breaks both. Read env inside the tool handler. |
| **Turning `src/lib/repos/*` into a generic query-builder / ORM** (2026-07-04) | Explicit Forge #11 + Sentinel guardrail: repos are additive per-entity wrappers only. A generic wrapper collides with the loose `external-types.ts` and masks type errors — the same failure mode as re-adding the Lovable `types.ts`. |
| **Changing `EntityCard` slot contract without auditing `ShopCard`** (2026-07-04) | `EntityCard` is the shared card primitive; `ShopCard` (protected UI) delegates to it. Prop or slot changes propagate to every future adopter (`BusRow`, `SchoolCard`, …). Treat as UI-load-bearing. |

## Protected Systems (2026-07-04 additions)

- **MCP server surface** (`src/lib/mcp/**`, `supabase/functions/mcp/index.ts`, `.lovable/mcp/manifest.json`, `vite.config.ts > mcpPlugin()`) — **Architecture Critical.** The emitted function file is not user-authored; deleting or renaming any of these breaks the app's public MCP endpoint. Any tool addition/removal requires a redeploy of the `mcp` edge function.
- **`src/lib/repos/**`** — **Historical Compatibility Layer (forward-facing).** Additive; safe to extend, unsafe to generalise. `shopsRepo.updateOwner()` is load-bearing because it re-exports the `OWNER_EDITABLE_FIELDS` + concurrency contract.
- **`src/components/shared/EntityCard.tsx`** — **Architecture Critical UI primitive.** Changes propagate to `ShopCard` today and to any future `EntityCard` adopter.
