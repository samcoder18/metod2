from datetime import date, datetime, time as dtime, timedelta, timezone
from zoneinfo import ZoneInfo

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.slots import ACTIVE_STATUSES, as_utc, compute_slots
from app.db import get_db
from app.models import Booking, Master, Service, TimeOff, WorkingHours
from app.schemas.public import PublicMasterOut, PublicServiceOut, SlotsOut

router = APIRouter(prefix="/public")

CONSENT_VERSION = "v1"


def get_master_by_slug(db: Session, slug: str) -> Master:
    master = db.scalar(select(Master).where(Master.slug == slug))
    if master is None:
        raise HTTPException(404, "master_not_found")
    return master


def available_slots(db: Session, master: Master, service: Service, target_date: date) -> list[str]:
    working = db.scalars(
        select(WorkingHours).where(WorkingHours.master_id == master.id)
    ).all()
    offs = db.scalars(select(TimeOff).where(TimeOff.master_id == master.id)).all()
    day_start = datetime.combine(target_date, dtime.min, tzinfo=timezone.utc) - timedelta(days=1)
    day_end = datetime.combine(target_date, dtime.max, tzinfo=timezone.utc) + timedelta(days=1)
    bookings = db.scalars(
        select(Booking).where(
            Booking.master_id == master.id,
            Booking.status.in_(ACTIVE_STATUSES),
            Booking.starts_at >= day_start,
            Booking.starts_at <= day_end,
        )
    ).all()
    durations = {
        s.id: s.duration_min
        for s in db.scalars(select(Service).where(Service.master_id == master.id)).all()
    }
    existing = [
        (as_utc(b.starts_at), durations.get(b.service_id, master.default_duration_min))
        for b in bookings
    ]
    return compute_slots(
        master.timezone,
        service.duration_min,
        master.buffer_min,
        [(w.weekday, w.start_min, w.end_min) for w in working],
        {o.date for o in offs},
        existing,
        target_date,
        datetime.now(timezone.utc),
    )


def resolve_slot(db: Session, master: Master, service: Service,
                 target_date: date, time_str: str) -> datetime:
    """Проверяет доступность слота и возвращает starts_at (UTC-aware)."""
    if time_str not in available_slots(db, master, service, target_date):
        raise HTTPException(409, "slot_unavailable")
    local = datetime.combine(
        target_date,
        dtime(int(time_str[:2]), int(time_str[3:])),
        tzinfo=ZoneInfo(master.timezone),
    )
    return local.astimezone(timezone.utc)


@router.get("/{slug}", response_model=PublicMasterOut)
def read_public_master(slug: str, db: Session = Depends(get_db)):
    master = get_master_by_slug(db, slug)
    services = db.scalars(
        select(Service).where(Service.master_id == master.id).order_by(Service.id)
    ).all()
    return PublicMasterOut(
        practice_name=master.practice_name,
        slug=master.slug,
        timezone=master.timezone,
        buffer_min=master.buffer_min,
        services=[PublicServiceOut.model_validate(s) for s in services],
    )


@router.get("/{slug}/slots", response_model=SlotsOut)
def read_slots(slug: str, date: date, service_id: int, db: Session = Depends(get_db)):
    master = get_master_by_slug(db, slug)
    service = db.get(Service, service_id)
    if service is None or service.master_id != master.id:
        raise HTTPException(404, "service_not_found")
    return SlotsOut(date=date, slots=available_slots(db, master, service, date))
