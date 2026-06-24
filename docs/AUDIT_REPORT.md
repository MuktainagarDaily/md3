# Muktainagar Daily — Project Analysis & Audit Report

**Audit date:** 24 June 2026
**Scope:** Full repository (`src/`, `supabase/`, `docs/`, build config)
**Auditor lens:** Senior architect + PM + business analyst
**Evidence tags:** *Confirmed* = seen in a file (cited) · *Inferred* = reasoned from structure · *Recommendation* = proposed action

---

## 1. Executive Summary

Muktainagar Daily is a **hyperlocal business directory** for the town of Muktainagar (Jalgaon District, Maharashtra). It is a real, in-production product — not a demo — with a public discovery side (browse, search, call/WhatsApp/maps), an admin console (shops, categories, requests, analytics, data quality), a shopkeeper self-service side (`/my-shop`, claim flow), bilingual UI (English + Marathi), and a small banner-ads subsystem.

The codebase is **mature for a single-town directory**: ~6,700 lines across pages/components, 19 SQL migrations, a documented master schema, RLS-first security model, role separation (admin / shopkeeper / user), and a dedicated bug-prospector report (`.agents/research/2026-06-13-bug-prospector-full-codebase.md`). It is conservative by design — no payments, no reviews, no chat — and the project's own `<project-knowledge>` doctrine actively resists scope creep.

The main risks are **operational, not architectural**: 13 critical/high bugs already enumerated in the in-repo bug report (auth recovery race, hung image upload, photo-less submissions, etc.), and a growing surface (banners, i18n cache, claims) that increases maintenance load for what is still a one-town product.

---

## 2. Scorecard

| Dimension              | Score | Notes |
|---|---:|---|
| Project Health         | 72 / 100 | Working product, but 5 known *Critical* bugs unresolved (bug-prospector report). |
| Architecture           | 78 / 100 | Clean separation, RLS-first, security-definer roles. Some large page files (Shops 975 LOC, Home 1104 LOC). |
| Security               | 80 / 100 | Roles in separate table, `has_role()` SECURITY DEFINER, hardened RLS WITH CHECKs, `EXECUTE` revoked on internals. |
| Scalability            | 65 / 100 | Sufficient for one town; not designed for multi-city. Engagement table will grow unbounded. |
| Maintainability        | 70 / 100 | Strong docs (`DOCUMENT.md`, master schema, patches), but several 700+ LOC files and duplicated patterns. |
| UX (mobile-first)      | 82 / 100 | Bottom-sheet filters, FAB, image crop, time picker, i18n, bookmarks — all mobile-grade. |
| Business Potential     | 55 / 100 | Strong local moat, weak monetization surface today (banners only). |

---

## 3. Overview & Intent

- **Confirmed** — Single-town hyperlocal directory. `DOCUMENT.md`, `<project-knowledge>`, and routes (`/shops`, `/shop/:id`, `/category/:id`) all align.
- **Confirmed** — Mobile-first product philosophy: search + categories + call/WhatsApp/maps deep links are the primary user actions (`src/pages/Home.tsx`, `src/pages/ShopDetail.tsx`).
- **Confirmed** — Trust & moderation are first-class concerns: `shop_requests` always lands as `pending`; admin approval creates real shops (`supabase/master_schema.sql:142`).
- **Inferred** — Goal is to become the canonical "where is X in Muktainagar?" answer; revenue model is currently undefined beyond banner ads (`src/lib/banners/store.ts`).

---

## 4. Features (Current State)

### Public
- Homepage with hero, search, category strip, featured + recent shops, trust strip (`Home.tsx`, 1104 LOC).
- All-shops listing with bottom-sheet filter — area, availability, category (`Shops.tsx`, 975 LOC).
- Shop detail page with call/WhatsApp/maps deep links and engagement tracking (`ShopDetail.tsx`).
- "Related Shops" horizontal scroll strip (per `.lovable/plan.md`).
- Public "Request Listing" FAB → modal with image crop, location picker, area, hours (`RequestListingModal.tsx`, 718 LOC).
- Bookmarks / Saved Shops for signed-in users (`BookmarkButton.tsx`, `SavedShops.tsx`).
- Bilingual UI: English + Marathi (`src/i18n/en.json`, `mr.json`), runtime switcher (`LanguageSwitcher.tsx`).
- Banner ads — popup + inline placements (`src/components/banners/*`).

