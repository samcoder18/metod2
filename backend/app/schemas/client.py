from datetime import datetime

from pydantic import BaseModel, Field, field_validator

ALLOWED_NOTE_FLAGS = frozenset({"contraindication"})


def validate_note_flags(v: list[str]) -> list[str]:
    unknown = set(v) - ALLOWED_NOTE_FLAGS
    if unknown:
        raise ValueError(f"unknown flags: {sorted(unknown)}")
    return v


class ClientListOut(BaseModel):
    id: int
    name: str
    phone: str
    telegram_connected: bool
    visits: int
    last_visit: datetime | None


class BookingHistoryOut(BaseModel):
    id: int
    starts_at: datetime
    status: str
    service_name: str


class NoteOut(BaseModel):
    id: int
    text: str
    flags: list[str]
    booking_id: int | None
    created_at: datetime


class ClientDetailOut(BaseModel):
    id: int
    name: str
    phone: str
    telegram_connected: bool
    history: list[BookingHistoryOut]
    notes: list[NoteOut]


class NoteIn(BaseModel):
    text: str = Field(min_length=1)
    flags: list[str] = []
    booking_id: int | None = None

    _check_flags = field_validator("flags")(validate_note_flags)
