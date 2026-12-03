# WS1 — Map & Geotagging UI: Implementation Plan

## Goal

A map where a reporter can find and pin a spill location in Macomb County in under a minute.

## Done When

A pin placed by search or click sends its coordinates to the intake form, and the buffer and overlay layers display correctly on desktop and phone.

## Dependencies

| Direction | Workstream | What |
| --- | --- | --- |
| Needs from | WS3 | Published jurisdiction layers (municipalities, drain districts, subwatersheds, water bodies) |
| Hands off to | WS2 | Pin coordinates + address for the intake form |
| Hands off to | WS5 | Pin + buffer geometry for spatial lookup |

## Technology

- **React 18** — UI framework (component-based, hooks for state and lifecycle)
- **Vite** — build tool and dev server
- **TypeScript** — type safety across components and ArcGIS types
- **`@arcgis/core`** — ArcGIS Maps SDK for JavaScript 4.x (ES modules, tree-shakable)
- **ArcGIS World Geocoding Service** — address search
- **ArcGIS Feature Layers / Vector Tiles** — overlay layers from WS3
- **React Context + `useReducer`** — shared state for pin, buffer, and lookup results across components

## Implementation Tasks

### Phase 1 — Foundations (Weeks 1–2) ✅ COMPLETE

#### 1.1 Set up the app shell

- [x] Scaffold the frontend project with Vite + React + TypeScript
  - Scaffolded with Vite; React 19 + TypeScript 7 + `@arcgis/core` 5.2.11
  - ArcGIS assets configured, Vite handles CSS imports
- [x] Obtain an ArcGIS developer API key
  - `.env.example` created with `VITE_ARCGIS_API_KEY`; `.env` in `.gitignore`
- [x] Create the `MapContext` (React Context + `useReducer`)
  - Shared state: pin, bufferRadiusM, lookupResult, activeOverlays, auth
  - Actions: `SET_PIN`, `CLEAR_PIN`, `SET_BUFFER`, `SET_LOOKUP_RESULT`, `CLEAR_LOOKUP_RESULT`, `TOGGLE_LAYER`, `SET_AUTH`, `LOGOUT`
- [x] Build the `<MapView />` component (via `MapPanel` + `useMapView` hook)
  - ArcGIS `MapView` initialized via `useEffect` ref-based hook
  - Center: 42.65°N, -82.93°W, zoom 11 (Macomb County + Lake St. Clair)
  - Falls back to `streets` basemap if no API key; proper cleanup on unmount
- [x] Set up the project structure — matches proposed layout
- [x] Verify the map loads in desktop browsers

#### 1.2 Add location search

- [x] ArcGIS `Search` widget added (`SearchWidget.tsx`)
  - Configured with `countryCode: "US"`, popupEnabled: false
  - On result: dispatches `SET_PIN` with coordinates + address

### Phase 2 — Core Build (Weeks 3–5) ✅ COMPLETE

#### 2.1 Pin the spill

- [x] `<SpillPin />` — click-to-pin, drag via `SketchViewModel`, one pin at a time, dispatches `SET_PIN`
- [x] `<CoordinateDisplay />` — read-only lat/lon (6 decimals), shows address if available
- [x] `<CoordinateInput />` — manual entry with `isInMacombBounds()` validation, pans map on submit
- [x] Pin state flows to intake form via `MapContext` (no prop drilling)

#### 2.2 Draw the impact buffer

- [x] `<ImpactBuffer />` — `geometryEngine.geodesicBuffer()`, semi-transparent blue polygon
  - Redraws on pin or bufferRadius change; clears when pin is null
- [x] `bufferTable.ts` — 7-tier lookup table matching backend `buffer_radius.py`, DEFAULT_BUFFER_M = 500m
- [x] Buffer radius stored in context for WS5 spatial query

#### 2.3 Add overlay layers

- [x] `<LayerToggle />` — fetches available layers from `/layers/jurisdictions`, lazy-loads GeoJSON, caches loaded layers
  - 5 layers: municipality, subwatershed, shoreline, county, waterways
  - Custom renderers per layer type; default: municipality on, others off
