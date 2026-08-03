import json
from datetime import datetime, timedelta, timezone

import httpx

from app.models import Booking, Client, Master, Reminder, Review, Service
from reminders_job import send_due_reminders

NOW = datetime(2026, 8, 1, 12, 0, tzinfo=timezone.utc)


def make_mock(captured, status=200):
    def handler(request: httpx.Request) -> httpx.Response:
        # json= в httpx экранирует не-ASCII — парсим тело обратно
        captured.append((request.url.path, json.loads(request.content)))
        return httpx.Response(status, json={"ok": True, "result": {"message_id": 1}})

    return httpx.Client(base_url="https://api.telegram.org/botTEST",
                        transport=httpx.MockTransport(handler))


def seed(session, booking_status="confirmed", client_tg=222, master_tg=111,
         reminder_status="pending"):
    master = Master(email="m@example.com", password_hash="x", slug="m",
                    telegram_id=master_tg)
    session.add(master)
    session.commit()
    svc = Service(master_id=master.id, name="Массаж", duration_min=60, price_rub=100)
    client = Client(master_id=master.id, name="Анна", phone="+7900",
                    telegram_id=client_tg, consents=[])
    session.add_all([svc, client])
    session.commit()
    booking = Booking(
        master_id=master.id, client_id=client.id, service_id=svc.id,
        starts_at=NOW + timedelta(hours=24), status=booking_status,
        manage_token=f"tok-{booking_status}",
    )
    session.add(booking)
    session.commit()
    rem = Reminder(booking_id=booking.id, kind="24h",
                   send_at=NOW - timedelta(minutes=1), status=reminder_status)
    session.add(rem)
    session.commit()
    return master, client, svc, booking, rem


def test_due_reminder_sent(session_factory):
    captured = []
    with session_factory() as session:
        *_, rem = seed(session)
        rid = rem.id
    processed = send_due_reminders(session_factory, make_mock(captured), now=NOW)
    assert processed == 1
    with session_factory() as session:
        assert session.get(Reminder, rid).status == "sent"
    path, body = captured[0]
    assert path == "/botTEST/sendMessage"
    assert "Напоминание" in body["text"]
    assert body["chat_id"] == 222


def test_skips_cancelled_booking(session_factory):
    captured = []
    with session_factory() as session:
        *_, rem = seed(session, booking_status="cancelled")
        rid = rem.id
    send_due_reminders(session_factory, make_mock(captured), now=NOW)
    with session_factory() as session:
        assert session.get(Reminder, rid).status == "skipped"
    assert captured == []


def test_skips_client_without_telegram(session_factory):
    captured = []
    with session_factory() as session:
        *_, rem = seed(session, client_tg=None)
        rid = rem.id
    send_due_reminders(session_factory, make_mock(captured), now=NOW)
    with session_factory() as session:
        assert session.get(Reminder, rid).status == "skipped"
    assert captured == []


def test_failed_after_3_attempts_notifies_master(session_factory):
    def failing(request: httpx.Request) -> httpx.Response:
        body = json.loads(request.content)
        if request.url.path == "/botTEST/sendMessage" and "Напоминание" in body.get("text", ""):
            return httpx.Response(500, json={"ok": False, "description": "boom"})
        return httpx.Response(200, json={"ok": True, "result": {"message_id": 1}})

    tg = httpx.Client(base_url="https://api.telegram.org/botTEST",
                      transport=httpx.MockTransport(failing))
    with session_factory() as session:
        *_, rem = seed(session)
        rid = rem.id
    for _ in range(3):
        send_due_reminders(session_factory, tg, now=NOW)
    with session_factory() as session:
        rem = session.get(Reminder, rid)
        assert rem.status == "failed"
        assert rem.attempts == 3
        assert rem.last_error


def test_network_error_counts_as_attempt(session_factory):
    def no_network(request: httpx.Request) -> httpx.Response:
        raise httpx.ConnectError("connection refused", request=request)

    tg = httpx.Client(base_url="https://api.telegram.org/botTEST",
                      transport=httpx.MockTransport(no_network))
    with session_factory() as session:
        *_, rem = seed(session)
        rid = rem.id
    processed = send_due_reminders(session_factory, tg, now=NOW)
    assert processed == 1
    with session_factory() as session:
        rem = session.get(Reminder, rid)
        assert rem.status == "pending"
        assert rem.attempts == 1
        assert rem.last_error


def test_future_reminder_not_picked(session_factory):
    captured = []
    with session_factory() as session:
        *_, rem = seed(session)
        rem.send_at = NOW + timedelta(hours=1)
        session.commit()
        rid = rem.id
    processed = send_due_reminders(session_factory, make_mock(captured), now=NOW)
    assert processed == 0
    with session_factory() as session:
        assert session.get(Reminder, rid).status == "pending"
    assert captured == []


def test_non_pending_reminder_not_picked(session_factory):
    captured = []
    with session_factory() as session:
        seed(session, reminder_status="sent")
    processed = send_due_reminders(session_factory, make_mock(captured), now=NOW)
    assert processed == 0
    assert captured == []


def seed_review(session, submitted=False, client_tg=222):
    master = Master(email="m@example.com", password_hash="x", slug="m",
                    telegram_id=111)
    session.add(master)
    session.commit()
    svc = Service(master_id=master.id, name="Массаж", duration_min=60, price_rub=100)
    client = Client(master_id=master.id, name="Анна", phone="+7900",
                    telegram_id=client_tg, consents=[])
    session.add_all([svc, client])
    session.commit()
    booking = Booking(
        master_id=master.id, client_id=client.id, service_id=svc.id,
        starts_at=NOW - timedelta(hours=3), status="done", manage_token="tok-done",
    )
    session.add(booking)
    session.commit()
    review = Review(master_id=master.id, booking_id=booking.id, client_name=client.name)
    if submitted:
        review.submitted_at = NOW
    rem = Reminder(booking_id=booking.id, kind="review",
                   send_at=NOW - timedelta(minutes=1))
    session.add_all([review, rem])
    session.commit()
    return master, client, review, rem


def test_review_request_sent(session_factory):
    captured = []
    with session_factory() as session:
        _, _, review, rem = seed_review(session)
        rid, token = rem.id, review.token
    processed = send_due_reminders(session_factory, make_mock(captured), now=NOW)
    assert processed == 1
    with session_factory() as session:
        assert session.get(Reminder, rid).status == "sent"
    assert len(captured) == 1
    path, body = captured[0]
    assert path == "/botTEST/sendMessage"
    assert body["chat_id"] == 222
    assert f"/m/review/{token}" in body["text"]


def test_review_request_skipped_when_submitted(session_factory):
    captured = []
    with session_factory() as session:
        *_, rem = seed_review(session, submitted=True)
        rid = rem.id
    send_due_reminders(session_factory, make_mock(captured), now=NOW)
    with session_factory() as session:
        assert session.get(Reminder, rid).status == "skipped"
    assert captured == []
