import re

from pydantic import BaseModel, field_validator

SLUG_RE = re.compile(r"^[a-z0-9][a-z0-9-]{1,62}[a-z0-9]$")


class ProfileIn(BaseModel):
    practice_name: str | None = None
    slug: str | None = None
    timezone: str | None = None
    default_duration_min: int | None = None
    buffer_min: int | None = None

    @field_validator("slug")
    @classmethod
    def check_slug(cls, v: str | None) -> str | None:
        if v is not None and not SLUG_RE.match(v):
            raise ValueError("invalid slug")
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

    model_config = {"from_attributes": True}
