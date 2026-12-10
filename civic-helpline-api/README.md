# ApnaTown Civic Helpline API (Java + Spring Boot)

Standalone academic Spring Boot microservice providing structured civic helpline JSON data via `GET` REST endpoints.
This complements (and does **not** replace) ApnaTown's primary Supabase / PostgreSQL backend.

## Prerequisites

- **JDK 21+** (verified locally with JDK 26.0.1)
- No global Maven installation needed — use the included Maven Wrapper (`mvnw.cmd` / `./mvnw`).

## Quick Start

```powershell
cd civic-helpline-api
.\mvnw.cmd spring-boot:run
```

Server starts on `http://localhost:8080` (override with `$env:SERVER_PORT="8090"`).

## Endpoints

- `GET /api/health` — service status check
- `GET /api/civic-helplines` — all town & universal civic helplines
- `GET /api/civic-helplines?city=muktainagar` — town-scoped contacts for Muktainagar + universal emergency numbers (`muktainagar`, `maval`, `bhusawal`, `varangaon`, `bodwad`, `pune`)
- `GET /api/civic-helplines?city=maval&category=police` — filter by category (`municipal`, `water`, `police`, `medical`, `electricity`, `fire`, `women_child`)
- `GET /api/civic-helplines?q=water` — keyword search across department names (EN/MR), numbers, and addresses
- `GET /api/civic-helplines/{id}` — single helpline lookup (returns `404` JSON if missing)

## Connecting from the React Frontend

Add to `.env.local` in the repository root:

```env
VITE_CIVIC_HELPLINE_API_URL="http://localhost:8080"
```

When `VITE_CIVIC_HELPLINE_API_URL` is unset or the Java server is stopped, the React `EssentialServices` page silently falls back to Supabase data without affecting production.

## Running Tests

```powershell
cd civic-helpline-api
.\mvnw.cmd test
```