### Admin
- 5-tab dashboard: Shops, Categories, Analytics, Requests, Data Quality (`AdminDashboard.tsx`).
- Additional admin surfaces visible in `src/components/admin/`: Inbox, Advertisements, CSV import (master + category + analytics), Master export, Marathi backfill, Speed-add shop, Category merge.
- Owners management embedded in admin (claims approve/reject, direct assign — see `<roles-and-ownership>` memory).

### Shopkeeper
- `/my-shop` self-service page with shop switcher, edit, 30-day engagement view (`MyShop.tsx`, 830 LOC).
- `ClaimShopModal` on shop detail; deep link `/auth?next=/shop/<id>&claim=1` (`ClaimShopModal.tsx`).

### Auth
- Email + password, password reset (`Auth.tsx` 408 LOC, `ResetPassword.tsx`).
- Role enum `app_role`: `admin | shopkeeper | user` in separate `user_roles` table.
- Protected routes via `<ProtectedRoute requireRole="...">` (`App.tsx:146-148`).

---

## 5. User Journeys

1. **Discovery → Action (public, anonymous):** Home → search/category → ShopCard → ShopDetail → tap Call / WhatsApp / Maps. *Confirmed* — fully implemented, with engagement events recorded via `shop_engagement` INSERT policy.
2. **List my shop (public):** FAB → `RequestListingModal` → submit (status=pending) → admin approves in `RequestsTab` → real shop created with FK linkage to `submitter_user_id` (`docs/patches/2026-05-19_shop_requests_submitter.sql`).
3. **Claim my shop (shopkeeper):** Sign in → open shop → "Claim" → claim queued → admin approves → ownership row in `shop_owners` → `/my-shop` shows shop.
4. **Admin moderation:** Login at `/admin/login` → AdminDashboard → review requests / claims / shops / categories / quality issues.

---

## 6. Architecture

```text
 React 18 + Vite 5 + TS 5
        │
 react-router-dom v6 ──► Pages ──► Components (shadcn/ui + Radix)
        │                                    │
 React Query v5 ◄────── hooks/ + lib/  ──────┘
        │
 @supabase/supabase-js ──► Supabase (PostgreSQL + Storage + Auth)
                              │
                              ├─ Tables: shops, categories, shop_categories,
                              │          shop_engagement, shop_requests,
                              │          user_roles, profiles, shop_owners,
                              │          shop_claims, banners, shop_bookmarks
                              ├─ RLS: per-table, role-checked via has_role()
                              ├─ RPCs: assign/revoke shop_owner, approve/reject claims,
                              │          increment_banner_view/click, refresh_engagement_stats
                              └─ Storage: shop-images (public bucket)
```

- **Confirmed** — Pure client-side React SPA; no server functions. Heavy lifting handled by Postgres RLS + RPCs.
- **Confirmed** — Supabase client is hardcoded to an external project (`src/integrations/supabase/client.ts`) with a comment noting the Lovable Cloud `.env` is auto-managed and reverts.
- **Confirmed** — Build pipeline runs `generate-sitemap` and `prerender` scripts (`package.json` scripts).
- **Inferred** — Designed around React Query as cache; manual fetch-and-merge instead of native PostgREST embeds in many places (noted in `roles-and-ownership` memory).

---

## 7. Codebase Quality

