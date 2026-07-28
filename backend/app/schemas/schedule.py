from datetime import date

from pydantic import BaseModel, Field, model_validator


class WorkingHoursIn(BaseModel):
    weekday: int = Field(ge=0, le=6)
    start_min: int = Field(ge=0, le=1439)
    end_min: int = Field(ge=1, le=1440)

    @model_validator(mode="after")
    def check_order(self):
        if self.start_min >= self.end_min:
            raise ValueError("start_min must be < end_min")
        return self


class WorkingHoursOut(WorkingHoursIn):
    id: int

    model_config = {"from_attributes": True}


class TimeOffIn(BaseModel):
    date: date
    reason: str | None = None


class TimeOffOut(TimeOffIn):
    id: int

    model_config = {"from_attributes": True}
