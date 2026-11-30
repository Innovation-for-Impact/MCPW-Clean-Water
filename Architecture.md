# Architecture — Clean Water Geotagging & Jurisdiction App

## Overview

A reporter enters a short summary of a water spill in Macomb County, MI (location, size, material). The app pins the spill on an ArcGIS map, finds every jurisdiction it falls in, and lists who must be contacted. Results are split into **Response** and **Regulatory** panels.

**Core flow**

1. Reporter enters location (address, coordinates, or map click), estimated size, and material type.
2. App geocodes and drops a pin; size can optionally draw an impact buffer.
3. Spatial query intersects the pin/buffer with jurisdiction layers (city/township/village, county drain district, Clinton River subwatershed, Lake St. Clair shoreline, Coast Guard sector, EPA region) and traces the downstream receiving water.
4. Rules engine maps jurisdictions × material × size to required contacts.
5. Results show two panels: Response (who acts now) and Regulatory (who must be notified, and by when).

**In scope for v1:** spills to water in Macomb County (Lake St. Clair, Clinton River and tributaries, county drains, storm sewers), single incident at a time, manual contact (call/email links), saved incident record. Intake emits structured incident events consumable by an external dashboard and the Accela platform.

**Out of scope for v1:** automated notifications, plume modeling, mobile-native apps, full Accela workflow automation (v1 provides the event hook only).

## System architecture

| Layer | Technology |
| --- | --- |
| Frontend | ArcGIS Maps SDK for JavaScript 4.x |
| Backend | FastAPI (Python) |
| Database | PostgreSQL + PostGIS |
| Data | Macomb County, Michigan, and USGS (NHD/WBD) GIS layers |

```mermaid
flowchart LR
    WS1["Map UI (WS1)<br/>ArcGIS SDK, pin + buffer"] -->|location| WS2["Intake (WS2)<br/>form + text parser"]
    WS2 -->|incident| WS5["Backend API (WS5)<br/>/lookup, /incidents"]
    WS5 --> WS3["Geo query (WS3)<br/>drains, river, lake"]
    WS3 -->|jurisdiction IDs + downstream path| WS4["Rules engine (WS4)<br/>contacts by area"]
    WS4 --> WS6
    WS5 -->|incident event| EXT

    subgraph WS6["Results UI (WS6)"]
        R["Response: act now<br/>911/fire, municipal DPW,<br/>County EM, USCG Sector Detroit"]
        G["Regulatory: notify<br/>NRC, EGLE PEAS, County Public Works,<br/>Health Dept, EPA Region 5"]
    end

    subgraph EXT["External Integrations"]
        DASH["Dashboard<br/>incident feed & status"]
        ACC["Accela Platform<br/>permit & inspection workflow"]
    end
```

Each box is one workstream. The API is the hand-off point, so WS5 publishes its endpoint contract in week 1.

## Workstreams

Six workstreams, one owner each. WS3 and WS4 are the critical path: the results are only as good as the boundary data and the contact rules.

| # | Workstream | Owner | Depends on | Key deliverable |
| --- | --- | --- | --- | --- |
| WS1 | Map & geotagging UI | | — | Map with search, click-to-pin, size buffer |
| WS2 | Incident intake & parsing | | WS5 schema | Form + free-text parser → structured incident → event output |
| WS3 | Jurisdiction layers & spatial query | | — | Point/buffer → list of jurisdictions |
| WS4 | Contacts directory & rules engine | | WS3 jurisdiction IDs | Jurisdictions + material + size → contacts |
| WS5 | Backend API & data model | | — | REST API, DB, incident storage |
| WS6 | Results UI, QA & deployment | | WS1–WS5 | Response/Regulatory panels, tests, hosting |

### WS1 — Map & geotagging UI

**Goal:** A map where a reporter can find and pin a spill location in Macomb County in under a minute.

**Done when:** A pin placed by search or click sends its coordinates to the intake form, and the buffer and overlay layers display correctly on desktop and phone.

- [ ] **Set up the app shell**
  - Create the frontend project with ArcGIS Maps SDK for JavaScript 4.x
  - Get an ArcGIS developer API key; keep it in an env file, never in the repo
  - Show a basemap centered on Macomb County with Lake St. Clair in view
- [ ] **Add location search**
  - Add the Search widget using ArcGIS World Geocoding
  - Limit results to Macomb County so local addresses come up first
- [ ] **Pin the spill**
  - Click the map to drop a pin; drag it to adjust
  - Show latitude/longitude under the map; allow typing coordinates directly
  - Pass the pin location to the intake form (WS2)
- [ ] **Draw the impact buffer**
  - Draw a circle around the pin, sized from the spill quantity (radius table agreed with WS4)
  - Redraw when the pin moves or the size changes
