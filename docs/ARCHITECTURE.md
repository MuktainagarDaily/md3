# Architecture

> Detail document. For business "why", see `PROJECT_BIBLE.md` and `FEATURES.md`.

## Frontend Architecture

### Stack (Confirmed)
| Concern | Library |
|---|---|
| Framework | React 18.3 + TypeScript 5.8 |
| Build | Vite 5.4 + `@vitejs/plugin-react-swc`, dev on port 8080 |
| Router | React Router DOM v6 — `BrowserRouter` + `Routes` |
| Server state | TanStack React Query v5 (`staleTime: 30s`, `gcTime: 5min`, `retry: 1`, `refetchOnWindowFocus: false`) |
| Client state | React Context only (`AuthContext`, `I18nContext`) |
| UI primitives | shadcn/ui (full Radix stack) + lucide-react |
| Styling | Tailwind v3 + `tailwindcss-animate`, `next-themes` |
| Forms | react-hook-form + Zod |
| Charts | Recharts |
| Carousel | Embla Carousel |
| Image crop | react-easy-crop |
| Fuzzy search | Fuse.js v7 (client-side) |
| CSV / ZIP | jszip + custom `csvUtils.ts` |
| SEO | react-helmet-async (`PageSeo` component) |
| Maps | Google Maps JS API + Leaflet |
| Testing | Vitest + @testing-library/react |

### Route Table (`src/App.tsx`)

| Path | Component | Protection | Lazy |
|---|---|---|---|
| `/` | `Home` | public | no |
| `/shops` | `Shops` | public | no |
| `/category/:id` | `CategoryRedirect` | public → `/shops?category=` | no |
| `/shop/:id` | `ShopDetail` | public | no |
| `/bus-timetable` | `BusTimetable` | public | no |
| `/schools` | `Schools` | public | yes |
| `/sections/:key` | `SectionComingSoon` | public | yes |
| `/auth` | `Auth` | public | yes |
| `/reset-password` | `ResetPassword` | public | yes |
| `/admin/login` | `AdminLogin` (→`/auth`) | public | yes |
| `/admin` | `AdminLayout` (nested) | `requireRole="admin"` | yes |
| `/my-shop` | `MyShop` | authenticated | yes |
| `/saved-shops` | `SavedShops` | authenticated | yes |
| `/error/:code` | `ErrorRoute` | public | yes |
| `/.lovable/oauth/consent` (+ `/oauth/consent`, `/~oauth/consent` aliases) | `OAuthConsent` | public | yes |
| `*` | `NotFound` | public | no |

**Admin nested routes** (2026-07-05, driven by `src/components/admin/layout/adminNav.ts`):
`/admin/overview` · `/admin/directory/{shops,categories,inbox,quality}` · `/admin/sections` + `/admin/sections/:key` (bus, schools live; others coming soon) · `/admin/marketing/ads` · `/admin/insights/analytics` · `/admin/system/{data,marathi}`. `AdminLayout` renders `AdminSidebar` + `BranchTabs` + `<Outlet/>`.

`ProtectedRoute` waits on `loading && rolesLoading` before redirecting; unauthorised users land on `/` with a destructive toast.

`HistoryTracker` writes `prevInAppRoute` and `IN_APP_HISTORY_FLAG` to `sessionStorage` so `useSmartBack` can fall back to a sensible parent when no in-app history exists.

### State & data-flow patterns

```
Component
 └─ TanStack Query (useQuery / useMutation)
     └─ supabase.from('table').select/insert/update/delete
         └─ PostgREST + RLS server-side
```

- **Realtime** (Supabase Realtime) on `shops` and `shop_requests` (publication `supabase_realtime`, `REPLICA IDENTITY FULL`). Consumed by `/my-shop`.
- **Optimistic concurrency** (`src/lib/shopConcurrency.ts`): `UPDATE shops … WHERE id=$1 AND updated_at=$2 RETURNING *` — zero rows ⇒ conflict.
- **Translation cache** (`src/hooks/useTranslationsCache.ts`): memory → `localStorage` → `translation_cache` table → MyMemory API.
- **Banner counters** via SECURITY DEFINER RPCs (`increment_banner_view/click`) so anon can write without table access.

