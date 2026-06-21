## Goal
Add a "Related Shops" section near the bottom of the Shop Detail page that surfaces other shops sharing at least one category with the current shop, in a horizontal scroll strip.

## Placement
- Inside `src/pages/ShopDetail.tsx`, just before the closing `</main>` (~line 552), after the existing detail content and before the footer area.
- Section heading: "Related Shops" (i18n key `shopDetail.relatedTitle`, Marathi `संबंधित दुकाने`), with a subtle muted-foreground subtitle "More in {category name}" when one primary category exists.

## Data fetching
- New `useQuery` keyed by `['related-shops', shop.id, primaryCategoryIds]`.
- Query: fetch shops where `shop_categories.category_id IN (current shop's active category ids)`, `is_active = true`, `id != current shop id`, limit 12, ordered by `is_open desc, updated_at desc`.
- Skip the query entirely when the current shop has no active categories → section hidden.
- Same select shape as the main shops list so existing `ShopCard` works without changes.

## UI
- Horizontal scroll container: `flex gap-3 overflow-x-auto snap-x snap-mandatory pb-2 -mx-4 px-4` (mobile-first; bleeds to edge so cards peek).
- Each card wrapped in `min-w-[78%] sm:min-w-[42%] lg:min-w-[280px] snap-start` so one-and-a-bit cards show on mobile, more on desktop.
- Reuse existing `ShopCard` component — no new card variant.
- Loading: 3 skeleton blocks matching card dimensions.
- Empty (no related shops returned): hide the entire section (no empty state shown).
- Hide the section while the current shop is loading or errored.

## i18n
- Add keys to `src/i18n/en.json` and `src/i18n/mr.json`:
  - `shopDetail.relatedTitle` — "Related Shops" / "संबंधित दुकाने"
  - `shopDetail.relatedSubtitle` — "More shops in {category}" / "{category} मधील आणखी दुकाने"

## Scope guardrails (per project rules)
- Public, active-only filtering preserved (`is_active=true`, exclude inactive categories implicitly via current shop's active categories).
- No new DB migration — uses existing tables and RLS.
- No changes to ShopCard, routing, or backend logic.
- Mobile-first horizontal scroll; no carousel library added.

## Files to edit
1. `src/pages/ShopDetail.tsx` — add query + render block before `</main>`.
2. `src/i18n/en.json` — 2 new keys.
3. `src/i18n/mr.json` — 2 new keys.
