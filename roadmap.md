# Work roadmap

- [x] Keep guest listing submissions behind authentication, while preventing repeated redirect notifications; add regression coverage.
- [x] Label menu dates accurately and flag menus older than yesterday; add regression coverage.
- [x] Default local news to recent dated articles so old headlines are not presented as current; add regression coverage.
- [ ] Set all 110 Parandwadi shop WhatsApp numbers to 9373065746 and save a SQL patch. (SQL patch saved to `docs/patches/2026-12-01_update_parandwadi_whatsapp.sql` & `supabase/migrations/20261201000000_update_parandwadi_whatsapp.sql`; run in Supabase SQL Editor to apply to live DB.)