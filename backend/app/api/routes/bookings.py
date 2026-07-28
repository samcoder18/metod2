import secrets
from datetime import date, datetime, time as dtime
from zoneinfo import ZoneInfo

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.api.deps import get_current_master
from app.api.routes.public import find_or_create_client, resolve_slot
from app.core import notifications
from app.core.reminders import create_reminders
from app.core.slots import as_utc
from app.db import get_db
from app.models import Booking, Client, Master, Service
from app.schemas.booking import (
    BookingClientOut, BookingOut, BookingServiceOut, MasterBookingIn,
)

router = APIRouter(prefix="/me/bookings")


def get_owned_booking(db: Session, master_id: int, booking_id: int) -> Booking:
    booking = db.get(Booking, booking_id)
    if booking is None or booking.master_id != master_id:
        raise HTTPException(404, "booking_not_found")
    return booking


def booking_out(db: Session, booking: Booking) -> BookingOut:
    client = db.get(Client, booking.client_id)
    service = db.get(Service, booking.service_id)
    return BookingOut(
        id=booking.id,
        starts_at=as_utc(booking.starts_at),
        status=booking.status,
        source=booking.source,
        client=BookingClientOut(id=client.id, name=client.name, phone=client.phone),
        service=BookingServiceOut(id=service.id, name=service.name,
                                  duration_min=service.duration_min),
    )


@router.get("", response_model=list[BookingOut])
def list_bookings(
    date_from: date | None = None,
    date_to: date | None = None,
    status: str | None = None,
    master: Master = Depends(get_current_master),
    db: Session = Depends(get_db),
):
    q = select(Booking).where(Booking.master_id == master.id)
    zone = ZoneInfo(master.timezone)
    if date_from is not None:
        q = q.where(Booking.starts_at >= datetime.combine(date_from, dtime.min, tzinfo=zone))
    if date_to is not None:
        q = q.where(Booking.starts_at <= datetime.combine(date_to, dtime.max, tzinfo=zone))
    if status is not None:
        q = q.where(Booking.status == status)
    bookings = db.scalars(q.order_by(Booking.starts_at)).all()
    return [booking_out(db, b) for b in bookings]


@router.post("", response_model=BookingOut, status_code=201)
def create_booking_by_master(
    data: MasterBookingIn,
    master: Master = Depends(get_current_master),
    db: Session = Depends(get_db),
):
    service = db.get(Service, data.service_id)
    if service is None or service.master_id != master.id:
        raise HTTPException(404, "service_not_found")
    if data.client_id is not None:
        client = db.get(Client, data.client_id)
        if client is None or client.master_id != master.id:
            raise HTTPException(404, "client_not_found")
    else:
        client = find_or_create_client(db, master, data.name, data.phone, consent_at=None)
    starts_at = resolve_slot(db, master, service, data.date, data.time)
    booking = Booking(
        master_id=master.id,
        client_id=client.id,
        service_id=service.id,
        starts_at=starts_at,
        status="confirmed",
        source="master",
        manage_token=secrets.token_urlsafe(16),
    )
    db.add(booking)
    try:
        db.flush()
    except IntegrityError:  # гонка по уникальному индексу слота
        db.rollback()
        raise HTTPException(409, "slot_unavailable")
    create_reminders(db, booking)
    db.commit()
    db.refresh(booking)
    notifications.notify_client_confirmed(master, booking, client, service)
    return booking_out(db, booking)
