from datetime import date, datetime

from pydantic import BaseModel, Field, field_validator, model_validator

from app.schemas.client import validate_note_flags
from app.schemas.public import validate_hhmm


class BookingClientOut(BaseModel):
    id: int
    name: str
    phone: str


class BookingServiceOut(BaseModel):
    id: int
    name: str
    duration_min: int


class BookingOut(BaseModel):
    id: int
    starts_at: datetime
    status: str
    source: str
    client: BookingClientOut
    service: BookingServiceOut


class MasterBookingIn(BaseModel):
    service_id: int
    date: date
    time: str
    client_id: int | None = None
    name: str | None = Field(default=None, min_length=1, max_length=255)
    phone: str | None = Field(default=None, min_length=5, max_length=32)

    _check_time = field_validator("time")(validate_hhmm)

    @model_validator(mode="after")
    def check_client(self):
        if self.client_id is None and not (self.name and self.phone):
            raise ValueError("client_id or name+phone required")
        return self


class DoneIn(BaseModel):
    text: str | None = Field(default=None, min_length=1)
    flags: list[str] = []

    _check_flags = field_validator("flags")(validate_note_flags)
