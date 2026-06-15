# Consistent Banner Image Aspect Ratio

## Problem

The shop banner image looks different in different places because the **upload form lets the user crop freeform**, but the **shop card and shop detail page force a fixed `16/9` frame with `object-cover`**. That mismatch crops the user's chosen image again at display time, and the visible area can differ between desktop and mobile (e.g. portrait crops get heavily cut on wide screens, panoramic crops get cut on phones).

Today:
- `ImageCropPicker` (form) — free aspect crop, defaults to full image.
- `ShopCard` — wraps image in `aspectRatio: 16/9` + `object-cover`.
- `ShopDetail` — wraps image in `aspectRatio: 16/9` + `object-cover`.
- Preview thumbnails in the form use `h-40 object-cover` (different shape again).

## Goal

What the user crops in the form is exactly what shows on the card and detail page, on every screen size.

## Plan

1. **Lock the crop tool to 16:9.**
   - In `src/components/shared/ImageCropPicker.tsx`:
     - Add an optional `aspectRatio` prop (default `16/9`) so it stays reusable.
     - On image load, initialize `crop` to the largest 16:9 rectangle that fits inside the rendered image (centered).
     - In `onPointerMove`, when resizing from any corner, constrain `nh = nw / aspect` (and clamp inside bounds). Moves stay unchanged.
     - Keep the minimum size logic but apply it on the width and derive height.

2. **Make the form preview match the live display shape.**
   - In `ImageCropPicker` "already uploaded" branch (line 219): change `w-full h-40 object-cover` → `w-full object-cover` with `style={{ aspectRatio: '16 / 9' }}`.
   - In `RequestListingModal.tsx` line 591 cropped preview (`mt-2 w-full h-32 object-cover`): same change to 16/9.

3. **Ensure card and detail page render the image identically.**
   - `ShopCard.tsx` line 75 — already `aspectRatio: '16/9'` with `ShopImage` (`object-cover`). Confirm wrapper has no extra `max-height` overrides and that `ShopImage` fills with `w-full h-full object-cover` (it does, line 26). No change needed beyond verifying.
   - `ShopDetail.tsx` line 298 — already `aspectRatio: '16/9'`. Verify the parent container doesn't impose a different max width that distorts it on desktop, and that no `md:` / `lg:` class overrides the ratio. Remove any responsive height overrides if present.

4. **Other upload entry points using the same picker.**
   - `ShopModal.tsx`, `MyShopEditPage`, etc. — because `ImageCropPicker` now defaults to 16:9, all callers automatically inherit the lock. No per-caller change required unless a caller passes a different `aspectRatio`.

## Technical Notes

- 16:9 is chosen because both display surfaces already use it; this minimizes visual change to existing listings (existing images keep rendering with `object-cover` as today).
- Output blob still uses the cropped pixels at up to 1200px on the long edge — unchanged.
- The aspect-lock only affects new crops; previously saved images are not re-cropped. They will continue to be `object-cover`'d into the 16:9 frame as today.
- No backend / DB / RLS changes.

## Files to Edit

- `src/components/shared/ImageCropPicker.tsx` — add aspect lock + initial 16:9 crop + 16:9 thumbnail.
- `src/components/RequestListingModal.tsx` — preview thumbnail to 16:9.
- `src/components/ShopCard.tsx` — verify (likely no change).
- `src/pages/ShopDetail.tsx` — verify (likely no change).

## Out of Scope

- Changing the display aspect ratio away from 16:9.
- Re-cropping existing shop images.
- Multi-image gallery layout changes.