### i18n
- `src/i18n/index.tsx`: custom `I18nProvider` + `useT()` hook. EN + MR bundled eagerly.
- Init order: URL `?lang=` → `localStorage['md.locale']` → default `en`.
- Locale applied to `<html lang>`, `body.lang-mr`, `Intl.NumberFormat`.
- DB-stored content translations in `shop_translations`, `category_translations`, `amenity_translations`.

### Theming
- `next-themes` provider; light/dark/system via `src/components/theme-provider.tsx`.

## Backend Architecture

- **Provider:** Supabase project `fhlaqgzensagjangkpop` (external — connected per user instruction; hardcoded in `src/integrations/supabase/client.ts` so Lovable Cloud `.env` resets don't break it). *(Confirmed.)*
- **Edge functions:** **None.** No `supabase/functions/` directory. *(Confirmed.)*
- **Auth:** Supabase Auth — email/password only. No OAuth. JWT in `localStorage`, `autoRefreshToken: true`.
- **DB:** PostgreSQL with RLS on every public table. See `DATABASE_REFERENCE.md`.
- **Storage (2026-07-05, post bucket-split):** four buckets — `shop-images` (shops + banners + `claims/…` proofs), `school-images` (admin-only write), `request-images` (public "list a shop" uploads), `banner-images` (private). All runtime code paths flow through `src/lib/storageNaming.ts`.
- **Type safety nuance:** A single Supabase type file is used: `src/integrations/supabase/external-types.ts` (intentionally permissive `Record<string, AnyTable>` because the external project's schema can't be auto-generated from Lovable). The `app_role` enum is precisely typed inside it and re-exported as `AppRole`. The previously-coexisting Lovable-generated `types.ts` (which described an unrelated scaffold schema) was deleted on 2026-06-26 — see `TECHNICAL_DEBT.md`.

## Data Flow Example — Tap "Call" on a shop

```
User taps Call button (ShopDetail.tsx)
 ├─ window.location.href = `tel:+91...`
 └─ supabase.from('shop_engagement').insert({ shop_id, event_type: 'call' })
     └─ RLS: anon INSERT allowed (write-only)
         └─ Admin later reads via AnalyticsTab (RLS: authenticated SELECT)
             └─ Aggregated client-side; CSV export possible
```

## Security Model

| Layer | Mechanism |
|---|---|
| RLS | Enabled on all 15 live tables. See `DATABASE_REFERENCE.md` §RLS. |
| Role checks | `has_role(uid, role)` SECURITY DEFINER; `is_admin()` no-arg helper. |
| Bootstrap | `claim_first_admin()` SECURITY DEFINER — one-shot first-admin grant. |
| DB triggers | `shops_owner_column_guard` blocks owners from changing `is_verified/is_active/slug/category_id`. `trg_shop_claims_rate_limit` enforces claim rate limits. |
| Client guards | `pickOwnerEditable()` whitelist in `shopConcurrency.ts`; `safeRelativePath()` open-redirect guard. |
| Rate limiting | `rateLimit.ts` — `checkCooldown`, `throttle`, `debounce` (UI-only, NOT security). |
| Input hygiene | Auth page strips control chars + collapses whitespace before Zod validation. |
| Storage | Public read; auth write; anon INSERT only for filenames `ILIKE 'request-%'`. |
| Profiles PII | SELECT restricted to self/admin/owner-context. `profiles_public` view = `(id, full_name)` only. |

## Deployment Model

- **Primary:** Lovable Cloud (built-in).
- **Alt:** `wrangler.jsonc` (Cloudflare Workers, `nodejs_compat`, `src/server.ts` entry) — present but not the primary path.
- **Pre/post-build:**
  - `predev` / `prebuild` → `scripts/generate-sitemap.ts` → fetches active shops + categories from Supabase REST → `public/sitemap.xml` with per-shop `<lastmod>`.
  - `postbuild` → `scripts/prerender.ts` → fetches active shops, writes `dist/shop/<slug>/index.html` with injected `<title>`, OG/Twitter meta, canonical, JSON-LD `LocalBusiness`. **SEO head only**, not full SSR. Falls back gracefully on Supabase outage.
- **PWA (2026-06-28):** `vite-plugin-pwa` (`generateSW`, `registerType: autoUpdate`, `manifest: false` — we keep `public/manifest.json` by hand) emits `/sw.js` with workbox runtime caching: `NetworkFirst` for HTML navigations and Supabase `bus_timetable`/`bus_stand_info` REST GETs (7d), `CacheFirst` for `shop-images` storage URLs (30d), `StaleWhileRevalidate` for Google Fonts. Registration is gated by `src/lib/pwa/register.ts` — never registers in dev, iframes, or Lovable preview hosts, and unregisters any stale `/sw.js` in those contexts.

## Key `src/lib/` Modules

| File | Purpose |
|---|---|
| `banners/flags.ts` | 3-layer ad kill switch (build env, runtime localStorage, per-banner active) |
| `banners/store.ts` | Banner CRUD, upload, dedup, RPC view/click tracking |
| `shopConcurrency.ts` | Optimistic lock; `OWNER_EDITABLE_FIELDS` whitelist |
| `shopUtils.ts` | Open/closed computation from `opening_time`/`closing_time` text |
| `fuzzySearch.ts` | Fuse.js wrapper for shops (EN + MR); consumes `searchSynonyms.ts` for natural-language expansion |
| `searchSynonyms.ts` (2026-07-08) | Curated EN/Hinglish/MR phrase → category-token dictionary; used by `fuzzySearch.ts` |
| `concurrency.ts` (2026-07-01) | Generic `updateWithConcurrency<T>` — `shopConcurrency.updateShopWithConcurrency` delegates here |
| `engagement.ts` | Fire-and-forget `logShopEngagement()` + `canDialTel()`. **Writes `event_type: 'directions'`** — see `DATABASE_REFERENCE.md` naming-drift note |
| `forms/EntityForm.tsx` + `forms/types.ts` (Forge #6) | Declarative form runner used by `SchoolModal` |
| `translateApi.ts` | MyMemory client + 3-tier cache |
| `imageUtils.ts` | Canvas WebP compression |
| `storageNaming.ts` | Storage path conventions, public URL helpers |
| `rateLimit.ts` | `checkCooldown`/`throttle`/`debounce` |
| `mapsUtils.ts` | Google Maps URL builders, coord helpers |
| `uxUtils.ts` | Scroll, focus utilities |
| `error-capture.ts` + `lovable-error-reporting.ts` | Error boundary capture |
| `csvUtils.ts` | CSV parse/stringify |
| `repos/*` | **Per-entity data-access wrappers** (Forge #11, 2026-07-04). `shopsRepo`, `requestsRepo`, `claimsRepo`, `bannersRepo`, `categoriesRepo`, `schoolsRepo`. Additive over raw `supabase.from(...)`; opt-in migration. See `docs/COMPONENT_CATALOG.md > Repository layer`. |
| `mcp/*` | **App-exposed MCP server** (2026-07-04). `defineMcp` entry + `tools/{search-shops,get-shop,list-categories,get-bus-timetable}.ts`. Bundled at build time by `mcpPlugin()` into `supabase/functions/mcp/index.ts` (auto-generated — do not edit). |

## Deployment surface expansion (2026-07-04)

Alongside the SPA bundle, `vite build` now emits a **Deno edge function** at `supabase/functions/mcp/index.ts` (auto-generated). Deploying it exposes a public MCP Streamable HTTP endpoint at `https://fhlaqgzensagjangkpop.supabase.co/functions/v1/mcp`. The endpoint is **read-only, no auth** — each tool queries only `is_active=true` rows through the anon key + RLS. Deploy on every MCP change: `supabase functions deploy mcp --no-verify-jwt --project-ref fhlaqgzensagjangkpop`.
