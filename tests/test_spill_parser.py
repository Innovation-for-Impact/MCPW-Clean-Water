"""Tests for spill parser — driven by parser-test-cases.json.

Note: parse_spill_text is async (it may call geocoding APIs for address
resolution). In unit tests, geocoding calls are mocked out so tests stay
fast and deterministic.
"""

import json
from pathlib import Path
from unittest.mock import AsyncMock, patch

import pytest

from src.services.spill_parser import parse_spill_text

_CASES_PATH = Path(__file__).parent / "parser-test-cases.json"
_CASES = json.loads(_CASES_PATH.read_text())


def _case_id(case: dict) -> str:
    return f"{case['id']}: {case['description']}"


@patch("src.services.spill_parser._geocode_address", new_callable=AsyncMock, return_value=None)
@pytest.mark.parametrize("case", _CASES, ids=[_case_id(c) for c in _CASES])
async def test_parse_spill_text(mock_geocode, case):
    result = await parse_spill_text(case["input"])
    expected = case["expected"]

    for key, val in expected.items():
        if key == "has_time_observed":
            if val:
                assert "time_observed" in result, f"Expected time_observed in result for {case['id']}"
            continue
        assert key in result, f"Missing key '{key}' in result for {case['id']}"
        if isinstance(val, float):
            assert abs(result[key] - val) < 0.01, f"Key '{key}' mismatch for {case['id']}: {result[key]} != {val}"
        elif isinstance(val, dict):
            for dk, dv in val.items():
                assert abs(result[key][dk] - dv) < 0.001, (
                    f"Key '{key}.{dk}' mismatch for {case['id']}: {result[key][dk]} != {dv}"
                )
        else:
            assert result[key] == val, f"Key '{key}' mismatch for {case['id']}: {result[key]} != {val}"


class TestParserEdgeCases:
    @patch("src.services.spill_parser._geocode_address", new_callable=AsyncMock, return_value=None)
    async def test_comma_separated_quantity(self, mock_geocode):
        result = await parse_spill_text("about 1,500 gallons of diesel")
        assert result["quantity"] == 1500.0
        assert result["quantity_gallons"] == 1500.0

    @patch("src.services.spill_parser._geocode_address", new_callable=AsyncMock, return_value=None)
    async def test_mt_clemens_abbreviation(self, mock_geocode):
        result = await parse_spill_text("spill near Mt. Clemens")
        assert result["address_hint"] == "Mt. Clemens"

    @patch("src.services.spill_parser._geocode_address", new_callable=AsyncMock, return_value=None)
    async def test_case_insensitive_water_body(self, mock_geocode):
        result = await parse_spill_text("spill in CLINTON RIVER")
        assert result["water_body"] == "clinton_river"

    @patch("src.services.spill_parser._geocode_address", new_callable=AsyncMock, return_value=None)
    async def test_case_insensitive_material(self, mock_geocode):
        result = await parse_spill_text("DIESEL fuel leak")
        assert result["material"] == "oil_fuel"
        assert result["material_detail"] == "diesel"

    @patch("src.services.spill_parser._geocode_address", new_callable=AsyncMock, return_value=None)
    async def test_minutes_ago(self, mock_geocode):
        result = await parse_spill_text("gasoline spill 30 minutes ago")
        assert "time_observed" in result

    @patch("src.services.spill_parser._geocode_address", new_callable=AsyncMock, return_value=None)
    async def test_this_morning(self, mock_geocode):
        result = await parse_spill_text("oil sheen spotted this morning")
        assert "time_observed" in result


class TestGeocodingIntegration:
    @patch("src.services.spill_parser._geocode_address", new_callable=AsyncMock)
    async def test_address_triggers_geocoding(self, mock_geocode):
        mock_geocode.return_value = {"lat": 42.5970, "lon": -82.8740}
        result = await parse_spill_text("200 gallons of diesel near 12 Mile Rd and Gratiot Ave, Mt Clemens")
        assert result["location"] == {"lat": 42.5970, "lon": -82.8740}
        mock_geocode.assert_called_once()

    @patch("src.services.spill_parser._geocode_address", new_callable=AsyncMock)
    async def test_coordinates_skip_geocoding(self, mock_geocode):
        result = await parse_spill_text("spill at 42.5867, -82.8740")
        assert "location" in result
        mock_geocode.assert_not_called()

    @patch("src.services.spill_parser._geocode_address", new_callable=AsyncMock)
    async def test_geocode_failure_returns_no_location(self, mock_geocode):
        mock_geocode.return_value = None
        result = await parse_spill_text("200 gallons of diesel near 12 Mile Rd and Gratiot Ave, Mt Clemens")
        assert "location" not in result


class TestReporterExtraction:
    @patch("src.services.spill_parser._geocode_address", new_callable=AsyncMock, return_value=None)
    async def test_name_and_dashed_phone(self, mock_geocode):
        result = await parse_spill_text(
            "50 gallons of diesel in the Clinton River. Reported by Jane Smith, 586-555-0142."
        )
        assert result["reporter_name"] == "Jane Smith"
        assert result["reporter_phone"] == "(586) 555-0142"

    @patch("src.services.spill_parser._geocode_address", new_callable=AsyncMock, return_value=None)
    async def test_caller_label_and_paren_phone(self, mock_geocode):
        result = await parse_spill_text("Caller: Mike O'Brien (586) 469-5325, sewage in a storm drain")
        assert result["reporter_name"] == "Mike O'Brien"
        assert result["reporter_phone"] == "(586) 469-5325"

    @patch("src.services.spill_parser._geocode_address", new_callable=AsyncMock, return_value=None)
    async def test_plain_ten_digits_and_country_code(self, mock_geocode):
        assert (await parse_spill_text("call back 5864695325"))["reporter_phone"] == "(586) 469-5325"
        assert (await parse_spill_text("call +1 586 469 5325"))["reporter_phone"] == "(586) 469-5325"

    @patch("src.services.spill_parser._geocode_address", new_callable=AsyncMock, return_value=None)
    async def test_no_reporter_fields_when_absent(self, mock_geocode):
        result = await parse_spill_text(
            "about 1,500 gallons of diesel at 42.612345, -82.912345, noticed by a passerby 2 hours ago"
        )
        assert "reporter_name" not in result
        assert "reporter_phone" not in result
        assert result["quantity"] == 1500.0
