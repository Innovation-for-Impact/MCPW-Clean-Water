"""Backend spill parser — extracts structured incident fields from free text.

Parses a one-line spill description like:
  "about 50 gallons of diesel in the Clinton River near Mount Clemens"
into a partial IncidentCreate dict with whatever fields can be extracted.

This is the Python equivalent of the frontend spillParser.ts.
The frontend can call POST /incidents/parse to use this server-side.
"""

import logging
import re
from datetime import UTC, datetime, timedelta

import httpx

from src.services.units import categorize_material, convert_to_gallons

logger = logging.getLogger(__name__)

# ---------------------------------------------------------------------------
# Water body patterns
# ---------------------------------------------------------------------------
_WATER_BODY_PATTERNS: list[tuple[re.Pattern, str]] = [
    (re.compile(r"\blake\s*st\.?\s*clair\b", re.I), "lake_st_clair"),
    (re.compile(r"\bclinton\s+river\b", re.I), "clinton_river"),
    # Named county drains (from MCPWO protocol / Environmental Action Report / Red Run Spill Response)
    (re.compile(r"\b(vermander|chapaton)\b", re.I), "county_drain"),
    # Red Run Intercounty Drain and its named connections (from Red Run Spill Response Sept 2026)
    (
        re.compile(
            r"\b(red\s+run|meckler|hartlein|smith\s+rivard|schoenherr\s+relief"
            r"|sterling\s+relief|bousson|puls)\s*(drain)?\b",
            re.I,
        ),
        "county_drain",
    ),
    (re.compile(r"\b(county\s+drain|drain\s+district|intercounty\s+drain)\b", re.I), "county_drain"),
    # Big Beaver Creek connects to Red Run as a county drain (Red Run crossing 8)
    (re.compile(r"\bbig\s+beaver\b", re.I), "county_drain"),
    # Named tributaries/creeks in Macomb County (from Red Run crossings + NHD)
    (re.compile(r"\b(bear\s+creek|plum\s+brook|north\s+branch)\b", re.I), "tributary"),
    (re.compile(r"\b(tributary|creek|brook|stream|ditch)\b", re.I), "tributary"),
    # Storm sewer / MS4 (per MCPWO protocol: County Municipal Separate Storm Sewer Systems)
    (re.compile(r"\b(storm\s+(drain|sewer)|storm\s*water|stormwater|MS4|catch\s+basin)\b", re.I), "storm_sewer"),
]

# ---------------------------------------------------------------------------
# Quantity patterns
# ---------------------------------------------------------------------------
_QUANTITY_RE = re.compile(
    r"(?:about|approximately|approx\.?|~|around|less\s+than|more\s+than|over|nearly)?\s*"
    r"(\d[\d,]*(?:\.\d+)?)\s*"
    r"(gal(?:lons?)?|bbl|barrels?|liters?|litres?|lbs?|pounds?|L(?![a-z]))",
    re.I,
)

_UNIT_NORMALIZE: dict[str, str] = {
    "gal": "gal",
    "gallon": "gal",
    "gallons": "gal",
    "bbl": "bbl",
    "barrel": "bbl",
    "barrels": "bbl",
    "liter": "L",
    "liters": "L",
    "litre": "L",
    "litres": "L",
    "l": "L",
    "lb": "lb",
    "lbs": "lb",
    "pound": "lb",
    "pounds": "lb",
}

# ---------------------------------------------------------------------------
# Location patterns — Macomb County municipalities
# ---------------------------------------------------------------------------
_MACOMB_PLACES = [
    "Mount Clemens",
    "Mt. Clemens",
    "Mt Clemens",
    "Sterling Heights",
    "Clinton Township",
    "Shelby Township",
    "Macomb Township",
    "Harrison Township",
    "Chesterfield Township",
    "St. Clair Shores",
    "Roseville",
    "Warren",
    "Fraser",
    "Eastpointe",
    "Center Line",
    "Utica",
    "New Baltimore",
    "Romeo",
    "Richmond",
    "Armada",
    "Memphis",
    "New Haven",
    "Ray Township",
    "Lenox Township",
    "Bruce Township",
    "Washington Township",
    # Adjacent municipalities (Red Run crosses into Oakland County / Troy)
    "Troy",
    "Madison Heights",
]

