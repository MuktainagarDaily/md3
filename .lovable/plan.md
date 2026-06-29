
# Admin Panel Scalability Master Plan

Restructure the admin panel from a flat 7-tab strip into a **hub → section → branch (sub-tab)** tree so existing tools (Shops, Categories, Bus, Ads, Inbox, Data Quality, Analytics) and upcoming sections (Hospitals, Lost & Found, Local News, Government, Banks, Schools) all fit without overwhelming the screen.

## 1. Information architecture (tree)

```text
Admin
├── Overview              ← landing hub: stats + pending work + quick actions
├── Directory             ← everything about businesses
│   ├── Shops
│   ├── Categories
│   ├── Claims & Requests   (from Inbox)
│   └── Data Quality
├── Sections              ← town information hub (one card per section, scalable)
│   ├── Bus Timetable     ✅ live
│   ├── Hospitals         ⏳ coming
│   ├── Schools           ⏳
│   ├── Banks             ⏳
│   ├── Government        ⏳
│   ├── Lost & Found      ⏳
│   └── Local News        ⏳
├── Marketing
│   ├── Advertisements / Banners
│   └── Announcements (future)
├── Insights
│   ├── Analytics
│   └── Engagement (future)
└── System
    ├── Master Export / Import
    ├── Marathi Backfill
    ├── Roles & Owners
    └── Audit Log (future)
```

Each leaf is the existing tab component — no business logic changes, only navigation.

## 2. Navigation pattern

- **Desktop (≥ lg):** collapsible left sidebar (shadcn `Sidebar`, `collapsible="icon"`) with the 6 hubs as `SidebarGroup`s. Active hub expands; others collapse. Sticky `SidebarTrigger` in the header so it can always be reopened.
- **Mobile (< lg):** sidebar becomes an offcanvas drawer opened from a hamburger in the existing top bar. Inside each page, related leaves render as a **horizontal scroll branch-tab strip** under the page title (same look as the current tab strip, but only shows the 2-4 siblings of the current section — not all 20).
- **Breadcrumb** under the header: `Admin / Directory / Shops` so users always know where they are in the tree.
- URL routing: `/admin`, `/admin/directory/shops`, `/admin/sections/bus`, etc. Deep-linkable, browser-back works.

## 3. Overview hub (new landing page)

Replaces the current dense stats-and-actions stack:

- 6 stat cards (Total, Active, Verified, Categories, Requests, Claims) — kept, but each card links to its hub.
- **"Needs your attention"** panel: pending requests + pending claims with one-click jump.
- **Quick actions row**: Add Shop, Speed Add, Import CSV, Master Export.
- Section health strip: tiny chips per Section showing "Live / Draft / Coming soon".

## 4. Scalable "Sections" hub (for future content types)

A grid of section cards (Bus, Hospitals, Schools, …). Each card opens a section detail page that follows a shared template:

- Header: section name, status toggle (live / hidden on public site), last-updated.
- Sub-tabs branch per section: `Listings · Settings · Translations`.
- Driven by a registry (`src/components/admin/sections/registry.ts`) so adding Hospitals later = register one entry + drop in a tab component. No edits to navigation code.

## 5. Responsiveness rules

- Sidebar: full (240 px) → icon-only (56 px) → offcanvas drawer based on breakpoint.
- Branch tabs: horizontal scroll on mobile, wrap on tablet, inline on desktop.
- Tables: existing tabs already responsive; no changes.
- Modals (ShopModal etc.): unchanged.
- Touch targets ≥ 40 px; sticky headers preserved.

## 6. Files to add / change

**New**
- `src/components/admin/layout/AdminLayout.tsx` — sidebar + header + breadcrumb + `<Outlet />`.
- `src/components/admin/layout/AdminSidebar.tsx` — hub/group tree, active highlighting.
- `src/components/admin/layout/BranchTabs.tsx` — sibling tab strip for leaves.
- `src/components/admin/layout/adminNav.ts` — single source of truth: hubs, leaves, icons, badges, status.
- `src/components/admin/sections/registry.ts` — pluggable Sections registry.
- `src/pages/admin/Overview.tsx` — new landing.
- `src/pages/admin/SectionsHub.tsx` — grid of section cards.
- Wrapper pages per leaf (thin — render existing `*Tab` components inside the layout).

**Modified**
- `src/App.tsx` — `/admin` becomes a nested route tree under `AdminLayout`. `ProtectedRoute` wrapping unchanged.
- `src/pages/AdminDashboard.tsx` — kept temporarily as `/admin` redirect to `/admin/overview`, then removed.

**Untouched** (zero functional risk)
- `ShopsTab`, `CategoriesTab`, `InboxTab`, `DataQualityTab`, `AdvertisementsTab`, `AnalyticsTab`, `BusTimetableTab`, every modal, every RPC, every i18n key.

## 7. Migration safety

- Single PR, no DB migration, no auth/role change.
- Old URL `/admin` still works (redirect).
- Each existing tab is mounted inside its new route; if anything regresses, removing the layout wrapper restores the old screen 1-for-1.

## 8. Docs to refresh after merge

`docs/ADMIN_SYSTEM.md`, `docs/ARCHITECTURE.md`, `docs/COMPONENT_CATALOG.md`, `docs/CHANGELOG_AI.md` — describe the new tree + sections registry.

## Out of scope (deliberately)

- Building Hospitals / Schools / Banks / Gov / Lost & Found / Local News content tabs themselves — only the *slots* for them.
- Any change to public-facing routes.
- Role / permission changes.
- Visual rebrand beyond layout tokens already in the design system.

Approve and I'll implement in this order: layout + sidebar → routing → Overview → wire existing tabs into leaves → Sections registry + Bus migrated in → docs.
