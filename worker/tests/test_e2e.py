"""E2E: клиент записался → мастер подтвердил → напоминание ушло (дизайн §5)."""

import contextlib
import json
from datetime import datetime, timedelta, timezone

import httpx
from fastapi.testclient import TestClient
from sqlalchemy import select

from app.core.ratelimit import booking_limiter
from app.db import get_db
from app.main import app
from app.models import Booking, Client, Master, Reminder
from reminders_job import send_due_reminders

NOW = datetime(2026, 8, 1, 12, 0, tzinfo=timezone.utc)


def make_mock(captured):
    def handler(request: httpx.Request) -> httpx.Response:
        # json= в httpx экранирует не-ASCII — парсим тело обратно
        captured.append((request.url.path, json.loads(request.content)))
        return httpx.Response(200, json={"ok": True, "result": {"message_id": 1}})

    return httpx.Client(base_url="https://api.telegram.org/botTEST",
                        transport=httpx.MockTransport(handler))


def test_full_flow(db):
    booking_limiter._hits.clear()

    def override_db():
        yield db

    app.dependency_overrides[get_db] = override_db
    api = TestClient(app)

    # мастер: регистрация, онбординг, telegram подключён (chat 111)
    tokens = api.post("/auth/register",
                      json={"email": "m@example.com", "password": "secret123"}).json()
    h = {"Authorization": f"Bearer {tokens['access_token']}"}
    api.patch("/me/profile", json={"slug": "anna", "practice_name": "Студия"}, headers=h)
    sid = api.post("/me/services", json={"name": "Массаж", "duration_min": 60,
                                         "price_rub": 3000}, headers=h).json()["id"]
    api.put("/me/schedule",
            json=[{"weekday": 0, "start_min": 600, "end_min": 1200}], headers=h)
    master = db.scalar(select(Master))
    master.telegram_id = 111
    db.commit()

    # клиент: самозапись (будущий понедельник, минимум через 2 дня — чтобы
    # создались оба напоминания: 24h и 2h)
    day = datetime.now(timezone.utc).date() + timedelta(days=2)
    while day.weekday() != 0:
        day += timedelta(days=1)
    r = api.post("/public/anna/bookings", json={
        "service_id": sid, "date": day.isoformat(), "time": "10:00",
        "name": "Анна", "phone": "+79001111111", "consent_pdn": True,
    })
    assert r.status_code == 201
    token = r.json()["manage_token"]
    booking = db.scalar(select(Booking).where(Booking.manage_token == token))
    assert booking.status == "pending"

    # клиент подключил бота (напрямую, chat 222)
    client_row = db.get(Client, booking.client_id)
    client_row.telegram_id = 222
    db.commit()

    # мастер подтвердил через API
    r = api.post(f"/me/bookings/{booking.id}/confirm", headers=h)
    assert r.status_code == 200
    reminders = db.scalars(select(Reminder)).all()
    assert {rem.kind for rem in reminders} == {"24h", "2h"}

    # напоминания «созрели» → воркер отправил оба
    for rem in reminders:
        rem.send_at = NOW - timedelta(minutes=1)
    db.commit()

    @contextlib.contextmanager
    def one_session():
        yield db

    captured = []
    processed = send_due_reminders(one_session, make_mock(captured), now=NOW)
    assert processed == 2
    reminder_msgs = [body for path, body in captured
                     if path == "/botTEST/sendMessage" and "Напоминание" in body["text"]]
    assert len(reminder_msgs) == 2
    assert all(body["chat_id"] == 222 for body in reminder_msgs)
    assert len(db.scalars(select(Reminder).where(Reminder.status == "sent")).all()) == 2
    app.dependency_overrides.clear()
