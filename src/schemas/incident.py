import uuid
from datetime import datetime

from pydantic import BaseModel, Field

from src.schemas.enums import (
    IncidentStatus,
    MaterialType,
    QuantityUnit,
    WaterBodyType,
)
from src.schemas.location import Location


class IncidentCreate(BaseModel):
    location: Location
    water_body: WaterBodyType
    material: MaterialType
    material_detail: str | None = Field(default=None, max_length=200)
    quantity: float | None = None
    quantity_unit: QuantityUnit = QuantityUnit.gal
    quantity_gallons: float | None = None
    time_observed: datetime
    reporter_name: str = Field(max_length=200)
    reporter_phone: str = Field(max_length=20)
    notes: str | None = Field(default=None, max_length=5000)
    buffer_radius_m: float | None = None


class Incident(IncidentCreate):
    id: uuid.UUID
    created_at: datetime
    updated_at: datetime
    status: IncidentStatus

    model_config = {"from_attributes": True}


class IncidentUpdate(BaseModel):
    """Payload for PATCH /incidents/{id}."""

    status: IncidentStatus
    closure_report: str | None = Field(default=None, max_length=10000)


class IncidentSummary(BaseModel):
    """Lightweight incident representation for list endpoints."""

    id: uuid.UUID
    water_body: str
    material: str
    quantity_gallons: float | None = None
    status: str
    reporter_name: str
    reporter_phone: str | None = None
    time_observed: datetime
    created_at: datetime

    model_config = {"from_attributes": True}
