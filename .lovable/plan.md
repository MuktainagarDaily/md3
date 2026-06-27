## Scope

Three connected changes, sized as safe incremental improvements (per project rules):

1. Admin: crop/edit the **existing** shop photo (not only on replace).
2. New **Bus Timetable** page for Muktainagar bus stand — admin-editable.
3. Replace homepage **Browse by Category** (shop categories) with a new **Browse by Section** hub for content types: Shops, Schools, Banks, Government Buildings, Hospitals, Bus Timetable, Lost & Found, Local News (+ future sections).

The existing shop-category grid is preserved further down the page so admin/data work is not lost — it just stops being the top "Browse by" entry point.

---

## 1. Admin — edit existing photo

Where: `src/components/admin/ShopModal.tsx`, `src/components/admin/SpeedShopModal.tsx`, `src/pages/MyShop.tsx` (any form using `ImageCropPicker` with a saved `image_url`).

Change in `ImageCropPicker`:

- Add an **"Edit current photo"** action shown when `previewUrl` exists and no new file is staged.
- Clicking it fetches the existing image URL as a Blob (via `fetch` + `URL.createObjectURL`), loads it into the same react-easy-crop surface already used for new uploads, and on confirm re-runs the existing crop→WebP pipeline.
- Reuses `onCropComplete(blob, previewUrl)` — no new public API.
- Old storage file is cleaned up via the existing replace path in `ShopModal` (`oldImageUrl` ref + post-save cleanup) — unchanged.

CORS note: shop images are served from the public Supabase bucket which already allows cross-origin reads (cropper is already used on freshly-uploaded URLs). If a stale CDN URL blocks canvas export, fall back to routing through the Supabase storage `download()` API.

No DB or schema change.

---

## 2. Bus Timetable

### Data (Just give sql patch script dont change db as i will do it in my diff supabase account, rember sql patch script should flexible, eg if not exit thing like)

New table `public.bus_timetable` (admin-editable rows):

```text
id uuid pk
destination       text not null
destination_mr    text null            -- Marathi mirror (uses existing i18n mirror pattern)
departure_times   text[] not null      -- ["06:00","07:00","09:45", ...]
notes             text null
sort_order        int not null default 0
is_active         bool not null default true
created_at / updated_at timestamptz
```

Migration delivered as a SQL patch under `docs/patches/2026-06-27_bus_timetable.sql` (project rule: always ship a patch script for DB changes). Includes:

- `GRANT SELECT` to `anon, authenticated`; full grants to `service_role`.
- RLS: public SELECT where `is_active = true`; INSERT/UPDATE/DELETE only for `has_role(auth.uid(),'admin')`.
- `set_updated_at` trigger reusing existing function.
- Seed rows from the uploaded screenshot (Akola, Amalner, Amravati, Bhusawal, Burhanpur, Chalisgaon, Chhatrapati Sambhaji Nagar, Chikhli, Dhule, Gangakhed, Indore, Jalgaon, Kalamnuri, Karanja, Khamgaon, Mahurgad, Malegaon, Mangrulpir, Manmad, Mehkar, Nagpur, Nandurbar, Nandurgad, Nashik, Pandharpur, Paratwada, Pune, Pusad, Risod (Ralegaon), Sakri, Shegaon, Shirkhed, Shirdi, Thane, Yavatmal, Yawal). Values transcribed exactly from the screenshot.

### Public page

`src/pages/BusTimetable.tsx` at route `/bus-timetable`:

- Mobile-first list grouped by destination, each row showing destination + chip list of departure times.
- Search box (debounced via existing `useDebouncedValue`) filtering by destination (EN + MR).
- "Next bus from now" highlight per row (client-side, no backend).
- `PageSeo` with title/description + JSON-LD `Schedule`/`ItemList`.

### Admin

`src/components/admin/BusTimetableTab.tsx` added to `AdminDashboard.tsx` as a new tab:

- Table list with inline add/edit/delete using the existing admin UI primitives (`ConfirmTapButton`, `EmptyState`, toasts).
- Edit modal with: destination, destination_mr (via `MarathiMirrorField`), departure_times (chip input with HH:MM validation, accepts comma/space separated paste), notes, sort_order, is_active.
- CSV import deferred (not in this plan).

i18n keys added to `en.json` / `mr.json` under `bus.*`.

---

## 3. Homepage — Browse by Section hub

In `src/pages/Home.tsx`:

- Replace the current top "Browse by Category" grid block with a new **Browse by Section** grid (same visual rhythm: 3-col mobile grid of rounded cards with SVG icon + label + optional count).
- Existing shop-category grid is **moved down** the page under a smaller heading `home.browseShopCategory` ("Browse Shop Categories") so admins/data stay useful — not deleted.

Sections shipped now:


| Key       | Label                | Route                  | Status           |
| --------- | -------------------- | ---------------------- | ---------------- |
| shops     | Shops                | `/shops`               | live             |
| bus       | Bus Timetable        | `/bus-timetable`       | live (this PR)   |
| schools   | Schools              | `/sections/schools`    | coming-soon stub |
| banks     | Banks                | `/sections/banks`      | coming-soon stub |
| gov       | Government Buildings | `/sections/government` | coming-soon stub |
| hospitals | Hospitals            | `/sections/hospitals`  | coming-soon stub |
| lostfound | Lost & Found         | `/sections/lost-found` | coming-soon stub |
| news      | Local News           | `/sections/news`       | coming-soon stub |


Coming-soon stubs render a single shared `ComingSoonSection.tsx` page (reuses `ErrorPage` layout style) so the homepage hub is never a dead-end. This keeps with the rule "do not overbuild" while still giving the visible roadmap the user asked for.

### SVG icons

A single `src/components/shared/SectionIcon.tsx` returns an inline SVG per section key (storefront, bus, school cap, bank pillars, government dome, hospital cross, magnifier+question, newspaper). Inline SVG (no PNGs) so they inherit `currentColor` and stay crisp in both themes. Future sections add one case + one homepage entry.

i18n keys added under `home.sections.*` (EN + MR).

---

## Files touched / added

Added:

- `docs/patches/2026-06-27_bus_timetable.sql`
- `src/pages/BusTimetable.tsx`
- `src/pages/SectionComingSoon.tsx`
- `src/components/admin/BusTimetableTab.tsx`
- `src/components/shared/SectionIcon.tsx`

Edited:

- `src/components/shared/ImageCropPicker.tsx` (Edit-current-photo affordance)
- `src/pages/Home.tsx` (new Browse-by-Section hub, demoted shop-category grid)
- `src/App.tsx` (routes for `/bus-timetable` and `/sections/:key`)
- `src/pages/AdminDashboard.tsx` (Bus Timetable tab)
- `src/i18n/en.json`, `src/i18n/mr.json`
- `src/integrations/supabase/external-types.ts` (regenerated for new table)
- `docs/CHANGELOG_AI.md`, `docs/FEATURES.md`, `docs/DATABASE_REFERENCE.md`, `docs/COMPONENT_CATALOG.md`, `supabase/master_schema.sql`

No edits to: shop CRUD logic, RLS for shops, storage cleanup, request/moderation flow.

---

## Out of scope (called out explicitly per project style)

- Building real Schools/Banks/Gov/Hospitals/Lost-Found/News data models — only the section entry points and a unified coming-soon page ship now.
- Public submission of bus times.
- CSV import for bus timetable.
- Image edit-in-place on the public `RequestListingModal` (admin-only as requested).

## Skills / agents

No specialized skill is required — this stays inside existing project patterns (admin tab + i18n + RLS + storage). A background research agent is not needed; the screenshot is the source of truth for seed data and will be transcribed in the migration.