| Aspect | State | Evidence |
|---|---|---|
| Folder structure | Clear: `pages/`, `components/`, `components/admin/`, `components/banners/`, `components/shared/`, `hooks/`, `lib/`. | `src/` listing |
| Type safety | TypeScript everywhere; external Supabase types are deliberately permissive (`external-types.ts`). | *Confirmed* |
| File size discipline | Mixed. Top offenders: `Home.tsx` 1104, `Shops.tsx` 975, `MyShop.tsx` 830, `ShopDetail.tsx` 726, `RequestListingModal.tsx` 718, `UserMenuDrawer.tsx` 617. | `wc -l` output |
| Tests | Minimal — `src/test/example.test.ts` + setup; vitest configured. | *Confirmed* |
| Linting | ESLint v9 + typescript-eslint configured. | `eslint.config.js` |
| Internal docs | Strong: `DOCUMENT.md`, `V2_DOC_CHANGES.md`, `docs/AUTH_WIREUP.md`, `docs/patches/*`, `supabase/master_schema.sql`, plus `.agents/research/` reports. | *Confirmed* |
| Memory/knowledge files | `mem/features/roles-and-ownership.md` captures non-obvious invariants. | *Confirmed* |

---

## 8. Tech Stack

- **Framework:** React 18, Vite 5, TypeScript 5.
- **Styling:** Tailwind v3 + shadcn/ui (Radix primitives), `tailwind-merge`, `class-variance-authority`, `tailwindcss-animate`, `@tailwindcss/typography`.
- **Routing:** `react-router-dom` v6.
- **Data:** `@tanstack/react-query` v5, `@supabase/supabase-js` v2.
- **Forms / validation:** `react-hook-form`, `zod`, `@hookform/resolvers`.
- **UX libs:** `sonner` (toasts), `vaul` (drawer), `cmdk`, `embla-carousel-react`, `react-day-picker`, `react-easy-crop`, `react-helmet-async`, `recharts`, `fuse.js`, `input-otp`.
- **Build extras:** `lovable-tagger`, `jszip`, `tsx`, `wrangler.jsonc` (Cloudflare).
- **Backend:** Supabase (PostgreSQL + Storage + Auth).
- **No** AI provider, no payments SDK, no analytics SDK in `src/` (*Confirmed* via grep).

---

## 9. Database

**Core tables** (`supabase/master_schema.sql` + patches):

| Table | Purpose | Notes |
|---|---|---|
| `categories` | Business types | `is_active` for soft-hide |
| `shops` | Main directory | `slug` unique, `amenities text[]`, lat/lng, hours as text "HH:MM" |
| `shop_categories` | Many-to-many join | Composite uniqueness `(shop_id, category_id)` |
| `shop_engagement` | Call/WhatsApp/Maps taps | Public INSERT, admin/owner-only SELECT |
| `shop_requests` | Public "list my shop" queue | `status pending/approved/rejected`, optional `submitter_user_id` |
| `user_roles` | Roles (admin/shopkeeper/user) | Checked via SECURITY DEFINER `has_role()` |
| `profiles` | PII (full_name, phone) | Restricted SELECT; `profiles_public` view exposes id+name |
| `shop_owners` | Many shops per shopkeeper | Admin-managed via RPC |
| `shop_claims` | Claim queue | Rate-limited via trigger (1 pending/(user,shop); 3/24h; 3/h overall) |
| `shop_bookmarks` | User favorites | RLS scoped to `auth.uid()` |
| `banners` | Ads | Live-only public read; admin-only writes; counter RPCs |

**Strengths**
- *Confirmed* — RLS enabled on every public table; explicit `GRANT`s in patches.
- *Confirmed* — `has_role(uid, role)` is SECURITY DEFINER and used inside RLS — avoids recursion (matches the platform guideline).
- *Confirmed* — Trigger-enforced invariants: shop slug generation, claim rate-limit, owner-column guard (shopkeepers cannot edit `is_verified/is_active/slug/category_id`).
- *Confirmed* — `set_updated_at` triggers on all editable tables.

