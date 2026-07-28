"""Минимальный клиент Telegram Bot API поверх httpx (без сторонних SDK)."""

import httpx

from app.config import settings


class TelegramError(Exception):
    pass


def make_client() -> httpx.Client:
    return httpx.Client(
        base_url=f"https://api.telegram.org/bot{settings.telegram_bot_token}",
        timeout=35.0,
    )


def _post(client: httpx.Client, method: str, payload: dict) -> dict:
    r = client.post(f"/{method}", json=payload)
    data = r.json()
    if r.status_code != 200 or not data.get("ok"):
        raise TelegramError(f"{method} failed: {r.status_code} {data}")
    return data["result"]


def send_message(
    client: httpx.Client, chat_id: int, text: str, reply_markup: dict | None = None
) -> dict:
    payload: dict = {"chat_id": chat_id, "text": text}
    if reply_markup is not None:
        payload["reply_markup"] = reply_markup
    return _post(client, "sendMessage", payload)


def answer_callback_query(client: httpx.Client, callback_id: str, text: str | None = None) -> None:
    payload: dict = {"callback_query_id": callback_id}
    if text:
        payload["text"] = text
    _post(client, "answerCallbackQuery", payload)


def get_updates(client: httpx.Client, offset: int, timeout: int = 30) -> list[dict]:
    return _post(
        client,
        "getUpdates",
        {"offset": offset, "timeout": timeout, "allowed_updates": ["message", "callback_query"]},
    )
