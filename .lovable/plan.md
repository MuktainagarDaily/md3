
# Dark Theme — Detailed Implementation Plan

## Audit Findings

**Already in place**
- `tailwind.config.ts` has `darkMode: ["class"]` and consumes all colors via `hsl(var(--token))`.
- `src/index.css` defines a complete light token set under `:root` (background, foreground, card, primary, secondary, muted, accent, destructive, success, border, input, ring, sidebar.*).
- `next-themes` is installed (used by `src/components/ui/sonner.tsx`).
- Dark Mode row already exists in `src/components/UserMenuDrawer.tsx` (lines ~411–418) but is marked `soon` (placeholder).
- i18n keys `user.settings.darkMode` / `darkModeDesc` exist in both `en.json` and `mr.json`.

**Gaps**
- No `.dark { … }` token block in `index.css`.
- No `ThemeProvider` wrapping the app (`main.tsx` / `App.tsx`).
- Skeleton shimmer, `animate-pulse-open`, success utilities are hardcoded for light values; they read tokens so they will auto-adapt, but must be verified.
- ~20 files use hardcoded `bg-white / text-white / bg-black / text-gray-* / bg-[#…]`. Worst offenders:
  - `src/components/shared/ImageLightbox.tsx` (8)
  - `src/components/banners/BannerPopup.tsx` (4)
  - `src/pages/ShopDetail.tsx`, `src/components/ShopCard.tsx`, `RequestListingModal.tsx`, `myshop/ShopPreviewSheet.tsx`, `banners/BannerPreview.tsx` (2 each)
  - Most admin modals, `ClaimShopModal`, `UserMenuDrawer`, several `ui/*` overlays (1 each)

## Design Direction (Dark Palette)

The light theme is a warm cream background (`45 30% 97%`) with a trust-blue primary (`214 85% 40%`) and saffron/amber secondary (`38 95% 52%`) — a Marathi shop directory feel. Dark mode keeps the same brand hues but lifts primary/secondary slightly so they stay vivid on a deep slate-navy surface (not pure black, which would clash with the warm brand).

```text
                LIGHT (current)            DARK (new)
background      45 30% 97%                 220 25% 8%      (deep slate-navy)
foreground      220 20% 14%                40 20% 96%      (warm off-white)
card            0 0% 100%                  220 22% 12%     (one step lifted)
card-foreground 220 20% 14%                40 20% 96%
popover         0 0% 100%                  220 22% 12%
muted           210 20% 94%                220 18% 18%
muted-foreground 220 10% 45%               220 12% 65%
border          220 15% 88%                220 15% 22%
input           220 15% 88%                220 15% 22%
ring            214 85% 40%                214 90% 60%

primary         214 85% 40%                214 90% 60%     (brighter for contrast)
primary-foreground 0 0% 100%               220 30% 10%
primary-glow    214 85% 55%                214 95% 72%

secondary       38 95% 52%                 38 95% 60%      (saffron, slightly lighter)
secondary-foreground 220 20% 14%           220 30% 10%

accent          38 95% 52%                 38 95% 60%
accent-foreground 220 20% 14%              220 30% 10%

destructive     0 84% 60%                  0 75% 60%
destructive-foreground 0 0% 100%           0 0% 100%

success         142 72% 38%                142 65% 50%
success-foreground 0 0% 100%               220 30% 10%

sidebar-background 0 0% 98%                220 24% 10%
sidebar-foreground 240 5.3% 26.1%          40 20% 92%
sidebar-primary    240 5.9% 10%            214 90% 60%
sidebar-primary-foreground 0 0% 98%        220 30% 10%
sidebar-accent     240 4.8% 95.9%          220 18% 18%
sidebar-accent-foreground 240 5.9% 10%     40 20% 92%
sidebar-border     220 13% 91%             220 15% 22%
sidebar-ring       217.2 91.2% 59.8%       214 90% 60%
```

Contrast targets: body text ≥ 12:1, muted text ≥ 5:1, primary button label ≥ 7:1, focus ring visible on both card and background.

## Implementation Steps

### 1. Add dark tokens (`src/index.css`)
Append a `.dark { … }` block inside `@layer base` with every variable above. Keep the existing `:root` untouched.

### 2. ThemeProvider wiring
- Add `src/components/theme-provider.tsx` — thin wrapper around `next-themes` `ThemeProvider` with `attribute="class"`, `defaultTheme="system"`, `enableSystem`, `disableTransitionOnChange`.
- Wrap the tree in `src/main.tsx` (outermost) or `src/App.tsx` (just inside `QueryClientProvider`).
- `sonner.tsx` already reads `useTheme()` — no change needed.

