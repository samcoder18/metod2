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
    description: str | None

    model_config = {"from_attributes": True}


class PublicMasterOut(BaseModel):
    practice_name: str | None
    slug: str
    timezone: str
    buffer_min: int
    photo_url: str | None
    bio: str | None
    city: str | None
    experience_years: int | None
    rating_avg: float | None
    reviews_count: int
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
