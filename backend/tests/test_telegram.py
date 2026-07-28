import json

import httpx
import pytest

from app.core.telegram import (
    TelegramError, answer_callback_query, get_updates, send_message,
)


def make_mock(status=200, body=None, captured=None):
    def handler(request: httpx.Request) -> httpx.Response:
        if captured is not None:
            # json= в httpx экранирует не-ASCII — парсим тело обратно
            captured.append((request.url.path, json.loads(request.content)))
        return httpx.Response(status, json=body if body is not None else {"ok": True, "result": {"message_id": 1}})

    return httpx.MockTransport(handler)


def make_client(transport):
    return httpx.Client(base_url="https://api.telegram.org/botTEST", transport=transport)


def test_send_message_ok():
    captured = []
    client = make_client(make_mock(captured=captured))
    result = send_message(client, 123, "привет")
    assert result == {"message_id": 1}
    path, body = captured[0]
    # httpx.Client склеивает путь base_url с путём запроса: /botTEST + /sendMessage
    assert path == "/botTEST/sendMessage"
    assert body["chat_id"] == 123
    assert body["text"] == "привет"


def test_send_message_error_raises():
    client = make_client(make_mock(403, {"ok": False, "description": "blocked"}))
    with pytest.raises(TelegramError):
        send_message(client, 123, "привет")


def test_get_updates_returns_result():
    updates = [{"update_id": 5, "message": {"text": "/start"}}]
    client = make_client(make_mock(200, {"ok": True, "result": updates}))
    assert get_updates(client, 0) == updates


def test_answer_callback_query_ok():
    client = make_client(make_mock(200, {"ok": True, "result": True}))
    answer_callback_query(client, "cb-1", "Готово")
