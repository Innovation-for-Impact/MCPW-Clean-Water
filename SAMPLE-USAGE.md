# Sample Usage Walkthrough

This guide walks through the Macomb County Spill Response System from login to incident submission, results review, and administrative features.

## Prerequisites

- Backend API running at `localhost:8000` (via `docker compose up -d`)
- Frontend dev server running at `localhost:5173` (via `cd frontend && npm run dev`)
- Database seeded with users (`docker compose exec api python -m scripts.seed_users`)
- Jurisdiction and waterway data loaded (see CLAUDE.md for data pipeline commands)

## 1. Login

Open `http://localhost:5173`. You'll see the login page with the Macomb County seal and "Sign in" form.

**Test accounts** (seeded via `seed_users`):

| Username    | Password        | Role      | Capabilities                        |
|-------------|-----------------|-----------|-------------------------------------|
| `admin`     | `admin123`      | admin     | Full access: submit, manage, admin  |
| `responder` | `responder123`  | responder | Submit incidents, view all data     |
| `viewer`    | `viewer123`     | viewer    | Read-only access to all pages       |

Enter `responder` / `responder123` and click **Sign in**. After authentication, you land on the Report Spill page. Your role badge ("RESPONDER") appears in the header next to the system title.

## 2. Report a Spill

The home page (`/`) is the spill intake form. The left sidebar shows navigation: **Report Spill**, **View Incidents**, **Contacts**, **Rules**, and **Admin**.

### Option A: Manual Entry

1. **Set location** -- Type an address or intersection in the Location field (e.g., "Gratiot Ave and Crocker Blvd, Mt Clemens") and press **Enter** or click the **Locate** button. The system geocodes the address via Census Bureau / ArcGIS and drops a pin on the map. You can also:
   - Click anywhere on the ArcGIS map to drop a pin
   - Use the **search bar** on the map (requires ArcGIS API key)
   - Click the **geolocation button** to use your current position
   - Drag the pin to adjust placement

   The Location field updates to show the resolved address and coordinates. An impact buffer circle appears on the map (default 500m).

2. **Select material** (required) -- Choose from:
   - Petroleum / Oil
   - Chemical / Industrial
   - Sewage / Wastewater
   - Unknown / Other

3. **Enter quantity** -- Type an amount and select units (gal, bbl, L, lb). The system:
   - Converts to gallons internally
   - Adjusts the buffer radius on the map (100 gal = 500m, 1,000 gal = 1km, 10,000+ gal = 5km)
   - Checks CERCLA federal reporting thresholds

4. **Fill optional fields**:
   - Material Detail (e.g., "diesel", "chlorine")
   - Receiving Water Body (Lake St. Clair, Clinton River, Tributary, County Drain, Storm Sewer)
   - Time Observed (defaults to now)
   - Description (free text for additional context)

5. **Reporter information** (required):
   - Reporter Name
   - Reporter Phone (10 digits, auto-formats as (xxx) xxx-xxxx)

6. Click **Submit Spill Report**. The button shows progress: "Submitting..." then "Looking up contacts..."

### Option B: Parse from Text

Scroll below the form to the **Auto-Fill from Text** section. Paste a free-text spill report, for example:

> About 150 gallons of diesel fuel spilling into Red Run Drain near 15 Mile Rd and Van Dyke Ave, Sterling Heights; oil sheen visible on water surface. Discovered about 2 hours ago. Source appears to be leaking tanker truck at adjacent lot. DPW on scene.

Click **Parse & Auto-Fill Fields**. The parser extracts:
- Material type and detail
- Quantity and units
- Water body
- Location — geocodes street addresses and intersections (e.g., "15 Mile Rd and Van Dyke Ave", "Gratiot Ave and Crocker Blvd") or reads explicit lat/lon coordinates from the text
- The raw report text is automatically copied into the **Description** field

For the example above, the parser populates: material = Petroleum / Oil, detail = "diesel", quantity = 150 gal, water body = County Drain. It geocodes "15 Mile Rd and Van Dyke Ave, Sterling Heights" and drops a pin on the map at the resolved coordinates (42.55°N, -83.03°W). The full report text is placed in the Description field. Geocoding uses the US Census Bureau geocoder with ArcGIS World Geocoder as fallback, constrained to the Macomb County bounding box.

