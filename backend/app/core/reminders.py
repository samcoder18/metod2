from datetime import datetime, timedelta, timezone

from sqlalchemy.orm import Session

from app.core.slots import as_utc
from app.models import Booking, Client, Reminder, Review, Service

REMINDER_DELTAS = (("24h", timedelta(hours=24)), ("2h", timedelta(hours=2)))


def create_reminders(db: Session, booking: Booking, now: datetime | None = None) -> None:
    """Создаёт напоминания за 24 ч и за 2 ч до визита (только будущие)."""
    now = now or datetime.now(timezone.utc)
    for kind, delta in REMINDER_DELTAS:
        send_at = as_utc(booking.starts_at) - delta
        if send_at > now:
            db.add(Reminder(booking_id=booking.id, kind=kind, send_at=send_at))


def create_review_request(db: Session, booking: Booking, client: Client,
                          service: Service) -> None:
    """Review + Reminder(kind="review") через 2 ч после конца визита."""
    review = Review(
        master_id=booking.master_id,
        booking_id=booking.id,
        client_name=client.name,
    )
    db.add(review)
    send_at = as_utc(booking.starts_at) + timedelta(minutes=service.duration_min + 120)
    db.add(Reminder(booking_id=booking.id, kind="review", send_at=send_at))
