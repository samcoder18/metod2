"""Уведомления в Telegram. В сообщениях — минимум данных: имя, дата, время, услуга (152-ФЗ).

notify_* — безопасные обёртки для API-процесса: при пустом telegram_bot_token
или отсутствии telegram_id у получателя — no-op; ошибки Telegram гасятся.
send_reminder — для воркера: БРОСАЕТ TelegramError (воркер считает попытки).
"""

from datetime import datetime, timezone
from zoneinfo import ZoneInfo

import httpx

from app.config import settings
from app.core import telegram
from app.core.telegram import TelegramError
from app.models import Booking, Client, Master, Service


def as_utc(dt: datetime) -> datetime:
    """SQLite возвращает naive datetimes — считаем их UTC."""
    return dt if dt.tzinfo is not None else dt.replace(tzinfo=timezone.utc)


def fmt_dt(booking: Booking, tz: str) -> str:
    local = as_utc(booking.starts_at).astimezone(ZoneInfo(tz))
    return local.strftime("%d.%m.%Y %H:%M")


def send_safe(tg: httpx.Client, chat_id: int, text: str, reply_markup: dict | None = None) -> None:
    try:
        telegram.send_message(tg, chat_id, text, reply_markup)
    except (TelegramError, httpx.HTTPError):
        pass


def _notify(master: Master, booking: Booking, client: Client, service: Service,
            chat_id: int | None, text: str, reply_markup: dict | None = None) -> None:
    if not settings.telegram_bot_token or chat_id is None:
        return
    with telegram.make_client() as tg:
        send_safe(tg, chat_id, text, reply_markup)


def notify_master_new_booking(master: Master, booking: Booking, client: Client, service: Service) -> None:
    dt = fmt_dt(booking, master.timezone)
    markup = {"inline_keyboard": [[
        {"text": "Подтвердить", "callback_data": f"c:{booking.id}"},
        {"text": "Отклонить", "callback_data": f"r:{booking.id}"},
    ]]}
    _notify(master, booking, client, service, master.telegram_id,
            f"Новая заявка: {dt}, {client.name}, {service.name}", markup)


def notify_client_confirmed(master: Master, booking: Booking, client: Client, service: Service) -> None:
    dt = fmt_dt(booking, master.timezone)
    _notify(master, booking, client, service, client.telegram_id,
            f"Запись подтверждена: {service.name}, {dt}")


def notify_client_cancelled(master: Master, booking: Booking, client: Client, service: Service) -> None:
    dt = fmt_dt(booking, master.timezone)
    _notify(master, booking, client, service, client.telegram_id,
            f"Запись отменена: {service.name}, {dt}")


def notify_master_booking_cancelled(master: Master, booking: Booking, client: Client, service: Service) -> None:
    dt = fmt_dt(booking, master.timezone)
    _notify(master, booking, client, service, master.telegram_id,
            f"Клиент отменил запись: {dt}, {client.name}")


def send_reminder(tg: httpx.Client, master: Master, booking: Booking,
                  client: Client, service: Service, kind: str) -> None:
    """Отправка напоминания из воркера. Бросает TelegramError — воркер считает попытки."""
    local = as_utc(booking.starts_at).astimezone(ZoneInfo(master.timezone))
    if kind == "24h":
        text = f"Напоминание: завтра в {local.strftime('%H:%M')}, {service.name}"
        markup = {"inline_keyboard": [[
            {"text": "Отменить запись", "callback_data": f"x:{booking.id}"}
        ]]}
    else:
        text = f"Напоминание: сегодня в {local.strftime('%H:%M')}, {service.name}"
        markup = None
    telegram.send_message(tg, client.telegram_id, text, markup)


def send_review_request(tg: httpx.Client, master: Master, client: Client,
                        review_url: str) -> None:
    """Просьба об отзыве из воркера. Бросает TelegramError — воркер считает попытки.
    152-ФЗ: минимум данных — без деталей визита."""
    text = (
        "Спасибо, что пришли! Будем рады короткому отзыву — "
        f"это займёт минуту: {review_url}"
    )
    telegram.send_message(tg, client.telegram_id, text)


def notify_master_reminder_failed(tg: httpx.Client, master: Master, booking: Booking,
                                  client: Client, service: Service) -> None:
    dt = fmt_dt(booking, master.timezone)
    if master.telegram_id is not None:
        send_safe(tg, master.telegram_id,
                   f"Не удалось отправить напоминание клиенту: {client.name}, {dt}")
