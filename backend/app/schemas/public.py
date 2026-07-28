import re
from datetime import date, datetime

from pydantic import BaseModel, Field, field_validator

TIME_RE = re.compile(r"^([01]\d|2[0-3]):[0-5]\d$")


def validate_hhmm(cls, v: str) -> str:
    if not TIME_RE.match(v):
        raise ValueError("invalid time")
    return v


class PublicServiceOut(BaseModel):
    id: int
    name: str
    duration_min: int
    price_rub: int

    model_config = {"from_attributes": True}


class PublicMasterOut(BaseModel):
    practice_name: str | None
    slug: str
    timezone: str
    buffer_min: int
    services: list[PublicServiceOut]


class SlotsOut(BaseModel):
    date: date
    slots: list[str]


class BookingIn(BaseModel):
    service_id: int
    date: date
    time: str
    name: str = Field(min_length=1, max_length=255)
    phone: str = Field(min_length=5, max_length=32)
    comment: str | None = Field(default=None, max_length=1000)
    consent_pdn: bool
    website: str = ""  # honeypot: у людей пустое

    _check_time = field_validator("time")(validate_hhmm)


class BookingCreatedOut(BaseModel):
    manage_token: str
    status: str
    starts_at: datetime
    service_name: str
    practice_name: str | None


class ManageBookingOut(BaseModel):
    practice_name: str | None
    service_name: str
    starts_at: datetime
    status: str
    client_name: str