A green success banner appears: "Fields auto-filled from parsed text." Review the populated fields in the form above, adjust the pin if needed, add reporter info, and submit.

**Example 2 — Sewage spill in Mt Clemens (try this one to test):**

> Sanitary sewer overflow estimated 500 gallons of raw sewage discharging into the Clinton River near Gratiot Ave and Crocker Blvd, Mt Clemens. Manhole surcharging observed. City DPW notified and on scene.

Expected parse results: material = Sewage / Wastewater, quantity = 500 gal, water body = Clinton River. Geocodes to Gratiot Ave and Crocker Blvd, Mt Clemens (~42.60°N, -82.88°W). After submit, the lookup should return:
- **Jurisdictions**: City of Mt Clemens (municipality), Macomb County (county), plus subwatersheds intersecting the buffer
- **Response contacts**: MCPWO Emergency Hotline, Environmental Engineer, Construction Engineer, Operations/Flow Manager (sewage-specific), Mt Clemens DPW, Mt Clemens Fire Department, cleanup contractors
- **Regulatory contacts**: EGLE PEAS (immediate), Macomb County Health Dept (24 hrs), EGLE District 11 (10-day written follow-up)

### CERCLA Alert

If the material and quantity exceed federal reporting thresholds (e.g., 25+ gallons of gasoline, 1,000+ gallons of sewage), a yellow warning banner appears:

> **Federal reporting may be required.** [substance-specific details and reporting guidance]

This is an advisory -- the system still submits normally. The alert is calculated client-side using the same thresholds as the backend.

## 3. View Results

After submission, you're redirected to the **Spill Lookup Results** page (`/results`). This page shows:

### Summary Bar
- **Location**: Address or coordinates of the spill pin
- **Buffer Radius**: Computed from quantity (e.g., "1 km" for 500 gal)
- **Contacts**: Count of response and regulatory contacts

### Map
The same ArcGIS map now shows:
- The spill pin at the reported location
- The impact buffer circle
- Highlighted jurisdiction boundaries that intersect the buffer

### Jurisdictions Found
A list of matched jurisdictions, each with a colored badge indicating the layer type. For the example above (15 Mile & Van Dyke, Sterling Heights):
- **Municipality**: City of Sterling Heights
- **Subwatershed**: McCoy Drain-Red Run, Big Beaver Creek, Plum Brook
- **County**: Macomb County
- **Shoreline**: Lake St. Clair (if the spill is near the lakeshore)

### Downstream Path
If the spill is near a waterway, the system traces downstream using NHDPlus HR flowline data and shows the path as a numbered sequence of named segments. For the example above:

> 1. Red Run
> 2. Clinton River
> 3. Clinton River Spillway

### Required Contacts (inline)
Below the jurisdictions and downstream path, the results page shows two contact panels:

**Response - Act Now** (red header)
Emergency contacts requiring immediate notification. Each card shows:
- Agency name and jurisdiction scope
- Deadline badge (Immediate, 24 hours, 30 days)
- Clickable phone number (tap to call)
- After-hours phone if available
- Email link
- Operating hours

**Regulatory - Notify** (blue header)
Agencies requiring follow-up notification within their reporting deadline.

### Actions
- **Report Another Spill** -- returns to the intake form

## 4. Contact Directory

Navigate to **Contacts** from the sidebar (`/contacts`). Shows the full **Contact Directory** -- all contacts in the system fetched from `GET /contacts`, split into Response/Regulatory panels.

## 5. View Incident History

Navigate to **View Incidents** in the sidebar (`/incidents`).

### Filter Bar
- **Status**: All / Open / Under Review / Closed
- **Material**: All / Petroleum / Chemical / Sewage / Unknown
- **Date range**: From / To date pickers
- Click **Filter** to apply, **Clear** to reset

### Data Table
Columns: Date, Water Body, Material, Quantity (gallons), Status (badge), Reporter (name + clickable phone number), Actions.

The **Actions** column is visible to all users. It always includes a **Lookup** button to re-run the spatial lookup for that incident. For responder/admin users, it also shows **Review** and **Close** buttons for status management.

