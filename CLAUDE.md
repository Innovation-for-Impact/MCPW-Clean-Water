# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project Overview

FastAPI async backend + React frontend for Macomb County spill response. A reporter enters spill details (location, size, material), the system identifies affected jurisdictions via spatial query, and returns required contacts split into Response and Regulatory panels.

**Stack**: React 19 + ArcGIS Maps SDK 5.x + Vite + TypeScript (frontend) | FastAPI + SQLAlchemy 2.x async + PostgreSQL/PostGIS + Alembic migrations + JWT auth (PyJWT) with RBAC (admin/responder/viewer) (backend).

## Commands

```bash
# Frontend (from frontend/)
cd frontend && npm install
npm run dev          # Vite dev server (localhost:5173)
npm run build        # TypeScript check + production build → dist/
npm run lint         # oxlint

# Backend dependencies
pip install -r requirements.txt
pip install -r requirements-test.txt  # adds pytest, httpx, aiosqlite

# Run tests (excludes PostGIS-dependent tests)
SECRET_KEY=test-key DATABASE_URL="sqlite+aiosqlite:///" python -m pytest tests/ -v --tb=short --ignore=tests/test_spatial.py --ignore=tests/test_postgis_e2e.py

# Run a single test file
SECRET_KEY=test-key DATABASE_URL="sqlite+aiosqlite:///" python -m pytest tests/test_auth.py -v

# Run a single test by name
SECRET_KEY=test-key DATABASE_URL="sqlite+aiosqlite:///" python -m pytest tests/test_auth.py -v -k "test_login_success"

# Docker: start services, run migrations, seed users
docker compose up -d
docker compose exec api alembic upgrade head
docker compose exec api python -m scripts.seed_users

# Alembic migrations (requires DATABASE_URL pointing to PostGIS)
alembic upgrade head
alembic revision --autogenerate -m "description"

# Run spatial tests against PostGIS (requires loaded data)
SECRET_KEY=test-key DATABASE_URL="postgresql+asyncpg://postgres:postgres@localhost:5432/cleanwater" TEST_DATABASE_URL="postgresql+asyncpg://postgres:postgres@localhost:5432/cleanwater" python -m pytest tests/test_spatial.py -v

# Run PostGIS e2e tests (incident → spatial lookup → rules → contacts → event)
SECRET_KEY=test-key DATABASE_URL="postgresql+asyncpg://postgres:postgres@localhost:5432/cleanwater" TEST_DATABASE_URL="postgresql+asyncpg://postgres:postgres@localhost:5432/cleanwater" python -m pytest tests/test_postgis_e2e.py -v

# Data pipeline: download, clip, assign IDs, load jurisdictions
python scripts/download_layers.py --all
python scripts/clip_and_reproject.py
python -m scripts.load_layers          # --dry-run to preview

# Waterway pipeline: load NHDPlus HR flowlines + build downstream links
python -m scripts.load_waterways -i data/raw/waterways/NHDPLUS_H_0409_HU4_GDB.gdb --layer NHDFlowline --clip data/raw/municipalities/macomb_county_boundary.geojson
python -m scripts.build_downstream_links -i data/raw/waterways/NHDPLUS_H_0409_HU4_GDB.gdb --layer NHDPlusFlow

# Quarterly GIS data refresh (download + clip + reload all layers)
DATABASE_URL="postgresql+asyncpg://postgres:postgres@localhost:5432/cleanwater" python -m scripts.refresh_gis_data
DATABASE_URL="..." python -m scripts.refresh_gis_data --dry-run        # preview only

# Generate TypeScript types from OpenAPI schema
SECRET_KEY=test-key DATABASE_URL="sqlite+aiosqlite:///" python -m scripts.generate_types  # outputs shared/api-types.ts

# Lint
ruff check . && ruff format .
```

## Architecture

### Frontend (`frontend/`)
React 19 + TypeScript + Vite + ArcGIS Maps SDK 5.x (`@arcgis/core`). Linted with oxlint.

