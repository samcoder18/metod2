from datetime import date, datetime, time as dtime, timedelta, timezone
from zoneinfo import ZoneInfo

from fastapi import APIRouter, Depends
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.api.deps import get_current_master
from app.core.slots import ACTIVE_STATUSES, as_utc, compute_free_windows
from app.db import get_db
from app.models import Booking, Client, Master, Service, TimeOff, WorkingHours
from app.schemas.stats import (
    FreeWindowsOut, SleepingClientOut, StatsBookingItem, StatsClientsOut,
    StatsOut, StatsTodayOut, StatsWeekOut,
)

router = APIRouter(prefix="/me")


def _free_windows(db: Session, master: Master, target_date: date) -> list[tuple[str, str]]:
    working = [
        (w.weekday, w.start_min, w.end_min)
        for w in db.scalars(select(WorkingHours).where(WorkingHours.master_id == master.id))
    ]
    off = {
        t.date
        for t in db.scalars(
            select(TimeOff).where(
                TimeOff.master_id == master.id, TimeOff.date == target_date
            )
        )
    }
    tz = ZoneInfo(master.timezone)
    day_start = datetime.combine(target_date, dtime.min, tzinfo=tz).astimezone(timezone.utc)
    bookings = db.scalars(
        select(Booking).where(
            Booking.master_id == master.id,
            Booking.status.in_(ACTIVE_STATUSES),
            Booking.starts_at >= day_start - timedelta(days=1),
            Booking.starts_at <= day_start + timedelta(days=1),
        )
    ).all()
    durations = {
        s.id: s.duration_min
        for s in db.scalars(select(Service).where(Service.master_id == master.id))
    }
    existing = [
        (as_utc(b.starts_at), durations.get(b.service_id, master.default_duration_min))
        for b in bookings
    ]
    return compute_free_windows(
        master.timezone, master.buffer_min, working, off, existing,
        target_date, datetime.now(timezone.utc),
    )


@router.get("/stats", response_model=StatsOut)
def get_stats(
    master: Master = Depends(get_current_master),
    db: Session = Depends(get_db),
):
    tz = ZoneInfo(master.timezone)
    now_utc = datetime.now(timezone.utc)
    today = now_utc.astimezone(tz).date()
    monday = today - timedelta(days=today.weekday())
    week_start = datetime.combine(monday, dtime.min, tzinfo=tz).astimezone(timezone.utc)
    week_end = week_start + timedelta(days=7)
    today_start = datetime.combine(today, dtime.min, tzinfo=tz).astimezone(timezone.utc)

    rows = db.execute(
        select(
            Booking,
            Client.name.label("client_name"),
            Service.name.label("service_name"),
            Service.duration_min.label("duration_min"),
            Service.price_rub.label("price_rub"),
        )
        .join(Client, Booking.client_id == Client.id)
        .join(Service, Booking.service_id == Service.id)
        .where(
            Booking.master_id == master.id,
            Booking.starts_at >= week_start,
            Booking.starts_at < week_end,
        )
        .order_by(Booking.starts_at)
    ).all()
    active = [r for r in rows if r.Booking.status in ACTIVE_STATUSES]

    today_rows = [
        r for r in active
        if as_utc(r.Booking.starts_at).astimezone(tz).date() == today
    ]
    upcoming = [
        StatsBookingItem(
            id=r.Booking.id, starts_at=as_utc(r.Booking.starts_at),
            client_name=r.client_name, service_name=r.service_name,
        )
        for r in today_rows if as_utc(r.Booking.starts_at) >= now_utc
    ][:3]

    working = db.scalars(
        select(WorkingHours).where(WorkingHours.master_id == master.id)
    ).all()
    total_min = sum(w.end_min - w.start_min for w in working)
    busy_min = sum(r.duration_min + master.buffer_min for r in active)
    occupancy = min(100, round(100 * busy_min / total_min)) if total_min else 0

    clients = db.scalars(select(Client).where(Client.master_id == master.id)).all()
    all_bookings = db.scalars(
        select(Booking).where(Booking.master_id == master.id)
    ).all()
    first_booking: dict[int, datetime] = {}
    done_by_client: dict[int, list[datetime]] = {}
    for b in all_bookings:
        ts = as_utc(b.starts_at)
        first_booking[b.client_id] = min(first_booking.get(b.client_id, ts), ts)
        if b.status == "done":
            done_by_client.setdefault(b.client_id, []).append(ts)
    cutoff_30 = now_utc - timedelta(days=30)
    cutoff_60 = now_utc - timedelta(days=60)
    new_30d = sum(
        1 for c in clients
        if c.id in first_booking and first_booking[c.id] >= cutoff_30
    )
    with_done = [c for c in clients if done_by_client.get(c.id)]
    repeat = [c for c in with_done if len(done_by_client[c.id]) > 1]
    repeat_share = round(100 * len(repeat) / len(with_done)) if with_done else 0
    sleeping = sorted(
        (c for c in with_done if max(done_by_client[c.id]) < cutoff_60),
        key=lambda c: max(done_by_client[c.id]),
        reverse=True,
    )[:5]

    pending = len(db.scalars(
        select(Booking).where(
            Booking.master_id == master.id,
            Booking.status == "pending",
            Booking.starts_at >= today_start,
        )
    ).all())

    return StatsOut(
        today=StatsTodayOut(
            count=len(today_rows),
            next_booking=upcoming[0] if upcoming else None,
            upcoming=upcoming,
            free_windows=_free_windows(db, master, today),
        ),
        week=StatsWeekOut(
            bookings_count=len(active),
            revenue_rub=sum(r.price_rub for r in active),
            occupancy_pct=occupancy,
        ),
        clients=StatsClientsOut(
            new_30d=new_30d,
            repeat_share_pct=repeat_share,
            sleeping=[
                SleepingClientOut(
                    id=c.id, name=c.name, last_visit=max(done_by_client[c.id])
                )
                for c in sleeping
            ],
        ),
        pending_requests=pending,
    )


@router.get("/free-windows", response_model=FreeWindowsOut)
def get_free_windows(
    date: date,
    master: Master = Depends(get_current_master),
    db: Session = Depends(get_db),
):
    return FreeWindowsOut(date=date, windows=_free_windows(db, master, date))
