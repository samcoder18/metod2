"""Расчёт свободных слотов: сетка 30 минут внутри рабочих часов.

Слот доступен, если интервал [старт, старт + длительность + буфер) не
пересекается с занятыми интервалами активных записей (каждая тоже занимает
длительность + буфер), укладывается в рабочие часы и не в прошлом.
"""

from datetime import date, datetime, time, timedelta, timezone
from zoneinfo import ZoneInfo

GRID_MIN = 30
ACTIVE_STATUSES = ("pending", "confirmed")


def as_utc(dt: datetime) -> datetime:
    """SQLite возвращает naive datetimes — считаем их UTC."""
    return dt if dt.tzinfo is not None else dt.replace(tzinfo=timezone.utc)


def compute_slots(
    tz: str,
    duration_min: int,
    buffer_min: int,
    working: list[tuple[int, int, int]],  # (weekday, start_min, end_min), 0 = понедельник
    time_off_dates: set[date],
    existing: list[tuple[datetime, int]],  # (starts_at UTC-aware, duration_min) активных записей
    target_date: date,
    now_utc: datetime,
) -> list[str]:
    """Возвращает список «HH:MM» свободных слотов в часовом поясе мастера."""
    if target_date in time_off_dates:
        return []
    windows = [(s, e) for (wd, s, e) in working if wd == target_date.weekday()]
    if not windows:
        return []
    zone = ZoneInfo(tz)
    busy = [(as_utc(s), as_utc(s) + timedelta(minutes=d + buffer_min)) for s, d in existing]
    result: list[str] = []
    for start_min, end_min in windows:
        slot_min = start_min
        while slot_min + duration_min <= end_min:
            local_start = datetime.combine(
                target_date, time(slot_min // 60, slot_min % 60), tzinfo=zone
            )
            start_utc = local_start.astimezone(timezone.utc)
            end_utc = start_utc + timedelta(minutes=duration_min + buffer_min)
            free = not any(start_utc < b_end and end_utc > b_start for b_start, b_end in busy)
            if start_utc >= now_utc and free:
                result.append(local_start.strftime("%H:%M"))
            slot_min += GRID_MIN
    return result