_PLACE_RE = re.compile(
    r"\b(" + "|".join(re.escape(p) for p in _MACOMB_PLACES) + r")\b",
    re.I,
)

# Coordinate pattern: decimal degrees
_COORD_RE = re.compile(
    r"(-?\d{1,3}\.\d{2,8})\s*[,\s]+\s*(-?\d{1,3}\.\d{2,8})",
)

# Street suffix words that confirm an address (vs. "200 gallons")
_STREET_SUFFIXES = (
    r"(?:St(?:reet)?|Ave(?:nue)?|Rd|Road|Blvd|Boulevard|Dr(?:ive)?|Ln|Lane|"
    r"Ct|Court|Pl(?:ace)?|Way|Pkwy|Parkway|Hwy|Highway|Mile\b|Gratiot|Van\s+Dyke|"
    r"Mound|Schoenherr|Garfield|Hall|Groesbeck|Harper)"
)

# Street address pattern — requires a street suffix to avoid matching "200 gallons"
# Street name limited to 1-4 words between number and suffix.
_STREET_PART = r"(?:\w+\.?\s+){0,3}" + _STREET_SUFFIXES

_ADDRESS_RE = re.compile(
    r"\b(\d{1,6}\s+"  # street number
    r"(?:[NSEW]\.?\s+)?"  # optional directional
    + _STREET_PART  # street name (1-4 words ending in suffix)
    + r"(?:\s+(?:and|&|at)\s+"  # intersection connector
    + _STREET_PART
    + r")?"  # cross street
    r")"
    r"(?:,\s*([A-Za-z\s.]+))?"  # optional city after comma
    r"(?=\s*[.,;]|\s+(?:in|near|around|township|county|MI|Michigan)\b|$)",
    re.I,
)

# Macomb County bounding box for geocode validation
_MACOMB_BOUNDS = {"lat_min": 42.3, "lat_max": 42.9, "lon_min": -83.3, "lon_max": -82.5}


async def _geocode_address(address: str) -> dict | None:
    """Geocode an address using the US Census Bureau geocoder (free, no key).

    Falls back to ArcGIS World Geocoder if Census returns no results.
    Returns {"lat": float, "lon": float} or None.
    """
    # Append state if not present to improve accuracy
    addr = address.strip()
    if not re.search(r"\bMI\b|\bMichigan\b", addr, re.I):
        addr += ", MI"

    async with httpx.AsyncClient(timeout=5.0) as client:
        # Try US Census Bureau geocoder first
        try:
            resp = await client.get(
                "https://geocoding.geo.census.gov/geocoder/locations/onelineaddress",
                params={"address": addr, "benchmark": "Public_AR_Current", "format": "json"},
            )
            if resp.status_code == 200:
                data = resp.json()
                matches = data.get("result", {}).get("addressMatches", [])
                if matches:
                    coords = matches[0]["coordinates"]
                    lat, lon = coords["y"], coords["x"]
                    if (
                        _MACOMB_BOUNDS["lat_min"] <= lat <= _MACOMB_BOUNDS["lat_max"]
                        and _MACOMB_BOUNDS["lon_min"] <= lon <= _MACOMB_BOUNDS["lon_max"]
                    ):
                        return {"lat": round(lat, 6), "lon": round(lon, 6)}
        except (httpx.HTTPError, KeyError, IndexError, ValueError):
            logger.warning("Census geocoder failed for '%s'", addr)

        # Fallback: ArcGIS World Geocoder (free tier, no key for findAddressCandidates)
        try:
            resp = await client.get(
                "https://geocode.arcgis.com/arcgis/rest/services/World/GeocodeServer/findAddressCandidates",
                params={
                    "SingleLine": addr,
                    "f": "json",
                    "outFields": "Match_addr",
                    "maxLocations": 1,
                    "searchExtent": "-83.3,42.3,-82.5,42.9",  # Macomb County bbox
                },
            )
            if resp.status_code == 200:
                data = resp.json()
                candidates = data.get("candidates", [])
                if candidates and candidates[0].get("score", 0) >= 80:
                    loc = candidates[0]["location"]
                    lat, lon = loc["y"], loc["x"]
                    if (
                        _MACOMB_BOUNDS["lat_min"] <= lat <= _MACOMB_BOUNDS["lat_max"]
                        and _MACOMB_BOUNDS["lon_min"] <= lon <= _MACOMB_BOUNDS["lon_max"]
                    ):
                        return {"lat": round(lat, 6), "lon": round(lon, 6)}
        except (httpx.HTTPError, KeyError, IndexError, ValueError):
            logger.warning("ArcGIS geocoder failed for '%s'", addr)

    return None


