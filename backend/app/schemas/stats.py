from datetime import date, datetime

from pydantic import BaseModel


class StatsBookingItem(BaseModel):
    id: int
    starts_at: datetime
    client_name: str
    service_name: str


class StatsTodayOut(BaseModel):
    count: int
    next_booking: StatsBookingItem | None
    upcoming: list[StatsBookingItem]
    free_windows: list[tuple[str, str]]


class StatsWeekOut(BaseModel):
    bookings_count: int
    revenue_rub: int
    occupancy_pct: int


class SleepingClientOut(BaseModel):
    id: int
    name: str
    last_visit: datetime


class StatsClientsOut(BaseModel):
    new_30d: int
    repeat_share_pct: int
    sleeping: list[SleepingClientOut]


class StatsOut(BaseModel):
    today: StatsTodayOut
    week: StatsWeekOut
    clients: StatsClientsOut
    pending_requests: int


class FreeWindowsOut(BaseModel):
    date: date
    windows: list[tuple[str, str]]