- **State management**: Two React Contexts in `src/context/`: `MapContext` (pin, buffer, lookup results, overlay layers — actions: `SET_PIN`, `SET_BUFFER`, `SET_LOOKUP_RESULT`, `TOGGLE_LAYER`, `CLEAR_PIN`, `CLEAR_LOOKUP_RESULT`) and `AuthContext` (token, userRole — actions: `SET_AUTH`, `LOGOUT`). Split to prevent cross-domain re-renders.
- **Map initialization**: `useMapView` hook creates ArcGIS `MapView` centered on Macomb County (42.65°N, -82.93°W), zoom 11. Falls back to `streets` basemap if no API key.
- **Core map components** (`src/components/`): `SpillPin` (click-to-pin + drag via SketchViewModel), `ImpactBuffer` (geodesic buffer via `geometryEngine`), `SearchWidget` (ArcGIS Search with US country code), `LayerToggle` (lazy-loads GeoJSON layers from `/layers/` endpoints), `JurisdictionHighlight` (highlights matched jurisdictions from lookup results), `CoordinateDisplay`/`CoordinateInput`, `GeolocateButton`.
- **Pages**: `ReportSpillPage` (map + intake form with geocodable address field + text parser auto-fill), `SpillResultsPage` (jurisdictions, downstream, inline Response/Regulatory contact panels), `ContactsPage` (standalone contact directory), `IncidentsPage` (history with filters, status management, re-lookup, reporter name + phone), `RulesPage` (notification rules reference), `AdminPage` (stats, verification, health). Auth-gated via `App.tsx` routing.
- **API client**: `src/services/api.ts` — `apiFetch` wrapper with Bearer token, 401 auto-logout. `src/services/auth.ts` — login/logout with localStorage JWT.
- **Env vars**: `VITE_ARCGIS_API_KEY` (ArcGIS API key), `VITE_API_URL` (backend URL, defaults to `localhost:8000`)

### Backend Request Flow
1. Route handler (`src/api/routes/`) validates auth via `RequireRole` dependency
2. Handler calls service layer (`src/services/`) with DB session from `get_db` dependency
3. Service layer uses SQLAlchemy async ORM; spatial queries use GeoAlchemy2 functions (ST_MakePoint, ST_DWithin)
4. Models (`src/models/`) define PostGIS geometry columns via GeoAlchemy2

### Key Backend Patterns
- **Dependency injection**: `src/api/dependencies.py` provides `get_db` (async session) and `RequireRole` (hierarchical RBAC: admin > responder > viewer — e.g., `RequireRole("viewer")` grants access to all three roles)
- **Database config**: `src/models/database.py` — reads `DATABASE_URL` env var, creates async engine and session factory. `Base` (DeclarativeBase) lives here.
- **Lookup orchestration**: `src/services/lookup.py` — `run_lookup` ties spatial queries + rules engine together for `POST /lookup`
- **Spill parser**: `src/services/spill_parser.py` — async `parse_spill_text` extracts material, quantity, water body, and location from free text. Geocodes street addresses and intersections (e.g., "Gratiot Ave and Crocker Blvd, Mt Clemens") via US Census Bureau geocoder with ArcGIS fallback, constrained to Macomb County bounding box. Raw text is copied into the Description field on parse.
- **Rules engine**: `src/services/rules_engine.py` — `evaluate_rules` matches jurisdiction layers + material + quantity against rules, filters contacts by specific jurisdiction IDs from the spatial query, returns deduplicated contacts sorted by priority. 37 rules sourced from MCPWO Spill Response Protocol (2018) and Red Run Drain Spill Response (Sept 2026).
- **Spatial service**: `src/services/spatial.py` — `lookup_jurisdictions`, `find_nearest_water`, `trace_downstream` (PostGIS queries)
- **Rate limiting**: `src/api/rate_limit.py` — slowapi limiter, trusts `X-Forwarded-For` only when `TRUSTED_PROXY=true`
- **Alembic config**: `alembic.ini` sets `script_location = src/alembic`
- **App entry point**: `src/api/main.py`