# ---------------------------------------------------------------------------
# Material detail extraction — specific substance name
# ---------------------------------------------------------------------------
_DETAIL_SUBSTANCES = [
    # Oil/petroleum — per MCPWO protocol OPA 90 routing & Environmental Action Report
    "diesel",
    "gasoline",
    "motor oil",
    "heating oil",
    "jet fuel",
    "crude oil",
    "fuel oil",
    "hydraulic fluid",
    "kerosene",
    "lubricant",
    "grease",
    "oil sheen",
    "oil plume",
    # Chemical/hazmat — per MCPWO protocol County HAZMAT team routing
    "antifreeze",
    "paint",
    "solvent",
    "pesticide",
    "herbicide",
    "fertilizer",
    "ammonia",
    "chlorine",
    "bleach",
    "caustic",
    "acid",
    # Sewage — per MCPWO protocol Operations/Flow Manager + MDEQ PEAS routing
    "sewage",
    "wastewater",
    "septic",
    "effluent",
    "biosolid",
    "sewer overflow",
]

_DETAIL_RE = re.compile(
    r"\b(" + "|".join(re.escape(s) for s in _DETAIL_SUBSTANCES) + r")\b",
    re.I,
)


# ---------------------------------------------------------------------------
# Reporter name + phone
# ---------------------------------------------------------------------------
# US phone: (586) 469-5325, 586-469-5325, 586.469.5325, 5864695325, +1 586 469 5325.
# Lookarounds keep it from matching inside coordinates or longer digit runs.
_PHONE_RE = re.compile(r"(?<![\w.])(?:\+?1[\s.-]?)?\(?([2-9]\d{2})\)?[\s.-]?(\d{3})[\s.-]?(\d{4})(?![\w]|\.\d)")

# Cue phrase (any case) followed by 1-3 capitalized words.
_NAME_RE = re.compile(
    r"(?i:\b(?:reported|called\s+in|spotted|noticed|observed|seen|found)\s+by"
    r"|\b(?:reporter|caller|contact|my\s+name)\s*(?:is|:)"
    r"|\bname\s*:)"
    r"\s+([A-Z][a-zA-Z'\u2019-]+(?:\s+[A-Z]\.)?(?:\s+[A-Z][a-zA-Z'\u2019-]+){0,2})"
)


def _extract_phone(text: str) -> str | None:
    m = _PHONE_RE.search(text)
    return f"({m.group(1)}) {m.group(2)}-{m.group(3)}" if m else None


def _extract_name(text: str) -> str | None:
    m = _NAME_RE.search(text)
    return m.group(1).strip() if m else None