- [ ] **Add overlay layers**
  - Toggle WS3 layers: municipalities, drain districts, subwatersheds, water bodies
  - Highlight the jurisdictions returned by the lookup
- [ ] **Make it field-ready**
  - Test at phone width; make buttons large enough to tap
  - Add a "Use my location" button (browser geolocation)

**Hands off to:** WS2 and WS5 (pin + buffer). **Needs from:** WS3 (layers).

### WS2 — Incident intake & parsing

**Goal:** Turn whatever the reporter enters into one clean, structured incident record.

**Done when:** The form and a one-line summary like "about 50 gallons of diesel in the Clinton River near Mount Clemens" both produce the same validated record for `POST /incidents`.

- [x] **Agree the incident fields with WS5**
  - Location (lat/long + address), water body, material, quantity, unit, time observed, reporter name and phone, notes
- [ ] **Build the structured form** *(frontend — planning only)*
  - Water body dropdown: Lake St. Clair, Clinton River, tributary/creek, county drain, storm sewer, unknown
  - Material dropdown: oil/fuel, chemical/hazmat, sewage, unknown/other
  - Quantity + unit (gal, bbl, L, lb); allow "unknown"
  - Location fills in from the map pin (WS1)
- [x] **Build the free-text parser**
  - `src/services/spill_parser.py` — regex/keyword extraction of water body, material, quantity, location, time
  - `POST /incidents/parse` endpoint for server-side parsing with `ParseResponse` model
  - Recognizes MCPWO protocol drain names (Vermander, Chapaton, Red Run + 7 connection drains, Big Beaver)
  - Adjacent municipalities (Troy, Madison Heights) for Red Run cross-county spills
- [x] **Normalize and validate**
  - `src/services/units.py` — converts gal/bbl/L/lb to gallons for rules engine
  - `src/services/buffer_radius.py` — quantity_gallons → radius_meters tiered lookup
  - `ParseRequest.text` capped at 5,000 chars (DoS prevention)
- [x] **Map material names to categories**
  - `shared/material-categories.json` — sourced from MCPWO protocol, shared with frontend
  - Key-order-dependent matching: oil_fuel → chemical_hazmat → sewage → unknown_other
- [x] **Build a test set**
  - 22 test cases in `tests/parser-test-cases.json` + 6 edge case tests in `tests/test_spill_parser.py`
  - All 28 parser tests passing

- [x] **Emit incident events**
  - On successful intake, produce a structured incident event (JSON) containing location, material, size, timestamp, jurisdictions, and status
  - Events are published via the backend (WS5) for consumption by an external dashboard or the Accela platform
  - Event schema must be stable and versioned so external consumers don't break on changes

**Hands off to:** WS5 (validated incident + event). **Needs from:** WS1 (pin), WS4 (material categories).

### WS3 — Jurisdiction layers & spatial query

**Goal:** For any point in Macomb County, return every jurisdiction and water body the spill affects.

**Done when:** The lookup returns the correct municipality, drain district, subwatershed, receiving water, and downstream path for every boundary test case.

- [x] **Inventory data sources**
  - Make a table: layer, source URL, format, last updated, owner
  - Check Macomb County GIS open data first, then Michigan GIS Open Data, then USGS (NHD for water, WBD for watersheds)
- [x] **Collect the layers**
  - Municipal boundaries (cities, townships, villages) — 41 loaded
  - County drain districts — **pending** (waiting on Macomb County Public Works)
  - Clinton River subwatersheds (HUC-12) — 21 loaded
  - Water bodies and stream flowlines (NHD) — 1,917 flowlines loaded (726 named, 1,889 with downstream links)
  - Storm sewer outfalls — **pending** (waiting on Public Works)
  - Lake St. Clair shoreline — 1 loaded; county boundary — 1 loaded
- [x] **Load into PostGIS**
  - Reprojected to EPSG:4326; stable jurisdiction IDs (`{layer}_{slug}`)
  - Spatial indexes on all geometry columns; 64 jurisdictions total
  - Quarterly refresh script: `scripts/refresh_gis_data.py`
- [x] **Write the lookup query**
  - `src/services/spatial.py` — `lookup_jurisdictions` (ST_Intersects), `find_nearest_water` (ST_DWithin)
  - Median 4.3ms, p95 9.1ms (benchmark 2026-11-04)
- [x] **Snap to water and trace downstream**
  - `trace_downstream` follows NHD flowlines; longest path 42 segments, median 0.6ms
  - NHD does not include Lake St. Clair as a flowline — Clinton River terminates at "Clinton River Spillway"
