# Plan: Offline Support + Business Verification

Two independent workstreams. I'll ship them in one pass.

---

## Part 1 — Offline support (Bus timetable + full app shell PWA)

**Goal:** Bus timetable opens with last-seen times when offline; whole app installable and loads its shell without network.

### Implementation

1. **Add `vite-plugin-pwa**` with `registerType: "autoUpdate"`, `injectRegister: null`, `devOptions.enabled: false`. SW served at `/sw.js`.
2. **Guarded registration wrapper** (`src/lib/pwa/register.ts`):
  - Refuse to register in dev, iframe, `id-preview--*`, `preview--*`, `*.lovableproject.com`, `*.beta.lovable.dev`, or when `?sw=off`.
  - In refused contexts, unregister any existing `/sw.js`.
  - Called once from `src/main.tsx`.
3. **Workbox runtime caching** (in `vite.config.ts` PWA options):
  - HTML navigations → `NetworkFirst` (exclude `/~oauth`, `/admin`, `/auth`, `/reset-password`).
  - Same-origin hashed JS/CSS → `CacheFirst`.
  - Images (`shop-images` bucket + `/placeholder.svg`) → `CacheFirst` with 30-day expiry, max 100 entries.
  - Supabase REST GET for `bus_timetable` and `bus_stand_info` → `NetworkFirst` with 7-day fallback cache.
4. **React Query persistence for bus data** — small `localStorage` cache layer in `BusTimetable.tsx` so the page paints instantly with last-seen data while revalidating in background. Add "Showing cached data — last updated X" pill when offline.
5. **Manifest** (`public/manifest.webmanifest`): name "Muktainagar Daily", short_name "MuktaDaily", `display: standalone`, theme color from current brand, icons 192/512 (reuse existing favicon assets; generate if missing).
6. **Head tags** in `index.html`: manifest link, theme-color, apple-touch-icon.
7. Tell user offline only works on the **published** site, not in Lovable preview.

### Files touched

- `vite.config.ts`, `src/main.tsx`, `index.html`, `public/manifest.webmanifest`
- new: `src/lib/pwa/register.ts`, `src/lib/pwa/busCache.ts`
- edit: `src/pages/BusTimetable.tsx` (cached-pill UI + cache integration)
- new icon assets in `public/` if missing

---

## Part 2 — Business verification flow  (aadhar card connected with shop call no. or whastapp one.)

**Goal:** Owners upload proof when claiming; admins get a clean review UI with one-click approve/reject + notes.

### Schema (new patch `docs/patches/2026-06-28_claim_verification.sql`)

Augment existing `shop_claims` table:

```sql
ALTER TABLE public.shop_claims
  ADD COLUMN IF NOT EXISTS proof_image_path text,
  ADD COLUMN IF NOT EXISTS proof_type text CHECK (proof_type IN ('gst','Aadhar_Card','utility_bill','other')),
  ADD COLUMN IF NOT EXISTS admin_notes text,
  ADD COLUMN IF NOT EXISTS reviewed_by uuid REFERENCES auth.users(id),
  ADD COLUMN IF NOT EXISTS reviewed_at timestamptz;
```

Storage: reuse `shop-images` bucket under `claims/<user_id>/<uuid>.jpg`. Add RLS so only the claimant and admins can read claim proofs (path prefix check).

### Client changes

1. `**ClaimShopModal.tsx**` — add required proof-type select + image upload (reuse `ImageCropPicker`), client-side WebP compression via existing `imageUtils.ts`. Submit creates `shop_claims` row with `proof_image_path` + `proof_type`.
2. **New `src/components/admin/ClaimReviewModal.tsx**` — side-by-side panel:
  - Left: shop snapshot (name, owner, phone, address, current verified status).
  - Right: claim data — claimant profile, proof image (lightbox), proof type, submitted_at, contact.
  - Actions: Approve (grants `shop_owners` row + sets `is_verified=true` + writes `admin_notes` + `reviewed_by/at`), Reject (status='rejected' + required notes), Request more info (status stays pending, notes saved, optional toast/email later).
3. `**InboxTab.tsx` / `RequestsTab.tsx**` — replace inline approve buttons with "Review" button opening the modal. Add filter chips: Pending / Needs info / Approved / Rejected. Show proof thumbnail in row.
4. **Public trust signal** — already exists (`ClaimedBadge`); ensure it shows "Verified on &nbsp;" tooltip pulling from `reviewed_at` when present.

### Files touched

- new: `docs/patches/2026-06-28_claim_verification.sql`
- edit: `src/components/ClaimShopModal.tsx`
- new: `src/components/admin/ClaimReviewModal.tsx`
- edit: `src/components/admin/InboxTab.tsx`, `src/components/admin/RequestsTab.tsx`
- edit: `src/components/shared/ClaimedBadge.tsx` (tooltip date)
- i18n keys added to `src/i18n/en.json` + `mr.json`

---

## Out of scope (call out, don't build)

- Email/SMS notifications on claim status changes
- Auto-OCR of GST documents
- Per-user OAuth offline sync of bookmarks
- Edit-approval queue for verified owners (you didn't pick it)

## Risks

- PWA in preview: registration is fully gated; only the published `*.lovable.app`/custom-domain site will install. I'll state this clearly in the closing message.
- The verification SQL must be run by you against the external Supabase project (Lovable Cloud isn't connected) — same workflow as your earlier patches in `docs/patches/`.

Approve and I'll build both in one pass, then update `docs/` via the muktainagar-archivist skill.