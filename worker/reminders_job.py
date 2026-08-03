"""Джоба воркера: отправка созревших напоминаний.

Логика повторов (дизайн §5): при ошибке Telegram — до 3 попыток (джоба
запускается каждую минуту, это и есть интервал повтора), затем status=failed
и сообщение мастеру.
"""

from datetime import datetime, timezone

import httpx
from sqlalchemy import select
from sqlalchemy.orm import sessionmaker

from app.config import settings
from app.core import notifications
from app.core.telegram import TelegramError
from app.models import Booking, Client, Master, Reminder, Review, Service

MAX_ATTEMPTS = 3


def send_due_reminders(session_factory: sessionmaker, tg: httpx.Client,
                       now: datetime | None = None) -> int:
    """Отправляет созревшие напоминания. Возвращает число обработанных."""
    now = now or datetime.now(timezone.utc)
    processed = 0
    with session_factory() as db:
        due = db.scalars(
            select(Reminder)
            .where(Reminder.status == "pending", Reminder.send_at <= now)
            .order_by(Reminder.id)
        ).all()
        for rem in due:
            processed += 1
            booking = db.get(Booking, rem.booking_id)
            if rem.kind == "review":
                # запрос отзыва: визит уже done, обычная проверка статуса не подходит
                review = db.scalar(select(Review).where(Review.booking_id == rem.booking_id))
                if booking is None:
                    rem.status = "skipped"
                    continue
                client = db.get(Client, booking.client_id)
                master = db.get(Master, booking.master_id)
                if review is None or review.submitted_at is not None or client.telegram_id is None:
                    rem.status = "skipped"
                    continue
                url = f"{settings.public_base_url}/{master.slug}/review/{review.token}"
                try:
                    notifications.send_review_request(tg, master, client, url)
                    rem.status = "sent"
                except (TelegramError, httpx.HTTPError) as exc:
                    # тот же механизм повторов, что у обычных напоминаний
                    rem.attempts += 1
                    rem.last_error = str(exc)[:500]
                    if rem.attempts >= MAX_ATTEMPTS:
                        rem.status = "failed"
                continue
            if booking is None or booking.status != "confirmed":
                rem.status = "skipped"
                continue
            client = db.get(Client, booking.client_id)
            master = db.get(Master, booking.master_id)
            service = db.get(Service, booking.service_id)
            if client.telegram_id is None:
                rem.status = "skipped"
                continue
            try:
                notifications.send_reminder(tg, master, booking, client, service, rem.kind)
                rem.status = "sent"
            except (TelegramError, httpx.HTTPError) as exc:
                # Ловим и сетевые сбои httpx: недоступность сети == неудачная
                # попытка Telegram, она не должна ронять всю джобу.
                rem.attempts += 1
                rem.last_error = str(exc)[:500]
                if rem.attempts >= MAX_ATTEMPTS:
                    rem.status = "failed"
                    notifications.notify_master_reminder_failed(
                        tg, master, booking, client, service
                    )
        db.commit()
    return processed
