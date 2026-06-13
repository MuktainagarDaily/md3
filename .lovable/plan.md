# Banner ads — fix category slot + expand placements

## Part A — Fix "category inline not showing"

**Root cause (not a code bug):** there is currently no banner row with `placement='category_inline'` in the database. The slot on `/shops?category=X` renders correctly but has nothing to show. The DB currently has only 3 rows: 1 popup, 1 homepage_inline, 1 shops_inline.

**Fixes:**

1. **Graceful fallback in `BannerSlot`** — accept an optional `fallback?: BannerPlacement` prop. If the primary placement has no live banner, render the fallback placement's first banner. Update `src/pages/Shops.tsx` to always render a single slot:
   ```tsx
   <BannerSlot
     placement={selectedCategories.length === 1 ? 'category_inline' : 'shops_inline'}
     fallback="shops_inline"
     className="mb-3"
   />
   ```
   So when a category is selected but no category_inline banner exists, the generic shops_inline banner shows instead. No more empty slot.

2. **Admin hint** — in `AdvertisementsTab`, when a placement group is empty show a one-line muted hint ("No banner yet — this slot will fall back to Shops inline" for category_inline) so admins understand the relationship.

No DB / schema / RLS changes for Part A.

---

## Part B — New banner placements (brainstorm)

Goal: add **a few high-value, non-annoying** slots. Mobile-first, never two ads stacked, never inside the popup flow, never on auth/admin/error pages.

### New placement values to add to the `placement` enum check
Extend `placement` CHECK constraint and `PLACEMENT_LABELS` with:

| New value | Where it shows | Frequency |
|---|---|---|
| `shops_infeed` | Inside the Shops list, injected after the **3rd** shop card and again after the **8th** card | Max 2 per page view |
| `shop_detail_inline` | On `ShopDetail.tsx`, between the description card and the "Hours / Address" block | 1 per detail page |
| `home_bottom` | On `Home.tsx`, just above the "Recently Added" section | 1 per home visit |
| `saved_inline` | On `SavedShops.tsx`, above the saved list (only if user has ≥3 saves so empty state stays clean) | 1 |

Skipped on purpose (low value or hurts UX):
- MyShop dashboard (shopkeeper-only, not a public surface)
- Error / 404 pages
- Auth / Reset Password
- Admin pages
- Inside the popup (popup is already an ad)
- Between every shop (too spammy — only 3rd & 8th)

### In-feed rendering (`shops_infeed`)
- New tiny component `ShopsFeedAd` that wraps `InlineBanner` in a list-item-shaped card matching shop card width and a subtle "Sponsored" label (reuse existing "Ad" pill).
- In `Shops.tsx`, after building the paginated list, inject the ad at indices `[2, 7]` (0-based) **only on page 1**, and only if the page has ≥4 shops (so short result pages don't get crowded).
- Use the same `BannerSlot` mechanic with placement `shops_infeed`, fallback `shops_inline`.
- Cap to one IntersectionObserver view per render (existing `InlineBanner` already de-dupes per session).

### `shop_detail_inline`
- Single `<BannerSlot placement="shop_detail_inline" fallback="homepage_inline" className="my-4" />` between the description card and the hours/address block in `ShopDetail.tsx`.
- Skip rendering if the user is the owner of that shop (no point showing an ad to the owner) — check via existing `is_shop_owner` hook/state already used on that page.

### `home_bottom`
- `<BannerSlot placement="home_bottom" fallback="homepage_inline" className="my-5" />` placed above "Recently Added" on `Home.tsx`.
- If the same banner is already showing in the existing `homepage_inline` slot above, suppress the bottom render (BannerSlot can take an optional `excludeIds?: string[]` prop, or simply compare placement — keep it simple: just don't fall back to homepage_inline if a homepage_inline banner is already mounted higher on the page via a tiny module-level Set keyed by banner id, cleared on route change).

### `saved_inline`
- One slot on `SavedShops.tsx`. Renders only when `savedShops.length >= 3`.

---

## Part C — DB / SQL changes

One SQL patch file: `docs/patches/2026-06-13_banner_placements.sql` (+ matching migration).

```sql
-- Extend allowed placements
ALTER TABLE public.banners DROP CONSTRAINT IF EXISTS banners_placement_check;
ALTER TABLE public.banners ADD CONSTRAINT banners_placement_check
  CHECK (placement IN (
    'popup',
    'homepage_inline',
    'shops_inline',
    'category_inline',
    'shops_infeed',
    'shop_detail_inline',
    'home_bottom',
    'saved_inline'
  ));
```

No new tables, no new RLS, no new RPCs — the existing `banners` table, policies, `reorder_banners`, `increment_banner_view`, and `increment_banner_click` cover the new placements.

After approval the regenerated types file will pick up the broadened type.

---

## Part D — Code changes (summary)

- `src/lib/banners/types.ts` — extend `BannerPlacement` union + `PLACEMENT_LABELS` with the 4 new entries.
- `src/components/banners/BannerSlot.tsx` — add `fallback?: BannerPlacement` prop and a module-level "rendered ids per route" Set so the same banner doesn't render twice on one page.
- `src/components/admin/AdvertisementsTab.tsx` — group the 4 new placements; empty-group hint line.
- `src/components/admin/BannerModal.tsx` — placement dropdown picks up the new values automatically via `PLACEMENT_LABELS`.
- `src/pages/Shops.tsx` — single slot with category→shops fallback; in-feed injection at indices 2 and 7 on page 1.
- `src/pages/ShopDetail.tsx` — one inline slot (suppressed for owners).
- `src/pages/Home.tsx` — bottom slot above Recently Added.
- `src/pages/SavedShops.tsx` — slot when ≥3 saved.

## Out of scope
- Frequency capping across sessions beyond the existing per-session view de-dupe.
- Per-category banner targeting (today `category_inline` is shared across all categories — a later phase could add a `category_id` column).
- Banner A/B testing, scheduling beyond start/end date, geo targeting.
