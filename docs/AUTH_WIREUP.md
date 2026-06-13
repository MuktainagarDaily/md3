# Auth Wireup — DONE ✅

This file documents the auth + roles system that's now wired up in code and database. **No manual setup is required.**

---

## Roles

Three roles defined in `public.app_role`:

| Role | What they can do |
|------|------------------|
| `admin` | Full access: manage shops, categories, requests, claims, owners. |
| `shopkeeper` | Edit only the shops they own (via `/my-shop`). View their engagement analytics. Cannot toggle verification, active state, slug, or category. |
| `user` | Default role on signup. Can claim shops. |

The first admin (`harshking5305@gmail.com`) is auto-promoted by the migration. To promote another user later:

```sql
INSERT INTO public.user_roles (user_id, role)
SELECT id, 'admin' FROM auth.users WHERE email = 'someone@example.com'
ON CONFLICT (user_id, role) DO NOTHING;
```

---

## Tables

- `profiles` — auto-created on signup (full_name, phone).
- `user_roles` — `(user_id, role)` unique.
- `shop_owners` — many-to-many between shops and users; one user can own many shops.
- `shop_claims` — public claim queue: `pending | approved | rejected`.

---

## RPCs (admin-only, `SECURITY DEFINER`)

- `assign_shop_owner(shop_id, user_id)` — direct assign + grant `shopkeeper` role.
- `revoke_shop_owner(shop_id, user_id)` — removes ownership; strips role if user owns nothing else.
- `approve_shop_claim(claim_id)` — runs `assign_shop_owner` + marks claim approved.
- `reject_shop_claim(claim_id, notes)` — marks claim rejected.

Each RPC checks `has_role(auth.uid(), 'admin')` internally and raises if not admin.

---

## RLS summary

- `shops` — public read; admins insert/delete; admins or owners update (with column guard preventing non-admins from changing `is_verified`, `is_active`, `slug`, `category_id`).
- `categories`, `shop_categories` — public read; admins write.
- `shop_requests` — public insert; admins read/update/delete.
- `shop_engagement` — public insert; admins or owner-of-shop read.
- `shop_claims` — user inserts own pending claim, reads own; admins read/update all.
- `user_roles` — user reads own; admins manage all.
- `profiles` — **restricted read** (self / admin / shop-owner-context). Use the `profiles_public` view (id, full_name only) for any anon-safe reads.

---

## Frontend wiring

- `useAuth()` exposes `user, session, role, roles[], isAdmin, isShopkeeper, signIn/signUp/resetPassword/updatePassword/signOut, refreshRoles`.
- `<ProtectedRoute requireRole="admin">` and `requireRole="shopkeeper"` gate `/admin` and `/my-shop` respectively.
- `UserMenuDrawer` shows **Admin Dashboard** for admins and **My Shop** for shopkeepers (and admins).
- `ClaimShopModal` (on shop detail pages) lets logged-in users submit a claim.
- Deep link `/auth?next=/shop/<slug>&claim=1` opens the claim modal automatically after sign-in.

---

## Auth provider settings (Cloud → Users → Auth Settings)

- **Site URL**: production URL.
- **Redirect URLs**: add `<your-domain>/reset-password` and `http://localhost:8080/reset-password`.
- **Confirm email**: leave on for production. Disable for fast local testing.
- **Password HIBP check**: turn on.

---

## Patch — `shop_is_claimed` helper (2026-05-01)

The public Shop Detail page needs to know whether a shop has any owner so
it can show a **"This shop has been claimed"** badge and hide the
"Claim it" button — without exposing rows from the protected
`shop_owners` table to anonymous visitors.

Run this SQL once in Cloud → SQL editor:

```sql
CREATE OR REPLACE FUNCTION public.shop_is_claimed(_shop_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.shop_owners WHERE shop_id = _shop_id
  );
$$;

GRANT EXECUTE ON FUNCTION public.shop_is_claimed(uuid) TO anon, authenticated;
```

Until applied, the page falls back to a direct count (visible only to
admins/owners under existing RLS), so the badge will not appear for
anonymous visitors. After applying, the badge works for everyone.

---

## Patch — Claim rate limits + ownership FKs (2026-05-02)

**FKs added** so admin Owners and Pending Claims joins resolve correctly:
- `shop_owners.shop_id → shops.id` (CASCADE)
- `shop_owners.user_id → profiles.id` (CASCADE)
- `shop_claims.shop_id → shops.id` (CASCADE)
- `shop_claims.user_id → profiles.id` (CASCADE)

**Anti-spam trigger** `trg_shop_claims_rate_limit` (BEFORE INSERT on `shop_claims`).
Admins are exempt. For non-admins:

| Limit | Window | Message |
|---|---|---|
| 1 pending claim per (user, shop) | — | "You already have a pending claim for this shop." |
| 3 claims per (user, shop) | 24h | "Too many claim attempts for this shop. Please try again tomorrow." |
| 3 claims per user (any shop) | 1h | "Rate limit: please wait a while before submitting more claims." |

`ClaimShopModal` already surfaces `error.message` via toast — no UI change needed.

---

## Patch — `shops_with_claim` view (2026-05-02)

Public shop cards (Home, View All Shops, future discovery sections) need
to show a small **"Claimed"** chip next to the existing Verified chip
when a shop has any owner — without exposing rows from the protected
`shop_owners` table to anonymous visitors.

The frontend now reads list views from `public.shops_with_claim` instead
of `public.shops`. The view exposes every shops column plus an
`is_claimed boolean`. Until this view exists the cards simply omit the
chip (the column reads as undefined and the conditional render skips it).

Run this SQL once in Cloud → SQL editor:

```sql
CREATE OR REPLACE VIEW public.shops_with_claim AS
SELECT
  s.*,
  EXISTS (SELECT 1 FROM public.shop_owners o WHERE o.shop_id = s.id) AS is_claimed
FROM public.shops s;

GRANT SELECT ON public.shops_with_claim TO anon, authenticated;
```

Notes:
- The view inherits row visibility from `public.shops` (public read on
  active shops via existing RLS).
- `EXISTS` runs under the view owner (default `security_invoker = false`),
  so anon users can read the boolean without `SELECT` rights on
  `shop_owners`.
- All write paths (admin/owner mutations) continue to target the base
  `shops` table — no changes needed.
- The Shop Detail page keeps using the existing `shop_is_claimed(uuid)`
  RPC; no change there.
