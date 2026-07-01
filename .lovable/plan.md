# Phase 4 — Complete `docs/FORGE_RECOMMENDATIONS.md`

Phase 4 = Recommendation **#1 Entity Framework**, proven by shipping **Schools** as the first entity that has no bespoke legacy code. Then re-classify **#13 Universal Search**, **#14 `search_shops` RPC**, and **#15 Bucket split** against their named trigger conditions and update the doc.

I'll do this in **5 small steps**, checking with you after each destructive one. Nothing touches Sentinel Business Critical surfaces (Shops, Requests, RequestListingModal, ShopCard).

---

## Step 1 — DB migration (needs your approval before I run it)

New table `public.schools`, RLS + grants + `set_updated_at` trigger, matching the conventions in existing patches.

```text
schools
├── id uuid pk
├── name text            (required)
├── name_mr text
├── school_type text     ('primary' | 'secondary' | 'higher-secondary' | 'college' | 'other')
├── medium text          ('marathi' | 'english' | 'semi-english' | 'other')
├── area text
├── sub_area text
├── address text
├── phone text
├── email text
├── website text
├── description text
├── image_url text
├── latitude / longitude numeric
├── is_active bool default true
├── created_at / updated_at timestamptz
```

- RLS: public `SELECT` where `is_active = true`; admin full access via `has_role(auth.uid(),'admin')`.
- Grants per project rules: `SELECT` to `anon`+`authenticated` (active-only via policy), `ALL` to `service_role`, `INSERT/UPDATE/DELETE` to `authenticated` (gated by admin policy).
- SQL patch file saved as `docs/patches/2026-07-03_schools.sql`.

## Step 2 — Domain layer (Entity Framework wiring, no UI yet)

- `src/lib/repos/schoolsRepo.ts` — list/get/insert/update/delete + `SCHOOL_LIST_SELECT`, following the shape of `shopsRepo`.
- `src/lib/entities/schoolEntity.ts` — `EntityDef<SchoolRow>` with columns (Name, Type, Area, Status) — pure config, no bespoke tab code needed.
- `updateSchoolWithConcurrency` via the generic helper in `src/lib/concurrency.ts` (proves rec #9 covers new entities).
- Barrel exports updated (`src/lib/repos/index.ts`).

## Step 3 — Admin section (uses `<EntityTab/>` + `<EntityForm/>`, zero bespoke framework code)

- `src/components/admin/SchoolsTab.tsx` — thin adopter of `<EntityTab entity={SchoolEntity}/>` with row actions (edit / toggle active / delete confirm) — mirrors `CategoriesTab` shape.
- `src/components/admin/SchoolModal.tsx` — built on `<EntityForm/>` using declarative `FieldDef<SchoolRow>[]` (text, textarea, select, mr-mirror, image, location picker). This is the first form entirely authored on the framework and validates rec #6 end-to-end.
- Register into `src/pages/admin/SectionDetail.tsx` `SECTION_COMPONENTS`.
- Flip `schools` leaf status `'soon' → 'live'` in `src/components/admin/layout/adminNav.ts`.

## Step 4 — Public page (uses `<EntityCard/>` — no bespoke card)

- `src/pages/Schools.tsx` — list + search + type/area filters + skeleton + empty state, using `<EntityCard/>` (rec #10) with a `schoolToCardProps` mapper. Uses `useFuzzySearch` + `useUrlFilters` (rec #5). Public reads active-only rows.
- Route wired in `src/App.tsx` (`/schools`) as a lazy chunk; existing `/sections/schools` coming-soon page removed for the schools key only (other sections remain).
- i18n keys added to `en.json` + `mr.json` (`sections.schools.*`).

Home page "Browse by section" already links to `/sections/schools`; I'll update the mapping so it points to `/schools` when schools ships.

## Step 5 — Doc updates & trigger review

Update `docs/FORGE_RECOMMENDATIONS.md`:

- Mark **#1** and **#10** as **Implemented — 2026-07-03** (Schools end-to-end proves both).
- Mark **#6 (EntityForm)** and **#9 (generic concurrency)** as *Implemented for a new entity* — first non-shop adopter.
- **#13 Universal Search** — trigger was "2nd non-Shop section ships". Bus + Schools now qualifies. Promote status to **Approved (next-quarter)** with a note; do NOT build it in this phase.
- **#14 `search_shops` RPC** — check trigger (`>500 shops` or `>1.5s first paint on 3G`). Record current numbers; keep **Proposed** unless the trigger is met. I'll check shop count via the current cached query and note it.
- **#15 Bucket split** — trigger "a 4th content type OR after Storage Service lands". School photos = 4th content type (shops/banners/requests/schools). Promote to **Approved (next session)** with a note that Schools writes into a `school-images/` prefix in the existing bucket for now, and the split becomes a rename-only migration when done.
- Sentinel cross-references section updated for #1/#10 (SchoolCard = thin wrapper around EntityCard).
- **Architecture Evolution Score** bumped to ~90 with justification.

---

## Technical details

- **Image storage:** `school-images/<uuid>-<slug>.jpg` inside the existing `shop-images` bucket — path convention preserved so rec #15 stays a rename-only migration later. Uses `compressAndUploadShopImage` from `imageService` with a small path-strategy addition.
- **Storage cleanup:** re-uses `pendingImageDeletionsRef` pattern already proven in `MyShop`, invoked via `useImageUpload`.
- **Search:** `useFuzzySearch` with keys `['name','name_mr','area','address']`.
- **Realtime:** none in this phase — admin edits invalidate the query, matching the Categories pattern. Rec #8 hook is available if we later want live updates.
- **Sentinel:** zero changes to Business Critical files (Shops, Requests, RequestListingModal, ShopCard, ClaimShopModal, MyShop, BookmarkButton). Only additive files + one nav-status flip + one route addition + one Home section-link mapping.
- **Rollback:** each step is a discrete commit; step 1 is the only one requiring a DB change and has a `DROP TABLE schools` counter-patch documented in the patch file header.

## What I'm NOT doing

- Not touching Shops/Requests/RequestListingModal (Sentinel).
- Not migrating other bespoke modals to EntityForm in this phase (that's the outstanding Phase 3 tail).
- Not implementing #13/#14/#15 code — only re-classifying them per their named triggers.
- No `.env` changes, no new secrets.

---

**Ask:** confirm I can proceed with **Step 1 (DB patch)**. Once you say go, I'll ship steps 1→5 in order, pausing only if something surprises me. If you'd rather skip the DB piece and have me stage steps 2–4 against a mock repo first, say so.