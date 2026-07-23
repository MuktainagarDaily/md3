# Rating & Review System — UI-Only Plan

**Scope:** Pure presentation layer. No DB, no API, no persistence, no write flows wired to backend. Only React components, layout placements, and mock data hooks so the UI can be reviewed and locked before backend work begins.

Ratings are numeric `0.0 – 5.0` with **one decimal** (e.g. `4.3`). Reviews carry a rating, author, timestamp, and text body.

---

## 1. Shared primitives (new)

Location: `src/components/shared/rating/`

### `RatingStars.tsx`
- Props: `value: number` (0–5, one decimal), `size?: 'xs' | 'sm' | 'md' | 'lg'`, `showValue?: boolean`, `count?: number`.
- Renders 5 stars with fractional fill via a clipped overlay (no half-star hack — supports true `.1` precision).
- Uses `lucide-react` `Star` icon, filled with `hsl(var(--primary))` (matches existing brand gold-ish tone) and muted outline for empty portion.
- Optional trailing text: `4.3 (128)`.
- Pure display, no interactivity.

### `RatingBadge.tsx`
- Compact pill: filled star + number, e.g. `★ 4.3`.
- Variants:
  - `overlay` — solid dark bg with white text, used on shop card image.
  - `inline` — soft `bg-primary/10 text-primary` chip, used in lists.
- Sizes: `sm`, `md`.

