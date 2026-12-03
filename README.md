# MCPW-Clean-Water — Clean Water Geotagging & Jurisdiction App

A web application for reporting water spills in Macomb County, MI. A reporter enters a spill summary (location, size, material), the app pins it on an ArcGIS map, identifies every affected jurisdiction, and lists who must be contacted — split into **Response** (who acts now) and **Regulatory** (who must be notified, and by when) panels.

## How It Works

1. Reporter enters a location (address, coordinates, or map click), estimated size, and material type.
2. App geocodes and drops a pin; size optionally draws an impact buffer.
3. Spatial query intersects the pin/buffer with jurisdiction layers (municipality, drain district, subwatershed, shoreline, Coast Guard sector, EPA region) and traces downstream receiving water.
4. Rules engine maps jurisdictions × material × size to required contacts.
5. Results display in Response and Regulatory panels with click-to-call/email links.

## Tech Stack

| Layer | Technology |
| --- | --- |
| Frontend | React 19 + TypeScript + Vite + ArcGIS Maps SDK 5.x (`@arcgis/core`) |
| Backend | FastAPI (Python) |
| Database | PostgreSQL + PostGIS |
| Data | Macomb County (MCPWO enterprise SDE), Michigan, and USGS (NHD/WBD) GIS layers |

## Workstreams

| # | Workstream | Description |
| --- | --- | --- |
| WS1 | Map & Geotagging UI | **Complete** — React 19 + ArcGIS Maps SDK 5.x. Map with search, click-to-pin, drag-to-adjust, geodesic impact buffer, layer toggles (5 layers from WS3 endpoints), jurisdiction highlighting, geolocation, manual coordinate entry. Auth-gated routing, login/logout with JWT. All in `frontend/`. |
| WS2 | Incident Intake & Parsing | **Complete** — Structured form with geocodable address field, free-text parse & auto-fill with async geocoding (`POST /incidents/parse`, copies raw text to description), 10-digit phone validation, submit → `POST /incidents` → `POST /lookup` → results navigation, CERCLA RQ alert, buffer radius sync, reporter info fields, loading/error states. Backend: spill parser (Census + ArcGIS geocoding, intersections without street numbers), material categories, buffer radius, unit conversion, CERCLA thresholds. |
| WS3 | Jurisdiction Layers & Spatial Query | Point/buffer → list of jurisdictions + downstream path — **64 jurisdictions + 1,917 waterways loaded, 38/38 spatial tests passing, GeoJSON endpoints live**. Drain districts + outfalls located in MCPWO SDE (pending export) |
| WS4 | Contacts Directory & Rules Engine | Jurisdictions + material + size → contacts with deadlines — **37 rules (from protocol docs), 35 contacts, 26 verified (21 doc + 5 web), 9 need phone calls** |
| WS5 | Backend API & Data Model | REST API (22 endpoints incl. PATCH), DB, JWT auth, RBAC, webhooks — **207 unit tests + 38 spatial + 9 e2e = 254 total passing** |
| WS6 | Results UI, QA & Deployment | **All pages wired to live data**: SpillResults (jurisdictions + downstream + inline Response/Regulatory contact panels), Contacts (standalone directory), Incidents (filters, status lifecycle with closure reports, re-lookup from history, reporter name + phone), Rules (37 notification rules from protocol docs), Admin (stats, verification, health). Wireframes in `wireframes/`. Needs e2e test scenarios, deployment. |

## API Endpoints

| Method | Path | Auth | Description |
| --- | --- | --- | --- |
| `GET` | `/health` | No | Status check |
| `POST` | `/auth/login` | No | Authenticate, receive JWT (rate-limited: 5/min) |
| `POST` | `/auth/register` | Admin | Register a new user (with role) |
| `GET` | `/layers/jurisdictions` | No | List available jurisdiction layers |
| `GET` | `/layers/jurisdictions/{layer_name}` | No | GeoJSON FeatureCollection for a layer |
| `GET` | `/layers/waterways` | No | GeoJSON flowlines (supports `named_only`, pagination) |
| `POST` | `/lookup` | Responder+ | Location + spill details → jurisdictions + downstream path + contacts |
| `POST` | `/incidents/parse` | Viewer+ | Free-text spill description → structured fields (async geocoding) |
| `GET` | `/incidents` | Viewer+ | List incidents (filterable by status, material, water_body, date range) |
| `POST` | `/incidents` | Responder+ | Save incident, emit event |
| `GET` | `/incidents/{id}` | Viewer+ | Fetch saved incident (used for re-lookup from history) |
| `PATCH` | `/incidents/{id}` | Responder+ | Update status (open → under_review → closed); closing requires closure_report |
| `GET` | `/events` | Viewer+ | Poll incident events (dashboard, Accela) |
| `GET` | `/contacts` | Viewer+ | List contacts (paginated) |
| `POST` | `/contacts` | Admin | Create a contact |
| `DELETE` | `/contacts/{id}` | Admin | Delete a contact |
| `GET` | `/rules` | Viewer+ | List rules (paginated) |
| `POST` | `/rules` | Admin | Create a rule |
| `DELETE` | `/rules/{id}` | Admin | Delete a rule |
| `POST` | `/webhooks` | Admin | Register a webhook URL |
| `GET` | `/webhooks` | Admin | List registered webhooks (paginated) |
| `DELETE` | `/webhooks/{id}` | Admin | Remove a webhook |

## Getting Started

### Prerequisites

- Docker & Docker Compose
- Python 3.11+ (for running scripts outside Docker)

### Local Development

```bash
# 1. Copy env template and set SECRET_KEY
cp .env.example .env

# 2. Start services (API + PostGIS database)
docker compose up -d

# 3. Run database migrations
docker compose exec api alembic upgrade head

# 4. Seed dev users (admin/admin123, responder/responder123, viewer/viewer123)
docker compose exec api python -m scripts.seed_users

# 5. Run E2E tests
./scripts/test_e2e.sh
```

API is available at `http://localhost:8000`. Interactive docs at `/docs` (Swagger) and `/redoc`.

### Authentication

```bash
# Get a JWT token
curl -X POST http://localhost:8000/auth/login \
  -H "Content-Type: application/json" \
  -d '{"username":"responder","password":"responder123"}'

# Use the token
curl http://localhost:8000/events \
  -H "Authorization: Bearer <token>"
```

## Scope

**v1:** Spills to water in Macomb County (Lake St. Clair, Clinton River and tributaries, county drains, storm sewers). Single incident at a time, manual contact via call/email links, saved incident record. Intake emits structured incident events consumable by an external dashboard and the Accela platform.

**Out of scope for v1:** Automated notifications, plume modeling, mobile-native apps, full Accela workflow automation (v1 provides the event hook only).

## Project Milestones

| Phase | Weeks | Work |
| --- | --- | --- |
| Foundations | 1–2 | Stack + schema, source GIS layers, contact schema, app shell |
| Core Build | 3–5 | Pin + buffer, form + parser, lookup query, seed contacts |
| Integrate | 6–7 | Rules engine, `/lookup` live, results panels, downstream trace |
| Pilot | 8 | End-to-end test scenarios, deploy, demo, verify contacts |

See [Architecture.md](Architecture.md) for full details on workstreams, risks, and open questions.
