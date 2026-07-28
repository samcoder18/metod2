"""Telegram-бот платформы: привязка /start и кнопки подтверждения/отмены.

Deep-link'и:
- /start m_<jwt>  — мастер подключает бота (JWT kind=bot_link из /me/telegram-link)
- /start b_<manage_token> — клиент подключает напоминания к записи

Callback-кнопки:
- c:<booking_id> — мастер подтверждает заявку
- r:<booking_id> — мастер отклоняет заявку
- x:<booking_id> — клиент отменяет запись (из напоминания за 24 ч)
"""

import logging
import threading
import time

import httpx
from jose import JWTError
from sqlalchemy import select
from sqlalchemy.orm import Session, sessionmaker

from app.core import notifications, telegram
from app.core.reminders import create_reminders
from app.core.security import decode_token
from app.models import Booking, Client, Master, Service

POLL_TIMEOUT = 30

logger = logging.getLogger(__name__)


def handle_update(db: Session, tg: httpx.Client, update: dict) -> None:
    if "message" in update:
        handle_message(db, tg, update["message"])
    elif "callback_query" in update:
        handle_callback(db, tg, update["callback_query"])


def handle_message(db: Session, tg: httpx.Client, message: dict) -> None:
    text = message.get("text") or ""
    chat_id = message["chat"]["id"]
    parts = text.split(maxsplit=1)
    if not parts or parts[0] != "/start" or len(parts) < 2:
        telegram.send_message(
            tg, chat_id, "Перейдите по ссылке от вашего мастера, чтобы подключить уведомления."
        )
        return
    payload = parts[1]
    if payload.startswith("m_"):
        link_master(db, tg, chat_id, payload[2:])
    elif payload.startswith("b_"):
        link_client(db, tg, chat_id, payload[2:])
    else:
        telegram.send_message(tg, chat_id, "Ссылка не распознана. Запросите новую у мастера.")


def link_master(db: Session, tg: httpx.Client, chat_id: int, token: str) -> None:
    try:
        payload = decode_token(token)
    except JWTError:
        payload = {}
    if payload.get("kind") != "bot_link":
        telegram.send_message(tg, chat_id, "Ссылка устарела. Получите новую в настройках кабинета.")
        return
    master = db.get(Master, int(payload["sub"]))
    if master is None:
        telegram.send_message(tg, chat_id, "Ссылка устарела. Получите новую в настройках кабинета.")
        return
    master.telegram_id = chat_id
    db.commit()
    telegram.send_message(tg, chat_id, "Бот подключён. Уведомления о заявках будут приходить сюда.")


def link_client(db: Session, tg: httpx.Client, chat_id: int, manage_token: str) -> None:
    booking = db.scalar(select(Booking).where(Booking.manage_token == manage_token))
    if booking is None:
        telegram.send_message(tg, chat_id, "Запись не найдена.")
        return
    client = db.get(Client, booking.client_id)
    client.telegram_id = chat_id
    db.commit()
    master = db.get(Master, booking.master_id)
    service = db.get(Service, booking.service_id)
    dt = notifications.fmt_dt(booking, master.timezone)
    telegram.send_message(tg, chat_id, f"Напоминания подключены: {service.name}, {dt}.")


def handle_callback(db: Session, tg: httpx.Client, cb: dict) -> None:
    action, _, raw_id = (cb.get("data") or "").partition(":")
    booking = db.get(Booking, int(raw_id)) if raw_id.isdigit() else None
    if booking is None:
        telegram.answer_callback_query(tg, cb["id"], "Запись не найдена")
        return
    master = db.get(Master, booking.master_id)
    client = db.get(Client, booking.client_id)
    service = db.get(Service, booking.service_id)
    from_id = cb["from"]["id"]
    if action in ("c", "r"):
        if master.telegram_id != from_id:
            telegram.answer_callback_query(tg, cb["id"], "Недоступно")
            return
        if booking.status != "pending":
            telegram.answer_callback_query(tg, cb["id"], "Заявка уже обработана")
            return
        if action == "c":
            booking.status = "confirmed"
            create_reminders(db, booking)
            db.commit()
            telegram.answer_callback_query(tg, cb["id"], "Запись подтверждена")
            if client.telegram_id is not None:
                notifications.send_safe(
                    tg, client.telegram_id,
                    f"Запись подтверждена: {service.name}, "
                    f"{notifications.fmt_dt(booking, master.timezone)}",
                )
        else:
            booking.status = "cancelled"
            db.commit()
            telegram.answer_callback_query(tg, cb["id"], "Заявка отклонена")
            if client.telegram_id is not None:
                notifications.send_safe(
                    tg, client.telegram_id,
                    f"Запись отменена: {service.name}, "
                    f"{notifications.fmt_dt(booking, master.timezone)}",
                )
    elif action == "x":
        if client.telegram_id != from_id:
            telegram.answer_callback_query(tg, cb["id"], "Недоступно")
            return
        if booking.status not in ("pending", "confirmed"):
            telegram.answer_callback_query(tg, cb["id"], "Запись уже неактивна")
            return
        booking.status = "cancelled"
        db.commit()
        telegram.answer_callback_query(tg, cb["id"], "Запись отменена")
        if master.telegram_id is not None:
            notifications.send_safe(
                tg, master.telegram_id,
                f"Клиент отменил запись: {notifications.fmt_dt(booking, master.timezone)}, "
                f"{client.name}",
            )


def poll_loop(session_factory: sessionmaker, tg: httpx.Client, stop: threading.Event) -> None:
    """Long-polling getUpdates. Ошибка одного update не роняет цикл."""
    offset = 0
    while not stop.is_set():
        try:
            updates = telegram.get_updates(tg, offset, timeout=POLL_TIMEOUT)
        except (telegram.TelegramError, httpx.HTTPError):
            logger.warning("getUpdates failed", exc_info=True)
            time.sleep(5)
            continue
        for upd in updates:
            offset = upd["update_id"] + 1
            with session_factory() as db:
                try:
                    handle_update(db, tg, upd)
                except Exception:
                    logger.exception("handle_update failed")
                    db.rollback()