**Weaknesses / debt**
- *Confirmed* — `shops.category_id` is deprecated but retained for compat (memory note); two sources of truth for category.
- *Confirmed* — `opening_time/closing_time` are `text` ("09:00"), not `time` — works, but pushes parsing into the client (`lib/shopUtils.ts`).
- *Confirmed* — `banners` `start_date/end_date` use UTC vs local-date mismatch (bug #12 in bug-prospector report).
- *Inferred* — `shop_engagement` will grow unbounded; no rollup/retention policy.
- *Inferred* — `keywords text` (comma-separated) is fragile; a `text[]` + GIN would be better long-term.

---

## 10. APIs / External Surface

- No custom server APIs. All client→backend traffic is `@supabase/supabase-js` (PostgREST + Realtime + Storage + Auth).
- Public RPCs callable from client: `has_role`, `is_shop_owner`, `shop_is_claimed`, `get_trending_shops`, `increment_banner_view`, `increment_banner_click` (*Confirmed* in patches).
- Admin RPCs (require admin internally): `assign_shop_owner`, `revoke_shop_owner`, `approve_shop_claim`, `reject_shop_claim`, `refresh_engagement_stats`.
- External integrations: Google Maps (browser key in `.env`), Supabase Storage (`shop-images` public bucket).

---

## 11. Security

**Strong:**
- *Confirmed* — Roles stored in separate `user_roles` table (no `is_admin` on profiles).
- *Confirmed* — `EXECUTE` revoked from anon/authenticated on internal SECURITY DEFINER functions; only the necessary ones are granted (`docs/patches/2026-05-03_db_patch.sql`).
- *Confirmed* — Public INSERT policies on `shop_requests` and `shop_engagement` use `WITH CHECK` that constrains shape and status, not `(true)`.
- *Confirmed* — Claim rate-limiting in DB trigger; not relying on client.
- *Confirmed* — `shops_with_claim` view uses `security_invoker = on`.

**Caveats:**
- *Confirmed* — Supabase URL + anon key are hardcoded in source (`integrations/supabase/client.ts`). This is normal for the anon key, but means key rotation needs a code deploy.
- *Confirmed* — `shop-images` bucket is public + listable (intentional, documented in patch comments).
- *Confirmed* — Bug-prospector finding #2: `toast()` is called during render in `ProtectedRoute` — not a security bug, but causes React warnings on auth transitions.
- *Inferred* — No CSP headers or rate-limiting at edge layer (client SPA only).
- *Recommendation* — Enable Supabase "Leaked Password Protection" toggle (noted as a remaining linter warning in the 2026-05-03 patch).

---

## 12. Performance & Caching

- React Query handles client-side caching of shop lists, categories, banners.
- Large pages (`Home` 1104 LOC, `Shops` 975 LOC) are not code-split (`React.lazy`) — first-load JS likely heavier than needed.
- Image compression done client-side to WebP (`lib/imageUtils.ts`) before upload — good.
- `useTranslationsCache` + `translateApi.ts` add a per-locale translation cache.
- Prerender script (`scripts/prerender.ts`) runs at build time — *Inferred* SEO benefit for static routes.
- *Recommendation* — Lazy-load admin routes (`AdminDashboard`, `MyShop`) via `React.lazy` + `Suspense`; they are large and only used by a fraction of users.

---

## 13. Scalability

- **Current scale fit:** Excellent for a single town (hundreds to low thousands of shops, tens of thousands of engagement events per month).
- **Single-tenant assumption baked in:** No `city_id` / tenant column on shops; cross-town would require schema rework.
- **Engagement table:** unbounded growth; needs a monthly rollup or retention policy as the product ages.
- **Realtime:** `2026-06-12_realtime_my_shop.sql` patch hints at realtime subscriptions for `/my-shop`; fine at current scale, watch fan-out cost.

---

## 14. UX

- *Confirmed* mobile-first: bottom-sheet filters, FAB-launched modals, AM/PM time picker, image crop, location map picker, sticky bookmarks.
- *Confirmed* bilingual EN/MR with a runtime switcher; Marathi backfill admin tool exists.
- *Confirmed* "no result" / empty states and a translated error-page set (`/error/400…503`).
- *Inferred* gaps: no PWA install prompt visible; no offline list cache; no skeleton-shimmer on every page (mentioned in `index.css` design tokens but coverage unverified).

---

## 15. Project-Specific Intelligence (Directory + Local-Civic playbook)

Applying the **directory/listings** playbook and the **local-civic** lens:

| Lens | State |
|---|---|
| Listing acquisition | ✓ Public request flow + admin approval + CSV import. *Confirmed.* |
| Listing freshness | ⚠ No automatic "verify this is still open" loop. *Inferred gap.* |
| Trust signals | ✓ Verified badge, claimed badge, owner-edited content. *Confirmed.* |
| Direct-action CTAs | ✓ Call / WhatsApp / Maps with tap tracking. *Confirmed.* |
| Search forgiveness | ✓ Fuse.js fuzzy search (`lib/fuzzySearch.ts`). *Confirmed.* |
| Local language | ✓ Marathi UI + per-shop Marathi mirror field. *Confirmed.* |
| Civic-utility surface | ✗ No civic info (emergency contacts, municipal notices, prayer/temple times, transport). Optional. *Recommendation.* |
| Owner self-service | ✓ `/my-shop` + claim flow. *Confirmed.* |
| Discovery breadth | ✓ Categories + area filtering. *Confirmed.* |
| Ad inventory | ⚠ Banner system exists but no rate card / billing. *Confirmed in code, missing in process.* |

---

## 16. Missing / Incomplete

- *Confirmed* — 13 bugs already triaged in `.agents/research/2026-06-13-bug-prospector-full-codebase.md` (5 Critical, 5 High, 3 Medium). Most are 1-file trivial fixes.
- *Confirmed* — No automated tests beyond a stub.
- *Inferred* — Banner module has no admin reporting page beyond view/click counters on the table.
- *Inferred* — No billing/invoicing for banner advertisers.
- *Inferred* — No PWA manifest install prompt; manifest exists (`public/manifest.json`) but install UX unverified.
- *Inferred* — No sitemap-driven SEO check or structured data (JSON-LD `LocalBusiness`) on `ShopDetail` (worth checking — would significantly help Google).

---

## 17. Risk Register

| Risk | Likelihood | Impact | Mitigation |
|---|---|---|---|
| Auth recovery race (bug #1) blocks password reset | High | High | Apply fix from bug report |
| Hung image-upload promise (bug #3) freezes flows | Medium | High | Add `img.onerror` |
| Listing submits without photo (bug #4) → bad data quality | High | High | Bail on upload failure |
| Banner UTC/local date mismatch (bug #12) misfires schedules | Medium | Medium | Normalize to local date strings |
| Engagement table unbounded growth | Medium (long-term) | Medium | Monthly rollup + retention |
| `shops.category_id` vs `shop_categories` divergence | Medium | Medium | Drop legacy column after audit |
| Hardcoded Supabase URL/key in source | Low | Low | Move to env at deploy time |
| Single town hardcoded assumptions | Low (today) | High (if expanding) | Schema refactor before multi-city |

---

## 18. Business Potential & Monetization Audit

- **Moat:** Local-language, local-area, owner-claimed listings are genuinely defensible at the town level — Google Maps does not replicate the curated + Marathi + direct-WhatsApp experience.
- **Monetization today:** Banner ads only. No subscription, no featured-listing fee, no lead-fee model implemented.
- **Adoption reality:** Heavy admin workload (request approval, CSV import, data quality). Owner self-service exists but adoption depends on outreach off-platform.
- *Recommendation* — Add a "Featured Shop" paid tier reusing the existing `is_verified` + sort-weight pattern. Low-risk monetization that fits the doctrine.
- *Recommendation* — Add `LocalBusiness` JSON-LD on `ShopDetail` to capture Google search demand.

---

## 19. Suggested Roadmap (stage-based)

**Stage 1 — Stabilize (1–2 weeks).** Apply the 5 Critical fixes from the bug-prospector report. Add `img.onerror`, fix `ResetPassword`, gate the `RequestListingModal` submit on photo success, finally-unblock the admin Shop modal, fix UPSERT conflict target.

**Stage 2 — Hygiene (2–4 weeks).** Apply remaining High/Medium fixes. Lazy-load admin routes. Add JSON-LD on `ShopDetail`. Add a minimal Vitest suite for `shopUtils`, `csvUtils`, `imageUtils`, and the banner store.

**Stage 3 — Growth surfaces (1–2 months).** Featured Shop tier, banner reporting dashboard, owner outreach playbook, engagement-table rollup job.

**Stage 4 — Optional civic layer.** Emergency contacts, municipal notices, transport. Only if the town wants it; aligns with the "hyperlocal hub" arc.

---

## 20. Brutal Reality Check

- The product is **technically sound for what it is** and the doctrine in `<project-knowledge>` is unusually disciplined for a Lovable project — that's a meaningful asset.
- It is **not yet a business**: there is no revenue mechanism beyond banners and no growth loop beyond admin-curated CSV imports.
- Five Critical bugs are sitting in a triage file from June 13. They have not been fixed yet. That is the single biggest credibility risk.
- File sizes (1000+ LOC pages) will start to bite within two more feature cycles. Refactor before they cross 1500.
- The Marathi translation cache + banner system + claims + bookmarks are real complexity that exceeds what a one-town directory strictly needs. Resist adding more until Stage 1 is done.

---

## 21. Investor-Style Review (one paragraph)

A well-built, defensible hyperlocal directory in a niche too small for Google and too operational for a generic marketplace. The team has shown discipline (clear doctrine, real RLS, real migrations, real bug triage). To be investable it needs (a) the bug debt closed, (b) a revenue mechanism beyond banners, and (c) a credible path from "one town" to "a repeatable town playbook" — the latter requires schema work that has not started. Strong founder/operator signal; weak commercial signal today.

---

## 22. Final Verdict

| Category | Score |
|---|---:|
| Product clarity            | 9 / 10 |
| Engineering quality        | 7 / 10 |
| Security posture           | 8 / 10 |
| Data model                 | 7 / 10 |
| UX (mobile-first)          | 8 / 10 |
| Scalability headroom       | 6 / 10 |
| Test coverage              | 2 / 10 |
| Documentation              | 9 / 10 |
| Business model maturity    | 4 / 10 |
| Risk management            | 6 / 10 |

- **Project Health Score:** 72 / 100
- **Success Probability (as a one-town directory):** High (75%)
- **Success Probability (as a scalable multi-town product):** Low–Medium (30%) without targeted refactor
- **Risk Level:** Medium (driven by unresolved Critical bugs, not architecture)
- **Development Maturity:** Production-grade single-town SPA
- **Overall Recommendation:** **Ship the Stage 1 fixes before any new feature.** Then pursue Featured Shops + SEO before any multi-city ambition.

---

## 23. Top 10 Priorities (do these next, in order)

1. Fix `ResetPassword` recovery race (bug #1).
2. Add `img.onerror` to `compressImage` (bug #3).
3. Block `RequestListingModal` submit when photo upload fails (bug #4).
4. Wrap admin `ShopModal` dupe-check in try/finally to unlock the form (bug #5).
5. Move `toast()` out of `ProtectedRoute` render path (bug #2).
6. Correct `MasterImportModal` upsert `onConflict` for `shop_categories` (bug #6).
7. Normalize banner `start_date/end_date` to local-date everywhere (bug #12).
8. Lazy-load `AdminDashboard` and `MyShop` via `React.lazy`.
9. Add `LocalBusiness` JSON-LD to `ShopDetail` for SEO.
10. Add a Vitest suite covering `shopUtils`, `csvUtils`, `imageUtils`, banner date logic.

*— End of audit —*