## Why

Dark mode currently looks dull and low-contrast (screenshot). Root causes found after scanning the codebase:

1. **WhatsApp green text is hardcoded `hsl(142 70% 35%)`** — a *dark* green that becomes nearly invisible on the dark card background. Used in `Home.tsx` (CompactShopCard WA chip), `ShopDetail.tsx` (WA + Maps quick actions), `MyShop.tsx` (success status), `UserMenuDrawer.tsx` (admin tier badge).
2. **Maps/blue accent** is hardcoded `hsl(211 100% 40%)` text on `/0.1` bg — same dark-on-dark issue.
3. **UserMenuDrawer tier chips** hardcode `hsl(214 85% 36%)` blue text — invisible on dark.
4. **Hero subtitle** (`MUKTAINAGAR · JALGAON DISTRICT · MAHARASHTRA`) uses `text-primary-foreground/50` — too faint.
5. **Dark tokens themselves** could use a small contrast lift: brighter foreground, brighter muted-foreground, slightly lifted card surface so cards separate from background.

Everything else flagged by the `rg` sweep is **intentional**: black scrims on photos (`bg-black/55`, `bg-black/95`), lightbox white text on photo, modal `bg-black/50` overlays, ShopCard's solid Call/WA buttons (already readable). Those stay.

## Plan

### 1. Add brand tokens to `src/index.css`

Inside `:root` (light) and `.dark` add WhatsApp + Maps brand tokens that already adapt per theme. This is the only "design system" change — no Tailwind config change needed since these are referenced as `hsl(var(--whatsapp))` inline.

Light:
```
--whatsapp: 142 70% 35%;
--whatsapp-soft: 142 70% 45% / 0.12;
--maps:     211 100% 40%;
--maps-soft: 211 100% 45% / 0.10;
```

Dark (lighter, more saturated so they read on dark surfaces):
```
--whatsapp: 142 65% 60%;
--whatsapp-soft: 142 70% 55% / 0.18;
--maps:     211 95% 65%;
--maps-soft: 211 95% 60% / 0.18;
```

### 2. Tune dark palette for contrast (`src/index.css` `.dark` block)

Small, conservative bumps — keep current hue intent:
- `--foreground`: `40 20% 96%` → `40 25% 98%` (slightly brighter body text)
- `--muted-foreground`: `220 12% 65%` → `220 14% 74%` (was the main "dim" complaint)
- `--card`: `220 22% 12%` → `220 22% 14%` (card lifts a bit more above bg)
- `--border`: `220 15% 22%` → `220 15% 26%` (visible card edges)

### 3. Swap hardcoded HSLs for tokens

- `src/pages/Home.tsx` line 180 — WA chip → `background: 'hsl(var(--whatsapp-soft))', color: 'hsl(var(--whatsapp))'`
- `src/pages/ShopDetail.tsx` line 583 (WA) and 595 (Maps) — same swap (use `--maps-soft` / `--maps` for the Maps button)
- `src/pages/MyShop.tsx` line 797 — success status → `--whatsapp-soft` / `--whatsapp`
- `src/components/UserMenuDrawer.tsx` lines 30–31 — replace member/admin chip HSLs with `hsl(var(--primary) / 0.15)` + `hsl(var(--primary))` (member) and `hsl(var(--whatsapp-soft))` + `hsl(var(--whatsapp))` (admin)

`ShopCard.tsx` solid buttons (`#25D366`, `hsl(211 100% 45%)`) keep their solid brand color — text is white, contrast is fine in both themes. Leave them.

### 4. Hero subtitle visibility (`src/pages/Home.tsx`)

- Line 588: `text-primary-foreground/50` → `text-primary-foreground/70` so the location line reads cleanly on the blue hero.

### 5. Leave intentional dark overlays alone

No changes to: `ImageLightbox` (full-screen black scrim, white text is correct), `BannerPopup` / `BannerPreview` close-button scrims on photos, modal overlays (`bg-black/50` is standard), `ShopDetail` image badge (`bg-black/55` on photo), `UserMenuDrawer` line 208 (white dot on solid primary gradient), `ShopCard` `text-white` on solid colored buttons.

## Out of scope

- Admin dashboard styling (per earlier project rule).
- Light-theme appearance — only adjusting tokens that scope to `.dark` and adding semantic brand vars also available to light.
- New color picker / multiple dark palettes.
- Marathi font / layout work.

## Verification

After edits:
- Reload Home in dark mode — confirm WA chip on Recently Added cards is now legible green, subtitle line under "Muktainagar Daily" is readable, cards visually separate from background.
- Open a shop detail in dark mode — confirm WA + Maps quick-action buttons read clearly.
- Open user menu — confirm member/admin tier chips are legible.
- Toggle back to light mode — visual unchanged (only `.dark` block + new brand vars touched; light retains its existing dark-green / dark-blue text, which works on light bg).
- `tsc --noEmit` for type safety (no API changes expected).