### Models (all inherit from `Base` in `src/models/database.py`)
- `incident.py` — Geography POINT for spill location, `closure_report` text field for incident close-out
- `jurisdiction.py` — Geography MULTIPOLYGON for jurisdiction boundaries
- `waterway.py` — Geography LINESTRING for waterways/downstream tracing
- `webhook_delivery.py` — webhook delivery tracking (attempts, retries, dead-letter)
- `user.py`, `event.py`, `webhook.py`, `contact.py`, `rule.py`, `association.py`

### Testing Infrastructure
Tests use SQLite in-memory via `aiosqlite` (no Docker needed). `tests/conftest.py` applies extensive monkey-patches to make SQLAlchemy/GeoAlchemy2 work on SQLite:
- Compiles UUID → CHAR(32), JSONB → TEXT, Geography → TEXT
- Disables GeoAlchemy2 spatial admin hooks and GIST index creation
- Registers SQLite function stubs for PostGIS functions (ST_MakePoint, ST_SetSRID, ST_DWithin, ST_X, ST_Y, AsBinary, AsEWKB, etc.)
- Patches `async_session_factory` in `src.models.database` and `src.services.events` so background tasks (e.g., `dispatch_webhooks`) use the test DB
- The `setup_database` autouse fixture skips table create/drop when `TEST_DATABASE_URL` points to PostgreSQL (spatial tests use persistent data); it disposes the engine's connection pool after each test to avoid asyncpg event loop affinity issues
- `seed_users` uses get-or-create pattern so it works on persistent PostGIS databases across repeated test runs

**PostGIS e2e tests** (`test_postgis_e2e.py`): Full-chain integration tests using `boundary-test-cases.json`. Creates its own engine per fixture invocation — asyncpg connections are bound to the event loop that created them, and pytest-asyncio creates a new loop per test, so module-level engines cause "attached to a different loop" errors.

**Important**: bcrypt is pinned to 4.0.1 because passlib is incompatible with bcrypt 5.x. `asyncio_mode = "auto"` in `pyproject.toml` means async test functions run without `@pytest.mark.asyncio`.

**Test status**: 219 unit tests (SQLite) + 38 spatial tests (PostGIS) + 9 e2e tests (PostGIS) = **266 total** (2 spatial skipped for TC10 terminal segment).

## Environment Variables
- `SECRET_KEY` — **required**, JWT signing key
- `DATABASE_URL` — **required**, async SQLAlchemy URL (`postgresql+asyncpg://...` or `sqlite+aiosqlite:///`)
- `TEST_DATABASE_URL` — optional, overrides DATABASE_URL for tests
- `LOG_LEVEL` — optional, default `INFO`
- `LOG_FORMAT` — optional, default `text` (set to `json` for structured JSON logs in production)
- `CORS_ORIGINS` — optional, comma-separated allowed origins (defaults to `localhost:3000,localhost:5173`)
- `ENVIRONMENT` — optional, set to `production` to block dev seed scripts and require `--confirm` on GIS refresh
- `TRUSTED_PROXY` — optional, set to `true` behind a reverse proxy to trust `X-Forwarded-For` for rate limiting

## Dev Users (seeded via `python -m scripts.seed_users`)
- `admin` / `admin123` (admin role)
- `responder` / `responder123` (responder role)
- `viewer` / `viewer123` (viewer role)

## Workstreams
- **WS1**: Map & Geotagging UI — **complete**. React + ArcGIS map with pin, buffer, search, geolocation, layer toggles, jurisdiction highlighting. All in `frontend/`.
- **WS2**: Incident Intake & Parsing — **complete**. Full intake form with geocodable address field, parse auto-fill (async geocoding: Census + ArcGIS fallback, copies raw text to description), 10-digit phone validation, submit → lookup → results flow, CERCLA alert, buffer sync.
- **WS3**: Jurisdiction Layers & Spatial Query — **complete**. 64 jurisdictions + 1,917 waterways loaded, GeoJSON endpoints live. Drain districts pending MCPWO export.
- **WS4**: Contacts Directory & Rules Engine — **complete**. 37 rules (from protocol docs), 35 contacts, 9 contacts still need phone re-verification.
- **WS5**: Backend API & Data Model — **complete**. 22 endpoints (incl. PATCH incidents with status transition enforcement), JWT auth, RBAC, 266 tests passing.
- **WS6**: Results UI, QA & Deployment — **in progress**. All pages wired to live data: SpillResults (jurisdictions + downstream + inline Response/Regulatory contact panels), Contacts (standalone directory), Incidents (filters, status management with closure reports, re-lookup from history, reporter name + phone), Rules (notification reference from protocol docs), Admin (stats, verification, health). Needs e2e test scenarios, deployment.
- **UI Wireframes**: 6 HTML pages in `wireframes/` — design reference

