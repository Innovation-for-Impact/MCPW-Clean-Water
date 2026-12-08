import uuid
from datetime import datetime

from fastapi import APIRouter, Depends, HTTPException, Query
from geoalchemy2 import Geometry
from geoalchemy2.functions import ST_X, ST_Y
from pydantic import BaseModel, Field
from sqlalchemy import cast, func, select
from sqlalchemy.ext.asyncio import AsyncSession
from starlette.background import BackgroundTask
from starlette.responses import JSONResponse

from src.api.dependencies import RequireRole, get_db
from src.models.incident import Incident as IncidentModel
from src.models.user import User
from src.schemas.enums import IncidentStatus
from src.schemas.incident import Incident, IncidentCreate, IncidentSummary, IncidentUpdate
from src.services.events import dispatch_webhooks
from src.services.incidents import create_incident
from src.services.spill_parser import parse_spill_text

router = APIRouter()


class ParseRequest(BaseModel):
    text: str = Field(max_length=5000)


class ParseResponse(BaseModel):
    water_body: str | None = None
    material: str | None = None
    material_detail: str | None = None
    quantity: float | None = None
    quantity_unit: str | None = None
    quantity_gallons: float | None = None
    location: dict | None = None
    address_hint: str | None = None
    time_observed: str | None = None
    reporter_name: str | None = None
    reporter_phone: str | None = None


@router.post("/incidents/parse", response_model=ParseResponse)
async def parse_incident_text(
    body: ParseRequest,
    _user: User = Depends(RequireRole("viewer")),
):
    """Parse free-text spill description into structured incident fields.

    Returns extracted fields (water_body, material, quantity, reporter, etc.).
    Frontend can use this for auto-fill during intake.
    """
    return await parse_spill_text(body.text)


@router.post("/incidents", response_model=Incident, status_code=201)
async def post_incident(
    body: IncidentCreate,
    db: AsyncSession = Depends(get_db),
    _user: User = Depends(RequireRole("responder", "admin")),
):
    incident, event = await create_incident(db, body, user_id=_user.id)

    # Serialize event data for the background task (which uses its own DB session)
    event_data = {
        "event_id": str(event.id),
        "event_type": event.event_type,
        "event_version": event.event_version,
        "timestamp": event.timestamp.isoformat(),
        "incident_id": str(event.incident_id),
        "data": event.payload,
    }
    task = BackgroundTask(dispatch_webhooks, event_data)

    result = Incident(
        id=incident.id,
        location=body.location,
        water_body=body.water_body,
        material=body.material,
        material_detail=incident.material_detail,
        quantity=incident.quantity,
        quantity_unit=body.quantity_unit,
        quantity_gallons=incident.quantity_gallons,
        time_observed=incident.time_observed,
        reporter_name=incident.reporter_name,
        reporter_phone=incident.reporter_phone,
        notes=incident.notes,
        buffer_radius_m=incident.buffer_radius_m,
        status=IncidentStatus(incident.status),
        created_at=incident.created_at,
        updated_at=incident.updated_at,
    )
    return JSONResponse(
        content=result.model_dump(mode="json"),
        status_code=201,
        background=task,
    )


@router.get("/incidents", response_model=list[IncidentSummary])
async def list_incidents(
    db: AsyncSession = Depends(get_db),
    _user: User = Depends(RequireRole("viewer")),
    status: IncidentStatus | None = Query(default=None, description="Filter by status (open, closed, under_review)"),
    material: str | None = Query(default=None, description="Filter by material type"),
    water_body: str | None = Query(default=None, description="Filter by water body type"),
    since: datetime | None = Query(default=None, description="Only incidents created after this datetime"),
    until: datetime | None = Query(default=None, description="Only incidents created before this datetime"),
    limit: int = Query(default=50, le=500),
    offset: int = Query(default=0, ge=0),
):
    """List incidents with optional filters for analytics and reporting."""
    base = select(IncidentModel)

    if status:
        base = base.where(IncidentModel.status == status.value)
    if material:
        base = base.where(IncidentModel.material == material)
    if water_body:
        base = base.where(IncidentModel.water_body == water_body)
    if since:
        base = base.where(IncidentModel.created_at >= since)
    if until:
        base = base.where(IncidentModel.created_at <= until)

    # Total count for pagination
    count_result = await db.execute(select(func.count()).select_from(base.subquery()))
    total = count_result.scalar() or 0

    stmt = base.order_by(IncidentModel.created_at.desc()).limit(limit).offset(offset)
    result = await db.execute(stmt)
    rows = result.scalars().all()

    return JSONResponse(
        content=[IncidentSummary.model_validate(r).model_dump(mode="json") for r in rows],
        headers={"X-Total-Count": str(total)},
    )


@router.get("/incidents/{incident_id}", response_model=Incident)
async def get_incident(
    incident_id: uuid.UUID,
    db: AsyncSession = Depends(get_db),
    _user: User = Depends(RequireRole("viewer", "responder", "admin")),
):
    geom = cast(IncidentModel.location, Geometry(srid=4326))
    stmt = select(
        IncidentModel,
        ST_Y(geom).label("lat"),
        ST_X(geom).label("lon"),
    ).where(IncidentModel.id == incident_id)
    result = await db.execute(stmt)
    row = result.one_or_none()

    if not row:
        raise HTTPException(status_code=404, detail="Incident not found")

    incident, lat, lon = row

    return Incident(
        id=incident.id,
        location={"lat": lat, "lon": lon, "address": incident.address},
        water_body=incident.water_body,
        material=incident.material,
        material_detail=incident.material_detail,
        quantity=incident.quantity,
        quantity_unit=incident.quantity_unit,
        quantity_gallons=incident.quantity_gallons,
        time_observed=incident.time_observed,
        reporter_name=incident.reporter_name,
        reporter_phone=incident.reporter_phone,
        notes=incident.notes,
        buffer_radius_m=incident.buffer_radius_m,
        status=IncidentStatus(incident.status),
        created_at=incident.created_at,
        updated_at=incident.updated_at,
    )


@router.patch("/incidents/{incident_id}", response_model=IncidentSummary)
async def update_incident_status(
    incident_id: uuid.UUID,
    body: IncidentUpdate,
    db: AsyncSession = Depends(get_db),
    _user: User = Depends(RequireRole("responder")),
):
    """Update incident status. Closing requires a closure_report."""
    stmt = select(IncidentModel).where(IncidentModel.id == incident_id)
    result = await db.execute(stmt)
    incident = result.scalar_one_or_none()

    if not incident:
        raise HTTPException(status_code=404, detail="Incident not found")

    valid_transitions: dict[str, set[str]] = {
        "open": {"under_review", "closed"},
        "under_review": {"closed"},
        "closed": set(),
    }
    allowed = valid_transitions.get(incident.status, set())
    if body.status.value not in allowed:
        raise HTTPException(
            status_code=422,
            detail=f"Cannot transition from '{incident.status}' to '{body.status.value}'.",
        )

    if body.status == IncidentStatus.closed and not body.closure_report:
        raise HTTPException(status_code=422, detail="A closure report is required to close an incident.")

    incident.status = body.status.value
    if body.closure_report:
        incident.closure_report = body.closure_report

    await db.commit()
    await db.refresh(incident)
    return incident