- [x] `<JurisdictionHighlight />` — highlights matched jurisdictions from lookup results with distinct renderer

### Phase 3 — Integrate & Polish (Weeks 6–7) ✅ COMPLETE

#### 3.1 Polish for desktop

- [x] Desktop layout — full-height map, sidebar + controls, responsive CSS
- [x] `<GeolocateButton />` — browser geolocation API, loading/error states, dispatches `SET_PIN`
- [x] Performance — layers lazy-loaded, blob URLs revoked on unmount, layer cache
- [ ] Accessibility — input labels present, ARIA in structure; full WCAG audit pending

### Phase 4 — Pilot (Week 8)

#### 4.1 Pilot readiness

- [x] Pin placement via search, click, geolocation, and manual entry — all working
- [x] Buffer draws and redraws correctly
- [x] Overlay layers toggle and highlight correctly
- [ ] End-to-end test scenarios with WS6
- [ ] Document ArcGIS API key tier and credit usage

## Key Decisions & Constraints

| Decision | Notes |
| --- | --- |
| Frontend framework | React 18 + TypeScript, built with Vite |
| ArcGIS SDK | `@arcgis/core` 4.x (ES modules, tree-shakable) |
| State management | React Context + `useReducer` (no Redux needed at this scale) |
| Coordinate system | WGS 84 (EPSG:4326) for display and API; layers reprojected by WS3 |
| Buffer calculation | Geodesic (accounts for earth curvature) via `geometryEngine.geodesicBuffer` |
| Single pin | Only one active spill pin at a time; multi-incident is out of scope for v1 |
| Target platform | Desktop browsers (Chrome, Safari, Firefox); mobile is post-v1 |
| API key scope | Geocoding + basemaps; confirm license tier covers expected usage (see open questions) |

## Risks

| Risk | Mitigation |
| --- | --- |
| ArcGIS credit/licensing limits on geocoding | Cache results; confirm tier early; monitor usage |
| Layer data not ready from WS3 on time | Build layer toggle infrastructure with mock layers; swap in real data when available |

## Open Questions

- [ ] ArcGIS Online org account or developer API key only? (affects credit limits and layer hosting)
- [ ] Radius lookup table: what spill sizes map to what buffer radii? (coordinate with WS4)
- [ ] Should the map support offline/cached tiles for field use without connectivity?

## File Structure (Proposed)

```
frontend/
  public/
    assets/               # @arcgis/core assets (copied at build)
  src/
    App.tsx               # Root component, wraps MapProvider
    main.tsx              # Vite entry point
    context/
      MapContext.tsx       # React Context + useReducer (pin, buffer, lookupResult, activeOverlays)
      mapReducer.ts        # Reducer: SET_PIN, SET_BUFFER, SET_LOOKUP_RESULT, TOGGLE_LAYER
      types.ts             # Shared state types (Pin, BufferState, LookupResult)
    components/
      MapView.tsx          # ArcGIS MapView initialization (useEffect + ref)
      SpillPin.tsx         # Click-to-pin, drag to adjust
      ImpactBuffer.tsx     # Geodesic buffer circle, reactive to context
      CoordinateDisplay.tsx  # Read-only lat/lon display
      CoordinateInput.tsx    # Manual lat/lon entry
      LayerToggle.tsx      # Overlay layer checkbox panel
      JurisdictionHighlight.tsx  # Highlight matched jurisdictions after lookup
      GeolocateButton.tsx  # "Use my location" browser geolocation
      SearchWidget.tsx     # ArcGIS Search widget wrapper
    hooks/
      useMapView.ts        # Custom hook: init and teardown ArcGIS MapView
      useGeolocation.ts    # Custom hook: browser geolocation API
    utils/
      coordinates.ts       # Formatting, validation, bounds checking
      bufferTable.ts       # Spill quantity → buffer radius lookup
    types/
      arcgis.d.ts          # Additional ArcGIS type declarations if needed
  .env.example             # VITE_ARCGIS_API_KEY=
  vite.config.ts
  tsconfig.json
  package.json
```