## Data Pipeline
- **Loaded**: municipalities (41), shoreline (1), county boundary (1), subwatersheds (21) — 64 jurisdictions; NHDPlus HR waterways (1,917 flowlines, 1,889 with downstream links)
- **Scripts**: `download_layers.py` → `clip_and_reproject.py` → `load_layers.py` (jurisdictions), `load_waterways.py` → `build_downstream_links.py` (waterways)
- **Jurisdiction IDs**: format `{layer}_{slug}` (e.g., `muni_mt_clemens`, `shoreline_lake_st_clair`, `county_macomb`, `ws_plum_brook`)
- **Pending**: drain districts + outfalls from MCPWO enterprise SDE (see `.aprx` file for data structure; needs export by MCPWO GIS team)

## Known Issues
- Spatial tests skip without `TEST_DATABASE_URL` pointing to PostGIS with loaded data.
- SQLite `ST_DWithin` stub in `conftest.py` always returns `True` — spatial filtering bugs won't be caught by unit tests, only by PostGIS spatial tests.
- NHD does not include Lake St. Clair as a flowline — the Clinton River terminates at "Clinton River Spillway" near the lake.
- TC10 `trace_downstream` and `downstream_flags` tests skip because the nearest segment is terminal (no downstream path).
- Rules engine uses `match_all` in seed to create per-contact rules for municipality-scoped notifications. The `muni_`/`ws_` prefix filter in `seed_rules.py` prevents false matches (e.g., "Public Works" matching county-level contacts).
- `openapi.json` is committed for reference but not CI-verified (Pydantic version differences cause schema drift). Regenerate with: `SECRET_KEY=x DATABASE_URL="sqlite+aiosqlite:///" python -c "from src.api.main import app; import json; print(json.dumps(app.openapi(), indent=4))" > openapi.json`
- `RequestLoggingMiddleware` uses Starlette's `BaseHTTPMiddleware` (creates a task per request, prevents streaming). Fine at current scale; revisit if adding SSE.

## Breaking API Changes
- **`POST /lookup` — `material` field is now optional** (was required). Clients that omitted `material` previously got 422; now they get results filtered to material-agnostic rules only.

## CI

GitHub Actions workflows in `.github/workflows/`:
- **ci.yml** — lint (ruff), unit-tests (219 SQLite), spatial-tests (PostGIS, manual `workflow_dispatch` only)
- **cache-geodata.yml** — one-time `workflow_dispatch` to upload `data/raw/` (~260MB) for spatial-tests

## Linting

**Backend**: `ruff.toml` — Python 3.11, line-length 120. Rules: `E`, `F`, `I`, `B`, `RUF`, `BLE` (`B008` ignored for FastAPI `Depends()`). Per-file ignores for forward refs in models and conftest import order.

**Frontend**: oxlint (`.oxlintrc.json`) — React hooks rules + TypeScript + oxc plugins. `noImplicitAny: true` in `tsconfig.app.json`.

## Docker

- `Dockerfile` — non-root `appuser`, slim image
- `docker-compose.yml` — requires `POSTGRES_PASSWORD` and `SECRET_KEY` via `.env` (no hardcoded defaults for secrets), resource limits (1G db, 512M api)

## Wireframes

6 self-contained HTML files in `wireframes/` with inline CSS — design reference for WS1/WS2/WS6 frontend.

**Design system**: Open Sans font, navy/blue palette (`--navy: #002744`, `--accent: #0059B3`), flat/institutional aesthetic (no cards/shadows), left sidebar layout (240px), Macomb County seal logo.
