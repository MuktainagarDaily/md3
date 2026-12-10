# Architecture
- Keep pure Town Assistant response parsing in `supabase/functions/town-assistant/responseParsing.ts` so it can be tested independently from the Deno HTTP handler.