Pagination at the bottom shows 20 incidents per page with Prev/Next buttons. The page indicator shows "Page 1 (more available)" when additional results exist.

### Re-Lookup from History

Click the **Lookup** button on any incident row. The system:
1. Fetches the full incident record (including saved location coordinates, material, quantity, and buffer radius)
2. Runs `POST /lookup` with those parameters to find current jurisdictions and contacts
3. Sets the map pin and navigates to the **Spill Lookup Results** page (`/results`)

This lets you review jurisdictions, downstream path, and required contacts for any past incident without re-entering the data.

### Managing Incident Status

Incidents follow a three-state lifecycle: **Open** -> **Under Review** -> **Closed**. Transitions are enforced server-side — closed incidents cannot be reopened, and under-review incidents cannot go back to open.

**Mark as Under Review**: For any open incident, click the **Review** button in the Actions column (responder/admin only). This immediately updates the status -- no additional input required. Use this when a responder is actively investigating.

**Close an Incident**: Click the **Close** button on any open or under-review incident (responder/admin only). A modal dialog appears requiring a **Closure Report** -- a summary of response actions taken, findings, remediation status, and any follow-up. The Close Incident button is disabled until report text is entered. The backend enforces this requirement (returns 422 if no report is provided).

Example closure report:
> Response team deployed absorbent booms at 15 Mile Rd crossing within 45 minutes of report. Approximately 150 gallons of diesel recovered. Source identified as leaking underground storage tank at adjacent gas station. EGLE PEAS notified. Tank owner issued remediation order. No material reached Clinton River. Follow-up soil sampling scheduled for Dec 15.

## 6. Notification Rules

Navigate to **Rules** in the sidebar (`/rules`). This page is a reference for all notification rules sourced from the MCPWO Spill Response Protocol (2018) and Red Run Drain Spill Response (Sept 2026).

### Filter Bar
- **Jurisdiction**: All / County-wide / Municipality / Subwatershed / Shoreline
- **Material**: All / Petroleum / Chemical / Sewage / Unknown

### Rules Table
Columns: Jurisdiction (badge), Material, Threshold, Contact, Deadline (badge), Legal Citation.

Rules are sorted by notification priority (most urgent first). The table shows 37 rules covering:

- **County-wide response**: MCPWO Emergency Hotline, Environmental Engineer, Construction Engineer, SSO Lead (sewage-specific)
- **Municipal**: DPW/Public Works/Water Dept (name variants), Fire Departments, Spill Response Teams
- **Shoreline/federal**: US Coast Guard, National Response Center (oil/chemical)
- **Intercounty/subwatershed**: Oakland County Water Resources Commissioner (Red Run intercounty drain)
- **State regulatory**: EGLE PEAS (immediate), EGLE District 11 (10-day written follow-up)
- **Federal regulatory**: EPA Region 5 (CERCLA thresholds: 25 gal petroleum, any chemical/hazmat)
- **County regulatory**: Macomb County Health Department (24-hour deadline)
- **Site access**: SMDA, Huron Academy (Red Run drain crossings)
- **Cleanup contractors**: Marine Pollution Control, Deotsch Environmental, Mersino Dewatering, Clean Harbors

Each deadline is color-coded: red (Immediate), yellow (24 hours), blue (10+ days / CERCLA schedule), gray (as needed / as directed).

## 7. Admin Dashboard

Navigate to **Admin** in the sidebar (`/admin`). This page provides a system overview.

### Stats Row
Three cards showing:
- **Recent Incidents**: Count of incidents in the last 30 days
- **Open Incidents**: Count of incidents with status "open"
- **Stale Contacts**: Count of contacts not verified in the last 180 days

### Recent Incidents
A table of the 5 most recent incidents with Date, Water Body, Material, and Status.

### Contact Verification
- Progress bar showing percentage of contacts verified within the last 180 days
- Fraction label (e.g., "28 / 35 verified")
- List of up to 8 stale contacts needing re-verification, with agency name and days since last verification

### System Health
Live status indicators for:
- **API**: Green dot if healthy, red if unreachable
- **Database**: Green dot if connected, red if down

Data is fetched from the `/health` endpoint.

## 8. Overlay Layers

