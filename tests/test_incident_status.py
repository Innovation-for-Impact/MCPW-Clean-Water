"""Tests for PATCH /incidents/{id} status transitions."""

import pytest

from tests.conftest import SAMPLE_INCIDENT_BODY


async def _create_incident(client, headers):
    resp = await client.post("/incidents", json=SAMPLE_INCIDENT_BODY, headers=headers)
    assert resp.status_code == 201
    return resp.json()["id"]


async def test_mark_under_review(client, auth_headers):
    inc_id = await _create_incident(client, auth_headers["responder"])
    resp = await client.patch(
        f"/incidents/{inc_id}",
        json={"status": "under_review"},
        headers=auth_headers["responder"],
    )
    assert resp.status_code == 200
    assert resp.json()["status"] == "under_review"


async def test_close_from_open(client, auth_headers):
    inc_id = await _create_incident(client, auth_headers["responder"])
    resp = await client.patch(
        f"/incidents/{inc_id}",
        json={"status": "closed", "closure_report": "Resolved."},
        headers=auth_headers["responder"],
    )
    assert resp.status_code == 200
    assert resp.json()["status"] == "closed"


async def test_close_from_under_review(client, auth_headers):
    inc_id = await _create_incident(client, auth_headers["responder"])
    await client.patch(
        f"/incidents/{inc_id}",
        json={"status": "under_review"},
        headers=auth_headers["responder"],
    )
    resp = await client.patch(
        f"/incidents/{inc_id}",
        json={"status": "closed", "closure_report": "Resolved."},
        headers=auth_headers["responder"],
    )
    assert resp.status_code == 200
    assert resp.json()["status"] == "closed"


async def test_close_requires_report(client, auth_headers):
    inc_id = await _create_incident(client, auth_headers["responder"])
    resp = await client.patch(
        f"/incidents/{inc_id}",
        json={"status": "closed"},
        headers=auth_headers["responder"],
    )
    assert resp.status_code == 422


async def test_reopen_closed_rejected(client, auth_headers):
    inc_id = await _create_incident(client, auth_headers["responder"])
    await client.patch(
        f"/incidents/{inc_id}",
        json={"status": "closed", "closure_report": "Done."},
        headers=auth_headers["responder"],
    )
    resp = await client.patch(
        f"/incidents/{inc_id}",
        json={"status": "open"},
        headers=auth_headers["responder"],
    )
    assert resp.status_code == 422
    assert "Cannot transition" in resp.json()["detail"]


async def test_reopen_closed_to_review_rejected(client, auth_headers):
    inc_id = await _create_incident(client, auth_headers["responder"])
    await client.patch(
        f"/incidents/{inc_id}",
        json={"status": "closed", "closure_report": "Done."},
        headers=auth_headers["responder"],
    )
    resp = await client.patch(
        f"/incidents/{inc_id}",
        json={"status": "under_review"},
        headers=auth_headers["responder"],
    )
    assert resp.status_code == 422


async def test_review_to_open_rejected(client, auth_headers):
    inc_id = await _create_incident(client, auth_headers["responder"])
    await client.patch(
        f"/incidents/{inc_id}",
        json={"status": "under_review"},
        headers=auth_headers["responder"],
    )
    resp = await client.patch(
        f"/incidents/{inc_id}",
        json={"status": "open"},
        headers=auth_headers["responder"],
    )
    assert resp.status_code == 422


async def test_patch_not_found(client, auth_headers):
    resp = await client.patch(
        "/incidents/00000000-0000-0000-0000-000000000000",
        json={"status": "under_review"},
        headers=auth_headers["responder"],
    )
    assert resp.status_code == 404


async def test_viewer_cannot_patch(client, auth_headers):
    inc_id = await _create_incident(client, auth_headers["responder"])
    resp = await client.patch(
        f"/incidents/{inc_id}",
        json={"status": "under_review"},
        headers=auth_headers["viewer"],
    )
    assert resp.status_code == 403