### `RatingInput.tsx` (form use only, no submit wiring)
- Interactive 5-star row with hover + tap. Step `0.5` for input (users can't reasonably tap `.1`). Value still displayed with one decimal.
- Keyboard: arrow keys adjust by `0.5`.
- Emits `onChange(value)`. Parent decides what to do — for this plan it just updates local state.

### `RatingBreakdown.tsx`
- 5→1 star horizontal bar chart with counts, used on shop detail reviews section.
- Big number on the left (`4.3`), stars underneath, total review count.

---

## 2. Shop card — placement

File: `src/components/ShopCard.tsx` (via `EntityCard`'s `imageOverlay` / `rightAdornment` slots — no layout rewrite).

- **When shop has an image:** `RatingBadge variant="overlay"` pinned to the **bottom-left of the image** (existing `StatusChip` stays top-right). Uses `EntityCard`'s existing image container; add a new optional `imageOverlayBottomLeft` slot to `EntityCard.tsx` mirroring the existing `imageOverlay` (top-right) implementation.
- **When shop has no image:** small `RatingBadge variant="inline"` appended to the badges row next to Verified/Claimed.
- Hidden entirely when `rating == null` (no "0.0" ghosts).

`CompactShopCard.tsx` gets the same inline badge treatment (no image variant there).

---

## 3. Shop detail page — placement

File: `src/pages/ShopDetail.tsx`.

Three touchpoints, top to bottom:

1. **Header strip** (right under shop name, same row as Verified / Claimed badges): `RatingStars size="sm" showValue count={n}` — tapping scrolls to the reviews section.
2. **Sticky quick-facts card** (existing area with hours / phone): add a "Rating" row showing `★ 4.3` and `128 reviews` linking to `#reviews`.
3. **New `<ReviewsSection/>`** rendered near the bottom, above "Related shops":
   - Anchor `id="reviews"`.
   - Left column (desktop) / top block (mobile): `RatingBreakdown`.
   - Right column: filter bar + review list (see §4).
   - "Write a review" button top-right of the section. Opens `<WriteReviewSheet/>` (UI only — submit button is disabled with a `Coming soon` tooltip; local state only).

---

## 4. Reviews section — filters & list

Component: `src/components/reviews/ReviewsSection.tsx`.

### Filter bar (reuses `QuickFilters` pattern from `src/components/admin/_shared/QuickFilters.tsx` — horizontal pill row, already themed)

Chips:
- `All` (default)
- `Positive` (4–5 ★)
- `Critical` (1–2 ★)
- `Neutral` (3 ★)
- `With photos` (disabled placeholder — no photo upload in this UI pass)
- Sort dropdown at the right end: `Most recent`, `Highest rated`, `Lowest rated`, `Most helpful`.

Selection updates a local `useState`; filtering is done in-memory over the mock list.

### Review card (`ReviewCard.tsx`)
Structure:
```
[avatar] Author name · Verified purchase (optional chip)
         ★★★★☆  4.0 · 3 days ago
         Review body (2-line clamp, "Read more" expands)
         👍 Helpful (12)   ⋯ Report
```
- Avatar: initial-letter circle with themed bg (no image dependency).
- Timestamp uses relative format ("3 days ago"), falls back to date after 30d.
- Helpful button is UI-only (toggles a local counter).
- Long reviews use `line-clamp-2` with an expand toggle.

### Empty & loading states
- Empty: friendly illustration slot + "No reviews yet. Be the first to review this shop." with primary CTA.
- Loading: 3 skeleton review cards.

### Pagination
Show 5 reviews, "Show more" appends 5 more (client-side slice on the mock array).

---

## 5. Mock data (UI-only)

File: `src/lib/mockReviews.ts` (temporary, clearly commented as mock).

- Export `getMockShopRating(shopId): { average: number; count: number; distribution: [c5,c4,c3,c2,c1] } | null`.
- Export `getMockReviews(shopId): Review[]` returning ~8 varied reviews (mix of 5★, 4★, 3★, 2★, 1★, long text, short text, one with "Verified purchase" chip).
- Deterministic per `shopId` (hash → seed) so the same shop always shows the same fake rating during review.
- Callers import from here; when the backend arrives, only this file gets swapped for a real hook.

---

## 6. Design tokens & theming

- Star fill: `hsl(var(--primary))` — already looks correct in both light and dark themes.
- Empty star stroke: `hsl(var(--muted-foreground) / 0.4)`.
- Overlay badge bg: `hsl(var(--foreground) / 0.72)` with `text-background` — legible over any photo, matches existing `StatusChip variant="overlay"` treatment.
- No new colors added to `index.css`.

---

## 7. i18n keys (added to `src/i18n/en.json` + `mr.json`)

```
reviews.section.title            "Ratings & reviews" / "रेटिंग व पुनरावलोकने"
reviews.writeCta                 "Write a review" / "पुनरावलोकन लिहा"
reviews.filter.all               "All"
reviews.filter.positive          "Positive"
reviews.filter.critical          "Critical"
reviews.filter.neutral           "Neutral"
reviews.filter.withPhotos        "With photos"
reviews.sort.recent              "Most recent"
reviews.sort.highest             "Highest rated"
reviews.sort.lowest              "Lowest rated"
reviews.sort.helpful             "Most helpful"
reviews.empty.title              "No reviews yet"
reviews.empty.body               "Be the first to review this shop."
reviews.helpful                  "Helpful"
reviews.report                   "Report"
reviews.showMore                 "Show more"
reviews.verifiedPurchase         "Verified customer"
reviews.comingSoon               "Submissions open soon"
rating.outOf5                    "{value} out of 5"
```

---

## 8. Files touched (summary)

**New**
- `src/components/shared/rating/RatingStars.tsx`
- `src/components/shared/rating/RatingBadge.tsx`
- `src/components/shared/rating/RatingInput.tsx`
- `src/components/shared/rating/RatingBreakdown.tsx`
- `src/components/reviews/ReviewsSection.tsx`
- `src/components/reviews/ReviewCard.tsx`
- `src/components/reviews/WriteReviewSheet.tsx`
- `src/lib/mockReviews.ts`

**Edited**
- `src/components/shared/EntityCard.tsx` — add `imageOverlayBottomLeft` slot.
- `src/components/ShopCard.tsx` — pass rating badge into that slot / badge row.
- `src/components/home/CompactShopCard.tsx` — inline rating badge.
- `src/pages/ShopDetail.tsx` — header rating row, quick-facts rating row, mount `<ReviewsSection/>`.
- `src/i18n/en.json`, `src/i18n/mr.json` — new keys.

---

## 9. Explicitly out of scope

- No database tables, RLS, migrations, or Supabase calls.
- No submit endpoint — `WriteReviewSheet` saves nothing.
- No moderation UI, no admin review queue.
- No abuse-report backend; the "Report" button is visual only.
- No photo uploads on reviews (filter chip is a disabled placeholder).
- No aggregation logic — averages come from `mockReviews.ts`.
- No sorting by verified purchase — verification chip is decorative until backend exists.

## 10. Verification

- `bunx tsgo --noEmit` clean.
- Visual pass on `/shop/<slug>` covering: header rating, quick-facts row, reviews section with each filter active, empty state (shop with no mock reviews), write-review sheet open state.
- Shop card check on Home and Shops list: rating badge appears bottom-left over image, falls back to inline badge when image missing.
