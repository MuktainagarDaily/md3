## Plan: Fix all findings from Bug Prospector report (2026-06-13)

I'll apply the report's recommended fixes verbatim, in the suggested 5 phases. Each item is a small, localized edit.

### Phase 1 — Critical UX blockers
1. `src/pages/ResetPassword.tsx` — drop `getSession()` race; rely on `onAuthStateChange` (`PASSWORD_RECOVERY`) with a 3s timeout fallback before showing "Invalid or expired link".
2. `src/App.tsx` `ProtectedRoute` — move the `toast()` call into a `useEffect` keyed on `ok`/`requireRole`, not invoked during render.
3. `src/lib/imageUtils.ts` `compressImage` — add `img.onerror` that rejects so the upload promise can't hang.
4. `src/components/RequestListingModal.tsx` — when `croppedBlob` exists but upload returned `''`, abort submit with a toast instead of saving without a photo.

### Phase 2 — Admin data integrity
5. `src/components/admin/ShopModal.tsx` — wrap the dupe-check in `try/finally { setSaving(false) }` so a network throw doesn't lock the form.
6. `src/components/admin/MasterImportModal.tsx` — for `shop_categories` upsert, pass `onConflict: 'shop_id,category_id'`.
9. `src/components/admin/RequestsTab.tsx` — skip phone dupe-check when normalized phone is empty.
10. `src/components/admin/OwnersTab.tsx` — set `setBusy(c.id)` before opening `window.prompt` to block double-reject.
13. `src/components/admin/AnalyticsCsvImportModal.tsx` — chunk synthetic-events insert into batches of 500.

### Phase 3 — Navigation / claim deep-links
7. `src/pages/ShopDetail.tsx` — UUID→slug `navigate` should append `location.search` (preserves `?claim=1`).
8. `src/components/UserMenuDrawer.tsx` — change `?redirect=` to `?next=` to match the rest of the app.

### Phase 4 — Banner correctness
11. `src/lib/banners/store.ts` — move the view-count RPC inside the `try`, only after successful `localStorage.setItem`, so dedup isn't bypassed.
12. `src/lib/banners/store.ts` + `src/lib/banners/types.ts` — build the today date-string from local `getFullYear/Month/Date` so DB filter and `isBannerLive` use the same timezone.

### Phase 5 — Fragile hardening (F1–F9)
- F1 `src/hooks/use-toast.ts` — change effect deps `[state]` → `[]`.
- F2 `src/i18n/index.tsx` — read latest `locale` via a ref inside the async profile sync.
- F3 `src/hooks/useAuth.tsx` — in `signOut`, clear user/session alongside roles to avoid a transient inconsistent state.
- F4 `src/hooks/useSmartBack.ts` — increase the 120ms polling guard (use a longer window, e.g. 400ms) to avoid double-nav on slow devices.
- F5 `src/integrations/supabase/client.ts` — throw a clear error at boot if `VITE_SUPABASE_URL` / `VITE_SUPABASE_PUBLISHABLE_KEY` are missing.
- F6 `src/pages/Shops.tsx` — rename the debounce timer local from `t` to `timer` to stop shadowing the i18n `t`.
- F7 `src/lib/csvUtils.ts` — only trim unquoted CSV fields; preserve padding inside quotes.
- F8 `src/lib/translateApi.ts` — normalize the local cache key (trim + lowercase locale) before read/write.
- F9 `src/components/admin/CsvImportModal.tsx` — match newly-inserted categories by `name` instead of relying on PG insert order.

### Notes
- All changes are presentation/business-logic on the frontend; no DB migrations.
- No new dependencies.
- After edits I'll skim the build output and run a quick smoke check (preview load, console clean).
- Won't touch generated files (`routeTree.gen.ts`, `supabase/types.ts`) or UI primitives.