### 3. Hook up the toggle in `UserMenuDrawer.tsx`
Replace the `soon` placeholder row (~lines 411–418) with a real `Switch` bound to `useTheme()`:
- `checked = resolvedTheme === 'dark'`
- `onCheckedChange = v => setTheme(v ? 'dark' : 'light')`
- Keep existing icon (`Moon`) and i18n labels.

### 4. Hardcoded-color audit pass
Replace literal colors with semantic tokens. Standard substitutions:
- `bg-white` → `bg-background` or `bg-card` (depending on context)
- `text-white` → `text-primary-foreground` / `text-foreground` (or keep on dark overlays like lightbox/banner where white is intentional — those should use `text-white dark:text-white` or stay as-is on solid black scrims)
- `bg-black` → `bg-foreground` or keep for true overlays (`bg-black/70` is fine for scrims)
- `text-gray-500` → `text-muted-foreground`
- `text-gray-700/900` → `text-foreground`
- `bg-gray-50/100` → `bg-muted`
- `border-gray-200` → `border-border`
- `bg-[#hex]` → introduce a token or use closest semantic

Files to walk in this order (highest impact first):
1. `ShopCard.tsx`, `ShopDetail.tsx` — primary surfaces users see most
2. `UserMenuDrawer.tsx` — settings drawer itself
3. `RequestListingModal.tsx`, `ClaimShopModal.tsx`, `myshop/ShopPreviewSheet.tsx`
4. `banners/BannerPopup.tsx`, `BannerPreview.tsx`
5. `shared/ImageLightbox.tsx` — intentional black scrim, keep `bg-black/90`, only fix text contrast
6. `shared/ImageCropPicker.tsx` — already uses `dark:` variants, verify
7. Admin modals (`ShopModal`, `SpeedShopModal`, `BannerModal`, `CategoryModal`, `CsvImportModal`, `CategoryCsvImportModal`, `AnalyticsCsvImportModal`, `RequestsTab`)
8. `ui/sheet.tsx`, `ui/drawer.tsx`, `ui/dialog.tsx`, `ui/alert-dialog.tsx` — these are shadcn primitives, the single hardcoded class is usually `bg-background/80` overlay, low-risk; verify only.

### 5. Component-specific dark adjustments
- **Buttons** — already token-driven via shadcn variants. Verify `outline` and `ghost` look right on dark cards (may need `dark:hover:bg-muted/60`).
- **Profile/Avatar button in header** — ensure ring/background uses `bg-secondary` not a hex.
- **Cards (ShopCard)** — confirm image overlay gradient still reads in dark; status dot (open/closed) keep success/destructive tokens.
- **Forms / Inputs** — shadcn `Input`, `Textarea`, `Select` already token-driven; placeholder color is `text-muted-foreground`, OK.
- **Skeleton shimmer** — token-based, will adapt automatically.
- **Toasts** — `sonner.tsx` already theme-aware.
- **Image crop tool live preview** — its "Desktop / Mobile / Banner" frames currently use white card backgrounds; switch to `bg-card`.
- **Banner popups** — `bg-white` solid cards → `bg-card`, text → `text-card-foreground`.
- **Sidebar / Bottom nav** (if any) — uses `--sidebar-*` tokens, covered by step 1.

### 6. Theme persistence & FOUC prevention
- `next-themes` writes `localStorage.theme` automatically.
- Add a small inline script in `index.html` `<head>` to set `documentElement.classList` before React mounts, preventing a light-flash on dark-preferring users:
```html
<script>
  try {
    const t = localStorage.getItem('theme');
    if (t === 'dark' || (!t && matchMedia('(prefers-color-scheme: dark)').matches))
      document.documentElement.classList.add('dark');
  } catch {}
</script>
```

### 7. Verification
- Toggle dark mode in the drawer; walk every main route (Home, ShopDetail, MyShop, Submit/Request, Admin, About, More panel).
- Open every modal (Shop, SpeedShop, Banner, Category, CSV imports, Claim, RequestListing, ImageCrop, Lightbox).
- Check focus rings, disabled states, hover states, skeleton loaders, toasts.
- `bunx tsc --noEmit` for type safety after edits.
- Run a quick `rg "bg-white|text-gray-|bg-gray-" src/` sweep at the end to confirm only intentional remnants remain (e.g. lightbox scrim).

## Out of Scope
- Auto-theming user-uploaded shop photos.
- Per-page theme overrides.
- Custom user accent picker (single dark palette only, can be added later).
- Email templates (always light).

## Deliverables
- Updated `src/index.css` (+1 `.dark` block, ~25 lines).
- New `src/components/theme-provider.tsx`.
- Updated `src/main.tsx` (wrap) and `index.html` (FOUC script).
- Working toggle in `src/components/UserMenuDrawer.tsx`.
- Color-audit edits across ~20 component files (mostly 1–2 line swaps each).