- [ ] **Share layers with the map**
  - GeoJSON endpoints live: `GET /layers/jurisdictions`, `GET /layers/jurisdictions/{layer_name}`, `GET /layers/waterways`
  - Waiting on WS1 to confirm if ArcGIS feature layers or vector tiles needed instead
- [x] **Write boundary tests**
  - 38 spatial tests passing (10 boundary test points in `tests/boundary-test-cases.json`)
  - 2 tests skipped for TC10 terminal segment (no downstream path)

**Hands off to:** WS4 and WS5 (jurisdiction IDs + downstream path), WS1 (layers).

### WS4 — Contacts directory & rules engine

**Goal:** Given the jurisdictions and spill details, return exactly who to contact — split into Response and Regulatory — with deadlines.

**Done when:** Every test scenario returns the correct contact list, and every contact has a source link and a verified date.

- [x] **Define the contact table**
  - Agency, role (Response or Regulatory), jurisdiction ID, phone, after-hours phone, email, hours, reporting deadline, source URL, last verified date
- [x] **Research and seed contacts**
  - 35 contacts seeded via `scripts/seed_contacts.py`
  - Sources: MCPWO protocol, Red Run Drain Spill Response (Sept 2026), 180522 Spill Response Cards (2018)
  - Response: 911/local fire departments, municipal DPWs, USCG Sector Detroit, cleanup contractors
  - Regulatory: NRC, EGLE PEAS, Macomb County Public Works, Health Dept, EPA Region 5, OCWRC
  - Verification dates: `VERIFIED_2026` (Oct 2026), `RED_RUN_2026` (Sept 2026), `NEEDS_VERIFICATION` (2018 data)
- [x] **Research reporting rules**
  - CERCLA RQ lookup in `src/services/cercla.py` — 40 CFR 302.4 thresholds for 17 substances
  - Michigan Part 5 spill rules, OPA 90 routing, MCPWO protocol deadlines coded into rules
- [x] **Build the rules table**
  - 35 rules in `scripts/seed_rules.py`: jurisdiction type × water body × material × size threshold → contact, required/optional, deadline
- [x] **Write the rules engine**
  - `src/services/rules_engine.py` — `evaluate_rules` matches jurisdiction layers + material + quantity, returns deduplicated contacts sorted by priority
  - Wired into `POST /lookup` via `src/services/lookup.py`
- [x] **Set up contact verification**
  - `src/services/contact_verification.py` — `check_all_contacts`, `get_verification_summary` for admin reporting
  - 14 municipal contacts from 2018 still need phone re-verification before pilot
- [x] **Write scenario tests**
  - 8 rules engine scenario tests in `tests/test_rules_engine.py`
  - 9 PostGIS e2e integration tests (incident → spatial → rules → contacts → event)

**Hands off to:** WS5 and WS6 (contact lists). **Needs from:** WS3 (jurisdiction IDs), WS2 (material categories).

### WS5 — Backend API & data model

**Goal:** One API that ties intake, spatial lookup, and contact rules together.

**Done when:** All endpoints are deployed with docs, and the frontend can run a full lookup end to end.

- [x] **Set up the stack**
  - FastAPI (Python) + PostgreSQL with PostGIS + async SQLAlchemy 2.x + asyncpg + GeoAlchemy2
  - Docker Compose for local development so everyone runs the same setup
- [x] **Publish the API contract in week 1**
  - Define models for Incident, Jurisdiction, Contact, and LookupResult
  - Share the auto-generated API docs with WS1, WS2, and WS6
  - `openapi.json` exported to repo with all 9 endpoints
- [x] **Build the endpoints**
  - `POST /lookup`: location + spill details → jurisdictions (WS3) + contacts (WS4) *(mock until WS3/WS4 ready)*
  - `POST /incidents`: save an incident and its lookup result; emit an incident event
  - `GET /incidents/{id}`: fetch a saved incident
  - `GET /events`: poll incident events for external consumers (dashboard, Accela)
  - `POST /auth/login`: JWT authentication
  - `POST /auth/register`: admin-only user registration
  - `POST/GET/DELETE /webhooks`: admin-only webhook management
  - `GET /health`: status check for hosting
- [x] **Event publishing & integration hooks**
  - On incident creation, publish a versioned incident event to the events table (JSONB)
  - Webhook dispatch: async BackgroundTask with concurrent delivery, SSRF protection, 5s timeout
  - Accela stub adapter: logs mapped payload, configurable via env vars
- [x] **Set up the database**
  - Tables for incidents, contacts, rules, jurisdictions, events, users, webhooks, and join tables
  - Alembic async migrations with PostGIS support
