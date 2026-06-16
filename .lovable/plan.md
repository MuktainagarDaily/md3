## Goal
Convert remaining hardcoded English strings on the **public, auth, and shared** surfaces to `t()` calls backed by new keys in `src/i18n/en.json`. Marathi (`mr.json`) gets the same keys with **empty values** so the existing English-fallback path in `useT()` renders English until the Marathi Backfill tool fills them later. Admin dashboard and admin modals are explicitly out of scope.

## Files to update (in-place `t()` swaps only)

Public pages
- `src/pages/Home.tsx` — `aria-label="Search shops"`, "Remove Closed Now filter", drawer sr-only description, hero `title` attr.
- `src/pages/Shops.tsx` — back button aria, search placeholder, "Clear search", remove-filter arias, all empty/error state headings + descriptions (Failed to load, No verified shops yet, No shops open right now, No shops match these filters, No shops listed yet, "Remove a filter", area search placeholder, drawer description).
- `src/pages/ShopDetail.tsx` — "Shop not found", back aria, "WhatsApp", "Share".
- `src/pages/SavedShops.tsx`, `src/pages/Auth.tsx`, `src/pages/ResetPassword.tsx`, `src/pages/MyShop.tsx` — `PageSeo title` strings via `t()`.

Shared components
- `src/components/ShopCard.tsx` — verified badge `title`.
- `src/components/shared/ClaimedBadge.tsx` — `title="Claimed by owner"`.
- `src/components/shared/AmenitiesPicker.tsx` — custom amenity placeholder.
- `src/components/shared/TimePickerField.tsx` — Hour / Minute / AM-or-PM / Clear time arias.
- `src/components/shared/ImageLightbox.tsx` — Previous/Next/Close/Zoom in/Zoom out arias.
- `src/components/shared/ImageCropPicker.tsx` — Rotate / Reset `title` attrs.
- `src/components/banners/BannerPreview.tsx`, `src/components/banners/BannerPopup.tsx` — "Sponsored" label.
- `src/components/RequestListingModal.tsx` line 600 — follow-up placeholder.
- `src/components/myshop/ShopPreviewSheet.tsx` — "Card view" / "Detail page" tab labels.

Intentionally **skipped**
- `src/components/admin/**` and `src/pages/AdminDashboard.tsx` (admin scope deferred per your answer).
- `src/components/shared/TranslateAllButton.tsx` (admin-form helper only).
- `src/components/shared/ErrorPage.tsx` (already fully `t()`-driven).
- `sonner`/`toast()` strings, `console.error` messages, dev-only logs.
- shadcn primitives under `src/components/ui/**`.

## i18n key additions
Add ~50 keys to `src/i18n/en.json` under existing namespaces, and the same keys with `""` empty values to `src/i18n/mr.json` (so `t()` falls back to English until backfilled).

Namespace layout (additive only — no rename of existing keys):
```
shops.empty.failed.title / .desc
shops.empty.search.desc
shops.empty.verified.title / .desc
shops.empty.openNow.title / .desc
shops.empty.area.desc
shops.empty.filters.title
shops.empty.removeFilterHint
shops.empty.none.title / .desc
shops.search.placeholder
shops.search.clearAria
shops.backHomeAria
shops.removeClosedNowAria
shops.filtersDrawerDesc
shops.areaSearchPlaceholder
shopDetail.notFound
shopDetail.backAria
shopDetail.whatsapp
shopDetail.share
home.searchAria
home.heroTitleAttr
shopCard.verifiedTitle
shopCard.claimedTitle
amenities.customPlaceholder
timePicker.hourAria / .minuteAria / .ampmAria / .clearAria
lightbox.prevAria / .nextAria / .closeAria / .zoomInAria / .zoomOutAria
imageCrop.rotateTitle / .resetTitle
banner.sponsored
request.followUpPlaceholder
myshop.preview.cardTab / .detailTab
seo.title.auth / .resetPassword / .savedShops / .myShop
```

## Validation
- After edits, run `tsc --noEmit` is automatic; verify build is green.
- Spot-check Home, Shops, ShopDetail in EN (renders new keys) and MR (falls back to EN because mr values are empty) — confirm no `t.foo.bar` key strings leak to the UI.
- Confirm admin pages untouched by diffing only the files listed above.

## Out of scope / follow-ups
- Admin dashboard i18n sweep (~178 strings) — separate task when you're ready.
- Marathi translations for the new keys — use the existing Marathi Backfill admin tool, or a future bulk pass.
