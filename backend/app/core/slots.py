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


def _hhmm(minutes: int) -> str:
    return f"{minutes // 60:02d}:{minutes % 60:02d}"


def compute_free_windows(
    tz: str,
    buffer_min: int,
    working: list[tuple[int, int, int]],
    time_off_dates: set[date],
    existing: list[tuple[datetime, int]],
    target_date: date,
    now_utc: datetime,
) -> list[tuple[str, str]]:
    """Свободные интервалы дня (HH:MM, HH:MM) в таймзоне мастера.

    Рабочие окна минус занятые интервалы (duration + buffer каждой записи).
    Для «сегодня» прошедшая часть обрезается по now_utc.
    Окна короче GRID_MIN отбрасываются как шум.
    """
    zone = ZoneInfo(tz)
    if target_date in time_off_dates:
        return []
    busy: list[tuple[int, int]] = []
    for starts_at, duration_min in existing:
        local = as_utc(starts_at).astimezone(zone)
        if local.date() != target_date:
            continue
        start = local.hour * 60 + local.minute
        busy.append((start, start + duration_min + buffer_min))
    busy.sort()
    now_min: int | None = None
    now_local = now_utc.astimezone(zone)
    if now_local.date() == target_date:
        now_min = now_local.hour * 60 + now_local.minute
    windows: list[tuple[int, int]] = []
    for weekday, start_min, end_min in working:
        if weekday != target_date.weekday():
            continue
        free_start = start_min
        for b_start, b_end in busy:
            if b_end <= free_start:
                continue
            if b_start > free_start:
                windows.append((free_start, min(b_start, end_min)))
            free_start = max(free_start, b_end)
            if free_start >= end_min:
                break
        if free_start < end_min:
            windows.append((free_start, end_min))
    result: list[tuple[str, str]] = []
    for s, e in windows:
        if now_min is not None:
            if e <= now_min:
                continue
            s = max(s, now_min)
        if e - s >= GRID_MIN:
            result.append((_hhmm(s), _hhmm(e)))
    return result