- [x] **Add access control**
  - JWT auth with PyJWT + bcrypt; three roles: responder, viewer, admin
  - `RequireRole` dependency for per-endpoint RBAC enforcement
  - All keys and passwords in environment variables
- [x] **Add an audit trail**
  - Timestamp every incident create and update
  - Authenticated user ID recorded in every event payload (`created_by`)
- [x] **Write tests**
  - 207 unit tests on SQLite + 38 spatial tests on PostGIS + 9 PostGIS e2e = **254 total passing**
  - CI pipeline: ruff lint + unit tests on every push/PR; spatial tests via manual `workflow_dispatch`

**Hands off to:** everyone (API URL + docs). **Needs from:** WS3 (lookup query), WS4 (rules engine).

### WS6 — Results UI, QA & deployment

**Goal:** Show the reporter a clear, actionable list of who to contact, and ship a reliable pilot.

**Done when:** All test scenarios pass end to end, and the app is live at a shareable URL.

- [ ] **Build the results panels**
  - Response panel: who to call now, in order, with click-to-call
  - Regulatory panel: who must be notified, with each deadline (e.g., "within 24 hours")
  - Show each contact's source and last verified date
- [ ] **Add an incident summary**
  - A copy-able block (location, coordinates, material, size, time) to read over the phone or paste into an email
- [ ] **Add an incident report export**
  - Printable/PDF report with a map snapshot and the contact list
- [ ] **Run end-to-end test scenarios**
  - Oil sheen on Lake St. Clair
  - Chemical release in the Clinton River
  - Discharge from a storm drain
  - Sewage overflow into a county drain
  - For each: check jurisdictions, contacts, and deadlines against WS3 and WS4's expected results
- [ ] **Deploy**
  - Automated build and deploy on every merge
  - Host the frontend as a static site and the API as a container; keep separate staging and production
- [ ] **Add a disclaimer**
  - Visible note that the app supports, but does not replace, required reporting
- [ ] **Run the pilot demo**
  - Walk the team through every scenario; log issues and assign fixes

**Needs from:** all workstreams.

## Milestones

Proposed phases; adjust weeks to the team's schedule. A phase starts only when the gate before it passes.

```mermaid
flowchart LR
    P1["Foundations<br/>Weeks 1–2"] --> G1{{"Data sourced"}} --> P2["Core build<br/>Weeks 3–5"] --> G2{{"Lookup works"}} --> P3["Integrate<br/>Weeks 6–7"] --> G3{{"Contacts verified"}} --> P4["Pilot<br/>Week 8"]
```

| Phase | Weeks | Work |
| --- | --- | --- |
| Foundations | 1–2 | WS5: stack + schema · WS3: source layers · WS4: contact schema · WS1: app shell, API key |
| Core build | 3–5 | WS1: pin + buffer · WS2: form + parser · WS3: lookup query · WS4: seed contacts |
| Integrate | 6–7 | WS4: rules engine · WS5: `/lookup` live · WS6: results panels · WS3: downstream trace |
| Pilot | 8 | WS6: test scenarios, deploy + demo · WS4: verify contacts · All: fixes + handoff |

Contacts must be verified before any pilot use.

## Risks & open questions

The biggest risk is a wrong or stale contact during a real spill, so every contact row needs a source and a verified date.

**Risks**

- Stale contacts → show "last verified" per contact; schedule re-checks (WS4).
- Boundary data gaps (drain districts, storm sewer networks) → fall back to the parent jurisdiction and flag it (WS3).
- Free-text parsing errors → always require user confirmation of parsed fields (WS2).
- ArcGIS credit/licensing limits on geocoding → cache results; confirm license tier early (WS1/WS5).
- Legal reliance → clear disclaimer that the app supports, not replaces, required reporting.

**Open questions**

- [ ] Will Macomb County Public Works share storm sewer and outfall GIS data? *(outreach pending — public.works@macombgov.org / 586-469-5325)*
- [ ] Who are the users: field responders, facility operators, or the public?
- [ ] ArcGIS Online org account, or developer API key only?
- [x] Does v1 need saved incident history, or lookup only? → **Yes.** `GET /incidents` supports filtering by status, material, water_body, and date range.
- [x] Should size thresholds use the regulatory reportable-quantity tables from day one? → **Yes.** CERCLA RQ lookup implemented in `src/services/cercla.py` (40 CFR 302.4, 17 substances).
- [ ] What Accela record type should incident events map to (service request, permit, inspection)?
- [ ] Does the county already have an Accela Construct API key and environment, or does one need to be provisioned?
- [x] What external dashboard will consume incident events, and does it need push (webhook) or pull (polling)? → **Both.** `GET /events` for polling + webhook dispatch with retry/dead-letter for push.