async def parse_spill_text(text: str) -> dict:
    """Parse a free-text spill description into structured fields.

    Returns a dict with whatever fields could be extracted. Keys match
    IncidentCreate field names. Missing fields are omitted (not None).
    """
    result: dict = {}

    # --- Water body ---
    for pattern, water_body in _WATER_BODY_PATTERNS:
        if pattern.search(text):
            result["water_body"] = water_body
            break

    # --- Material ---
    material = categorize_material(text)
    if material != "unknown_other":
        result["material"] = material
    else:
        # Still set it — the reporter can override
        result["material"] = "unknown_other"

    # Material detail (specific substance)
    detail_match = _DETAIL_RE.search(text)
    if detail_match:
        result["material_detail"] = detail_match.group(1).lower()

    # --- Quantity ---
    qty_match = _QUANTITY_RE.search(text)
    if qty_match:
        raw_qty = float(qty_match.group(1).replace(",", ""))
        raw_unit = qty_match.group(2).lower()
        unit = _UNIT_NORMALIZE.get(raw_unit, "gal")
        result["quantity"] = raw_qty
        result["quantity_unit"] = unit
        try:
            result["quantity_gallons"] = convert_to_gallons(raw_qty, unit)
        except ValueError:
            pass

    # --- Location ---
    # Check for explicit coordinates first
    coord_match = _COORD_RE.search(text)
    if coord_match:
        val1 = float(coord_match.group(1))
        val2 = float(coord_match.group(2))
        # Determine which is lat/lon based on Macomb County bounds
        # lat: 42.4-42.8, lon: -83.2 to -82.6
        if 42.0 <= val1 <= 43.0 and -84.0 <= val2 <= -82.0:
            result["location"] = {"lat": val1, "lon": val2}
        elif 42.0 <= val2 <= 43.0 and -84.0 <= val1 <= -82.0:
            result["location"] = {"lat": val2, "lon": val1}

    # Check for place names (for address hint)
    place_match = _PLACE_RE.search(text)
    if place_match:
        result["address_hint"] = place_match.group(1)

    # If no coordinates found, try to geocode a street address from the text
    if "location" not in result:
        address = _extract_address(text, result.get("address_hint"))
        if address:
            geocoded = await _geocode_address(address)
            if geocoded:
                result["location"] = geocoded
                result["address_hint"] = address

    # --- Reporter ---
    name = _extract_name(text)
    if name:
        result["reporter_name"] = name
    phone = _extract_phone(text)
    if phone:
        result["reporter_phone"] = phone

    # --- Time ---
    time_result = _parse_time(text)
    if time_result:
        result["time_observed"] = time_result.isoformat()

    return result


def _extract_address(text: str, city_hint: str | None = None) -> str | None:
    """Try to extract a geocodable address string from the text."""
    # Try the street address regex
    addr_match = _ADDRESS_RE.search(text)
    if addr_match:
        street = addr_match.group(1).strip()
        city = addr_match.group(2)
        if city:
            return f"{street}, {city.strip()}"
        if city_hint:
            return f"{street}, {city_hint}"
        return street

    # Fallback: if we have a "near [street] and [street]" pattern
    intersection = re.search(
        r"\bnear\s+((?:\d+\s+)?\w[\w\s.]*?)\s+(?:and|&|at)\s+(\w[\w\s.]*?)(?:\s*[,.]|\s+in\b|\s+near\b|$)",
        text,
        re.I,
    )
    if intersection:
        street = f"{intersection.group(1).strip()} and {intersection.group(2).strip()}"
        if city_hint:
            return f"{street}, {city_hint}"
        return street

    return None


def _parse_time(text: str) -> datetime | None:
    """Extract time from text. Returns datetime or None."""
    now = datetime.now(UTC)

    # "X hours ago"
    hours_match = re.search(r"\b(\d+)\s+hours?\s+ago\b", text, re.I)
    if hours_match:
        hours = int(hours_match.group(1))
        return now - timedelta(hours=hours)

    # "X minutes ago"
    mins_match = re.search(r"\b(\d+)\s+minutes?\s+ago\b", text, re.I)
    if mins_match:
        mins = int(mins_match.group(1))
        return now - timedelta(minutes=mins)

    # "this morning"
    if re.search(r"\bthis\s+morning\b", text, re.I):
        return now.replace(hour=8, minute=0, second=0, microsecond=0)

    # "yesterday"
    if re.search(r"\byesterday\b", text, re.I):
        return (now - timedelta(days=1)).replace(hour=12, minute=0, second=0, microsecond=0)

    # "just now"
    if re.search(r"\bjust\s+now\b", text, re.I):
        return now

    return None
