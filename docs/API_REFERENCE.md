# API Reference

> The app has **no edge functions**. All "API" calls are direct PostgREST + RPC calls via the Supabase JS client (`src/integrations/supabase/client.ts`), plus Supabase Auth and Storage.

## Convention

| Notation | Meaning |
|---|---|
| `from(t).select/insert/update/delete` | Auto-generated PostgREST endpoint, gated by RLS |
| `rpc(fn, args)` | Server function call (`POST /rest/v1/rpc/<fn>`) |
| `storage.from('bucket')` | Storage REST API |
| `auth.*` | Supabase Auth REST + JWT mgmt |

## RPC Endpoints (13 distinct in DB; 10 called from `src/`)

| RPC | Args | Returns | Auth requirement | Called from |
|---|---|---|---|---|
| `approve_shop_claim` | `claim_id uuid` | void | admin (RLS internal; anon EXECUTE revoked) | `admin/InboxTab.tsx` |
| `reject_shop_claim` | `claim_id uuid, reason text?` | void | admin | `admin/InboxTab.tsx` |
| `assign_shop_owner` | `shop_id uuid, user_id uuid` | void | admin | `admin/InboxTab.tsx` |
| `revoke_shop_owner` | `shop_id uuid, user_id uuid` | void | admin | `admin/InboxTab.tsx` |
| `reorder_banners` | `ids uuid[]` | void | admin | `lib/banners/store.ts` |
| `increment_banner_view` | `id uuid` | void | public (SECURITY DEFINER) | `lib/banners/store.ts` (fire-and-forget) |
| `increment_banner_click` | `id uuid` | void | public (SECURITY DEFINER) | `lib/banners/store.ts` (fire-and-forget) |
| `shop_is_claimed` | `shop_id uuid` | boolean | public | `pages/ShopDetail.tsx` |
| `claim_first_admin` | none | text/json | one-shot bootstrap | (not currently grepped in `src/`; available for first-admin setup) |
| `search_shops` | `q text, lim int` | rows | public (SECURITY INVOKER, RLS-safe) | *(present in DB; not called from client — Fuse.js used instead)* |
| `get_trending_shops` | `lim int` | rows | public (SECURITY DEFINER) | *(present in DB; not called from client)* |
| `refresh_engagement_stats` | none | void | admin | *(present in DB; admin-callable via SQL editor)* |
| `get_shops_page` (2026-07-15) | `q text, category_id uuid, area text, page_size int, page int` | slim shop rows | public (SECURITY INVOKER; RLS enforced) | *(present in DB; not yet consumed by client — see `TECHNICAL_DEBT.md > m-Pulse rollout`)* |
| `get_category_shop_counts` (2026-07-15) | none | `(category_id, shop_count)` rows | public (SECURITY INVOKER; reads materialized `category_shop_counts`) | *(present in DB; not yet consumed by client)* |
| `reprocess_shop_image` (2026-07-15) | `shop_id uuid` | void | admin (EXECUTE granted to `authenticated`; body checks `has_role('admin')`) | *(marker RPC for the pending image-compression backfill tool)* |

## Tables Accessed via `.from()` (frequency-ranked)

| Rank | Table | Primary operations | Auth gate |
|---|---|---|---|
| 1 | `shops` | CRUD (admin), read (public), owner UPDATE w/ concurrency lock | public SELECT; authenticated write; owner-guard trigger on UPDATE |
| 2 | `categories` | Read (public), CRUD (admin) | public SELECT; authenticated write |
| 3 | `shop_categories` | Junction CRUD, merge | public SELECT; authenticated INSERT/DELETE |
| 4 | `shop_requests` | Public INSERT, admin CRUD, realtime SELECT | public INSERT (rate-limited via validation); auth SELECT/UPDATE/DELETE |
| 5 | `profiles` | Select locale, name, phone | self/admin/owner-context only |
| 6 | `banners` | Admin CRUD, public live SELECT | public SELECT (with is_active filter); admin write |
| 7 | `shop_translations` | Admin upsert, user SELECT | public SELECT; admin write |
| 8 | `shop_engagement` | Public INSERT (tap), admin SELECT | anon INSERT; auth SELECT |
| 9 | `category_translations` | Admin upsert, user SELECT | public SELECT; admin write |
| 10 | `shop_owners` | Admin SELECT, write via RPC | admin SELECT |
| 11 | `shop_claims` | INSERT (auth), admin SELECT/UPDATE | auth INSERT (rate-limited by trigger); admin read/write |
| 12 | `shops_with_claim` (view) | Public SELECT (security_invoker) | public via underlying RLS |
| 13 | `user_roles` | SELECT on login | via `has_role` DEFINER |
| 14 | `shop_bookmarks` | User CRUD | self only |
| 15 | `translation_cache` | Lookup + upsert | public read/write |