On the map (Report Spill and Results pages), toggle jurisdiction layers on/off:

The **Layer Toggle** panel on the map lets you show/hide:
- Municipalities (41 boundaries)
- Subwatersheds (21 boundaries)
- Shoreline (Lake St. Clair)
- County boundary
- Waterways (named NHDPlus HR flowlines)

Layers load on-demand from the backend's GeoJSON endpoints and are cached for the session.

## 9. Sign Out

Click **Sign Out** in the top-right corner of the header. This clears the JWT token and returns to the login page. All map state (pin, buffer, lookup results) is also cleared.

---

## Demo Mode (GitHub Pages)

The app runs as a static demo at **https://innovation-for-impact.github.io/MCPW-Clean-Water/** with no backend required. All API calls return realistic mock data.

### Quick Test Walkthrough

1. **Login**: Open the demo URL. Enter `responder` / `responder123` and click **Sign in**.

2. **Parse a spill report**: On the Report Spill page, scroll to **Auto-Fill from Text** and paste:

   > Sanitary sewer overflow estimated 500 gallons of raw sewage discharging into the Clinton River near Gratiot Ave and Crocker Blvd, Mt Clemens. Manhole surcharging observed. City DPW notified and on scene.

   Click **Parse & Auto-Fill Fields**. The form should populate: material = Sewage / Wastewater, quantity = 500 gal, water body = Clinton River. The map pin drops near Mt Clemens.

3. **Submit**: Add reporter name and phone (e.g., "Jane Smith", "5865551234"), then click **Submit Spill Report**. You'll be redirected to the **Spill Lookup Results** page showing:
   - Jurisdictions: City of Sterling Heights, Macomb County, McCoy Drain-Red Run, Big Beaver Creek
   - Downstream path: Red Run → Clinton River → Clinton River Spillway
   - Response contacts (red panel): MCPWO Emergency Hotline, Environmental Engineer, DPW, Fire Dept
   - Regulatory contacts (blue panel): EGLE PEAS, EGLE District 11, Macomb County Health Dept, EPA Region 5, National Response Center

4. **View Incidents**: Navigate to **View Incidents** in the sidebar. You'll see 5 sample incidents with filters for status and material. Click **Lookup** on any row to re-run the spatial query and see contacts.

5. **Status management**: Click **Review** on an open incident to mark it Under Review. Click **Close** — a modal will ask for a closure report before allowing close.

6. **Contacts & Rules**: Check the **Contacts** page (15 agencies) and **Rules** page (11 notification rules with legal citations and deadlines).

7. **Admin**: The **Admin** page shows system health (API + DB green), recent incidents, and contact verification status.

### Demo Accounts

| Username    | Password        | Role      |
|-------------|-----------------|-----------|
| `admin`     | `admin123`      | admin     |
| `responder` | `responder123`  | responder |
| `viewer`    | `viewer123`     | viewer    |

**Note**: Demo mode uses `HashRouter` so URLs look like `/#/incidents`. The map loads but jurisdiction overlay layers return empty GeoJSON (no spatial data in demo mode).

---

## API Endpoints Reference

The frontend interacts with these backend endpoints:

| Method | Path                    | Used By                          | Auth Required |
|--------|-------------------------|----------------------------------|---------------|
| POST   | `/auth/login`           | Login page                       | No            |
| POST   | `/incidents`            | Report Spill submit              | responder+    |
| POST   | `/incidents/parse`      | Auto-fill parser                 | viewer+       |
| GET    | `/incidents`            | Incidents page                   | viewer+       |
| GET    | `/incidents/{id}`       | Re-lookup from Incidents page    | viewer+       |
| PATCH  | `/incidents/{id}`       | Status updates (Review/Close)    | responder+    |
| POST   | `/lookup`               | Post-submit + re-lookup          | viewer+       |
| GET    | `/contacts`             | Contacts directory + Rules page  | viewer+       |
| GET    | `/rules`                | Rules page                       | viewer+       |
| GET    | `/health`               | Admin dashboard                  | viewer+       |
| GET    | `/layers/jurisdictions/{layer}` | Map overlays             | viewer+       |
| GET    | `/layers/waterways`     | Map overlays                     | viewer+       |
