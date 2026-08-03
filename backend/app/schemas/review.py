from datetime import datetime

from pydantic import BaseModel, Field


class ReviewIn(BaseModel):
    rating: int = Field(ge=1, le=5)
    text: str | None = Field(default=None, max_length=2000)


class ReviewFormOut(BaseModel):
    master_name: str
    already_submitted: bool


class ReviewOut(BaseModel):
    model_config = {"from_attributes": True}

    id: int
    client_name: str
    rating: int | None
    text: str | None
    status: str
    submitted_at: datetime | None
    created_at: datetime


class PublicReviewOut(BaseModel):
    name: str
    rating: int
    text: str | None
    created_at: datetime