## Storage Endpoints (single bucket: `shop-images`)

| Operation | Path | Auth |
|---|---|---|
| `upload(path, file)` | `<slug>.webp` | authenticated |
| `upload(path, file)` | `banners/<uuid>.webp` | admin (via app code; storage policy = authenticated) |
| `upload(path, file)` | `request-<slug>.webp` | anon allowed (storage policy `ILIKE 'request-%'`) |
| `getPublicUrl(path)` | any | public |
| `remove([paths])` | any | authenticated |
| `move(from, to)` | rename on request approval | authenticated |
| `list(prefix)` | for storage audit | authenticated |

## Auth Endpoints (via `supabase.auth`)

| Method | Called from | Purpose |
|---|---|---|
| `signInWithPassword({email, password})` | `useAuth.tsx`, `Auth.tsx` | Sign-in |
| `signUp({email, password, options.data})` | `useAuth.tsx`, `Auth.tsx` | Sign-up; `options.data.full_name` flows to `profiles` via trigger |
| `signOut()` | `useAuth.tsx` | Sign-out |
| `resetPasswordForEmail(email, {redirectTo})` | `useAuth.tsx`, `Auth.tsx` | Forgot password |
| `updateUser({password})` | `useAuth.tsx`, `ResetPassword.tsx` | Set new password |
| `onAuthStateChange(cb)` | `useAuth.tsx`, `i18n/index.tsx` | Reactive session listener |
| `getSession()` | `useAuth.tsx`, `i18n/index.tsx`, `banners/store.ts` | Initial session hydration |

## Realtime Channels

| Channel | Tables | Consumer |
|---|---|---|
| `postgres_changes` on `public.shops` row | `shops` | `MyShop.tsx` (live owner updates) |
| `postgres_changes` on `public.shop_requests` (own rows) | `shop_requests` | `MyShop.tsx > MyRequestsCard` |

Both tables are in `supabase_realtime` publication with `REPLICA IDENTITY FULL` (migration `2026-06-12_realtime_my_shop.sql`).

## External APIs

| Service | Used for | Where |
|---|---|---|
| **Google Maps JS API** | Map picker, reverse geocode, directions URLs | `LocationMapPicker`, `mapsUtils.ts` (key: `VITE_LOVABLE_CONNECTOR_GOOGLE_MAPS_BROWSER_KEY`) |
| **MyMemory Translation API** | EN↔MR translation (free tier) | `translateApi.ts` (cached 3-tier; no API key) |

## MCP tools (2026-07-08)

Exposed at `POST https://fhlaqgzensagjangkpop.supabase.co/functions/v1/mcp` (MCP Streamable HTTP; requires `Accept: application/json, text/event-stream`). **OAuth 2.1 protected** — callers sign in via Supabase Auth (dynamic client registration enabled). Consent page: `/.lovable/oauth/consent`. Issuer: `https://fhlaqgzensagjangkpop.supabase.co/auth/v1`, accepted audience: `authenticated`. All tools are **read-only** and restricted to `is_active=true` rows.

| Tool | Input | Returns |
|---|---|---|
| `search_shops` | `{ query: string, limit?: 1..50 }` | Active shops matching name/description ILIKE. |
| `get_shop` | `{ slug: string }` | Full shop row + categories. |
| `list_categories` | `{}` | Active categories. |
| `get_bus_timetable` | `{ destination?: string }` | Bus departures, optional destination filter. |

Source of truth: `src/lib/mcp/tools/*.ts`. Manifest: `.lovable/mcp/manifest.json`.
