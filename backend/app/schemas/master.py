import re
from zoneinfo import ZoneInfo, ZoneInfoNotFoundError

from pydantic import BaseModel, Field, field_validator

SLUG_RE = re.compile(r"^[a-z0-9][a-z0-9-]{1,62}[a-z0-9]$")


class ProfileIn(BaseModel):
    practice_name: str | None = None
    slug: str | None = None
    timezone: str | None = None
    default_duration_min: int | None = Field(default=None, ge=5, le=480)
    buffer_min: int | None = Field(default=None, ge=0, le=120)
    bio: str | None = Field(default=None, max_length=1000)
    city: str | None = Field(default=None, max_length=120)
    experience_years: int | None = Field(default=None, ge=0, le=80)

    @field_validator("slug")
    @classmethod
    def check_slug(cls, v: str | None) -> str | None:
        if v is not None and not SLUG_RE.match(v):
            raise ValueError("invalid slug")
        return v

    @field_validator("timezone")
    @classmethod
    def check_timezone(cls, v: str | None) -> str | None:
        if v is not None:
            try:
                ZoneInfo(v)
            except ZoneInfoNotFoundError:
                raise ValueError("invalid timezone") from None
        return v


class ProfileOut(BaseModel):
    id: int
    email: str
    practice_name: str | None
    slug: str | None
    timezone: str
    default_duration_min: int
    buffer_min: int
    telegram_connected: bool
    photo_url: str | None
    bio: str | None
    city: str | None
    experience_years: int | None

    model_config = {"from_attributes": True}
