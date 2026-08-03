import secrets
from datetime import date, datetime, time as dtime, timedelta, timezone
from zoneinfo import ZoneInfo

from fastapi import APIRouter, Depends, HTTPException, Request
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.core import notifications
from app.core.ratelimit import booking_limiter
from app.core.slots import ACTIVE_STATUSES, as_utc, compute_slots
from app.core.text import short_name
from app.db import get_db
from app.models import Booking, Client, Master, Review, Service, TimeOff, WorkingHours
from app.schemas.public import (
    BookingCreatedOut,
    BookingIn,
    ManageBookingOut,
    PublicMasterOut,
    PublicServiceOut,
    SlotsOut,
)
from app.schemas.review import PublicReviewOut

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
    published = db.scalars(
        select(Review.rating).where(
            Review.master_id == master.id, Review.status == "published"
        )
    ).all()
    rating_avg = round(sum(published) / len(published), 1) if published else None
    return PublicMasterOut(
        practice_name=master.practice_name,
        slug=master.slug,
        timezone=master.timezone,
        buffer_min=master.buffer_min,
        photo_url=master.photo_url,
        bio=master.bio,
        city=master.city,
        experience_years=master.experience_years,
        rating_avg=rating_avg,
        reviews_count=len(published),
        services=[PublicServiceOut.model_validate(s) for s in services],
    )


@router.get("/{slug}/reviews", response_model=list[PublicReviewOut])
def list_public_reviews(slug: str, db: Session = Depends(get_db)):
    master = get_master_by_slug(db, slug)
    reviews = db.scalars(
        select(Review)
        .where(Review.master_id == master.id, Review.status == "published")
        .order_by(Review.created_at.desc())
        .limit(3)
    ).all()
    return [
        PublicReviewOut(
            name=short_name(r.client_name),
            rating=r.rating,
            text=r.text,
            created_at=as_utc(r.created_at),
        )
        for r in reviews
    ]


@router.get("/{slug}/slots", response_model=SlotsOut)
def read_slots(slug: str, date: date, service_id: int, db: Session = Depends(get_db)):
    master = get_master_by_slug(db, slug)
    service = db.get(Service, service_id)
    if service is None or service.master_id != master.id:
        raise HTTPException(404, "service_not_found")
    return SlotsOut(date=date, slots=available_slots(db, master, service, date))


def find_or_create_client(db: Session, master: Master, name: str, phone: str,
                          consent_at: datetime | None) -> Client:
    client = db.scalar(
        select(Client).where(Client.master_id == master.id, Client.phone == phone)
    )
    if client is None:
        client = Client(master_id=master.id, name=name, phone=phone, consents=[])
        db.add(client)
        db.flush()
    if consent_at is not None:
        consent = {"type": "pdn", "version": CONSENT_VERSION, "at": consent_at.isoformat()}
        client.consents = [*client.consents, consent]  # JSON-поле: переприсваиваем целиком
    return client


@router.post("/{slug}/bookings", response_model=BookingCreatedOut, status_code=201)
def create_booking(
    slug: str, data: BookingIn, request: Request, db: Session = Depends(get_db)
):
    if data.website:
        raise HTTPException(400, "spam_detected")
    if not data.consent_pdn:
        raise HTTPException(422, "consent_required")
    ip = request.client.host if request.client else "unknown"
    if not booking_limiter.check(f"ip:{ip}", limit=10, window_sec=3600):
        raise HTTPException(429, "rate_limited")
    if not booking_limiter.check(f"phone:{data.phone}", limit=5, window_sec=3600):
        raise HTTPException(429, "rate_limited")
    master = get_master_by_slug(db, slug)
    service = db.get(Service, data.service_id)
    if service is None or service.master_id != master.id:
        raise HTTPException(404, "service_not_found")
    starts_at = resolve_slot(db, master, service, data.date, data.time)
    client = find_or_create_client(
        db, master, data.name, data.phone, consent_at=datetime.now(timezone.utc)
    )
    booking = Booking(
        master_id=master.id,
        client_id=client.id,
        service_id=service.id,
        starts_at=starts_at,
        source="self",
        manage_token=secrets.token_urlsafe(16),
    )
    db.add(booking)
    try:
        db.commit()
    except IntegrityError:  # гонка: частичный уникальный индекс слота (PostgreSQL)
        db.rollback()
        raise HTTPException(409, "slot_unavailable")
    db.refresh(booking)
    notifications.notify_master_new_booking(master, booking, client, service)
    return BookingCreatedOut(
        manage_token=booking.manage_token,
        status=booking.status,
        starts_at=as_utc(booking.starts_at),
        service_name=service.name,
        practice_name=master.practice_name,
    )


def get_booking_by_token(db: Session, token: str) -> Booking:
    booking = db.scalar(select(Booking).where(Booking.manage_token == token))
    if booking is None:
        raise HTTPException(404, "booking_not_found")
    return booking


def manage_out(db: Session, booking: Booking) -> ManageBookingOut:
    master = db.get(Master, booking.master_id)
    client = db.get(Client, booking.client_id)
    service = db.get(Service, booking.service_id)
    return ManageBookingOut(
        practice_name=master.practice_name,
        service_name=service.name,
        starts_at=as_utc(booking.starts_at),
        status=booking.status,
        client_name=client.name,
    )


@router.get("/booking/{token}", response_model=ManageBookingOut)
def read_manage_booking(token: str, db: Session = Depends(get_db)):
    return manage_out(db, get_booking_by_token(db, token))


@router.post("/booking/{token}/cancel", response_model=ManageBookingOut)
def cancel_manage_booking(token: str, db: Session = Depends(get_db)):
    booking = get_booking_by_token(db, token)
    if booking.status not in ("pending", "confirmed"):
        raise HTTPException(409, "invalid_status")
    booking.status = "cancelled"
    db.commit()
    master = db.get(Master, booking.master_id)
    client = db.get(Client, booking.client_id)
    service = db.get(Service, booking.service_id)
    notifications.notify_master_booking_cancelled(master, booking, client, service)
    return manage_out(db, booking)
