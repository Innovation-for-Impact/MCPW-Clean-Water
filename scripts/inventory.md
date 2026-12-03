# WS3 — Data Source Inventory

Last updated: 2026-12-01 (MCPWO .aprx analysis revealed enterprise SDE data sources; contact verification web-checked)

## Layer Inventory

| # | Layer | Source | Format | URL | CRS | Owner | Status |
|---|-------|--------|--------|-----|-----|-------|--------|
| 1 | Municipal boundaries (Minor Civil Divisions) | State of Michigan (DTMB/CSS) | Shapefile, GeoJSON, FileGDB | [Hub page](https://gis-michigan.opendata.arcgis.com/datasets/Michigan::minor-civil-divisions-cities-townships-/about) / [REST](https://gisagocss.state.mi.us/arcgis/rest/services/OpenData/michigan_geographic_framework/MapServer/2) | NAD83 / EPSG:3078 | State of Michigan | **Verified** — clip to Macomb County (FIPS 099) |
| 2 | County boundary (for clipping) | State of Michigan (DTMB/CSS) | Shapefile, GeoJSON, FileGDB | [Hub page](https://gis-michigan.opendata.arcgis.com/datasets/county-boundaries) / [REST](https://gisagocss.state.mi.us/arcgis/rest/services/OpenData/michigan_geographic_framework/MapServer/0) | NAD83 / EPSG:4269 | State of Michigan | **Verified** |
| 3 | Lake St. Clair shoreline | State of Michigan (DTMB/CSS) | Polygon layer | [REST](https://gisagocss.state.mi.us/arcgis/rest/services/OpenData/hydro/MapServer/13) | NAD83 | State of Michigan | **Corrected** — original great-lakes-shoreline slug was wrong |
| 4 | Clinton River subwatersheds (HUC-12) | USGS WBD | GeoJSON via REST | [REST query](https://hydro.nationalmap.gov/arcgis/rest/services/wbd/MapServer/6/query?where=HUC12+LIKE+%2704090003%25%27&outFields=*&f=geojson) | NAD83 | USGS | **Loaded** — 21 subwatersheds clipped to county, automated via `download_layers.py` |
| 5 | Water bodies + stream flowlines | USGS NHDPlus HR | FileGDB | [S3 direct](https://prd-tnm.s3.amazonaws.com/StagedProducts/Hydrography/NHDPlusHR/VPU/Current/GDB/NHDPLUS_H_0409_HU4_GDB.zip) | NAD83 | USGS | **Loaded** — 1,917 flowlines clipped to county, 1,889 with downstream links, automated via `download_layers.py` + `load_waterways.py` |
| 6 | County drain districts | MCPWO Enterprise SDE | SQL Server SDE (DistrictBoundary polygons) | `gisdata.macomb.county/drains` → `Drains.OWNER.DistrictBoundary` (fields: DrainID, DrainName, DrainYear, Type) | TBD (likely NAD83) | Macomb County | **Located** — data confirmed in MCPWO .aprx; need export from GIS team (gis.questions@macombgov.org / 586-469-5285) |
| 7 | Storm sewer outfalls | MCPWO Enterprise SDE | SQL Server SDE (Outfall points) | `gisdata.macomb.county/drains` → `Drains.OWNER.Outfall` (fields: PWO_ID, Drain_Name, DrainID, InvElev, LocDesc, GPS_X/Y/Z) | TBD (likely NAD83) | Macomb County | **Located** — data confirmed in MCPWO .aprx; same export request as drain districts |
| 7a | Storm infrastructure (catch basins, enclosed pipes, inlets/outlets, open channels) | MCPWO Enterprise SDE | SQL Server SDE | `gisdata.macomb.county/drains` → `Drains.OWNER.CatchBasin`, `EnclosedGravity`, `Inlet_Outlet`, `OpenChannel` + 20 more layers | TBD | Macomb County | **Located** — 30 total layers in drains database |
| 7b | Sanitary sewer system | MCPWO Enterprise SDE | SQL Server SDE | `gisdata.macomb.county/sewers` → `Sewer_Pipe`, `Manholes_AsBuilts`, `Pump_Station`, `Meter_Districts`, `Flow_Meters`, `Rain_Gauges` + 15 more | TBD | Macomb County | **Located** — 21 layers in sewers database |
| 7c | County hydrography | MCPWO Enterprise SDE | SQL Server SDE | `gisdata.macomb.county/publish` → `Publish.OWNER.Hydrography_Polylines` (rivers/drains/ditches), `Publish.OWNER.Hydrography_Polygons` (lakes/ponds), `Publish.OWNER.LakeStClair_Polygon` | TBD | Macomb County | **Located** — may supplement/improve NHDPlus coverage for local drains |
| 7d | FEMA flood zones | MCPWO Enterprise SDE | SQL Server SDE | `gisdata.macomb.county/Publish` → `Publish.OWNER.DFIRM_FLOOD_HAZ_POLYGON` | TBD | Macomb County / FEMA | **Located** — potential enrichment layer for spill risk assessment |
| 7e | Municipal utility data (community-contributed) | Various municipalities via MCPWO | Shapefiles / File GDB | On MCPWO internal drives (`H:\ARC GIS\...`): Warren (storm+sanitary), Clinton Twp (sewer 2020), Macomb Twp (sanitary+water 2023), Sterling Heights (sanitary), Shelby Twp (sanitary), Eastpointe (full utility), Chesterfield (sewers), Roseville (sewers) | Various | Municipalities | **Located** — in .aprx file paths; need copies from MCPWO |
| 8 | USCG/EPA response zone line | USCG / EPA | TBD | TBD | TBD | Federal | **Unknown** |
| 9 | EGLE environmental data (intakes, NPDES, Part 201) | Michigan EGLE | REST service | [EGLE Hub](https://gis-egle.hub.arcgis.com/) / [RRD REST](https://gisagoegle.state.mi.us/arcgis/rest/services/EGLE/RRDOpenData/MapServer) | TBD | EGLE | **Verified** — Hub returns 200; RRD REST drops automated connections (works in browser); intake/NPDES layers not individually confirmed yet |

## HUC Reference — Clinton River Watershed

| Level | Code | Name |
|-------|------|------|
| HUC-4 (Subregion) | 0409 | Lake St. Clair |
| HUC-8 (Subbasin) | 04090003 | Clinton River |
| HUC-10/12 | nested within 04090003 | North Branch, Red Run, Middle Branch, etc. |

## Macomb County GIS Portals

| Portal | URL | Notes |
|--------|-----|-------|
| County GIS portal | https://gis.macombgov.org | Public; blocks bots; some layers org-only |
| Open Data Hub (MCMAP) | https://macomb-county-open-data-portal-mcmap.hub.arcgis.com | **Corrected** — original `data-macomb.opendata.arcgis.com` was not real |

## URL Corrections from Verification

| Original URL | Issue | Corrected URL |
|---|---|---|
| `/datasets/minor-civil-divisions` | Didn't resolve | `/datasets/Michigan::minor-civil-divisions-cities-townships-/about` |
| `/datasets/great-lakes-shoreline` | Didn't resolve | REST layer at `hydro/MapServer/13` |
| `NHDPlusHR/Beta/GDB/` | Path changed | `NHDPlusHR/VPU/Current/GDB/` |
| `data-macomb.opendata.arcgis.com` | Not a real Macomb site | `macomb-county-open-data-portal-mcmap.hub.arcgis.com` |

## Notes

- All layers will be reprojected to EPSG:4326 (WGS 84) before loading into PostGIS
- Layers clipped to Macomb County boundary (plus small buffer for edge cases)
- Jurisdiction IDs assigned using format: `{layer_code}_{unique_id}` (e.g., `muni_mount_clemens`)
- Michigan "Minor Civil Divisions" layer = municipal boundaries (cities/townships/villages)
- NHDPlus HR includes flowlines, catchments, and value-added attributes (flow direction, stream order)
- REST layers are queryable directly as JSON/GeoJSON

## Data Gaps

- **County drain districts / outfalls / storm infrastructure**: Data EXISTS in MCPWO enterprise SDE (`gisdata.macomb.county`), confirmed via `.aprx` analysis (2026-12-01). Server is on county internal network — need GIS team to export. Contact: gis.questions@macombgov.org / 586-469-5285. We now know the exact dataset names, field schemas, and database structure to request.
- **USCG/EPA response zone line**: Source and availability TBD. May need to digitize from published charts.
- **Public water supply intakes**: Available via EGLE hub but individual layer URL not yet confirmed. GLWA Lake St. Clair intake approximated from known location and flagged in waterways table.

## MCPWO Enterprise SDE (discovered 2026-12-01)

Source: `MCPWO Official GIS Map - Updated (Pro) (4).aprx` — ArcGIS Pro project file.

- **Server**: `gisdata.macomb.county` (SQL Server via ArcSDE)
- **Access**: Read-only `viewer` user; county internal network only
- **Databases**: `drains` (30 layers), `sewers` (21 layers), `publish` (13+ layers), `parcel`, `raster`
- **Key datasets for this project**:
  - `Drains.OWNER.DistrictBoundary` — drain district polygons (DrainID, DrainName, DrainYear, Type)
  - `Drains.OWNER.Outfall` — outfall points (PWO_ID, Drain_Name, DrainID, coordinates, elevation)
  - `Drains.OWNER.CatchBasin` — catch basins with inspection history
  - `Drains.OWNER.EnclosedGravity` — enclosed storm pipes (material, dimensions, slope)
  - `Drains.OWNER.OpenChannel` — open drain channels
  - `Publish.OWNER.Hydrography_Polylines` — county hydrography (potential NHD supplement)
  - `Publish.OWNER.LakeStClair_Polygon` — Lake St. Clair boundary (fixes NHD gap)
  - `Publish.OWNER.DFIRM_FLOOD_HAZ_POLYGON` — FEMA flood zones

## Refresh Procedure

### Jurisdictions (municipalities, shoreline, county boundary, subwatersheds)

```bash
# 1. Download updated source files
python scripts/download_layers.py --all          # fetches all layers to data/raw/

# 2. Clip to Macomb County boundary and reproject to EPSG:4326
python scripts/clip_and_reproject.py

# 3. Load into PostGIS (use --dry-run first to preview)
python -m scripts.load_layers --dry-run
python -m scripts.load_layers
```

### Waterways (NHDPlus HR flowlines + downstream links)

```bash
# 1. Download NHDPlus HR GDB (VPU 0409) — ~800MB zip
#    URL: https://prd-tnm.s3.amazonaws.com/StagedProducts/Hydrography/NHDPlusHR/VPU/Current/GDB/NHDPLUS_H_0409_HU4_GDB.zip
#    Extract to data/raw/waterways/

# 2. Load flowlines (clipped to county boundary)
python -m scripts.load_waterways \
    -i data/raw/waterways/NHDPLUS_H_0409_HU4_GDB.gdb \
    --layer NHDFlowline \
    --clip data/raw/municipalities/macomb_county_boundary.geojson

# 3. Build downstream connectivity links
python -m scripts.build_downstream_links \
    -i data/raw/waterways/NHDPLUS_H_0409_HU4_GDB.gdb \
    --layer NHDPlusFlow
```

### Verification

After loading, verify:
- Row counts match expectations (41 municipalities, 1 shoreline, 1 county, 21 subwatersheds, ~1,917 flowlines)
- Jurisdiction IDs remain stable across refreshes (format: `{layer}_{slug}`, matched on name/FIPS, not row order)
- Spot-check geometries in QGIS or DBeaver
- Run spatial tests: `python -m pytest tests/test_spatial.py -v`
- Run benchmarks: `python -m scripts.benchmark_spatial`

### ID Stability

Jurisdiction IDs use the format `{layer}_{slug}` (e.g., `muni_mt_clemens`, `ws_plum_brook`). These IDs are foreign keys used by the rules and contacts tables. When refreshing data:
- Match existing records by name or FIPS code, not by row order
- Flag any new or removed jurisdictions for contact/rule updates
- Never reassign an existing jurisdiction_id to a different geometry
