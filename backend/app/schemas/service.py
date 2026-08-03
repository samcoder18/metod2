from pydantic import BaseModel, Field


class ServiceIn(BaseModel):
    name: str = Field(min_length=1, max_length=255)
    duration_min: int = Field(ge=5, le=480)
    price_rub: int = Field(ge=0)
    description: str | None = Field(default=None, max_length=1000)


class ServicePatch(BaseModel):
    name: str | None = Field(default=None, min_length=1, max_length=255)
    duration_min: int | None = Field(default=None, ge=5, le=480)
    price_rub: int | None = Field(default=None, ge=0)
    description: str | None = Field(default=None, max_length=1000)


class ServiceOut(BaseModel):
    id: int
    name: str
    duration_min: int
    price_rub: int
    description: str | None

    model_config = {"from_attributes": True}
